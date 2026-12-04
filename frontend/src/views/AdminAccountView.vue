<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import StaffPageHeader from '@/components/StaffPageHeader.vue';
import {
  Bell,
  Building2,
  Check,
  ChevronRight,
  Clock,
  CreditCard,
  LogOut,
  MapPin,
  ShieldCheck,
  Store,
  Truck,
} from 'lucide-vue-next';
import BottomSheet from '@/components/BottomSheet.vue';
import AccountBusinessProfileSheet from '@/components/admin/account/AccountBusinessProfileSheet.vue';
import AccountNotificationSettingsSheet from '@/components/admin/account/AccountNotificationSettingsSheet.vue';
import {
  fetchAdminPaymentMethods,
  fetchAdminShippingMethods,
  type PaymentMethodItem,
  type ShippingMethodItem,
} from '@/utils/shippingPaymentApi';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import {
  fetchOperationalSettingsFromApi,
  loadBusinessProfile,
  loadDeliveryOperations,
  loadNotificationSettings,
  loadStoreOperations,
  syncCourierOnlineStatusToApi,
  syncOperationalSettingsToApi,
  syncStoreEmergencyCloseToApi,
  trySaveBusinessProfile,
  trySaveDeliveryOperations,
  type BusinessProfileSettings,
  type DeliveryOperationsSettings,
  type NotificationSettings,
  type StoreOperationsSettings,
} from '@/utils/operationalStorage';

type StaffPreviewRole = 'ADMIN' | 'COURIER';

const router = useRouter();
const authStore = useAuthStore();
const toastStore = useToastStore();

const loggedInRole = computed<StaffPreviewRole>(() =>
  authStore.adminUser?.uiRole === 'COURIER' ||
  authStore.adminUser?.role?.toUpperCase() === 'COURIER'
    ? 'COURIER'
    : 'ADMIN',
);
const rawStaffRole = computed(() => (authStore.adminUser?.role || '').trim().toLowerCase());
const canManageShippingAndPayments = computed(
  () => loggedInRole.value === 'ADMIN' && rawStaffRole.value === 'owner',
);
const canPreviewRoles = computed(() => loggedInRole.value === 'ADMIN');
const activeRole = ref<StaffPreviewRole>(loggedInRole.value);

function formatStaffRoleLabel(role?: string, uiRole?: string): string {
  switch ((role || '').trim().toLowerCase()) {
    case 'owner':
      return 'Owner';
    case 'courier':
      return 'Kurir Kafe';
    default:
      return uiRole === 'COURIER' ? 'Kurir Kafe' : 'Owner';
  }
}

const staffProfile = computed(() => {
  const serverUser = authStore.user;
  return {
    fullName: serverUser?.fullName?.trim() || serverUser?.name?.trim() || 'Staf Sangray',
    email: serverUser?.email?.trim() || '-',
    roleLabel: formatStaffRoleLabel(serverUser?.role, serverUser?.uiRole),
    isActive: serverUser?.isActive !== false,
  };
});

const staffInitials = computed(() => {
  const parts = staffProfile.value.fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
});

const storeOps = ref<StoreOperationsSettings>(loadStoreOperations());
const deliveryOps = ref<DeliveryOperationsSettings>(loadDeliveryOperations());
const businessProfile = ref<BusinessProfileSettings>(loadBusinessProfile());
const notificationSettings = ref<NotificationSettings>(loadNotificationSettings());
const dynamicShippingMethods = ref<ShippingMethodItem[]>([]);
const dynamicPaymentMethods = ref<PaymentMethodItem[]>([]);

const isClosedNoteSheetOpen = ref(false);
const draftClosedNote = ref('');
const isCourierReasonSheetOpen = ref(false);
const draftCourierOfflineReason = ref('');
const isBusinessSheetOpen = ref(false);
const isNotificationSheetOpen = ref(false);
const isLogoutSheetOpen = ref(false);
const isLoadingOps = ref(true);
const isSavingOperational = ref(false);
const isLoggingOut = ref(false);

function showStorageErrorWarning(): void {
  // Best-effort localStorage sync after server success; never block operational mutations
}

