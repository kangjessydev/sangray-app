import { z } from 'zod';
import { isValidInternalTargetPath } from '../banners/banners.dto';
import { isValidSafeImageUrl } from '../operations/operations.dto';

export function isValidSafePushEndpoint(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.port !== '' && parsed.port !== '443') return false;

  const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host) return false;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return false;
  }

  // Blokir IPv4 private / loopback / link-local / CGNAT / metadata
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    const parts = host.split('.').map(Number);
    const [a, b] = parts;
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return false;
    }
  }

  // Blokir IPv6 loopback / link-local / ULA / IPv4-mapped (hanya jika host berupa literal IPv6)
  if (
    host.includes(':') &&
    (host === '::1' ||
      host === '::' ||
      host.startsWith('fe80:') ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('::ffff:'))
  ) {
    return false;
  }

  const isAllowedPushHost =
    host === 'fcm.googleapis.com' ||
    host === 'android.googleapis.com' ||
    host === 'web.push.apple.com' ||
    host.endsWith('.push.apple.com') ||
    host.endsWith('.push.services.mozilla.com') ||
    host.endsWith('.notify.windows.com') ||
    host.endsWith('.push.samsungosp.com');

  return isAllowedPushHost;
}

export const notificationCategoryEnum = z.enum(['promo', 'info']);
export type NotificationCategory = z.infer<typeof notificationCategoryEnum>;

export const broadcastNotificationSchema = z
  .object({
    category: notificationCategoryEnum.default('promo'),
    title: z
      .string()
      .trim()
      .min(2, { message: 'Judul notifikasi minimal 2 karakter' })
      .max(140, { message: 'Judul notifikasi maksimal 140 karakter' }),
    body: z
      .string()
      .trim()
      .min(2, { message: 'Isi notifikasi minimal 2 karakter' })
      .max(2000, { message: 'Isi notifikasi maksimal 2000 karakter' }),
    imageUrl: z
      .string()
      .trim()
      .max(3_000_000, { message: 'imageUrl terlalu besar' })
      .refine((v) => v === '' || isValidSafeImageUrl(v), {
        message: 'imageUrl harus berupa path lokal (/...), URL https://, atau gambar Base64 PNG/JPEG/WebP valid',
      })
      .optional()
      .nullable()
      .transform((v) => (v && v.trim().length > 0 ? v.trim() : null)),
    targetPath: z
      .string()
      .trim()
      .max(255)
      .refine((v) => isValidInternalTargetPath(v), {
        message: 'targetPath harus berupa path internal aman yang diawali "/" tunggal',
      })
      .optional()
      .nullable()
      .transform((v) => (v && v.trim().length > 0 ? v.trim() : null)),
    isPinned: z.boolean().optional().default(false),
    expiresAt: z
      .string()
      .datetime({ offset: true })
      .optional()
      .nullable(),
    sendPush: z.boolean().optional().default(true),
  })
  .strict();

export type BroadcastNotificationDto = z.infer<typeof broadcastNotificationSchema>;

export const pushSubscribeSchema = z
  .object({
    endpoint: z
      .string()
      .trim()
      .url({ message: 'Endpoint push harus berupa URL valid' })
      .refine((v) => isValidSafePushEndpoint(v), {
        message: 'Endpoint Web Push harus menggunakan https:// publik yang aman (non-privat/non-lokal)',
      })
      .max(2000),
    keys: z
      .object({
        p256dh: z.string().trim().min(10).max(500),
        auth: z.string().trim().min(6).max(200),
      })
      .strict(),
    guestDeviceId: z.string().trim().min(4).max(100).optional().nullable(),
    userAgent: z.string().trim().max(500).optional().nullable(),
  })
  .strict();

export type PushSubscribeDto = z.infer<typeof pushSubscribeSchema>;

export const pushUnsubscribeSchema = z
  .object({
    endpoint: z
      .string()
      .trim()
      .url({ message: 'Endpoint push harus berupa URL valid' })
      .refine((v) => isValidSafePushEndpoint(v), {
        message: 'Endpoint Web Push harus menggunakan https:// publik yang aman',
      })
      .max(2000),
  })
  .strict();

export type PushUnsubscribeDto = z.infer<typeof pushUnsubscribeSchema>;

export const guestOrderNotificationsSchema = z
  .object({
    orders: z
      .array(
        z
          .object({
            orderNumber: z.string().trim().min(3).max(40),
            accessToken: z.string().trim().min(16).max(200),
          })
          .strict(),
      )
      .max(25),
  })
  .strict();

export type GuestOrderNotificationsDto = z.infer<typeof guestOrderNotificationsSchema>;

export const updateBroadcastSchema = z
  .object({
    isPinned: z.boolean().optional(),
    expiresAt: z.string().datetime({ offset: true }).nullable().optional(),
  })
  .strict()
  .refine((d) => d.isPinned !== undefined || d.expiresAt !== undefined, {
    message: 'Minimal satu field pembaruan (isPinned atau expiresAt) wajib diisi',
  });

export type UpdateBroadcastDto = z.infer<typeof updateBroadcastSchema>;
