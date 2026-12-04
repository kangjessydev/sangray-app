<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  Bike,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Link2,
  MapPin,
  Package,
  ShieldCheck,
  X,
} from 'lucide-vue-next';
import { request } from '@/api/client';
import BottomSheet from '@/components/BottomSheet.vue';
import { useToastStore } from '@/stores/toast';
import { parseDeliveryAddress } from '@/utils/adminOrderHelpers';
import { downloadGoSendCardPng } from '@/utils/gosendCardPng';

const props = withDefaults(
  defineProps<{
    open: boolean;
    order: any | null;
    mode: 'handover' | 'complete';
    loading?: boolean;
    inputId?: string;
  }>(),
  {
    loading: false,
    inputId: 'gosend-driver-note-input',
  },
);

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'confirm', driverNote: string): void;
}>();

const toastStore = useToastStore();
const driverNoteInput = ref('');
const isDownloadingCard = ref(false);
const isCopyingLink = ref(false);

const parsedAddress = computed(() => parseDeliveryAddress(props.order?.deliveryAddress));
const isPaid = computed(() => props.order?.paymentStatus === 'paid');

function parseFiniteCoord(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

const deliveryCoords = computed(() => {
  const rawLat =
    props.order?.deliveryLatitude ?? props.order?.delivery?.latitude ?? props.order?.latitude;
  const rawLng =
    props.order?.deliveryLongitude ?? props.order?.delivery?.longitude ?? props.order?.longitude;
  const lat = parseFiniteCoord(rawLat);
  const lng = parseFiniteCoord(rawLng);
  if (lat === null || lng === null || (lat === 0 && lng === 0)) {
    return null;
  }
  return {
    lat,
    lng,
    mapsUrl: `https://www.google.com/maps?q=${lat},${lng}`,
  };
});

const mapsHref = computed(() => {
  if (deliveryCoords.value) return deliveryCoords.value.mapsUrl;
  const query = parsedAddress.value.address?.trim();
  if (!query) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
});

const fullAddressText = computed(() => {
  const addr = parsedAddress.value.address || '';
  if (!addr) return '';
  return parsedAddress.value.landmark ? `${addr} (Patokan: ${parsedAddress.value.landmark})` : addr;
});

const packageItems = computed<{ qty: number; label: string }[]>(() => {
  const rawItems = Array.isArray(props.order?.items) ? props.order.items : [];
  return rawItems.map((item: any) => {
    const qty = Math.max(1, Number(item?.quantity) || 1);
    const name = String(item?.productNameSnapshot || item?.productName || item?.name || 'Menu');
    const variant = String(item?.variantNameSnapshot || item?.variantName || '').trim();
    return {
      qty,
      label: variant ? `${name} (${variant})` : name,
    };
  });
});

const totalItemQty = computed(() =>
  packageItems.value.reduce((sum, item) => sum + item.qty, 0),
);

watch(
  () => [props.open, props.order?.id, props.mode] as const,
  ([isOpen]) => {
    if (isOpen) {
      driverNoteInput.value = props.order?.gosendDriverNote || '';
    }
  },
  { immediate: true },
);

async function copyValue(text: string | null | undefined, label: string) {
  const clean = String(text || '').trim();
  if (!clean) return;
  try {
    await navigator.clipboard?.writeText(clean);
    toastStore.success(`${label} disalin`);
  } catch {
    toastStore.error(`Gagal menyalin ${label.toLowerCase()}`);
  }
}

async function copyFullGoSendSummary() {
  if (!props.order) return;
  const lines = [
    `Order #${props.order.orderNumber}`,
    `Penerima: ${props.order.customerName || 'Pelanggan'} (${props.order.customerPhone || '-'})`,
    `Alamat: ${fullAddressText.value || '-'}`,
    ...(deliveryCoords.value ? [`Maps: ${deliveryCoords.value.mapsUrl}`] : []),
    ...(packageItems.value.length > 0
      ? [
          `Isi Paket (${totalItemQty.value} item): ${packageItems.value.map((i) => `${i.qty}x ${i.label}`).join(', ')}`,
        ]
      : []),
    `Pembayaran: ${isPaid.value ? 'LUNAS (Jangan Tagih)' : 'Belum Lunas'}`,
  ];
  await copyValue(lines.join('\n'), 'Data GoSend');
}

async function handleDownloadCard() {
  if (!props.order || isDownloadingCard.value) return;
  isDownloadingCard.value = true;
  try {
    await downloadGoSendCardPng({
      orderNumber: String(props.order.orderNumber || ''),
      customerName: String(props.order.customerName || 'Pelanggan'),
      customerPhone: String(props.order.customerPhone || '-'),
      address: parsedAddress.value.address || '-',
      landmark: parsedAddress.value.landmark || undefined,
      mapsUrl: deliveryCoords.value?.mapsUrl ?? null,
      isPaid: isPaid.value,
      items: packageItems.value,
      totalItemQty: totalItemQty.value,
      customerNote: props.order.customerNote ? String(props.order.customerNote) : undefined,
    });
    toastStore.success('Kartu antar GoSend diunduh');
  } catch (err) {
    toastStore.error(err instanceof Error ? err.message : 'Gagal mengunduh kartu antar');
  } finally {
    isDownloadingCard.value = false;
  }
}

async function handleCopyTempLink() {
  if (!props.order?.id || isCopyingLink.value) return;
  isCopyingLink.value = true;
  try {
    const res = await request<{ path?: string; token?: string }>(
      `/admin/orders/${encodeURIComponent(props.order.id)}/gosend-link`,
      { method: 'POST' },
    );
    const linkPath = res?.path || (res?.token ? `/antar/${res.token}` : '');
    if (!linkPath) {
      throw new Error('Server tidak mengembalikan tautan pengantaran');
    }
    const fullUrl = `${window.location.origin}${linkPath}`;
    if (!navigator.clipboard?.writeText) {
      throw new Error('Clipboard tidak tersedia di perangkat ini');
    }
    await navigator.clipboard.writeText(fullUrl);
    toastStore.success('Tautan sementara driver disalin (berlaku 6 jam)');
  } catch (err) {
    toastStore.error(err instanceof Error ? err.message : 'Gagal membuat tautan sementara');
  } finally {
    isCopyingLink.value = false;
  }
}

function handleConfirm() {
  emit('confirm', driverNoteInput.value.trim());
}
</script>

<template>
  <BottomSheet
    :open="open"
    :title="mode === 'handover' ? 'Serahkan ke Driver GoSend' : 'Selesaikan Pesanan GoSend'"
    :description="`#${order?.orderNumber ?? ''}`"
    max-height-class="max-h-[90dvh]"
    content-class="px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
    @update:open="emit('update:open', $event)"
  >
    <template #header="{ close }">
      <div class="flex items-start justify-between gap-3 pb-3 border-b border-gray-100">
        <div class="flex items-start gap-3 min-w-0">
          <div
            class="h-10 w-10 rounded-2xl flex items-center justify-center shrink-0"
            :class="mode === 'handover' ? 'bg-[#EAF2EC] text-[#0F3822]' : 'bg-orange-50 text-[#C75A1F]'"
          >
            <Bike v-if="mode === 'handover'" class="h-5 w-5" />
            <CheckCircle2 v-else class="h-5 w-5" />
          </div>
          <div class="min-w-0">
            <p class="text-base font-black text-gray-900 leading-tight">
              {{ mode === 'handover' ? 'Serahkan ke Driver GoSend' : 'Selesaikan Pesanan GoSend' }}
            </p>
            <div class="flex items-center gap-2 mt-1 flex-wrap">
              <span class="text-xs font-mono font-semibold text-gray-500 tabular-nums">
                #{{ order?.orderNumber }}
              </span>
              <span
                v-if="order"
                class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0"
                :class="
                  isPaid
                    ? 'bg-emerald-50 border border-emerald-200/80 text-emerald-700'
                    : 'bg-amber-50 border border-amber-200 text-amber-800'
                "
              >
                <CheckCircle2 v-if="isPaid" class="h-3 w-3 shrink-0" />
                <span>{{ isPaid ? 'Lunas' : 'Belum Lunas' }}</span>
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          @click="close"
          aria-label="Tutup konfirmasi GoSend"
          class="relative h-8 w-8 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center hover:bg-gray-200 transition-[background-color,transform] duration-150 active:scale-95 cursor-pointer shrink-0 after:absolute after:-inset-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <X class="h-4 w-4" />
        </button>
      </div>
    </template>

    <div v-if="order" class="py-3.5 space-y-3">
      <!-- Peringatan Hanya Muncul Saat Belum Lunas -->
      <div
        v-if="!isPaid"
        class="rounded-xl border bg-amber-50 border-amber-200 text-amber-900 px-3 py-2 flex items-center gap-2 text-xs font-bold"
      >
        <CheckCircle2 class="h-4 w-4 shrink-0" />
        <span>Belum Lunas — Cek pembayaran sebelum serah terima</span>
      </div>

      <!-- Kartu Detail 1 Permukaan (Anti Box Soup) -->
      <div class="rounded-2xl bg-[#F7FAF8] border border-gray-200/80 p-3.5 space-y-2.5 text-xs">
        <!-- Penerima (Kiri) + No. HP (Kanan) dengan Inline Copy Icon -->
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0 flex-1">
            <span class="block text-[11px] font-medium text-gray-500">Penerima</span>
            <button
              type="button"
              :disabled="!order.customerName"
              @click="copyValue(order.customerName, 'Nama penerima')"
              class="relative inline-flex items-center gap-1.5 max-w-full text-left font-bold text-gray-900 hover:text-[#0F3822] transition-colors duration-150 cursor-pointer disabled:cursor-default after:absolute after:-inset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] rounded"
            >
              <span class="truncate">{{ order.customerName || 'Pelanggan' }}</span>
              <Copy v-if="order.customerName" class="h-3 w-3 text-gray-400 shrink-0" />
            </button>
          </div>

          <div class="shrink-0 text-right">
            <span class="block text-[11px] font-medium text-gray-500">No. HP</span>
            <button
              type="button"
              :disabled="!order.customerPhone"
              @click="copyValue(order.customerPhone, 'Nomor HP')"
              class="relative inline-flex items-center justify-end gap-1.5 font-bold text-gray-900 tabular-nums hover:text-[#0F3822] transition-colors duration-150 cursor-pointer disabled:cursor-default after:absolute after:-inset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] rounded"
            >
              <span>{{ order.customerPhone || '-' }}</span>
              <Copy v-if="order.customerPhone" class="h-3 w-3 text-gray-400 shrink-0" />
            </button>
          </div>
        </div>

        <!-- Alamat Antar & Patokan (Inline Copy Icon + 1 Tombol Buka Maps) -->
        <div class="pt-2.5 border-t border-gray-200/70 space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5 text-gray-500 font-semibold">
              <MapPin class="h-3.5 w-3.5 text-[#0F3822] shrink-0" />
              <span>Alamat Antar</span>
            </div>
            <a
              v-if="mapsHref"
              :href="mapsHref"
              target="_blank"
              rel="noopener noreferrer"
              class="relative inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-[#EAF1EC] border border-[#D5E3D8] text-[#0F3822] text-[11px] font-bold hover:bg-[#dceadd] transition-[background-color,transform] duration-150 active:scale-95 after:absolute after:-inset-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] shrink-0"
            >
              <ExternalLink class="h-3 w-3" />
              <span>Buka Maps</span>
            </a>
          </div>
          <button
            type="button"
            :disabled="!fullAddressText"
            @click="copyValue(fullAddressText, 'Alamat')"
            class="relative block w-full text-left font-semibold text-gray-900 leading-snug hover:text-[#0F3822] transition-colors duration-150 cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] rounded"
          >
            <span>{{ parsedAddress.address || '-' }}</span>
            <Copy
              v-if="fullAddressText"
              class="h-3 w-3 text-gray-400 inline-block ml-1.5 align-baseline"
            />
          </button>
          <p v-if="parsedAddress.landmark" class="text-[11px] text-gray-500 leading-snug">
            Patokan: {{ parsedAddress.landmark }}
          </p>
        </div>

        <!-- Isi Paket (Mode Handover) -->
        <div
          v-if="mode === 'handover' && packageItems.length > 0"
          class="pt-2.5 border-t border-gray-200/70 space-y-1.5"
        >
          <div class="flex items-center gap-1.5 text-gray-500 font-semibold">
            <Package class="h-3.5 w-3.5 text-[#0F3822] shrink-0" />
            <span>Isi Paket ({{ totalItemQty }} item)</span>
          </div>
          <ul class="space-y-1 text-[11px] font-semibold text-gray-800">
            <li
              v-for="(item, idx) in packageItems"
              :key="idx"
              class="flex items-start gap-1.5 leading-snug"
            >
              <span class="tabular-nums font-bold text-[#0F3822] shrink-0">{{ item.qty }}×</span>
              <span>{{ item.label }}</span>
            </li>
          </ul>
          <p v-if="order.customerNote" class="text-[11px] text-amber-900 bg-amber-50 border border-amber-200/70 rounded-xl px-2.5 py-1.5">
            Catatan: {{ order.customerNote }}
          </p>
        </div>

        <!-- Info Driver Tersimpan (Mode Complete) -->
        <div
          v-if="mode === 'complete' && order.gosendDriverNote"
          class="pt-2.5 border-t border-gray-200/70 space-y-1"
        >
          <span class="text-[11px] text-gray-500 font-semibold block">Info Driver GoSend</span>
          <p class="font-bold text-[#0F3822] leading-snug">{{ order.gosendDriverNote }}</p>
        </div>
      </div>

      <!-- Baris Aksi Utilitas (3 Tombol Sejajar di Handover) -->
      <div v-if="mode === 'handover'" class="grid grid-cols-3 gap-2">
        <button
          type="button"
          :disabled="isDownloadingCard"
          @click="handleDownloadCard"
          class="h-10 rounded-xl bg-[#EAF1EC] border border-[#D5E3D8] text-[#0F3822] text-[11px] font-bold flex items-center justify-center gap-1 hover:bg-[#dceadd] transition-[background-color,transform] duration-150 active:scale-[0.98] disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <Download class="h-3.5 w-3.5 shrink-0" />
          <span>{{ isDownloadingCard ? 'Unduh...' : 'Unduh Kartu' }}</span>
        </button>

        <button
          type="button"
          :disabled="isCopyingLink"
          @click="handleCopyTempLink"
          class="h-10 rounded-xl bg-white border border-gray-200 text-gray-800 text-[11px] font-bold flex items-center justify-center gap-1 hover:bg-gray-50 transition-[background-color,transform] duration-150 active:scale-[0.98] disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <Link2 class="h-3.5 w-3.5 shrink-0" />
          <span>{{ isCopyingLink ? 'Membuat...' : 'Salin Link' }}</span>
        </button>

        <button
          type="button"
          @click="copyFullGoSendSummary"
          class="h-10 rounded-xl bg-white border border-gray-200 text-gray-800 text-[11px] font-bold flex items-center justify-center gap-1 hover:bg-gray-50 transition-[background-color,transform] duration-150 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <Copy class="h-3.5 w-3.5 shrink-0" />
          <span>Salin Teks</span>
        </button>
      </div>

      <!-- Input Catatan Driver -->
      <div v-if="mode === 'handover'" class="space-y-1.5">
        <label :for="inputId" class="block text-xs font-bold text-gray-700">
          Catatan / Info Driver GoSend <span class="font-normal text-gray-400">(opsional)</span>
        </label>
        <input
          :id="inputId"
          v-model="driverNoteInput"
          type="text"
          maxlength="200"
          placeholder="Contoh: Pak Budi, D 1234 ABC, atau link resi"
          class="w-full h-10 rounded-xl border border-gray-200 bg-white px-3 text-xs text-gray-900 placeholder:text-gray-400 focus:border-[#0F3822] focus:outline-none focus:ring-2 focus:ring-[#0F3822]/15"
        />
      </div>

      <!-- Konfirmasi Mode Complete -->
      <div
        v-else
        class="rounded-2xl bg-emerald-50 border border-emerald-200/80 p-3.5 flex items-start gap-2.5 text-xs text-[#0F3822]"
      >
        <ShieldCheck class="h-4 w-4 shrink-0 mt-0.5" />
        <div class="leading-snug">
          <p class="font-extrabold">Konfirmasi Penerimaan Pelanggan</p>
          <p class="mt-0.5 text-[11px] text-emerald-900">
            Pastikan pesanan telah sampai dan diterima oleh pelanggan melalui driver GoSend sebelum menandai selesai.
          </p>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="pt-3 border-t border-gray-100">
        <button
          type="button"
          :disabled="loading"
          @click="handleConfirm"
          class="w-full h-11 rounded-full text-white text-xs font-extrabold flex items-center justify-center gap-2 transition-[background-color,transform,opacity] duration-150 active:scale-[0.98] disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F3822]"
          :class="mode === 'handover' ? 'bg-[#0F3822] hover:bg-[#174E31]' : 'bg-[#C75A1F] hover:bg-[#B24E19]'"
        >
          <Bike v-if="mode === 'handover'" class="h-4 w-4" />
          <CheckCircle2 v-else class="h-4 w-4" />
          <span>
            {{
              loading
                ? 'Menyimpan...'
                : mode === 'handover'
                  ? 'Ya, Serahkan ke Driver'
                  : 'Ya, Tandai Selesai'
            }}
          </span>
        </button>
      </div>
    </template>
  </BottomSheet>
</template>
