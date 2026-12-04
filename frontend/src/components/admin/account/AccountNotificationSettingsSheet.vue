<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { Bell, CheckCheck, ChevronRight, Loader2, Monitor, Repeat, Volume2 } from 'lucide-vue-next';
import BottomSheet from '@/components/BottomSheet.vue';
import { useToastStore } from '@/stores/toast';
import {
  playNotificationBeep,
  saveNotificationSettings,
  type NotificationSettings,
} from '@/utils/operationalStorage';
import {
  fetchStaffNotifications,
  markAllStaffNotificationsRead,
  markStaffNotificationRead,
  type ServerNotificationItem,
} from '@/utils/notificationsApi';
import {
  disableWebPush,
  enableWebPush,
  inspectWebPushStatus,
  type WebPushStatus,
} from '@/utils/webPush';
import { safeFormatTimeWib } from '@/utils/orderHelper';

const props = defineProps<{
  open: boolean;
  activeRole: 'ADMIN' | 'COURIER';
  notificationSettings: NotificationSettings;
}>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'update:notificationSettings', value: NotificationSettings): void;
}>();

const router = useRouter();
const toastStore = useToastStore();

const pushStatus = ref<WebPushStatus>('unsubscribed');
const isTogglingPush = ref(false);
const staffNotifs = ref<ServerNotificationItem[]>([]);
const staffUnreadCount = ref(0);
const isLoadingNotifs = ref(false);

const activeRoleSoundEnabled = computed(() =>
  props.activeRole === 'ADMIN'
    ? props.notificationSettings.adminSoundEnabled
    : props.notificationSettings.courierSoundEnabled,
);
const persistentRingEnabled = computed(
  () => props.notificationSettings.persistentRingEnabled !== false,
);
const keepScreenAwake = computed(() => Boolean(props.notificationSettings.keepScreenAwake));
const supportsWakeLock = computed(
  () => typeof navigator !== 'undefined' && 'wakeLock' in navigator,
);

const isPushSubscribed = computed(() => pushStatus.value === 'subscribed');

const pushStatusLabel = computed(() => {
  if (pushStatus.value === 'subscribed') return 'Aktif di perangkat ini';
  if (pushStatus.value === 'denied') return 'Diblokir di pengaturan browser';
  if (pushStatus.value === 'ios_needs_install') return 'Tambahkan ke Layar Utama (iOS)';
  if (pushStatus.value === 'server_error') return 'Gagal terhubung ke server';
  if (pushStatus.value === 'server_disabled') return 'Belum diaktifkan oleh server';
  if (pushStatus.value === 'unsupported') return 'Browser tidak mendukung';
  return 'Belum diaktifkan';
});

async function refreshStaffNotifications() {
  isLoadingNotifs.value = true;
  try {
    const res = await fetchStaffNotifications(8);
    staffNotifs.value = res.items;
    staffUnreadCount.value = res.unreadCount;
  } catch {
    // Abaikan jika sesi belum siap
  } finally {
    isLoadingNotifs.value = false;
  }
}

onMounted(async () => {
  pushStatus.value = (await inspectWebPushStatus()).status;
});

watch(
  () => props.open,
  async (isOpen) => {
    if (!isOpen) return;
    pushStatus.value = (await inspectWebPushStatus()).status;
    void refreshStaffNotifications();
  },
);

async function togglePushNotification(): Promise<void> {
  if (isTogglingPush.value) return;
  isTogglingPush.value = true;
  try {
    if (isPushSubscribed.value) {
      await disableWebPush('staff');
      pushStatus.value = 'unsubscribed';
      emit(
        'update:notificationSettings',
        saveNotificationSettings({
          ...props.notificationSettings,
          pushEnabled: false,
        }),
      );
      toastStore.success('Notifikasi layar HP dinonaktifkan.');
    } else {
      const res = await enableWebPush({ mode: 'staff' });
      pushStatus.value = res.status;
      emit(
        'update:notificationSettings',
        saveNotificationSettings({
          ...props.notificationSettings,
          pushEnabled: res.ok,
        }),
      );
      if (res.ok) {
        toastStore.success(res.message);
      } else {
        toastStore.error(res.message);
      }
    }
  } catch (err) {
    toastStore.error(err instanceof Error ? err.message : 'Gagal mengatur notifikasi perangkat.');
  } finally {
    isTogglingPush.value = false;
  }
}

function toggleRoleSound(): void {
  const isAdmin = props.activeRole === 'ADMIN';
  const nextVal = !activeRoleSoundEnabled.value;
  emit(
    'update:notificationSettings',
    saveNotificationSettings({
      ...props.notificationSettings,
      ...(isAdmin ? { adminSoundEnabled: nextVal } : { courierSoundEnabled: nextVal }),
    }),
  );
  if (nextVal) {
    playNotificationBeep();
  }
  toastStore.success(
    nextVal ? 'Suara dering pesanan diaktifkan.' : 'Suara dering pesanan dimatikan.',
  );
}

