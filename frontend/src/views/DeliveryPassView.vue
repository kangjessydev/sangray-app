<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import {
  Bike,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  MapPin,
  Package,
  Phone,
  ShieldAlert,
} from 'lucide-vue-next';
import { ApiError, request } from '@/api/client';
import { useToastStore } from '@/stores/toast';
import { parseDeliveryAddress } from '@/utils/adminOrderHelpers';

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
const errorMsg = ref<string | null>(null);
const isRetryableError = ref(false);
const passData = ref<DeliveryPassPayload | null>(null);

const token = computed(() => String(route.params.token || '').trim());
const parsedAddress = computed(() =>
  parseDeliveryAddress(passData.value?.deliveryAddress ?? undefined),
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
  const digits = String(passData.value?.customerPhone || '').replace(/[^0-9+]/g, '');
  return digits ? `tel:${digits}` : null;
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
    await navigator.clipboard?.writeText(clean);
    toastStore.success(`${label} disalin`);
  } catch {
    toastStore.error(`Gagal menyalin ${label.toLowerCase()}`);
  }
}

async function loadDeliveryPass() {
  if (!token.value) {
    isRetryableError.value = false;
    errorMsg.value = 'Tautan pengantaran tidak valid.';
    loading.value = false;
    return;
  }
  loading.value = true;
  errorMsg.value = null;
  isRetryableError.value = false;
  try {
    passData.value = await request<DeliveryPassPayload>(
      `/orders/delivery-pass/${encodeURIComponent(token.value)}`,
    );
  } catch (err) {
    if (err instanceof ApiError && (err.statusCode === 410 || err.statusCode === 404)) {
      isRetryableError.value = false;
      errorMsg.value = err.message;
    } else {
      isRetryableError.value = true;
      errorMsg.value =
        err instanceof Error ? err.message : 'Gagal memuat informasi pengantaran.';
    }
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void loadDeliveryPass();
});
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 px-4 py-6 max-w-md mx-auto">
    <!-- Header Brand -->
    <div class="flex items-center justify-between gap-3 mb-4">
      <div class="flex items-center gap-2.5">
        <div class="h-10 w-10 rounded-2xl bg-[#0F3822] text-white flex items-center justify-center shrink-0">
          <Bike class="h-5 w-5" />
        </div>
        <div>
          <p class="text-[11px] font-bold uppercase tracking-wider text-[#0F3822]">Sangray Cafe</p>
          <h1 class="text-base font-black text-gray-900 leading-tight">Info Pengantaran Driver</h1>
        </div>
      </div>
      <span
        v-if="passData"
        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0"
        :class="
          passData.isPaid
            ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
            : 'bg-amber-50 border border-amber-200 text-amber-900'
        "
      >
        <CheckCircle2 v-if="passData.isPaid" class="h-3.5 w-3.5 shrink-0" />
        <span>{{ passData.isPaid ? 'Lunas' : 'Belum Lunas' }}</span>
      </span>
    </div>

    <!-- Loading -->
    <div
      v-if="loading"
      class="rounded-3xl bg-white border border-gray-100 p-6 text-center text-xs font-semibold text-gray-500 shadow-xs"
    >
      Memuat informasi pengantaran...
    </div>

    <!-- Expired / Gone -->
    <div
      v-else-if="errorMsg || !passData"
      class="rounded-3xl bg-white border border-gray-200/80 p-6 text-center space-y-3 shadow-xs"
    >
      <div class="h-12 w-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto">
        <ShieldAlert class="h-6 w-6" />
      </div>
      <div class="space-y-1">
        <h2 class="text-sm font-black text-gray-900">
          {{ isRetryableError ? 'Gagal Memuat Pengantaran' : 'Tautan Tidak Berlaku' }}
        </h2>
        <p class="text-xs text-gray-500 leading-relaxed">
          {{ errorMsg || 'Tautan pengantaran sudah kedaluwarsa atau pesanan telah selesai.' }}
        </p>
      </div>
      <button
        v-if="isRetryableError"
        type="button"
        @click="loadDeliveryPass"
        class="h-10 px-5 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#14472C] cursor-pointer"
      >
        Coba Lagi
      </button>
    </div>

    <!-- Active Delivery Pass -->
    <div v-else class="space-y-3.5">
      <div
        v-if="!passData.isPaid"
        class="rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs font-bold text-amber-900"
      >
        Perhatian: Status pesanan belum lunas. Konfirmasi ke pihak kafe sebelum serah terima.
      </div>

      <div class="rounded-3xl bg-white border border-gray-200/80 p-4 space-y-3.5 shadow-xs text-xs">
        <div class="flex items-center justify-between gap-2 pb-2.5 border-b border-gray-100">
          <span class="text-gray-500 font-semibold">Nomor Order</span>
          <span class="font-mono font-extrabold text-gray-900 tabular-nums">#{{ passData.orderNumber }}</span>
        </div>

        <!-- Penerima & No HP -->
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0 flex-1">
            <span class="block text-[11px] font-medium text-gray-500">Penerima</span>
            <button
              type="button"
              @click="copyText(passData.customerName, 'Nama penerima')"
              class="relative max-w-full inline-flex items-center gap-1.5 font-bold text-gray-900 hover:text-[#0F3822] cursor-pointer after:absolute after:-inset-2"
            >
              <span class="truncate">{{ passData.customerName }}</span>
              <Copy class="h-3 w-3 text-gray-400 shrink-0" />
            </button>
          </div>
          <div class="shrink-0 text-right">
            <span class="block text-[11px] font-medium text-gray-500">No. HP</span>
            <button
              type="button"
              @click="copyText(passData.customerPhone, 'Nomor HP')"
              class="relative inline-flex items-center justify-end gap-1.5 font-bold text-gray-900 tabular-nums hover:text-[#0F3822] cursor-pointer after:absolute after:-inset-2"
            >
              <span>{{ passData.customerPhone }}</span>
              <Copy class="h-3 w-3 text-gray-400 shrink-0" />
            </button>
          </div>
        </div>

        <!-- Alamat -->
        <div class="pt-3 border-t border-gray-100 space-y-1.5">
          <div class="flex items-center gap-1.5 text-gray-500 font-semibold">
            <MapPin class="h-3.5 w-3.5 text-[#0F3822] shrink-0" />
            <span>Alamat Tujuan</span>
          </div>
          <button
            type="button"
            @click="
              copyText(
                parsedAddress.landmark
                  ? `${parsedAddress.address} (Patokan: ${parsedAddress.landmark})`
                  : parsedAddress.address,
                'Alamat',
              )
            "
            class="block w-full text-left font-bold text-gray-900 leading-snug hover:text-[#0F3822] cursor-pointer"
          >
            <span>{{ parsedAddress.address || '-' }}</span>
            <Copy class="h-3 w-3 text-gray-400 inline-block ml-1.5 align-baseline" />
          </button>
          <p v-if="parsedAddress.landmark" class="text-[11px] text-gray-600 leading-snug">
            Patokan: {{ parsedAddress.landmark }}
          </p>
        </div>

        <!-- Isi Paket -->
        <div v-if="passData.items.length > 0" class="pt-3 border-t border-gray-100 space-y-1.5">
          <div class="flex items-center gap-1.5 text-gray-500 font-semibold">
            <Package class="h-3.5 w-3.5 text-[#0F3822] shrink-0" />
            <span>Isi Paket ({{ totalItemQty }} item)</span>
          </div>
          <ul class="space-y-1 text-[11px] font-semibold text-gray-800">
            <li v-for="(item, idx) in passData.items" :key="idx" class="flex items-start gap-1.5">
              <span class="tabular-nums font-bold text-[#0F3822] shrink-0">{{ item.quantity }}×</span>
              <span>{{ item.variantName ? `${item.productName} (${item.variantName})` : item.productName }}</span>
            </li>
          </ul>
          <p
            v-if="passData.customerNote"
            class="text-[11px] text-amber-900 bg-amber-50 border border-amber-200/70 rounded-xl px-2.5 py-1.5"
          >
            Catatan: {{ passData.customerNote }}
          </p>
        </div>
      </div>

      <!-- Tombol Aksi Driver -->
      <div class="grid gap-2.5" :class="telHref && mapsHref ? 'grid-cols-2' : 'grid-cols-1'">
        <a
          v-if="telHref"
          :href="telHref"
          class="h-12 rounded-full bg-white border border-gray-200 text-gray-900 text-xs font-extrabold flex items-center justify-center gap-2 hover:bg-gray-50 transition"
        >
          <Phone class="h-4 w-4 text-[#0F3822]" />
          <span>Hubungi Penerima</span>
        </a>
        <a
          v-if="mapsHref"
          :href="mapsHref"
          target="_blank"
          rel="noopener noreferrer"
          class="h-12 rounded-full bg-[#0F3822] text-white text-xs font-extrabold flex items-center justify-center gap-2 hover:bg-[#174E31] transition"
        >
          <ExternalLink class="h-4 w-4" />
          <span>Buka Google Maps</span>
        </a>
      </div>

      <p
        v-if="expiresAtLabel"
        class="flex items-center justify-center gap-1.5 text-[11px] text-gray-500 pt-1"
      >
        <Clock class="h-3.5 w-3.5" />
        <span>Tautan sementara ini otomatis ditutup saat selesai atau pukul {{ expiresAtLabel }} WIB.</span>
      </p>
    </div>
  </div>
</template>
