<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  AlertCircle,
  Bike,
  ChevronRight,
  Clock,
  HelpCircle,
  Loader2,
  MapPin,
  Pencil,
  StickyNote,
  Store,
  User,
} from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import BottomSheet from '@/components/BottomSheet.vue';
import { sanitizeAddressNote } from '@/stores/guestProfile';
import type { DeliveryOperationsSettings } from '@/utils/operationalStorage';
import type {
  AvailableQuoteShippingMethod,
  ServerDeliveryQueueInfo,
} from '@/composables/useCheckoutDeliveryAndSlots';

const props = defineProps<{
  orderType: 'delivery' | 'pickup';
  selectedDeliveryType: string;
  availableShippingMethods?: AvailableQuoteShippingMethod[];
  hasLoadedShippingMethods?: boolean;
  isFetchingQuote?: boolean;
  isDeliveryActive: boolean;
  isPickupActive: boolean;
  isCafeCourierActive: boolean;
  isGoSendActive: boolean;
  isInCafeCourierRange: boolean;
  isInGoSendRange: boolean;
  courierMaxDistanceKm: number;
  gosendMaxDistanceKm?: number;
  distanceKmLabel: string | null;
  hasDeliveryPin: boolean;
  deliveryOps: DeliveryOperationsSettings;
  activeGoSendPricing: { fee: number; isPeak: boolean };
  cafeCourierDisplayFee?: bigint;
  gosendDisplayFee?: bigint;
  cafeCourierPromoBadge: string | null;
  goSendPromoBadge: string | null;
  getDeliveryPromoBadge?: (code: string) => string | null;
  estimatedDurationMinutes?: number;
  queueInfo?: ServerDeliveryQueueInfo | null;
  hasBasicInfo: boolean;
  guestName: string;
  guestPhone: string;
  guestAddress: string;
  guestAddressNote: string;
  timingMode: 'asap' | 'scheduled';
  scheduledSummaryLabel: string;
  allowScheduled?: boolean;
  pickupPrepMinutes?: number;
  outletBranchName?: string;
  outletAddress?: string;
}>();

const emit = defineEmits<{
  (e: 'update:orderType', value: 'delivery' | 'pickup'): void;
  (e: 'update:selectedDeliveryType', value: string): void;
  (e: 'update:guestAddressNote', value: string): void;
  (e: 'open-receiver'): void;
  (e: 'open-map'): void;
  (e: 'open-schedule'): void;
}>();

const openTooltipCode = ref<string | null>(null);
const isAddressNoteSheetOpen = ref(false);
const draftAddressNote = ref('');

function openAddressNoteSheet() {
  draftAddressNote.value = props.guestAddressNote ?? '';
  isAddressNoteSheetOpen.value = true;
}

function saveAddressNote() {
  emit('update:guestAddressNote', sanitizeAddressNote(draftAddressNote.value));
  isAddressNoteSheetOpen.value = false;
}

function resolveDeliveryPromoBadge(code: string): string | null {
  if (props.getDeliveryPromoBadge) return props.getDeliveryPromoBadge(code);
  if (code === 'cafe_courier') return props.cafeCourierPromoBadge;
  if (code === 'gosend_estimate') return props.goSendPromoBadge;
  return null;
}