function testNotificationSound(): void {
  playNotificationBeep();
  toastStore.success('Suara dering pesanan berhasil diuji.');
}

function togglePersistentRing(): void {
  const nextVal = !persistentRingEnabled.value;
  emit(
    'update:notificationSettings',
    saveNotificationSettings({
      ...props.notificationSettings,
      persistentRingEnabled: nextVal,
    }),
  );
  toastStore.success(
    nextVal ? 'Dering berulang Mode Kasir diaktifkan.' : 'Dering berulang Mode Kasir dimatikan.',
  );
}

function toggleKeepScreenAwake(): void {
  if (!supportsWakeLock.value) {
    toastStore.error('Browser ini belum mendukung fitur layar tetap menyala.');
    return;
  }
  const nextVal = !keepScreenAwake.value;
  emit(
    'update:notificationSettings',
    saveNotificationSettings({
      ...props.notificationSettings,
      keepScreenAwake: nextVal,
    }),
  );
  toastStore.success(
    nextVal ? 'Layar kasir dijaga tetap menyala.' : 'Pengaturan layar tetap menyala dimatikan.',
  );
}

async function handleClickStaffNotif(item: ServerNotificationItem) {
  if (!item.isRead) {
    item.isRead = true;
    staffUnreadCount.value = Math.max(0, staffUnreadCount.value - 1);
    void markStaffNotificationRead(item.id).catch(() => {
      item.isRead = false;
      staffUnreadCount.value += 1;
      toastStore.error('Gagal menandai notifikasi telah dibaca.');
    });
  }
  if (item.targetPath && item.targetPath.startsWith('/') && !item.targetPath.startsWith('//')) {
    emit('update:open', false);
    await router.push(item.targetPath);
  }
}

async function handleMarkAllRead() {
  if (staffUnreadCount.value === 0) return;
  const prevNotifs = staffNotifs.value.map((n) => ({ ...n }));
  const prevUnread = staffUnreadCount.value;
  staffNotifs.value = staffNotifs.value.map((n) => ({ ...n, isRead: true }));
  staffUnreadCount.value = 0;
  try {
    await markAllStaffNotificationsRead();
  } catch {
    staffNotifs.value = prevNotifs;
    staffUnreadCount.value = prevUnread;
    toastStore.error('Gagal menandai semua notifikasi telah dibaca.');
  }
}
</script>

