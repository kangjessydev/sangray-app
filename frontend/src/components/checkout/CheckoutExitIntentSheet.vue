<script setup lang="ts">
import { Clock, X } from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import type { V2PromoRule } from '@/utils/promoStorage';
import BottomSheet from '@/components/BottomSheet.vue';

defineProps<{
  open: boolean;
  promo: V2PromoRule | null;
  previewAmount: bigint;
  formattedCountdown: string;
  formattedBenefit: string;
}>();

const emit = defineEmits<{
  (e: 'dismiss'): void;
  (e: 'claim'): void;
  (e: 'confirm-exit'): void;
}>();

function handleOpenChange(value: boolean) {
  if (!value) {
    emit('dismiss');
  }
}
</script>

<template>
  <BottomSheet
    :open="open && Boolean(promo)"
    title="Penawaran Khusus Checkout"
    :description="promo?.title || 'Penawaran khusus sebelum meninggalkan checkout'"
    @update:open="handleOpenChange"
  >
    <template #header>
      <div class="flex items-center justify-between gap-2 mb-3">
        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200/90 text-[11px] font-extrabold tabular-nums">
          <Clock class="h-3.5 w-3.5 text-amber-700" />
          <span>Berakhir dalam {{ formattedCountdown }}</span>
        </span>
        <button
          type="button"
          aria-label="Tutup penawaran"
          @click="emit('dismiss')"
          class="h-11 w-11 -mr-1 -mt-1 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center hover:bg-gray-200 hover:text-gray-700 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3B2B]"
        >
          <X class="h-4 w-4" />
        </button>
      </div>
    </template>

    <div v-if="promo" class="space-y-4">
      <div class="space-y-1.5">
        <p class="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
          Penawaran Khusus Checkout
        </p>
        <h2 class="text-lg font-black text-gray-900 leading-snug">
          {{
            previewAmount > 0n
              ? `Tunggu! Ambil Ekstra Potongan ${formatRupiah(previewAmount)}`
              : promo.title
          }}
        </h2>
        <p class="text-xs text-gray-600 leading-relaxed">
          {{
            promo.description ||
            `${promo.title}: ${formattedBenefit} langsung untuk pesananmu sekarang.`
          }}
        </p>
      </div>

      <div
        v-if="previewAmount > 0n"
        class="rounded-2xl bg-[#F0F5F2] border border-[#D4E2D8] px-3.5 py-2.5 flex items-center justify-between gap-2"
      >
        <span class="text-xs font-bold text-[#0F3822]">Ekstra Hemat Checkout</span>
        <span class="text-sm font-black text-[#0F3822] tabular-nums">
          -{{ formatRupiah(previewAmount) }}
        </span>
      </div>

      <div class="space-y-2 pt-1">
        <button
          type="button"
          @click="emit('claim')"
          class="w-full h-11 px-4 rounded-full bg-[#0F3822] text-white text-xs font-extrabold flex items-center justify-center gap-2 hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <span>Ambil Diskon &amp; Lanjut Checkout</span>
        </button>
        <button
          type="button"
          @click="emit('confirm-exit')"
          class="w-full h-11 px-4 rounded-full bg-white border border-gray-200 text-gray-700 text-xs font-bold flex items-center justify-center hover:bg-gray-50 active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <span>Tetap Keluar</span>
        </button>
      </div>
    </div>
  </BottomSheet>
</template>
