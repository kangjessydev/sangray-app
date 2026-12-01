<script setup lang="ts">
import { Clock, MessageCircle, ShoppingBag } from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';

defineProps<{
  totalAmount: number | string;
  paymentMethodLabel: string;
  whatsappHelpUrl: string;
}>();

const emit = defineEmits<{
  (e: 'reorder'): void;
}>();
</script>

<template>
  <section
    role="alert"
    class="rounded-3xl bg-white border border-gray-200/80 p-5 shadow-2xs space-y-5"
  >
    <div class="text-center space-y-3">
      <div class="h-12 w-12 rounded-2xl bg-amber-50 text-amber-700 mx-auto flex items-center justify-center">
        <Clock class="h-6 w-6 stroke-[2.2]" />
      </div>

      <div class="space-y-2">
        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-extrabold">
          Waktu Habis
        </span>
        <h2 class="text-base font-black text-gray-900 tracking-tight">
          Batas Waktu Pembayaran Berakhir
        </h2>
        <p class="text-xs text-gray-600 leading-relaxed">
          Pesanan dibatalkan otomatis karena waktu bayar habis. Detail pembayaran disembunyikan demi keamanan, dan tidak ada dana terpotong jika Anda belum transfer.
        </p>
      </div>
    </div>

    <div class="rounded-2xl bg-[#F7FAF8] border border-gray-200/70 p-3.5 space-y-2.5">
      <div class="flex items-center justify-between gap-3">
        <span class="text-xs font-semibold text-gray-500">Total Tagihan</span>
        <span class="text-sm font-black text-[#0F3822] tabular-nums">
          {{ formatRupiah(totalAmount) }}
        </span>
      </div>
      <div class="flex items-center justify-between gap-3 pt-2.5 border-t border-gray-200/70">
        <span class="text-xs font-semibold text-gray-500">Metode</span>
        <span class="text-xs font-bold text-gray-900">
          {{ paymentMethodLabel }}
        </span>
      </div>
    </div>

    <div class="space-y-2.5">
      <button
        type="button"
        @click="emit('reorder')"
        class="w-full h-12 rounded-full bg-[#0F3822] text-white text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,transform] cursor-pointer shadow-2xs"
      >
        <ShoppingBag class="h-4 w-4 stroke-[2.2]" />
        <span>Pesan Ulang</span>
      </button>

      <a
        v-if="whatsappHelpUrl"
        :href="whatsappHelpUrl"
        target="_blank"
        rel="noopener noreferrer"
        class="w-full h-10 rounded-full bg-white border border-gray-200 text-gray-700 text-xs font-bold flex items-center justify-center gap-1.5 px-3 whitespace-nowrap hover:bg-gray-50 active:scale-[0.98] transition-[background-color,transform]"
      >
        <MessageCircle class="h-3.5 w-3.5 stroke-[2.2] text-[#0F3822] shrink-0" />
        <span>Sudah terlanjur bayar? Hubungi Kasir</span>
      </a>
    </div>
  </section>
</template>
