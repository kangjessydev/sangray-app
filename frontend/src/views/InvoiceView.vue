<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  ArrowLeft,
  Check,
  Clock,
  Download,
  Loader2,
  MapPin,
  RefreshCw,
  Share2,
  Store,
  XCircle,
} from 'lucide-vue-next';
import { ApiError, formatRupiah, request } from '@/api/client';
import { useToastStore } from '@/stores/toast';
import {
  getAdminPaymentMethodText,
  parseDeliveryAddress,
  parseOrderNoteAndCod,
} from '@/utils/adminOrderHelpers';
import {
  fetchOperationalSettingsFromApi,
  loadBusinessProfile,
} from '@/utils/operationalStorage';
import {
  findStoredV2Order,
  hasSubmittedPaymentProof,
  normalizeOrderLookupKey,
} from '@/utils/orderHelper';
import { downloadThermalReceiptPdf } from '@/utils/receiptPdf';
import { getDevInvoiceOrder } from '@/utils/devPreviewFixtures';
import InvoiceReceiptCard from '@/components/invoice/InvoiceReceiptCard.vue';
import InvoiceShareSheet from '@/components/invoice/InvoiceShareSheet.vue';
import InvoicePrintTemplate from '@/components/invoice/InvoicePrintTemplate.vue';

const route = useRoute();
const router = useRouter();
const toastStore = useToastStore();

function getRouteLookupParams() {
  const paramId = String(route.params.id || '').trim();
  const queryCode = normalizeOrderLookupKey(
    paramId || (route.query.code as string) || (route.query.orderNumber as string) || '',
  ).toUpperCase();
  const queryToken = ((route.query.t as string) || (route.query.token as string) || '').trim();
  return { paramId, queryCode, queryToken };
}

const invoiceData = ref<any>(null);
const activeToken = ref<string>(getRouteLookupParams().queryToken || '');
const isDevPreviewInvoice = ref(false);
const loading = ref(false);
const errorMessage = ref<string | null>(null);
const copiedField = ref<'code' | 'token' | 'link' | null>(null);
const businessProfile = ref(loadBusinessProfile());
const hasSavedReceipt = ref(false);
const isLeavePromptOpen = ref(false);
const isShareDrawerOpen = ref(false);
const downloadingPdf = ref(false);
let copyTimer: number | null = null;

const invoiceStoreName = computed(
  () => businessProfile.value.storeName.trim() || 'Sangray Kopi & Culture',
);
const invoiceBranchName = computed(() => businessProfile.value.branchName.trim());

const invoiceOutletName = computed(() => {
  const store = invoiceStoreName.value;
  const branch = invoiceBranchName.value;
  if (store && branch) return `${store} - ${branch}`;
  return store || branch || 'Sangray Kopi & Culture';
});

const invoiceOutletAddress = computed(
  () => businessProfile.value.outletAddress.trim() || 'Jl. Sukaramai No. 111 Cingcin, Soreang',
);

const HONORIFIC_PREFIXES = new Set([
  'kang',
  'teh',
  'pak',
  'bapak',
  'bu',
  'ibu',
  'mas',
  'mbak',
  'bang',
  'kak',
  'om',
  'tante',
]);

const displayCustomerName = computed(() => {
  const words = (invoiceData.value?.customerName || 'Pelanggan')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'Pelanggan';
  if (words.length >= 2 && HONORIFIC_PREFIXES.has(words[0].toLowerCase())) {
    return `${words[0]} ${words[1]}`;
  }
  return words[0];
});

const statusLower = computed(() => String(invoiceData.value?.status || '').trim().toLowerCase());
const payStatusLower = computed(() => String(invoiceData.value?.paymentStatus || '').trim().toLowerCase());
const methodCodeLower = computed(() =>
  String(
    invoiceData.value?.paymentMethodCodeSnapshot ||
      invoiceData.value?.paymentMethodCode ||
      '',
  )
    .trim()
    .toLowerCase(),
);

