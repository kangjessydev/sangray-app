import 'reflect-metadata';
import * as assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { NestFactory } from '@nestjs/core';
import { INestApplication } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import { AppModule } from '../../app.module';
import { BigIntSerializerInterceptor, GlobalExceptionFilter } from '../../common/http.common';
import { DRIZZLE_DB, DrizzleDb } from '../../database/database.module';
import { notifications, promotions, pushSubscriptions } from '../../database/schema';
import { AuthService } from '../auth/auth.module';
import { broadcastNotificationSchema, pushSubscribeSchema } from './notifications.dto';

describe('Notifications Module — ADR-014 In-App & VAPID Web Push (Sub-Fase 2B-1)', () => {
  let app: INestApplication;
  let baseUrl = '';
  let db: DrizzleDb;
  let ownerCookie = '';
  let courierCookie = '';
  const createdNotifIds: string[] = [];
  const createdEndpoints: string[] = [];

  before(async () => {
    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    app.useGlobalInterceptors(new BigIntSerializerInterceptor());
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.listen(0);
    baseUrl = `${await app.getUrl()}/api/v1`;
    db = app.get<DrizzleDb>(DRIZZLE_DB);

    const authService = app.get(AuthService);
    const ownerRes = await authService.login({
      email: 'owner@sangray.id',
      password: 'AdminSangray2026!',
    });
    ownerCookie = `sangray_staff_session=${ownerRes.token}`;

    const courierRes = await authService.login({
      email: 'kurir@sangray.id',
      password: 'KurirSangray2026!',
    });
    courierCookie = `sangray_staff_session=${courierRes.token}`;
  });

  after(async () => {
    if (createdNotifIds.length > 0) {
      await db.delete(notifications).where(inArray(notifications.id, createdNotifIds));
    }
    if (createdEndpoints.length > 0) {
      await db
        .delete(pushSubscriptions)
        .where(inArray(pushSubscriptions.endpoint, createdEndpoints));
    }
    await app.close();
  });

  it('DTO menolak targetPath open-redirect dan endpoint push non-HTTPS', () => {
    const badBroadcast = broadcastNotificationSchema.safeParse({
      category: 'promo',
      title: 'Promo Test',
      body: 'Isi promo',
      targetPath: 'https://evil.example/phish',
    });
    assert.equal(badBroadcast.success, false);

    const badSub = pushSubscribeSchema.safeParse({
      endpoint: 'http://insecure.example/push/123',
      keys: { p256dh: '1234567890abcdef', auth: 'abcdef12' },
    });
    assert.equal(badSub.success, false);
  });

  it('GET /notifications/vapid-public-key mengembalikan status konfigurasi VAPID', async () => {
    const res = await fetch(`${baseUrl}/notifications/vapid-public-key`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { enabled: boolean; publicKey: string | null };
    assert.equal(typeof body.enabled, 'boolean');
  });

  it('POST /admin/notifications/broadcast hanya untuk owner/manager dan filter firstSeenAt + Pin bekerja di /notifications/public', async () => {
    // 401 tanpa cookie
    const unauth = await fetch(`${baseUrl}/admin/notifications/broadcast`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category: 'promo', title: 'X', body: 'Y' }),
    });
    assert.equal(unauth.status, 401);

    // 403 untuk kurir
    const forbidden = await fetch(`${baseUrl}/admin/notifications/broadcast`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: courierCookie },
      body: JSON.stringify({ category: 'promo', title: 'Test Kurir', body: 'Tidak boleh' }),
    });
    assert.equal(forbidden.status, 403);

    // Buat 1 broadcast biasa & 1 broadcast di-Pin
    const rNormal = await fetch(`${baseUrl}/admin/notifications/broadcast`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({
        category: 'promo',
        title: 'Promo Biasa ADR014',
        body: 'Hanya muncul untuk pengunjung lama',
        targetPath: '/promo',
        isPinned: false,
        sendPush: false,
      }),
    });
    assert.equal(rNormal.status, 201);
    const normalData = (await rNormal.json()) as { notification: { id: string } };
    createdNotifIds.push(normalData.notification.id);

    const rPinned = await fetch(`${baseUrl}/admin/notifications/broadcast`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({
        category: 'promo',
        title: 'Promo Pinned ADR014',
        body: 'Tetap muncul walau pengunjung baru',
        targetPath: '/promo',
        isPinned: true,
        sendPush: false,
      }),
    });
    assert.equal(rPinned.status, 201);
    const pinnedData = (await rPinned.json()) as { notification: { id: string } };
    createdNotifIds.push(pinnedData.notification.id);

    // Pengunjung baru dengan firstSeenAt di masa depan (+1 menit)
    const futureIso = new Date(Date.now() + 60_000).toISOString();
    const pubRes = await fetch(
      `${baseUrl}/notifications/public?category=promo&since=${encodeURIComponent(futureIso)}`,
    );
    assert.equal(pubRes.status, 200);
    const pubItems = (await pubRes.json()) as Array<{ id: string; isPinned: boolean }>;

    assert.equal(
      pubItems.some((n) => n.id === pinnedData.notification.id),
      true,
      'Broadcast yang di-Pin wajib tetap muncul untuk pengunjung baru',
    );
    assert.equal(
      pubItems.some((n) => n.id === normalData.notification.id),
      false,
      'Broadcast lama tanpa Pin tidak boleh muncul jika createdAt < firstSeenAt',
    );

    // Admin/Kurir tidak menerima broadcast promo di daftar notifikasi staf
    const staffRes = await fetch(`${baseUrl}/admin/notifications`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(staffRes.status, 200);
    const staffData = (await staffRes.json()) as {
      audience: string;
      items: Array<{ id: string }>;
    };
    assert.equal(staffData.audience, 'admin');
    assert.equal(
      staffData.items.some((n) => n.id === pinnedData.notification.id),
      false,
    );
  });

  it('POST /notifications/push/subscribe & unsubscribe bekerja idempoten untuk guest', async () => {
    const endpoint = `https://fcm.googleapis.com/fcm/send/adr014-test-${Date.now()}`;
    createdEndpoints.push(endpoint);

    const subPayload = {
      endpoint,
      keys: {
        p256dh: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U',
        auth: 'tBHItJI5svbpez7KI4CCXg',
      },
      guestDeviceId: 'guest-device-adr014-1',
    };

    const s1 = await fetch(`${baseUrl}/notifications/push/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(subPayload),
    });
    assert.equal(s1.status, 200);

    // Upsert idempoten endpoint sama
    const s2 = await fetch(`${baseUrl}/notifications/push/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(subPayload),
    });
    assert.equal(s2.status, 200);

    const u1 = await fetch(`${baseUrl}/notifications/push/unsubscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint }),
    });
    assert.equal(u1.status, 200);

    const [row] = await db
      .select()
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.endpoint, endpoint));
    assert.equal(row?.isActive, false);
  });

  it('Hybrid Broadcast: POST /admin/promotions dengan sendNotification=true otomatis membuat notifikasi promo', async () => {
    const code = `ADR014NTF${Date.now().toString().slice(-4)}`;
    const res = await fetch(`${baseUrl}/admin/promotions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({
        name: 'Promo Uji Notif ADR014',
        code,
        discountType: 'fixed',
        discountValue: '5000',
        minimumSubtotal: '20000',
        isActive: true,
        sendNotification: true,
      }),
    });
    assert.equal(res.status, 201);
    const promo = (await res.json()) as { id: string };

    const notifs = await db
      .select()
      .from(notifications)
      .where(eq(notifications.promotionId, promo.id));
    assert.equal(notifs.length, 1);
    assert.equal(notifs[0].category, 'promo');
    assert.equal(notifs[0].audience, 'guest_broadcast');

    createdNotifIds.push(notifs[0].id);
    await db.delete(promotions).where(eq(promotions.id, promo.id));
  });
});
