const BASE_URL = '/api/v1';
const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  statusCode: number;
  details?: unknown;

  constructor(message: string, statusCode: number, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

export interface RequestOptions extends RequestInit {
  timeoutMs?: number;
  skipAuthRedirect?: boolean;
}

export type UnauthorizedHandler = (context: { endpoint: string; statusCode: number }) => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;

export function registerUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

function normalizeEndpoint(endpoint: string): string {
  return endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
}

function shouldTriggerUnauthorizedHandler(
  normalizedEndpoint: string,
  skipAuthRedirect?: boolean,
): boolean {
  if (skipAuthRedirect) return false;
  const pathOnly = normalizedEndpoint.split('?')[0].split('#')[0];
  if (pathOnly !== '/admin' && !pathOnly.startsWith('/admin/')) {
    return false;
  }
  if (
    pathOnly === '/admin/auth/login' ||
    pathOnly === '/admin/auth/me' ||
    pathOnly === '/admin/auth/logout'
  ) {
    return false;
  }
  return true;
}

function isAbortLikeError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  );
}

async function parseResponseBodySafely(res: Response): Promise<unknown> {
  if (res.status === 204 || res.status === 205) {
    return null;
  }

  let rawText = '';
  try {
    rawText = await res.text();
  } catch {
    return null;
  }

  const trimmed = rawText.trim();
  if (!trimmed) {
    return null;
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const looksLikeJson =
    contentType.includes('application/json') ||
    contentType.includes('+json') ||
    trimmed.startsWith('{') ||
    trimmed.startsWith('[');

  if (!looksLikeJson) {
    return null;
  }

  try {
    return JSON.parse(trimmed);
  } catch {
    return null;
  }
}

function resolveFriendlyHttpErrorMessage(
  status: number,
  data: Record<string, unknown> | null,
): string {
  const rawMessage =
    typeof data?.message === 'string' && data.message.trim()
      ? data.message.trim()
      : typeof data?.error === 'string' && data.error.trim()
        ? data.error.trim()
        : '';

  if (status === 413) {
    return 'Ukuran file atau data terlalu besar. Kompres gambar atau kurangi ukuran unggahan.';
  }

  if (status === 429) {
    return 'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.';
  }

  if (status >= 500) {
    return rawMessage || 'Terjadi gangguan pada server. Silakan coba beberapa saat lagi.';
  }

  let errorMsg = rawMessage || `Permintaan gagal dengan kode status ${status}.`;

  if (Array.isArray(data?.details) && data.details.length > 0 && !errorMsg.includes(':')) {
    const detailStr = data.details
      .map((d: unknown) => {
        if (d && typeof d === 'object') {
          const item = d as { field?: unknown; message?: unknown };
          const msg = typeof item.message === 'string' ? item.message : '';
          const field = typeof item.field === 'string' ? item.field : '';
          return field ? `${field}: ${msg}` : msg;
        }
        return '';
      })
      .filter(Boolean)
      .join(', ');
    if (detailStr) {
      errorMsg = `${errorMsg}: ${detailStr}`;
    }
  }

  return errorMsg;
}

export async function request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const normalizedEndpoint = normalizeEndpoint(endpoint);
  const url = `${BASE_URL}${normalizedEndpoint}`;
  const {
    timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
    skipAuthRedirect = false,
    signal: externalSignal,
    headers: rawHeaders,
    ...fetchOptions
  } = options;

  const headers = new Headers(rawHeaders || {});
  if (!headers.has('Content-Type') && !(fetchOptions.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const controller = new AbortController();
  let didTimeout = false;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  const onExternalAbort = (): void => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  if (timeoutMs > 0) {
    timeoutId = setTimeout(() => {
      didTimeout = true;
      controller.abort();
    }, timeoutMs);
  }

  let res: Response;
  try {
    res = await fetch(url, {
      credentials: 'include',
      ...fetchOptions,
      headers,
      signal: controller.signal,
    });
  } catch (err: unknown) {
    if (didTimeout) {
      throw new ApiError('Koneksi ke server habis waktu. Silakan coba lagi.', 408);
    }
    if (externalSignal?.aborted || isAbortLikeError(err)) {
      throw err;
    }
    if (err instanceof TypeError) {
      throw new ApiError('Tidak dapat terhubung ke server. Periksa koneksi internet Anda.', 0);
    }
    if (err instanceof ApiError) {
      throw err;
    }
    throw new ApiError('Tidak dapat terhubung ke server. Periksa koneksi internet Anda.', 0);
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }

  const parsed = await parseResponseBodySafely(res);
  const dataObj =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;

  if (!res.ok) {
    if (res.status === 401 && shouldTriggerUnauthorizedHandler(normalizedEndpoint, skipAuthRedirect)) {
      unauthorizedHandler?.({ endpoint: normalizedEndpoint, statusCode: 401 });
    }
    const errorMsg = resolveFriendlyHttpErrorMessage(res.status, dataObj);
    throw new ApiError(errorMsg, res.status, dataObj?.details);
  }

  return parsed as T;
}

export function formatRupiah(amount: bigint | string | number | null | undefined): string {
  if (amount === null || amount === undefined || amount === '') {
    return 'Rp 0';
  }

  if (typeof amount === 'bigint') {
    return 'Rp ' + amount.toLocaleString('id-ID');
  }

  if (typeof amount === 'number') {
    if (!Number.isFinite(amount)) {
      return 'Rp 0';
    }
    return 'Rp ' + Math.round(amount).toLocaleString('id-ID');
  }

  if (typeof amount === 'string') {
    const trimmed = amount.trim();
    if (!trimmed) {
      return 'Rp 0';
    }
    if (/^-?\d+$/.test(trimmed)) {
      return 'Rp ' + BigInt(trimmed).toLocaleString('id-ID');
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      return 'Rp 0';
    }
    return 'Rp ' + Math.round(parsed).toLocaleString('id-ID');
  }

  return 'Rp 0';
}