const isExpired = computed(
  () =>
    statusLower.value === 'payment_expired' ||
    (statusLower.value === 'cancelled' && invoiceData.value?.cancellationReason === 'payment_expired'),
);
const isCancelled = computed(() => statusLower.value === 'cancelled' || isExpired.value);
const isVerifying = computed(
  () => statusLower.value === 'awaiting_payment' && hasSubmittedPaymentProof(invoiceData.value),
);
const isUnpaid = computed(
  () => statusLower.value === 'awaiting_payment' && !hasSubmittedPaymentProof(invoiceData.value),
);
const isPickupReady = computed(
  () =>
    statusLower.value === 'ready' &&
    String(invoiceData.value?.orderType || 'delivery').toLowerCase() === 'pickup',
);

const paymentMethodLabel = computed(() => {
  if (invoiceData.value?.paymentMethodSnapshot?.name) {
    return String(invoiceData.value.paymentMethodSnapshot.name);
  }
  return getAdminPaymentMethodText(methodCodeLower.value);
});

const invoiceHeroMeta = computed(() => {
  const order = invoiceData.value;
  if (!order) {
    return {
      tone: 'paid' as 'paid' | 'pending' | 'cancelled',
      title: `Terima Kasih, ${displayCustomerName.value}!`,
      subtitle: 'Pesanan tercatat',
      cancelNote: '',
    };
  }
  if (isExpired.value) {
    return {
      tone: 'cancelled' as const,
      title: 'Pembayaran Kedaluwarsa',
      subtitle: 'Pesanan dibatalkan otomatis',
      cancelNote: 'Tidak ada dana yang terpotong karena batas waktu pembayaran berakhir.',
    };
  }
  if (isCancelled.value) {
    const cancelNote =
      payStatusLower.value === 'refunded'
        ? `Dana ${formatRupiah(order.totalAmount ?? 0)} telah dikembalikan`
        : order.cancellationReason
          ? `Alasan: ${order.cancellationReason}`
          : '';
    return {
      tone: 'cancelled' as const,
      title: 'Pesanan Dibatalkan',
      subtitle: `Metode pembayaran ${paymentMethodLabel.value}`,
      cancelNote,
    };
  }
  if (payStatusLower.value === 'refunded') {
    return {
      tone: 'cancelled' as const,
      title: 'Dana Dikembalikan',
      subtitle: `Pembayaran ${paymentMethodLabel.value} telah direfund`,
      cancelNote: '',
    };
  }
  if (isVerifying.value) {
    const hasProof = Boolean(order.hasPaymentProof || order.paymentProofUrl);
    return {
      tone: 'pending' as const,
      title: 'Menunggu Verifikasi Kasir',
      subtitle: hasProof
        ? `Bukti pembayaran ${paymentMethodLabel.value} sedang dicek kasir`
        : `Konfirmasi pembayaran ${paymentMethodLabel.value} sedang dicek kasir`,
      cancelNote: '',
    };
  }
  if (isUnpaid.value) {
    return {
      tone: 'pending' as const,
      title: `Menunggu Pembayaran, ${displayCustomerName.value}`,
      subtitle: `Selesaikan pembayaran melalui ${paymentMethodLabel.value}`,
      cancelNote: '',
    };
  }
  if (payStatusLower.value === 'paid') {
    return {
      tone: 'paid' as const,
      title: `Terima Kasih, ${displayCustomerName.value}!`,
      subtitle: `Pembayaran melalui ${paymentMethodLabel.value} berhasil`,
      cancelNote: '',
    };
  }
  if (methodCodeLower.value === 'cash' || methodCodeLower.value === 'cash_pickup') {
    const isPickup = String(order.orderType || 'delivery').toLowerCase() === 'pickup';
    return {
      tone: 'paid' as const,
      title: `Pesanan Diterima, ${displayCustomerName.value}!`,
      subtitle: isPickup
        ? 'Bayar tunai di kasir saat pengambilan'
        : 'Bayar tunai ke kurir saat pesanan tiba',
      cancelNote: '',
    };
  }
  return {
    tone: 'pending' as const,
    title: `Menunggu Pembayaran, ${displayCustomerName.value}`,
    subtitle: `Menunggu konfirmasi pembayaran ${paymentMethodLabel.value}`,
    cancelNote: '',
  };
});

