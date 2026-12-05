<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { ArrowRight, CalendarClock, Coffee, Ticket } from 'lucide-vue-next';
import {
  V2_PROMOS_UPDATED_EVENT,
  fetchPublicBannersFromApi,
  type V2HomeBanner,
} from '@/utils/promoStorage';

interface BannerSlideView {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  to: string;
  ariaLabel: string;
  imageUrl: string | null;
  bgClass: string;
  badgeClass: string;
  ctaClass: string;
  iconBgClass: string;
  iconType: 'ticket' | 'coffee' | 'calendar';
}

function mapThemeStyles(theme: V2HomeBanner['theme']) {
  switch (theme) {
    case 'espresso':
      return {
        bgClass: 'bg-gradient-to-br from-[#2A2018] via-[#382A1F] to-[#1D150F] border-amber-900/40',
        badgeClass: 'bg-amber-300/15 text-amber-200 border-amber-200/25',
        ctaClass: 'bg-amber-300 text-[#2A2018] hover:bg-amber-200',
        iconBgClass: 'bg-[#3F3024]/90 text-amber-200 border-amber-400/20',
      };
    case 'sage':
      return {
        bgClass: 'bg-gradient-to-br from-[#1A4B31] via-[#1E5739] to-[#103320] border-emerald-700/40',
        badgeClass: 'bg-emerald-200/15 text-emerald-100 border-emerald-200/25',
        ctaClass: 'bg-white text-[#1A4B31] hover:bg-emerald-50',
        iconBgClass: 'bg-[#246342]/85 text-emerald-100 border-emerald-300/25',
      };
    default:
      return {
        bgClass: 'bg-gradient-to-br from-[#0F3822] via-[#134329] to-[#092416] border-emerald-800/40',
        badgeClass: 'bg-amber-400/15 text-amber-300 border-amber-300/25',
        ctaClass: 'bg-white text-[#0F3822] hover:bg-emerald-50',
        iconBgClass: 'bg-[#1A4B31]/80 text-amber-300 border-emerald-400/20',
      };
  }
}

function resolveIconType(banner: V2HomeBanner): 'ticket' | 'coffee' | 'calendar' {
  const path = banner.targetPath.toLowerCase();
  if (path.includes('preorder')) return 'calendar';
  if (path.includes('menu')) return 'coffee';
  if (banner.theme === 'espresso') return 'coffee';
  if (banner.theme === 'sage') return 'calendar';
  return 'ticket';
}

const rawBanners = ref<V2HomeBanner[]>([]);

const slides = computed<BannerSlideView[]>(() =>
  rawBanners.value.map((banner) => {
    const styles = mapThemeStyles(banner.theme);
    return {
      id: banner.id,
      badge: banner.badge,
      title: banner.title,
      subtitle: banner.subtitle,
      ctaLabel: banner.ctaText,
      to: banner.targetPath || `/promo/${banner.slug}`,
      ariaLabel: `${banner.badge}: ${banner.title}. ${banner.ctaText}`,
      imageUrl: banner.imageUrl?.trim() || null,
      ...styles,
      iconType: resolveIconType(banner),
    };
  }),
);

const AUTO_ADVANCE_MS = 5000;

const trackRef = ref<HTMLElement | null>(null);
const activeIndex = ref(0);
const isInteracting = ref(false);
const prefersReducedMotion = ref(false);

let autoTimer: ReturnType<typeof setInterval> | null = null;
let scrollRaf: number | null = null;
let motionQuery: MediaQueryList | null = null;

let isFetchingBanners = false;

async function refreshBanners() {
  if (isFetchingBanners) return;
  isFetchingBanners = true;
  try {
    const rows = await fetchPublicBannersFromApi();
    rawBanners.value = rows.filter((b) => b.isActive);
  } catch {
    // Sembunyi rapi bila gagal memuat banner dari server
  } finally {
    isFetchingBanners = false;
  }
}

