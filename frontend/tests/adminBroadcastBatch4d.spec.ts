import { createApp, nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockToastError = vi.fn();
const mockToastSuccess = vi.fn();
const mockFetchAdminBroadcasts = vi.fn();
const mockCreateAdminBroadcastApi = vi.fn();
const mockReplace = vi.fn();

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn(), replace: mockReplace }),
  useRoute: () => ({ path: '/admin/broadcasts', name: 'admin-broadcasts', query: {}, params: {} }),
  RouterLink: {
    props: ['to'],
    template: '<a><slot /></a>',
  },
}));

vi.mock('@/components/BottomSheet.vue', () => ({
  default: {
    props: ['open', 'title'],
    template: '<div v-if="open" data-testid="mock-bottom-sheet"><slot /><slot name="footer" /></div>',
  },
}));

vi.mock('@/stores/toast', () => ({
  useToastStore: () => ({
    success: (...args: unknown[]) => mockToastSuccess(...args),
    error: (...args: unknown[]) => mockToastError(...args),
    warning: vi.fn(),
    info: vi.fn(),
  }),
}));

vi.mock('@/utils/notificationsApi', () => ({
  fetchAdminBroadcasts: (...args: unknown[]) => mockFetchAdminBroadcasts(...args),
  createAdminBroadcastApi: (...args: unknown[]) => mockCreateAdminBroadcastApi(...args),
  updateAdminBroadcastApi: vi.fn(),
  deleteAdminBroadcastApi: vi.fn(),
}));

import AdminBroadcastsView from '@/views/AdminBroadcastsView.vue';
import AdminBroadcastFormView from '@/views/AdminBroadcastFormView.vue';

async function flushUi() {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

function setInputValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('Batch 4D: AdminBroadcastsView & AdminBroadcastFormView', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    vi.clearAllMocks();
    container = document.createElement('div');
    document.body.appendChild(container);
    mockFetchAdminBroadcasts.mockResolvedValue([
      {
        id: 'bc-1',
        category: 'promo',
        title: 'Promo Pagi Sangray',
        body: 'Diskon spesial kopi pagi.',
        imageUrl: null,
        targetPath: '/promo',
        isPinned: false,
        expiresAt: null,
        createdAt: '2026-12-01T08:00:00.000Z',
        updatedAt: '2026-12-01T08:00:00.000Z',
      },
    ]);
    mockCreateAdminBroadcastApi.mockResolvedValue({
      notification: { id: 'bc-new' },
      push: { enabled: true, queued: true, attempted: 0, sent: 0, deactivated: 0 },
    });
  });

  afterEach(() => {
    container.remove();
  });

  it('AdminBroadcastsView memakai max-w-md mx-auto dan mempertahankan daftar saat window.focus refresh gagal', async () => {
    const app = createApp(AdminBroadcastsView);
    app.mount(container);
    await flushUi();

    const mainEl = container.querySelector('main');
    expect(mainEl?.className).toContain('max-w-md');
    expect(mainEl?.className).toContain('mx-auto');
    expect(container.textContent ?? '').toContain('Promo Pagi Sangray');

    // Simulasikan window.focus refresh gagal
    mockFetchAdminBroadcasts.mockRejectedValueOnce(new Error('Koneksi terputus'));
    window.dispatchEvent(new Event('focus'));
    await flushUi();

    const textAfterFocusErr = container.textContent ?? '';
    expect(textAfterFocusErr).toContain('Promo Pagi Sangray');
    expect(textAfterFocusErr).not.toContain('Gagal memuat riwayat broadcast');

    app.unmount();
  });

  it('AdminBroadcastFormView memakai max-w-md mx-auto, bebas preset Pre-Order, memvalidasi imageUrl, & konfirmasi BottomSheet sebelum kirim', async () => {
    const app = createApp(AdminBroadcastFormView);
    app.mount(container);
    await flushUi();

    const mainEl = container.querySelector('main');
    expect(mainEl?.className).toContain('max-w-md');
    expect(mainEl?.className).toContain('mx-auto');
    expect(container.textContent ?? '').not.toContain('Pre-Order');

    const titleInput = container.querySelector('#bc-title') as HTMLInputElement;
    const bodyInput = container.querySelector('#bc-body') as HTMLTextAreaElement;
    setInputValue(titleInput, 'Promo Sore');
    setInputValue(bodyInput, 'Diskon sore hari ini.');
    await flushUi();

    // 1. Buka input URL gambar manual -> isi javascript:alert(1) -> harus ditolak
    const urlToggleBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      (b.textContent ?? '').includes('Atau tempel link gambar (URL)'),
    );
    urlToggleBtn?.click();
    await flushUi();

    const imgUrlInput = container.querySelector('#bc-image') as HTMLInputElement | null;
    expect(imgUrlInput).not.toBeNull();
    setInputValue(imgUrlInput!, 'javascript:alert(1)');
    await flushUi();

    const formEl = container.querySelector('form')!;
    formEl.dispatchEvent(new Event('submit', { cancelable: true }));
    await flushUi();

    expect(mockToastError).toHaveBeenCalled();
    expect(mockCreateAdminBroadcastApi).not.toHaveBeenCalled();

    // 2. Kosongkan URL gambar -> submit -> membuka BottomSheet konfirmasi (belum kirim)
    vi.clearAllMocks();
    setInputValue(imgUrlInput!, '');
    await flushUi();

    formEl.dispatchEvent(new Event('submit', { cancelable: true }));
    await flushUi();

    expect(mockCreateAdminBroadcastApi).not.toHaveBeenCalled();
    const confirmBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      (b.textContent ?? '').includes('Ya, Kirim Broadcast'),
    );
    expect(confirmBtn).toBeTruthy();

    // 3. Klik konfirmasi -> barulah createAdminBroadcastApi dipanggil 1x
    confirmBtn?.click();
    await flushUi();
    expect(mockCreateAdminBroadcastApi).toHaveBeenCalledTimes(1);

    app.unmount();
  });
});
