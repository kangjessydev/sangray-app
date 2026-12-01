import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createOrderReviewSchema,
  isValidBase64RasterImage,
  submitPaymentProofSchema,
  updateOrderStatusSchema,
  validateOrderStatusTransition,
} from './orders.dto';
import { confirmPaymentSchema, updatePaymentSettingsSchema } from '../payments/payments.dto';

const VALID_PNG_BASE64 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const VALID_JPEG_BASE64 = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]).toString('base64')}`;
const VALID_WEBP_BASE64 = `data:image/webp;base64,${Buffer.from('RIFF\x12\x00\x00\x00WEBPVP8 ', 'binary').toString('base64')}`;
const SPOOFED_PNG_BASE64 = `data:image/png;base64,${Buffer.from('<svg onload=alert(1)></svg>').toString('base64')}`;

describe('Order State Machine & Courier RBAC (Fix-6)', () => {
  it('[F-C10] mengizinkan alur transisi normal untuk non-COD lunas dan COD', () => {
    assert.deepEqual(
      validateOrderStatusTransition({
        currentStatus: 'awaiting_payment',
        targetStatus: 'confirmed',
        orderType: 'delivery',
        paymentMethodCode: 'bank_transfer',
        paymentStatus: 'paid',
        deliveryType: 'cafe_courier',
        actorRole: 'owner',
      }),
      { ok: true },
    );

    assert.deepEqual(
      validateOrderStatusTransition({
        currentStatus: 'placed',
        targetStatus: 'confirmed',
        orderType: 'pickup',
        paymentMethodCode: 'cash',
        paymentStatus: 'unpaid',
        actorRole: 'staff',
      }),
      { ok: true },
    );

    assert.deepEqual(
      validateOrderStatusTransition({
        currentStatus: 'ready',
        targetStatus: 'completed',
        orderType: 'pickup',
        paymentMethodCode: 'cash',
        paymentStatus: 'unpaid',
        actorRole: 'staff',
      }),
      { ok: true },
    );
  });

  it('[F-C10] memblokir loncat status, resurrection state terminal, dan proses non-COD belum lunas (409)', () => {
    const jumpRes = validateOrderStatusTransition({
      currentStatus: 'awaiting_payment',
      targetStatus: 'completed',
      orderType: 'pickup',
      paymentMethodCode: 'bank_transfer',
      paymentStatus: 'paid',
      actorRole: 'owner',
    });
    assert.equal(jumpRes.ok, false);
    if (!jumpRes.ok) assert.equal(jumpRes.httpStatus, 409);

    const unpaidRes = validateOrderStatusTransition({
      currentStatus: 'awaiting_payment',
      targetStatus: 'confirmed',
      orderType: 'pickup',
      paymentMethodCode: 'gopay_qris',
      paymentStatus: 'pending',
      actorRole: 'owner',
    });
    assert.equal(unpaidRes.ok, false);
    if (!unpaidRes.ok) assert.equal(unpaidRes.httpStatus, 409);

    const resurrectCancelled = validateOrderStatusTransition({
      currentStatus: 'cancelled',
      targetStatus: 'confirmed',
      orderType: 'pickup',
      paymentMethodCode: 'cash',
      paymentStatus: 'unpaid',
      actorRole: 'owner',
    });
    assert.equal(resurrectCancelled.ok, false);
    if (!resurrectCancelled.ok) assert.equal(resurrectCancelled.httpStatus, 409);

    const resurrectCompleted = validateOrderStatusTransition({
      currentStatus: 'completed',
      targetStatus: 'cancelled',
      orderType: 'pickup',
      paymentMethodCode: 'cash',
      paymentStatus: 'paid',
      actorRole: 'owner',
    });
    assert.equal(resurrectCompleted.ok, false);
    if (!resurrectCompleted.ok) assert.equal(resurrectCompleted.httpStatus, 409);
  });

  it('[F-C10] melarang status delivering untuk pesanan pickup (400)', () => {
    const res = validateOrderStatusTransition({
      currentStatus: 'ready',
      targetStatus: 'delivering',
      orderType: 'pickup',
      paymentMethodCode: 'cash',
      paymentStatus: 'unpaid',
      actorRole: 'owner',
    });
    assert.equal(res.ok, false);
    if (!res.ok) assert.equal(res.httpStatus, 400);
  });

  it('[F-H02] membatasi RBAC courier hanya ready->delivering & delivering->completed pada cafe_courier (403)', () => {
    // Diizinkan
    assert.deepEqual(
      validateOrderStatusTransition({
        currentStatus: 'ready',
        targetStatus: 'delivering',
        orderType: 'delivery',
        paymentMethodCode: 'cash',
        paymentStatus: 'unpaid',
        deliveryType: 'cafe_courier',
        actorRole: 'courier',
      }),
      { ok: true },
    );

    assert.deepEqual(
      validateOrderStatusTransition({
        currentStatus: 'delivering',
        targetStatus: 'completed',
        orderType: 'delivery',
        paymentMethodCode: 'cash',
        paymentStatus: 'unpaid',
        deliveryType: 'cafe_courier',
        actorRole: 'courier',
      }),
      { ok: true },
    );

    // Ditolak: cancel
    const cancelRes = validateOrderStatusTransition({
      currentStatus: 'delivering',
      targetStatus: 'cancelled',
      orderType: 'delivery',
      paymentMethodCode: 'cash',
      paymentStatus: 'unpaid',
      deliveryType: 'cafe_courier',
      actorRole: 'courier',
    });
    assert.equal(cancelRes.ok, false);
    if (!cancelRes.ok) assert.equal(cancelRes.httpStatus, 403);

    // Ditolak: pickup
    const pickupRes = validateOrderStatusTransition({
      currentStatus: 'ready',
      targetStatus: 'completed',
      orderType: 'pickup',
      paymentMethodCode: 'cash',
      paymentStatus: 'unpaid',
      actorRole: 'courier',
    });
    assert.equal(pickupRes.ok, false);
    if (!pickupRes.ok) assert.equal(pickupRes.httpStatus, 403);

    // Ditolak: gosend_estimate
    const gosendRes = validateOrderStatusTransition({
      currentStatus: 'ready',
      targetStatus: 'delivering',
      orderType: 'delivery',
      paymentMethodCode: 'bank_transfer',
      paymentStatus: 'paid',
      deliveryType: 'gosend_estimate',
      actorRole: 'courier',
    });
    assert.equal(gosendRes.ok, false);
    if (!gosendRes.ok) assert.equal(gosendRes.httpStatus, 403);
  });
});

describe('Payment Proof Magic Bytes & Strict DTO Validation (Fix-6)', () => {
  it('[F-C13] menerima PNG/JPEG/WebP Base64 valid dan menolak URL eksternal, relative path, SVG, dan magic bytes palsu', () => {
    assert.equal(isValidBase64RasterImage(VALID_PNG_BASE64), true);
    assert.equal(isValidBase64RasterImage(VALID_JPEG_BASE64), true);
    assert.equal(isValidBase64RasterImage(VALID_WEBP_BASE64), true);

    assert.equal(isValidBase64RasterImage('https://evil.example/ssrf.png'), false);
    assert.equal(isValidBase64RasterImage('http://169.254.169.254/latest/meta-data'), false);
    assert.equal(isValidBase64RasterImage('//evil.example/img.png'), false);
    assert.equal(isValidBase64RasterImage('/local/path.png'), false);
    assert.equal(isValidBase64RasterImage('javascript:alert(1)'), false);
    assert.equal(isValidBase64RasterImage('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='), false);
    assert.equal(isValidBase64RasterImage(SPOOFED_PNG_BASE64), false);
  });

  it('[F-C13] menolak gambar Base64 melebihi batas 2 MB decoded', () => {
    const overLimit = Buffer.alloc(2 * 1024 * 1024 + 16, 0x00);
    // Tulis PNG magic bytes di awal buffer
    overLimit.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    const oversizedDataUri = `data:image/png;base64,${overLimit.toString('base64')}`;
    assert.equal(isValidBase64RasterImage(oversizedDataUri), false);
    assert.equal(
      submitPaymentProofSchema.safeParse({ paymentProofUrl: oversizedDataUri }).success,
      false,
    );
  });

  it('[F-M13] menolak unknown field (.strict()) pada DTO Order & Payment', () => {
    assert.equal(
      submitPaymentProofSchema.safeParse({
        paymentProofUrl: VALID_PNG_BASE64,
        injected: true,
      }).success,
      false,
    );
    assert.equal(
      updateOrderStatusSchema.safeParse({
        status: 'confirmed',
        injected: true,
      }).success,
      false,
    );
    assert.equal(
      createOrderReviewSchema.safeParse({
        rating: 5,
        injected: true,
      }).success,
      false,
    );
    assert.equal(
      confirmPaymentSchema.safeParse({
        note: 'ok',
        injected: true,
      }).success,
      false,
    );
    assert.equal(
      updatePaymentSettingsSchema.safeParse({
        bankTransfer: {
          bankName: 'BCA',
          accountNumber: '1234567890',
          accountHolder: 'Sangray',
          extra: 1,
        },
        gopayQris: {
          merchantName: 'Sangray',
        },
      }).success,
      false,
    );
  });
});
