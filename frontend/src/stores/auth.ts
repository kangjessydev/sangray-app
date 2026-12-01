import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { ApiError, request } from '@/api/client';

export type StaffUiRole = 'ADMIN' | 'COURIER';

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  fullName: string;
  role: string;
  uiRole: StaffUiRole;
  isActive: boolean;
}

interface BackendStaffProfile {
  id: string;
  email: string;
  fullName?: string;
  name?: string;
  role: string;
  uiRole?: StaffUiRole;
  isActive?: boolean;
}

interface BackendLoginResponse {
  authenticated: boolean;
  user: BackendStaffProfile;
}

const LEGACY_STORAGE_KEYS = [
  'sangray_admin_token',
  'sangray_admin_profile',
  'sangray_admin_user',
  'sangray_v2_staff_profile',
] as const;

function safeStorageRemove(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Abaikan error storage browser
  }
}

function clearLegacyAuthStorage(): void {
  for (const key of LEGACY_STORAGE_KEYS) {
    safeStorageRemove(key);
  }
}

export function mapStaffUiRole(role?: string, uiRole?: string): StaffUiRole {
  if (uiRole === 'COURIER' || uiRole === 'ADMIN') {
    return uiRole;
  }
  return (role || '').trim().toLowerCase() === 'courier' ? 'COURIER' : 'ADMIN';
}

function normalizeAdminUser(raw: BackendStaffProfile): AdminUser {
  const fullName = (raw.fullName || raw.name || '').trim();
  const name = (raw.name || raw.fullName || '').trim();
  return {
    id: raw.id,
    email: raw.email,
    name: name || fullName,
    fullName: fullName || name,
    role: raw.role,
    uiRole: mapStaffUiRole(raw.role, raw.uiRole),
    isActive: raw.isActive !== false,
  };
}

export const useAuthStore = defineStore('auth', () => {
  // Bersihkan residu token/profil lama dari localStorage saat inisialisasi store
  clearLegacyAuthStorage();

  const adminUser = ref<AdminUser | null>(null);
  const isHydrated = ref(false);
  const loading = ref(false);

  let inFlightHydration: Promise<boolean> | null = null;

  const isAuthenticated = computed(() => Boolean(adminUser.value));

  // Alias kompatibilitas untuk view lain hingga migrasi API penuh selesai
  const user = adminUser;
  const token = computed(() => '');

  function clearSession(markHydrated = true): void {
    adminUser.value = null;
    if (markHydrated) {
      isHydrated.value = true;
    }
    clearLegacyAuthStorage();
  }

  async function hydrateSession(force = false): Promise<boolean> {
    if (!force && isHydrated.value) {
      return isAuthenticated.value;
    }

    if (!force && inFlightHydration) {
      return inFlightHydration;
    }

    const task = (async (): Promise<boolean> => {
      loading.value = true;
      try {
        const profile = await request<BackendStaffProfile>('/admin/auth/me', {
          method: 'GET',
          skipAuthRedirect: true,
        });
        adminUser.value = normalizeAdminUser(profile);
        isHydrated.value = true;
        return true;
      } catch (err: unknown) {
        const statusCode = err instanceof ApiError ? err.statusCode : 0;
        if (statusCode === 401 || statusCode === 403) {
          clearSession(true);
        } else {
          // Jangan menyisakan state sesi stale jika gagal validasi; biarkan percobaan ulang pada navigasi berikutnya
          adminUser.value = null;
          isHydrated.value = false;
        }
        return false;
      } finally {
        loading.value = false;
        inFlightHydration = null;
      }
    })();

    inFlightHydration = task;
    return task;
  }

  async function login(email: string, password: string): Promise<AdminUser> {
    loading.value = true;
    try {
      const res = await request<BackendLoginResponse>('/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
        skipAuthRedirect: true,
      });

      if (!res?.user) {
        throw new Error('Respons login dari server tidak memuat profil staf.');
      }

      const normalized = normalizeAdminUser(res.user);
      adminUser.value = normalized;
      isHydrated.value = true;
      clearLegacyAuthStorage();
      return normalized;
    } finally {
      loading.value = false;
    }
  }

  async function logout(): Promise<void> {
    loading.value = true;
    try {
      await request<{ ok: boolean }>('/admin/auth/logout', {
        method: 'POST',
        skipAuthRedirect: true,
      });
    } catch {
      // Tetap bersihkan sesi lokal walau server offline atau cookie sudah kedaluwarsa
    } finally {
      clearSession(true);
      loading.value = false;
    }
  }

  function setUser(newUser: Partial<AdminUser> | null): void {
    if (!newUser) {
      adminUser.value = null;
      return;
    }
    const base = adminUser.value;
    const role = newUser.role ?? base?.role ?? 'staff';
    const fullName = (newUser.fullName ?? newUser.name ?? base?.fullName ?? '').trim();
    adminUser.value = {
      id: newUser.id ?? base?.id ?? '',
      email: newUser.email ?? base?.email ?? '',
      name: (newUser.name ?? fullName) || base?.name || '',
      fullName: fullName || base?.fullName || '',
      role,
      uiRole: mapStaffUiRole(role, newUser.uiRole ?? base?.uiRole),
      isActive: newUser.isActive ?? base?.isActive ?? true,
    };
  }

  return {
    adminUser,
    user,
    token,
    isHydrated,
    loading,
    isAuthenticated,
    clearSession,
    hydrateSession,
    checkAuth: hydrateSession,
    login,
    logout,
    setUser,
  };
});
