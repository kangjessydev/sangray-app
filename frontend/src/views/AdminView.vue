<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  AlertCircle,
  Eye,
  EyeOff,
  LayoutDashboard,
  LogIn,
  RefreshCw,
  Star,
  TrendingDown,
  TrendingUp,
} from 'lucide-vue-next';
import StaffPageHeader from '@/components/StaffPageHeader.vue';
import { formatRupiah } from '@/api/client';
import { subscribeAdminOrderStream } from '@/composables/useAdminOrderStream';
import { useAuthStore } from '@/stores/auth';
import {
  fetchAdminAnalyticsOverview,
  type AdminAnalyticsOverview,
  type AnalyticsRange,
} from '@/utils/analyticsApi';
import {
  BASELINE_RATING,
  fetchAdminRatingSummaryFromApi,
  MIN_REAL_REVIEWS,
  type V2RatingSummary,
} from '@/utils/orderReviewStorage';
import DashboardTopMenuStrip from '@/components/admin/dashboard/DashboardTopMenuStrip.vue';
import DashboardRevenueChart from '@/components/admin/dashboard/DashboardRevenueChart.vue';
import DashboardCompositionDonuts from '@/components/admin/dashboard/DashboardCompositionDonuts.vue';
import DashboardTablesSection from '@/components/admin/dashboard/DashboardTablesSection.vue';

const router = useRouter();
const authStore = useAuthStore();

const RANGE_OPTIONS: Array<{ value: AnalyticsRange; label: string }> = [
  { value: 'today', label: 'Hari Ini' },
  { value: '7d', label: '7 Hari' },
  { value: '30d', label: '30 Hari' },
];

const selectedRange = ref<AnalyticsRange>('7d');
const isLoading = ref(false);
const fetchError = ref<string | null>(null);
const showRevenue = ref(true);

const displayRevenue = computed(() =>
  showRevenue.value ? formatRupiah(overview.value.kpi.totalRevenue) : 'Rp •••••••',
);
const displayPreviousRevenue = computed(() =>
  showRevenue.value ? formatRupiah(overview.value.kpi.previousRevenue) : 'Rp •••••••',
);

const overview = ref<AdminAnalyticsOverview>({
  range: '7d',
  periodStart: '',
  periodEnd: '',
  kpi: {
    totalRevenue: '0',
    previousRevenue: '0',
    revenueGrowthPct: 0,
    totalOrders: 0,
    completedOrders: 0,
    activeOrders: 0,
    cancelledOrders: 0,
    averageOrderValue: '0',
    availableMenuCount: 0,
    activePromoCount: 0,
  },
  revenueSeries: [],
  paymentBreakdown: [],
  fulfillmentBreakdown: [],
  topProducts: [],
  recentOrders: [],
});

const ratingSummary = ref<V2RatingSummary>({
  displayRating: BASELINE_RATING,
  realAverage: 0,
  realReviewCount: 0,
  minRealReviews: MIN_REAL_REVIEWS,
  baselineRating: BASELINE_RATING,
  isUsingRealOnly: false,
});

const staffName = computed(
  () => authStore.user?.fullName || authStore.user?.name || 'Admin Sangray',
);
const staffRole = computed(() => authStore.user?.role || 'owner');

const growthBadge = computed(() => {
  const pct = overview.value.kpi.revenueGrowthPct;
  if (pct === null) {
    return { text: 'Baru', cls: 'bg-emerald-50 text-emerald-700', up: true };
  }
  if (pct > 0) {
    return { text: `+${pct}%`, cls: 'bg-emerald-50 text-emerald-700', up: true };
  }
  if (pct < 0) {
    return { text: `${pct}%`, cls: 'bg-rose-50 text-rose-700', up: false };
  }
  return { text: '0%', cls: 'bg-gray-100 text-gray-600', up: null };
});

let fetchSeq = 0;

async function fetchDashboard(range = selectedRange.value) {
  if (!authStore.isAuthenticated) return;
  const currentSeq = ++fetchSeq;
  isLoading.value = true;
  fetchError.value = null;

  try {
    const [analyticsRes, ratingRes] = await Promise.allSettled([
      fetchAdminAnalyticsOverview(range),
      fetchAdminRatingSummaryFromApi(),
    ]);
    if (currentSeq !== fetchSeq) return;

    if (analyticsRes.status === 'fulfilled') {
      overview.value = analyticsRes.value;
    } else {
      fetchError.value =
        analyticsRes.reason instanceof Error
          ? analyticsRes.reason.message
          : 'Gagal memuat laporan overview dari server.';
    }

    if (ratingRes.status === 'fulfilled') {
      ratingSummary.value = ratingRes.value;
    } else {
      console.warn('[AdminView] Gagal memuat ringkasan ulasan:', ratingRes.reason);
    }
  } finally {
    if (currentSeq === fetchSeq) {
      isLoading.value = false;
    }
  }
}

