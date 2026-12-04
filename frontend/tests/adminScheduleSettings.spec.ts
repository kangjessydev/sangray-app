import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const storageMap = new Map<string, string>();
const localStorageShim = {
  getItem: (key: string) => (storageMap.has(key) ? storageMap.get(key)! : null),
  setItem: (key: string, val: string) => {
    storageMap.set(key, String(val));
  },
  removeItem: (key: string) => {
    storageMap.delete(key);
  },
  clear: () => {
    storageMap.clear();
  },
};

vi.stubGlobal('localStorage', localStorageShim);

const requestMock = vi.fn();
vi.mock('@/api/client', () => ({
  request: requestMock,
}));

describe('Batch 2A-3 Frontend Adversarial & Integration — AdminScheduleSettingsView & operationalStorage', () => {
  beforeEach(() => {
    storageMap.clear();
    requestMock.mockReset();
  });

  it('[INS-2A-02] syncOperationalSettingsToApi tidak menulis ke localStorage bila API gagal dan menyimpan bila sukses', async () => {
    const mod = await import('@/utils/operationalStorage');

    localStorageShim.setItem(mod.STORE_OPEN_STORAGE_KEY, 'true');
    requestMock.mockRejectedValueOnce(new Error('Network 500'));

    const failRes = await mod.syncOperationalSettingsToApi({
      storeOperations: {
        ...mod.DEFAULT_STORE_OPERATIONS,
        isOpen: false,
        closedNote: 'Tutup sementara',
      },
    });

    expect(failRes.ok).toBe(false);
    expect(failRes.synced).toBe(false);
    expect(failRes.error).toContain('Network 500');
    expect(localStorageShim.getItem(mod.STORE_OPEN_STORAGE_KEY)).toBe('true');
    expect(localStorageShim.getItem(mod.STORE_WEEKLY_SCHEDULE_STORAGE_KEY)).toBeNull();

    requestMock.mockResolvedValueOnce({
      storeOperations: {
        ...mod.DEFAULT_STORE_OPERATIONS,
        isOpen: false,
        closedNote: 'Tutup sementara',
        slotIntervalMinutes: 30,
      },
    });

    const okRes = await mod.syncOperationalSettingsToApi({
      storeOperations: {
        ...mod.DEFAULT_STORE_OPERATIONS,
        isOpen: false,
        closedNote: 'Tutup sementara',
        slotIntervalMinutes: 30,
      },
    });

    expect(okRes.ok).toBe(true);
    expect(okRes.synced).toBe(true);
    expect(localStorageShim.getItem(mod.STORE_OPEN_STORAGE_KEY)).toBe('false');
    expect(okRes.data.storeOperations.slotIntervalMinutes).toBe(30);
  });

  it('[INS-2A-02] AdminScheduleSettingsView.vue menerapkan Write-After-Success (tidak memanggil trySaveStoreOperations sebelum sync API)', () => {
    const viewSource = readFileSync(
      resolve(__dirname, '../src/views/AdminScheduleSettingsView.vue'),
      'utf-8',
    );
    expect(viewSource).not.toContain('trySaveStoreOperations');
    expect(viewSource).toContain('syncOperationalSettingsToApi');
    expect(viewSource).toContain('fetchAdminOperationalSettingsFromApi');
  });

  it('[BUG-2A-02] normalizeWeeklySchedule & trySaveStoreOperations mempertahankan closesNextDay: true serta isValidScheduleTimeOrder mendukung overnight', async () => {
    const mod = (await import('@/utils/operationalStorage')) as typeof import('@/utils/operationalStorage') & {
      isValidScheduleTimeOrder?: (openTime: string, closeTime: string, closesNextDay?: boolean) => boolean;
    };

    expect(typeof mod.isValidScheduleTimeOrder).toBe('function');
    expect(mod.isValidScheduleTimeOrder!('18:00', '02:00', true)).toBe(true);
    expect(mod.isValidScheduleTimeOrder!('18:00', '02:00', false)).toBe(false);
    expect(mod.isValidScheduleTimeOrder!('09:00', '22:00', true)).toBe(false);

    const scheduleWithOvernight = mod.DEFAULT_STORE_OPERATIONS.weeklySchedule.map((d) =>
      d.day === 5
        ? { ...d, isOpen: true, closesNextDay: true, openTime: '18:00', closeTime: '02:00' }
        : { ...d },
    );

    const saved = mod.trySaveStoreOperations({
      ...mod.DEFAULT_STORE_OPERATIONS,
      weeklySchedule: scheduleWithOvernight,
    });
    expect(saved.ok).toBe(true);

    const loaded = mod.loadStoreOperations();
    const friday = loaded.weeklySchedule.find((d) => d.day === 5) as
      | (typeof loaded.weeklySchedule[number] & { closesNextDay?: boolean })
      | undefined;
    expect(friday?.closesNextDay).toBe(true);
  });

  it('[INS-2A-04] slotIntervalMinutes (30/60) diteruskan ke API dan terikat pada kontrol UI AdminScheduleSettingsView.vue', async () => {
    const mod = await import('@/utils/operationalStorage');
    requestMock.mockResolvedValueOnce({
      storeOperations: {
        ...mod.DEFAULT_STORE_OPERATIONS,
        slotIntervalMinutes: 30,
      },
    });

    await mod.syncOperationalSettingsToApi({
      storeOperations: {
        ...mod.DEFAULT_STORE_OPERATIONS,
        slotIntervalMinutes: 30,
      },
    });

    expect(requestMock).toHaveBeenCalledTimes(1);
    const [, reqInit] = requestMock.mock.calls[0];
    const parsedBody = JSON.parse(reqInit.body);
    expect(parsedBody.storeOperations.slotIntervalMinutes).toBe(30);

    const viewSource = readFileSync(
      resolve(__dirname, '../src/views/AdminScheduleSettingsView.vue'),
      'utf-8',
    );
    expect(viewSource).toContain('draftSlotIntervalMinutes');
    expect(viewSource).toContain('slotIntervalMinutes: draftSlotIntervalMinutes.value');
    expect(viewSource).toContain('30 menit');
    expect(viewSource).toContain('60 menit');
  });

  it('[G4-T03] fetchAdminOperationalSettingsFromApi tidak fallback ke endpoint publik saat /admin/operations/settings gagal 401/403', async () => {
    const mod = await import('@/utils/operationalStorage');
    requestMock.mockRejectedValueOnce(new Error('Unauthorized 401'));

    const res = await mod.fetchAdminOperationalSettingsFromApi();

    expect(res.synced).toBe(false);
    expect(requestMock).toHaveBeenCalledTimes(1);
    expect(requestMock.mock.calls[0][0]).toBe('/admin/operations/settings');
  });
});
