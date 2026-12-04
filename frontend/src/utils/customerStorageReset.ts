export const CUSTOMER_LOCAL_STORAGE_KEYS = [
  'sangray_guest_profile_v1',
  'sangray_v2_preferred_order_type',
  'sangray_cart_items_v1',
  'sangray_v2_user_orders',
  'sangray_v2_payment_proofs',
  'sangray_v2_order_reviews',
  'sangray_v2_dismissed_review_prompts',
  'sangray_v2_favorites',
  'sangray_v2_selected_voucher',
  'sangray_notif_first_seen_v1',
  'sangray_notif_read_ids_v1',
  'sangray_guest_device_id_v1',
  'sangray_user_lat',
  'sangray_user_lng',
  'sangray_user_address',
] as const;

const PENDING_PAYMENT_PREFIX = 'sangray_v2_pending_payment_';
const CUSTOMER_SESSION_KEYS = ['sangray_v2_exit_intent_shown'] as const;

export function countActiveLocalCustomerOrders(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem('sangray_v2_user_orders');
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return 0;
    return parsed.filter((item) => {
      const status = String(item?.status ?? '').toLowerCase();
      return status !== '' && status !== 'completed' && status !== 'cancelled';
    }).length;
  } catch {
    return 0;
  }
}

export function clearAllCustomerBrowserData(): void {
  if (typeof window === 'undefined') return;
  try {
    for (const key of CUSTOMER_LOCAL_STORAGE_KEYS) {
      window.localStorage.removeItem(key);
    }

    const dynamicPendingKeys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(PENDING_PAYMENT_PREFIX)) {
        dynamicPendingKeys.push(key);
      }
    }
    for (const key of dynamicPendingKeys) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Abaikan jika akses localStorage dibatasi oleh browser
  }

  try {
    for (const key of CUSTOMER_SESSION_KEYS) {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Abaikan jika akses sessionStorage dibatasi
  }
}