function selectRange(next: AnalyticsRange) {
  if (selectedRange.value === next) return;
  selectedRange.value = next;
  void fetchDashboard(next);
}

let unsubscribeAdminStream: (() => void) | null = null;
let streamDebounceTimer: ReturnType<typeof setTimeout> | null = null;

function handleWindowFocus() {
  if (!isLoading.value) {
    void fetchDashboard();
  }
}

function handleVisibilityChange() {
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
    handleWindowFocus();
  }
}

onMounted(() => {
  if (authStore.isAuthenticated) {
    void fetchDashboard();
    unsubscribeAdminStream = subscribeAdminOrderStream(() => {
      if (streamDebounceTimer !== null) {
        clearTimeout(streamDebounceTimer);
      }
      streamDebounceTimer = setTimeout(() => {
        streamDebounceTimer = null;
        if (!isLoading.value && authStore.isAuthenticated) {
          void fetchDashboard();
        }
      }, 500);
    });
    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }
});

onUnmounted(() => {
  if (streamDebounceTimer !== null) {
    clearTimeout(streamDebounceTimer);
    streamDebounceTimer = null;
  }
  unsubscribeAdminStream?.();
  unsubscribeAdminStream = null;
  window.removeEventListener('focus', handleWindowFocus);
  document.removeEventListener('visibilitychange', handleVisibilityChange);
});
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900">
    <!-- Belum Login -->
    <div
      v-if="!authStore.isAuthenticated"
      class="min-h-[80vh] flex flex-col items-center justify-center px-6 text-center"
    >
      <div
        class="w-16 h-16 rounded-3xl bg-[#0F3822] text-white flex items-center justify-center shadow-lg mb-5"
      >
        <LogIn class="w-8 h-8" aria-hidden="true" />
      </div>
      <h1 class="text-xl font-bold text-gray-900">Akses Khusus Staf</h1>
      <p class="text-sm text-gray-600 mt-1.5 max-w-xs">
        Silakan masuk menggunakan akun owner untuk melihat laporan &amp; overview bisnis.
      </p>
      <RouterLink
        to="/login"
        class="mt-6 h-11 px-6 rounded-full bg-[#0F3822] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#0b2a19] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F3822]"
      >
        Masuk ke Panel Staf
      </RouterLink>
    </div>

    <template v-else>
      <!-- Header Seragam Sangray -->
      <StaffPageHeader
        title="Sangray Admin"
        :subtitle="`${staffName} • ${staffRole}`"
      >
        <template #icon>
          <LayoutDashboard class="h-5 w-5" aria-hidden="true" />
        </template>
        <template #actions>
          <button
            type="button"
            aria-label="Muat ulang laporan"
            :disabled="isLoading"
            @click="fetchDashboard()"
            class="h-9 w-9 rounded-full bg-white border border-[#DFE7E1] text-gray-700 flex items-center justify-center shadow-2xs hover:bg-[#E5ECE7] active:scale-95 transition-[background-color,transform] duration-150 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            <RefreshCw :class="['w-4 h-4', isLoading ? 'animate-spin' : '']" aria-hidden="true" />
          </button>
        </template>
      </StaffPageHeader>

      <main class="px-4 pt-4 pb-28 space-y-4">
        <!-- 1. Top App Icon Strip (4 Ikon Ringkas ala GoBiz / GrabMerchant) -->
        <DashboardTopMenuStrip
          :active-orders-count="overview.kpi.activeOrders"
          :available-menu-count="overview.kpi.availableMenuCount"
          :active-promo-count="overview.kpi.activePromoCount"
          @open-broadcast="router.push('/admin/broadcasts')"
        />

        <!-- 2. Filter Periode Laporan -->
        <section aria-label="Filter periode laporan" class="flex items-center justify-between gap-2">
          <h2 class="text-xs font-black uppercase tracking-wider text-gray-500 px-1">
            Ringkasan Bisnis
          </h2>
          <div
            role="tablist"
            aria-label="Pilih periode laporan"
            class="inline-flex p-1 rounded-full bg-[#E8ECE9]"
          >
            <button
              v-for="opt in RANGE_OPTIONS"
              :key="opt.value"
              type="button"
              role="tab"
              :aria-selected="selectedRange === opt.value"
              @click="selectRange(opt.value)"
              class="h-9 px-3 rounded-full text-[11px] font-extrabold transition-[background-color,color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
              :class="
                selectedRange === opt.value
                  ? 'bg-white text-gray-900 shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              "
            >
              {{ opt.label }}
            </button>
          </div>
        </section>

        <!-- Error Banner -->
        <div
          v-if="fetchError"
          class="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5"
        >
          <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <p class="leading-relaxed">{{ fetchError }}</p>
        </div>

        <!-- 3. Grid 4 Kartu KPI -->
        <section aria-label="Indikator utama bisnis" class="grid grid-cols-2 gap-3">
          <!-- Omzet -->
          <div class="col-span-2 bg-[#0F3822] text-white rounded-3xl p-4 shadow-sm">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5">
                <span class="text-[11px] font-semibold text-emerald-100/90">
                  Total Omzet (Selesai)
                </span>
                <button
                  type="button"
                  class="p-1 rounded-full text-emerald-100/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  :aria-label="showRevenue ? 'Sembunyikan omzet' : 'Tampilkan omzet'"
                  @click="showRevenue = !showRevenue"
                >
                  <Eye v-if="showRevenue" class="h-3.5 w-3.5" aria-hidden="true" />
                  <EyeOff v-else class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <span
                class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black tabular-nums"
                :class="growthBadge.cls"
              >
                <TrendingUp v-if="growthBadge.up === true" class="h-3 w-3" aria-hidden="true" />
                <TrendingDown v-else-if="growthBadge.up === false" class="h-3 w-3" aria-hidden="true" />
                <span>{{ growthBadge.text }}</span>
              </span>
            </div>
            <p class="mt-1.5 text-2xl font-black tracking-tight tabular-nums">
              {{ displayRevenue }}
            </p>
            <p class="mt-1 text-[11px] text-emerald-100/75 tabular-nums">
              Periode sebelumnya: {{ displayPreviousRevenue }}
            </p>
          </div>

          <!-- Total Pesanan -->
          <div class="bg-white rounded-3xl border border-gray-100 shadow-2xs p-3.5 space-y-1">
            <p class="text-[11px] font-semibold text-gray-500">Total Pesanan</p>
            <p class="text-xl font-black text-gray-900 tabular-nums">
              {{ overview.kpi.totalOrders }}
            </p>
            <p class="text-[10px] font-semibold text-gray-500 tabular-nums">
              {{ overview.kpi.activeOrders }} aktif • {{ overview.kpi.completedOrders }} selesai •
              {{ overview.kpi.cancelledOrders }} batal
            </p>
          </div>

          <!-- Rata-rata Order (AOV) -->
          <div class="bg-white rounded-3xl border border-gray-100 shadow-2xs p-3.5 space-y-1">
            <p class="text-[11px] font-semibold text-gray-500">Rata-rata Order</p>
            <p class="text-lg font-black text-[#0F3822] tabular-nums truncate">
              {{ formatRupiah(overview.kpi.averageOrderValue) }}
            </p>
            <div class="flex items-center gap-1 text-[10px] font-bold text-amber-700 tabular-nums">
              <Star class="h-3 w-3 fill-amber-400 text-amber-400 shrink-0" aria-hidden="true" />
              <template v-if="ratingSummary.realReviewCount > 0">
                <span>{{ ratingSummary.displayRating.toFixed(1) }}</span>
                <span class="text-gray-600 font-medium">
                  ({{ ratingSummary.realReviewCount }} ulasan)
                </span>
              </template>
              <span v-else class="text-gray-600 font-medium">
                Belum ada ulasan
              </span>
            </div>
          </div>
        </section>

        <!-- 4. Grafik Tren Omzet -->
        <DashboardRevenueChart
          :range="selectedRange"
          :series="overview.revenueSeries"
          :loading="isLoading"
        />

        <!-- 5. Diagram Donut Komposisi -->
        <DashboardCompositionDonuts
          :payment-breakdown="overview.paymentBreakdown"
          :fulfillment-breakdown="overview.fulfillmentBreakdown"
        />

        <!-- 6. Tabel Menu Terlaris & Aktivitas Pesanan Terbaru -->
        <DashboardTablesSection
          :top-products="overview.topProducts"
          :recent-orders="overview.recentOrders"
        />
      </main>
    </template>
  </div>
</template>
