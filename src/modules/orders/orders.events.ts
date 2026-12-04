import {
  HttpException,
  HttpStatus,
  Injectable,
  MessageEvent,
  OnModuleDestroy,
} from '@nestjs/common';
import { Observable, Subject, filter, interval, map, merge, of, takeUntil } from 'rxjs';

export interface OrderStreamPayload {
  orderNumber: string;
  status?: string;
  paymentStatus?: string;
  updatedAt: string;
}

const SSE_HEARTBEAT_INTERVAL_MS = 25_000;
const MAX_SSE_CONNECTIONS_PER_ORDER = 5;
const MAX_ADMIN_SSE_CONNECTIONS = 20;
const MAX_SSE_CONNECTIONS_TOTAL = 200;
const MAX_SSE_DURATION_MS = 30 * 60 * 1000;
const TERMINAL_ORDER_STATUSES = new Set(['completed', 'cancelled']);

/**
 * Event bus ringan in-memory untuk mendorong pembaruan status pesanan
 * secara instan melalui Server-Sent Events (SSE) tanpa Redis.
 */
@Injectable()
export class OrderEventsService implements OnModuleDestroy {
  private readonly updates$ = new Subject<OrderStreamPayload>();
  private readonly destroy$ = new Subject<void>();
  private readonly connectionsByOrder = new Map<string, number>();
  private adminConnections = 0;
  private totalConnections = 0;

  onModuleDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.updates$.complete();
    this.connectionsByOrder.clear();
    this.adminConnections = 0;
    this.totalConnections = 0;
  }

  getActiveConnectionCount(orderNumber?: string): number {
    if (orderNumber !== undefined) {
      const target = String(orderNumber || '').trim().toUpperCase();
      return this.connectionsByOrder.get(target) ?? 0;
    }
    return this.totalConnections;
  }

  emitOrderUpdated(
    orderNumber: string,
    payload?: { status?: string; paymentStatus?: string },
  ): void {
    const cleanNumber = String(orderNumber || '').trim().toUpperCase();
    if (!cleanNumber) return;
    this.updates$.next({
      orderNumber: cleanNumber,
      status: payload?.status,
      paymentStatus: payload?.paymentStatus,
      updatedAt: new Date().toISOString(),
    });
  }

  streamOrder(
    orderNumber: string,
    options?: { maxDurationMs?: number },
  ): Observable<MessageEvent> {
    const target = String(orderNumber || '').trim().toUpperCase();
    const maxDurationMs = options?.maxDurationMs ?? MAX_SSE_DURATION_MS;

    const assertConnectionCapacity = () => {
      const currentForOrder = this.connectionsByOrder.get(target) ?? 0;
      if (
        currentForOrder >= MAX_SSE_CONNECTIONS_PER_ORDER ||
        this.totalConnections >= MAX_SSE_CONNECTIONS_TOTAL
      ) {
        throw new HttpException(
          'Terlalu banyak koneksi pemantauan aktif untuk pesanan ini. Silakan coba lagi nanti.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      return currentForOrder;
    };

    // Validasi kapasitas secara sinkron sebelum @Sse() mengirim header stream
    assertConnectionCapacity();

    return new Observable<MessageEvent>((subscriber) => {
      const currentForOrder = assertConnectionCapacity();

      this.connectionsByOrder.set(target, currentForOrder + 1);
      this.totalConnections += 1;

      const connected$ = of<MessageEvent>({
        type: 'connected',
        data: {
          orderNumber: target,
          connectedAt: new Date().toISOString(),
        },
      });

      const events$ = this.updates$.pipe(
        filter((event) => event.orderNumber === target),
        map(
          (event): MessageEvent => ({
            type: 'order_update',
            data: event,
          }),
        ),
      );

      // Keep-alive heartbeat tiap 25 detik agar koneksi tidak diputus Cloudflare (idle limit 100 detik)
      const heartbeat$ = interval(SSE_HEARTBEAT_INTERVAL_MS).pipe(
        map(
          (): MessageEvent => ({
            type: 'ping',
            data: { ts: Date.now() },
          }),
        ),
      );

      const sub = merge(connected$, events$, heartbeat$)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (ev) => {
            subscriber.next(ev);
            if (
              ev.type === 'order_update' &&
              TERMINAL_ORDER_STATUSES.has((ev.data as OrderStreamPayload)?.status ?? '')
            ) {
              subscriber.complete();
            }
          },
          error: (err) => subscriber.error(err),
          complete: () => subscriber.complete(),
        });

      const maxTimer = setTimeout(() => {
        subscriber.complete();
      }, maxDurationMs);
      maxTimer.unref?.();

      return () => {
        clearTimeout(maxTimer);
        sub.unsubscribe();
        const prev = this.connectionsByOrder.get(target) ?? 0;
        if (prev <= 1) {
          this.connectionsByOrder.delete(target);
        } else {
          this.connectionsByOrder.set(target, prev - 1);
        }
        this.totalConnections = Math.max(0, this.totalConnections - 1);
      };
    });
  }

  streamAdminOrders(options?: { maxDurationMs?: number }): Observable<MessageEvent> {
    const maxDurationMs = options?.maxDurationMs ?? MAX_SSE_DURATION_MS;

    const assertAdminCapacity = () => {
      if (
        this.adminConnections >= MAX_ADMIN_SSE_CONNECTIONS ||
        this.totalConnections >= MAX_SSE_CONNECTIONS_TOTAL
      ) {
        throw new HttpException(
          'Terlalu banyak koneksi pemantauan staf aktif. Silakan coba lagi nanti.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    };

    assertAdminCapacity();

    return new Observable<MessageEvent>((subscriber) => {
      assertAdminCapacity();
      this.adminConnections += 1;
      this.totalConnections += 1;

      const connected$ = of<MessageEvent>({
        type: 'connected',
        data: {
          scope: 'admin_orders',
          connectedAt: new Date().toISOString(),
        },
      });

      const events$ = this.updates$.pipe(
        map(
          (event): MessageEvent => ({
            type: 'order_update',
            data: event,
          }),
        ),
      );

      const heartbeat$ = interval(SSE_HEARTBEAT_INTERVAL_MS).pipe(
        map(
          (): MessageEvent => ({
            type: 'ping',
            data: { ts: Date.now() },
          }),
        ),
      );

      const sub = merge(connected$, events$, heartbeat$)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (ev) => subscriber.next(ev),
          error: (err) => subscriber.error(err),
          complete: () => subscriber.complete(),
        });

      const maxTimer = setTimeout(() => {
        subscriber.complete();
      }, maxDurationMs);
      maxTimer.unref?.();

      return () => {
        clearTimeout(maxTimer);
        sub.unsubscribe();
        this.adminConnections = Math.max(0, this.adminConnections - 1);
        this.totalConnections = Math.max(0, this.totalConnections - 1);
      };
    });
  }
}
