<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  DrawerRoot,
  DrawerPortal,
  DrawerOverlay,
  DrawerContent,
  DrawerTitle,
  DrawerDescription,
} from 'vaul-vue';
import {
  MapPin,
  Navigation,
  LocateFixed,
  Loader2,
  AlertCircle,
  CheckCircle2,
  X,
} from 'lucide-vue-next';
import {
  SANGRAY_CAFE_COORDS,
  calculateHaversineDistanceM,
  useLocationStore,
} from '@/stores/location';

const props = defineProps<{
  open: boolean;
  initialLat?: number | null;
  initialLng?: number | null;
  initialAddress?: string;
  courierMaxDistanceM?: number;
}>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'confirm', payload: { address: string; latitude: number; longitude: number }): void;
}>();

const locationStore = useLocationStore();

const step = ref<'permission' | 'map'>('permission');
const mapContainerRef = ref<HTMLDivElement | null>(null);
const selectedLat = ref<number>(SANGRAY_CAFE_COORDS.lat);
const selectedLng = ref<number>(SANGRAY_CAFE_COORDS.lng);
const detectedAddress = ref<string>('');
const searchQuery = ref<string>('');
const searchResults = ref<Array<{ display_name: string; lat: string; lon: string }>>([]);
const isSearchingAddress = ref(false);
const isResolvingAddress = ref(false);
const gpsFeedbackError = ref<string | null>(null);

let mapInstance: L.Map | null = null;
let reverseDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let invalidateSizeTimer: ReturnType<typeof setTimeout> | null = null;
let searchAbortController: AbortController | null = null;
let reverseAbortController: AbortController | null = null;
let skipNextMoveEndReverse = false;

const distanceM = computed(() =>
  calculateHaversineDistanceM(
    SANGRAY_CAFE_COORDS.lat,
    SANGRAY_CAFE_COORDS.lng,
    selectedLat.value,
    selectedLng.value,
  ),
);

const effectiveCourierMaxDistanceM = computed(() =>
  typeof props.courierMaxDistanceM === 'number' && props.courierMaxDistanceM > 0
    ? props.courierMaxDistanceM
    : locationStore.courierMaxDistanceM,
);
const courierMaxDistanceKmLabel = computed(() => {
  const km = effectiveCourierMaxDistanceM.value / 1000;
  return Number.isInteger(km) ? String(km) : km.toFixed(1);
});
const distanceKmLabel = computed(() => (distanceM.value / 1000).toFixed(1));
const isWithinCourierRange = computed(() => distanceM.value <= effectiveCourierMaxDistanceM.value);

function destroyMap() {
  if (reverseDebounceTimer) {
    clearTimeout(reverseDebounceTimer);
    reverseDebounceTimer = null;
  }
  if (searchDebounceTimer) {
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = null;
  }
  if (invalidateSizeTimer) {
    clearTimeout(invalidateSizeTimer);
    invalidateSizeTimer = null;
  }
  if (searchAbortController) {
    searchAbortController.abort();
    searchAbortController = null;
  }
  if (reverseAbortController) {
    reverseAbortController.abort();
    reverseAbortController = null;
  }
  isSearchingAddress.value = false;
  isResolvingAddress.value = false;
  if (mapInstance) {
    mapInstance.remove();
    mapInstance = null;
  }
}