function updateActiveIndexFromScroll() {
  const track = trackRef.value;
  if (!track || slides.value.length === 0) return;
  const width = track.clientWidth;
  if (width <= 0) return;
  const nextIndex = Math.round(track.scrollLeft / width);
  const clamped = Math.max(0, Math.min(slides.value.length - 1, nextIndex));
  if (clamped !== activeIndex.value) {
    activeIndex.value = clamped;
  }
}

function handleScroll() {
  if (scrollRaf !== null) {
    cancelAnimationFrame(scrollRaf);
  }
  scrollRaf = requestAnimationFrame(() => {
    updateActiveIndexFromScroll();
    scrollRaf = null;
  });
}

function goToSlide(index: number) {
  const track = trackRef.value;
  if (!track || slides.value.length === 0) return;
  const clamped = Math.max(0, Math.min(slides.value.length - 1, index));
  activeIndex.value = clamped;
  track.scrollTo({
    left: clamped * track.clientWidth,
    behavior: prefersReducedMotion.value ? 'auto' : 'smooth',
  });
}

function startAutoAdvance() {
  stopAutoAdvance();
  if (prefersReducedMotion.value || slides.value.length <= 1) return;
  autoTimer = setInterval(() => {
    if (isInteracting.value || document.visibilityState === 'hidden') return;
    if (slides.value.length <= 1) return;
    const next = (activeIndex.value + 1) % slides.value.length;
    goToSlide(next);
  }, AUTO_ADVANCE_MS);
}

function stopAutoAdvance() {
  if (autoTimer !== null) {
    clearInterval(autoTimer);
    autoTimer = null;
  }
}

watch(
  () => slides.value.length,
  (newLen) => {
    if (newLen === 0) {
      activeIndex.value = 0;
      stopAutoAdvance();
      return;
    }
    if (activeIndex.value >= newLen) {
      activeIndex.value = 0;
    }
    startAutoAdvance();
  },
);

function handleInteractionStart() {
  isInteracting.value = true;
}

function handleInteractionEnd() {
  isInteracting.value = false;
}

function handleReducedMotionChange(event: MediaQueryListEvent) {
  prefersReducedMotion.value = event.matches;
  if (event.matches) {
    stopAutoAdvance();
  } else {
    startAutoAdvance();
  }
}

const FOCUS_REFRESH_THROTTLE_MS = 15_000;
let lastBannerRefreshAt = 0;

function handleWindowFocus() {
  if (Date.now() - lastBannerRefreshAt < FOCUS_REFRESH_THROTTLE_MS) return;
  lastBannerRefreshAt = Date.now();
  void refreshBanners();
}

onMounted(() => {
  lastBannerRefreshAt = Date.now();
  void refreshBanners();
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    prefersReducedMotion.value = motionQuery.matches;
    motionQuery.addEventListener('change', handleReducedMotionChange);
  }
  window.addEventListener(V2_PROMOS_UPDATED_EVENT, refreshBanners);
  window.addEventListener('focus', handleWindowFocus);
  startAutoAdvance();
});

onUnmounted(() => {
  stopAutoAdvance();
  if (scrollRaf !== null) {
    cancelAnimationFrame(scrollRaf);
  }
  if (motionQuery) {
    motionQuery.removeEventListener('change', handleReducedMotionChange);
  }
  window.removeEventListener(V2_PROMOS_UPDATED_EVENT, refreshBanners);
  window.removeEventListener('focus', handleWindowFocus);
});
</script>

