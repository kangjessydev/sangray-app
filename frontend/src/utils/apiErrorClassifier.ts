import { ApiError } from '@/api/client';

export type ApiErrorKind =
  | 'offline'
  | 'timeout'
  | 'session_expired'
  | 'forbidden'
  | 'not_found'
  | 'server'
  | 'client';

export type ErrorIconName = 'wifi-off' | 'cloud-off' | 'search-x' | 'lock' | 'alert';

export interface ClassifiedError {
  kind: ApiErrorKind;
  title: string;
  message: string;
  retryable: boolean;
  icon: ErrorIconName;
  statusCode?: number;
}

export interface ClassifyErrorFallback {
  notFoundTitle?: string;
  notFoundMessage?: string;
}

/**
 * Klasifikasikan error API/jaringan menjadi kategori UI non-teknis sesuai ADR-019.
 */
export function classifyApiError(
  err: unknown,
  fallback?: ClassifyErrorFallback,
): ClassifiedError {
  const isBrowserOffline =
    typeof navigator !== 'undefined' && navigator.onLine === false;

  if (err instanceof ApiError) {
    const code = err.statusCode;

    if (code === 0 || isBrowserOffline) {
      return {
        kind: 'offline',
        title: 'Tidak Ada Koneksi Internet',
        message: 'Periksa Wi-Fi atau data seluler Anda, lalu coba lagi.',
        retryable: true,
        icon: 'wifi-off',
        statusCode: code,
      };
    }

    if (code === 408) {
      return {
        kind: 'timeout',
        title: 'Koneksi Sedang Terganggu',
        message: 'Permintaan memakan waktu terlalu lama. Silakan coba lagi sebentar ya.',
        retryable: true,
        icon: 'cloud-off',
        statusCode: code,
      };
    }

    if (code === 401) {
      return {
        kind: 'session_expired',
        title: 'Sesi Anda Berakhir',
        message: 'Silakan masuk kembali untuk melanjutkan.',
        retryable: false,
        icon: 'lock',
        statusCode: code,
      };
    }

    if (code === 403) {
      return {
        kind: 'forbidden',
        title: 'Akses Dibatasi',
        message: 'Akun Anda tidak memiliki izin untuk membuka bagian ini.',
        retryable: false,
        icon: 'lock',
        statusCode: code,
      };
    }

    if (code === 404 || code === 410) {
      return {
        kind: 'not_found',
        title: fallback?.notFoundTitle ?? 'Data Tidak Ditemukan',
        message:
          fallback?.notFoundMessage ??
          'Data atau tautan yang Anda buka sudah tidak tersedia.',
        retryable: false,
        icon: 'search-x',
        statusCode: code,
      };
    }

    if (code >= 500) {
      return {
        kind: 'server',
        title: 'Koneksi Sedang Terganggu',
        message: 'Sedang ada kendala sebentar di sistem kami. Silakan coba lagi ya.',
        retryable: true,
        icon: 'cloud-off',
        statusCode: code,
      };
    }

    return {
      kind: 'client',
      title: 'Permintaan Tidak Dapat Diproses',
      message: err.message || 'Periksa kembali data yang dimasukkan lalu coba lagi.',
      retryable: false,
      icon: 'alert',
      statusCode: code,
    };
  }

  const rawMessage = err instanceof Error ? err.message : '';
  const isNetworkTypeError =
    err instanceof TypeError ||
    /failed to fetch|networkerror|network request failed|load failed/i.test(rawMessage);

  if (isBrowserOffline || isNetworkTypeError) {
    return {
      kind: 'offline',
      title: 'Tidak Ada Koneksi Internet',
      message: 'Periksa Wi-Fi atau data seluler Anda, lalu coba lagi.',
      retryable: true,
      icon: 'wifi-off',
      statusCode: 0,
    };
  }

  return {
    kind: 'server',
    title: 'Koneksi Sedang Terganggu',
    message: 'Sedang ada kendala sebentar. Silakan coba lagi ya.',
    retryable: true,
    icon: 'cloud-off',
  };
}