async function searchAddressCoordinates(query: string, autoSelectFirst = false) {
  const clean = query.trim();
  if (clean.length < 3) {
    if (searchAbortController) {
      searchAbortController.abort();
      searchAbortController = null;
    }
    searchResults.value = [];
    isSearchingAddress.value = false;
    return;
  }

  if (searchAbortController) {
    searchAbortController.abort();
  }
  const controller = new AbortController();
  searchAbortController = controller;

  isSearchingAddress.value = true;
  gpsFeedbackError.value = null;
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(clean)}&countrycodes=id&limit=5`,
      { headers: { 'Accept-Language': 'id' }, signal: controller.signal },
    );
    if (!res.ok) {
      searchResults.value = [];
      gpsFeedbackError.value = `Layanan pencarian peta tidak merespons (HTTP ${res.status}). Coba lagi beberapa saat atau geser pin manual.`;
      return;
    }

    const data = (await res.json()) as Array<{ display_name: string; lat: string; lon: string }>;
    if (controller.signal.aborted) return;

    if (autoSelectFirst && data.length > 0) {
      selectSearchResult(data[0]);
    } else {
      searchResults.value = data;
      if (autoSelectFirst && data.length === 0) {
        gpsFeedbackError.value = 'Alamat tidak ditemukan di peta. Coba kata kunci lebih umum (misal nama jalan/kecamatan).';
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return;
    }
    searchResults.value = [];
    gpsFeedbackError.value = 'Gagal mencari alamat. Periksa koneksi internet Anda.';
  } finally {
    if (searchAbortController === controller) {
      searchAbortController = null;
      isSearchingAddress.value = false;
    }
  }
}

function handleSearchInput() {
  if (searchDebounceTimer) {
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = null;
  }
  if (searchQuery.value.trim().length < 3) {
    if (searchAbortController) {
      searchAbortController.abort();
      searchAbortController = null;
    }
    isSearchingAddress.value = false;
    searchResults.value = [];
    return;
  }
  searchDebounceTimer = setTimeout(() => {
    searchDebounceTimer = null;
    void searchAddressCoordinates(searchQuery.value, false);
  }, 550);
}

function selectSearchResult(item: { display_name: string; lat: string; lon: string }) {
  const lat = Number(parseFloat(item.lat).toFixed(6));
  const lng = Number(parseFloat(item.lon).toFixed(6));
  selectedLat.value = lat;
  selectedLng.value = lng;
  detectedAddress.value = item.display_name;
  searchResults.value = [];
  skipNextMoveEndReverse = true;
  mapInstance?.setView([lat, lng], 17, { animate: true });
}

async function resolveAddress(lat: number, lng: number) {
  if (reverseAbortController) {
    reverseAbortController.abort();
  }
  const controller = new AbortController();
  reverseAbortController = controller;

  isResolvingAddress.value = true;
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
      { headers: { 'Accept-Language': 'id' }, signal: controller.signal },
    );
    if (!res.ok) {
      if (!detectedAddress.value.trim()) {
        detectedAddress.value = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      }
      gpsFeedbackError.value = `Gagal membaca nama alamat dari peta (HTTP ${res.status}). Anda dapat mengetik alamat secara manual.`;
      return;
    }

    const data = (await res.json()) as { display_name?: string };
    if (controller.signal.aborted) return;

    detectedAddress.value = data.display_name?.trim() || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    gpsFeedbackError.value = null;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return;
    }
    if (!detectedAddress.value.trim()) {
      detectedAddress.value = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    }
    gpsFeedbackError.value = 'Gagal memuat detail alamat dari peta. Anda dapat mengisi alamat secara manual.';
  } finally {
    if (reverseAbortController === controller) {
      reverseAbortController = null;
      isResolvingAddress.value = false;
    }
  }
}

function scheduleReverseGeocode(lat: number, lng: number) {
  if (reverseDebounceTimer) {
    clearTimeout(reverseDebounceTimer);
    reverseDebounceTimer = null;
  }
  reverseDebounceTimer = setTimeout(() => {
    reverseDebounceTimer = null;
    void resolveAddress(lat, lng);
  }, 600);
}

async function initMap() {
  await nextTick();
  if (!mapContainerRef.value) return;

  destroyMap();

  mapInstance = L.map(mapContainerRef.value, {
    center: [selectedLat.value, selectedLng.value],
    zoom: 16,
    zoomControl: false,
    attributionControl: false,
  });

  // OpenStreetMap standard tiles (100% gratis tanpa API key)
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
  }).addTo(mapInstance);

  // Penanda titik outlet Sangray Soreang sebagai orientasi jarak
  L.circleMarker([SANGRAY_CAFE_COORDS.lat, SANGRAY_CAFE_COORDS.lng], {
    radius: 7,
    color: '#0F3822',
    weight: 2,
    fillColor: '#10B981',
    fillOpacity: 0.9,
  })
    .bindTooltip('Sangray Soreang', { direction: 'top', offset: [0, -6] })
    .addTo(mapInstance);

  mapInstance.on('click', (event: L.LeafletMouseEvent) => {
    if (!mapInstance) return;
    mapInstance.panTo(event.latlng, { animate: true });
  });

  mapInstance.on('moveend', () => {
    if (!mapInstance) return;
    const center = mapInstance.getCenter();
    selectedLat.value = Number(center.lat.toFixed(6));
    selectedLng.value = Number(center.lng.toFixed(6));
    if (skipNextMoveEndReverse) {
      skipNextMoveEndReverse = false;
      return;
    }
    scheduleReverseGeocode(selectedLat.value, selectedLng.value);
  });

  // Pastikan ukuran tile sinkron setelah animasi BottomSheet selesai
  invalidateSizeTimer = setTimeout(() => {
    invalidateSizeTimer = null;
    mapInstance?.invalidateSize();
  }, 260);
}

async function openMapStep(shouldFetchAddress: boolean) {
  step.value = 'map';
  await initMap();
  if (shouldFetchAddress || !detectedAddress.value) {
    await resolveAddress(selectedLat.value, selectedLng.value);
  }
}

async function handleAllowGps() {
  gpsFeedbackError.value = null;
  const ok = await locationStore.detectCurrentLocation();

  if (ok && locationStore.userLat !== null && locationStore.userLng !== null) {
    selectedLat.value = locationStore.userLat;
    selectedLng.value = locationStore.userLng;
    detectedAddress.value = locationStore.userAddress || '';
    await openMapStep(false);
    return;
  }

  gpsFeedbackError.value =
    locationStore.locationError ||
    'Izin GPS ditolak atau lokasi tidak terdeteksi. Anda tetap bisa geser pin manual di peta.';
}

async function handleRecenterGps() {
  gpsFeedbackError.value = null;
  const ok = await locationStore.detectCurrentLocation();
  if (ok && locationStore.userLat !== null && locationStore.userLng !== null) {
    selectedLat.value = locationStore.userLat;
    selectedLng.value = locationStore.userLng;
    if (locationStore.userAddress) {
      detectedAddress.value = locationStore.userAddress;
    }
    mapInstance?.setView([selectedLat.value, selectedLng.value], 17, { animate: true });
    return;
  }
  gpsFeedbackError.value =
    locationStore.locationError || 'Gagal mendeteksi ulang GPS. Silakan geser pin manual.';
}

async function handleManualMap() {
  gpsFeedbackError.value = null;
  await openMapStep(!detectedAddress.value);
}

function handleConfirmLocation() {
  const finalAddress =
    detectedAddress.value.trim() || `${selectedLat.value.toFixed(5)}, ${selectedLng.value.toFixed(5)}`;
  locationStore.setLocation(selectedLat.value, selectedLng.value, finalAddress);
  emit('confirm', {
    address: finalAddress,
    latitude: selectedLat.value,
    longitude: selectedLng.value,
  });
  emit('update:open', false);
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      gpsFeedbackError.value = null;
      const hasInitialCoords =
        typeof props.initialLat === 'number' && typeof props.initialLng === 'number';

      if (hasInitialCoords) {
        selectedLat.value = props.initialLat as number;
        selectedLng.value = props.initialLng as number;
        detectedAddress.value = props.initialAddress || '';
        openMapStep(!detectedAddress.value);
      } else {
        selectedLat.value = locationStore.userLat ?? SANGRAY_CAFE_COORDS.lat;
        selectedLng.value = locationStore.userLng ?? SANGRAY_CAFE_COORDS.lng;
        detectedAddress.value = props.initialAddress || locationStore.userAddress || '';
        step.value = 'permission';
      }
    } else {
      destroyMap();
    }
  },
);

onBeforeUnmount(() => {
  destroyMap();
});
</script>

<template>
  <DrawerRoot :open="open" @update:open="emit('update:open', $event)">
    <DrawerPortal>
      <DrawerOverlay class="fixed inset-0 z-50 bg-black/50 backdrop-blur-2xs transition-opacity duration-300" />
      <DrawerContent
        class="fixed bottom-0 left-0 right-0 z-50 mx-auto max-w-md rounded-t-3xl bg-white p-5 pb-7 shadow-2xl border-t border-gray-100 outline-none flex flex-col max-h-[88dvh]"
      >
        <div class="mx-auto w-10 h-1 rounded-full bg-gray-200 mb-4 shrink-0" />

        <div class="flex items-start justify-between gap-3 mb-3 shrink-0">
          <div>
            <DrawerTitle class="text-base font-extrabold text-gray-900">
              {{ step === 'permission' ? 'Aktifkan GPS Lokasi' : 'Tentukan Titik Antar' }}
            </DrawerTitle>
            <DrawerDescription class="text-xs font-medium text-gray-500 mt-0.5">
              {{
                step === 'permission'
                  ? 'Agar kurir mudah menemukan alamat dan estimasi jarak lebih akurat.'
                  : 'Geser peta hingga pin hijau tepat berada di titik pengantaran Anda.'
              }}
            </DrawerDescription>
          </div>
          <button
            type="button"
            @click="emit('update:open', false)"
            class="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 hover:bg-gray-200 active:scale-90 transition-transform cursor-pointer shrink-0"
            aria-label="Tutup peta"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <!-- STEP 1: PRE-PERMISSION GPS BOTTOMSHEET -->
        <div v-if="step === 'permission'" class="space-y-4 py-1">
          <div class="rounded-2xl bg-[#F0F5F2] border border-[#E2ECE5] p-4 flex items-start gap-3">
            <div class="h-10 w-10 rounded-full bg-[#0F3822] text-white flex items-center justify-center shrink-0">
              <Navigation class="h-[18px] w-[18px]" />
            </div>
            <div class="min-w-0">
              <p class="text-xs font-bold text-gray-900">Izinkan Akses Lokasi Browser</p>
              <p class="text-[11px] font-medium text-gray-600 mt-0.5 leading-relaxed">
                Koordinat GPS hanya dipakai untuk mengisi alamat & mengecek jangkauan kurir Sangray Soreang (maks. {{ courierMaxDistanceKmLabel }} km).
              </p>
            </div>
          </div>

          <div
            v-if="gpsFeedbackError"
            class="rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex items-start gap-2 text-[11px] font-semibold text-amber-800"
          >
            <AlertCircle class="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <span>{{ gpsFeedbackError }}</span>
          </div>

          <div class="space-y-2 pt-1">
            <button
              type="button"
              :disabled="locationStore.isLocating"
              @click="handleAllowGps"
              class="w-full h-11 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,border-color,color,transform] cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Loader2 v-if="locationStore.isLocating" class="h-4 w-4 animate-spin" />
              <LocateFixed v-else class="h-4 w-4" />
              <span>{{ locationStore.isLocating ? 'Mendeteksi Lokasi GPS...' : 'Izinkan & Aktifkan GPS' }}</span>
            </button>

            <button
              type="button"
              @click="handleManualMap"
              class="w-full h-11 rounded-full bg-[#F0F5F2] text-[#0F3822] border border-[#E2ECE5] text-xs font-bold hover:bg-[#E4EFE8] active:scale-[0.98] transition-[background-color,border-color,color,transform] cursor-pointer flex items-center justify-center gap-2"
            >
              <MapPin class="h-4 w-4" />
              <span>Pilih Manual di Peta</span>
            </button>
          </div>
        </div>

        <!-- STEP 2: INTERACTIVE LEAFLET PINPOINT MAP -->
        <div v-else class="overflow-y-auto overscroll-contain space-y-3 px-1.5 py-1 -mx-1.5">
          <!-- Cari Alamat -> Geser Koordinat Peta -->
          <div class="relative">
            <form
              @submit.prevent="searchAddressCoordinates(searchQuery, true)"
              class="flex items-center gap-2"
            >
              <input
                v-model="searchQuery"
                @input="handleSearchInput"
                type="text"
                placeholder="Cari jalan / daerah (misal: Cingcin Soreang)..."
                class="flex-1 h-10 px-3.5 rounded-2xl bg-[#F0F5F2] border border-[#E2ECE5] text-xs font-semibold text-gray-900 placeholder:text-gray-400 placeholder:font-medium focus:outline-none focus:bg-white focus:border-[#0F3822]/40 focus:ring-4 focus:ring-[#0F3822]/10 transition-[background-color,border-color,box-shadow]"
              />
              <button
                type="submit"
                :disabled="isSearchingAddress || searchQuery.trim().length < 3"
                class="h-10 px-3.5 rounded-2xl bg-[#0F3822] text-white text-xs font-bold hover:bg-[#174E31] active:scale-95 transition-[background-color,border-color,color,transform] cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Loader2 v-if="isSearchingAddress" class="h-3.5 w-3.5 animate-spin" />
                <span v-else>Cari</span>
              </button>
            </form>

            <!-- Dropdown hasil pencarian -->
            <div
              v-if="searchResults.length > 0"
              class="absolute left-0 right-0 top-11 z-30 rounded-2xl bg-white border border-gray-200 shadow-xl divide-y divide-gray-100 max-h-44 overflow-y-auto"
            >
              <button
                v-for="(item, idx) in searchResults"
                :key="idx"
                type="button"
                @click="selectSearchResult(item)"
                class="w-full px-3.5 py-2.5 text-left text-[11px] font-medium text-gray-700 hover:bg-[#F0F5F2] flex items-start gap-2 cursor-pointer"
              >
                <MapPin class="h-3.5 w-3.5 text-[#0F3822] shrink-0 mt-0.5" />
                <span class="line-clamp-2">{{ item.display_name }}</span>
              </button>
            </div>
          </div>

          <div
            data-vaul-no-drag
            @pointerdown.stop
            @touchstart.stop
            @mousedown.stop
            class="relative w-full h-52 rounded-2xl overflow-hidden border border-[#E2ECE5] bg-[#F0F5F2] touch-none"
          >
            <div ref="mapContainerRef" data-vaul-no-drag class="w-full h-full z-0 touch-none" />

            <!-- Center Pin Overlay -->
            <div class="pointer-events-none absolute inset-0 z-10 flex items-center justify-center pb-7">
              <div class="flex flex-col items-center">
                <div class="h-9 w-9 rounded-full bg-[#0F3822] text-white shadow-lg ring-4 ring-white flex items-center justify-center">
                  <MapPin class="h-[18px] w-[18px]" />
                </div>
                <div class="w-1.5 h-1.5 rounded-full bg-[#0F3822]/40 mt-1" />
              </div>
            </div>

            <!-- Recenter GPS Floating Button -->
            <button
              type="button"
              :disabled="locationStore.isLocating"
              @click="handleRecenterGps"
              class="absolute bottom-3 right-3 z-20 h-9 px-3 rounded-full bg-white/95 backdrop-blur-xs border border-gray-200 shadow-md text-[11px] font-bold text-[#0F3822] flex items-center gap-1.5 hover:bg-white active:scale-95 transition-[background-color,border-color,color,transform] cursor-pointer"
            >
              <Loader2 v-if="locationStore.isLocating" class="h-3.5 w-3.5 animate-spin" />
              <LocateFixed v-else class="h-3.5 w-3.5" />
              <span>GPS Saya</span>
            </button>
          </div>

          <div
            v-if="gpsFeedbackError"
            class="rounded-2xl bg-amber-50 border border-amber-200 px-3 py-2 flex items-start gap-2 text-[11px] font-semibold text-amber-800"
          >
            <AlertCircle class="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
            <span>{{ gpsFeedbackError }}</span>
          </div>

          <!-- Jarak & Status Jangkauan Kurir -->
          <div class="flex items-center justify-between gap-2">
            <span
              :class="[
                'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums',
                isWithinCourierRange
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200',
              ]"
            >
              <CheckCircle2 v-if="isWithinCourierRange" class="h-3.5 w-3.5 text-emerald-600" />
              <AlertCircle v-else class="h-3.5 w-3.5 text-amber-600" />
              <span>~{{ distanceKmLabel }} km dari Sangray Soreang</span>
            </span>

            <span class="text-[10px] font-semibold text-gray-400 tabular-nums">
              {{ selectedLat.toFixed(5) }}, {{ selectedLng.toFixed(5) }}
            </span>
          </div>

          <!-- Alamat Terdeteksi (Bisa diedit + sinkron ke peta) -->
          <div>
            <div class="flex items-center justify-between gap-2 mb-1">
              <label for="map-detected-address" class="text-[11px] font-bold text-gray-700">
                Alamat Hasil Pin Peta
              </label>
              <div class="flex items-center gap-2">
                <span v-if="isResolvingAddress" class="text-[10px] font-semibold text-[#0F3822] flex items-center gap-1">
                  <Loader2 class="h-3 w-3 animate-spin" /> Mencari alamat...
                </span>
                <button
                  v-else-if="detectedAddress.trim().length >= 4"
                  type="button"
                  @click="searchAddressCoordinates(detectedAddress, true)"
                  class="text-[10px] font-bold text-[#0F3822] underline underline-offset-2 hover:text-[#174E31] cursor-pointer"
                >
                  Cari titik alamat ini
                </button>
              </div>
            </div>
            <textarea
              id="map-detected-address"
              v-model="detectedAddress"
              rows="2"
              placeholder="Ketuk/geser peta atau lengkapi detail alamat..."
              class="w-full rounded-2xl bg-[#F0F5F2] border border-[#E2ECE5] p-3 text-xs font-semibold text-gray-900 placeholder:text-gray-400 placeholder:font-medium focus:outline-none focus:bg-white focus:border-[#0F3822]/40 focus:ring-4 focus:ring-[#0F3822]/10 shadow-2xs transition-[background-color,border-color,box-shadow] duration-150 ease-out resize-none"
            />
          </div>

          <button
            type="button"
            @click="handleConfirmLocation"
            class="w-full h-11 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,border-color,color,transform] cursor-pointer shadow-xs"
          >
            Gunakan Titik & Alamat Ini
          </button>
        </div>
      </DrawerContent>
    </DrawerPortal>
  </DrawerRoot>
</template>
