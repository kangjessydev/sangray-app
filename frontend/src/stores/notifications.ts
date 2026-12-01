import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import {
  fetchGuestOrderNotifications,
  fetchPublicNotifications,
  type ServerNotificationCategory,
  type ServerNotificationItem,
} from '@/utils/notificationsApi';
import { V2_USER_ORDERS_STORAGE_KEY } from '@/utils/orderHelper';

export type NotificationCategory = ServerNotificationCategory; // 'promo' | 'info'

export interface GuestNotificationViewItem {
  id: string;
  category: NotificationCategory;
  audience: 'guest_broadcast' | 'guest_order';
  title: string;
  body: string;
  imageUrl: string | null;
  targetPath: string | null;
  isPinned: boolean;
  createdAt: string;
  read: boolean;
}

const FIRST_SEEN_KEY = 'sangray_notif_first_seen_v1';
const READ_IDS_KEY = 'sangray_notif_read_ids_v1';
const GUEST_DEVICE_ID_KEY = 'sangray_guest_device_id_v1';

function getOrInitFirstSeenAt(): string {
  if (typeof window === 'undefined') return new Date().toISOString();
  try {
    const existing = window.localStorage.getItem(FIRST_SEEN_KEY);
    if (existing && !Number.isNaN(new Date(existing).getTime())) {
      return existing;
    }
    const nowIso = new Date().toISOString();
    window.localStorage.setItem(FIRST_SEEN_KEY, nowIso);
    return nowIso;
  } catch {
    return new Date().toISOString();
  }
}

export function getOrInitGuestDeviceId(): string {
  if (typeof window === 'undefined') return 'ssr-guest';
  try {
    const existing = window.localStorage.getItem(GUEST_DEVICE_ID_KEY);
    if (existing && existing.length >= 8) return existing;
    const nextId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `guest-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(GUEST_DEVICE_ID_KEY, nextId);
    return nextId;
  } catch {
    return `guest-${Date.now()}`;
  }
}

function loadReadIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(READ_IDS_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((v): v is string => typeof v === 'string'));
  } catch {
    return new Set();
  }
}

function persistReadIds(ids: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = Array.from(ids).slice(-300);
    window.localStorage.setItem(READ_IDS_KEY, JSON.stringify(trimmed));
  } catch {
    // Abaikan jika storage penuh
  }
}

function loadGuestOrderTokens(): Array<{ orderNumber: string; accessToken: string }> {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(V2_USER_ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const result: Array<{ orderNumber: string; accessToken: string }> = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const orderNumber = typeof obj.orderNumber === 'string' ? obj.orderNumber.trim() : '';
      const accessToken = typeof obj.accessToken === 'string' ? obj.accessToken.trim() : '';
      if (orderNumber.length >= 3 && accessToken.length >= 16) {
        result.push({ orderNumber, accessToken });
      }
    }
    return result.slice(0, 25);
  } catch {
    return [];
  }
}

export const useNotificationStore = defineStore('notifications', () => {
  const firstSeenAt = ref<string>(getOrInitFirstSeenAt());
  const guestDeviceId = ref<string>(getOrInitGuestDeviceId());
  const readIds = ref<Set<string>>(loadReadIds());
  const rawItems = ref<ServerNotificationItem[]>([]);
  const isLoading = ref(false);
  const loadError = ref<string | null>(null);
  const lastSyncedAt = ref<number>(0);

  const items = computed<GuestNotificationViewItem[]>(() => {
    const seen = readIds.value;
    return rawItems.value.map((n) => ({
      id: n.id,
      category: n.category === 'promo' ? 'promo' : 'info',
      audience: n.audience === 'guest_order' ? 'guest_order' : 'guest_broadcast',
      title: n.title,
      body: n.body,
      imageUrl: n.imageUrl,
      targetPath: n.targetPath,
      isPinned: n.isPinned,
      createdAt: n.createdAt,
      read: seen.has(n.id),
    }));
  });

  const promoItems = computed(() => items.value.filter((i) => i.category === 'promo'));
  const infoItems = computed(() => items.value.filter((i) => i.category === 'info'));

  const unreadCount = computed(() => items.value.filter((i) => !i.read).length);
  const promoUnreadCount = computed(() => promoItems.value.filter((i) => !i.read).length);
  const infoUnreadCount = computed(() => infoItems.value.filter((i) => !i.read).length);

  async function syncGuestNotifications(force = false): Promise<void> {
    const now = Date.now();
    if (!force && isLoading.value) return;
    if (!force && now - lastSyncedAt.value < 15_000) return;

    isLoading.value = true;
    loadError.value = null;
    try {
      const guestOrders = loadGuestOrderTokens();
      const [broadcastRes, orderUpdatesRes] = await Promise.allSettled([
        fetchPublicNotifications({ since: firstSeenAt.value, limit: 50 }),
        guestOrders.length > 0 ? fetchGuestOrderNotifications(guestOrders) : Promise.resolve([]),
      ]);

      if (broadcastRes.status === 'rejected' && orderUpdatesRes.status === 'rejected') {
        throw broadcastRes.reason instanceof Error
          ? broadcastRes.reason
          : new Error('Gagal memuat notifikasi dari server.');
      }

      const broadcasts = broadcastRes.status === 'fulfilled' ? broadcastRes.value : [];
      const orderUpdates = orderUpdatesRes.status === 'fulfilled' ? orderUpdatesRes.value : [];

      const merged = new Map<string, ServerNotificationItem>();
      for (const b of broadcasts) merged.set(b.id, b);
      for (const o of orderUpdates) merged.set(o.id, o);

      const list = Array.from(merged.values()).sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });

      rawItems.value = list;
      lastSyncedAt.value = Date.now();
    } catch (err) {
      loadError.value =
        err instanceof Error ? err.message : 'Gagal memuat notifikasi dari server.';
    } finally {
      isLoading.value = false;
    }
  }

  function markAsRead(id: string): void {
    if (readIds.value.has(id)) return;
    const next = new Set(readIds.value);
    next.add(id);
    readIds.value = next;
    persistReadIds(next);
  }

  function markAllAsRead(category?: NotificationCategory): void {
    const next = new Set(readIds.value);
    let changed = false;
    for (const item of items.value) {
      if (category && item.category !== category) continue;
      if (!next.has(item.id)) {
        next.add(item.id);
        changed = true;
      }
    }
    if (changed) {
      readIds.value = next;
      persistReadIds(next);
    }
  }

  return {
    firstSeenAt,
    guestDeviceId,
    items,
    promoItems,
    infoItems,
    unreadCount,
    promoUnreadCount,
    infoUnreadCount,
    isLoading,
    loadError,
    syncGuestNotifications,
    markAsRead,
    markAllAsRead,
  };
});
