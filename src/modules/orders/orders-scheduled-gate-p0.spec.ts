import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException } from '@nestjs/common';
import { getTableName } from 'drizzle-orm';
import { OrdersRepository } from './orders.repository';

function createScheduledGateFakeDb() {
  const activeMethod = {
    id: 'pm-qris-1',
    code: 'gopay_qris',
    name: 'GoPay / QRIS Merchant',
    type: 'online',
    provider: 'gopay_merchant',
    archetype: 'qr_image',
    description: 'QRIS',
    config: {},
    allowedOrderTypes: ['delivery', 'pickup'],
    allowedShippingCodes: null,
    minOrderAmount: null,
    maxOrderAmount: null,
    requiresProof: false,
    sortOrder: 10,
    isActive: true,
  };

  const activeProduct = {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Kopi Susu',
    slug: 'kopi-susu',
    price: 25000n,
    isActive: true,
    isAvailable: true,
    isPreorder: false,
    poBatchId: null,
  };

  const fakeDb: any = {
    select: () => ({
      from: (table: any) => {
        const name = getTableName(table);
        const rows =
          name === 'payment_methods'
            ? [activeMethod]
            : name === 'products'
              ? [activeProduct]
              : [];
        return {
          where: () => Promise.resolve(rows),
        };
      },
    }),
  };
  return fakeDb;
}

describe('[T-G1-02] P0 Scheduled Gate di OrdersRepository.createGuestOrder()', () => {
  it('menolak checkout deliveryTimingType="scheduled" dengan HTTP 400 saat allowScheduledOrders = false (meski kafe tutup sekarang dan slot besok buka)', async () => {
    const fakeDb = createScheduledGateFakeDb();
    const fakePricingService: any = {
      calculateQuote: async () => ({ shippingMethod: { code: 'pickup' }, fee: 0n }),
    };
    const fakeOperationsService: any = {
      getStoreStatus: async (date?: Date) => {
        const isTomorrow = date && date.getTime() > Date.now() + 3_600_000;
        return isTomorrow
          ? { isOpen: true, message: 'Buka besok' }
          : { isOpen: false, message: 'Kafe sedang tutup' };
      },
      getOperationsSettings: async () => ({
        storeOperations: {
          isOpen: true,
          closedNote: '',
          allowScheduledOrders: false,
          scheduledMaxDaysAhead: 1,
          scheduledDayOffsets: [0, 1],
          slotIntervalMinutes: 60,
          scheduledTimeSlots: [],
          weeklySchedule: [],
        },
      }),
    };

    const repo = new OrdersRepository(fakeDb, fakePricingService, fakeOperationsService);

    const tomorrowSlotStart = new Date(Date.now() + 24 * 3_600_000).toISOString();
    const tomorrowSlotEnd = new Date(Date.now() + 25 * 3_600_000).toISOString();

    await assert.rejects(
      () =>
        repo.createGuestOrder(
          {
            customerName: 'Budi',
            customerPhone: '081234567890',
            orderType: 'pickup',
            deliveryTimingType: 'scheduled',
            deliverySlotStart: tomorrowSlotStart,
            deliverySlotEnd: tomorrowSlotEnd,
            paymentMethodCode: 'gopay_qris',
            items: [{ productId: '11111111-1111-4111-8111-111111111111', quantity: 1 }],
          } as any,
          'idem-scheduled-p0-001',
          'hash-scheduled-p0-001',
        ),
      (err: unknown) => {
        assert.ok(err instanceof BadRequestException, `Harus BadRequestException, dapat: ${String(err)}`);
        assert.match(err.message, /terjadwal/i);
        return true;
      },
    );
  });
});
