// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createApp, defineComponent, h, nextTick } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const createAdminBroadcastApiMock = vi.fn();
const fetchAdminBroadcastsMock = vi.fn();
const updateAdminBroadcastApiMock = vi.fn();
const deleteAdminBroadcastApiMock = vi.fn();

vi.mock('@/utils/notificationsApi', () => ({
  createAdminBroadcastApi: createAdminBroadcastApiMock,
  fetchAdminBroadcasts: fetchAdminBroadcastsMock,
  updateAdminBroadcastApi: updateAdminBroadcastApiMock,
  deleteAdminBroadcastApi: deleteAdminBroadcastApiMock,
}));

vi.mock('@/components/BottomSheet.vue', () => ({
  default: defineComponent({
    name: 'BottomSheetStub',
    props: {
      open: { type: Boolean, default: false },
      title: { type: String, default: '' },
      description: { type: String, default: '' },
      nested: { type: Boolean, default: false },
      showCloseButton: { type: Boolean, default: false },
      contentClass: { type: String, default: '' },
    },
    setup(props, { slots }) {
      return () =>
        props.open
          ? h('div', { 'data-testid': 'bottom-sheet-stub' }, [
              props.title ? h('h3', props.title) : null,
              props.description ? h('p', props.description) : null,
              slots.default?.(),
              slots.footer?.({ close: () => {} }),
            ])
          : null;
    },
  }),
}));

vi.mock('@/components/StaffPageHeader.vue', () => ({
  default: defineComponent({
    name: 'StaffPageHeaderStub',
    props: ['title', 'subtitle', 'showBack', 'backLabel'],
    setup(props) {
      return () => h('header', props.title);
    },
  }),
}));

vi.mock('@/components/TimePickerField.vue', () => ({
  default: defineComponent({
    name: 'TimePickerFieldStub',
    props: ['modelValue', 'id', 'title', 'size'],
    setup() {
      return () => h('div', { 'data-testid': 'time-picker-stub' });
    },
  }),
}));

async function flushPromises(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await nextTick();
}