onMounted(async () => {
  try {
    const [opsResult, shippingList, paymentList] = await Promise.all([
      fetchOperationalSettingsFromApi(),
      canManageShippingAndPayments.value
        ? fetchAdminShippingMethods().catch(() => [] as ShippingMethodItem[])
        : Promise.resolve([] as ShippingMethodItem[]),
      canManageShippingAndPayments.value
        ? fetchAdminPaymentMethods().catch(() => [] as PaymentMethodItem[])
        : Promise.resolve([] as PaymentMethodItem[]),
    ]);
    if (opsResult?.data) {
      storeOps.value = opsResult.data.storeOperations;
      deliveryOps.value = opsResult.data.deliveryOperations;
      businessProfile.value = opsResult.data.businessProfile;
    } else {
      storeOps.value = loadStoreOperations();
      deliveryOps.value = loadDeliveryOperations();
      businessProfile.value = loadBusinessProfile();
    }
    dynamicShippingMethods.value = shippingList;
    dynamicPaymentMethods.value = paymentList;
  } finally {
    isLoadingOps.value = false;
  }
});

const weeklyScheduleSummary = computed(() => {
  const openDays = storeOps.value.weeklySchedule.filter((d) => d.isOpen);
  if (openDays.length === 0) return 'Semua hari libur';
  const allowScheduled = storeOps.value.allowScheduledOrders === true;
  const slotCount = storeOps.value.scheduledTimeSlots?.length ?? 0;
  const schedTag = allowScheduled
    ? slotCount > 0
      ? ` • ${slotCount} slot jadwal`
      : ' • Belum ada slot jadwal'
    : '';
  if (openDays.length === 7) {
    const first = openDays[0];
    const allSame = openDays.every(
      (d) => d.openTime === first.openTime && d.closeTime === first.closeTime,
    );
    if (allSame) return `Setiap hari ${first.openTime}–${first.closeTime} WIB${schedTag}`;
  }
  return `${openDays.length} hari buka (WIB)${schedTag}`;
});

const deliveryMethodsSummary = computed(() => {
  const active = dynamicShippingMethods.value.filter((m) => m.isActive);
  if (active.length === 0) return 'Belum ada layanan aktif';
  return active.map((m) => m.name).join(' • ');
});

const paymentSummary = computed(() => {
  const active = dynamicPaymentMethods.value.filter((m) => m.isActive);
  if (active.length === 0) return 'Belum ada metode aktif';
  return active.map((m) => m.name).join(' • ');
});

const notificationSummary = computed(() => {
  const soundOn =
    activeRole.value === 'ADMIN'
      ? notificationSettings.value.adminSoundEnabled
      : notificationSettings.value.courierSoundEnabled;
  const parts: string[] = [];
  if (notificationSettings.value.pushEnabled) parts.push('Notif HP Aktif');
  parts.push(soundOn ? 'Dering Aktif' : 'Dering Mati');
  return parts.join(' • ');
});

async function toggleStoreOpen(): Promise<void> {
  if (isSavingOperational.value || isLoadingOps.value) return;
  const nextIsOpen = !storeOps.value.isOpen;
  isSavingOperational.value = true;
  try {
    const syncRes = await syncStoreEmergencyCloseToApi(
      !nextIsOpen,
      nextIsOpen ? undefined : storeOps.value.closedNote || undefined,
    );
    if (!syncRes.synced) {
      toastStore.error(
        'Gagal memperbarui status toko di server',
        syncRes.error || 'Periksa koneksi atau sesi login Anda.',
      );
      return;
    }
    if (syncRes.data?.storeOperations) {
      storeOps.value = syncRes.data.storeOperations;
    }
    toastStore.success(
      storeOps.value.isOpen
        ? 'Toko dibuka — pelanggan dapat membuat pesanan'
        : 'Toko ditutup sementara',
    );
  } finally {
    isSavingOperational.value = false;
  }
}

function openClosedNoteSheet(): void {
  draftClosedNote.value = storeOps.value.closedNote;
  isClosedNoteSheetOpen.value = true;
}

