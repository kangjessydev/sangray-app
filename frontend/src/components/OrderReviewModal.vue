<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { AlertCircle, Check, MessageSquareText, Star, X } from 'lucide-vue-next';
import BottomSheet from './BottomSheet.vue';
import {
  getOrderReview,
  QUICK_REVIEW_TAGS,
  submitOrderReviewToApi,
  type V2OrderReview,
  type V2StoredOrder,
} from '@/utils/orderReviewStorage';

const props = defineProps<{
  open: boolean;
  order: V2StoredOrder | null;
  initialRating?: number;
}>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'submitted', review: V2OrderReview): void;
}>();

const RATING_LABELS: Record<number, string> = {
  1: 'Kurang',
  2: 'Lumayan',
  3: 'Enak',
  4: 'Mantap',
  5: 'Sempurna!',
};

const rating = ref(0);
const selectedTags = ref<string[]>([]);
const comment = ref('');
const existingReview = ref<V2OrderReview | null>(null);
const isSubmitting = ref(false);
const submitError = ref<string | null>(null);

watch(
  () => [props.open, props.order?.orderNumber] as const,
  ([isOpen, orderNumber]) => {
    if (!isOpen || !orderNumber) return;
    submitError.value = null;
    const saved = getOrderReview(orderNumber);
    existingReview.value = saved;
    if (saved) {
      rating.value = saved.rating;
      selectedTags.value = [...saved.tags];
      comment.value = saved.comment;
    } else {
      rating.value =
        props.initialRating && props.initialRating >= 1 && props.initialRating <= 5
          ? Math.round(props.initialRating)
          : 0;
      selectedTags.value = [];
      comment.value = '';
    }
  },
  { immediate: true },
);

const orderItemsSummary = computed(() => {
  const items = props.order?.items ?? [];
  if (items.length === 0) return 'Pesanan Sangray';
  const totalQty = items.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);
  const names = items
    .map((item) => item.productNameSnapshot)
    .filter((name): name is string => Boolean(name));
  if (names.length === 0) return `${totalQty} item`;
  if (names.length === 1) return `${names[0]} (${totalQty}x)`;
  return `${names[0]} + ${names.length - 1} menu lainnya (${totalQty} item)`;
});

const activeRatingLabel = computed(() => {
  if (rating.value < 1) return 'Pilih 1–5 bintang';
  return RATING_LABELS[rating.value] ?? '';
});

const isSubmitDisabled = computed(() => {
  return (
    isSubmitting.value ||
    Boolean(existingReview.value) ||
    rating.value < 1 ||
    !props.order?.orderNumber
  );
});

function selectRating(value: number) {
  if (existingReview.value) return;
  submitError.value = null;
  rating.value = value;
}

function toggleTag(tag: string) {
  if (existingReview.value) return;
  submitError.value = null;
  const index = selectedTags.value.indexOf(tag);
  if (index === -1) {
    selectedTags.value.push(tag);
  } else {
    selectedTags.value.splice(index, 1);
  }
}

