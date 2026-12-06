import { createPinia } from 'pinia';
import { createApp, h, nextTick } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ErrorStateCard from '../src/components/ErrorStateCard.vue';
import GlobalOfflineBanner from '../src/components/GlobalOfflineBanner.vue';
import InlineErrorBanner from '../src/components/InlineErrorBanner.vue';

let mountedApp: ReturnType<typeof createApp> | null = null;
let container: HTMLDivElement | null = null;

function mountComponent(component: any, props: Record<string, any> = {}) {
  container = document.createElement('div');
  document.body.appendChild(container);
  const pinia = createPinia();
  mountedApp = createApp({
    render: () => h(component, props),
  });
  mountedApp.use(pinia);
  mountedApp.mount(container);
  return container;
}

afterEach(() => {
  if (mountedApp) {
    mountedApp.unmount();
    mountedApp = null;
  }
  if (container) {
    container.remove();
    container = null;
  }
});

describe('Batch E1-B: Komponen Error Seragam (ADR-019)', () => {
  it('ErrorStateCard merender role="alert", judul/pesan, tombol Coba Lagi saat retryable, dan menyembunyikannya saat non-retryable', async () => {
    const onRetry = vi.fn();
    const el = mountComponent(ErrorStateCard, {
      title: 'Koneksi Sedang Terganggu',
      message: 'Silakan coba lagi sebentar ya.',
      kind: 'server',
      retryable: true,
      onRetry,
    });
    await nextTick();

    const alertEl = el.querySelector('[role="alert"]');
    expect(alertEl).not.toBeNull();
    expect(el.textContent).toContain('Koneksi Sedang Terganggu');
    expect(el.textContent).toContain('Silakan coba lagi sebentar ya.');

    const retryBtn = el.querySelector('button');
    expect(retryBtn?.textContent).toContain('Coba Lagi');
    retryBtn?.click();
    expect(onRetry).toHaveBeenCalledTimes(1);

    mountedApp?.unmount();
    container?.remove();

    const elTerminal = mountComponent(ErrorStateCard, {
      title: 'Tautan Tidak Berlaku',
      message: 'Tautan sudah kedaluwarsa.',
      kind: 'not_found',
      retryable: false,
    });
    await nextTick();
    expect(elTerminal.querySelector('button')).toBeNull();
  });

  it('InlineErrorBanner merender role="alert", pesan, dan meng-emit retry saat Coba Lagi diklik', async () => {
    const onRetry = vi.fn();
    const el = mountComponent(InlineErrorBanner, {
      message: 'Gagal memperbarui data.',
      kind: 'offline',
      onRetry,
    });
    await nextTick();

    expect(el.querySelector('[role="alert"]')).not.toBeNull();
    expect(el.textContent).toContain('Gagal memperbarui data.');
    const btn = el.querySelector('button');
    expect(btn?.textContent).toContain('Coba Lagi');
    btn?.click();
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('GlobalOfflineBanner tampil saat event offline dan menghilang saat event online', async () => {
    const el = mountComponent(GlobalOfflineBanner);
    await nextTick();

    window.dispatchEvent(new Event('offline'));
    await nextTick();
    const statusEl = el.querySelector('[role="status"]');
    expect(statusEl).not.toBeNull();
    expect(el.textContent).toContain('Tidak ada koneksi internet');

    window.dispatchEvent(new Event('online'));
    await nextTick();
    expect(el.querySelector('[role="status"]')).toBeNull();
  });
});
