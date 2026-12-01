<script setup lang="ts">
import {
  Calendar,
  Layers,
  Pencil,
  Sparkles,
  Trash2,
  Truck,
  Wallet,
} from 'lucide-vue-next';
import { isPromoExpired, type V2PromoRule } from '@/utils/promoStorage';
import {
  formatDiscountSummary,
  formatRp,
  formatTargetSummary,
  formatValidUntilLabel,
  promoTypeBadgeClass,
  promoTypeLabel,
} from '@/composables/useAdminPromos';

defineProps<{
  promo: V2PromoRule;
  isToggling: boolean;
}>();

const emit = defineEmits<{
  (e: 'toggle-active', promo: V2PromoRule): void;
  (e: 'edit', promo: V2PromoRule): void;
  (e: 'delete', promo: V2PromoRule): void;
}>();
</script>

<template>
  <article
    :class="[
      'bg-white rounded-3xl border border-gray-100 shadow-sm p-4 space-y-3 transition-opacity duration-150',
      promo.isActive ? 'opacity-100' : 'opacity-75',
    ]"
  >
    <!-- Baris Atas: Kode, Badge, Switch -->
    <div class="flex items-start justify-between gap-2">
      <div class="flex flex-wrap items-center gap-1.5 min-w-0">
        <span class="font-mono font-black text-xs tracking-wider px-2.5 py-1 rounded-xl bg-[#F7FAF8] text-[#0F3822] border border-emerald-900/10">
          {{ promo.code }}
        </span>
        <span
          :class="[
            'text-[11px] font-bold px-2 py-0.5 rounded-full border',
            promoTypeBadgeClass(promo.promoType),
          ]"
        >
          {{ promoTypeLabel(promo.promoType) }}
        </span>
        <span
          :class="[
            'text-[11px] font-bold px-2 py-0.5 rounded-full border flex items-center gap-1',
            promo.isStackable
              ? 'bg-emerald-50/70 text-emerald-700 border-emerald-200/70'
              : 'bg-gray-100 text-gray-700 border-gray-200',
          ]"
        >
          <Layers class="w-3 h-3" />
          <span>{{ promo.isStackable ? 'Boleh Digabung' : 'Eksklusif' }}</span>
        </span>
      </div>

      <button
        type="button"
        role="switch"
        :disabled="isToggling"
        :aria-checked="promo.isActive"
        :aria-label="promo.isActive ? `Nonaktifkan promo ${promo.code}` : `Aktifkan promo ${promo.code}`"
        @click="emit('toggle-active', promo)"
        :class="[
          'w-11 h-6 rounded-full p-0.5 transition-colors duration-150 shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1',
          promo.isActive ? 'bg-[#0F3822]' : 'bg-gray-300',
        ]"
      >
        <span
          :class="[
            'block w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-150',
            promo.isActive ? 'translate-x-5' : 'translate-x-0',
          ]"
        />
      </button>
    </div>

    <!-- Judul & Deskripsi -->
    <div class="space-y-1">
      <h2 class="text-sm font-extrabold text-gray-900 leading-snug">{{ promo.title }}</h2>
      <p v-if="promo.description" class="text-xs text-gray-500 leading-relaxed">
        {{ promo.description }}
      </p>
    </div>

    <!-- Rincian Nilai Potongan & Min Belanja -->
    <div class="bg-[#F7FAF8] rounded-2xl p-3 grid grid-cols-2 gap-2.5 border border-gray-100">
      <div>
        <p class="text-[10px] font-bold uppercase tracking-wider text-gray-400">Potongan</p>
        <p class="text-xs font-extrabold text-[#0F3822] tabular-nums mt-0.5">
          {{ formatDiscountSummary(promo) }}
        </p>
      </div>
      <div>
        <p class="text-[10px] font-bold uppercase tracking-wider text-gray-400">Min. Belanja</p>
        <p class="text-xs font-bold text-gray-800 tabular-nums mt-0.5">
          {{ promo.minSubtotal > 0 ? formatRp(promo.minSubtotal) : 'Tanpa minimal' }}
        </p>
      </div>
      <div class="col-span-2 pt-1.5 border-t border-gray-200/60 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold">
        <span
          :class="[
            'inline-flex items-center gap-1.5 tabular-nums',
            isPromoExpired(promo) ? 'text-rose-700' : 'text-gray-600',
          ]"
        >
          <Calendar class="w-3.5 h-3.5 shrink-0" />
          <span>{{ formatValidUntilLabel(promo.validUntil) }}</span>
        </span>
        <span
          v-if="isPromoExpired(promo)"
          class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200/80"
        >
          Kedaluwarsa
        </span>
      </div>
      <div
        v-if="formatTargetSummary(promo)"
        class="col-span-2 pt-1.5 border-t border-gray-200/60 flex items-center gap-1.5 text-[11px] font-semibold text-gray-600"
      >
        <Wallet v-if="promo.promoType === 'payment_method'" class="w-3.5 h-3.5 text-sky-600 shrink-0" />
        <Truck v-else-if="promo.promoType === 'delivery'" class="w-3.5 h-3.5 text-amber-600 shrink-0" />
        <Sparkles v-else class="w-3.5 h-3.5 text-violet-600 shrink-0" />
        <span class="tabular-nums">{{ formatTargetSummary(promo) }}</span>
      </div>
    </div>

    <!-- Aksi Edit & Hapus -->
    <div class="flex items-center justify-between gap-2 pt-0.5">
      <span
        :class="[
          'text-[11px] font-bold',
          isPromoExpired(promo)
            ? 'text-rose-600'
            : promo.isActive
              ? 'text-emerald-700'
              : 'text-gray-400',
        ]"
      >
        {{ isPromoExpired(promo) ? 'Kedaluwarsa (Nonaktif Otomatis)' : promo.isActive ? 'Sedang Aktif' : 'Nonaktif' }}
      </span>
      <div class="flex items-center gap-2">
        <button
          type="button"
          @click="emit('edit', promo)"
          class="px-3 py-1.5 rounded-xl bg-[#F7FAF8] border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-100 flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <Pencil class="w-3.5 h-3.5" />
          <span>Edit</span>
        </button>
        <button
          type="button"
          @click="emit('delete', promo)"
          aria-label="Hapus promo"
          class="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200/70 text-xs font-bold text-rose-700 hover:bg-rose-100 flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
        >
          <Trash2 class="w-3.5 h-3.5" />
          <span>Hapus</span>
        </button>
      </div>
    </div>
  </article>
</template>
