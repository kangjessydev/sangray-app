import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ApiError, formatRupiah, request } from '@/api/client';
import { useCartStore } from '@/stores/cart';
import { useToastStore } from '@/stores/toast';
import {
  getAdminPaymentMethodText,
  getPaymentStatusLabel,
  parseDeliveryAddress,
  parseOrderNoteAndCod,
} from '@/utils/adminOrderHelpers';
import { fetchPublicCatalog, isUuid, type V2CatalogProduct } from '@/utils/catalogApi';
import {
  fetchOperationalSettingsFromApi,
  formatOperationalWhatsappNumber,
  loadBusinessProfile,
  safeLocalStorageSetItem,
} from '@/utils/operationalStorage';
import {
  findStoredV2Order,
  getV2OrderStatusMeta,
  getV2OrderStepper,
  hasSubmittedPaymentProof,
  normalizeOrderLookupKey,
} from '@/utils/orderHelper';
import {
  getOrderReview,
  notifyV2OrdersUpdated,
  saveOrderReview,
  subscribeV2OrdersUpdated,
  type V2OrderReview,
  type V2StoredOrder,
} from '@/utils/orderReviewStorage';
import { getDevTrackingPreset } from '@/utils/devPreviewFixtures';

const FALLBACK_POLL_INTERVAL_MS = 10_000;

function getStatusTransitionToast(nextOrder: any): { title: string; description?: string; variant: 'success' | 'error' } | null {
  const status = String(nextOrder?.status || '').trim().toLowerCase();
  const isPickup = (nextOrder?.orderType || 'delivery') === 'pickup';
  switch (status) {
    case 'confirmed':
      return {
        variant: 'success',
        title: 'Pesanan diterima kafe',
        description: 'Pesananmu sudah masuk antrean dapur.',
      };
    case 'preparing':
      return {
        variant: 'success',
        title: 'Barista mulai meracik pesananmu',
      };
    case 'ready':
      return {
        variant: 'success',
        title: isPickup ? 'Pesanan siap diambil!' : 'Pesanan siap, menunggu kurir',
        description: isPickup ? 'Silakan ambil langsung di kasir.' : undefined,
      };
    case 'delivering':
      return {
        variant: 'success',
        title: 'Kurir sedang menuju lokasimu',
      };
    case 'completed':
      return {
        variant: 'success',
        title: 'Pesanan selesai',
        description: 'Terima kasih sudah memesan!',
      };
    case 'cancelled':
      return {
        variant: 'error',
        title: nextOrder?.cancellationReason === 'payment_expired' ? 'Waktu pembayaran habis' : 'Pesanan dibatalkan',
      };
    default:
      return null;
  }
}

export function toSafeNumber(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  );
}

function isTerminalOrderStatus(status?: string): boolean {
  const normalized = (status || '').trim().toLowerCase();
  return (
    normalized === 'completed' ||
    normalized === 'cancelled' ||
    normalized === 'payment_expired'
  );
}