const displayShippingMethods = computed<AvailableQuoteShippingMethod[]>(() => {
  if (props.availableShippingMethods && props.availableShippingMethods.length > 0) {
    return props.availableShippingMethods;
  }
  if (!props.hasDeliveryPin && props.isDeliveryActive) {
    const items: AvailableQuoteShippingMethod[] = [];
    if (props.isCafeCourierActive) {
      items.push({
        id: 'fallback-cafe-courier',
        code: 'cafe_courier',
        name: 'Kurir Kafe Sangray',
        fulfillmentKind: 'internal_courier',
        pricingMode: 'tiered_zones',
        maxDistanceM: props.courierMaxDistanceKm > 0 ? Math.round(props.courierMaxDistanceKm * 1000) : null,
        badge: 'hemat',
        available: false,
        outOfRange: false,
        isPeakHour: false,
        deliveryFee: 0n,
        standardDeliveryFee: 0n,
        reason: 'Tandai pin lokasi di atas untuk menghitung jarak & ongkir.',
      });
    }
    if (props.isGoSendActive) {
      items.push({
        id: 'fallback-gosend-estimate',
        code: 'gosend_estimate',
        name: 'Estimasi GoSend Instant',
        fulfillmentKind: 'external_courier',
        pricingMode: 'distance_base_per_km',
        maxDistanceM: props.gosendMaxDistanceKm && props.gosendMaxDistanceKm > 0 ? Math.round(props.gosendMaxDistanceKm * 1000) : null,
        badge: 'instan',
        available: false,
        outOfRange: false,
        isPeakHour: false,
        deliveryFee: 0n,
        standardDeliveryFee: 0n,
        reason: 'Tandai pin lokasi di atas untuk menghitung jarak & ongkir.',
      });
    }
    return items;
  }
  return [];
});

function onMethodCardClick(method: AvailableQuoteShippingMethod) {
  if (!method.available) {
    openTooltipCode.value = openTooltipCode.value === method.code ? null : method.code;
    return;
  }
  openTooltipCode.value = null;
  emit('update:selectedDeliveryType', method.code);
}
</script>