<template>
  <section
    v-if="slides.length > 0"
    aria-roledescription="carousel"
    aria-label="Sorotan Promo dan Layanan Sangray"
    @mouseenter="handleInteractionStart"
    @mouseleave="handleInteractionEnd"
    @touchstart.passive="handleInteractionStart"
    @touchend.passive="handleInteractionEnd"
    @touchcancel.passive="handleInteractionEnd"
    @pointerdown="handleInteractionStart"
    @pointerup="handleInteractionEnd"
  >
    <!-- Track Carousel Horizontal dengan CSS Scroll Snap -->
    <div
      ref="trackRef"
      @scroll.passive="handleScroll"
      class="flex overflow-x-auto snap-x snap-mandatory no-scrollbar rounded-2xl shadow-sm"
    >
      <RouterLink
        v-for="slide in slides"
        :key="slide.id"
        :to="slide.to"
        :aria-label="slide.ariaLabel"
        class="banner-slide w-full shrink-0 snap-center relative overflow-hidden rounded-2xl border p-4 h-[144px] flex items-center justify-between gap-3 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-2"
        :class="slide.bgClass"
      >
        <!-- Gambar Latar Banner dari Admin (jika ada) -->
        <template v-if="slide.imageUrl">
          <img
            :src="slide.imageUrl"
            :alt="slide.title"
            width="400"
            height="144"
            loading="lazy"
            class="absolute inset-0 h-full w-full object-cover pointer-events-none"
          />
          <div
            aria-hidden="true"
            class="absolute inset-0 bg-gradient-to-r from-black/75 via-black/50 to-black/25 pointer-events-none"
          />
        </template>

        <!-- Ornamen Geometris Halus -->
        <div
          aria-hidden="true"
          class="absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/[0.06] pointer-events-none"
        />
        <div
          aria-hidden="true"
          class="absolute right-10 -bottom-12 h-24 w-24 rounded-full border border-white/10 pointer-events-none"
        />

        <!-- Konten Kiri -->
        <div class="relative z-10 min-w-0 flex-1 flex flex-col justify-between h-full">
          <div>
            <span
              class="inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wide"
              :class="slide.badgeClass"
            >
              {{ slide.badge }}
            </span>
            <h2 class="mt-1.5 text-[15px] font-black leading-snug tracking-tight text-white truncate">
              {{ slide.title }}
            </h2>
            <p class="mt-0.5 text-[11px] leading-snug text-white/80 line-clamp-2">
              {{ slide.subtitle }}
            </p>
          </div>

          <div class="mt-1.5">
            <span
              class="banner-cta inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-extrabold shadow-xs"
              :class="slide.ctaClass"
            >
              <span>{{ slide.ctaLabel }}</span>
              <ArrowRight class="h-3 w-3" />
            </span>
          </div>
        </div>

        <!-- Ikon Ornamen Kanan (hanya tampil bila tidak ada foto banner) -->
        <div
          v-if="!slide.imageUrl"
          aria-hidden="true"
          class="relative z-10 h-14 w-14 rounded-2xl border flex items-center justify-center shrink-0 shadow-inner"
          :class="slide.iconBgClass"
        >
          <Ticket v-if="slide.iconType === 'ticket'" class="h-7 w-7" />
          <Coffee v-else-if="slide.iconType === 'coffee'" class="h-7 w-7" />
          <CalendarClock v-else class="h-7 w-7" />
        </div>
      </RouterLink>
    </div>

    <!-- Dot Indicator -->
    <div
      v-if="slides.length > 1"
      class="mt-2 flex items-center justify-center gap-1"
      role="tablist"
      aria-label="Pilih slide banner"
    >
      <button
        v-for="(slide, index) in slides"
        :key="slide.id"
        type="button"
        role="tab"
        :aria-selected="activeIndex === index"
        :aria-label="`Tampilkan banner ${index + 1}: ${slide.badge}`"
        @click="goToSlide(index)"
        class="p-1.5 flex items-center justify-center cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <span
          class="banner-dot block h-1.5 rounded-full"
          :class="activeIndex === index ? 'w-5 bg-[#0F3822]' : 'w-1.5 bg-gray-300'"
        />
      </button>
    </div>
  </section>
</template>

<style scoped>
.banner-slide {
  transition: transform 180ms cubic-bezier(0.16, 1, 0.3, 1);
}

.banner-slide:active {
  transform: scale(0.99);
}

.banner-cta {
  transition: background-color 150ms ease, transform 150ms cubic-bezier(0.16, 1, 0.3, 1);
}

.banner-dot {
  transition: width 200ms cubic-bezier(0.16, 1, 0.3, 1), background-color 200ms ease;
}

@media (prefers-reduced-motion: reduce) {
  .banner-slide,
  .banner-cta,
  .banner-dot {
    transition: none;
  }

  .banner-slide:active {
    transform: none;
  }
}
</style>