async function submitClosedNote(): Promise<void> {
  if (isSavingOperational.value || isLoadingOps.value) return;
  isSavingOperational.value = true;
  try {
    const syncRes = await syncStoreEmergencyCloseToApi(true, draftClosedNote.value.trim());
    if (!syncRes.synced) {
      toastStore.error(
        'Gagal menyimpan alasan tutup toko ke server',
        syncRes.error || 'Periksa koneksi atau sesi login Anda.',
      );
      return;
    }
    if (syncRes.data?.storeOperations) {
      storeOps.value = syncRes.data.storeOperations;
    }
    isClosedNoteSheetOpen.value = false;
    toastStore.success('Alasan tutup toko disimpan.');
  } finally {
    isSavingOperational.value = false;
  }
}

async function handleSaveBusiness(nextProfile: BusinessProfileSettings): Promise<void> {
  if (isSavingOperational.value) return;
  isSavingOperational.value = true;
  try {
    const syncRes = await syncOperationalSettingsToApi({ businessProfile: nextProfile });
    if (!syncRes.synced) {
      toastStore.error(
        'Gagal menyimpan profil outlet ke server',
        syncRes.error || 'Periksa koneksi atau sesi login Anda.',
      );
      return;
    }
    const saved = syncRes.data?.businessProfile ?? nextProfile;
    businessProfile.value = saved;
    if (!trySaveBusinessProfile(saved).ok) {
      showStorageErrorWarning();
    }
    isBusinessSheetOpen.value = false;
    toastStore.success('Profil outlet berhasil diperbarui.');
  } finally {
    isSavingOperational.value = false;
  }
}

async function toggleCourierOnline(): Promise<void> {
  if (isSavingOperational.value) return;
  const nextVal = !deliveryOps.value.isCafeCourierOnline;
  const nextPayload = {
    ...deliveryOps.value,
    isCafeCourierOnline: nextVal,
    cafeCourierOfflineReason: nextVal ? '' : (deliveryOps.value.cafeCourierOfflineReason ?? ''),
  };
  isSavingOperational.value = true;
  try {
    const syncRes = await syncCourierOnlineStatusToApi(nextVal);
    if (!syncRes.synced) {
      toastStore.error(
        'Gagal mengubah status kurir di server',
        syncRes.error || 'Periksa koneksi atau sesi login Anda.',
      );
      return;
    }
    const saved = syncRes.data?.deliveryOperations ?? nextPayload;
    deliveryOps.value = saved;
    if (!trySaveDeliveryOperations(saved).ok) {
      showStorageErrorWarning();
    }
    toastStore.success(nextVal ? 'Status Siap Antar diaktifkan.' : 'Status Siap Antar dimatikan.');
  } finally {
    isSavingOperational.value = false;
  }
}

function openCourierOfflineReasonSheet(): void {
  draftCourierOfflineReason.value = deliveryOps.value.cafeCourierOfflineReason ?? '';
  isCourierReasonSheetOpen.value = true;
}

async function submitCourierOfflineReason(): Promise<void> {
  if (isSavingOperational.value) return;
  const reason = draftCourierOfflineReason.value.trim();
  const nextPayload = {
    ...deliveryOps.value,
    isCafeCourierOnline: false,
    cafeCourierOfflineReason: reason,
  };
  isSavingOperational.value = true;
  try {
    const syncRes = await syncCourierOnlineStatusToApi(false, reason);
    if (!syncRes.synced) {
      toastStore.error(
        'Gagal menyimpan alasan kurir offline ke server',
        syncRes.error || 'Periksa koneksi atau sesi login Anda.',
      );
      return;
    }
    const saved = syncRes.data?.deliveryOperations ?? nextPayload;
    deliveryOps.value = saved;
    if (!trySaveDeliveryOperations(saved).ok) {
      showStorageErrorWarning();
    }
    isCourierReasonSheetOpen.value = false;
    toastStore.success('Alasan kurir offline disimpan.');
  } finally {
    isSavingOperational.value = false;
  }
}