async function handleSubmit() {
  if (isSubmitDisabled.value || !props.order) return;
  isSubmitting.value = true;
  submitError.value = null;
  try {
    const result = await submitOrderReviewToApi(props.order.orderNumber, {
      rating: rating.value,
      tags: selectedTags.value,
      comment: comment.value,
      accessToken: props.order.accessToken,
    });
    if (!result.synced || !result.review) {
      submitError.value =
        result.error || 'Gagal mengirim ulasan ke server. Periksa koneksi Anda dan coba lagi.';
      return;
    }
    existingReview.value = result.review;
    emit('submitted', result.review);
    emit('update:open', false);
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<template>
  <BottomSheet
    :open="open"
    :title="existingReview ? 'Ulasan Kamu' : 'Beri Ulasan Pesanan'"
    :description="orderItemsSummary"
    max-height-class="max-h-[88dvh]"
    @update:open="emit('update:open', $event)"
  >
    <!-- Header -->
    <template #header="{ close }">
      <div class="flex items-start justify-between gap-3 mb-4">
        <div class="min-w-0">
          <div class="flex items-center gap-2 flex-wrap">
            <h2 class="text-base font-extrabold text-[#1B3B2B]">
              {{ existingReview ? 'Ulasan Kamu' : 'Beri Ulasan Pesanan' }}
            </h2>
            <span
              v-if="order"
              class="px-2 py-0.5 rounded-full bg-[#E5ECE7] text-[#1B3B2B] text-[10px] font-black tabular-nums"
            >
              #{{ order.orderNumber }}
            </span>
          </div>
          <p class="text-xs font-medium text-gray-500 mt-1 truncate">
            {{ orderItemsSummary }}
          </p>
        </div>

        <button
          type="button"
          @click="close()"
          class="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 hover:bg-gray-200 active:scale-95 transition-transform duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3B2B]"
          aria-label="Tutup modal ulasan"
        >
          <X class="h-4 w-4" />
        </button>
      </div>
    </template>

    <!-- Konten Scrollable -->
    <div class="space-y-5 px-0.5 py-1">
          <div
            v-if="submitError"
            role="alert"
            class="rounded-2xl bg-red-50 border border-red-200 px-3.5 py-2.5 flex items-start gap-2 text-xs font-semibold text-red-700"
          >
            <AlertCircle class="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
            <span>{{ submitError }}</span>
          </div>

          <!-- Rating Bintang 1-5 -->
          <div class="rounded-2xl bg-[#FDF8EE] border border-amber-200/70 p-4 text-center">
            <p class="text-xs font-bold text-[#1B3B2B] mb-2.5">
              Bagaimana kualitas pesananmu?
            </p>
            <div
              class="flex items-center justify-center gap-1.5"
              role="radiogroup"
              aria-label="Pilih rating bintang 1 sampai 5"
            >
              <button
                v-for="star in 5"
                :key="star"
                type="button"
                role="radio"
                :aria-checked="rating === star"
                :aria-label="`Beri ${star} bintang - ${RATING_LABELS[star]}`"
                :disabled="Boolean(existingReview)"
                @click="selectRating(star)"
                class="h-11 w-11 rounded-xl flex items-center justify-center transition-transform duration-150 cursor-pointer disabled:cursor-default active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3B2B]"
              >
                <Star
                  :class="[
                    'h-7 w-7 transition-colors duration-150',
                    star <= rating
                      ? 'fill-amber-400 text-amber-500'
                      : 'fill-transparent text-gray-300 hover:text-amber-300',
                  ]"
                />
              </button>
            </div>
            <p
              class="text-xs font-extrabold mt-2 tabular-nums"
              :class="rating > 0 ? 'text-amber-700' : 'text-gray-400'"
            >
              {{ activeRatingLabel }}
            </p>
          </div>

          <!-- Quick Tags Multi-Select -->
          <div>
            <p class="text-xs font-bold text-gray-700 mb-2">
              Apa yang paling kamu suka? <span class="text-gray-400 font-medium">(Opsional)</span>
            </p>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="tag in QUICK_REVIEW_TAGS"
                :key="tag"
                type="button"
                :aria-pressed="selectedTags.includes(tag)"
                :disabled="Boolean(existingReview)"
                @click="toggleTag(tag)"
                :class="[
                  'min-h-[38px] px-3 py-1.5 rounded-full text-xs font-bold border transition-colors duration-150 cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3B2B]',
                  selectedTags.includes(tag)
                    ? 'bg-[#1B3B2B] text-white border-[#1B3B2B]'
                    : 'bg-white text-gray-700 border-gray-200 hover:border-[#1B3B2B]/40 hover:bg-[#F7FAF8]',
                ]"
              >
                {{ tag }}
              </button>
            </div>
          </div>

          <!-- Komentar Opsional -->
          <div>
            <div class="flex items-center justify-between mb-1.5">
              <label
                for="v2-order-review-comment"
                class="text-xs font-bold text-gray-700 flex items-center gap-1.5"
              >
                <MessageSquareText class="h-3.5 w-3.5 text-[#1B3B2B]" />
                <span>Catatan Tambahan</span>
                <span class="text-gray-400 font-medium">(Opsional)</span>
              </label>
              <span class="text-[11px] font-medium text-gray-400 tabular-nums">
                {{ comment.length }}/300
              </span>
            </div>
            <textarea
              id="v2-order-review-comment"
              v-model="comment"
              rows="3"
              maxlength="300"
              :disabled="Boolean(existingReview)"
              placeholder="Ceritakan rasa pesanan, pengemasan, atau layanan kami..."
              class="w-full rounded-2xl border border-gray-200 bg-gray-50/70 px-3.5 py-2.5 text-xs text-gray-900 placeholder:text-gray-400 focus:bg-white focus:border-[#1B3B2B] focus:outline-none focus:ring-2 focus:ring-[#1B3B2B]/20 disabled:opacity-75 resize-none"
            />
          </div>
        </div>

    <!-- Footer CTA -->
    <template #footer>
      <div class="pt-4 mt-2 border-t border-gray-100">
        <div
          v-if="existingReview"
          class="w-full min-h-[44px] rounded-2xl bg-[#E5ECE7] text-[#1B3B2B] font-bold text-xs px-4 py-3 flex items-center justify-center gap-2"
        >
          <Check class="h-4 w-4" />
          <span>Ulasan sudah tersimpan. Terima kasih!</span>
        </div>
        <button
          v-else
          type="button"
          :disabled="isSubmitDisabled"
          @click="handleSubmit"
          class="w-full min-h-[46px] rounded-2xl bg-[#1B3B2B] text-white font-extrabold text-sm px-4 py-3 flex items-center justify-center gap-2 shadow-md hover:bg-[#142D20] active:scale-[0.99] transition-colors duration-150 cursor-pointer disabled:bg-gray-200 disabled:text-gray-400 disabled:shadow-none disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3B2B] focus-visible:ring-offset-2"
        >
          <span>{{ isSubmitting ? 'Mengirim Ulasan...' : 'Kirim Ulasan' }}</span>
        </button>
      </div>
    </template>
  </BottomSheet>
</template>
