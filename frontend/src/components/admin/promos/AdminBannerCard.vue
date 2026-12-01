<script setup lang="ts">
import {
  ArrowRight,
  Calendar,
  Coffee,
  ExternalLink,
  Pencil,
  Tag,
  Trash2,
} from 'lucide-vue-next';
import {
  formatBannerScheduleBadge,
  getBannerThemeMeta,
} from '@/composables/useAdminBanners';
import type { V2HomeBanner } from '@/utils/promoStorage';

defineProps<{
  banner: V2HomeBanner;
  isToggling: boolean;
}>();

const emit = defineEmits<{
  (e: 'toggle-active', banner: V2HomeBanner): void;
  (e: 'edit', banner: V2HomeBanner): void;
  (e: 'delete', banner: V2HomeBanner): void;
}>();
</script>

<template>
  <article
    :class="[
      'bg-white rounded-3xl border border-gray-100 shadow-sm p-4 space-y-3 transition-opacity duration-150',
      banner.isActive ? 'opacity-100' : 'opacity-70',
    ]"
  >
    <!-- Mini Visual Preview -->
    <div
      class="rounded-2xl border p-3.5 text-white relative overflow-hidden"
      :class="getBannerThemeMeta(banner.theme).bgClass"
    >
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0 flex-1">
          <span
            class="inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wide"
            :class="getBannerThemeMeta(banner.theme).badgeClass"
          >
            {{ banner.badge }}
          </span>
          <h2 class="mt-1.5 text-sm font-black leading-snug text-white truncate">
            {{ banner.title }}
          </h2>
          <p v-if="banner.subtitle" class="mt-0.5 text-[11px] text-white/80 line-clamp-2">
            {{ banner.subtitle }}
          </p>
        </div>
        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/15 text-white/90 tabular-nums shrink-0">
          #{{ banner.sortOrder }}
        </span>
      </div>

      <div class="mt-2.5 flex items-center justify-between gap-2">
        <span
          class="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold"
          :class="getBannerThemeMeta(banner.theme).ctaClass"
        >
          <span>{{ banner.ctaText }}</span>
          <ArrowRight class="w-3 h-3" />
        </span>
        <span class="text-[10px] font-mono text-white/75 truncate">
          {{ banner.targetPath }}
        </span>
      </div>
    </div>

    <!-- Metadata & Toggle -->
    <div class="flex items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-1.5 min-w-0">
        <span class="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#F7FAF8] text-gray-700 border border-gray-200/80">
          <ExternalLink class="w-3 h-3 text-gray-500 shrink-0" />
          <span class="font-mono truncate max-w-[140px]">{{ banner.targetPath }}</span>
        </span>
        <span
          v-if="banner.promoCode"
          class="inline-flex items-center gap-1 text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/70"
        >
          <Tag class="w-3 h-3 shrink-0" />
          <span>{{ banner.promoCode }}</span>
        </span>
        <span
          v-if="formatBannerScheduleBadge(banner.startsAt, banner.endsAt)"
          class="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200/70 tabular-nums"
        >
          <Calendar class="w-3 h-3 shrink-0" />
          <span>{{ formatBannerScheduleBadge(banner.startsAt, banner.endsAt) }}</span>
        </span>
        <span
          v-if="(banner.productIds?.length ?? 0) > 0"
          class="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#F7FAF8] text-[#0F3822] border border-emerald-200/70 tabular-nums"
        >
          <Coffee class="w-3 h-3 shrink-0" />
          <span>{{ banner.productIds?.length }} produk</span>
        </span>
        <span
          v-if="(banner.promotionIds?.length ?? 0) > 0"
          class="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#F7FAF8] text-[#0F3822] border border-emerald-200/70 tabular-nums"
        >
          <Tag class="w-3 h-3 shrink-0" />
          <span>{{ banner.promotionIds?.length }} promo</span>
        </span>
      </div>

      <button
        type="button"
        role="switch"
        :disabled="isToggling"
        :aria-checked="banner.isActive"
        :aria-label="banner.isActive ? `Nonaktifkan banner ${banner.title}` : `Aktifkan banner ${banner.title}`"
        @click="emit('toggle-active', banner)"
        :class="[
          'w-11 h-6 rounded-full p-0.5 transition-colors duration-150 shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1',
          banner.isActive ? 'bg-[#0F3822]' : 'bg-gray-300',
        ]"
      >
        <span
          :class="[
            'block w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-150',
            banner.isActive ? 'translate-x-5' : 'translate-x-0',
          ]"
        />
      </button>
    </div>

    <!-- Footer Actions -->
    <div class="flex items-center justify-between gap-2 pt-0.5 border-t border-gray-100">
      <span
        :class="[
          'text-[11px] font-bold',
          banner.isActive ? 'text-emerald-700' : 'text-gray-400',
        ]"
      >
        {{ banner.isActive ? 'Tampil di Beranda' : 'Disembunyikan' }}
      </span>
      <div class="flex items-center gap-2">
        <button
          type="button"
          @click="emit('edit', banner)"
          class="px-3 py-1.5 rounded-xl bg-[#F7FAF8] border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-100 flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <Pencil class="w-3.5 h-3.5" />
          <span>Edit</span>
        </button>
        <button
          type="button"
          @click="emit('delete', banner)"
          :aria-label="`Hapus banner ${banner.title}`"
          class="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200/70 text-xs font-bold text-rose-700 hover:bg-rose-100 flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
        >
          <Trash2 class="w-3.5 h-3.5" />
          <span>Hapus</span>
        </button>
      </div>
    </div>
  </article>
</template>
