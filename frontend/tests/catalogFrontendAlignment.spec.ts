import { createApp, defineComponent, nextTick } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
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
  ApiError: class ApiError extends Error {
    statusCode: number;
    constructor(message: string, statusCode = 500) {
      super(message);
      this.statusCode = statusCode;
    }
  },
  formatRupiah: (val: unknown) => `Rp ${Number(val ?? 0)}`,
  request: requestMock,
  registerUnauthorizedHandler: vi.fn(),
}));

const catalogApiSpyState = vi.hoisted(() => ({
  fetchPublicCatalog: vi.fn(),
  fetchPublicProductBySlug: vi.fn(),
  fetchAdminProducts: vi.fn(),
  fetchAdminProductCount: vi.fn(),
  fetchAdminCategories: vi.fn(),
}));

vi.mock('@/utils/catalogApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/catalogApi')>();
  const actualAny = actual as Record<string, unknown>;

  return {
    ...actual,
    fetchPublicCatalog: (...args: Parameters<typeof actual.fetchPublicCatalog>) => {
      catalogApiSpyState.fetchPublicCatalog(...args);
      return actual.fetchPublicCatalog(...args);
    },
    fetchPublicProductBySlug: (...args: Parameters<typeof actual.fetchPublicProductBySlug>) => {
      catalogApiSpyState.fetchPublicProductBySlug(...args);
      return actual.fetchPublicProductBySlug(...args);
    },
    fetchAdminProducts: (...args: Parameters<typeof actual.fetchAdminProducts>) => {
      catalogApiSpyState.fetchAdminProducts(...args);
      return actual.fetchAdminProducts(...args);
    },
    fetchAdminCategories: (...args: Parameters<typeof actual.fetchAdminCategories>) => {
      catalogApiSpyState.fetchAdminCategories(...args);
      return actual.fetchAdminCategories(...args);
    },
    ...(typeof actualAny.fetchAdminProductCount === 'function'
      ? {
          fetchAdminProductCount: (...args: unknown[]) => {
            catalogApiSpyState.fetchAdminProductCount(...args);
            return (actualAny.fetchAdminProductCount as (...a: unknown[]) => unknown)(...args);
          },
        }
      : {}),
  };
});