<template>
  <!-- Switcher Pesan Antar | Ambil Sendiri -->
  <div
    role="tablist"
    aria-label="Metode pemenuhan pesanan"
    class="p-1 rounded-full bg-[#E5ECE7] grid grid-cols-2 gap-1"
  >
    <button
      type="button"
      role="tab"
      :aria-selected="orderType === 'delivery'"
      :disabled="!isDeliveryActive"
      @click="isDeliveryActive && emit('update:orderType', 'delivery')"
      class="h-10 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-[background-color,color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      :class="!isDeliveryActive
        ? 'text-gray-400 opacity-60 cursor-not-allowed'
        : orderType === 'delivery'
          ? 'bg-white text-[#0F3822] shadow-xs cursor-pointer'
          : 'text-[#0F3822]/75 hover:text-[#0F3822] cursor-pointer'"
    >
      <Bike class="h-3.5 w-3.5" aria-hidden="true" />
      <span>Pesan Antar</span>
    </button>

    <button
      type="button"
      role="tab"
      :aria-selected="orderType === 'pickup'"
      :disabled="!isPickupActive"
      @click="isPickupActive && emit('update:orderType', 'pickup')"
      class="h-10 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-[background-color,color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      :class="!isPickupActive
        ? 'text-gray-400 opacity-60 cursor-not-allowed'
        : orderType === 'pickup'
          ? 'bg-white text-[#0F3822] shadow-xs cursor-pointer'
          : 'text-[#0F3822]/75 hover:text-[#0F3822] cursor-pointer'"
    >
      <Store class="h-3.5 w-3.5" aria-hidden="true" />
      <span>Ambil Sendiri</span>
    </button>
  </div>

  <!-- Info bila kafe belum mengaktifkan layanan pengiriman sama sekali -->
  <div
    v-if="hasLoadedShippingMethods && !isDeliveryActive && !isPickupActive"
    role="status"
    class="rounded-2xl bg-white border border-gray-200/80 px-3.5 py-2.5 flex items-start gap-2 text-xs font-semibold text-gray-700 shadow-2xs"
  >
    <AlertCircle class="h-4 w-4 text-[#0F3822] shrink-0 mt-0.5" aria-hidden="true" />
    <span>Layanan pengiriman belum diaktifkan oleh kafe. Silakan hubungi kasir untuk bantuan.</span>
  </div>

  <!-- 2. KARTU LOKASI, PENERIMA, & PATOKAN (LOCATION-FIRST + STRIP CATATAN) -->
  <section class="rounded-2xl bg-white border border-gray-200/80 p-4 shadow-2xs space-y-3">
    <!-- Baris 1: Lokasi (Hero) -->
    <template v-if="orderType === 'delivery'">
      <button
        v-if="hasDeliveryPin"
        type="button"
        @click="emit('open-map')"
        aria-label="Ubah titik peta dan alamat pengantaran"
        class="w-full min-h-[44px] flex items-center justify-between gap-2.5 text-left cursor-pointer group rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <div class="flex items-start gap-2.5 min-w-0 flex-1">
          <div class="h-9 w-9 rounded-xl bg-[#EAF1EC] text-[#0F3822] flex items-center justify-center shrink-0">
            <MapPin class="h-[18px] w-[18px]" aria-hidden="true" />
          </div>
          <div class="min-w-0 flex-1">
            <p class="text-[13px] font-extrabold text-gray-900 leading-snug line-clamp-2">
              {{ guestAddress || 'Alamat belum diatur' }}
            </p>
            <div class="flex items-center gap-1.5 flex-wrap mt-0.5">
              <span class="text-[11px] font-medium text-gray-500">Alamat Pengantaran</span>
              <span
                v-if="distanceKmLabel"
                class="px-1.5 py-0.5 rounded-full bg-[#F0F5F2] text-[#0F3822] text-[10px] font-bold tabular-nums"
              >
                ~{{ distanceKmLabel }} km
              </span>
            </div>
          </div>
        </div>
        <ChevronRight
          class="h-4 w-4 text-gray-400 group-hover:text-[#0F3822] transition-colors shrink-0"
          aria-hidden="true"
        />
      </button>

      <button
        v-else
        type="button"
        @click="emit('open-map')"
        class="w-full py-1.5 flex items-center justify-between gap-2.5 text-left rounded-xl hover:bg-gray-50/80 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <div class="flex items-start gap-2.5 min-w-0 flex-1">
          <div class="h-8 w-8 rounded-full bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <MapPin class="h-4 w-4" aria-hidden="true" />
          </div>
          <div class="min-w-0 flex-1 space-y-0.5">
            <p class="text-xs font-bold text-gray-900 leading-snug line-clamp-2">
              {{ guestAddress || 'Tandai titik lokasi pengantaran' }}
            </p>
            <p class="text-[11px] font-medium text-amber-800">
              Wajib untuk menghitung jarak &amp; ongkir
            </p>
          </div>
        </div>
        <ChevronRight class="h-4 w-4 text-gray-400 shrink-0" aria-hidden="true" />
      </button>
    </template>

    <div v-else class="flex items-start gap-2.5">
      <div class="h-9 w-9 rounded-xl bg-[#EAF1EC] text-[#0F3822] flex items-center justify-center shrink-0">
        <Store class="h-[18px] w-[18px]" aria-hidden="true" />
      </div>
      <div class="min-w-0 flex-1 space-y-0.5">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <p class="text-[13px] font-extrabold text-gray-900">
            {{ outletBranchName || 'Outlet Soreang' }}
          </p>
          <span class="px-2 py-0.5 rounded-full bg-[#F0F5F2] text-[#0F3822] text-[10px] font-bold tabular-nums shrink-0">
            Siap ±{{ pickupPrepMinutes ?? deliveryOps.pickupPrepMinutes }} mnt
          </span>
        </div>
        <p class="text-xs font-medium text-gray-600 leading-snug">
          {{ outletAddress || 'Jl. Sukaramai No. 111, Cingcin, Soreang' }}
        </p>
      </div>
    </div>

    <!-- Baris 2: Penerima / Pemesan -->
    <div class="border-t border-gray-100 pt-2.5">
      <button
        type="button"
        @click="emit('open-receiver')"
        :aria-label="hasBasicInfo ? 'Ubah data penerima' : 'Lengkapi data penerima'"
        class="w-full min-h-[38px] flex items-center justify-between gap-2.5 text-left cursor-pointer group rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <User class="h-4 w-4 text-[#0F3822] shrink-0" aria-hidden="true" />
          <div
            v-if="hasBasicInfo"
            class="flex items-center gap-2 flex-wrap text-xs min-w-0 tabular-nums"
          >
            <span class="font-bold text-gray-800 truncate">{{ guestName }}</span>
            <span class="font-medium text-gray-500">{{ guestPhone }}</span>
          </div>
          <span v-else class="text-xs font-bold text-amber-700">
            Lengkapi nama &amp; WhatsApp penerima
          </span>
        </div>
        <ChevronRight
          class="h-4 w-4 text-gray-400 group-hover:text-[#0F3822] transition-colors shrink-0"
          aria-hidden="true"
        />
      </button>
    </div>

    <!-- Baris 3 (Pesan Antar): Strip Input Patokan / Catatan Kurir -->
    <button
      v-if="orderType === 'delivery'"
      type="button"
      @click="openAddressNoteSheet"
      class="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#F7FAF8] border border-[#E2ECE5] hover:bg-[#EDF3EF] active:scale-[0.99] transition-[background-color,transform] duration-150 flex items-center justify-between gap-2 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
    >
      <StickyNote class="h-3.5 w-3.5 text-[#0F3822] shrink-0" aria-hidden="true" />
      <span class="text-xs truncate flex-1">
        <template v-if="guestAddressNote">
          <span class="font-semibold text-gray-500">Patokan: </span>
          <span class="font-semibold text-gray-800">{{ guestAddressNote }}</span>
        </template>
        <span v-else class="font-medium text-gray-500">
          Tambah patokan / catatan untuk kurir...
        </span>
      </span>
      <Pencil class="h-3.5 w-3.5 text-[#0F3822] shrink-0" aria-hidden="true" />
    </button>
  </section>

  <!-- 3. WAKTU PEMENUHAN & LAYANAN ANTAR -->
  <section
    class="rounded-2xl bg-white border border-gray-200/80 p-4 shadow-2xs space-y-3"
    @click="openTooltipCode = null"
  >
    <!-- 1-Line Row Waktu Pemenuhan -->
    <div :class="orderType === 'delivery' ? 'border-b border-gray-100 pb-3' : ''">
      <button
        v-if="allowScheduled !== false"
        type="button"
        @click="emit('open-schedule')"
        class="w-full min-h-[44px] flex items-center justify-between gap-2 cursor-pointer text-left group rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <Clock class="h-4 w-4 text-[#0F3822] shrink-0" aria-hidden="true" />
          <div class="min-w-0">
            <p class="text-xs font-bold text-gray-900">
              {{
                timingMode === 'asap'
                  ? (orderType === 'delivery' ? 'Kirim Langsung' : 'Siapkan Sekarang')
                  : scheduledSummaryLabel
              }}
            </p>
            <p class="text-[11px] font-medium text-gray-500">
              {{ timingMode === 'asap' ? 'Langsung disiapkan dapur setelah konfirmasi' : 'Pesanan disiapkan sesuai slot waktu' }}
            </p>
          </div>
        </div>
        <ChevronRight class="h-4 w-4 text-gray-400 shrink-0" aria-hidden="true" />
      </button>
      <div
        v-else
        class="w-full min-h-[44px] flex items-center gap-2.5 text-left"
      >
        <Clock class="h-4 w-4 text-[#0F3822] shrink-0" aria-hidden="true" />
        <div class="min-w-0">
          <p class="text-xs font-bold text-gray-900">
            {{ orderType === 'delivery' ? 'Kirim Langsung' : 'Siapkan Sekarang' }}
          </p>
          <p class="text-[11px] font-medium text-gray-500">
            Langsung disiapkan dapur setelah konfirmasi
          </p>
        </div>
      </div>
    </div>

    <div v-if="orderType === 'delivery'" class="space-y-2">
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-xs font-black text-gray-900">Layanan Pengantaran</h2>
        <span
          v-if="estimatedDurationMinutes && estimatedDurationMinutes > 0"
          class="text-[11px] font-bold text-[#0F3822] tabular-nums"
        >
          Estimasi ±{{ estimatedDurationMinutes }} mnt
        </span>
      </div>

      <!-- Daftar Metode Pengiriman Dinamis dari Server Quote (ADR-013) -->
      <div
        v-if="displayShippingMethods.length > 0"
        class="space-y-2"
      >
        <div
          v-for="method in displayShippingMethods"
          :key="method.id || method.code"
          class="relative"
        >
          <button
            type="button"
            :aria-disabled="!method.available"
            :aria-expanded="!method.available ? openTooltipCode === method.code : undefined"
            @click.stop="onMethodCardClick(method)"
            class="w-full p-3.5 rounded-xl border flex items-center justify-between gap-3 text-left transition-[background-color,border-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            :class="!method.available
              ? 'bg-gray-50 border-gray-200 text-gray-500 opacity-75 cursor-pointer hover:bg-gray-100/80'
              : selectedDeliveryType === method.code
                ? 'bg-[#F0F5F2] border-[#0F3822] ring-1 ring-inset ring-[#0F3822] cursor-pointer'
                : 'bg-white border-gray-200 hover:bg-gray-50 cursor-pointer'"
          >
            <div class="flex-1 min-w-0 space-y-0.5">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span
                  class="text-xs font-extrabold truncate"
                  :class="!method.available ? 'text-gray-500' : 'text-gray-900'"
                >
                  {{ method.name }}
                </span>
                <span
                  v-if="method.available && method.isPeakHour"
                  class="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[9px] font-black shrink-0"
                >
                  Jam Sibuk
                </span>
                <span
                  v-else-if="method.available && method.badge === 'hemat'"
                  class="px-1.5 py-0.5 rounded-md bg-emerald-100 text-[#0F3822] text-[9px] font-black shrink-0"
                >
                  Hemat
                </span>
                <span
                  v-else-if="method.available && method.badge === 'instan'"
                  class="px-1.5 py-0.5 rounded-md bg-sky-100 text-sky-800 text-[9px] font-black shrink-0"
                >
                  Instan
                </span>
                <span
                  v-if="method.available && resolveDeliveryPromoBadge(method.code)"
                  class="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[9px] font-bold tabular-nums shrink-0"
                >
                  {{ resolveDeliveryPromoBadge(method.code) }}
                </span>
              </div>
              <p
                class="text-[11px] font-medium tabular-nums leading-snug"
                :class="!method.available ? 'text-gray-500' : 'text-gray-500'"
              >
                {{
                  !method.available
                    ? (!hasDeliveryPin
                        ? 'Tandai pin lokasi untuk lihat ongkir'
                        : (method.reason || (method.outOfRange ? 'Di luar jangkauan' : 'Tidak tersedia')))
                    : method.matchedTierLabel
                      ? method.matchedTierLabel
                      : method.maxDistanceM
                        ? `Maks. ${(method.maxDistanceM / 1000).toFixed(1)} km`
                        : (method.description || 'Pengantaran tersedia')
                }}
              </p>
            </div>

            <div class="flex items-center gap-2.5 shrink-0">
              <span
                class="text-xs font-black tabular-nums"
                :class="!method.available ? 'text-gray-400' : 'text-[#0F3822]'"
              >
                {{ method.available ? formatRupiah(method.deliveryFee) : '-' }}
              </span>

              <HelpCircle
                v-if="!method.available"
                class="h-4 w-4 text-gray-400 shrink-0"
                aria-hidden="true"
              />
              <span
                v-else
                class="h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors"
                :class="selectedDeliveryType === method.code
                  ? 'border-[#0F3822] bg-[#0F3822]'
                  : 'border-gray-300 bg-white'"
                aria-hidden="true"
              >
                <span
                  v-if="selectedDeliveryType === method.code"
                  class="h-2 w-2 rounded-full bg-white"
                />
              </span>
            </div>
          </button>

          <Transition
            enter-active-class="transition-[opacity,transform] duration-150 ease-out"
            enter-from-class="opacity-0 -translate-y-1 scale-95"
            enter-to-class="opacity-100 translate-y-0 scale-100"
            leave-active-class="transition-[opacity,transform] duration-100 ease-in"
            leave-from-class="opacity-100 translate-y-0 scale-100"
            leave-to-class="opacity-0 -translate-y-1 scale-95"
          >
            <div
              v-if="!method.available && openTooltipCode === method.code"
              role="tooltip"
              @click.stop
              class="absolute z-30 top-full right-0 mt-1.5 w-60 max-w-[calc(100vw-3rem)] rounded-xl bg-gray-900 text-white px-3 py-2 text-[11px] font-medium leading-snug shadow-lg"
            >
              <span
                class="absolute -top-1 right-4 h-2 w-2 rotate-45 bg-gray-900"
                aria-hidden="true"
              />
              {{ method.reason || 'Layanan pengantaran ini sedang tidak tersedia untuk alamat Anda.' }}
            </div>
          </Transition>
        </div>
      </div>

      <div
        v-else-if="hasLoadedShippingMethods && !isDeliveryActive"
        class="rounded-xl bg-[#F7FAF8] border border-gray-200/80 px-3.5 py-3 text-xs font-medium text-gray-600 leading-relaxed"
      >
        Layanan pesan antar belum tersedia saat ini.{{ isPickupActive ? ' Silakan pilih Ambil Sendiri di atas.' : ' Silakan hubungi kasir kafe.' }}
      </div>

      <div
        v-else-if="isFetchingQuote || !hasLoadedShippingMethods"
        class="rounded-xl bg-[#F7FAF8] border border-gray-200/80 px-3.5 py-3 flex items-center gap-2 text-xs font-medium text-gray-600"
      >
        <Loader2 class="h-3.5 w-3.5 animate-spin text-[#0F3822] shrink-0" aria-hidden="true" />
        <span>Memuat layanan pengantaran &amp; menghitung ongkir...</span>
      </div>

      <div
        v-else
        class="rounded-xl bg-[#F7FAF8] border border-gray-200/80 px-3.5 py-3 text-xs font-medium text-gray-600 leading-relaxed"
      >
        Belum ada layanan pengantaran yang tersedia untuk alamat ini.
      </div>

      <!-- Info Antrean Kurir Kafe (queueInfo dari server) -->
      <div
        v-if="
          queueInfo &&
          queueInfo.queueBufferMinutes > 0 &&
          ((queueInfo.onRoadCount ?? 0) > 0 || (queueInfo.inCafeBatchCount ?? 0) > 0)
        "
        role="status"
        class="pt-1 flex items-start gap-2 text-[11px] font-medium text-amber-800"
      >
        <Clock class="h-3.5 w-3.5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{{ queueInfo.note }}</span>
      </div>
    </div>
  </section>

  <!-- Sheet Edit Cepat Patokan & Catatan untuk Kurir -->
  <BottomSheet
    :open="isAddressNoteSheetOpen"
    title="Patokan & Catatan Kurir"
    description="Bantu kurir menemukan lokasi dengan lebih cepat."
    :show-close-button="true"
    close-label="Tutup"
    @update:open="isAddressNoteSheetOpen = $event"
  >
    <form @submit.prevent="saveAddressNote" class="space-y-3">
      <div>
        <div class="flex items-center justify-between gap-2 mb-1">
          <label for="co-landmark-input" class="block text-[11px] font-bold text-gray-700">
            Patokan / Catatan untuk Kurir
          </label>
          <span class="text-[10px] font-medium text-gray-400 tabular-nums">
            {{ draftAddressNote.length }}/120
          </span>
        </div>
        <textarea
          id="co-landmark-input"
          v-model="draftAddressNote"
          rows="2"
          maxlength="120"
          placeholder="Contoh: Pagar hitam depan warung, titip di pos satpam"
          class="w-full rounded-2xl bg-[#F0F5F2] border border-[#E2ECE5] p-3 text-xs font-semibold text-gray-900 placeholder:text-gray-400 focus:outline-none focus:bg-white focus:border-[#0F3822]/40 focus:ring-4 focus:ring-[#0F3822]/10 resize-none"
        />
      </div>
      <button
        type="submit"
        class="w-full h-11 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,transform] cursor-pointer"
      >
        Simpan Patokan
      </button>
    </form>
  </BottomSheet>
</template>
