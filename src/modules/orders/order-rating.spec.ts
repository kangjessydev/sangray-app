import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BASELINE_RATING,
  computeColdStartRating,
  MIN_REAL_REVIEWS,
} from './order-rating.helper';
import {
  checkoutSchema,
  createOrderReviewSchema,
  submitPaymentProofSchema,
  updateOrderStatusSchema,
} from './orders.dto';

describe('computeColdStartRating (Cold-Start Bayesian Blend)', () => {
  it('mengembalikan baseline 4.8 saat belum ada ulasan (n = 0)', () => {
    const res = computeColdStartRating(0, 0);
    assert.deepEqual(res, {
      displayRating: 4.8,
      realAverage: 0,
      realReviewCount: 0,
      minRealReviews: MIN_REAL_REVIEWS,
      baselineRating: BASELINE_RATING,
      isUsingRealOnly: false,
    });
  });

  it('menerapkan Bayesian blend saat n = 1 (ulasan bintang 5 dan bintang 1)', () => {
    const high = computeColdStartRating(1, 5);
    assert.deepEqual(high, {
      displayRating: 4.8,
      realAverage: 5,
      realReviewCount: 1,
      minRealReviews: 5,
      baselineRating: 4.8,
      isUsingRealOnly: false,
    });

    const low = computeColdStartRating(1, 1);
    assert.deepEqual(low, {
      displayRating: 4,
      realAverage: 1,
      realReviewCount: 1,
      minRealReviews: 5,
      baselineRating: 4.8,
      isUsingRealOnly: false,
    });
  });

  it('menerapkan Bayesian blend saat n = 4 (masih di bawah ambang 5)', () => {
    const res = computeColdStartRating(4, 18);
    assert.deepEqual(res, {
      displayRating: 4.6,
      realAverage: 4.5,
      realReviewCount: 4,
      minRealReviews: 5,
      baselineRating: 4.8,
      isUsingRealOnly: false,
    });
  });

  it('beralih ke 100% rating nyata saat n = 5', () => {
    const res = computeColdStartRating(5, 23);
    assert.deepEqual(res, {
      displayRating: 4.6,
      realAverage: 4.6,
      realReviewCount: 5,
      minRealReviews: 5,
      baselineRating: 4.8,
      isUsingRealOnly: true,
    });
  });

  it('menggunakan 100% rating nyata saat n = 10', () => {
    const res = computeColdStartRating(10, 47);
    assert.deepEqual(res, {
      displayRating: 4.7,
      realAverage: 4.7,
      realReviewCount: 10,
      minRealReviews: 5,
      baselineRating: 4.8,
      isUsingRealOnly: true,
    });
  });

  it('menangani input negatif atau NaN secara aman sebagai 0 ulasan', () => {
    const neg = computeColdStartRating(-3, -10);
    assert.equal(neg.displayRating, 4.8);
    assert.equal(neg.realReviewCount, 0);
    assert.equal(neg.isUsingRealOnly, false);

    const nan = computeColdStartRating(Number.NaN, Number.NaN);
    assert.equal(nan.displayRating, 4.8);
    assert.equal(nan.realReviewCount, 0);
    assert.equal(nan.isUsingRealOnly, false);
  });
});

