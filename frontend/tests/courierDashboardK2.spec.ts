import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getCourierStatusBadge } from '../src/composables/useCourierDashboard';

describe('Tahap K2: Courier Dashboard Resilience, Copy & UI/UX', () => {
  it('getCourierStatusBadge memakai istilah konsisten Siap Diantar dan Sedang Diantar', () => {
    expect(getCourierStatusBadge('ready').label).toBe('Siap Diantar');
    expect(getCourierStatusBadge('delivering').label).toBe('Sedang Diantar');
  });

  it('useCourierDashboard memiliki antrean SSE pendingSilentRefetch, non-destructive catch, & guard Maps/WA/Telp', () => {
    const source = readFileSync(
      resolve(__dirname, '../src/composables/useCourierDashboard.ts'),
      'utf-8',
    );

    expect(source).toContain('pendingSilentRefetch');
    expect(source).toContain('classifyApiError');
    expect(source).toContain('!(lat === 0 && lng === 0)');
    expect(source).toContain("startsWith('0062')");
    expect(source).toContain("startsWith('8')");
    expect(source).not.toContain('allCourierOrders.value = [];\n        toastStore.error');
  });

  it('CourierView memakai ErrorStateCard, InlineErrorBanner, aria-expanded, dan bebas select-none serta Maks. X km legacy', () => {
    const source = readFileSync(resolve(__dirname, '../src/views/CourierView.vue'), 'utf-8');

    expect(source).not.toContain('select-none');
    expect(source).not.toContain('courierMaxDistanceKm');
    expect(source).toContain('ErrorStateCard');
    expect(source).toContain('InlineErrorBanner');
    expect(source).toContain(':aria-expanded="showPreparingOrders"');
    expect(source).toContain('Siap Diantar');
    expect(source).toContain('Sedang Diantar');
  });
});
