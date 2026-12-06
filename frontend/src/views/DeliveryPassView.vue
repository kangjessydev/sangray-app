<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import {
  Bike,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Flag,
  MapPin,
  Package,
  Phone,
} from 'lucide-vue-next';
import { request } from '@/api/client';
import ErrorStateCard from '@/components/ErrorStateCard.vue';
import { getCourierStatusBadge } from '@/composables/useCourierDashboard';
import { useToastStore } from '@/stores/toast';
import { parseDeliveryAddress, parseOrderNoteAndCod } from '@/utils/adminOrderHelpers';
import { classifyApiError, type ClassifiedError } from '@/utils/apiErrorClassifier';

interface DeliveryPassItem {
  quantity: number;
  productName: string;
  variantName: string | null;
}

interface DeliveryPassPayload {
  orderNumber: string;
  status: string;
  isPaid: boolean;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string | null;
  deliveryLatitude: string | number | null;
  deliveryLongitude: string | number | null;
  customerNote: string | null;
  items: DeliveryPassItem[];
  expiresAt: string;
}

const route = useRoute();
const toastStore = useToastStore();

const loading = ref(true);
const errorClassified = ref<ClassifiedError | null>(null);
const passData = ref<DeliveryPassPayload | null>(null);

const token = computed(() => String(route.params.token || '').trim());
const parsedAddress = computed(() =>
  parseDeliveryAddress(passData.value?.deliveryAddress ?? undefined),
);
const cleanCustomerNote = computed(
  () => parseOrderNoteAndCod(passData.value?.customerNote ?? undefined, 0).cleanNote,
);
const statusBadge = computed(() =>
  passData.value?.status ? getCourierStatusBadge(passData.value.status) : null,
);

const mapsHref = computed(() => {
  const latRaw = passData.value?.deliveryLatitude;
  const lngRaw = passData.value?.deliveryLongitude;
  if (latRaw !== null && latRaw !== undefined && lngRaw !== null && lngRaw !== undefined) {
    const lat = Number(latRaw);
    const lng = Number(lngRaw);
    if (Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0)) {
      return `https://www.google.com/maps?q=${lat},${lng}`;
    }
  }
  const addr = parsedAddress.value.address?.trim();
  return addr ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr)}` : null;
});

const telHref = computed(() => {
  const clean = String(passData.value?.customerPhone || '').replace(/[^0-9+]/g, '');
  const digits = clean.replace(/[^0-9]/g, '');
  return digits.length >= 6 ? `tel:${clean}` : null;
});

const waHref = computed(() => {
  let clean = String(passData.value?.customerPhone || '').replace(/[^0-9]/g, '');
  if (clean.length < 6) return null;
  if (clean.startsWith('0062')) clean = clean.slice(2);
  else if (clean.startsWith('0')) clean = '62' + clean.slice(1);
  else if (clean.startsWith('8')) clean = '62' + clean;
  return `https://wa.me/${clean}`;
});

const totalItemQty = computed(() =>
  (passData.value?.items ?? []).reduce((sum, item) => sum + Math.max(1, Number(item.quantity) || 1), 0),
);

const expiresAtLabel = computed(() => {
  if (!passData.value?.expiresAt) return '';
  const d = new Date(passData.value.expiresAt);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(d);
});

async function copyText(val: string | null | undefined, label: string) {
  const clean = String(val || '').trim();
  if (!clean) return;
  try {
    if (!navigator.clipboard?.writeText) {
      throw new Error('Clipboard API tidak tersedia');
    }
    await navigator.clipboard.writeText(clean);
    toastStore.copied(`${label} disalin`);
  } catch {
    toastStore.error(`Gagal menyalin ${label.toLowerCase()}`);
  }
}

async function loadDeliveryPass() {
  passData.value = null;
  errorClassified.value = null;

  if (!token.value) {
    errorClassified.value = {
      kind: 'not_found',
      title: 'Tautan Tidak Berlaku',
      message: 'Tautan pengantaran tidak valid.',
      retryable: false,
      icon: 'search-x',
    };
    loading.value = false;
    return;
  }

  loading.value = true;
  try {
    passData.value = await request<DeliveryPassPayload>(
      `/orders/delivery-pass/${encodeURIComponent(token.value)}`,
    );
  } catch (err) {
    errorClassified.value = classifyApiError(err, {
      notFoundTitle: 'Tautan Tidak Berlaku',
      notFoundMessage: 'Tautan pengantaran sudah kedaluwarsa atau pesanan telah selesai.',
    });
  } finally {
    loading.value = false;
  }
}

watch(token, () => {
  void loadDeliveryPass();
});