async function flushPromises(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await nextTick();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function makeBaseApiProduct(overrides: Record<string, unknown> = {}) {
  return {
    id: 'prod-1',
    categoryId: 'cat-1',
    poBatchId: null,
    name: 'Kopi Tubruk',
    slug: 'kopi-tubruk',
    description: 'Kopi tubruk klasik',
    imagePath: '/images/kopi-tubruk.jpg',
    price: 18000,
    originalPrice: null,
    badge: null,
    tag: null,
    prepTime: '5 menit',
    nutritionNote: null,
    isAvailable: true,
    isActive: true,
    isPreorder: false,
    preorderLeadDays: 1,
    preorderNote: null,
    sortOrder: 1,
    variants: [],
    addonGroups: [],
    ...overrides,
  };
}

describe('Fase 3B Batch 3B-3A — Frontend Catalog Alignment (Adversarial)', () => {
  let pinia: ReturnType<typeof createPinia>;

  beforeEach(() => {
    storageMap.clear();
    vi.clearAllMocks();
    pinia = createPinia();
    setActivePinia(pinia);
  });

  describe('[INS-3B-02] Mapping isBestSeller di catalogApi.ts', () => {
    it('mapApiProduct() memetakan row.isBestSeller eksplisit (true -> true, false -> false)', async () => {
      const { mapApiProduct } = await import('@/utils/catalogApi');

      const trueProduct = mapApiProduct(
        makeBaseApiProduct({ isBestSeller: true, badge: null }) as never,
      ) as unknown as Record<string, unknown>;
      expect(trueProduct.isBestSeller).toBe(true);

      const falseProduct = mapApiProduct(
        makeBaseApiProduct({ isBestSeller: false, badge: 'Best Seller' }) as never,
      ) as unknown as Record<string, unknown>;
      expect(falseProduct.isBestSeller).toBe(false);
    });

    it('jika row.isBestSeller undefined, mapApiProduct() menurunkan true untuk badge Best Seller / Menu Terlaris (case-insensitive) dan false untuk badge lain atau null', async () => {
      const { mapApiProduct } = await import('@/utils/catalogApi');

      const p1 = mapApiProduct(
        makeBaseApiProduct({ badge: 'Best Seller' }) as never,
      ) as unknown as Record<string, unknown>;
      expect(p1.isBestSeller).toBe(true);

      const p2 = mapApiProduct(
        makeBaseApiProduct({ badge: 'best seller' }) as never,
      ) as unknown as Record<string, unknown>;
      expect(p2.isBestSeller).toBe(true);

      const p3 = mapApiProduct(
        makeBaseApiProduct({ badge: 'Menu Terlaris' }) as never,
      ) as unknown as Record<string, unknown>;
      expect(p3.isBestSeller).toBe(true);

      const p4 = mapApiProduct(
        makeBaseApiProduct({ badge: 'MENU TERLARIS' }) as never,
      ) as unknown as Record<string, unknown>;
      expect(p4.isBestSeller).toBe(true);

      const pOther = mapApiProduct(
        makeBaseApiProduct({ badge: 'Baru' }) as never,
      ) as unknown as Record<string, unknown>;
      expect(pOther.isBestSeller).toBe(false);

      const pNull = mapApiProduct(
        makeBaseApiProduct({ badge: null }) as never,
      ) as unknown as Record<string, unknown>;
      expect(pNull.isBestSeller).toBe(false);
    });
  });

  describe('[INS-3B-03] Anti Over-Fetching di useProductDetail.ts & fetchPublicProductBySlug()', () => {
    it('fetchPublicProductBySlug("kopi-tubruk") mempertahankan properti category: { id, name, slug } dari response API', async () => {
      const { fetchPublicProductBySlug } = await import('@/utils/catalogApi');

      requestMock.mockResolvedValueOnce(
        makeBaseApiProduct({
          id: 'prod-kopi-1',
          slug: 'kopi-tubruk',
          categoryId: 'cat-kopi-1',
          category: {
            id: 'cat-kopi-1',
            name: 'Kopi',
            slug: 'kopi',
          },
        }),
      );

      const result = (await fetchPublicProductBySlug('kopi-tubruk')) as unknown as Record<
        string,
        unknown
      >;

      expect(requestMock).toHaveBeenCalledWith('/catalog/kopi-tubruk');
      expect(result.category).toEqual({
        id: 'cat-kopi-1',
        name: 'Kopi',
        slug: 'kopi',
      });
    });

    it('useProductDetail().loadProductBySlug() mengisi currentCategory langsung dari product.category dan TIDAK memanggil fetchPublicCatalog', async () => {
      const { default: router } = await import('@/router');
      const { useProductDetail } = await import('@/composables/useProductDetail');

      requestMock.mockImplementation(async (url: string) => {
        if (url === '/catalog/kopi-tubruk') {
          return makeBaseApiProduct({
            id: 'prod-kopi-1',
            slug: 'kopi-tubruk',
            categoryId: 'cat-kopi-1',
            category: {
              id: 'cat-kopi-1',
              name: 'Kopi',
              slug: 'kopi',
            },
          });
        }
        return { categories: [], items: [], meta: { page: 1, limit: 100, total: 0, totalPages: 1 } };
      });

      await router.push('/menu/kopi-tubruk');
      await router.isReady();

      let detailApi!: ReturnType<typeof useProductDetail>;
      const Harness = defineComponent({
        setup() {
          detailApi = useProductDetail();
          return {};
        },
        template: '<div />',
      });

      const container = document.createElement('div');
      document.body.appendChild(container);
      const app = createApp(Harness);
      app.use(pinia);
      app.use(router);
      app.mount(container);

      try {
        await detailApi.loadProductBySlug();
        await flushPromises();

        expect(detailApi.currentCategory.value).toMatchObject({
          id: 'cat-kopi-1',
          name: 'Kopi',
          slug: 'kopi',
        });
        expect(catalogApiSpyState.fetchPublicCatalog).not.toHaveBeenCalled();
      } finally {
        app.unmount();
        container.remove();
      }
    });
  });

  describe('[INS-3B-04] & [INS-3B-05] AdminProductFormView.vue & fetchAdminProductCount()', () => {
    it('fetchAdminProductCount() memanggil GET /admin/catalog/products?page=1&limit=1&includeInactive=true dan mengembalikan meta.total', async () => {
      const catalogApi = (await import('@/utils/catalogApi')) as Record<string, unknown>;
      expect(typeof catalogApi.fetchAdminProductCount).toBe('function');

      const fetchAdminProductCount = catalogApi.fetchAdminProductCount as () => Promise<number>;
      requestMock.mockResolvedValueOnce({
        items: [],
        meta: { page: 1, limit: 1, total: 17, totalPages: 17 },
      });

      const total = await fetchAdminProductCount();
      expect(requestMock).toHaveBeenCalledWith(
        '/admin/catalog/products?page=1&limit=1&includeInactive=true',
      );
      expect(total).toBe(17);
    });

    it('AdminProductFormView.vue pada mode create (/admin/products/new) memanggil fetchAdminProductCount (BUKAN fetchAdminProducts) dan tidak memanggil /admin/preorder/batches', async () => {
      const { useAuthStore } = await import('@/stores/auth');
      const { default: router } = await import('@/router');
      const { default: AdminProductFormView } = await import('@/views/AdminProductFormView.vue');

      const authStore = useAuthStore();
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

      requestMock.mockImplementation(async (url: string) => {
        if (url === '/admin/catalog/categories') {
          return [
            {
              id: 'cat-1',
              name: 'Kopi',
              slug: 'kopi',
              sortOrder: 1,
              isActive: true,
            },
          ];
        }
        if (url.startsWith('/admin/catalog/products')) {
          return {
            items: [],
            meta: { page: 1, limit: 1, total: 17, totalPages: 17 },
          };
        }
        return [];
      });

      await router.push('/admin/products/new');
      await router.isReady();

      const container = document.createElement('div');
      document.body.appendChild(container);
      const app = createApp(AdminProductFormView);
      app.use(pinia);
      app.use(router);
      app.mount(container);

      try {
        await flushPromises();

        expect(catalogApiSpyState.fetchAdminProducts).not.toHaveBeenCalled();
        expect(catalogApiSpyState.fetchAdminProductCount).toHaveBeenCalledTimes(1);
        const poCalls = requestMock.mock.calls.filter(([url]) =>
          String(url).includes('/admin/preorder/batches'),
        );
        expect(poCalls.length).toBe(0);
      } finally {
        app.unmount();
        container.remove();
      }
    });
  });
});
