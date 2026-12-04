import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PromotionsService } from './promotions.service';

describe('Batch 4D: PromotionsService.maybeBroadcastPromo', () => {
  it('memblokir broadcast bila validUntil sudah kedaluwarsa dan menurunkan expiresAt dari validUntil bila endsAt null', async () => {
    const calls: Array<Record<string, unknown>> = [];
    const mockNotificationsService = {
      createAdminBroadcast: async (dto: Record<string, unknown>) => {
        calls.push(dto);
        return { notification: { id: 'bc-1' } };
      },
    };

    const service = new PromotionsService(
      {} as never,
      mockNotificationsService as never,
    ) as unknown as {
      maybeBroadcastPromo: (
        promo: Record<string, unknown>,
        sendNotification?: boolean,
        adminUserId?: string,
      ) => Promise<void>;
    };

    // 1. Promo sudah kedaluwarsa via validUntil (2020-01-01) -> tidak boleh broadcast
    await service.maybeBroadcastPromo(
      {
        id: 'promo-expired',
        name: 'Promo Lawas',
        code: 'LAWAS',
        description: 'Sudah lewat',
        isActive: true,
        startsAt: null,
        endsAt: null,
        validUntil: '2020-01-01',
      },
      true,
      'admin-1',
    );
    assert.equal(calls.length, 0);

    // 2. Promo aktif dengan endsAt: null dan validUntil masa depan -> expiresAt diturunkan dari akhir hari WIB
    await service.maybeBroadcastPromo(
      {
        id: 'promo-future',
        name: 'Promo Aktif',
        code: 'AKTIF',
        description: 'Masih berlaku',
        isActive: true,
        startsAt: null,
        endsAt: null,
        validUntil: '2099-12-31',
      },
      true,
      'admin-1',
    );
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.expiresAt, '2099-12-31T16:59:59.000Z');
  });
});