export function useTrackingOrder() {
  const route = useRoute();
  const router = useRouter();
  const cartStore = useCartStore();
  const toastStore = useToastStore();

  function getInitialRouteParams() {
    const paramOrderId = String(route.params.id || '').trim();
    const initialOrderNumber =
      paramOrderId || (route.query.code as string) || (route.query.orderNumber as string) || '';
    const initialToken =
      (route.query.t as string) || (route.query.token as string) || '';
    return { paramOrderId, initialOrderNumber, initialToken };
  }

  const { initialOrderNumber: initOrderNum, initialToken: initTok } = getInitialRouteParams();

  const orderNumberInput = ref(initOrderNum);
  const tokenInput = ref(initTok);

  const orderData = ref<any>(null);
  const loading = ref(false);
  const refreshing = ref(false);
  const errorMessage = ref<string | null>(null);
  const copiedOrderNumber = ref(false);

  let pollTimer: number | null = null;
  let orderEventSource: EventSource | null = null;
  let activeStreamKey = '';
  let isFetchingOrder = false;
  let trackingAbortController: AbortController | null = null;
  let pollingStoppedDueToTerminalError = false;
  let copyTimer: number | null = null;
  const isLiveConnected = ref(false);

  const isDevPreview = computed(() =>
    Boolean(import.meta.env.DEV && getDevTrackingPreset(String(route.params.id || ''))),
  );

  const businessProfile = ref(loadBusinessProfile());
  const headerOutletLabel = computed(() => {
    const branch = businessProfile.value.branchName.trim();
    const store = businessProfile.value.storeName.trim();
    return branch || store || 'Outlet Soreang';
  });

  const operationalWhatsapp = computed(() =>
    formatOperationalWhatsappNumber(businessProfile.value.cashierWhatsapp),
  );

  function handleBack() {
    const backPath = String(window.history.state?.back || '');
    if (backPath.includes('/pesanan') || backPath.includes('/orders')) {
      router.push('/pesanan');
      return;
    }
    router.push('/');
  }

  function upsertGuestOrderIndex(serverOrder: any, accessToken: string) {
    if (!serverOrder?.orderNumber) return;
    try {
      const rawUserOrders = localStorage.getItem('sangray_v2_user_orders');
      const parsed = rawUserOrders ? JSON.parse(rawUserOrders) : [];
      const list: any[] = Array.isArray(parsed) ? parsed : [];
      const isBase64Proof =
        typeof serverOrder.paymentProofUrl === 'string' &&
        serverOrder.paymentProofUrl.startsWith('data:image');
      const sanitized = {
        ...serverOrder,
        accessToken,
        paymentProofUrl: isBase64Proof ? undefined : serverOrder.paymentProofUrl,
      };
      const idx = list.findIndex(
        (o: any) => o?.orderNumber === serverOrder.orderNumber || o?.id === serverOrder.id,
      );
      if (idx !== -1) {
        list[idx] = { ...list[idx], ...sanitized };
      } else {
        list.unshift(sanitized);
      }
      safeLocalStorageSetItem('sangray_v2_user_orders', JSON.stringify(list.slice(0, 50)));
      notifyV2OrdersUpdated();
    } catch {
      // Abaikan jika JSON indeks guest lokal korup
    }
  }

  function clearPollInterval() {
    if (pollTimer !== null) {
      window.clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function closeEventStream() {
    if (orderEventSource) {
      orderEventSource.close();
      orderEventSource = null;
    }
    activeStreamKey = '';
    isLiveConnected.value = false;
  }

  function stopPolling() {
    clearPollInterval();
    closeEventStream();
    trackingAbortController?.abort();
    trackingAbortController = null;
  }

  function startFallbackPolling() {
    clearPollInterval();
    if (pollingStoppedDueToTerminalError || isLiveConnected.value) return;
    if (!orderData.value?.orderNumber || !orderData.value?.accessToken) return;
    if (isTerminalOrderStatus(orderData.value.status)) return;

    pollTimer = window.setInterval(() => {
      if (pollingStoppedDueToTerminalError || isLiveConnected.value) {
        clearPollInterval();
        return;
      }
      if (document.visibilityState === 'hidden') return;
      if (!orderData.value?.orderNumber || !orderData.value?.accessToken) {
        clearPollInterval();
        return;
      }
      if (isTerminalOrderStatus(orderData.value.status)) {
        stopPolling();
        return;
      }
      void fetchOrderFromApi(
        String(orderData.value.orderNumber),
        String(orderData.value.accessToken),
        { silent: true },
      );
    }, FALLBACK_POLL_INTERVAL_MS);
  }

  function ensureRealtimeStream(orderNumber: string, accessToken: string) {
    if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
      startFallbackPolling();
      return;
    }
    if (pollingStoppedDueToTerminalError || isDevPreview.value) return;
    if (isTerminalOrderStatus(orderData.value?.status)) {
      closeEventStream();
      return;
    }

    const streamKey = `${orderNumber}::${accessToken}`;
    if (orderEventSource && activeStreamKey === streamKey) return;

    closeEventStream();
    activeStreamKey = streamKey;

    const url = `/api/v1/orders/${encodeURIComponent(orderNumber)}/stream?token=${encodeURIComponent(accessToken)}`;
    const es = new EventSource(url);
    orderEventSource = es;

    es.onopen = () => {
      if (orderEventSource !== es) return;
      isLiveConnected.value = true;
      clearPollInterval();
    };

    es.addEventListener('order_update', () => {
      if (orderEventSource !== es) return;
      void fetchOrderFromApi(orderNumber, accessToken, { silent: true });
    });

    es.onerror = () => {
      if (orderEventSource !== es) return;
      isLiveConnected.value = false;
      // Sembari EventSource reconnect otomatis, jalankan fallback polling 10 detik
      startFallbackPolling();
    };
  }

  function notifyIfOrderProgressed(prevOrder: any, nextOrder: any) {
    if (!prevOrder || !nextOrder) return;
    if (String(prevOrder.orderNumber) !== String(nextOrder.orderNumber)) return;

    const prevStatus = String(prevOrder.status || '').toLowerCase();
    const nextStatus = String(nextOrder.status || '').toLowerCase();
    if (prevStatus && nextStatus && prevStatus !== nextStatus) {
      const msg = getStatusTransitionToast(nextOrder);
      if (msg) {
        if (msg.variant === 'error') {
          toastStore.error(msg.title, msg.description);
        } else {
          toastStore.success(msg.title, msg.description);
        }
      }
      return;
    }

    const hadProof = hasSubmittedPaymentProof(prevOrder);
    const hasProof = hasSubmittedPaymentProof(nextOrder);
    if (!hadProof && hasProof) {
      toastStore.success('Bukti pembayaran diterima', 'Kasir sedang memeriksa pembayaranmu.');
    }
  }

  async function fetchOrderFromApi(
    orderNumber: string,
    accessToken: string,
    opts?: { silent?: boolean; manualRefresh?: boolean },
  ) {
    if (opts?.silent && (isFetchingOrder || pollingStoppedDueToTerminalError)) return;

    if (!opts?.silent) {
      pollingStoppedDueToTerminalError = false;
      trackingAbortController?.abort();
    }

    const controller = new AbortController();
    trackingAbortController = controller;
    isFetchingOrder = true;

    if (opts?.manualRefresh) {
      refreshing.value = true;
    } else if (!opts?.silent) {
      loading.value = true;
      errorMessage.value = null;
    }

    try {
      const serverOrder = await request<any>(
        `/orders/${encodeURIComponent(orderNumber)}?token=${encodeURIComponent(accessToken)}`,
        { signal: controller.signal },
      );
      if (controller.signal.aborted) return;

      if (!serverOrder || !serverOrder.orderNumber) {
        throw new Error('Data pesanan dari server tidak valid.');
      }

      const enrichedOrder = {
        ...serverOrder,
        accessToken,
        paymentMethodCodeSnapshot:
          serverOrder.paymentMethodCodeSnapshot || serverOrder.paymentMethodCode || 'gopay_qris',
      };

      const prevOrder = orderData.value;
      orderData.value = enrichedOrder;
      errorMessage.value = null;
      upsertGuestOrderIndex(enrichedOrder, accessToken);
      notifyIfOrderProgressed(prevOrder, enrichedOrder);

      if (isTerminalOrderStatus(enrichedOrder.status)) {
        stopPolling();
      } else {
        ensureRealtimeStream(String(enrichedOrder.orderNumber), accessToken);
        if (!isLiveConnected.value) {
          startFallbackPolling();
        }
      }
    } catch (err: unknown) {
      if (isAbortError(err)) return;

      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Pesanan tidak ditemukan. Pastikan nomor pesanan dan token akses sudah benar.';

      if (err instanceof ApiError && (err.statusCode === 401 || err.statusCode === 404)) {
        pollingStoppedDueToTerminalError = true;
        stopPolling();
        if (opts?.manualRefresh) {
          toastStore.error('Gagal memperbarui status pesanan', msg);
        } else if (!opts?.silent) {
          orderData.value = null;
          errorMessage.value = msg;
        }
        return;
      }

      if (opts?.manualRefresh) {
        toastStore.error('Gagal memperbarui status pesanan', msg);
      } else if (!opts?.silent) {
        orderData.value = null;
        errorMessage.value = msg;
        stopPolling();
      }
    } finally {
      if (trackingAbortController === controller) {
        trackingAbortController = null;
        isFetchingOrder = false;
        loading.value = false;
        refreshing.value = false;
      }
    }
  }

  async function handleTrackOrder() {
    const cleanCode = normalizeOrderLookupKey(orderNumberInput.value).toUpperCase();
    let cleanToken = tokenInput.value.trim();

    if (!cleanCode) {
      errorMessage.value = 'Nomor pesanan wajib diisi.';
      return;
    }

    if (!cleanToken) {
      const storedBookmark = findStoredV2Order(cleanCode);
      if (storedBookmark?.accessToken) {
        cleanToken = storedBookmark.accessToken.trim();
        tokenInput.value = cleanToken;
      }
    }

    if (!cleanToken) {
      errorMessage.value = 'Nomor pesanan dan token akses wajib diisi.';
      return;
    }

    await fetchOrderFromApi(cleanCode, cleanToken);
  }

  function handleManualRefresh() {
    if (import.meta.env.DEV && getDevTrackingPreset(String(route.params.id || ''))) {
      toastStore.success('Mode preview dev', 'Gunakan tombol simulasi tahap di kartu status.');
      return;
    }
    if (!orderData.value?.orderNumber || !orderData.value?.accessToken) return;
    void fetchOrderFromApi(
      String(orderData.value.orderNumber),
      String(orderData.value.accessToken),
      { manualRefresh: true },
    );
  }

  function simulateNextDevStatus() {
    if (!import.meta.env.DEV || !orderData.value) return;
    const isDelivery = (orderData.value.orderType || 'delivery') === 'delivery';
    const flow = isDelivery
      ? ['confirmed', 'preparing', 'ready', 'delivering', 'completed']
      : ['confirmed', 'preparing', 'ready', 'completed'];

    const current = String(orderData.value.status || '').toLowerCase();
    const idx = flow.indexOf(current);
    const nextStatus = idx >= 0 && idx < flow.length - 1 ? flow[idx + 1] : flow[0];

    const prevOrder = orderData.value;
    const nextOrder = {
      ...prevOrder,
      status: nextStatus,
      paymentStatus: nextStatus === 'completed' || prevOrder.paymentMethodCode !== 'cash' ? 'paid' : prevOrder.paymentStatus,
      courierName: nextStatus === 'delivering' ? prevOrder.courierName || 'Raka Pratama' : prevOrder.courierName,
      courierPhone: nextStatus === 'delivering' ? prevOrder.courierPhone || '081322223333' : prevOrder.courierPhone,
      updatedAt: new Date().toISOString(),
    };
    orderData.value = nextOrder;
    notifyIfOrderProgressed(prevOrder, nextOrder);
  }

  function handleResetSearch() {
    stopPolling();
    orderData.value = null;
    errorMessage.value = null;
  }

  function copyOrderNumber() {
    if (!orderData.value?.orderNumber) return;
    void navigator.clipboard.writeText(orderData.value.orderNumber).catch(() => {});
    copiedOrderNumber.value = true;
    toastStore.copied('Nomor pesanan tersalin');
    if (copyTimer !== null) {
      window.clearTimeout(copyTimer);
    }
    copyTimer = window.setTimeout(() => {
      copyTimer = null;
      copiedOrderNumber.value = false;
    }, 2000);
  }

  function printReceipt() {
    window.print();
  }

  const statusMeta = computed(() => getV2OrderStatusMeta(orderData.value));
  const orderStepper = computed(() => getV2OrderStepper(orderData.value));

  const isAwaitingPaymentVerification = computed(
    () => orderData.value?.status === 'awaiting_payment' && hasSubmittedPaymentProof(orderData.value),
  );

  const isAwaitingPaymentUnpaid = computed(
    () => orderData.value?.status === 'awaiting_payment' && !hasSubmittedPaymentProof(orderData.value),
  );

  const whatsappSupportUrl = computed(() => {
    if (!orderData.value || !operationalWhatsapp.value) return '';
    const order = orderData.value;
    const msg = encodeURIComponent(
      `Halo Dapur Sangray Soreang, saya ingin menanyakan pesanan #${order.orderNumber} atas nama ${order.customerName || 'Pelanggan'}.`,
    );
    return `https://wa.me/${operationalWhatsapp.value}?text=${msg}`;
  });

  const parsedAddress = computed(() =>
    parseDeliveryAddress(orderData.value?.deliveryAddress),
  );

  const parsedNote = computed(() =>
    parseOrderNoteAndCod(orderData.value?.customerNote, orderData.value?.totalAmount),
  );

  const isBankTransferOrder = computed(() => {
    if (!orderData.value) return false;
    const snap = orderData.value.paymentMethodSnapshot;
    if (snap && typeof snap.requiresProof === 'boolean') return snap.requiresProof;
    const code =
      orderData.value.paymentMethodCodeSnapshot || orderData.value.paymentMethodCode;
    return code === 'bank_transfer';
  });

  const isPaymentExpired = computed(() => {
    return (
      orderData.value?.status === 'cancelled' &&
      orderData.value?.cancellationReason === 'payment_expired'
    );
  });

  const whatsappCashierUrl = computed(() => {
    if (!orderData.value || !operationalWhatsapp.value) return '';
    const order = orderData.value;
    const msg = encodeURIComponent(
      `Halo Kasir Sangray, saya ingin konfirmasi pembayaran untuk pesanan #${order.orderNumber} atas nama ${order.customerName || 'Pelanggan'}.`,
    );
    return `https://wa.me/${operationalWhatsapp.value}?text=${msg}`;
  });

  function goToReuploadProof() {
    if (!orderData.value?.orderNumber) return;
    if (import.meta.env.DEV) {
      const routeId = String(route.params.id || '').trim().toLowerCase();
      if (routeId === 'demo-track-unpaid') {
        router.push('/pembayaran/demo-qris');
        return;
      }
      if (routeId === 'demo-track-verifying') {
        router.push('/pembayaran/demo-transfer-submitted');
        return;
      }
    }
    const token = orderData.value.accessToken || tokenInput.value.trim();
    router.push({
      path: `/pembayaran/${encodeURIComponent(orderData.value.orderNumber)}`,
      query: token ? { t: token } : undefined,
    });
  }

  function goToInvoice() {
    if (!orderData.value?.orderNumber) return;
    const token = orderData.value.accessToken || tokenInput.value.trim();
    router.push({
      path: `/invoice/${encodeURIComponent(orderData.value.orderNumber)}`,
      query: {
        ...(token ? { t: token } : {}),
      },
    });
  }

  const isReordering = ref(false);

  async function handleReorderCancelled() {
    if (isReordering.value) return;
    const items = Array.isArray(orderData.value?.items) ? orderData.value.items : [];
    if (items.length === 0) {
      router.push('/menu');
      return;
    }

    isReordering.value = true;
    try {
      let catalogProducts: V2CatalogProduct[] = [];
      try {
        const catalog = await fetchPublicCatalog({ availableOnly: true });
        catalogProducts = catalog.products;
      } catch (err) {
        toastStore.error(
          'Gagal memuat katalog menu',
          err instanceof Error && err.message
            ? err.message
            : 'Periksa koneksi internet Anda lalu coba lagi.',
        );
        return;
      }

      let addedCount = 0;
      let blockedReason: string | null = null;
      let unavailableCount = 0;

      for (const item of items) {
        const product = catalogProducts.find(
          (p) => p.id === item.productId || p.slug === item.productId,
        );
        if (!product || !product.isActive || !product.isAvailable) {
          unavailableCount += 1;
          continue;
        }

        const availableVariants = (product.variants || []).filter((v) => v.isAvailable !== false);
        const matchedVariant =
          availableVariants.find((v) => v.id === item.variantId) ??
          availableVariants.find(
            (v) =>
              item.variantNameSnapshot &&
              v.name.trim().toLowerCase() === item.variantNameSnapshot.trim().toLowerCase(),
          ) ??
          availableVariants[0];

        const allOptions = (product.addonGroups || [])
          .filter((g) => g.isActive !== false)
          .flatMap((g) =>
            (g.options || [])
              .filter((o) => o.isAvailable !== false)
              .map((o) => ({ groupName: g.name, option: o })),
          );

        const selectedAddons: Array<{ optionId: string; groupName?: string; name: string; price: bigint }> = [];
        const seenOptionIds = new Set<string>();
        if (Array.isArray(item.addons)) {
          for (const a of item.addons as any[]) {
            const rawId = String(a.addonOptionId || a.optionId || a.id || '');
            const rawGroup = String(a.addonGroupNameSnapshot || '').trim().toLowerCase();
            const rawName = String(a.addonNameSnapshot || a.name || '').trim().toLowerCase();
            const matched =
              (isUuid(rawId) ? allOptions.find((x) => x.option.id === rawId) : undefined) ??
              (rawGroup && rawName
                ? allOptions.find(
                    (x) =>
                      x.groupName.trim().toLowerCase() === rawGroup &&
                      x.option.name.trim().toLowerCase() === rawName,
                  )
                : undefined) ??
              (rawName
                ? allOptions.find((x) => x.option.name.trim().toLowerCase() === rawName)
                : undefined);
            if (matched && !seenOptionIds.has(matched.option.id)) {
              seenOptionIds.add(matched.option.id);
              selectedAddons.push({
                optionId: matched.option.id,
                groupName: matched.groupName,
                name: matched.option.name,
                price: BigInt(Math.max(0, Math.round(Number(matched.option.price) || 0))),
              });
            }
          }
        }

        const basePrice = BigInt(Math.max(0, Math.round(Number(product.price) || 0)));
        const variantAdjustment = matchedVariant
          ? BigInt(Math.round(Number(matchedVariant.priceAdjustment) || 0))
          : 0n;
        const addonsTotal = selectedAddons.reduce((sum, a) => sum + a.price, 0n);

        const newItem = {
          cartItemId: `${product.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          productId: product.id,
          productSlug: product.slug,
          productName: product.name,
          imageUrl: product.imagePath || item.imageUrl,
          basePrice,
          variantId: matchedVariant?.id,
          variantName: matchedVariant?.name,
          variantAdjustment,
          selectedAddons,
          unitPrice: basePrice + variantAdjustment + addonsTotal,
          quantity: Math.max(1, Math.round(toSafeNumber(item.quantity) || 1)),
          note: item.note || undefined,
          isPreorder: Boolean(product.isPreorder),
        };

        const check = cartStore.canAddItem(newItem);
        if (!check.allowed) {
          blockedReason =
            check.reason === 'mixing_po_with_regular'
              ? 'Keranjang berisi menu reguler. Kosongkan keranjang dahulu untuk memesan menu Pre-Order.'
              : 'Keranjang berisi menu Pre-Order. Kosongkan keranjang dahulu untuk memesan menu reguler.';
          break;
        }

        cartStore.addItem(newItem);
        addedCount += 1;
      }

      if (blockedReason) {
        toastStore.error(blockedReason);
        return;
      }

      if (addedCount > 0) {
        toastStore.success(
          unavailableCount > 0
            ? `${addedCount} menu ditambahkan ke keranjang (${unavailableCount} menu sudah tidak tersedia).`
            : `${addedCount} menu ditambahkan ke keranjang.`,
        );
        router.push('/checkout');
        return;
      }

      toastStore.error('Menu pada pesanan ini sedang tidak tersedia. Silakan pilih menu lain.');
      router.push('/menu');
    } finally {
      isReordering.value = false;
    }
  }

  const whatsappReceiptShareUrl = computed(() => {
    if (!orderData.value) return '#';
    const order = orderData.value;
    const itemsText = (order.items || [])
      .map((it: any) => `- ${it.quantity}x ${it.productNameSnapshot || 'Menu'}`)
      .join('\n');
    const shareText =
      `*Struk Pesanan Sangray*\n` +
      `No. Pesanan: #${order.orderNumber}\n` +
      `Status: ${statusMeta.value.label}\n\n` +
      `${itemsText}\n\n` +
      `Total: ${formatRupiah(order.totalAmount ?? 0)}\n` +
      `Pembayaran: ${getAdminPaymentMethodText(order.paymentMethodCodeSnapshot || order.paymentMethodCode)} (${getPaymentStatusLabel(order.paymentStatus, order.paymentMethodCodeSnapshot || order.paymentMethodCode)})`;
    return `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  });

  const orderReview = ref<V2OrderReview | null>(null);
  const isReviewModalOpen = ref(false);

  const reviewModalOrder = computed<V2StoredOrder | null>(() => {
    if (!orderData.value?.orderNumber) return null;
    return {
      id: orderData.value.id ?? orderData.value.orderNumber,
      orderNumber: orderData.value.orderNumber,
      accessToken: orderData.value.accessToken,
      status: orderData.value.status,
      paymentStatus: orderData.value.paymentStatus,
      orderType: orderData.value.orderType,
      totalAmount: orderData.value.totalAmount,
      createdAt: orderData.value.createdAt,
      items: orderData.value.items,
    };
  });

  async function syncOrderReview() {
    const orderNumber = orderData.value?.orderNumber ? String(orderData.value.orderNumber) : '';
    const localReview = orderNumber ? getOrderReview(orderNumber) : null;
    orderReview.value = localReview;

    if (
      !(import.meta.env.DEV && getDevTrackingPreset(orderNumber)) &&
      !localReview &&
      orderNumber &&
      orderData.value?.status === 'completed' &&
      orderData.value?.accessToken
    ) {
      try {
        const serverReview = await request<{
          rating?: number;
          tags?: string[];
          comment?: string | null;
        } | null>(
          `/orders/${encodeURIComponent(orderNumber)}/review?token=${encodeURIComponent(String(orderData.value.accessToken))}`,
        );
        if (serverReview && typeof serverReview.rating === 'number' && orderData.value?.orderNumber === orderNumber) {
          orderReview.value = saveOrderReview({
            orderId: orderNumber,
            rating: serverReview.rating,
            tags: Array.isArray(serverReview.tags) ? serverReview.tags : [],
            comment: typeof serverReview.comment === 'string' ? serverReview.comment : '',
          });
        }
      } catch {
        // Best-effort sync ulasan dari server
      }
    }
  }

  watch(
    () => [orderData.value?.orderNumber, orderData.value?.status],
    () => {
      void syncOrderReview();
    },
    { immediate: true },
  );

  async function loadFromRoute() {
    stopPolling();
    const { paramOrderId, initialOrderNumber, initialToken } = getInitialRouteParams();
    orderNumberInput.value = initialOrderNumber;
    errorMessage.value = null;

    if (import.meta.env.DEV) {
      const demoPreset = getDevTrackingPreset(paramOrderId || initialOrderNumber);
      if (demoPreset) {
        pollingStoppedDueToTerminalError = true;
        orderData.value = { ...demoPreset.order };
        errorMessage.value = null;
        loading.value = false;
        return;
      }
    }

    let resolvedToken = initialToken.trim();
    if (!resolvedToken && initialOrderNumber.trim()) {
      const storedBookmark = findStoredV2Order(initialOrderNumber);
      if (storedBookmark?.accessToken) {
        resolvedToken = storedBookmark.accessToken.trim();
      }
    }
    tokenInput.value = resolvedToken;

    if (initialOrderNumber.trim() && resolvedToken) {
      const cleanCode = normalizeOrderLookupKey(initialOrderNumber).toUpperCase();
      await fetchOrderFromApi(cleanCode, resolvedToken);
      return;
    }

    orderData.value = null;
    if (paramOrderId && !resolvedToken) {
      errorMessage.value = 'Masukkan token akses pesanan untuk melihat detail pelacakan.';
    }
  }

  watch(
    () => [route.params.id, route.query.code, route.query.orderNumber, route.query.t, route.query.token],
    () => {
      void loadFromRoute();
    },
  );

  function handleWindowFocus() {
    if (pollingStoppedDueToTerminalError) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (
      orderData.value?.orderNumber &&
      orderData.value?.accessToken &&
      !isTerminalOrderStatus(orderData.value.status)
    ) {
      void fetchOrderFromApi(
        String(orderData.value.orderNumber),
        String(orderData.value.accessToken),
        { silent: true },
      );
    }
  }

  function handleVisibilityChange() {
    if (pollingStoppedDueToTerminalError) return;
    if (
      typeof document !== 'undefined' &&
      document.visibilityState === 'visible' &&
      orderData.value?.orderNumber &&
      orderData.value?.accessToken &&
      !isTerminalOrderStatus(orderData.value.status)
    ) {
      void fetchOrderFromApi(
        String(orderData.value.orderNumber),
        String(orderData.value.accessToken),
        { silent: true },
      );
    }
  }

  let unsubscribeOrdersUpdated: (() => void) | null = null;

  onMounted(() => {
    unsubscribeOrdersUpdated = subscribeV2OrdersUpdated(() => {
      void syncOrderReview();
    });
    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    void fetchOperationalSettingsFromApi().then((res) => {
      if (res.data?.businessProfile) {
        businessProfile.value = res.data.businessProfile;
      }
    });
    void loadFromRoute();
  });

  onUnmounted(() => {
    stopPolling();
    unsubscribeOrdersUpdated?.();
    window.removeEventListener('focus', handleWindowFocus);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    if (copyTimer !== null) {
      window.clearTimeout(copyTimer);
      copyTimer = null;
    }
  });

  return {
    orderNumberInput,
    tokenInput,
    orderData,
    loading,
    refreshing,
    isLiveConnected,
    isDevPreview,
    errorMessage,
    copiedOrderNumber,
    businessProfile,
    headerOutletLabel,
    statusMeta,
    orderStepper,
    isAwaitingPaymentVerification,
    isAwaitingPaymentUnpaid,
    whatsappSupportUrl,
    parsedAddress,
    parsedNote,
    isBankTransferOrder,
    isPaymentExpired,
    whatsappCashierUrl,
    whatsappReceiptShareUrl,
    orderReview,
    isReviewModalOpen,
    reviewModalOrder,
    handleBack,
    handleTrackOrder,
    handleManualRefresh,
    simulateNextDevStatus,
    handleResetSearch,
    copyOrderNumber,
    printReceipt,
    goToReuploadProof,
    goToInvoice,
    handleReorderCancelled,
    syncOrderReview,
  };
}
