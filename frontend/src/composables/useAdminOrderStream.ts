import { readonly, ref } from 'vue';

export interface AdminOrderStreamEvent {
  orderNumber: string;
  status?: string;
  paymentStatus?: string;
  updatedAt?: string;
}

type StreamListener = (event: AdminOrderStreamEvent) => void;

const _isConnected = ref(false);
const listeners = new Set<StreamListener>();
let activeEventSource: EventSource | null = null;
let hadStreamError = false;

export const isAdminStreamConnected = readonly(_isConnected);

function closeStream(): void {
  if (activeEventSource) {
    activeEventSource.close();
    activeEventSource = null;
  }
  hadStreamError = false;
  _isConnected.value = false;
}

function ensureStreamOpen(): void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') return;
  if (activeEventSource || listeners.size === 0) return;

  const es = new EventSource('/api/v1/admin/orders/stream', { withCredentials: true });
  activeEventSource = es;

  es.onopen = () => {
    if (activeEventSource !== es) return;
    _isConnected.value = true;
    if (hadStreamError) {
      hadStreamError = false;
      for (const cb of Array.from(listeners)) {
        cb({ orderNumber: '' });
      }
    }
  };

  es.addEventListener('order_update', (rawEvent: MessageEvent) => {
    if (activeEventSource !== es) return;
    let parsed: AdminOrderStreamEvent = { orderNumber: '' };
    if (typeof rawEvent.data === 'string' && rawEvent.data.trim()) {
      try {
        const raw = JSON.parse(rawEvent.data) as Partial<AdminOrderStreamEvent>;
        parsed = {
          orderNumber: String(raw?.orderNumber ?? ''),
          status: typeof raw?.status === 'string' ? raw.status : undefined,
          paymentStatus: typeof raw?.paymentStatus === 'string' ? raw.paymentStatus : undefined,
          updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : undefined,
        };
      } catch {
        // Abaikan payload non-JSON, tetap lanjutkan invalidasi
      }
    }
    for (const cb of Array.from(listeners)) {
      cb(parsed);
    }
  });

  es.onerror = () => {
    if (activeEventSource !== es) return;
    hadStreamError = true;
    _isConnected.value = false;
  };
}

/**
 * Langganan tunggal (reference-counted) ke stream SSE pesanan staf
 * agar Dashboard, Daftar Order, Detail Order, & Kurir berbagi 1 koneksi.
 */
export function subscribeAdminOrderStream(listener: StreamListener): () => void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => {};
  }

  listeners.add(listener);
  ensureStreamOpen();

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      closeStream();
    }
  };
}

export function stopAdminOrderStream(): void {
  listeners.clear();
  closeStream();
}