const primaryCtaMeta = computed(() => {
  if (isExpired.value) return { label: 'Kembali ke Menu', action: 'menu' as const };
  if (isCancelled.value) return { label: 'Lihat Detail Pembatalan', action: 'tracking' as const };
  if (isUnpaid.value) return { label: 'Bayar Sekarang', action: 'payment' as const };
  if (isVerifying.value) return { label: 'Pantau Status Verifikasi', action: 'tracking' as const };
  if (isPickupReady.value) return { label: 'Lihat Tiket Ambil', action: 'tracking' as const };
  if (statusLower.value === 'completed') return { label: 'Lihat Detail Pesanan', action: 'tracking' as const };
  return { label: 'Lacak Pesanan', action: 'tracking' as const };
});

const trackingUrl = computed(() => {
  if (!invoiceData.value || typeof window === 'undefined') return '';
  const base = `${window.location.origin}/tracking/${encodeURIComponent(invoiceData.value.orderNumber)}`;
  return activeToken.value ? `${base}?t=${encodeURIComponent(activeToken.value)}` : base;
});

const parsedAddress = computed(() => parseDeliveryAddress(invoiceData.value?.deliveryAddress));
const parsedNote = computed(() =>
  parseOrderNoteAndCod(invoiceData.value?.customerNote, invoiceData.value?.totalAmount),
);

function handleCopy(value: string, field: 'code' | 'token' | 'link') {
  if (!value) return;
  void navigator.clipboard.writeText(value).catch(() => {});
  copiedField.value = field;
  hasSavedReceipt.value = true;
  const labelMap = {
    code: 'Nomor pesanan tersalin',
    token: 'Token akses tersalin',
    link: 'Link lacak tersalin',
  } as const;
  toastStore.copied(labelMap[field]);
  if (copyTimer !== null) window.clearTimeout(copyTimer);
  copyTimer = window.setTimeout(() => {
    copyTimer = null;
    if (copiedField.value === field) copiedField.value = null;
  }, 1800);
}

function handleShareWhatsApp() {
  if (!invoiceData.value) return;
  hasSavedReceipt.value = true;
  const text =
    `*Struk ${invoiceOutletName.value}*\n` +
    `No. Pesanan: #${invoiceData.value.orderNumber}\n` +
    `Token Lacak: ${activeToken.value}\n` +
    `Total: ${formatRupiah(invoiceData.value.totalAmount ?? 0)}\n\n` +
    `Lacak pesanan di sini:\n${trackingUrl.value}`;
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
}

async function handleShareSystem() {
  if (!invoiceData.value) return;
  const shareText = `Struk ${invoiceOutletName.value} #${invoiceData.value.orderNumber}\nToken: ${activeToken.value}\nLacak pesanan: ${trackingUrl.value}`;
  if (navigator.share) {
    try {
      await navigator.share({
        title: `Struk Pesanan #${invoiceData.value.orderNumber}`,
        text: shareText,
        url: trackingUrl.value,
      });
      hasSavedReceipt.value = true;
      return;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      // Fallback ke salin link bila share sheet gagal
    }
  }
  handleCopy(trackingUrl.value, 'link');
}

async function handleDownloadPdf() {
  if (!invoiceData.value || downloadingPdf.value) return;
  hasSavedReceipt.value = true;
  isLeavePromptOpen.value = false;
  downloadingPdf.value = true;
  try {
    await downloadThermalReceiptPdf({
      invoiceData: invoiceData.value,
      activeToken: activeToken.value,
      outletName: invoiceOutletName.value,
      outletAddress: invoiceOutletAddress.value,
      parsedAddress: parsedAddress.value,
      parsedNote: parsedNote.value,
    });
    toastStore.success('Struk PDF berhasil diunduh');
  } catch {
    window.print();
  } finally {
    downloadingPdf.value = false;
  }
}

function handlePrimaryCta() {
  if (!invoiceData.value) return;
  const action = primaryCtaMeta.value.action;
  if (action === 'menu') {
    router.push('/menu');
    return;
  }
  const query = activeToken.value ? { t: activeToken.value } : undefined;
  if (action === 'payment') {
    router.push({
      path: `/pembayaran/${encodeURIComponent(invoiceData.value.orderNumber)}`,
      query,
    });
    return;
  }
  router.push({
    path: `/tracking/${encodeURIComponent(invoiceData.value.orderNumber)}`,
    query,
  });
}

