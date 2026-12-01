<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, type Component } from 'vue';
import {
  Bike,
  CheckCircle2,
  ChevronRight,
  Clock,
  PackageCheck,
  Star,
  Store,
  UtensilsCrossed,
  X,
} from 'lucide-vue-next';
import { type V2StoredOrder } from '@/utils/orderReviewStorage';
import { getV2OrderEtaText, getV2OrderStatusMeta } from '@/utils/orderHelper';

const props = withDefaults(
  defineProps<{
    visible?: boolean;
    order: V2StoredOrder | null;
    activeCount?: number;
    hasFloatingCart?: boolean;
    bottomOffsetClass?: string;
  }>(),
  {
    visible: true,
    activeCount: 1,
    hasFloatingCart: false,
    bottomOffsetClass: '',
  },
);

const emit = defineEmits<{
  (e: 'open-tracking', orderId: string): void;
  (e: 'open-review', orderId: string): void;
  (e: 'dismiss-review', orderId: string): void;
}>();

const isKeyboardFocused = ref(false);
let focusOutTimer: number | null = null;

function isTextInputElement(el: Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type?.toLowerCase() ?? 'text';
    return !['button', 'submit', 'reset', 'checkbox', 'radio', 'file', 'range'].includes(type);
  }
  return false;
}

function handleFocusIn(event: FocusEvent) {
  if (isTextInputElement(event.target as Element | null)) {
    isKeyboardFocused.value = true;
  }
}

function handleFocusOut() {
  if (focusOutTimer !== null) {
    window.clearTimeout(focusOutTimer);
  }
  focusOutTimer = window.setTimeout(() => {
    focusOutTimer = null;
    isKeyboardFocused.value = isTextInputElement(document.activeElement);
  }, 50);
}

onMounted(() => {
  document.addEventListener('focusin', handleFocusIn);
  document.addEventListener('focusout', handleFocusOut);
});

onUnmounted(() => {
  document.removeEventListener('focusin', handleFocusIn);
  document.removeEventListener('focusout', handleFocusOut);
  if (focusOutTimer !== null) {
    window.clearTimeout(focusOutTimer);
    focusOutTimer = null;
  }
});

const statusMeta = computed(() => getV2OrderStatusMeta(props.order));
const isCompletedReviewPrompt = computed(() => statusMeta.value.isCompleted);

const shouldShow = computed(() => {
  return props.visible && Boolean(props.order) && !isKeyboardFocused.value;
});

const resolvedBottomClass = computed(() => {
  if (props.bottomOffsetClass.trim().length > 0) {
    return props.bottomOffsetClass;
  }
  return props.hasFloatingCart ? 'bottom-[144px]' : 'bottom-[80px]';
});

const statusDisplay = computed(() => {
  const meta = statusMeta.value;
  const isDelivery = props.order?.orderType === 'delivery';

  const iconByCode: Record<string, { icon: Component; pulsing: boolean; title?: string }> = {
    awaiting_payment: { icon: Clock, pulsing: true },
    awaiting_verification: { icon: Clock, pulsing: true },
    placed: { icon: CheckCircle2, pulsing: true },
    confirmed: { icon: CheckCircle2, pulsing: true },
    preparing: { icon: UtensilsCrossed, pulsing: true },
    ready: { icon: isDelivery ? PackageCheck : Store, pulsing: true },
    delivering: { icon: Bike, pulsing: true },
    completed: {
      icon: Star,
      pulsing: false,
      title: 'Pesanan Selesai • Beri Ulasan ⭐',
    },
  };

  const config = iconByCode[meta.code] ?? { icon: UtensilsCrossed, pulsing: true };
  return {
    title: config.title ?? meta.label,
    icon: config.icon,
    pulsing: config.pulsing,
  };
});

const orderSummaryText = computed(() => {
  if (!props.order) return '';
  const code = `#${props.order.orderNumber}`;
  if (isCompletedReviewPrompt.value) {
    return `${code} • Bagikan pengalamanmu`;
  }
  const items = props.order.items ?? [];
  const totalQty = items.reduce(
    (sum, item) => sum + Math.max(0, Number(item.quantity ?? 0) || 0),
    0,
  );
  const firstItemName = items[0]?.productNameSnapshot;
  const etaText = getV2OrderEtaText(props.order);
  const etaSuffix = etaText && etaText !== '-' ? ` • ${etaText}` : '';

  if (firstItemName && totalQty > 1) {
    return `${code} • ${firstItemName} (+${totalQty - 1})${etaSuffix}`;
  }
  if (firstItemName) {
    return `${code} • ${firstItemName}${etaSuffix}`;
  }
  return `${code}${etaSuffix}`;
});