describe('Fase D — Admin Broadcast, DatePickerField WIB, RBAC, & Sub-Nav Depth', () => {
  let pinia: ReturnType<typeof createPinia>;

  beforeEach(() => {
    vi.clearAllMocks();
    pinia = createPinia();
    setActivePinia(pinia);
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  describe('1. RBAC Router /admin/broadcasts & /admin/broadcasts/new', () => {
    it('rute admin-broadcasts dan admin-broadcasts-new mensyaratkan role owner', async () => {
      const { default: router } = await import('@/router');
      const routes = router.getRoutes();

      for (const name of ['admin-broadcasts', 'admin-broadcasts-new']) {
        const route = routes.find((r) => r.name === name);
        expect(route, `Route ${name} harus ada`).toBeDefined();
        expect(route?.meta?.requiresStaff).toBe(true);
        expect(route?.meta?.allowedRoles).toContain('ADMIN');
        expect(route?.meta?.allowedStaffRoles).toEqual(['owner']);
      }
    });

    it('user courier diarahkan ke /kurir dan owner diizinkan masuk ke /admin/broadcasts*', async () => {
      const { useAuthStore } = await import('@/stores/auth');
      const { default: router } = await import('@/router');
      const authStore = useAuthStore();

      authStore.adminUser = {
        id: 'courier-1',
        email: 'kurir@sangray.id',
        name: 'Kurir',
        fullName: 'Kurir',
        role: 'courier',
        uiRole: 'COURIER',
        isActive: true,
      };
      authStore.isHydrated = true;
      await router.push('/admin/broadcasts');
      expect(router.currentRoute.value.path).toBe('/kurir');

      await router.push('/admin/broadcasts/new');
      expect(router.currentRoute.value.path).toBe('/kurir');

      authStore.adminUser = {
        id: 'owner-1',
        email: 'owner@sangray.id',
        name: 'Owner',
        fullName: 'Owner',
        role: 'owner',
        uiRole: 'ADMIN',
        isActive: true,
      };
      authStore.isHydrated = true;
      await router.push('/admin/broadcasts');
      expect(router.currentRoute.value.path).toBe('/admin/broadcasts');

      await router.push('/admin/broadcasts/new');
      expect(router.currentRoute.value.path).toBe('/admin/broadcasts/new');
    });
  });

  describe('2. AdminBroadcastFormView.vue — Parsing WIB, Validasi targetPath, & Submit', () => {
    function setInputValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }

    async function mountFormView() {
      const { default: AdminBroadcastFormView } = await import(
        '@/views/AdminBroadcastFormView.vue'
      );
      const { default: router } = await import('@/router');
      const { useToastStore } = await import('@/stores/toast');
      const toastStore = useToastStore();
      const replaceSpy = vi.spyOn(router, 'replace').mockResolvedValue(undefined as never);
      const errSpy = vi.spyOn(toastStore, 'error');
      const okSpy = vi.spyOn(toastStore, 'success');

      const host = document.createElement('div');
      document.body.appendChild(host);
      const app = createApp(AdminBroadcastFormView);
      app.use(pinia);
      app.use(router);
      app.mount(host);
      await flushPromises();

      return { app, host, replaceSpy, errSpy, okSpy };
    }

    it('mem-parse expiresAt tanpa offset sebagai WIB (+07:00), menolak waktu lampau WIB, dan redirect setelah sukses', async () => {
      vi.useFakeTimers();
      // 2026-12-03 16:59:30Z = 23:59:30 WIB (30 detik lewat dari 23:59 WIB)
      vi.setSystemTime(new Date('2026-12-03T16:59:30.000Z'));

      createAdminBroadcastApiMock.mockResolvedValueOnce({
        notification: { id: 'notif-1' },
        push: { enabled: true, queued: true, attempted: 0, sent: 0, deactivated: 0 },
      });

      const { app, host, replaceSpy, errSpy, okSpy } = await mountFormView();

      const titleInput = host.querySelector('#bc-title') as HTMLInputElement;
      const bodyInput = host.querySelector('#bc-body') as HTMLTextAreaElement;
      setInputValue(titleInput, 'Promo Sore');
      setInputValue(bodyInput, 'Diskon spesial sore ini.');
      await nextTick();

      // Buka DatePickerField (#bc-expires) -> pilih Hari Ini (2026-12-03 23:59 WIB) -> sudah lewat 30 detik!
      (host.querySelector('#bc-expires') as HTMLButtonElement).click();
      await nextTick();
      const todayBtn = Array.from(host.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Hari Ini'),
      ) as HTMLButtonElement;
      todayBtn.click();
      await nextTick();
      const applyBtn = Array.from(host.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Terapkan Tanggal & Jam'),
      ) as HTMLButtonElement;
      applyBtn.click();
      await nextTick();

      const formEl = host.querySelector('form')!;
      formEl.dispatchEvent(new Event('submit', { cancelable: true }));
      await flushPromises();
      expect(createAdminBroadcastApiMock).not.toHaveBeenCalled();
      expect(errSpy).toHaveBeenCalled();

      // Pilih +7 Hari (2026-12-10 23:59 WIB = 2026-12-10T16:59:00.000Z)
      (host.querySelector('#bc-expires') as HTMLButtonElement).click();
      await nextTick();
      const plus7Btn = Array.from(host.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('+7 Hari'),
      ) as HTMLButtonElement;
      plus7Btn.click();
      await nextTick();
      const applyBtn2 = Array.from(host.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Terapkan Tanggal & Jam'),
      ) as HTMLButtonElement;
      applyBtn2.click();
      await nextTick();

      formEl.dispatchEvent(new Event('submit', { cancelable: true }));
      await flushPromises();
      const confirmBtn1 = Array.from(host.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Ya, Kirim Broadcast'),
      ) as HTMLButtonElement | undefined;
      confirmBtn1?.click();
      await flushPromises();

      expect(createAdminBroadcastApiMock).toHaveBeenCalledTimes(1);
      expect(createAdminBroadcastApiMock.mock.calls[0]?.[0]?.expiresAt).toBe(
        '2026-12-10T16:59:00.000Z',
      );
      expect(okSpy).toHaveBeenCalledWith(
        'Broadcast berhasil dikirim! (Web Push diproses di latar belakang)',
      );
      expect(replaceSpy).toHaveBeenCalledWith('/admin/broadcasts');
      app.unmount();
    });

    it('menolak vektor targetPath berbahaya (//, \\, https://, \\r\\n) dan menjaga rute kustom saat pindah kategori', async () => {
      const { app, host } = await mountFormView();
      const titleInput = host.querySelector('#bc-title') as HTMLInputElement;
      const bodyInput = host.querySelector('#bc-body') as HTMLTextAreaElement;
      setInputValue(titleInput, 'Info Penting');
      setInputValue(bodyInput, 'Pengumuman toko.');
      await nextTick();

      const customToggleBtn = Array.from(host.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Atau ketik rute kustom'),
      ) as HTMLButtonElement;
      customToggleBtn.click();
      await nextTick();

      const targetInput = host.querySelector('#bc-target') as HTMLInputElement;
      const formEl = host.querySelector('form')!;
      for (const badTarget of [
        '//evil.com',
        '/\\evil.com',
        'https://evil.com',
        'javascript:alert(1)',
        '/promo\u0000x',
      ]) {
        setInputValue(targetInput, badTarget);
        await nextTick();
        formEl.dispatchEvent(new Event('submit', { cancelable: true }));
        await flushPromises();
      }
      expect(createAdminBroadcastApiMock).not.toHaveBeenCalled();

      // Uji menjaga rute kustom /menu saat pindah kategori Promo -> Info
      const menuPresetBtn = Array.from(host.querySelectorAll('button')).find(
        (b) => b.textContent?.trim() === 'Menu',
      ) as HTMLButtonElement;
      menuPresetBtn.click();
      await nextTick();

      const infoTabBtn = Array.from(host.querySelectorAll('button')).find(
        (b) => b.textContent?.trim() === 'Info',
      ) as HTMLButtonElement;
      infoTabBtn.click();
      await nextTick();

      createAdminBroadcastApiMock.mockResolvedValueOnce({
        notification: { id: 'notif-2' },
        push: { enabled: false, queued: false, attempted: 0, sent: 0, deactivated: 0 },
      });
      formEl.dispatchEvent(new Event('submit', { cancelable: true }));
      await flushPromises();
      const confirmBtn1 = Array.from(host.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Ya, Kirim Broadcast'),
      ) as HTMLButtonElement | undefined;
      confirmBtn1?.click();
      await flushPromises();
      expect(createAdminBroadcastApiMock.mock.calls[0]?.[0]?.targetPath).toBe('/menu');

      app.unmount();
    });
  });

  describe('3. AdminBroadcastsView.vue — Sorting, Expiry, BottomSheet Konfirmasi Hapus, & Lock Mutasi Global', () => {
    it('mengurutkan pinned di atas, menampilkan Kedaluwarsa, membuka BottomSheet Konfirmasi Hapus, dan lock tombol lain saat mutasi berjalan', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-03T10:00:00.000Z'));

      fetchAdminBroadcastsMock.mockResolvedValueOnce([
        {
          id: 'unpinned-new',
          audience: 'guest_broadcast',
          category: 'promo',
          title: 'Promo Baru',
          body: 'Isi promo',
          imageUrl: null,
          targetPath: '/promo',
          isPinned: false,
          orderId: null,
          promotionId: null,
          bannerId: null,
          isRead: false,
          readAt: null,
          expiresAt: '2026-12-03T09:00:00.000Z',
          createdAt: '2026-12-03T08:00:00.000Z',
          updatedAt: '2026-12-03T08:00:00.000Z',
        },
        {
          id: 'pinned-old',
          audience: 'guest_broadcast',
          category: 'info',
          title: 'Info Disematkan',
          body: 'Isi info',
          imageUrl: null,
          targetPath: null,
          isPinned: true,
          orderId: null,
          promotionId: null,
          bannerId: null,
          isRead: false,
          readAt: null,
          expiresAt: null,
          createdAt: '2026-12-01T08:00:00.000Z',
          updatedAt: '2026-12-01T08:00:00.000Z',
        },
      ]);

      let resolvePin!: (val: unknown) => void;
      updateAdminBroadcastApiMock.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolvePin = resolve;
          }),
      );
      deleteAdminBroadcastApiMock.mockResolvedValueOnce({ deleted: true, id: 'pinned-old' });

      const { default: AdminBroadcastsView } = await import(
        '@/views/AdminBroadcastsView.vue'
      );
      const { default: router } = await import('@/router');

      const host = document.createElement('div');
      document.body.appendChild(host);
      const app = createApp(AdminBroadcastsView);
      app.use(pinia);
      app.use(router);
      app.mount(host);
      await flushPromises();

      const titles = Array.from(host.querySelectorAll('article h2')).map((el) =>
        el.textContent?.trim(),
      );
      expect(titles).toEqual(['Info Disematkan', 'Promo Baru']);
      expect(host.textContent).toContain('Kedaluwarsa');

      // Klik Hapus pada item 1 -> membuka BottomSheet konfirmasi (tidak ada Yakin Hapus? inline)
      const deleteButtons = Array.from(host.querySelectorAll('article button')).filter((b) =>
        b.textContent?.includes('Hapus'),
      ) as HTMLButtonElement[];
      deleteButtons[0]?.click();
      await nextTick();
      expect(host.textContent).not.toContain('Yakin Hapus?');
      const sheet = host.querySelector('[data-testid="bottom-sheet-stub"]');
      expect(sheet?.textContent).toContain('Hapus Broadcast?');
      expect(sheet?.textContent).toContain('Info Disematkan');

      const confirmDeleteBtn = Array.from(sheet?.querySelectorAll('button') ?? []).find((b) =>
        b.textContent?.includes('Ya, Hapus'),
      ) as HTMLButtonElement;
      confirmDeleteBtn.click();
      await flushPromises();
      expect(deleteAdminBroadcastApiMock).toHaveBeenCalledWith('pinned-old');
      expect(host.querySelectorAll('article').length).toBe(1);

      // Klik Sematkan pada item tersisa -> tombol Hapus di kartu yang sama harus disabled selama pending
      const pinBtn = Array.from(host.querySelectorAll('article button')).find((b) =>
        b.textContent?.includes('Sematkan'),
      ) as HTMLButtonElement;
      const remainingDeleteBtn = Array.from(host.querySelectorAll('article button')).find((b) =>
        b.textContent?.includes('Hapus'),
      ) as HTMLButtonElement;
      pinBtn.click();
      await nextTick();
      expect(remainingDeleteBtn.disabled).toBe(true);

      resolvePin({
        id: 'unpinned-new',
        audience: 'guest_broadcast',
        category: 'promo',
        title: 'Promo Baru',
        body: 'Isi promo',
        imageUrl: null,
        targetPath: '/promo',
        isPinned: true,
        orderId: null,
        promotionId: null,
        bannerId: null,
        isRead: false,
        readAt: null,
        expiresAt: '2026-12-03T09:00:00.000Z',
        createdAt: '2026-12-03T08:00:00.000Z',
        updatedAt: '2026-12-03T08:00:00.000Z',
      });
      await flushPromises();
      app.unmount();
    });
  });

  describe('4. DatePickerField.vue — WIB Tengah Malam & minValue Clamping', () => {
    it('memakai tanggal WIB untuk Akhir Bulan pada pergantian bulan dan clamp minValue ke 2026-12-10', async () => {
      vi.useFakeTimers();
      // 2026-01-31 18:00 UTC = 2026-02-01 01:00 WIB (Februari WIB!)
      vi.setSystemTime(new Date('2026-01-31T18:00:00.000Z'));

      const { default: DatePickerField } = await import('@/components/DatePickerField.vue');
      const emitted: string[] = [];

      const host = document.createElement('div');
      document.body.appendChild(host);
      const app = createApp({
        render: () =>
          h(DatePickerField, {
            modelValue: '',
            withTime: true,
            defaultTime: '23:59',
            'onUpdate:modelValue': (val: string) => emitted.push(val),
          }),
      });
      app.mount(host);
      await nextTick();

      // Buka picker
      (host.querySelector('button') as HTMLButtonElement).click();
      await nextTick();

      const endOfMonthBtn = Array.from(host.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Akhir Bulan'),
      ) as HTMLButtonElement;
      endOfMonthBtn.click();
      await nextTick();

      const applyBtn = Array.from(host.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Terapkan Tanggal & Jam'),
      ) as HTMLButtonElement;
      applyBtn.click();
      await nextTick();

      expect(emitted.at(-1)).toBe('2026-02-28T23:59');
      app.unmount();

      // Uji clamping minValue
      vi.setSystemTime(new Date('2026-12-03T05:00:00.000Z'));
      const clampedEmitted: string[] = [];
      const host2 = document.createElement('div');
      document.body.appendChild(host2);
      const app2 = createApp({
        render: () =>
          h(DatePickerField, {
            modelValue: '',
            withTime: true,
            defaultTime: '23:59',
            minValue: '2026-12-10',
            'onUpdate:modelValue': (val: string) => clampedEmitted.push(val),
          }),
      });
      app2.mount(host2);
      await nextTick();

      (host2.querySelector('button') as HTMLButtonElement).click();
      await nextTick();

      const todayBtn = Array.from(host2.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Hari Ini'),
      ) as HTMLButtonElement;
      todayBtn.click();
      await nextTick();

      const applyBtn2 = Array.from(host2.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Terapkan Tanggal & Jam'),
      ) as HTMLButtonElement;
      applyBtn2.click();
      await nextTick();

      expect(clampedEmitted.at(-1)).toBe('2026-12-10T23:59');
      app2.unmount();
    });
  });

  describe('5. App.vue — Konfigurasi getSubPageDepth & Transisi Sub-Navigasi', () => {
    it('mengevaluasi /admin/broadcasts/new (depth 2) sebelum /admin/broadcasts (depth 1)', () => {
      const appSource = readFileSync(resolve(process.cwd(), 'src/App.vue'), 'utf8');
      const idxNew = appSource.indexOf("path.startsWith('/admin/broadcasts/new')");
      const idxList = appSource.indexOf("path.startsWith('/admin/broadcasts')");
      const idxSettings = appSource.indexOf("path.startsWith('/admin/settings/')");

      expect(idxNew).toBeGreaterThan(-1);
      expect(idxList).toBeGreaterThan(idxNew);
      expect(idxSettings).toBeGreaterThan(-1);
      expect(appSource).toContain("toDepth > fromDepth");
      expect(appSource).toContain("transitionName.value = 'page-slide-left'");
      expect(appSource).toContain("transitionName.value = 'page-slide-right'");
    });
  });
});
