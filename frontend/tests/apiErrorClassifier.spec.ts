import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, request } from '../src/api/client';
import { useAuthStore } from '../src/stores/auth';
import { useToastStore } from '../src/stores/toast';
import { classifyApiError } from '../src/utils/apiErrorClassifier';

vi.mock('../src/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/api/client')>();
  return {
    ...actual,
    request: vi.fn(),
  };
});

describe('Batch E1-A: apiErrorClassifier, toast dedupe, & anti false-logout', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('classifyApiError memetakan status error ke kategori ramah non-teknis', () => {
    const offline = classifyApiError(new ApiError('Failed to fetch', 0));
    expect(offline.kind).toBe('offline');
    expect(offline.icon).toBe('wifi-off');
    expect(offline.retryable).toBe(true);
    expect(offline.title).toBe('Tidak Ada Koneksi Internet');

    const networkTypeErr = classifyApiError(new TypeError('Failed to fetch'));
    expect(networkTypeErr.kind).toBe('offline');
    expect(networkTypeErr.icon).toBe('wifi-off');
    expect(networkTypeErr.retryable).toBe(true);

    const timeout = classifyApiError(new ApiError('Request timeout', 408));
    expect(timeout.kind).toBe('timeout');
    expect(timeout.icon).toBe('cloud-off');
    expect(timeout.retryable).toBe(true);
    expect(timeout.title).toBe('Koneksi Sedang Terganggu');

    const server500 = classifyApiError(new ApiError('Internal server error 500', 500));
    expect(server500.kind).toBe('server');
    expect(server500.icon).toBe('cloud-off');
    expect(server500.retryable).toBe(true);
    expect(server500.title).toBe('Koneksi Sedang Terganggu');
    expect(server500.message).not.toMatch(/500|server/i);

    const server503 = classifyApiError(new ApiError('Service Unavailable', 503));
    expect(server503.kind).toBe('server');
    expect(server503.retryable).toBe(true);

    const unauth = classifyApiError(new ApiError('Unauthorized', 401));
    expect(unauth.kind).toBe('session_expired');
    expect(unauth.icon).toBe('lock');
    expect(unauth.retryable).toBe(false);

    const forbidden = classifyApiError(new ApiError('Forbidden', 403));
    expect(forbidden.kind).toBe('forbidden');
    expect(forbidden.icon).toBe('lock');
    expect(forbidden.retryable).toBe(false);

    const notFound404 = classifyApiError(new ApiError('Not found', 404));
    expect(notFound404.kind).toBe('not_found');
    expect(notFound404.icon).toBe('search-x');
    expect(notFound404.retryable).toBe(false);

    const gone410 = classifyApiError(new ApiError('Gone', 410));
    expect(gone410.kind).toBe('not_found');
    expect(gone410.icon).toBe('search-x');
    expect(gone410.retryable).toBe(false);

    const client400 = classifyApiError(new ApiError('Voucher habis', 400));
    expect(client400.kind).toBe('client');
    expect(client400.icon).toBe('alert');
    expect(client400.retryable).toBe(false);
    expect(client400.message).toBe('Voucher habis');
  });

  it('useToastStore melakukan deduplikasi toast identik yang muncul berturut-turut', () => {
    const toast = useToastStore();
    const id1 = toast.error('Koneksi terganggu', 'Coba lagi');
    const id2 = toast.error('Koneksi terganggu', 'Coba lagi');

    expect(toast.toasts).toHaveLength(1);
    expect(id2).toBe(id1);
  });

  it('useAuthStore tidak menghapus sesi aktif saat /admin/auth/me gagal karena offline/500, tetapi membersihkan saat 401', async () => {
    const mockRequest = vi.mocked(request);
    mockRequest.mockResolvedValueOnce({
      id: 'staff-1',
      name: 'Owner Sangray',
      email: 'owner@sangray.id',
      role: 'owner',
    });

    const authStore = useAuthStore();
    const hydrated = await authStore.hydrateSession(true);
    expect(hydrated).toBe(true);
    expect(authStore.isAuthenticated).toBe(true);

    // Gangguan offline (statusCode 0): sesi aktif TIDAK boleh hilang
    mockRequest.mockRejectedValueOnce(new ApiError('Offline', 0));
    const offlineOk = await authStore.hydrateSession(true);
    expect(offlineOk).toBe(true);
    expect(authStore.isAuthenticated).toBe(true);

    // Gangguan server (statusCode 500): sesi aktif TIDAK boleh hilang
    mockRequest.mockRejectedValueOnce(new ApiError('Server Error', 500));
    const serverErrOk = await authStore.hydrateSession(true);
    expect(serverErrOk).toBe(true);
    expect(authStore.isAuthenticated).toBe(true);

    // Sesi benar-benar habis (401): wajib dibersihkan
    mockRequest.mockRejectedValueOnce(new ApiError('Unauthorized', 401));
    const unauthOk = await authStore.hydrateSession(true);
    expect(unauthOk).toBe(false);
    expect(authStore.isAuthenticated).toBe(false);
  });
});
