import { request } from '@/api/client';

export type ServerNotificationCategory = 'promo' | 'info';
export type ServerNotificationAudience = 'guest_broadcast' | 'guest_order' | 'admin' | 'courier';

export interface ServerNotificationItem {
  id: string;
  audience: ServerNotificationAudience;
  category: ServerNotificationCategory;
  title: string;
  body: string;
  imageUrl: string | null;
  targetPath: string | null;
  isPinned: boolean;
  orderId: string | null;
  promotionId: string | null;
  bannerId: string | null;
  isRead: boolean;
  readAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VapidPublicKeyResponse {
  enabled: boolean;
  publicKey: string | null;
}

export interface PushSubscribePayload {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  guestDeviceId?: string | null;
  userAgent?: string | null;
}

export interface StaffNotificationsResponse {
  audience: 'admin' | 'courier';
  unreadCount: number;
  items: ServerNotificationItem[];
}

export interface CreateAdminBroadcastPayload {
  category: ServerNotificationCategory;
  title: string;
  body: string;
  imageUrl?: string | null;
  targetPath?: string | null;
  isPinned?: boolean;
  expiresAt?: string | null;
  sendPush?: boolean;
}

export interface CreateAdminBroadcastResponse {
  notification: ServerNotificationItem;
  push: {
    enabled: boolean;
    queued?: boolean;
    attempted: number;
    sent: number;
    deactivated: number;
  };
}

export interface UpdateAdminBroadcastPayload {
  isPinned?: boolean;
  expiresAt?: string | null;
}

// --- Guest Public Endpoints ---

export function fetchPublicNotifications(params?: {
  since?: string;
  category?: ServerNotificationCategory;
  limit?: number;
}): Promise<ServerNotificationItem[]> {
  const qs = new URLSearchParams();
  if (params?.since) qs.set('since', params.since);
  if (params?.category) qs.set('category', params.category);
  if (params?.limit) qs.set('limit', String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return request<ServerNotificationItem[]>(`/notifications/public${suffix}`, {
    skipAuthRedirect: true,
  });
}

export function fetchGuestOrderNotifications(
  orders: Array<{ orderNumber: string; accessToken: string }>,
): Promise<ServerNotificationItem[]> {
  if (orders.length === 0) return Promise.resolve([]);
  return request<ServerNotificationItem[]>('/notifications/guest-orders', {
    method: 'POST',
    body: JSON.stringify({ orders: orders.slice(0, 25) }),
    skipAuthRedirect: true,
  });
}

export function fetchVapidPublicKey(): Promise<VapidPublicKeyResponse> {
  return request<VapidPublicKeyResponse>('/notifications/vapid-public-key', {
    skipAuthRedirect: true,
  });
}

export function subscribeGuestPushApi(payload: PushSubscribePayload) {
  return request<{ subscribed: boolean; id: string; subscriberType: string }>(
    '/notifications/push/subscribe',
    {
      method: 'POST',
      body: JSON.stringify(payload),
      skipAuthRedirect: true,
    },
  );
}

export function unsubscribeGuestPushApi(endpoint: string) {
  return request<{ unsubscribed: boolean; affected: number }>(
    '/notifications/push/unsubscribe',
    {
      method: 'POST',
      body: JSON.stringify({ endpoint }),
      skipAuthRedirect: true,
    },
  );
}

// --- Admin & Courier Endpoints ---

export function fetchStaffNotifications(limit = 50): Promise<StaffNotificationsResponse> {
  return request<StaffNotificationsResponse>(`/admin/notifications?limit=${limit}`);
}

export function markStaffNotificationRead(id: string): Promise<ServerNotificationItem> {
  return request<ServerNotificationItem>(`/admin/notifications/${id}/read`, {
    method: 'PATCH',
  });
}

export function markAllStaffNotificationsRead(): Promise<{ audience: string; markedCount: number }> {
  return request<{ audience: string; markedCount: number }>('/admin/notifications/read-all', {
    method: 'PATCH',
  });
}

export function fetchAdminBroadcasts(limit = 30): Promise<ServerNotificationItem[]> {
  return request<ServerNotificationItem[]>(`/admin/notifications/broadcasts?limit=${limit}`);
}

export function createAdminBroadcastApi(
  payload: CreateAdminBroadcastPayload,
): Promise<CreateAdminBroadcastResponse> {
  return request<CreateAdminBroadcastResponse>('/admin/notifications/broadcast', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateAdminBroadcastApi(
  id: string,
  payload: UpdateAdminBroadcastPayload,
): Promise<ServerNotificationItem> {
  return request<ServerNotificationItem>(`/admin/notifications/broadcasts/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteAdminBroadcastApi(
  id: string,
): Promise<{ deleted: boolean; id: string }> {
  return request<{ deleted: boolean; id: string }>(`/admin/notifications/broadcasts/${id}`, {
    method: 'DELETE',
  });
}

export function subscribeStaffPushApi(payload: PushSubscribePayload) {
  return request<{ subscribed: boolean; id: string; subscriberType: string }>(
    '/admin/notifications/push/subscribe',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function unsubscribeStaffPushApi(endpoint: string) {
  return request<{ unsubscribed: boolean; affected: number }>(
    '/admin/notifications/push/unsubscribe',
    {
      method: 'POST',
      body: JSON.stringify({ endpoint }),
    },
  );
}