<template>
  <BottomSheet
    :open="open"
    title="Notifikasi & Suara Perangkat"
    description="Atur peringatan pesanan masuk untuk perangkat ini."
    :show-close-button="true"
    close-label="Tutup pengaturan notifikasi"
    expandable
    initial-snap="half"
    content-class="px-5 pt-4 pb-6"
    @update:open="emit('update:open', $event)"
  >
    <div class="space-y-4 pb-2">
      <!-- Switch Push & Suara -->
      <div class="rounded-2xl bg-[#F7FAF8] border border-gray-200/80 divide-y divide-gray-200/70">
        <!-- Push Notifikasi -->
        <div class="p-3.5 flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <div class="h-9 w-9 rounded-xl bg-white border border-gray-200/80 text-[#0F3822] flex items-center justify-center shrink-0">
              <Bell class="h-4 w-4" />
            </div>
            <div class="min-w-0">
              <p class="text-xs font-bold text-gray-900">Notifikasi ke Layar HP</p>
              <p class="text-[11px] text-gray-500 truncate">{{ pushStatusLabel }}</p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            :aria-checked="isPushSubscribed"
            :disabled="isTogglingPush"
            aria-label="Aktifkan notifikasi ke layar HP"
            class="relative inline-flex h-6 w-11 p-0.5 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50"
            :class="isPushSubscribed ? 'bg-[#0F3822]' : 'bg-gray-300'"
            @click="togglePushNotification"
          >
            <Loader2 v-if="isTogglingPush" class="h-4 w-4 animate-spin text-white mx-auto" />
            <span
              v-else
              class="inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform"
              :class="isPushSubscribed ? 'translate-x-5' : 'translate-x-0'"
            />
          </button>
        </div>

        <!-- Suara Dering + Tes Bunyi -->
        <div class="p-3.5 space-y-3">
          <div class="flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <div class="h-9 w-9 rounded-xl bg-white border border-gray-200/80 text-[#0F3822] flex items-center justify-center shrink-0">
                <Volume2 class="h-4 w-4" />
              </div>
              <div class="min-w-0">
                <p class="text-xs font-bold text-gray-900">
                  {{ activeRole === 'ADMIN' ? 'Suara Dering Pesanan Baru' : 'Suara Peringatan Tugas Kurir' }}
                </p>
                <p class="text-[11px] text-gray-500">
                  Bunyi otomatis saat ada pesanan masuk
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              :aria-checked="activeRoleSoundEnabled"
              aria-label="Aktifkan suara dering pesanan"
              class="relative inline-flex h-6 w-11 p-0.5 shrink-0 items-center rounded-full transition-colors cursor-pointer"
              :class="activeRoleSoundEnabled ? 'bg-[#0F3822]' : 'bg-gray-300'"
              @click="toggleRoleSound"
            >
              <span
                class="inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform"
                :class="activeRoleSoundEnabled ? 'translate-x-5' : 'translate-x-0'"
              />
            </button>
          </div>

          <button
            type="button"
            class="w-full h-9 rounded-xl bg-white hover:bg-[#E5ECE7]/60 border border-gray-200 text-xs font-bold text-[#0F3822] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            @click="testNotificationSound"
          >
            <Volume2 class="h-3.5 w-3.5" />
            <span>Tes Bunyi Notifikasi</span>
          </button>
        </div>

        <!-- Mode Kasir: Dering Berulang & Wake Lock (Khusus Admin) -->
        <template v-if="activeRole === 'ADMIN'">
          <div class="p-3.5 flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <div class="h-9 w-9 rounded-xl bg-white border border-gray-200/80 text-[#0F3822] flex items-center justify-center shrink-0">
                <Repeat class="h-4 w-4" />
              </div>
              <div class="min-w-0">
                <p class="text-xs font-bold text-gray-900">Dering Berulang (Mode Kasir)</p>
                <p class="text-[11px] text-gray-500">
                  Ulangi dering tiap 5 detik sampai pesanan dibuka
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              :aria-checked="persistentRingEnabled"
              :disabled="!activeRoleSoundEnabled"
              aria-label="Aktifkan dering berulang Mode Kasir"
              class="relative inline-flex h-6 w-11 p-0.5 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-40"
              :class="persistentRingEnabled && activeRoleSoundEnabled ? 'bg-[#0F3822]' : 'bg-gray-300'"
              @click="togglePersistentRing"
            >
              <span
                class="inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform"
                :class="persistentRingEnabled && activeRoleSoundEnabled ? 'translate-x-5' : 'translate-x-0'"
              />
            </button>
          </div>

          <div class="p-3.5 flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <div class="h-9 w-9 rounded-xl bg-white border border-gray-200/80 text-[#0F3822] flex items-center justify-center shrink-0">
                <Monitor class="h-4 w-4" />
              </div>
              <div class="min-w-0">
                <p class="text-xs font-bold text-gray-900">Jaga Layar Tetap Menyala</p>
                <p class="text-[11px] text-gray-500">
                  {{
                    supportsWakeLock
                      ? 'Mencegah layar HP/tablet kasir mati otomatis'
                      : 'Tidak didukung oleh browser ini'
                  }}
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              :aria-checked="keepScreenAwake"
              :disabled="!supportsWakeLock"
              aria-label="Jaga layar kasir tetap menyala"
              class="relative inline-flex h-6 w-11 p-0.5 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-40"
              :class="keepScreenAwake ? 'bg-[#0F3822]' : 'bg-gray-300'"
              @click="toggleKeepScreenAwake"
            >
              <span
                class="inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform"
                :class="keepScreenAwake ? 'translate-x-5' : 'translate-x-0'"
              />
            </button>
          </div>
        </template>
      </div>

      <!-- Aktivitas Notifikasi Terakhir -->
      <section class="space-y-2">
        <div class="flex items-center justify-between gap-2">
          <h4 class="text-xs font-extrabold text-gray-800">Aktivitas Terakhir</h4>
          <button
            v-if="staffUnreadCount > 0"
            type="button"
            class="text-[11px] font-bold text-[#0F3822] inline-flex items-center gap-1 hover:underline cursor-pointer"
            @click="handleMarkAllRead"
          >
            <CheckCheck class="h-3.5 w-3.5" />
            <span>Tandai dibaca</span>
          </button>
        </div>

        <div v-if="isLoadingNotifs" class="py-4 text-center text-xs text-gray-400">
          Memuat aktivitas...
        </div>
        <div
          v-else-if="staffNotifs.length === 0"
          class="rounded-2xl bg-[#F7FAF8] border border-gray-200/70 py-5 text-center text-xs text-gray-500"
        >
          Belum ada notifikasi pesanan terbaru.
        </div>
        <div v-else class="space-y-1.5">
          <button
            v-for="item in staffNotifs"
            :key="item.id"
            type="button"
            class="w-full p-3 rounded-2xl border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
            :class="
              item.isRead
                ? 'bg-white border-gray-100 hover:bg-[#F7FAF8]'
                : 'bg-[#F0F5F2] border-[#0F3822]/20'
            "
            @click="handleClickStaffNotif(item)"
          >
            <div class="min-w-0">
              <p class="text-xs font-bold text-gray-900 truncate">{{ item.title }}</p>
              <p class="text-[11px] text-gray-600 line-clamp-1 mt-0.5">{{ item.body }}</p>
              <p class="text-[10px] text-gray-400 tabular-nums mt-0.5">
                {{ safeFormatTimeWib(item.createdAt) }}
              </p>
            </div>
            <ChevronRight class="h-4 w-4 text-gray-400 shrink-0" />
          </button>
        </div>
      </section>
    </div>
  </BottomSheet>
</template>
