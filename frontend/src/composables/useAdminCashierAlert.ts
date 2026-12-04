import { readonly, ref } from 'vue';
import { subscribeAdminOrderStream } from '@/composables/useAdminOrderStream';
import { loadNotificationSettings, playNotificationBeep } from '@/utils/operationalStorage';

const RING_INTERVAL_MS = 5_000;
const MAX_RING_CYCLES = 12; // Batas aman maks 60 detik per siklus agar tidak stuck
const RING_TRIGGER_STATUSES = new Set(['awaiting_payment', 'placed', 'confirmed']);

const _isCashierRinging = ref(false);
const _ringingOrderNumber = ref<string | null>(null);
const _isWakeLockActive = ref(false);

export const isCashierRinging = readonly(_isCashierRinging);
export const ringingOrderNumber = readonly(_ringingOrderNumber);
export const isWakeLockActive = readonly(_isWakeLockActive);

let ringTimer: ReturnType<typeof setInterval> | null = null;
let ringCycles = 0;
let unsubscribeStream: (() => void) | null = null;
let isMonitoring = false;
let wakeLockSentinel: WakeLockSentinel | null = null;
const suppressedOrders = new Map<string, number>();

export function suppressCashierAlertForOrder(orderNumber?: string | null, ttlMs = 8_000): void {
  const key = String(orderNumber || '').trim().toUpperCase();
  if (!key) return;
  suppressedOrders.set(key, Date.now() + Math.max(1000, ttlMs));
  if (_ringingOrderNumber.value?.trim().toUpperCase() === key) {
    stopCashierRinging();
  }
}

function isOrderAlertSuppressed(orderNumber: string): boolean {
  const key = orderNumber.trim().toUpperCase();
  if (!key) return false;
  const expiresAt = suppressedOrders.get(key);
  if (!expiresAt) return false;
  if (Date.now() > expiresAt) {
    suppressedOrders.delete(key);
    return false;
  }
  return true;
}

function clearRingTimer(): void {
  if (ringTimer !== null) {
    clearInterval(ringTimer);
    ringTimer = null;
  }
  ringCycles = 0;
}

export function stopCashierRinging(): void {
  clearRingTimer();
  _isCashierRinging.value = false;
  _ringingOrderNumber.value = null;
}

function triggerSingleAlertPulse(): void {
  playNotificationBeep();
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([300, 100, 300]);
    } catch {
      // Abaikan jika browser membatasi vibrate
    }
  }
}

function startRingingForOrder(orderNumber: string): void {
  const settings = loadNotificationSettings();
  if (settings.adminSoundEnabled === false) return;

  _ringingOrderNumber.value = orderNumber;
  triggerSingleAlertPulse();

  if (settings.persistentRingEnabled === false) {
    return;
  }

  clearRingTimer();
  _isCashierRinging.value = true;
  ringTimer = setInterval(() => {
    const latest = loadNotificationSettings();
    if (latest.adminSoundEnabled === false || latest.persistentRingEnabled === false) {
      stopCashierRinging();
      return;
    }
    ringCycles += 1;
    if (ringCycles >= MAX_RING_CYCLES) {
      stopCashierRinging();
      return;
    }
    triggerSingleAlertPulse();
  }, RING_INTERVAL_MS);
}

async function releaseWakeLock(): Promise<void> {
  const sentinel = wakeLockSentinel;
  wakeLockSentinel = null;
  _isWakeLockActive.value = false;
  if (sentinel) {
    try {
      await sentinel.release();
    } catch {
      // Abaikan error saat release wake lock
    }
  }
}

async function syncWakeLock(): Promise<void> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  const wantWakeLock = isMonitoring && loadNotificationSettings().keepScreenAwake === true;
  const isVisible = typeof document === 'undefined' || document.visibilityState === 'visible';

  if (!wantWakeLock || !isVisible) {
    await releaseWakeLock();
    return;
  }

  if (wakeLockSentinel || !('wakeLock' in navigator) || !navigator.wakeLock) {
    return;
  }

  try {
    const sentinel = await navigator.wakeLock.request('screen');
    wakeLockSentinel = sentinel;
    _isWakeLockActive.value = true;
    sentinel.addEventListener('release', () => {
      if (wakeLockSentinel === sentinel) {
        wakeLockSentinel = null;
        _isWakeLockActive.value = false;
      }
    });
  } catch {
    _isWakeLockActive.value = false;
  }
}

function handleVisibilityChange(): void {
  void syncWakeLock();
}

function handleSettingsUpdated(): void {
  const settings = loadNotificationSettings();
  if (settings.adminSoundEnabled === false || settings.persistentRingEnabled === false) {
    stopCashierRinging();
  }
  void syncWakeLock();
}

export function startAdminCashierMonitor(): void {
  if (typeof window === 'undefined' || isMonitoring) return;
  isMonitoring = true;

  unsubscribeStream = subscribeAdminOrderStream((ev) => {
    const status = String(ev.status || '').trim().toLowerCase();
    if (!ev.orderNumber || !RING_TRIGGER_STATUSES.has(status)) return;
    if (isOrderAlertSuppressed(ev.orderNumber)) return;
    startRingingForOrder(ev.orderNumber);
  });

  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('sangray:notification-settings-updated', handleSettingsUpdated);
  void syncWakeLock();
}

export function stopAdminCashierMonitor(): void {
  if (!isMonitoring) return;
  isMonitoring = false;

  unsubscribeStream?.();
  unsubscribeStream = null;
  stopCashierRinging();
  if (typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener('sangray:notification-settings-updated', handleSettingsUpdated);
  }
  void releaseWakeLock();
}