function handleHeaderBack() {
  const backPath = String(window.history.state?.back || '');
  const isFromCheckoutOrPayment =
    backPath.includes('/checkout') || backPath.includes('/pembayaran');

  if (backPath && !isFromCheckoutOrPayment && window.history.length > 1) {
    router.back();
    return;
  }
  if (backPath.includes('/pesanan') || backPath.includes('/orders')) {
    router.push('/pesanan');
    return;
  }
  router.push('/');
}

function handleAttemptExit() {
  const isActiveNonTerminal = !isCancelled.value && statusLower.value !== 'completed';
  if (!invoiceData.value || !isActiveNonTerminal || hasSavedReceipt.value || isDevPreviewInvoice.value) {
    router.push('/');
    return;
  }
  isLeavePromptOpen.value = true;
}

function handleConfirmExit() {
  isLeavePromptOpen.value = false;
  router.push('/');
}

function normalizeLoadedInvoice(raw: any) {
  const methodCode = raw.paymentMethodCodeSnapshot || raw.paymentMethodCode || 'gopay_qris';
  return {
    ...raw,
    status: raw.status || 'awaiting_payment',
    paymentMethodCodeSnapshot: methodCode,
    paymentStatus: raw.paymentStatus || (methodCode === 'cash' ? 'unpaid' : 'pending'),
  };
}

async function loadInvoice() {
  const { paramId, queryCode, queryToken } = getRouteLookupParams();
  errorMessage.value = null;
  loading.value = true;
  isDevPreviewInvoice.value = false;

  try {
    const lookupKey = queryCode || paramId;

    if (import.meta.env.DEV && lookupKey) {
      const demoOrder = getDevInvoiceOrder(paramId || queryCode);
      if (demoOrder) {
        isDevPreviewInvoice.value = true;
        invoiceData.value = normalizeLoadedInvoice({
          ...demoOrder,
          items: Array.isArray(demoOrder.items)
            ? demoOrder.items.map((item: any) => ({ ...item }))
            : [],
        });
        activeToken.value = String(demoOrder.accessToken || queryToken || 'DEV-PREVIEW-TOKEN');
        return;
      }
    }

    const storedOrder = lookupKey ? (findStoredV2Order(lookupKey) as any) : null;
    const resolvedToken = queryToken || storedOrder?.accessToken?.trim() || '';

    if (lookupKey && resolvedToken) {
      try {
        const serverOrder = await request<any>(
          `/orders/${encodeURIComponent(lookupKey)}?token=${encodeURIComponent(resolvedToken)}`,
        );
        if (serverOrder && serverOrder.orderNumber) {
          invoiceData.value = normalizeLoadedInvoice(serverOrder);
          activeToken.value = resolvedToken;
          return;
        }
      } catch (err: unknown) {
        if (err instanceof ApiError && (err.statusCode === 401 || err.statusCode === 404)) {
          invoiceData.value = null;
          errorMessage.value =
            'Struk pesanan tidak ditemukan atau token akses tidak valid. Periksa kembali tautan pesanan Anda.';
          return;
        }
        if (storedOrder) {
          invoiceData.value = normalizeLoadedInvoice(storedOrder);
          activeToken.value = resolvedToken;
          return;
        }
        invoiceData.value = null;
        errorMessage.value =
          err instanceof Error && err.message
            ? err.message
            : 'Gagal memuat struk pesanan dari server. Silakan coba muat ulang.';
        return;
      }
    }

    invoiceData.value = null;
    errorMessage.value =
      !paramId && !queryCode && !queryToken
        ? 'Belum ada struk yang dipilih. Buka halaman Pesanan untuk melihat struk transaksi Anda.'
        : !resolvedToken
          ? 'Token akses pesanan diperlukan untuk membuka struk ini. Buka melalui tautan pesanan atau halaman Pesanan Anda.'
          : 'Struk pesanan tidak ditemukan. Periksa kembali nomor pesanan atau lihat daftar pesanan Anda.';
  } finally {
    loading.value = false;
  }
}

watch(
  () => [route.params.id, route.query.code, route.query.orderNumber, route.query.t, route.query.token],
  () => {
    void loadInvoice();
  },
);

onMounted(() => {
  void loadInvoice();
  void fetchOperationalSettingsFromApi().then((res) => {
    if (res.data?.businessProfile) {
      businessProfile.value = res.data.businessProfile;
    }
  });
});

