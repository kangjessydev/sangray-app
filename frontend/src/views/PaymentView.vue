<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Home,
  Loader2,
  MessageCircle,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
  Upload,
  X,
  ZoomIn,
} from 'lucide-vue-next';
import { formatRupiah, request } from '../api/client';
import { useCartStore } from '../stores/cart';
import { useToastStore } from '../stores/toast';
import {
  fetchOperationalSettingsFromApi,
  formatOperationalWhatsappNumber,
  loadBusinessProfile,
  loadPaymentSettings,
  safeLocalStorageSetItem,
  type BusinessProfileSettings,
  type PaymentChannelSettings,
} from '@/utils/operationalStorage';
import { fetchPublicCatalog, isUuid, type V2CatalogProduct } from '@/utils/catalogApi';
import { findStoredV2Order } from '@/utils/orderHelper';
import { notifyV2OrdersUpdated } from '@/utils/orderReviewStorage';
import { getDevPaymentPreset } from '@/utils/devPreviewFixtures';
import PaymentExpiredCard from '@/components/payment/PaymentExpiredCard.vue';
import PaymentMethodLogo from '@/components/payment/PaymentMethodLogo.vue';
import PaymentQrisCard from '@/components/payment/PaymentQrisCard.vue';
import PaymentBankTransferCard from '@/components/payment/PaymentBankTransferCard.vue';

interface PendingPaymentOrder {
  orderNumber: string;
  accessToken?: string;
  paymentMethodCode?: 'gopay_qris' | 'bank_transfer' | 'cash' | string;
  paymentMethodCodeSnapshot?: 'gopay_qris' | 'bank_transfer' | 'cash' | string;
  paymentMethodSnapshot?: {
    code?: string;
    name?: string;
    description?: string | null;
    archetype?: 'qr_image' | 'account_transfer' | 'pay_on_fulfillment' | string;
    requiresProof?: boolean;
    config?: {
      logoUrl?: string | null;
    } | null;
  } | null;
  totalAmount: number | string;
  subtotal?: number | string;
  deliveryFee?: number | string;
  customerName?: string;
  customerPhone?: string;
  orderType?: string;
  deliveryTimingType?: string;
  delivery?: { deliveryTimingType?: string } | null;
  deliveryAddress?: string;
  items?: any[];
  createdAt?: string;
  paymentExpiresAt?: string | null;
  status?: string;
  paymentStatus?: string;
  paymentProofUrl?: string | null;
  paymentSubmittedAt?: string | null;
  cancellationReason?: string;
  cancelledAt?: string;
}

const route = useRoute();
const router = useRouter();
const cartStore = useCartStore();
const toastStore = useToastStore();

const orderId = computed(() => String(route.params.id || '').trim());
const isExplicitDemo = computed(
  () => import.meta.env.DEV && Boolean(getDevPaymentPreset(orderId.value)),
);
const queryToken = computed(() =>
  String(route.query.t || route.query.token || '').trim(),
);

const order = ref<PendingPaymentOrder | null>(null);
const loadingOrder = ref(true);
const loadError = ref<string | null>(null);
const orderNotFound = ref(false);
const instructionsError = ref<string | null>(null);
const reloadingInstructions = ref(false);
const reordering = ref(false);
const remainingSeconds = ref(900);
let countdownTimer: number | null = null;
let copyResetTimer: number | null = null;

const copiedField = ref<'amount' | 'account' | null>(null);
const submitting = ref(false);
const uploadError = ref<string | null>(null);
const proofPreviewUrl = ref<string | null>(null);
const proofFileName = ref<string>('');

const paymentSettings = ref<PaymentChannelSettings>(loadPaymentSettings());
const businessProfile = ref<BusinessProfileSettings>(loadBusinessProfile());
const paymentInstructions = ref<{
  archetype?: 'qr_image' | 'account_transfer' | 'pay_on_fulfillment' | string;
  methodName?: string;
  methodDescription?: string | null;
  logoUrl?: string | null;
  instruction?: string;
  bankName?: string;
  accountNumber?: string;
  accountHolder?: string;
  merchantName?: string;
  qrisMerchantName?: string;
  qrisImageUrl?: string | null;
} | null>(null);

function syncOperationalSettings() {
  paymentSettings.value = loadPaymentSettings();
  businessProfile.value = loadBusinessProfile();
}

const bankAccount = computed(() => {
  const bankName =
    paymentInstructions.value?.bankName ??
    (isExplicitDemo.value ? paymentSettings.value.bankName : '');
  const accountNumber =
    paymentInstructions.value?.accountNumber ??
    (isExplicitDemo.value ? paymentSettings.value.bankAccountNumber : '');
  const accountHolder =
    paymentInstructions.value?.accountHolder ??
    (isExplicitDemo.value ? paymentSettings.value.bankAccountHolder : '');
  return {
    bankName,
    accountNumber,
    rawAccountNumber: accountNumber.replace(/[\s-]/g, ''),
    accountHolder,
  };
});

const resolvedQrisImageUrl = computed(() => {
  if (paymentInstructions.value) {
    return paymentInstructions.value.qrisImageUrl ?? null;
  }
  return isExplicitDemo.value ? paymentSettings.value.qrisImageUrl || null : null;
});

const resolvedQrisMerchantName = computed(
  () =>
    paymentInstructions.value?.merchantName ||
    paymentInstructions.value?.qrisMerchantName ||
    businessProfile.value.storeName ||
    'Sangray Kopi & Culture',
);

const resolvedMethodName = computed(
  () =>
    paymentInstructions.value?.methodName?.trim() ||
    order.value?.paymentMethodSnapshot?.name?.trim() ||
    '',
);

const resolvedMethodDescription = computed(
  () =>
    paymentInstructions.value?.methodDescription?.trim() ||
    order.value?.paymentMethodSnapshot?.description?.trim() ||
    '',
);

const resolvedLogoUrl = computed(
  () =>
    paymentInstructions.value?.logoUrl?.trim() ||
    order.value?.paymentMethodSnapshot?.config?.logoUrl?.trim() ||
    null,
);

const isScheduledOrder = computed(
  () =>
    order.value?.deliveryTimingType === 'scheduled' ||
    order.value?.delivery?.deliveryTimingType === 'scheduled',
);

const resolvedPaymentMethodCode = computed(
  () => order.value?.paymentMethodCodeSnapshot || order.value?.paymentMethodCode || '',
);
const resolvedArchetype = computed(
  () =>
    paymentInstructions.value?.archetype ||
    order.value?.paymentMethodSnapshot?.archetype ||
    null,
);
const isQris = computed(() =>
  resolvedArchetype.value
    ? resolvedArchetype.value === 'qr_image'
    : resolvedPaymentMethodCode.value === 'gopay_qris',
);
const isBankTransfer = computed(() =>
  resolvedArchetype.value
    ? resolvedArchetype.value === 'account_transfer'
    : resolvedPaymentMethodCode.value === 'bank_transfer',
);
const isCod = computed(() =>
  resolvedArchetype.value
    ? resolvedArchetype.value === 'pay_on_fulfillment'
    : resolvedPaymentMethodCode.value === 'cash' ||
      resolvedPaymentMethodCode.value === 'cash_pickup',
);
const resolvedRequiresProof = computed<boolean>(() => {
  if (typeof order.value?.paymentMethodSnapshot?.requiresProof === 'boolean') {
    return order.value.paymentMethodSnapshot.requiresProof;
  }
  return isBankTransfer.value;
});
const hasConfiguredBankAccount = computed(() => Boolean(bankAccount.value.accountNumber.trim()));
const paymentMethodLabel = computed(() => {
  if (paymentInstructions.value?.methodName) return paymentInstructions.value.methodName;
  if (order.value?.paymentMethodSnapshot?.name) return order.value.paymentMethodSnapshot.name;
  if (isQris.value) return 'QRIS';
  if (isBankTransfer.value) return 'Transfer Bank';
  if (isCod.value) return 'Bayar di Tempat / Kasir';
  return order.value?.paymentMethodCode || '-';
});
const hasSubmittedPayment = ref(false);
const hasLocalOrderRecord = ref(false);
const isReuploadingProof = ref(false);
const isProofLightboxOpen = ref(false);