async function confirmLogout(): Promise<void> {
  if (isLoggingOut.value) return;
  isLoggingOut.value = true;
  try {
    await authStore.logout();
    isLogoutSheetOpen.value = false;
    toastStore.success('Anda telah keluar dari sesi staf.');
    await router.replace('/login');
  } finally {
    isLoggingOut.value = false;
  }
}
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 pb-28">
    <!-- Header Sticky Seragam -->
    <StaffPageHeader
      title="Akun & Pengaturan"
      subtitle="Pusat kendali operasional Sangray"
    >
      <template #icon>
        <ShieldCheck class="h-5 w-5" aria-hidden="true" />
      </template>
      <template #actions>
        <span
          class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold"
          :class="
            activeRole === 'ADMIN'
              ? 'bg-[#0F3822]/10 text-[#0F3822]'
              : 'bg-amber-100 text-amber-800'
          "
        >
          <span>{{ activeRole === 'ADMIN' ? 'Owner / Admin' : 'Kurir Kafe' }}</span>
        </span>
      </template>
      <template #bottom>
        <div
          v-if="canPreviewRoles"
          role="tablist"
          aria-label="Pratinjau peran akun"
          class="bg-[#E5ECE7] p-1 rounded-full grid grid-cols-2 gap-1"
        >
          <button
            type="button"
            role="tab"
            :aria-selected="activeRole === 'ADMIN'"
            @click="activeRole = 'ADMIN'"
            class="h-9 rounded-full text-xs font-bold transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            :class="
              activeRole === 'ADMIN'
                ? 'bg-white text-[#0F3822] shadow-xs'
                : 'text-gray-600 hover:text-gray-900'
            "
          >
            Owner / Admin
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="activeRole === 'COURIER'"
            @click="activeRole = 'COURIER'"
            class="h-9 rounded-full text-xs font-bold transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            :class="
              activeRole === 'COURIER'
                ? 'bg-white text-[#0F3822] shadow-xs'
                : 'text-gray-600 hover:text-gray-900'
            "
          >
            Kurir Kafe
          </button>
        </div>
      </template>
    </StaffPageHeader>

    <main class="max-w-md mx-auto px-4 pt-4 space-y-4">
      <!-- KARTU ATAS: Profil Staf + Status Toko (Admin) / Status Siap Antar (Kurir) -->
      <section class="bg-white rounded-3xl border border-gray-100 shadow-sm divide-y divide-gray-100 overflow-hidden">
        <div class="p-4 flex items-center gap-3.5">
          <div class="w-12 h-12 rounded-2xl bg-[#0F3822] text-white flex items-center justify-center shrink-0 text-sm font-extrabold tracking-tight">
            {{ staffInitials }}
          </div>
          <div class="min-w-0 flex-1">
            <p class="text-sm font-extrabold text-gray-900 truncate">{{ staffProfile.fullName }}</p>
            <p class="text-xs text-gray-500 truncate">{{ staffProfile.email }}</p>
            <div class="flex items-center gap-1.5 mt-1">
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F3F7F4] text-[#0F3822] border border-[#0F3822]/15">
                {{ staffProfile.roleLabel }}
              </span>
              <span
                class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold"
                :class="staffProfile.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'"
              >
                <span class="w-1.5 h-1.5 rounded-full" :class="staffProfile.isActive ? 'bg-emerald-500' : 'bg-gray-400'" />
                <span>{{ staffProfile.isActive ? 'Aktif' : 'Nonaktif' }}</span>
              </span>
            </div>
          </div>
        </div>

        <!-- Inline Toggle Status Toko (ADMIN) -->
        <div v-if="activeRole === 'ADMIN'" class="p-4 space-y-2.5">
          <div class="flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <div
                class="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
                :class="storeOps.isOpen ? 'bg-emerald-50 text-[#0F3822]' : 'bg-rose-50 text-rose-600'"
              >
                <Store class="w-5 h-5" />
              </div>
              <div class="min-w-0">
                <p class="text-sm font-bold text-gray-900">Status Toko</p>
                <p class="text-xs text-gray-500">
                  {{ storeOps.isOpen ? 'Buka & menerima pesanan' : 'Tutup sementara' }}
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              :aria-checked="storeOps.isOpen"
              :disabled="isSavingOperational || isLoadingOps"
              aria-label="Toggle buka atau tutup toko"
              class="relative inline-flex h-7 w-12 p-1 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
              :class="storeOps.isOpen ? 'bg-[#0F3822]' : 'bg-gray-300'"
              @click="toggleStoreOpen"
            >
              <span
                class="inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform"
                :class="storeOps.isOpen ? 'translate-x-5' : 'translate-x-0'"
              />
            </button>
          </div>

          <div
            v-if="!storeOps.isOpen"
            class="bg-[#F7FAF8] rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 border border-gray-200/60"
          >
            <p class="text-xs text-gray-600 truncate">
              <span class="font-semibold text-gray-800">Alasan:</span>
              {{ storeOps.closedNote || 'Belum ada catatan tutup' }}
            </p>
            <button
              type="button"
              :disabled="isSavingOperational || isLoadingOps"
              class="text-xs font-bold text-[#0F3822] hover:underline shrink-0 cursor-pointer disabled:opacity-50"
              @click="openClosedNoteSheet"
            >
              Ubah
            </button>
          </div>
        </div>

        <!-- Inline Toggle Status Kurir Kafe (Owner & Kurir) -->
        <div
          class="p-4 space-y-3"
          :class="activeRole === 'ADMIN' ? 'border-t border-gray-100' : ''"
        >
          <div class="flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <div
                class="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
                :class="deliveryOps.isCafeCourierOnline ? 'bg-emerald-50 text-[#0F3822]' : 'bg-gray-100 text-gray-500'"
              >
                <Truck class="w-5 h-5" />
              </div>
              <div class="min-w-0">
                <p class="text-sm font-bold text-gray-900">Status Kurir Kafe</p>
                <p class="text-xs text-gray-500">
                  {{ deliveryOps.isCafeCourierOnline ? 'Online • Siap terima tugas' : 'Offline • Tidak terima tugas' }}
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              :aria-checked="deliveryOps.isCafeCourierOnline"
              :disabled="isSavingOperational"
              aria-label="Toggle status siap antar kurir"
              class="relative inline-flex h-7 w-12 p-1 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
              :class="deliveryOps.isCafeCourierOnline ? 'bg-[#0F3822]' : 'bg-gray-300'"
              @click="toggleCourierOnline"
            >
              <span
                class="inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform"
                :class="deliveryOps.isCafeCourierOnline ? 'translate-x-5' : 'translate-x-0'"
              />
            </button>
          </div>

          <div
            v-if="!deliveryOps.isCafeCourierOnline"
            class="bg-[#F7FAF8] rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 border border-gray-200/60"
          >
            <p class="text-xs text-gray-600 truncate">
              <span class="font-semibold text-gray-800">Alasan:</span>
              {{ deliveryOps.cafeCourierOfflineReason || 'Belum ada alasan offline' }}
            </p>
            <button
              type="button"
              class="text-xs font-bold text-[#0F3822] hover:underline shrink-0 cursor-pointer"
              @click="openCourierOfflineReasonSheet"
            >
              Ubah
            </button>
          </div>

          <div
            v-if="activeRole !== 'ADMIN'"
            class="bg-[#F7FAF8] rounded-2xl p-3 border border-gray-200/60 flex items-start gap-2.5"
          >
            <MapPin class="w-4 h-4 text-[#0F3822] shrink-0 mt-0.5" />
            <div class="min-w-0">
              <p class="text-xs font-bold text-gray-900">{{ businessProfile.storeName }}</p>
              <p class="text-xs text-gray-600 leading-relaxed">{{ businessProfile.outletAddress }}</p>
            </div>
          </div>
        </div>
      </section>

      <!-- KHUSUS ADMIN: GRUP 1 & GRUP 2 -->
      <template v-if="activeRole === 'ADMIN'">
        <!-- GRUP 1: PENGATURAN OUTLET -->
        <section class="space-y-1.5">
          <h2 class="text-[11px] font-bold uppercase tracking-wider text-gray-500 px-1">
            Pengaturan Outlet
          </h2>
          <div class="bg-white rounded-3xl border border-gray-100 shadow-sm divide-y divide-gray-100 overflow-hidden">
            <button
              type="button"
              class="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-[#F7FAF8] transition-colors cursor-pointer"
              @click="isBusinessSheetOpen = true"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div class="w-10 h-10 rounded-2xl bg-[#F7FAF8] text-[#0F3822] flex items-center justify-center shrink-0">
                  <Building2 class="w-5 h-5" />
                </div>
                <div class="min-w-0">
                  <p class="text-sm font-bold text-gray-900">Profil &amp; Lokasi Outlet</p>
                  <p class="text-xs text-gray-500 truncate">
                    {{ businessProfile.storeName }}{{ businessProfile.branchName ? ` • ${businessProfile.branchName}` : '' }}
                  </p>
                </div>
              </div>
              <ChevronRight class="w-4 h-4 text-gray-400 shrink-0" />
            </button>

            <button
              type="button"
              class="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-[#F7FAF8] transition-colors cursor-pointer"
              @click="router.push('/admin/settings/schedule')"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div class="w-10 h-10 rounded-2xl bg-[#F7FAF8] text-[#0F3822] flex items-center justify-center shrink-0">
                  <Clock class="w-5 h-5" />
                </div>
                <div class="min-w-0">
                  <p class="text-sm font-bold text-gray-900">Jam Operasional</p>
                  <p class="text-xs text-gray-500 truncate tabular-nums">{{ weeklyScheduleSummary }}</p>
                </div>
              </div>
              <ChevronRight class="w-4 h-4 text-gray-400 shrink-0" />
            </button>
          </div>
        </section>

        <!-- GRUP 2: LAYANAN & TRANSAKSI -->
        <section class="space-y-1.5">
          <h2 class="text-[11px] font-bold uppercase tracking-wider text-gray-500 px-1">
            Layanan &amp; Transaksi
          </h2>
          <div class="bg-white rounded-3xl border border-gray-100 shadow-sm divide-y divide-gray-100 overflow-hidden">
            <button
              type="button"
              class="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-[#F7FAF8] transition-colors cursor-pointer"
              @click="router.push('/admin/settings/shipping')"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div class="w-10 h-10 rounded-2xl bg-[#F7FAF8] text-[#0F3822] flex items-center justify-center shrink-0">
                  <Truck class="w-5 h-5" />
                </div>
                <div class="min-w-0">
                  <p class="text-sm font-bold text-gray-900">Layanan Pengiriman</p>
                  <p class="text-xs text-gray-500 truncate">{{ deliveryMethodsSummary }}</p>
                </div>
              </div>
              <ChevronRight class="w-4 h-4 text-gray-400 shrink-0" />
            </button>

            <button
              type="button"
              class="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-[#F7FAF8] transition-colors cursor-pointer"
              @click="router.push('/admin/settings/payments')"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div class="w-10 h-10 rounded-2xl bg-[#F7FAF8] text-[#0F3822] flex items-center justify-center shrink-0">
                  <CreditCard class="w-5 h-5" />
                </div>
                <div class="min-w-0">
                  <p class="text-sm font-bold text-gray-900">Metode Pembayaran</p>
                  <p class="text-xs text-gray-500 truncate">{{ paymentSummary }}</p>
                </div>
              </div>
              <ChevronRight class="w-4 h-4 text-gray-400 shrink-0" />
            </button>
          </div>
        </section>
      </template>

      <!-- GRUP 3: PERANGKAT & AKUN (Semua Peran) -->
      <section class="space-y-1.5">
        <h2 class="text-[11px] font-bold uppercase tracking-wider text-gray-500 px-1">
          Perangkat &amp; Akun
        </h2>
        <div class="bg-white rounded-3xl border border-gray-100 shadow-sm divide-y divide-gray-100 overflow-hidden">
          <button
            type="button"
            class="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-[#F7FAF8] transition-colors cursor-pointer"
            @click="isNotificationSheetOpen = true"
          >
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-10 h-10 rounded-2xl bg-[#F7FAF8] text-[#0F3822] flex items-center justify-center shrink-0">
                <Bell class="w-5 h-5" />
              </div>
              <div class="min-w-0">
                <p class="text-sm font-bold text-gray-900">Notifikasi &amp; Suara Perangkat</p>
                <p class="text-xs text-gray-500 truncate">{{ notificationSummary }}</p>
              </div>
            </div>
            <ChevronRight class="w-4 h-4 text-gray-400 shrink-0" />
          </button>

          <button
            type="button"
            class="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-rose-50/60 transition-colors cursor-pointer"
            @click="isLogoutSheetOpen = true"
          >
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <LogOut class="w-5 h-5" />
              </div>
              <div class="min-w-0">
                <p class="text-sm font-bold text-rose-600">Keluar dari Sesi</p>
                <p class="text-xs text-gray-500">Akhiri sesi staf pada perangkat ini</p>
              </div>
            </div>
            <ChevronRight class="w-4 h-4 text-rose-300 shrink-0" />
          </button>
        </div>
      </section>
    </main>

    <!-- BottomSheet 1 Lapis (Profil Outlet, Notifikasi, Alasan Tutup, Keluar) -->
    <AccountBusinessProfileSheet
      v-model:open="isBusinessSheetOpen"
      :business-profile="businessProfile"
      :saving="isSavingOperational"
      @save="handleSaveBusiness"
    />

    <AccountNotificationSettingsSheet
      v-model:open="isNotificationSheetOpen"
      :active-role="activeRole"
      :notification-settings="notificationSettings"
      @update:notification-settings="notificationSettings = $event"
    />

    <BottomSheet
      v-model:open="isClosedNoteSheetOpen"
      title="Alasan Tutup Sementara"
      description="Pesan ini tampil ke pelanggan saat kafe ditutup sementara."
      :show-close-button="true"
      close-label="Tutup"
      content-class="px-5 pt-4 pb-6"
    >
      <div class="space-y-3 pb-2">
        <textarea
          v-model="draftClosedNote"
          rows="3"
          maxlength="250"
          placeholder="Contoh: Sedang istirahat / persiapan stok, buka kembali pukul 13.00 WIB."
          class="w-full px-3.5 py-2.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-medium text-gray-900 focus:outline-none focus:bg-white focus:border-[#0F3822]"
        />
      </div>
      <template #footer="{ close }">
        <div class="grid grid-cols-2 gap-2.5 pt-3 border-t border-gray-100">
          <button
            type="button"
            class="h-11 rounded-2xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-50 cursor-pointer"
            @click="close"
          >
            Batal
          </button>
          <button
            type="button"
            :disabled="isSavingOperational"
            class="h-11 rounded-2xl bg-[#0F3822] text-white text-xs font-bold hover:bg-[#14472C] disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            @click="submitClosedNote"
          >
            <Check class="h-4 w-4" />
            <span>Simpan</span>
          </button>
        </div>
      </template>
    </BottomSheet>

    <BottomSheet
      v-model:open="isCourierReasonSheetOpen"
      title="Alasan Kurir Kafe Offline"
      description="Pesan ini tampil ke pelanggan di checkout saat Kurir Kafe dinonaktifkan sementara."
      :show-close-button="true"
      close-label="Tutup"
      content-class="px-5 pt-4 pb-6"
    >
      <div class="space-y-3 pb-2">
        <textarea
          v-model="draftCourierOfflineReason"
          rows="3"
          maxlength="250"
          placeholder="Contoh: Kurir sedang mengantar pesanan atau hujan deras, silakan pilih GoSend / Pickup."
          class="w-full px-3.5 py-2.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-medium text-gray-900 focus:outline-none focus:bg-white focus:border-[#0F3822]"
        />
      </div>
      <template #footer="{ close }">
        <div class="grid grid-cols-2 gap-2.5 pt-3 border-t border-gray-100">
          <button
            type="button"
            class="h-11 rounded-2xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-50 cursor-pointer"
            @click="close"
          >
            Batal
          </button>
          <button
            type="button"
            :disabled="isSavingOperational"
            class="h-11 rounded-2xl bg-[#0F3822] text-white text-xs font-bold hover:bg-[#14472C] disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            @click="submitCourierOfflineReason"
          >
            <Check class="h-4 w-4" />
            <span>Simpan</span>
          </button>
        </div>
      </template>
    </BottomSheet>

    <BottomSheet
      v-model:open="isLogoutSheetOpen"
      title="Keluar dari Sesi Staf?"
      description="Anda perlu masuk kembali untuk mengakses panel admin atau kurir."
      :show-close-button="true"
      close-label="Batal"
      content-class="px-5 pt-4 pb-6"
    >
      <template #footer="{ close }">
        <div class="grid grid-cols-2 gap-2.5 pt-2">
          <button
            type="button"
            class="h-11 rounded-2xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-50 cursor-pointer"
            @click="close"
          >
            Batal
          </button>
          <button
            type="button"
            :disabled="isLoggingOut"
            class="h-11 rounded-2xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
            @click="confirmLogout"
          >
            {{ isLoggingOut ? 'Keluar...' : 'Ya, Keluar' }}
          </button>
        </div>
      </template>
    </BottomSheet>
  </div>
</template>
