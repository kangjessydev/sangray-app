<script setup lang="ts">
import { Star } from 'lucide-vue-next';
import type { V2OrderReview } from '@/utils/orderReviewStorage';

defineProps<{
  orderReview: V2OrderReview | null;
}>();

const emit = defineEmits<{
  openReview: [];
}>();
</script>

<template>
  <div
    class="rounded-3xl p-4 shadow-2xs space-y-3 border"
    :class="orderReview ? 'bg-white border-gray-200/80' : 'bg-[#FDF8EE] border-amber-200/80'"
  >
    <template v-if="!orderReview">
      <div class="flex items-start gap-3">
        <div class="h-10 w-10 rounded-2xl bg-amber-100 text-amber-600 border border-amber-200/80 flex items-center justify-center shrink-0">
          <Star class="h-5 w-5 fill-amber-400 text-amber-500" />
        </div>
        <div class="min-w-0 flex-1">
          <h3 class="text-sm font-black text-[#1B3B2B] leading-snug">
            Bagaimana Pesananmu?
          </h3>
          <p class="text-[11px] text-[#1B3B2B]/75 mt-0.5 leading-relaxed">
            Beri Rating &amp; Ulasan untuk membantu kami menjaga kualitas pesanan Sangray.
          </p>
        </div>
      </div>

      <button
        type="button"
        @click="emit('openReview')"
        class="w-full min-h-[44px] rounded-2xl bg-[#1B3B2B] text-white text-xs font-extrabold px-4 py-2.5 flex items-center justify-center gap-2 hover:bg-[#142D20] active:scale-[0.98] transition-colors duration-150 cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3B2B] focus-visible:ring-offset-2"
      >
        <Star class="h-4 w-4 fill-amber-400 text-amber-400" />
        <span>Beri Rating &amp; Ulasan</span>
      </button>
    </template>

    <template v-else>
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <div class="flex items-center gap-0.5" :aria-label="`Rating ${orderReview.rating} dari 5`">
            <Star
              v-for="star in 5"
              :key="star"
              class="h-4 w-4"
              :class="star <= orderReview.rating ? 'fill-amber-400 text-amber-500' : 'fill-transparent text-gray-200'"
            />
          </div>
          <span class="text-xs font-black text-[#1B3B2B] tabular-nums">
            ★ {{ orderReview.rating }}/5
          </span>
        </div>

        <span class="px-2.5 py-0.5 rounded-full bg-[#E5ECE7] text-[#1B3B2B] text-[10px] font-extrabold">
          Sudah Diulas
        </span>
      </div>

      <div v-if="orderReview.tags.length > 0" class="flex flex-wrap gap-1.5">
        <span
          v-for="tag in orderReview.tags"
          :key="tag"
          class="px-2.5 py-1 rounded-full bg-[#F3F7F4] border border-[#D5E3D8] text-[#1B3B2B] text-[11px] font-bold"
        >
          {{ tag }}
        </span>
      </div>

      <p
        v-if="orderReview.comment"
        class="rounded-2xl bg-[#F7FAF8] border border-gray-200/70 px-3 py-2.5 text-xs text-gray-700 leading-relaxed"
      >
        “{{ orderReview.comment }}”
      </p>
    </template>
  </div>
</template>