function handlePrimaryClick() {
  if (!props.order) return;
  if (isCompletedReviewPrompt.value) {
    emit('open-review', props.order.orderNumber);
  } else {
    emit('open-tracking', props.order.orderNumber);
  }
}

function handleDismissClick() {
  if (!props.order || !isCompletedReviewPrompt.value) return;
  emit('dismiss-review', props.order.orderNumber);
}
</script>

<template>
  <transition name="v2-floating-bar">
    <div
      v-if="shouldShow && order"
      :class="[
        'fixed left-0 right-0 max-w-md mx-auto px-4 z-[35] select-none',
        resolvedBottomClass,
      ]"
    >
      <div
        :class="[
          'rounded-2xl p-1.5 pl-2 flex items-center justify-between gap-1.5 shadow-xl border',
          isCompletedReviewPrompt
            ? 'bg-[#FDF8EE] text-[#1B3B2B] border-amber-300/80'
            : 'bg-[#1B3B2B] text-white border-emerald-500/30',
        ]"
      >
        <!-- Area Utama: Ikon Status + Info Order -> Buka Tracking / Modal Review -->
        <button
          type="button"
          @click="handlePrimaryClick"
          :class="[
            'flex items-center gap-2.5 min-w-0 flex-1 min-h-[44px] px-1.5 py-1 text-left rounded-xl transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2',
            isCompletedReviewPrompt
              ? 'hover:bg-amber-100/60 active:scale-[0.99] focus-visible:ring-[#1B3B2B]'
              : 'hover:bg-white/10 active:scale-[0.99] focus-visible:ring-white',
          ]"
          :aria-label="
            isCompletedReviewPrompt
              ? `Beri ulasan untuk pesanan ${order.orderNumber}`
              : `Lihat status pesanan ${order.orderNumber}`
          "
        >
          <!-- Kiri: Ikon Status Beranimasi / Bintang -->
          <div
            :class="[
              'relative h-8 w-8 rounded-full flex items-center justify-center shrink-0',
              isCompletedReviewPrompt
                ? 'bg-amber-100 text-amber-600 border border-amber-300/70'
                : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30',
            ]"
          >
            <span
              v-if="statusDisplay.pulsing"
              class="order-bar-ping absolute inset-0 rounded-full bg-emerald-400/30"
              aria-hidden="true"
            />
            <component
              :is="statusDisplay.icon"
              :class="['h-4 w-4 relative z-10', isCompletedReviewPrompt ? 'fill-amber-400 text-amber-600' : '']"
            />
          </div>

          <!-- Tengah: Status & Info Pesanan -->
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 min-w-0">
              <p
                :class="[
                  'text-xs font-extrabold truncate leading-tight',
                  isCompletedReviewPrompt ? 'text-[#1B3B2B]' : 'text-white',
                ]"
              >
                {{ statusDisplay.title }}
              </p>
              <span
                v-if="!isCompletedReviewPrompt && activeCount > 1"
                class="px-1.5 py-0.5 rounded-full bg-emerald-400/25 text-emerald-100 text-[10px] font-black tabular-nums shrink-0"
              >
                +{{ activeCount - 1 }}
              </span>
            </div>
            <p
              :class="[
                'text-[11px] font-medium truncate mt-0.5 tabular-nums',
                isCompletedReviewPrompt ? 'text-[#1B3B2B]/75' : 'text-emerald-200/90',
              ]"
            >
              {{ orderSummaryText }}
            </p>
          </div>

          <!-- Kanan: Chevron -->
          <ChevronRight
            :class="[
              'h-4 w-4 shrink-0',
              isCompletedReviewPrompt ? 'text-[#1B3B2B]/70' : 'text-emerald-200/80',
            ]"
          />
        </button>

        <!-- Tombol Dismiss (×) khusus saat mode prompt ulasan selesai -->
        <button
          v-if="isCompletedReviewPrompt"
          type="button"
          @click="handleDismissClick"
          class="h-11 w-11 rounded-xl flex items-center justify-center text-[#1B3B2B]/65 hover:text-[#1B3B2B] hover:bg-amber-200/50 active:scale-95 transition-colors duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3B2B]"
          aria-label="Tutup pengingat ulasan"
        >
          <X class="h-4 w-4" />
        </button>
      </div>
    </div>
  </transition>
</template>

<style scoped>
.order-bar-ping {
  animation: orderBarPulse 1.8s cubic-bezier(0.16, 1, 0.3, 1) infinite;
}

@keyframes orderBarPulse {
  0%,
  100% {
    transform: scale(1);
    opacity: 0.45;
  }
  50% {
    transform: scale(1.18);
    opacity: 0.1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .order-bar-ping {
    animation: none;
  }
}
</style>
