import { z } from 'zod';
import { isValidInternalTargetPath } from '../banners/banners.dto';
import { isValidSafeImageUrl } from '../operations/operations.dto';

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
      .refine((v) => v.startsWith('https://'), {
        message: 'Endpoint Web Push wajib menggunakan protokol https://',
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
    endpoint: z.string().trim().url().max(2000),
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
