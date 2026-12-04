import { createApp, nextTick } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockPush = vi.fn();
const mockFetchAdminOperationalSettingsFromApi = vi.fn();
const mockSyncOperationalSettingsToApi = vi.fn();
let mockStoreOps = {
  isStoreOpen: true,
  closedNote: '',
  allowScheduledOrders: false,
  slotIntervalMinutes: 60 as 30 | 60,
  scheduledMaxDaysAhead: 1,
  scheduledDayOffsets: [0, 1],
  scheduledTimeSlots: [],
  weeklySchedule: [
    { day: 1, label: 'Senin', isOpen: true, openTime: '09:00', closeTime: '22:00', closesNextDay: false },
    { day: 2, label: 'Selasa', isOpen: true, openTime: '09:00', closeTime: '22:00', closesNextDay: false },
    { day: 3, label: 'Rabu', isOpen: true, openTime: '09:00', closeTime: '22:00', closesNextDay: false },
    { day: 4, label: 'Kamis', isOpen: true, openTime: '09:00', closeTime: '22:00', closesNextDay: false },
    { day: 5, label: 'Jumat', isOpen: true, openTime: '09:00', closeTime: '22:00', closesNextDay: false },
    { day: 6, label: 'Sabtu', isOpen: true, openTime: '09:00', closeTime: '22:00', closesNextDay: false },
    { day: 0, label: 'Minggu', isOpen: true, openTime: '09:00', closeTime: '22:00', closesNextDay: false },
  ],
};

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mockPush, replace: vi.fn() }),
  useRoute: () => ({ path: '/admin/settings/schedule', name: 'admin-schedule', query: {}, params: {} }),
  onBeforeRouteLeave: vi.fn(),
  RouterLink: {
    props: ['to'],
    template: '<a><slot /></a>',
  },
}));

vi.mock('@/components/BottomSheet.vue', () => ({
  default: {
    props: ['open', 'title'],
    template: '<div v-if="open" data-testid="mock-bottom-sheet"><slot /><slot name="footer" /></div>',
  },
}));

vi.mock('@/stores/toast', () => ({
  useToastStore: () => ({
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  }),
}));

vi.mock('@/api/client', () => ({
  request: vi.fn().mockResolvedValue({}),
  registerUnauthorizedHandler: vi.fn(),
}));

vi.mock('@/utils/shippingPaymentApi', () => ({
  fetchAdminShippingMethods: vi.fn().mockResolvedValue([]),
  fetchAdminPaymentMethods: vi.fn().mockResolvedValue([]),
}));

vi.mock('@/utils/operationalStorage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/operationalStorage')>();
  return {
    ...actual,
    loadStoreOperations: () => JSON.parse(JSON.stringify(mockStoreOps)),
    fetchAdminOperationalSettingsFromApi: (...args: unknown[]) =>
      mockFetchAdminOperationalSettingsFromApi(...args),
    syncOperationalSettingsToApi: (...args: unknown[]) =>
      mockSyncOperationalSettingsToApi(...args),
  };
});

import TimePickerField from '@/components/TimePickerField.vue';
import AdminScheduleSettingsView from '@/views/AdminScheduleSettingsView.vue';
import AdminAccountView from '@/views/AdminAccountView.vue';