// F-H14: Konfirmasi pembayaran murni dari status pembayaran 'paid' di server
const isPaymentConfirmed = computed(() => {
  if (!order.value) return false;
  return order.value.paymentStatus === 'paid';
});

const isOrderPaidOrSubmitted = computed(() => {
  if (!order.value) return false;
  return hasSubmittedPayment.value || isPaymentConfirmed.value;
});

const showSubmittedStatusCard = computed(() => {
  return Boolean(
    order.value &&
      !isExpired.value &&
      (isPaymentConfirmed.value || (isOrderPaidOrSubmitted.value && !isReuploadingProof.value)),
  );
});

const submittedProofImageUrl = computed(
  () => proofPreviewUrl.value || order.value?.paymentProofUrl || null,
);

const canReupload = computed(() => {
  return Boolean(
    order.value &&
      order.value.status === 'awaiting_payment' &&
      (resolvedRequiresProof.value || isQris.value) &&
      hasSubmittedPayment.value &&
      !isPaymentConfirmed.value,
  );
});

const isExpired = computed(() => {
  if (!order.value) return false;
  if (order.value.status === 'cancelled') return true;
  if (isOrderPaidOrSubmitted.value) return false;
  return remainingSeconds.value <= 0;
});

function goToTracking() {
  if (!order.value) return;
  const targetId = orderId.value || order.value.orderNumber;
  const token = order.value.accessToken || queryToken.value;
  router.replace({
    path: `/tracking/${encodeURIComponent(targetId)}`,
    query: token ? { t: token } : undefined,
  });
}

const whatsappExpiredHelpUrl = computed(() => {
  if (!order.value) return '';
  const waNumber = formatOperationalWhatsappNumber(businessProfile.value.cashierWhatsapp);
  if (!waNumber) return '';
  const msg = encodeURIComponent(
    `Halo Kasir ${businessProfile.value.storeName || 'Sangray'}, pesanan #${order.value.orderNumber} dengan total ${formatRupiah(order.value.totalAmount ?? 0)} waktunya habis, namun saya sudah terlanjur melakukan pembayaran. Mohon bantuannya.`,
  );
  return `https://wa.me/${waNumber}?text=${msg}`;
});

const whatsappCashierHelpUrl = computed(() => {
  if (!order.value) return '';
  const waNumber = formatOperationalWhatsappNumber(businessProfile.value.cashierWhatsapp);
  if (!waNumber) return '';
  const msg = encodeURIComponent(
    `Halo Kasir ${businessProfile.value.storeName || 'Sangray'}, saya sudah mengirim bukti pembayaran untuk pesanan #${order.value.orderNumber} (${formatRupiah(order.value.totalAmount ?? 0)}). Mohon dibantu pengecekannya ya.`,
  );
  return `https://wa.me/${waNumber}?text=${msg}`;
});

const formattedCountdown = computed(() => {
  const total = Math.max(0, remainingSeconds.value);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
});

function sanitizeOrderForGuestIndex(updated: PendingPaymentOrder): PendingPaymentOrder {
  const isBase64Proof =
    typeof updated.paymentProofUrl === 'string' &&
    updated.paymentProofUrl.startsWith('data:image');
  return {
    ...updated,
    paymentProofUrl: isBase64Proof ? undefined : updated.paymentProofUrl,
  };
}

function syncUserOrdersEntry(updated: PendingPaymentOrder) {
  try {
    const rawUserOrders = localStorage.getItem('sangray_v2_user_orders');
    const parsed = rawUserOrders ? JSON.parse(rawUserOrders) : [];
    const list: any[] = Array.isArray(parsed) ? parsed : [];
    const sanitized = sanitizeOrderForGuestIndex(updated);
    const idx = list.findIndex(
      (o: any) => o?.orderNumber === updated.orderNumber || o?.id === updated.orderNumber,
    );
    if (idx !== -1) {
      list[idx] = { ...list[idx], ...sanitized };
    } else {
      list.unshift(sanitized);
    }
    safeLocalStorageSetItem('sangray_v2_user_orders', JSON.stringify(list.slice(0, 50)));
  } catch {
    // Abaikan jika JSON user orders korup
  }
}

function markOrderExpiredIfNeeded() {
  if (!order.value) return;
  if (isOrderPaidOrSubmitted.value || order.value.status === 'cancelled') return;

  const updated: PendingPaymentOrder = {
    ...order.value,
    status: 'cancelled',
    cancellationReason: 'payment_expired',
    cancelledAt: new Date().toISOString(),
  };
  order.value = updated;
}

async function fetchInstructionsForOrder(
  id: string,
  resolvedToken: string,
  opts?: { silent?: boolean },
) {
  if (!opts?.silent) {
    instructionsError.value = null;
  }
  try {
    const tokenQuery = `?token=${encodeURIComponent(resolvedToken)}`;
    const instructionsRes = await request<{
      instructions?: {
        archetype?: 'qr_image' | 'account_transfer' | 'pay_on_fulfillment' | string;
        methodName?: string;
        methodDescription?: string | null;
        logoUrl?: string | null;
        instruction?: string;
        bankName?: string;
        accountNumber?: string;
        accountHolder?: string;
        merchantName?: string;
        qrisMerchantName?: string;
        qrisImageUrl?: string | null;
      };
    }>(`/payments/instructions/${encodeURIComponent(id)}${tokenQuery}`);

    if (!instructionsRes?.instructions) {
      throw new Error('Instruksi pembayaran dari server tidak lengkap.');
    }
    paymentInstructions.value = instructionsRes.instructions;
    instructionsError.value = null;
  } catch (err: unknown) {
    if (opts?.silent && paymentInstructions.value) {
      return;
    }
    paymentInstructions.value = null;
    instructionsError.value =
      err instanceof Error && err.message
        ? err.message
        : 'Gagal memuat instruksi pembayaran dari server. Coba muat ulang.';
  }
}

async function handleReloadInstructions() {
  if (!order.value || reloadingInstructions.value) return;
  const resolvedToken = order.value.accessToken || queryToken.value;
  if (!resolvedToken) {
    await loadOrder();
    return;
  }
  reloadingInstructions.value = true;
  try {
    await fetchInstructionsForOrder(order.value.orderNumber, resolvedToken);
  } finally {
    reloadingInstructions.value = false;
  }
}

let isLoadingOrderInFlight = false;