onMounted(() => {
  void loadDeliveryPass();
});
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 px-4 py-6 pb-24 max-w-md mx-auto">
    <!-- Header Brand -->
    <div class="flex items-center justify-between gap-3 mb-4">
      <div class="flex items-center gap-2.5 min-w-0">
        <div class="h-10 w-10 rounded-2xl bg-[#0F3822] text-white flex items-center justify-center shrink-0">
          <Bike class="h-5 w-5" aria-hidden="true" />
        </div>
        <div class="min-w-0">
          <p class="text-[11px] font-bold uppercase tracking-wider text-[#0F3822] truncate">
            Sangray Kopi & Culture
          </p>
          <h1 class="text-base font-black text-gray-900 leading-tight">Info Pengantaran Kurir</h1>
        </div>
      </div>

      <div v-if="passData" class="flex items-center gap-1.5 shrink-0">
        <span
          v-if="statusBadge"
          class="px-2 py-1 rounded-full text-[10px] font-bold"
          :class="statusBadge.badge"
        >
          {{ statusBadge.label }}
        </span>
        <span
          class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold"
          :class="
            passData.isPaid
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              : 'bg-amber-50 border border-amber-200 text-amber-900'
          "
        >
          <CheckCircle2 v-if="passData.isPaid" class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{{ passData.isPaid ? 'Lunas' : 'Belum Lunas' }}</span>
        </span>
      </div>
    </div>

    <!-- Loading Skeleton -->
    <div v-if="loading" class="space-y-3" aria-busy="true" aria-label="Memuat informasi pengantaran">
      <div class="h-56 rounded-2xl bg-white border border-gray-200/80 animate-pulse" />
      <div class="h-12 rounded-full bg-white/80 border border-gray-200/60 animate-pulse" />
    </div>

    <!-- Error / Expired State (ADR-019) -->
    <ErrorStateCard
      v-else-if="errorClassified || !passData"
      :title="errorClassified?.title ?? 'Tautan Tidak Berlaku'"
      :message="errorClassified?.message ?? 'Tautan pengantaran sudah kedaluwarsa atau pesanan telah selesai.'"
      :kind="errorClassified?.kind ?? 'not_found'"
      :retryable="errorClassified?.retryable ?? false"
      :retrying="loading"
      @retry="loadDeliveryPass"
    />

    <!-- Active Delivery Pass -->
    <div v-else class="space-y-3.5">
      <div
        v-if="!passData.isPaid"
        class="rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs font-bold text-amber-900"
      >
        Perhatian: Pembayaran belum diverifikasi. Konfirmasi ke kasir Sangray dulu sebelum serah terima.
      </div>

      <div class="rounded-2xl bg-white border border-gray-200/80 p-4 space-y-3.5 shadow-xs text-xs">
        <div class="flex items-center justify-between gap-2 pb-2.5 border-b border-gray-100">
          <span class="text-gray-500 font-semibold">No. Pesanan</span>
          <span class="font-mono font-extrabold text-gray-900 tabular-nums">#{{ passData.orderNumber }}</span>
        </div>

        <!-- Penerima & No HP -->
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0 flex-1">
            <span class="block text-[11px] font-medium text-gray-500">Penerima</span>
            <button
              type="button"
              aria-label="Salin nama penerima"
              @click="copyText(passData.customerName, 'Nama penerima')"
              class="relative max-w-full inline-flex items-center gap-1.5 text-sm font-bold text-gray-900 hover:text-[#0F3822] cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] after:absolute after:-inset-2"
            >
              <span class="truncate">{{ passData.customerName }}</span>
              <Copy class="h-3.5 w-3.5 text-gray-400 shrink-0" aria-hidden="true" />
            </button>
          </div>
          <div class="shrink-0 text-right">
            <span class="block text-[11px] font-medium text-gray-500">No. HP</span>
            <button
              type="button"
              aria-label="Salin nomor HP penerima"
              @click="copyText(passData.customerPhone, 'Nomor HP')"
              class="relative inline-flex items-center justify-end gap-1.5 text-sm font-bold text-gray-900 tabular-nums hover:text-[#0F3822] cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] after:absolute after:-inset-2"
            >
              <span>{{ passData.customerPhone }}</span>
              <Copy class="h-3.5 w-3.5 text-gray-400 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>

        <!-- Alamat -->
        <div class="pt-3 border-t border-gray-100 space-y-2">
          <div class="flex items-center gap-1.5 text-gray-500 font-semibold">
            <MapPin class="h-3.5 w-3.5 text-[#0F3822] shrink-0" aria-hidden="true" />
            <span>Alamat Tujuan</span>
          </div>
          <button
            type="button"
            aria-label="Salin alamat tujuan"
            @click="
              copyText(
                parsedAddress.landmark
                  ? `${parsedAddress.address} (Patokan: ${parsedAddress.landmark})`
                  : parsedAddress.address,
                'Alamat',
              )
            "
            class="block w-full text-left text-sm font-bold text-gray-900 leading-snug hover:text-[#0F3822] cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            <span>{{ parsedAddress.address || '-' }}</span>
            <Copy class="h-3.5 w-3.5 text-gray-400 inline-block ml-1.5 align-baseline" aria-hidden="true" />
          </button>
          <div
            v-if="parsedAddress.landmark"
            class="rounded-xl bg-[#F7FAF8] border border-gray-200/70 px-2.5 py-2 flex items-start gap-2 text-xs text-gray-800"
          >
            <Flag class="h-3.5 w-3.5 text-[#0F3822] shrink-0 mt-0.5" aria-hidden="true" />
            <p class="leading-snug">
              <strong class="font-bold text-gray-900">Patokan:</strong> {{ parsedAddress.landmark }}
            </p>
          </div>
        </div>

        <!-- Isi Pesanan -->
        <div v-if="passData.items.length > 0" class="pt-3 border-t border-gray-100 space-y-1.5">
          <div class="flex items-center gap-1.5 text-gray-500 font-semibold">
            <Package class="h-3.5 w-3.5 text-[#0F3822] shrink-0" aria-hidden="true" />
            <span>Isi Pesanan ({{ totalItemQty }} item)</span>
          </div>
          <ul class="space-y-1 text-xs font-semibold text-gray-800">
            <li v-for="(item, idx) in passData.items" :key="idx" class="flex items-start gap-1.5">
              <span class="tabular-nums font-bold text-[#0F3822] shrink-0">{{ item.quantity }}×</span>
              <span>{{ item.variantName ? `${item.productName} (${item.variantName})` : item.productName }}</span>
            </li>
          </ul>
          <p
            v-if="cleanCustomerNote"
            class="text-xs text-amber-950 bg-amber-50 border border-amber-200/70 rounded-xl px-2.5 py-1.5"
          >
            Catatan: {{ cleanCustomerNote }}
          </p>
        </div>
      </div>

      <p
        v-if="expiresAtLabel"
        class="flex items-center justify-center gap-1.5 text-[11px] text-gray-500 pt-1 text-center"
      >
        <Clock class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Tautan ini otomatis tidak berlaku setelah pesanan selesai atau lewat pukul {{ expiresAtLabel }} WIB.</span>
      </p>
    </div>

    <!-- Sticky Bottom Action Bar (Thumb Zone) -->
    <div
      v-if="passData && (waHref || telHref || mapsHref)"
      class="fixed bottom-0 left-0 right-0 z-30 mx-auto max-w-md bg-[#F3F7F4]/95 backdrop-blur-md border-t border-[#DFE7E1] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      <div class="flex items-center gap-2">
        <a
          v-if="waHref"
          :href="waHref"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="WhatsApp penerima"
          class="h-12 w-12 rounded-full border border-emerald-200 bg-emerald-50 text-[#25D366] flex items-center justify-center hover:bg-emerald-100 active:scale-95 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <svg viewBox="0 0 24 24" class="h-5 w-5 fill-current" aria-hidden="true">
            <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.82 14.12c-.25.7-1.44 1.34-2 1.42-.52.08-1.18.11-1.9-.12-.44-.14-1-.33-1.72-.64-3.03-1.31-5-4.35-5.15-4.55-.15-.2-1.23-1.64-1.23-3.13 0-1.49.78-2.22 1.06-2.52.28-.3.61-.38.81-.38.2 0 .41.01.59.01.19 0 .44-.07.69.53.25.61.86 2.1.94 2.25.08.15.13.33.03.53-.1.2-.15.33-.3.5-.15.17-.32.38-.45.51-.15.15-.31.31-.13.62.18.3.79 1.31 1.7 2.12 1.17 1.04 2.15 1.36 2.46 1.51.3.15.48.13.66-.08.18-.2.76-.88.96-1.18.2-.3.4-.25.67-.15.28.1 1.75.83 2.05.98.3.15.5.23.57.35.08.13.08.73-.17 1.43z" />
          </svg>
        </a>

        <a
          v-if="telHref"
          :href="telHref"
          aria-label="Telepon penerima"
          class="h-12 w-12 rounded-full border border-gray-200 bg-white text-gray-700 flex items-center justify-center hover:bg-gray-50 active:scale-95 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <Phone class="h-5 w-5" aria-hidden="true" />
        </a>

        <a
          v-if="mapsHref"
          :href="mapsHref"
          target="_blank"
          rel="noopener noreferrer"
          class="flex-1 h-12 rounded-full bg-[#0F3822] text-white text-sm font-extrabold flex items-center justify-center gap-2 hover:bg-[#174E31] active:scale-[0.98] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F3822]"
        >
          <ExternalLink class="h-4 w-4" aria-hidden="true" />
          <span>Buka Google Maps</span>
        </a>
      </div>
    </div>
  </div>
</template>