describe('Orders DTO Validation (Stage E3B-1)', () => {
  it('createOrderReviewSchema memvalidasi payload valid & default tags []', () => {
    const minimal = createOrderReviewSchema.safeParse({ rating: 5 });
    assert.equal(minimal.success, true);
    if (minimal.success) {
      assert.deepEqual(minimal.data.tags, []);
    }

    const full = createOrderReviewSchema.safeParse({
      rating: 4,
      tags: ['Rasa enak', 'Pengantaran cepat'],
      comment: 'Kopi mantap dan kemasan rapi',
      accessToken: 'abc123token',
    });
    assert.equal(full.success, true);
  });

  it('createOrderReviewSchema menolak rating di luar 1..5, >8 tag, atau komentar >300 karakter', () => {
    assert.equal(createOrderReviewSchema.safeParse({ rating: 0 }).success, false);
    assert.equal(createOrderReviewSchema.safeParse({ rating: 6 }).success, false);
    assert.equal(createOrderReviewSchema.safeParse({ rating: 4.5 }).success, false);
    assert.equal(
      createOrderReviewSchema.safeParse({
        rating: 5,
        tags: ['1', '2', '3', '4', '5', '6', '7', '8', '9'],
      }).success,
      false,
    );
    assert.equal(
      createOrderReviewSchema.safeParse({
        rating: 5,
        tags: ['x'.repeat(41)],
      }).success,
      false,
    );
    assert.equal(
      createOrderReviewSchema.safeParse({
        rating: 5,
        comment: 'a'.repeat(301),
      }).success,
      false,
    );
  });

  it('updateOrderStatusSchema menerima prepEstimateMinutes, completionNotes, & gosendDriverNote', () => {
    const valid = updateOrderStatusSchema.safeParse({
      status: 'preparing',
      prepEstimateMinutes: 20,
      completionNotes: 'Siap di meja kasir',
      gosendDriverNote: 'Driver GoSend B 1234 CD',
    });
    assert.equal(valid.success, true);

    assert.equal(
      updateOrderStatusSchema.safeParse({ status: 'preparing', prepEstimateMinutes: 0 }).success,
      false,
    );
    assert.equal(
      updateOrderStatusSchema.safeParse({ status: 'preparing', prepEstimateMinutes: 181 }).success,
      false,
    );
    assert.equal(
      updateOrderStatusSchema.safeParse({ status: 'completed', completionNotes: 'x'.repeat(501) })
        .success,
      false,
    );
    assert.equal(
      updateOrderStatusSchema.safeParse({ status: 'delivering', gosendDriverNote: 'x'.repeat(501) })
        .success,
      false,
    );
  });

  it('submitPaymentProofSchema menerima konfirmasi kosong, PNG base64 valid, dan menolak URL eksternal serta javascript:', () => {
    assert.equal(submitPaymentProofSchema.safeParse({}).success, true);
    assert.equal(
      submitPaymentProofSchema.safeParse({
        paymentProofUrl: 'https://cdn.sangray.id/proofs/123.jpg',
      }).success,
      false,
    );
    assert.equal(
      submitPaymentProofSchema.safeParse({
        paymentProofUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==',
      }).success,
      true,
    );
    assert.equal(
      submitPaymentProofSchema.safeParse({
        paymentProofUrl: 'javascript:alert(1)',
      }).success,
      false,
    );
  });

  it('checkoutSchema menerima customerEmail valid & menormalisasi string kosong menjadi null', () => {
    const basePayload = {
      customerName: 'Budi Santoso',
      customerPhone: '081234567890',
      orderType: 'pickup' as const,
      paymentMethodCode: 'gopay_qris' as const,
      items: [
        {
          productId: '11111111-1111-4111-8111-111111111111',
          quantity: 1,
          addons: [],
        },
      ],
    };

    const withEmail = checkoutSchema.safeParse({
      ...basePayload,
      customerEmail: 'budi@sangray.id',
    });
    assert.equal(withEmail.success, true);
    if (withEmail.success) {
      assert.equal(withEmail.data.customerEmail, 'budi@sangray.id');
    }

    const withEmpty = checkoutSchema.safeParse({
      ...basePayload,
      customerEmail: '',
    });
    assert.equal(withEmpty.success, true);
    if (withEmpty.success) {
      assert.equal(withEmpty.data.customerEmail, null);
    }

    const withInvalid = checkoutSchema.safeParse({
      ...basePayload,
      customerEmail: 'bukan-email',
    });
    assert.equal(withInvalid.success, false);
  });
});
