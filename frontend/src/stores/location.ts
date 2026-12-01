import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { loadDeliveryOperations } from '@/utils/operationalStorage';

// Koordinat Resmi Sangray Cafe Soreang (Cingcin Kolot) - Single Source of Truth
export const SANGRAY_CAFE_COORDS = {
  lat: -7.027893,
  lng: 107.545364,
  address: 'Jl. Sukaramai no.111 Cingcin, Soreang, Bandung (kmp. cingcin kolot)',
};

export function isValidDeliveryCoordinate(
  lat: number | null | undefined,
  lng: number | null | undefined,
): boolean {
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  if (lat === 0 && lng === 0) return false;
  return true;
}

/**
 * Rumus Haversine menghitung jarak lurus dalam meter
 */
export function calculateHaversineDistanceM(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371e3; // Radius bumi dalam meter
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
}

function safeStorageGet(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Abaikan jika storage browser penuh / dibatasi
  }
}

function safeStorageRemove(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Abaikan error storage
  }
}

function parseFiniteCoord(raw: string | null, min: number, max: number): number | null {
  if (raw === null || raw.trim() === '') return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return null;
  }
  return parsed;
}

export const useLocationStore = defineStore('location', () => {
  const savedLat = parseFiniteCoord(safeStorageGet('sangray_user_lat'), -90, 90);
  const savedLng = parseFiniteCoord(safeStorageGet('sangray_user_lng'), -180, 180);
  const hasValidInitialCoords = isValidDeliveryCoordinate(savedLat, savedLng);
  const savedAddress = safeStorageGet('sangray_user_address');

  const userLat = ref<number | null>(hasValidInitialCoords ? savedLat : null);
  const userLng = ref<number | null>(hasValidInitialCoords ? savedLng : null);
  const userAddress = ref<string | null>(savedAddress || null);
  const isLocating = ref(false);
  const locationError = ref<string | null>(null);
  const serverCourierMaxDistanceM = ref<number | null>(null);

  const courierMaxDistanceM = computed<number>(() => {
    if (
      typeof serverCourierMaxDistanceM.value === 'number' &&
      Number.isFinite(serverCourierMaxDistanceM.value) &&
      serverCourierMaxDistanceM.value > 0
    ) {
      return serverCourierMaxDistanceM.value;
    }
    return Math.max(1, loadDeliveryOperations().courierMaxDistanceKm) * 1000;
  });

  function setServerCourierMaxDistanceM(distanceMeters: number | null) {
    if (typeof distanceMeters === 'number' && Number.isFinite(distanceMeters) && distanceMeters > 0) {
      serverCourierMaxDistanceM.value = Math.round(distanceMeters);
    } else if (distanceMeters === null) {
      serverCourierMaxDistanceM.value = null;
    }
  }

  const hasLocation = computed(() => isValidDeliveryCoordinate(userLat.value, userLng.value));

  const straightLineDistanceM = computed(() => {
    if (!hasLocation.value || userLat.value === null || userLng.value === null) {
      return null;
    }
    return calculateHaversineDistanceM(
      SANGRAY_CAFE_COORDS.lat,
      SANGRAY_CAFE_COORDS.lng,
      userLat.value,
      userLng.value,
    );
  });

  const straightLineDistanceKm = computed(() => {
    if (straightLineDistanceM.value === null) return null;
    return (straightLineDistanceM.value / 1000).toFixed(1);
  });

  const isInCourierRange = computed(() => {
    if (straightLineDistanceM.value === null) return null;
    return straightLineDistanceM.value <= courierMaxDistanceM.value;
  });

  async function reverseGeocode(lat: number, lon: number, signal?: AbortSignal): Promise<string> {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=18&addressdetails=1`,
        { headers: { 'Accept-Language': 'id' }, signal },
      );
      if (res.ok) {
        const data = await res.json();
        const displayName = data.display_name || `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
        return displayName;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      console.warn('Reverse geocode gagal:', err);
    }
    return `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
  }

  function setLocation(lat: number, lng: number, address?: string) {
    if (!isValidDeliveryCoordinate(lat, lng)) {
      return;
    }
    userLat.value = Number(lat.toFixed(6));
    userLng.value = Number(lng.toFixed(6));
    if (typeof address === 'string' && address.trim().length > 0) {
      userAddress.value = address;
      safeStorageSet('sangray_user_address', address);
    }
    safeStorageSet('sangray_user_lat', userLat.value.toString());
    safeStorageSet('sangray_user_lng', userLng.value.toString());
    locationError.value = null;
  }

  async function detectCurrentLocation(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      locationError.value = 'Browser Anda tidak mendukung geolokasi GPS.';
      return false;
    }

    isLocating.value = true;
    locationError.value = null;

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const rawLat = pos.coords.latitude;
          const rawLng = pos.coords.longitude;
          if (!Number.isFinite(rawLat) || !Number.isFinite(rawLng)) {
            isLocating.value = false;
            locationError.value = 'Koordinat GPS tidak valid. Silakan pilih lokasi di peta.';
            resolve(false);
            return;
          }

          const lat = Number(rawLat.toFixed(6));
          const lng = Number(rawLng.toFixed(6));
          userLat.value = lat;
          userLng.value = lng;
          safeStorageSet('sangray_user_lat', lat.toString());
          safeStorageSet('sangray_user_lng', lng.toString());

          // Ambil nama alamat otomatis
          const addr = await reverseGeocode(lat, lng);
          userAddress.value = addr;
          safeStorageSet('sangray_user_address', addr);

          isLocating.value = false;
          resolve(true);
        },
        (err) => {
          isLocating.value = false;
          let msg = 'Izin lokasi tidak diberikan atau GPS tidak aktif.';
          if (err.code === err.TIMEOUT) {
            msg = 'Waktu deteksi GPS habis. Silakan pilih lokasi di peta.';
          }
          locationError.value = msg;
          resolve(false);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
      );
    });
  }

  function resetLocation() {
    userLat.value = null;
    userLng.value = null;
    userAddress.value = null;
    safeStorageRemove('sangray_user_lat');
    safeStorageRemove('sangray_user_lng');
    safeStorageRemove('sangray_user_address');
  }

  return {
    SANGRAY_CAFE_COORDS,
    courierMaxDistanceM,
    setServerCourierMaxDistanceM,
    userLat,
    userLng,
    userAddress,
    isLocating,
    locationError,
    hasLocation,
    straightLineDistanceM,
    straightLineDistanceKm,
    isInCourierRange,
    setLocation,
    detectCurrentLocation,
    reverseGeocode,
    resetLocation,
  };
});