onUnmounted(() => {
  if (copyTimer !== null) {
    window.clearTimeout(copyTimer);
    copyTimer = null;
  }
});
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 font-sans max-w-md mx-auto pb-12 relative print:bg-white print:max-w-none print:pb-0">
    <!-- 1. STICKY HEADER TENANG (TANPA TOMBOL SHARE GANDA) -->
    <header class="sticky top-0 z-30 bg-[#F3F7F4]/90 backdrop-blur-md border-b border-gray-200/70 px-4 py-2.5 grid grid-cols-[44px_1fr_44px] items-center gap-2 print:hidden">
      <button
        type="button"
        @click="handleHeaderBack"
        aria-label="Kembali"
        class="h-11 w-11 rounded-full bg-white border border-gray-200/90 flex items-center justify-center text-gray-800 hover:bg-gray-50 active:scale-95 transition-[background-color,border-color,color,transform] duration-150 cursor-pointer shadow-2xs shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <ArrowLeft class="h-4 w-4 stroke-[2.2]" aria-hidden="true" />
      </button>

      <h1 class="text-sm font-black text-gray-900 tracking-tight text-center truncate">
        {{ isCancelled ? 'Ringkasan Pesanan' : 'Struk Pembayaran' }}
      </h1>

      <div class="w-11" aria-hidden="true" />
    </header>

    <main class="p-4 space-y-4 print:hidden">
      <!-- State Loading -->
      <div
        v-if="loading"
        class="rounded-2xl bg-white border border-gray-200/80 p-8 text-center space-y-3 shadow-2xs"
      >
        <Loader2 class="h-7 w-7 animate-spin text-[#0F3822] mx-auto" aria-hidden="true" />
        <p class="text-xs font-bold text-gray-600">Memuat struk pembayaran…</p>
      </div>

      <!-- State Kosong / Tidak Ditemukan -->
      <div
        v-else-if="errorMessage"
        class="rounded-2xl bg-white border border-gray-200/80 p-6 text-center space-y-3.5 shadow-2xs"
      >
        <p class="text-sm font-black text-gray-900 [text-wrap:balance]">Struk Tidak Ditemukan</p>
        <p class="text-xs text-gray-600 leading-relaxed">{{ errorMessage }}</p>
        <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            @click="loadInvoice"
            class="min-h-[44px] px-5 py-2.5 rounded-full bg-[#0F3822] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
          >
            <RefreshCw class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Coba Muat Ulang</span>
          </button>
          <button
            type="button"
            @click="router.push('/pesanan')"
            class="min-h-[44px] px-5 py-2.5 rounded-full bg-[#EAF1EC] border border-[#D5E3D8] text-[#0F3822] text-xs font-bold hover:bg-[#DCE8E0] active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            Lihat Pesanan
          </button>
          <button
            type="button"
            @click="router.push('/')"
            class="min-h-[44px] px-5 py-2.5 rounded-full bg-white border border-gray-200 text-gray-700 text-xs font-bold hover:bg-gray-50 active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            Beranda
          </button>
        </div>
      </div>

      <!-- Konten Invoice -->
      <template v-else-if="invoiceData">
        <!-- 2. COMPACT HERO -->
        <section class="pt-2 pb-1 text-center space-y-2.5">
          <div
            class="h-12 w-12 rounded-full text-white flex items-center justify-center mx-auto ring-6 shadow-xs"
            :class="
              invoiceHeroMeta.tone === 'cancelled'
                ? 'bg-rose-600 ring-rose-100'
                : invoiceHeroMeta.tone === 'pending'
                  ? 'bg-amber-600 ring-amber-100'
                  : 'bg-[#0F3822] ring-[#E5ECE7]'
            "
          >
            <XCircle v-if="invoiceHeroMeta.tone === 'cancelled'" class="h-6 w-6 stroke-[2.5]" aria-hidden="true" />
            <Clock v-else-if="invoiceHeroMeta.tone === 'pending'" class="h-6 w-6 stroke-[2.5]" aria-hidden="true" />
            <Check v-else class="h-6 w-6 stroke-[2.5]" aria-hidden="true" />
          </div>

          <div class="space-y-1">
            <h2 class="text-lg font-black text-gray-900 tracking-tight [text-wrap:balance]">
              {{ invoiceHeroMeta.title }}
            </h2>
            <p class="text-xs text-gray-500 leading-relaxed">
              {{ invoiceHeroMeta.subtitle }}
            </p>
            <p
              v-if="invoiceHeroMeta.cancelNote"
              class="text-xs leading-snug max-w-xs mx-auto tabular-nums"
              :class="payStatusLower === 'refunded' ? 'text-sky-700 font-semibold' : 'text-rose-700 font-medium'"
            >
              {{ invoiceHeroMeta.cancelNote }}
            </p>
          </div>
        </section>

        <!-- 3. KARTU STRUK TERSTRUKTUR -->
        <InvoiceReceiptCard
          :invoice-data="invoiceData"
          :store-name="invoiceStoreName"
          :branch-name="invoiceBranchName"
          :outlet-address="invoiceOutletAddress"
          :copied-field="copiedField"
          :parsed-address="parsedAddress"
          :parsed-note="parsedNote"
          :tracking-url="trackingUrl"
          @copy="handleCopy"
        />

        <!-- 4. UTILITAS SEKUNDER (1 KALI SAJA, SEMBUNYI SAAT KEDALUWARSA) -->
        <div v-if="!isExpired" class="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            :disabled="downloadingPdf"
            @click="handleDownloadPdf"
            class="h-11 rounded-full bg-white border border-gray-200/90 text-gray-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-gray-50 active:scale-[0.98] disabled:opacity-60 transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
          >
            <Loader2 v-if="downloadingPdf" class="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            <Download v-else class="h-3.5 w-3.5 stroke-[2.2]" aria-hidden="true" />
            <span>{{ downloadingPdf ? 'Membuat PDF…' : 'Unduh PDF' }}</span>
          </button>

          <button
            type="button"
            @click="isShareDrawerOpen = true"
            class="h-11 rounded-full bg-[#EAF1EC] text-[#0F3822] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#DCE8E0] active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
          >
            <Share2 class="h-3.5 w-3.5 stroke-[2.2]" aria-hidden="true" />
            <span>Bagikan Struk</span>
          </button>
        </div>

        <!-- 5. ONE PRIMARY SOLID CTA ADAPTIF + TAUTAN BERANDA -->
        <div class="space-y-1.5">
          <button
            type="button"
            @click="handlePrimaryCta"
            class="w-full h-11 rounded-full bg-[#0F3822] text-white text-xs font-bold inline-flex items-center justify-center gap-2 hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
          >
            <MapPin class="h-4 w-4 stroke-[2.2]" aria-hidden="true" />
            <span>{{ primaryCtaMeta.label }}</span>
          </button>

          <button
            type="button"
            @click="handleAttemptExit"
            class="w-full min-h-[44px] py-2 text-xs font-bold text-gray-600 hover:text-[#0F3822] inline-flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            <Store class="h-3.5 w-3.5 stroke-[2]" aria-hidden="true" />
            <span>Kembali ke Beranda</span>
          </button>
        </div>
      </template>
    </main>

    <!-- 6. DRAWER BAGIKAN & EXIT-INTENT -->
    <InvoiceShareSheet
      v-if="invoiceData"
      v-model:share-open="isShareDrawerOpen"
      v-model:leave-prompt-open="isLeavePromptOpen"
      :order-number="invoiceData.orderNumber"
      :active-token="activeToken"
      :total-amount="Number(invoiceData.totalAmount ?? 0)"
      :item-count="invoiceData.items?.length || 0"
      :tracking-url="trackingUrl"
      :copied-field="copiedField"
      @copy="handleCopy"
      @share-whatsapp="handleShareWhatsApp"
      @share-system="handleShareSystem"
      @print-pdf="handleDownloadPdf"
      @confirm-exit="handleConfirmExit"
    />

    <!-- 7. FORMAT CETAK / PDF STRUK BERSIH -->
    <InvoicePrintTemplate
      v-if="invoiceData"
      :invoice-data="invoiceData"
      :active-token="activeToken"
      :outlet-name="invoiceOutletName"
      :outlet-address="invoiceOutletAddress"
      :parsed-address="parsedAddress"
      :parsed-note="parsedNote"
    />
  </div>
</template>