async function loadOrder(opts?: { silent?: boolean }) {
  if (opts?.silent && isLoadingOrderInFlight) return;
  const id = orderId.value;
  hasLocalOrderRecord.value = false;

  if (!opts?.silent) {
    loadingOrder.value = true;
    loadError.value = null;
    orderNotFound.value = false;
    instructionsError.value = null;
    isReuploadingProof.value = false;
    isProofLightboxOpen.value = false;
    proofPreviewUrl.value = null;
    proofFileName.value = '';
    hasSubmittedPayment.value = false;
    uploadError.value = null;
    paymentInstructions.value = null;
  }

  if (isExplicitDemo.value) {
    const preset = getDevPaymentPreset(id);
    if (preset) {
      order.value = {
        ...preset.order,
        items: preset.order.items.map((item) => ({ ...item })),
      };
      paymentInstructions.value = { ...preset.instructions };
      hasSubmittedPayment.value = preset.hasSubmittedPayment;
      proofPreviewUrl.value = preset.proofPreviewUrl;
      proofFileName.value = preset.proofFileName;
      remainingSeconds.value = preset.remainingSeconds;
      loadingOrder.value = false;
      if (
        preset.remainingSeconds > 0 &&
        !preset.hasSubmittedPayment &&
        preset.order.status === 'awaiting_payment'
      ) {
        startCountdown();
      } else {
        stopCountdown();
      }
      return;
    }
  }

  const storedBookmark = id ? findStoredV2Order(id) : null;
  const resolvedToken = queryToken.value || storedBookmark?.accessToken?.trim() || '';

  if (!id || !resolvedToken) {
    if (!opts?.silent) {
      order.value = null;
      orderNotFound.value = true;
      loadError.value = !id
        ? 'Nomor pesanan tidak valid.'
        : 'Token akses pesanan tidak ditemukan. Buka halaman pembayaran melalui tautan atau daftar pesanan Anda.';
      stopCountdown();
    }
    loadingOrder.value = false;
    return;
  }

  isLoadingOrderInFlight = true;
  try {
    const tokenQuery = `?token=${encodeURIComponent(resolvedToken)}`;
    const serverOrder = await request<PendingPaymentOrder>(
      `/orders/${encodeURIComponent(id)}${tokenQuery}`,
    );

    if (!serverOrder || !serverOrder.orderNumber) {
      throw new Error('Data pesanan dari server tidak valid.');
    }

    const loaded: PendingPaymentOrder = {
      ...serverOrder,
      accessToken: resolvedToken,
    };

    const methodCode = loaded.paymentMethodCodeSnapshot || loaded.paymentMethodCode || '';
    const isPayOnFulfillment =
      loaded.paymentMethodSnapshot?.archetype === 'pay_on_fulfillment' ||
      methodCode === 'cash' ||
      methodCode === 'cash_pickup';

    // F-H14 & ADR-013: Pesanan bayar di tempat/kasir tidak diproses di halaman pembayaran online — arahkan ke pelacakan
    if (isPayOnFulfillment) {
      order.value = loaded;
      stopCountdown();
      syncUserOrdersEntry(loaded);
      notifyV2OrdersUpdated();
      router.replace({
        path: `/tracking/${encodeURIComponent(loaded.orderNumber)}`,
        query: { t: resolvedToken },
      });
      return;
    }

    // Muat instruksi pembayaran secara eksplisit (tanpa fallback diam-diam bila gagal)
    if (
      loaded.status !== 'cancelled' &&
      loaded.paymentStatus !== 'paid' &&
      !(opts?.silent && paymentInstructions.value)
    ) {
      await fetchInstructionsForOrder(id, resolvedToken, { silent: opts?.silent });
    }

    hasLocalOrderRecord.value = true;
    orderNotFound.value = false;
    loadError.value = null;

    hasSubmittedPayment.value = Boolean(
      (typeof loaded.paymentSubmittedAt === 'string' && loaded.paymentSubmittedAt.trim().length > 0) ||
        (typeof loaded.paymentProofUrl === 'string' && loaded.paymentProofUrl.trim().length > 0),
    );

    if (loaded.paymentProofUrl && !proofPreviewUrl.value) {
      proofPreviewUrl.value = loaded.paymentProofUrl;
    }

    order.value = loaded;
    if (!opts?.silent && route.query.mode === 'attach-proof' && canReupload.value) {
      isReuploadingProof.value = true;
    }
    syncUserOrdersEntry(loaded);
    notifyV2OrdersUpdated();

    if (loaded.status === 'cancelled') {
      remainingSeconds.value = 0;
      stopCountdown();
      return;
    }

    if (isOrderPaidOrSubmitted.value) {
      stopCountdown();
      return;
    }

    const durationSec = methodCode === 'bank_transfer' ? 30 * 60 : 15 * 60;
    if (loaded.paymentExpiresAt) {
      const expiresMs = new Date(loaded.paymentExpiresAt).getTime();
      if (Number.isFinite(expiresMs)) {
        const diffSec = Math.floor((expiresMs - Date.now()) / 1000);
        if (diffSec > 0) {
          remainingSeconds.value = diffSec;
        } else {
          remainingSeconds.value = 0;
          markOrderExpiredIfNeeded();
        }
      } else {
        remainingSeconds.value = durationSec;
      }
    } else if (loaded.createdAt) {
      const elapsed = Math.floor((Date.now() - new Date(loaded.createdAt).getTime()) / 1000);
      if (Number.isFinite(elapsed) && elapsed >= 0 && elapsed < durationSec) {
        remainingSeconds.value = durationSec - elapsed;
      } else if (elapsed >= durationSec) {
        remainingSeconds.value = 0;
        markOrderExpiredIfNeeded();
      } else {
        remainingSeconds.value = durationSec;
      }
    } else {
      remainingSeconds.value = durationSec;
    }

    startCountdown();
  } catch (err: unknown) {
    if (!opts?.silent) {
      order.value = null;
      orderNotFound.value = true;
      loadError.value =
        err instanceof Error && err.message
          ? err.message
          : 'Gagal memuat data pembayaran dari server.';
      stopCountdown();
    }
  } finally {
    isLoadingOrderInFlight = false;
    loadingOrder.value = false;
  }
}

function startCountdown() {
  stopCountdown();
  if (!order.value || isOrderPaidOrSubmitted.value || order.value.status === 'cancelled') return;
  if (remainingSeconds.value <= 0) return;
  countdownTimer = window.setInterval(() => {
    if (isOrderPaidOrSubmitted.value || order.value?.status === 'cancelled') {
      stopCountdown();
      return;
    }
    if (remainingSeconds.value > 0) {
      remainingSeconds.value -= 1;
      if (remainingSeconds.value <= 0) {
        stopCountdown();
        markOrderExpiredIfNeeded();
      }
    } else {
      stopCountdown();
      markOrderExpiredIfNeeded();
    }
  }, 1000);
}

function stopCountdown() {
  if (countdownTimer !== null) {
    window.clearInterval(countdownTimer);
    countdownTimer = null;
  }
}

function toSafeBigIntAmount(val: unknown, allowNegative = false): bigint {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0n;
  const rounded = Math.round(num);
  return BigInt(allowNegative ? rounded : Math.max(0, rounded));
}