async function flushUi() {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

describe('Batch 4A: TimePickerField, AdminScheduleSettingsView, & AdminAccountView', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    vi.clearAllMocks();
    setActivePinia(createPinia());
    container = document.createElement('div');
    document.body.appendChild(container);
    mockStoreOps = {
      isStoreOpen: true,
      closedNote: '',
      allowScheduledOrders: false,
      slotIntervalMinutes: 60,
      scheduledMaxDaysAhead: 1,
      scheduledDayOffsets: [0, 1],
      scheduledTimeSlots: [],
      weeklySchedule: [
        { day: 1, label: 'Senin', isOpen: true, openTime: '09:00', closeTime: '22:00', closesNextDay: false },
        { day: 2, label: 'Selasa', isOpen: true, openTime: '09:00', closeTime: '22:00', closesNextDay: false },
        { day: 3, label: 'Rabu', isOpen: true, openTime: '09:00', closeTime: '22:00', closesNextDay: false },
        { day: 4, label: 'Kamis', isOpen: true, openTime: '09:00', closeTime: '22:00', closesNextDay: false },
        { day: 5, label: 'Jumat', isOpen: true, openTime: '09:00', closeTime: '22:00', closesNextDay: false },
        { day: 6, label: 'Sabtu', isOpen: true, openTime: '09:00', closeTime: '22:00', closesNextDay: false },
        { day: 0, label: 'Minggu', isOpen: true, openTime: '09:00', closeTime: '22:00', closesNextDay: false },
      ],
    };
    mockFetchAdminOperationalSettingsFromApi.mockResolvedValue({
      synced: true,
      data: { storeOperations: mockStoreOps },
    });
    mockSyncOperationalSettingsToApi.mockResolvedValue({
      synced: true,
      data: { storeOperations: mockStoreOps },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    container.remove();
  });

  it('TimePickerField langsung meng-emit update:modelValue dan menutup picker saat chip cepat 08:00 diklik (1-tap)', async () => {
    const onUpdate = vi.fn();
    const app = createApp(TimePickerField, {
      modelValue: '09:00',
      title: 'Jam Buka Jumat',
      'onUpdate:modelValue': onUpdate,
    });
    app.mount(container);
    await flushUi();

    const triggerBtn = container.querySelector('button') as HTMLButtonElement | null;
    expect(triggerBtn).not.toBeNull();
    triggerBtn?.click();
    await flushUi();

    const chip08 = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === '08:00',
    );
    expect(chip08).toBeTruthy();
    chip08?.click();
    await flushUi();

    expect(onUpdate).toHaveBeenCalledWith('08:00');
    expect(container.querySelector('[data-testid="mock-bottom-sheet"]')).toBeNull();

    app.unmount();
  });

  it('AdminScheduleSettingsView default allowScheduled=false, Jam Buka Mingguan di atas Pesanan Terjadwal, label Samakan dari Senin, & guard isDirty saat Back', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);

    const app = createApp(AdminScheduleSettingsView);
    app.mount(container);
    await flushUi();

    const text = container.textContent ?? '';
    const idxWeekly = text.indexOf('Jam Buka Mingguan');
    const idxScheduled = text.indexOf('Izinkan Pesanan Terjadwal');
    expect(idxWeekly).toBeGreaterThan(-1);
    expect(idxScheduled).toBeGreaterThan(-1);
    expect(idxWeekly).toBeLessThan(idxScheduled);

    expect(text).toContain('Samakan dari Senin');

    const schedSwitch = container.querySelector('button[aria-label="Izinkan pesanan terjadwal"]');
    expect(schedSwitch?.getAttribute('aria-checked')).toBe('false');

    // Ubah salah satu switch hari agar dirty = true, lalu klik Kembali
    const mondaySwitch = container.querySelector('button[aria-label="Toggle buka hari Senin"]') as HTMLButtonElement | null;
    expect(mondaySwitch).not.toBeNull();
    mondaySwitch?.click();
    await flushUi();

    const backBtn = container.querySelector('button[aria-label="Kembali ke Akun & Pengaturan"]') as HTMLButtonElement | null;
    expect(backBtn).not.toBeNull();
    backBtn?.click();
    await flushUi();

    expect(confirmSpy).toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalledWith('/admin/account');

    app.unmount();
  });

  it('AdminAccountView melabeli menu sebagai Jam Operasional dan tidak menampilkan slot jadwal saat allowScheduledOrders false', async () => {
    const app = createApp(AdminAccountView);
    app.mount(container);
    await flushUi();

    const text = container.textContent ?? '';
    expect(text).toContain('Jam Operasional');
    expect(text).not.toContain('Jam Buka & Pesanan Terjadwal');
    expect(text).not.toContain('slot jadwal');

    app.unmount();
  });
});
