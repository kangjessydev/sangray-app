import { computed, ref } from 'vue';
import { defineStore } from 'pinia';

export interface GuestProfileData {
  name: string;
  phone: string;
  address: string;
  addressNote: string;
  latitude: number | null;
  longitude: number | null;
}

const STORAGE_KEY = 'sangray_guest_profile_v1';
const ORDER_TYPE_STORAGE_KEY = 'sangray_v2_preferred_order_type';

function loadInitialPreferredOrderType(): 'delivery' | 'pickup' {
  if (typeof window === 'undefined') return 'delivery';
  try {
    return window.localStorage.getItem(ORDER_TYPE_STORAGE_KEY) === 'pickup' ? 'pickup' : 'delivery';
  } catch {
    return 'delivery';
  }
}

const DEFAULT_PROFILE: GuestProfileData = {
  name: '',
  phone: '',
  address: '',
  addressNote: '',
  latitude: null,
  longitude: null,
};

export function extractIndonesianLocalPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  let local = digits;
  if (local.startsWith('62')) {
    local = local.slice(2);
  }
  local = local.replace(/^0+/, '');
  return local.slice(0, 14);
}

export function normalizeIndonesianWhatsapp(raw: string): string {
  const local = extractIndonesianLocalPhone(raw);
  return local ? `+62${local}` : '';
}

export function isValidIndonesianWhatsapp(raw: string): boolean {
  const normalized = normalizeIndonesianWhatsapp(raw);
  return /^\+62[1-9][0-9]{7,13}$/.test(normalized);
}

export function sanitizeAddressNote(raw: string): string {
  return raw
    .replace(/[()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

function toSafeString(val: unknown, fallback: string): string {
  return typeof val === 'string' ? val : fallback;
}

function toSafeNullableCoord(val: unknown, min: number, max: number, fallback: number | null): number | null {
  if (val === null) return null;
  if (typeof val === 'number' && Number.isFinite(val) && val >= min && val <= max) {
    return val;
  }
  return fallback;
}

function sanitizeProfile(input: unknown, base: GuestProfileData = DEFAULT_PROFILE): GuestProfileData {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ...base };
  }
  const raw = input as Record<string, unknown>;
  const rawPhone = toSafeString(raw.phone, base.phone);
  const normalizedPhone = rawPhone ? normalizeIndonesianWhatsapp(rawPhone) || rawPhone.trim() : '';

  return {
    name: toSafeString(raw.name, base.name),
    phone: normalizedPhone,
    address: toSafeString(raw.address, base.address),
    addressNote: sanitizeAddressNote(toSafeString(raw.addressNote, base.addressNote)),
    latitude: toSafeNullableCoord(raw.latitude, -90, 90, base.latitude),
    longitude: toSafeNullableCoord(raw.longitude, -180, 180, base.longitude),
  };
}

function loadInitialProfile(): GuestProfileData {
  if (typeof window === 'undefined') return { ...DEFAULT_PROFILE };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE };
    const parsed: unknown = JSON.parse(raw);
    return sanitizeProfile(parsed, DEFAULT_PROFILE);
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export const useGuestProfileStore = defineStore('guestProfile', () => {
  const profile = ref<GuestProfileData>(loadInitialProfile());
  const preferredOrderType = ref<'delivery' | 'pickup'>(loadInitialPreferredOrderType());

  function setPreferredOrderType(type: 'delivery' | 'pickup') {
    preferredOrderType.value = type;
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(ORDER_TYPE_STORAGE_KEY, type);
    } catch {
      // Abaikan jika storage penuh / dibatasi
    }
  }

  const hasBasicInfo = computed(
    () =>
      (typeof profile.value.name === 'string' ? profile.value.name : '').trim().length > 0 &&
      (typeof profile.value.phone === 'string' ? profile.value.phone : '').trim().length > 0,
  );

  const isComplete = computed(
    () =>
      hasBasicInfo.value &&
      (typeof profile.value.address === 'string' ? profile.value.address : '').trim().length > 0,
  );

  const initials = computed(() => {
    const clean = (typeof profile.value.name === 'string' ? profile.value.name : '').trim();
    if (!clean) return '';
    const parts = clean.split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  });

  function persist() {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile.value));
    } catch {
      // Abaikan jika storage browser penuh / dibatasi
    }
  }

  function updateProfile(partial: Partial<GuestProfileData>) {
    profile.value = sanitizeProfile(partial, profile.value);
    persist();
  }

  function clearProfile() {
    profile.value = { ...DEFAULT_PROFILE };
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Abaikan error storage
      }
    }
  }

  return {
    profile,
    preferredOrderType,
    hasBasicInfo,
    isComplete,
    initials,
    setPreferredOrderType,
    updateProfile,
    clearProfile,
  };
});