async function handleReorder() {
  if (reordering.value) return;
  const items = Array.isArray(order.value?.items) ? order.value.items : [];
  if (items.length === 0) {
    router.push('/menu');
    return;
  }

  reordering.value = true;
  let catalogProducts: V2CatalogProduct[] = [];
  try {
    const catalog = await fetchPublicCatalog({ availableOnly: true });
    catalogProducts = catalog.products;
  } catch (err: unknown) {
    toastStore.error(
      'Gagal memuat katalog menu',
      err instanceof Error && err.message
        ? err.message
        : 'Periksa koneksi internet Anda lalu coba lagi.',
    );
    reordering.value = false;
    return;
  }

  try {
    const preparedItems: Array<{
      cartItemId: string;
      productId: string;
      productName: string;
      basePrice: bigint;
      variantId?: string;
      variantName?: string;
      variantAdjustment: bigint;
      selectedAddons: Array<{ optionId: string; groupName?: string; name: string; price: bigint }>;
      unitPrice: bigint;
      quantity: number;
      note?: string;
      isPreorder: boolean;
      preorderLeadDays?: number;
      preorderNote?: string;
      poBatchId?: string;
    }> = [];

    let unavailableItemsCount = 0;
    let unavailableAddonsCount = 0;

    for (const it of items) {
      if (!it) continue;
      const product = catalogProducts.find(
        (p) => p.id === it.productId || p.slug === it.productId,
      );
      if (!product || !product.isActive || !product.isAvailable) {
        unavailableItemsCount += 1;
        continue;
      }

      const activeVariants = (product.variants || []).filter((v) => v.isAvailable !== false);
      let matchedVariant =
        activeVariants.find((v) => v.id === it.variantId) ??
        activeVariants.find(
          (v) =>
            it.variantNameSnapshot &&
            v.name.trim().toLowerCase() === String(it.variantNameSnapshot).trim().toLowerCase(),
        );

      // Jika produk memiliki varian tetapi varian pesanan lama tidak lagi aktif, fallback ke varian aktif pertama
      if (!matchedVariant && activeVariants.length > 0) {
        matchedVariant = activeVariants[0];
      }

      // Jika produk wajib varian namun seluruh varian tidak tersedia, lewati item
      if ((product.variants || []).length > 0 && !matchedVariant) {
        unavailableItemsCount += 1;
        continue;
      }

      const activeAddonOptions = (product.addonGroups || [])
        .filter((g) => {
          if (g.isActive === false) return false;
          if (
            matchedVariant &&
            Array.isArray(g.visibleVariantIds) &&
            g.visibleVariantIds.length > 0 &&
            !g.visibleVariantIds.includes(matchedVariant.id)
          ) {
            return false;
          }
          return true;
        })
        .flatMap((g) =>
          (g.options || [])
            .filter((o) => o.isAvailable !== false)
            .map((o) => ({ groupName: g.name, option: o })),
        );

      const rawAddons = Array.isArray(it.addons)
        ? it.addons
        : Array.isArray(it.selectedAddons)
          ? it.selectedAddons
          : [];

      const selectedAddons: Array<{
        optionId: string;
        groupName?: string;
        name: string;
        price: bigint;
      }> = [];
      const seenOptionIds = new Set<string>();

      for (const a of rawAddons) {
        if (!a) continue;
        // F-H18: Baca addonOptionId || optionId (bukan a.id yang merupakan row ID order_item_addons)
        const rawOptionId = String(a.addonOptionId || a.optionId || '').trim();
        const rawName = String(a.addonNameSnapshot || a.name || a.addonOptionNameSnapshot || '')
          .trim()
          .toLowerCase();

        const matched =
          (isUuid(rawOptionId)
            ? activeAddonOptions.find((x) => x.option.id === rawOptionId)
            : undefined) ??
          (rawName
            ? activeAddonOptions.find((x) => x.option.name.trim().toLowerCase() === rawName)
            : undefined);

        if (matched && !seenOptionIds.has(matched.option.id)) {
          seenOptionIds.add(matched.option.id);
          selectedAddons.push({
            optionId: matched.option.id,
            groupName: matched.groupName,
            name: matched.option.name,
            price: toSafeBigIntAmount(matched.option.price ?? 0),
          });
        } else if (!matched) {
          unavailableAddonsCount += 1;
        }
      }

      const basePrice = toSafeBigIntAmount(product.price ?? 0);
      const variantAdjustment = matchedVariant
        ? toSafeBigIntAmount(matchedVariant.priceAdjustment ?? 0, true)
        : 0n;
      const addonsTotal = selectedAddons.reduce((sum, a) => sum + a.price, 0n);
      const computedUnit = basePrice + variantAdjustment + addonsTotal;
      const unitPrice = computedUnit > 0n ? computedUnit : 0n;

      preparedItems.push({
        cartItemId: `${product.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: product.id,
        productName: product.name,
        basePrice,
        variantId: matchedVariant?.id,
        variantName: matchedVariant?.name,
        variantAdjustment,
        selectedAddons,
        unitPrice,
        quantity: Math.min(
          50,
          Math.max(1, Math.floor(Number.isFinite(Number(it.quantity)) ? Number(it.quantity) : 1)),
        ),
        note: it.note || undefined,
        isPreorder: Boolean(product.isPreorder),
        preorderLeadDays: product.preorderLeadDays ?? undefined,
        preorderNote: product.preorderNote ?? undefined,
        poBatchId: (product as { poBatchId?: string | null }).poBatchId ?? it.poBatchId ?? undefined,
      });
    }

    if (preparedItems.length === 0) {
      toastStore.error(
        'Menu tidak lagi tersedia',
        'Semua menu pada pesanan ini sedang habis atau tidak aktif. Silakan pilih dari katalog menu.',
      );
      router.push('/menu');
      return;
    }

    cartStore.clearCart();
    for (const item of preparedItems) {
      cartStore.addItem(item);
    }

    if (unavailableItemsCount > 0 || unavailableAddonsCount > 0) {
      const notes: string[] = [];
      if (unavailableItemsCount > 0) {
        notes.push(`${unavailableItemsCount} menu tidak lagi aktif dilewati`);
      }
      if (unavailableAddonsCount > 0) {
        notes.push(`${unavailableAddonsCount} topping/add-on tidak tersedia disesuaikan`);
      }
      toastStore.success(
        `${preparedItems.length} menu dimasukkan ke keranjang`,
        notes.join(' • '),
      );
    } else {
      toastStore.success('Pesanan sebelumnya dikembalikan ke keranjang');
    }

    router.push('/checkout');
  } finally {
    reordering.value = false;
  }
}

function clearCopyResetTimer() {
  if (copyResetTimer !== null) {
    window.clearTimeout(copyResetTimer);
    copyResetTimer = null;
  }
}

async function handleCopy(value: string, field: 'amount' | 'account') {
  if (!value) return;
  try {
    await navigator.clipboard.writeText(value);
    copiedField.value = field;
    toastStore.copied(field === 'amount' ? 'Nominal tagihan tersalin' : 'Nomor rekening tersalin');
    clearCopyResetTimer();
    copyResetTimer = window.setTimeout(() => {
      if (copiedField.value === field) copiedField.value = null;
      copyResetTimer = null;
    }, 1800);
  } catch {
    toastStore.error('Gagal menyalin ke clipboard', 'Salin secara manual dari layar.');
  }
}

function handleProofSelected(payload: { previewUrl: string | null; fileName: string }) {
  proofPreviewUrl.value = payload.previewUrl;
  proofFileName.value = payload.fileName;
}

async function handleSubmitPayment() {
  if (!order.value || submitting.value || (isExpired.value && !canReupload.value)) return;
  if (isQris.value && isOrderPaidOrSubmitted.value && !canReupload.value) return;
  if (isPaymentConfirmed.value || isCod.value) return;
  if (instructionsError.value) {
    toastStore.error('Instruksi pembayaran belum termuat', 'Muat ulang instruksi terlebih dahulu.');
    return;
  }

  if (!isQris.value && !isBankTransfer.value) {
    toastStore.error('Metode pembayaran tidak dikenali', 'Muat ulang instruksi atau hubungi kasir.');
    return;
  }

  if (isQris.value && !resolvedQrisImageUrl.value) {
    toastStore.error('QRIS belum tersedia', 'Silakan gunakan Transfer Bank atau hubungi kasir.');
    return;
  }

  if (isBankTransfer.value && !hasConfiguredBankAccount.value) {
    toastStore.error('Rekening transfer belum tersedia', 'Silakan hubungi kasir.');
    return;
  }

  if (resolvedRequiresProof.value || isReuploadingProof.value) {
    if (!proofPreviewUrl.value) {
      uploadError.value = 'Wajib unggah foto/screenshot bukti pembayaran terlebih dahulu.';
      toastStore.error('Unggah bukti pembayaran terlebih dahulu');
      return;
    }
    if (!/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(proofPreviewUrl.value.trim())) {
      uploadError.value =
        'Format bukti pembayaran tidak valid. Unggah ulang gambar JPG, PNG, atau WEBP.';
      toastStore.error('Format bukti pembayaran tidak valid');
      return;
    }
  }

  const orderNum = order.value.orderNumber;
  const accessToken =
    order.value.accessToken ||
    queryToken.value ||
    findStoredV2Order(orderNum)?.accessToken ||
    '';

  if (!isExplicitDemo.value && !accessToken) {
    uploadError.value =
      'Token akses pesanan tidak ditemukan. Buka ulang halaman dari tautan pesanan Anda.';
    toastStore.error('Token akses tidak ditemukan');
    return;
  }

  submitting.value = true;
  uploadError.value = null;

  try {
    let updatedOrder: PendingPaymentOrder;

    if (!isExplicitDemo.value) {
      const tokenQuery = `?token=${encodeURIComponent(accessToken)}`;
      const serverOrder = await request<PendingPaymentOrder>(
        `/orders/${encodeURIComponent(orderNum)}/payment-proof${tokenQuery}`,
        {
          method: 'POST',
          body: JSON.stringify({
            paymentProofUrl: proofPreviewUrl.value || null,
            accessToken,
          }),
        },
      );

      if (!serverOrder || !serverOrder.orderNumber) {
        throw new Error('Respons server tidak valid saat menyimpan konfirmasi pembayaran.');
      }

      // Jadikan respons API sebagai satu-satunya sumber kebenaran status bukti bayar
      updatedOrder = {
        ...order.value,
        ...serverOrder,
        accessToken,
      };
      hasSubmittedPayment.value = Boolean(
        (typeof serverOrder.paymentSubmittedAt === 'string' &&
          serverOrder.paymentSubmittedAt.trim().length > 0) ||
          (typeof serverOrder.paymentProofUrl === 'string' &&
            serverOrder.paymentProofUrl.trim().length > 0),
      );
    } else {
      const submittedAt = new Date().toISOString();
      updatedOrder = {
        ...order.value,
        status: 'awaiting_payment',
        paymentProofUrl: proofPreviewUrl.value || order.value.paymentProofUrl,
        paymentSubmittedAt: submittedAt,
      };
      hasSubmittedPayment.value = true;
    }

    order.value = updatedOrder;
    isReuploadingProof.value = false;
    if (hasSubmittedPayment.value) {
      stopCountdown();
    }
    syncUserOrdersEntry(updatedOrder);
    notifyV2OrdersUpdated();

    toastStore.success(
      resolvedRequiresProof.value
        ? 'Bukti pembayaran berhasil dikirim!'
        : 'Konfirmasi pembayaran terkirim!',
    );

    goToTracking();
  } catch (err: unknown) {
    const errMsg =
      err instanceof Error && err.message
        ? err.message
        : 'Gagal mengirim konfirmasi pembayaran ke server. Silakan coba lagi.';
    uploadError.value = errMsg;
    toastStore.error('Gagal mengirim konfirmasi pembayaran', errMsg);
    if ((err as { statusCode?: number } | null)?.statusCode === 409) {
      void loadOrder({ silent: true });
    }
  } finally {
    submitting.value = false;
  }
}

let paymentEventSource: EventSource | null = null;
let activePaymentStreamKey = '';
let paymentFallbackPollTimer: ReturnType<typeof setInterval> | null = null;

function stopPaymentFallbackPolling() {
  if (paymentFallbackPollTimer !== null) {
    clearInterval(paymentFallbackPollTimer);
    paymentFallbackPollTimer = null;
  }
}

function startPaymentFallbackPolling() {
  if (paymentFallbackPollTimer !== null) return;
  paymentFallbackPollTimer = setInterval(() => {
    void loadOrder({ silent: true });
  }, 15_000);
}

function closePaymentStream() {
  stopPaymentFallbackPolling();
  if (paymentEventSource) {
    paymentEventSource.close();
    paymentEventSource = null;
  }
  activePaymentStreamKey = '';
}

function ensurePaymentStream() {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') return;
  if (
    isExplicitDemo.value ||
    !order.value ||
    isPaymentConfirmed.value ||
    order.value.status === 'cancelled' ||
    isExpired.value
  ) {
    closePaymentStream();
    return;
  }

  const orderNum = order.value.orderNumber;
  const accessToken =
    order.value.accessToken ||
    queryToken.value ||
    findStoredV2Order(orderNum)?.accessToken ||
    '';
  if (!orderNum || !accessToken) {
    closePaymentStream();
    return;
  }

  const streamKey = `${orderNum}::${accessToken}`;
  if (paymentEventSource && activePaymentStreamKey === streamKey) return;

  closePaymentStream();
  activePaymentStreamKey = streamKey;
  const url = `/api/v1/orders/${encodeURIComponent(orderNum)}/stream?token=${encodeURIComponent(accessToken)}`;
  const es = new EventSource(url);
  paymentEventSource = es;

  es.onopen = () => {
    if (paymentEventSource !== es) return;
    stopPaymentFallbackPolling();
  };

  es.onerror = () => {
    if (paymentEventSource !== es) return;
    startPaymentFallbackPolling();
  };

  es.addEventListener('order_update', () => {
    if (paymentEventSource !== es) return;
    void loadOrder({ silent: true });
  });
}

function handleWindowSync() {
  syncOperationalSettings();
  if (order.value || orderNotFound.value) {
    void loadOrder({ silent: true });
  }
}

function handleVisibilitySync() {
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
    handleWindowSync();
  }
}

function handleProofLightboxKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    isProofLightboxOpen.value = false;
  }
}

watch(isProofLightboxOpen, (open) => {
  if (typeof window === 'undefined') return;
  if (open) {
    window.addEventListener('keydown', handleProofLightboxKeydown);
  } else {
    window.removeEventListener('keydown', handleProofLightboxKeydown);
  }
});

watch(orderId, () => {
  closePaymentStream();
  void loadOrder();
});

watch(
  () => [
    order.value?.orderNumber,
    order.value?.status,
    order.value?.paymentStatus,
    isExpired.value,
    queryToken.value,
  ],
  () => {
    ensurePaymentStream();
  },
);

onMounted(() => {
  syncOperationalSettings();
  void fetchOperationalSettingsFromApi().then(() => {
    syncOperationalSettings();
  });
  void loadOrder();
  window.addEventListener('focus', handleWindowSync);
  window.addEventListener('storage', handleWindowSync);
  document.addEventListener('visibilitychange', handleVisibilitySync);
});

function handleBack(): void {
  const backTarget =
    typeof window !== 'undefined' ? (window.history.state as { back?: unknown } | null)?.back : null;
  if (
    typeof backTarget === 'string' &&
    (backTarget.startsWith('/pesanan') || backTarget.startsWith('/tracking'))
  ) {
    router.back();
    return;
  }
  void router.push('/');
}

onUnmounted(() => {
  closePaymentStream();
  stopCountdown();
  clearCopyResetTimer();
  window.removeEventListener('keydown', handleProofLightboxKeydown);
  window.removeEventListener('focus', handleWindowSync);
  window.removeEventListener('storage', handleWindowSync);
  document.removeEventListener('visibilitychange', handleVisibilitySync);
});
</script>

<template>
  <div
    class="min-h-screen bg-[#F3F7F4] text-gray-900 font-sans max-w-md mx-auto relative"
    :class="order && !isExpired ? 'pb-28' : 'pb-6'"
  >
    <!-- 1. TOPBAR MENYATU -->
    <header class="sticky top-0 z-30 bg-[#F3F7F4]/95 backdrop-blur-md border-b border-[#DFE7E1] px-4 py-3 flex items-center gap-3">
      <button
        type="button"
        @click="handleBack"
        aria-label="Kembali ke beranda"
        class="h-9 w-9 rounded-full bg-white border border-gray-200/90 flex items-center justify-center text-gray-800 hover:bg-gray-50 active:scale-95 transition-[background-color,transform] cursor-pointer shrink-0 shadow-2xs"
      >
        <ArrowLeft class="h-4 w-4 stroke-[2.2]" />
      </button>

      <div class="min-w-0 flex-1">
        <h1 class="text-base font-black text-gray-900 tracking-tight leading-tight">
          Pembayaran
        </h1>
        <p class="text-[11px] font-medium text-gray-500 truncate">
          {{ businessProfile.branchName || 'Sangray • Soreang' }}
        </p>
      </div>

      <span
        v-if="order"
        class="px-2.5 py-1 rounded-full bg-white border border-gray-200 text-[11px] font-mono font-bold text-gray-800 tabular-nums shrink-0 select-text"
      >
        #{{ order.orderNumber }}
      </span>
    </header>

    <!-- LOADING STATE -->
    <main v-if="loadingOrder && !order" class="p-4">
      <section class="rounded-3xl bg-white border border-gray-200/80 p-6 shadow-2xs text-center space-y-3">
        <Loader2 class="h-7 w-7 text-[#0F3822] animate-spin mx-auto" />
        <p class="text-xs font-semibold text-gray-600">
          Memuat detail pembayaran dari server...
        </p>
      </section>
    </main>

    <!-- NOT FOUND / ERROR STATE (TANPA SILENT FALLBACK) -->
    <main v-else-if="orderNotFound || !order" class="p-4">
      <section class="rounded-3xl bg-white border border-gray-200/80 p-6 shadow-2xs text-center space-y-4">
        <div class="h-12 w-12 rounded-2xl bg-amber-50 text-amber-700 mx-auto flex items-center justify-center">
          <AlertCircle class="h-6 w-6 stroke-[2.2]" />
        </div>
        <div class="space-y-1.5">
          <h2 class="text-base font-black text-gray-900 tracking-tight">
            Pesanan Tidak Ditemukan
          </h2>
          <p class="text-xs text-gray-600 leading-relaxed">
            {{
              loadError ||
              (orderId
                ? `Data pembayaran untuk nomor pesanan #${orderId} tidak ditemukan atau token akses tidak valid.`
                : 'Data pembayaran tidak ditemukan.')
            }}
          </p>
        </div>
        <div class="space-y-2.5 pt-1">
          <button
            type="button"
            @click="loadOrder()"
            class="w-full h-11 rounded-full bg-[#0F3822] text-white text-xs font-extrabold flex items-center justify-center gap-2 hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,transform] cursor-pointer shadow-2xs"
          >
            <RefreshCw class="h-4 w-4" />
            <span>Coba Muat Ulang</span>
          </button>
          <button
            type="button"
            @click="router.push('/pesanan')"
            class="w-full h-11 rounded-full bg-[#F0F5F2] border border-[#D5E3D8] text-[#0F3822] text-xs font-extrabold flex items-center justify-center gap-2 hover:bg-[#E4EFE8] active:scale-[0.98] transition-[background-color,transform] cursor-pointer"
          >
            <ReceiptText class="h-4 w-4" />
            <span>Lihat Daftar Pesanan</span>
          </button>
          <button
            type="button"
            @click="router.push('/')"
            class="w-full h-11 rounded-full bg-white border border-gray-200 text-gray-700 text-xs font-bold flex items-center justify-center gap-2 hover:bg-gray-50 active:scale-[0.98] transition-[background-color,transform] cursor-pointer"
          >
            <Home class="h-4 w-4 text-[#0F3822]" />
            <span>Kembali ke Beranda</span>
          </button>
        </div>
      </section>
    </main>

    <main v-else class="p-4 space-y-4">
      <!-- 2A. KARTU EXPIRED STATE (BERSIH & TUNGGAL) -->
      <PaymentExpiredCard
        v-if="isExpired && !canReupload"
        :total-amount="order.totalAmount"
        :payment-method-label="paymentMethodLabel"
        :whatsapp-help-url="whatsappExpiredHelpUrl"
        @reorder="handleReorder"
      />

      <!-- 2B. KARTU RINGKASAN TAGIHAN & COUNTDOWN (AKTIF) -->
      <section v-else class="rounded-3xl bg-white border border-gray-200/80 p-4 shadow-2xs space-y-3.5">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-bold uppercase tracking-wider text-gray-500 whitespace-nowrap">
            {{ isOrderPaidOrSubmitted ? 'Status Pembayaran' : 'Batas Waktu Bayar' }}
          </span>
          <span
            class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold tabular-nums whitespace-nowrap shrink-0"
            :class="
              isPaymentConfirmed
                ? 'bg-emerald-100 text-[#0F3822]'
                : isOrderPaidOrSubmitted
                  ? 'bg-amber-100 text-amber-900'
                  : remainingSeconds <= 180
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-[#E5ECE7] text-[#0F3822]'
            "
          >
            <CheckCircle2 v-if="isPaymentConfirmed" class="h-3.5 w-3.5 stroke-[2.2] shrink-0" />
            <Clock v-else class="h-3.5 w-3.5 stroke-[2.2] shrink-0" />
            <span>
              {{
                isPaymentConfirmed
                  ? 'Terverifikasi'
                  : isOrderPaidOrSubmitted
                    ? 'Menunggu Verifikasi'
                    : formattedCountdown
              }}
            </span>
          </span>
        </div>

        <div class="rounded-2xl bg-[#F7FAF8] border border-gray-200/70 p-3.5 space-y-2.5">
          <div>
            <p class="text-[11px] font-semibold text-gray-500">Total Tagihan</p>
            <p
              v-if="isOrderPaidOrSubmitted"
              class="mt-1 text-2xl font-black text-[#0F3822] tabular-nums tracking-tight whitespace-nowrap leading-tight"
            >
              {{ formatRupiah(order.totalAmount) }}
            </p>
            <button
              v-else
              type="button"
              @click="handleCopy(String(order.totalAmount), 'amount')"
              :aria-label="`Salin total tagihan ${formatRupiah(order.totalAmount)}`"
              class="group mt-0.5 inline-flex items-start gap-1.5 min-h-[44px] py-0.5 text-left cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] active:scale-[0.98] transition-transform"
            >
              <span class="text-2xl font-black text-[#0F3822] tabular-nums tracking-tight whitespace-nowrap leading-tight">
                {{ formatRupiah(order.totalAmount) }}
              </span>
              <span
                class="inline-flex items-center gap-1 -mt-0.5 px-1 py-0.5 rounded-md transition-colors"
                :class="
                  copiedField === 'amount'
                    ? 'bg-[#E5ECE7] text-[#0F3822]'
                    : 'text-[#0F3822]/70 group-hover:text-[#0F3822]'
                "
              >
                <Check v-if="copiedField === 'amount'" class="h-3.5 w-3.5 stroke-[2.5]" />
                <Copy v-else class="h-3.5 w-3.5 stroke-[2.2]" />
                <span v-if="copiedField === 'amount'" class="text-[10px] font-bold">Tersalin</span>
              </span>
            </button>
          </div>

          <div
            v-if="isOrderPaidOrSubmitted"
            class="pt-2.5 border-t border-gray-200/70 flex items-center gap-2.5"
          >
            <PaymentMethodLogo
              :logo-url="resolvedLogoUrl"
              :archetype="resolvedArchetype || (isBankTransfer ? 'account_transfer' : 'qr_image')"
              :alt="paymentMethodLabel"
              size="sm"
            />
            <div class="min-w-0">
              <p class="text-[10px] font-semibold text-gray-500">Metode Pembayaran</p>
              <p class="text-xs font-extrabold text-gray-900 leading-snug">
                {{ paymentMethodLabel }}
              </p>
            </div>
          </div>
        </div>
      </section>

      <!-- Banner Kembali ke Status Saat Mode Ganti Bukti -->
      <div
        v-if="!isExpired && isReuploadingProof"
        class="rounded-2xl bg-amber-50/90 border border-amber-200/80 px-3.5 py-2.5 flex items-center justify-between gap-2"
      >
        <p class="text-[11px] font-semibold text-amber-950">
          Pilih foto bukti baru di bawah lalu kirim ulang.
        </p>
        <button
          type="button"
          @click="isReuploadingProof = false"
          class="px-2.5 py-1 rounded-full bg-white border border-amber-300 text-[11px] font-bold text-amber-900 hover:bg-amber-100/60 cursor-pointer shrink-0"
        >
          Batal
        </button>
      </div>

      <!-- 3A-SUBMITTED. STATUS MENUNGGU VERIFIKASI / TERVERIFIKASI (KONSISTEN QRIS & TRANSFER) -->
      <section
        v-if="showSubmittedStatusCard"
        class="rounded-3xl bg-white border border-gray-200/80 p-5 shadow-2xs space-y-4 text-center"
      >
        <div
          class="h-12 w-12 rounded-2xl mx-auto flex items-center justify-center"
          :class="isPaymentConfirmed ? 'bg-emerald-50 text-[#0F3822]' : 'bg-amber-50 text-amber-700'"
        >
          <CheckCircle2 v-if="isPaymentConfirmed" class="h-6 w-6 stroke-[2.2]" />
          <Clock v-else class="h-6 w-6 stroke-[2.2]" />
        </div>

        <div class="space-y-1.5">
          <h2 class="text-base font-black text-gray-900 tracking-tight">
            {{ isPaymentConfirmed ? 'Pembayaran terverifikasi' : 'Bukti pembayaran diterima' }}
          </h2>
          <p class="text-xs text-gray-600 leading-relaxed">
            <template v-if="isPaymentConfirmed">
              Pembayaranmu sudah dikonfirmasi kasir {{ businessProfile.storeName || 'Sangray' }}. Pantau progres pesananmu langsung di halaman pelacakan.
            </template>
            <template v-else-if="isScheduledOrder">
              Kasir {{ businessProfile.storeName || 'Sangray' }} akan mengecek pembayaranmu dan mengunci jadwal pesanan. Biasanya butuh 1–5 menit di jam buka.
            </template>
            <template v-else>
              Kasir {{ businessProfile.storeName || 'Sangray' }} sedang mengecek pembayaranmu. Biasanya butuh 1–5 menit di jam buka.
            </template>
          </p>
        </div>

        <!-- Preview Bukti Terkirim -->
        <div
          v-if="submittedProofImageUrl"
          class="rounded-2xl bg-[#F7FAF8] border border-gray-200/80 p-3 text-left"
        >
          <div class="flex items-center gap-3">
            <button
              type="button"
              @click="isProofLightboxOpen = true"
              aria-label="Perbesar bukti pembayaran yang dikirim"
              class="relative h-14 w-14 rounded-xl overflow-hidden border border-gray-200 bg-white shrink-0 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            >
              <img
                :src="submittedProofImageUrl"
                alt="Bukti pembayaran terkirim"
                class="h-full w-full object-cover"
              />
              <span
                class="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white"
              >
                <ZoomIn class="h-4 w-4" />
              </span>
            </button>
            <div class="min-w-0 flex-1">
              <p class="text-xs font-extrabold text-gray-900">Bukti pembayaran terkirim</p>
              <p class="text-[11px] text-gray-500 truncate mt-0.5">
                {{ proofFileName || 'Ketuk gambar untuk memperbesar' }}
              </p>
            </div>
            <button
              type="button"
              @click="isProofLightboxOpen = true"
              class="px-2.5 py-1.5 rounded-full bg-white border border-gray-200 text-[11px] font-bold text-[#0F3822] hover:bg-[#EFF5F1] active:scale-[0.98] transition-[background-color,transform] cursor-pointer shrink-0"
            >
              Lihat
            </button>
          </div>
        </div>

        <!-- Aksi Sekunder & Recovery (Khusus Saat Menunggu Verifikasi) -->
        <div
          v-if="!isPaymentConfirmed && (canReupload || whatsappCashierHelpUrl)"
          class="flex items-center gap-2 pt-1"
        >
          <button
            v-if="canReupload"
            type="button"
            @click="isReuploadingProof = true"
            class="flex-1 h-10 px-3 rounded-full bg-[#F7FAF8] border border-gray-200 text-gray-800 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#EFF5F1] active:scale-[0.98] transition-[background-color,transform] cursor-pointer"
          >
            <Upload class="h-3.5 w-3.5 text-[#0F3822]" />
            <span>Ganti Bukti</span>
          </button>

          <a
            v-if="whatsappCashierHelpUrl"
            :href="whatsappCashierHelpUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="flex-1 h-10 px-3 rounded-full bg-[#E5ECE7] text-[#0F3822] text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#D5E3D8] active:scale-[0.98] transition-[background-color,transform]"
          >
            <MessageCircle class="h-3.5 w-3.5" />
            <span>Chat Kasir</span>
          </a>
        </div>
      </section>

      <!-- 3A-ERROR. GAGAL MEMUAT INSTRUKSI PEMBAYARAN -->
      <section
        v-else-if="!isExpired && instructionsError"
        role="alert"
        class="rounded-3xl bg-white border border-rose-200/80 p-5 shadow-2xs space-y-3.5 text-center"
      >
        <div class="h-11 w-11 rounded-2xl bg-rose-50 text-rose-700 mx-auto flex items-center justify-center">
          <AlertCircle class="h-5 w-5 stroke-[2.2]" />
        </div>
        <div class="space-y-1">
          <h2 class="text-sm font-black text-gray-900">Gagal Memuat Instruksi Pembayaran</h2>
          <p class="text-xs text-gray-600 leading-relaxed">
            {{ instructionsError }}
          </p>
        </div>
        <button
          type="button"
          :disabled="reloadingInstructions"
          @click="handleReloadInstructions"
          class="w-full h-11 rounded-full bg-[#0F3822] text-white text-xs font-extrabold flex items-center justify-center gap-2 hover:bg-[#174E31] active:scale-[0.98] disabled:opacity-60 transition-[background-color,transform] cursor-pointer shadow-2xs"
        >
          <Loader2 v-if="reloadingInstructions" class="h-4 w-4 animate-spin" />
          <RefreshCw v-else class="h-4 w-4" />
          <span>{{ reloadingInstructions ? 'Memuat Ulang...' : 'Muat Ulang Instruksi' }}</span>
        </button>
      </section>

      <!-- 3A. MODE QRIS -->
      <PaymentQrisCard
        v-else-if="!isExpired && isQris"
        :order-number="order.orderNumber"
        :total-amount="order.totalAmount"
        :method-name="resolvedMethodName"
        :method-description="resolvedMethodDescription"
        :logo-url="resolvedLogoUrl"
        :qris-image-url="resolvedQrisImageUrl"
        :merchant-name="resolvedQrisMerchantName"
        :instruction="paymentInstructions?.instruction"
        :requires-proof="resolvedRequiresProof"
        :can-reupload="canReupload"
        :proof-preview-url="proofPreviewUrl"
        :proof-file-name="proofFileName"
        :upload-error="uploadError"
        @downloaded="toastStore.success($event)"
        @file-selected="handleProofSelected"
        @upload-error="uploadError = $event"
      />

      <!-- 3B. MODE TRANSFER BANK -->
      <PaymentBankTransferCard
        v-else-if="!isExpired && isBankTransfer"
        :order-number="order.orderNumber"
        :method-name="resolvedMethodName"
        :method-description="resolvedMethodDescription"
        :logo-url="resolvedLogoUrl"
        :can-reupload="canReupload"
        :bank-account="bankAccount"
        :instruction="paymentInstructions?.instruction"
        :requires-proof="resolvedRequiresProof"
        :copied-account="copiedField === 'account'"
        :proof-preview-url="proofPreviewUrl"
        :proof-file-name="proofFileName"
        :upload-error="uploadError"
        @copy-account="handleCopy($event, 'account')"
        @file-selected="handleProofSelected"
        @upload-error="uploadError = $event"
      />

      <!-- 4. JAMINAN KEAMANAN RINGKAS -->
      <div
        v-if="!isExpired && !isOrderPaidOrSubmitted"
        class="rounded-2xl bg-[#EAF1EC] border border-[#D5E3D8] p-3 flex items-start gap-2.5"
      >
        <ShieldCheck class="h-4 w-4 text-[#0F3822] shrink-0 mt-0.5" />
        <p class="text-[11px] text-gray-600 leading-relaxed">
          <template v-if="isScheduledOrder">
            Setelah konfirmasi dikirim, kasir {{ businessProfile.storeName || 'Sangray' }} akan memverifikasi pembayaran dan mengunci jadwal pesananmu.
          </template>
          <template v-else>
            Setelah konfirmasi dikirim, kasir {{ businessProfile.storeName || 'Sangray' }} akan memverifikasi pembayaran sebelum pesananmu diproses di dapur.
          </template>
        </p>
      </div>
    </main>

    <!-- 5. STICKY BOTTOM CTA -->
    <div
      v-if="order && !isExpired"
      class="fixed bottom-0 left-0 right-0 z-30 mx-auto max-w-md bg-[#F3F7F4]/95 backdrop-blur-md border-t border-[#DFE7E1] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      <button
        v-if="showSubmittedStatusCard"
        type="button"
        @click="goToTracking"
        class="w-full h-12 rounded-full bg-[#0F3822] text-white text-sm font-extrabold flex items-center justify-center gap-2 hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,transform] cursor-pointer shadow-sm"
      >
        <span>Pantau Status Pesanan</span>
        <ArrowRight class="h-4 w-4 stroke-[2.2]" />
      </button>
      <button
        v-else
        type="button"
        @click="handleSubmitPayment"
        :disabled="
          submitting ||
          Boolean(instructionsError) ||
          (!isQris && !isBankTransfer) ||
          (isExpired && !canReupload) ||
          (isQris && !resolvedQrisImageUrl) ||
          (isBankTransfer && !hasConfiguredBankAccount) ||
          ((resolvedRequiresProof || isReuploadingProof) && !proofPreviewUrl)
        "
        class="w-full h-12 rounded-full bg-[#0F3822] text-white text-sm font-extrabold flex items-center justify-center gap-2 hover:bg-[#174E31] active:scale-[0.98] disabled:bg-gray-200 disabled:text-gray-400 disabled:hover:bg-gray-200 disabled:shadow-none disabled:cursor-not-allowed transition-[background-color,transform] cursor-pointer shadow-sm"
      >
        <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" />
        <CheckCircle2 v-else class="h-4 w-4 stroke-[2.2]" />
        <span>
          {{
            submitting
              ? 'Memproses...'
              : canReupload
                ? 'Kirim Ulang Bukti Pembayaran'
                : resolvedRequiresProof
                  ? 'Kirim Bukti Pembayaran'
                  : 'Saya Sudah Bayar'
          }}
        </span>
      </button>
    </div>

    <!-- Modal Perbesar Bukti Pembayaran -->
    <Teleport to="body">
      <Transition name="v2-modal">
        <div
          v-if="isProofLightboxOpen && submittedProofImageUrl"
          role="dialog"
          aria-modal="true"
          aria-label="Preview bukti pembayaran"
          class="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          @click.self="isProofLightboxOpen = false"
        >
          <div class="v2-modal-panel w-full max-w-sm rounded-3xl bg-white p-4 shadow-xl space-y-3">
            <div class="flex items-center justify-between gap-2">
              <p class="text-xs font-black text-gray-900">Bukti Pembayaran</p>
              <button
                type="button"
                aria-label="Tutup preview bukti pembayaran"
                @click="isProofLightboxOpen = false"
                class="h-8 w-8 rounded-full bg-gray-100 text-gray-700 flex items-center justify-center hover:bg-gray-200 cursor-pointer"
              >
                <X class="h-4 w-4 stroke-[2.2]" />
              </button>
            </div>
            <img
              :src="submittedProofImageUrl"
              alt="Bukti pembayaran ukuran penuh"
              class="w-full max-h-[65vh] object-contain rounded-2xl border border-gray-200 bg-[#F7FAF8]"
            />
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
