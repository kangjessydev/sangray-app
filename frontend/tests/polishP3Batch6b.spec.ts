import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createApp, nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockFetchPublicBannersFromApi = vi.fn();

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useRoute: () => ({ path: '/', name: 'home', query: {}, params: {} }),
  RouterLink: {
    props: ['to'],
    template: '<a><slot /></a>',
  },
}));

vi.mock('@/utils/promoStorage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/promoStorage')>();
  return {
    ...actual,
    fetchPublicBannersFromApi: (...args: unknown[]) =>
      mockFetchPublicBannersFromApi(...args),
  };
});

import HomeBannerCarousel from '@/components/HomeBannerCarousel.vue';

async function flushUi() {
  for (let i = 0; i < 3; i += 1) {
    await Promise.resolve();
    await nextTick();
  }
}

describe('Batch 6B: Polish P3 (MenuView, HomeView, & HomeBannerCarousel)', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-05T08:00:00+07:00'));
    container = document.createElement('div');
    document.body.appendChild(container);
    mockFetchPublicBannersFromApi.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
    container.remove();
  });

  it('MenuView memakai button-text="Checkout" pada FloatingCartBar agar konsisten dengan Beranda', () => {
    const src = readFileSync(
      resolve(process.cwd(), 'src/views/MenuView.vue'),
      'utf8',
    );
    expect(src).toContain('button-text="Checkout"');
    expect(src).not.toContain('button-text="Pesanan"');
  });

  it('HomeView memakai judul "Promo & Voucher" (bukan "Voucher Tersedia")', () => {
    const src = readFileSync(
      resolve(process.cwd(), 'src/views/HomeView.vue'),
      'utf8',
    );
    expect(src).toContain('Promo &amp; Voucher');
    expect(src).not.toContain('>Voucher Tersedia<');
  });

  it('HomeBannerCarousel men-throttle refreshBanners pada window.focus selama 15 detik', async () => {
    const app = createApp(HomeBannerCarousel);
    app.mount(container);
    await flushUi();

    expect(mockFetchPublicBannersFromApi).toHaveBeenCalledTimes(1);

    // Focus dalam < 15 detik -> harus diabaikan
    vi.advanceTimersByTime(5000);
    window.dispatchEvent(new Event('focus'));
    await flushUi();
    expect(mockFetchPublicBannersFromApi).toHaveBeenCalledTimes(1);

    // Focus setelah >= 15 detik -> memicu fetch lagi
    vi.advanceTimersByTime(10000);
    window.dispatchEvent(new Event('focus'));
    await flushUi();
    expect(mockFetchPublicBannersFromApi).toHaveBeenCalledTimes(2);

    app.unmount();
  });
});
