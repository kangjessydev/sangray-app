import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { INestApplication, Module, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { GlobalExceptionFilter } from '../../common/http.common';
import { DRIZZLE_DB, DrizzleDb } from '../../database/database.module';
import {
  AdminAuthGuard,
  AuthService,
  RolesGuard,
  SANGRAY_STAFF_COOKIE,
} from '../auth/auth.module';
import { ListAdminReviewsQueryDto } from './orders.dto';
import { AdminOrdersController } from './orders.module';
import { OrdersRepository } from './orders.repository';

interface MockReviewRow {
  id: string;
  orderId: string;
  orderCode: string;
  orderNumber: string;
  customerName: string;
  rating: number;
  tags: string[];
  comment: string | null;
  createdAt: Date;
}

describe('Admin Orders Review Moderation RBAC (Fix-14: F-M20)', () => {
  let app: INestApplication;
  let baseUrl: string;
  let ownerCookie: string;
  let managerCookie: string;
  let staffCookie: string;
  let courierCookie: string;

  const reviewOrderId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const reviewId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

  const mockReviews: MockReviewRow[] = [
    {
      id: reviewId,
      orderId: reviewOrderId,
      orderCode: 'SG-20261125-ABCDEF',
      orderNumber: 'SG-20261125-ABCDEF',
      customerName: 'Budi Pelanggan',
      rating: 5,
      tags: ['Rasa enak'],
      comment: 'Kopi susu gula aren mantap',
      createdAt: new Date('2026-11-25T02:00:00Z'),
    },
  ];

  const mockUsers = [
    {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'owner@sangray.id',
      fullName: 'Owner Sangray',
      role: 'owner',
      isActive: true,
      tokenVersion: 0,
      lastLoginAt: null,
      createdAt: new Date(),
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      email: 'manager@sangray.id',
      fullName: 'Manager Sangray',
      role: 'manager',
      isActive: true,
      tokenVersion: 0,
      lastLoginAt: null,
      createdAt: new Date(),
    },
    {
      id: '33333333-3333-4333-8333-333333333333',
      email: 'staff@sangray.id',
      fullName: 'Staff Barista',
      role: 'staff',
      isActive: true,
      tokenVersion: 0,
      lastLoginAt: null,
      createdAt: new Date(),
    },
    {
      id: '44444444-4444-4444-8444-444444444444',
      email: 'courier@sangray.id',
      fullName: 'Kurir Kafe',
      role: 'courier',
      isActive: true,
      tokenVersion: 0,
      lastLoginAt: null,
      createdAt: new Date(),
    },
  ];

  before(async () => {
    const extractParam = (condition: unknown): string | null => {
      const queue: unknown[] = [condition];
      const visited = new Set<unknown>();
      while (queue.length > 0) {
        const current = queue.shift();
        if (typeof current === 'string') return current;
        if (!current || typeof current !== 'object' || visited.has(current)) continue;
        visited.add(current);
        if ('value' in current && typeof (current as { value: unknown }).value === 'string') {
          return (current as { value: string }).value;
        }
        if (
          'queryChunks' in current &&
          Array.isArray((current as { queryChunks: unknown[] }).queryChunks)
        ) {
          for (const chunk of (current as { queryChunks: unknown[] }).queryChunks) {
            queue.push(chunk);
          }
        }
      }
      return null;
    };

    const mockDb = {
      select(fields?: Record<string, unknown>) {
        return {
          from() {
            if (fields && 'total' in fields) {
              return Promise.resolve([{ total: mockUsers.length }]);
            }
            return {
              where(condition: unknown) {
                const target = extractParam(condition)?.toLowerCase();
                return Promise.resolve(mockUsers.filter((u) => u.id.toLowerCase() === target));
              },
            };
          },
        };
      },
    } as unknown as DrizzleDb;

    const mockConfig = {
      get<T = string>(key: string, defaultValue?: T): T | undefined {
        const map: Record<string, string> = {
          NODE_ENV: 'test',
          AUTH_SECRET: 'unit-test-review-moderation-secret-2026',
        };
        return (map[key] ?? defaultValue) as T | undefined;
      },
    } as unknown as ConfigService;

    const mockOrdersRepo = {
      async listAdminReviews(query: ListAdminReviewsQueryDto) {
        const page = query.page ?? 1;
        const limit = query.limit ?? 20;
        const start = (page - 1) * limit;
        return {
          data: mockReviews.slice(start, start + limit),
          meta: {
            page,
            limit,
            total: mockReviews.length,
            totalPages: Math.max(1, Math.ceil(mockReviews.length / limit)),
          },
        };
      },
      async deleteOrderReview(id: string) {
        const idx = mockReviews.findIndex((r) => r.orderId === id || r.id === id);
        if (idx === -1) {
          throw new NotFoundException(`Ulasan untuk pesanan/ID '${id}' tidak ditemukan`);
        }
        const [removed] = mockReviews.splice(idx, 1);
        return {
          deleted: true,
          reviewId: removed.id,
          orderId: removed.orderId,
        };
      },
    } as unknown as OrdersRepository;

    @Module({
      controllers: [AdminOrdersController],
      providers: [
        { provide: DRIZZLE_DB, useValue: mockDb },
        { provide: ConfigService, useValue: mockConfig },
        { provide: OrdersRepository, useValue: mockOrdersRepo },
        AuthService,
        AdminAuthGuard,
        RolesGuard,
      ],
    })
    class ReviewModerationTestModule {}

    app = await NestFactory.create(ReviewModerationTestModule, { logger: false });
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.listen(0);

    const address = app.getHttpServer().address();
    baseUrl = `http://127.0.0.1:${address.port}/api/v1`;

    const authService = app.get(AuthService);
    ownerCookie = `${SANGRAY_STAFF_COOKIE}=${authService.createToken(mockUsers[0])}`;
    managerCookie = `${SANGRAY_STAFF_COOKIE}=${authService.createToken(mockUsers[1])}`;
    staffCookie = `${SANGRAY_STAFF_COOKIE}=${authService.createToken(mockUsers[2])}`;
    courierCookie = `${SANGRAY_STAFF_COOKIE}=${authService.createToken(mockUsers[3])}`;
  });

  after(async () => {
    if (app) {
      await app.close();
    }
  });

  it('GET /admin/orders/reviews mengizinkan owner & manager (200) dan menolak staff/courier (403)', async () => {
    const ownerRes = await fetch(`${baseUrl}/admin/orders/reviews?page=1&limit=10`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(ownerRes.status, 200);
    const ownerBody = (await ownerRes.json()) as {
      data: Array<{ orderCode: string; customerName: string; rating: number; comment: string }>;
      meta: { total: number; page: number; limit: number };
    };
    assert.equal(ownerBody.meta.total, 1);
    assert.equal(ownerBody.data[0].orderCode, 'SG-20261125-ABCDEF');
    assert.equal(ownerBody.data[0].customerName, 'Budi Pelanggan');
    assert.equal(ownerBody.data[0].rating, 5);

    const managerRes = await fetch(`${baseUrl}/admin/orders/reviews`, {
      headers: { Cookie: managerCookie },
    });
    assert.equal(managerRes.status, 200);

    const staffRes = await fetch(`${baseUrl}/admin/orders/reviews`, {
      headers: { Cookie: staffCookie },
    });
    assert.equal(staffRes.status, 403);

    const courierRes = await fetch(`${baseUrl}/admin/orders/reviews`, {
      headers: { Cookie: courierCookie },
    });
    assert.equal(courierRes.status, 403);
  });

  it('DELETE /admin/orders/:id/review menolak staff/courier (403), invalid UUID (400), dan mengizinkan owner (200)', async () => {
    const staffRes = await fetch(`${baseUrl}/admin/orders/${reviewOrderId}/review`, {
      method: 'DELETE',
      headers: { Cookie: staffCookie },
    });
    assert.equal(staffRes.status, 403);

    const courierRes = await fetch(`${baseUrl}/admin/orders/${reviewOrderId}/review`, {
      method: 'DELETE',
      headers: { Cookie: courierCookie },
    });
    assert.equal(courierRes.status, 403);

    const invalidUuidRes = await fetch(`${baseUrl}/admin/orders/bukan-uuid/review`, {
      method: 'DELETE',
      headers: { Cookie: ownerCookie },
    });
    assert.equal(invalidUuidRes.status, 400);

    const ownerRes = await fetch(`${baseUrl}/admin/orders/${reviewOrderId}/review`, {
      method: 'DELETE',
      headers: { Cookie: ownerCookie },
    });
    assert.equal(ownerRes.status, 200);
    const body = (await ownerRes.json()) as { deleted: boolean; reviewId: string; orderId: string };
    assert.equal(body.deleted, true);
    assert.equal(body.reviewId, reviewId);
    assert.equal(body.orderId, reviewOrderId);

    // Hapus ulang -> 404 Not Found
    const notFoundRes = await fetch(`${baseUrl}/admin/orders/${reviewOrderId}/review`, {
      method: 'DELETE',
      headers: { Cookie: ownerCookie },
    });
    assert.equal(notFoundRes.status, 404);
  });
});
