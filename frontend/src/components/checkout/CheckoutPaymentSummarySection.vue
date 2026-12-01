<script setup lang="ts">
import { computed } from 'vue';
import {
  ArrowRight,
  Banknote,
  ChevronRight,
  Clock,
  Ticket,
} from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import type { V2PromoRule } from '@/utils/promoStorage';
import NumericField from '@/components/NumericField.vue';

const props = defineProps<{
  orderType: 'delivery' | 'pickup';
  selectedDeliveryType: string;
  selectedDeliveryName?: string;
  isGoSendPeak: boolean;
  totalItemsCount: number;
  subtotal: bigint;
  deliveryFee: bigint;
  grandTotal: bigint;
  appliedVoucherCode: string | null;
  voucherError: string | null;
  voucherDiscount: bigint;
  paymentMethodDiscount: bigint;
  exitIntentDiscount: bigint;
  deliveryDiscount: bigint;
  totalDiscount: bigint;
  exitIntentClaimed: boolean;
  exitIntentRemainingSeconds: number;
  formattedExitCountdown: string;
  paymentMethodCode: string;
  isCodAllowed: boolean;
  isPayOnFulfillmentSelected?: boolean;
  codCashPreset: 'exact' | '50000' | '100000' | 'custom';
  codCustomAmount: string;
  codCashAmount: number | null;
  codValidationError?: string | null;
  activeVoucherList?: V2PromoRule[];
  formatPromoBenefit?: (promo: V2PromoRule) => string;
}>();

const emit = defineEmits<{
  (e: 'open-promo'): void;
  (e: 'apply-promo', code: string): void;
  (e: 'remove-promo'): void;
  (e: 'update:codCashPreset', value: 'exact' | '50000' | '100000' | 'custom'): void;
  (e: 'update:codCustomAmount', value: string): void;
}>();

const originalTotal = computed(
  () => props.subtotal + (props.orderType === 'delivery' ? props.deliveryFee : 0n),
);

function estimateVoucherDiscount(promo: V2PromoRule): number {
  const sub = Number(props.subtotal);
  if (promo.discountType === 'percentage') {
    const raw = Math.round((sub * promo.discountValue) / 100);
    return promo.maxDiscountAmount !== null && promo.maxDiscountAmount > 0
      ? Math.min(raw, promo.maxDiscountAmount)
      : raw;
  }
  return Math.min(sub, promo.discountValue);
}

const bestEligibleVoucher = computed<V2PromoRule | null>(() => {
  const list = props.activeVoucherList ?? [];
  const sub = Number(props.subtotal);
  return (
    list
      .filter((p) => sub >= p.minSubtotal && p.code !== props.appliedVoucherCode)
      .sort((a, b) => estimateVoucherDiscount(b) - estimateVoucherDiscount(a))[0] ?? null
  );
});

const closestNudgeVoucher = computed<V2PromoRule | null>(() => {
  const list = props.activeVoucherList ?? [];
  const sub = Number(props.subtotal);
  return (
    list
      .filter((p) => sub < p.minSubtotal && p.code !== props.appliedVoucherCode)
      .sort((a, b) => (a.minSubtotal - sub) - (b.minSubtotal - sub))[0] ?? null
  );
});

const nudgeGapAmount = computed<bigint>(() =>
  closestNudgeVoucher.value
    ? BigInt(Math.max(0, closestNudgeVoucher.value.minSubtotal - Number(props.subtotal)))
    : 0n,
);

function formatBenefitText(promo: V2PromoRule): string {
  return props.formatPromoBenefit ? props.formatPromoBenefit(promo) : promo.title;
}

const COD_PRESET_OPTIONS: Array<{ id: 'exact' | '50000' | '100000' | 'custom'; label: string }> = [
  { id: 'exact', label: 'Uang Pas' },
  { id: '50000', label: 'Rp 50.000' },
  { id: '100000', label: 'Rp 100.000' },
  { id: 'custom', label: 'Lainnya' },
];

const netDeliveryFee = computed<bigint>(() =>
  props.deliveryFee > props.deliveryDiscount ? props.deliveryFee - props.deliveryDiscount : 0n,
);

const hasProductDiscounts = computed<boolean>(
  () => props.voucherDiscount > 0n || props.paymentMethodDiscount > 0n || props.exitIntentDiscount > 0n,
);
</script>

<template>
  <!-- 6. KARTU PROMO PINTAR -->
  <section
    v-if="appliedVoucherCode && !voucherError"
    class="rounded-2xl bg-white border border-[#B9E2CC] shadow-2xs overflow-hidden"
  >
    <div class="px-4 py-3 flex items-center justify-between gap-3">
      <div class="flex items-center gap-2.5 min-w-0">
        <div class="h-9 w-9 rounded-xl bg-[#EAF1EC] text-[#0F3822] border border-[#B9E2CC] flex items-center justify-center shrink-0">
          <Ticket class="h-4 w-4" aria-hidden="true" />
        </div>
        <div class="min-w-0">
          <p class="text-xs font-extrabold text-gray-900 truncate">
            Promo {{ appliedVoucherCode }} Terpasang
          </p>
          <p class="text-[11px] font-bold text-emerald-700 tabular-nums truncate">
            Hemat {{ formatRupiah(voucherDiscount) }}
          </p>
        </div>
      </div>
      <button
        type="button"
        @click="emit('remove-promo')"
        class="relative h-8 px-3 rounded-full border border-gray-200 bg-white text-gray-700 text-[11px] font-bold hover:bg-gray-50 active:scale-95 transition-[background-color,transform] duration-150 cursor-pointer shrink-0 after:content-[''] after:absolute after:-inset-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        Lepas
      </button>
    </div>
    <button
      type="button"
      @click="emit('open-promo')"
      class="w-full min-h-[44px] px-4 py-2.5 border-t border-gray-100 flex items-center justify-between text-xs font-bold text-[#0F3822] hover:bg-gray-50/80 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
    >
      <span>Cek promo lainnya</span>
      <ArrowRight class="h-4 w-4 shrink-0" aria-hidden="true" />
    </button>
  </section>

  <section
    v-else-if="!appliedVoucherCode && !voucherError && bestEligibleVoucher"
    class="rounded-2xl bg-white border border-gray-200/80 shadow-2xs overflow-hidden"
  >
    <div class="bg-[#EDF6F0] px-4 py-2 text-[11px] font-extrabold text-[#0F3822]">
      Promo terbaik siap dipakai!
    </div>
    <div class="px-4 py-3 flex items-center justify-between gap-3">
      <div class="flex items-center gap-2.5 min-w-0">
        <div class="h-9 w-9 rounded-xl bg-amber-50 text-amber-700 border border-amber-200/70 flex items-center justify-center shrink-0">
          <Ticket class="h-4 w-4" aria-hidden="true" />
        </div>
        <div class="min-w-0 space-y-0.5">
          <p class="text-xs font-extrabold text-gray-900 tabular-nums truncate">
            {{ formatBenefitText(bestEligibleVoucher) }}
          </p>
          <div class="flex items-center gap-2 text-[11px] min-w-0">
            <span class="font-mono font-bold text-[#0F3822] shrink-0">{{ bestEligibleVoucher.code }}</span>
            <span class="text-gray-500 truncate">{{ bestEligibleVoucher.title }}</span>
          </div>
        </div>
      </div>
      <button
        type="button"
        @click="emit('apply-promo', bestEligibleVoucher.code)"
        class="relative h-8 px-3.5 rounded-full bg-[#EAF1EC] border border-[#B9E2CC] text-[#0F3822] text-[11px] font-bold hover:bg-[#DCE7DF] active:scale-95 transition-[background-color,transform] duration-150 cursor-pointer shrink-0 after:content-[''] after:absolute after:-inset-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        Pakai
      </button>
    </div>
    <button
      type="button"
      @click="emit('open-promo')"
      class="w-full min-h-[44px] px-4 py-2.5 border-t border-gray-100 flex items-center justify-between text-xs font-bold text-[#0F3822] hover:bg-gray-50/80 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
    >
      <span>Cek promo lainnya</span>
      <ArrowRight class="h-4 w-4 shrink-0" aria-hidden="true" />
    </button>
  </section>

  <section
    v-else-if="!appliedVoucherCode && !voucherError && closestNudgeVoucher"
    class="rounded-2xl bg-amber-50/80 border border-amber-200/80 shadow-2xs overflow-hidden"
  >
    <div class="px-4 py-2 text-[11px] font-extrabold text-amber-900 tabular-nums">
      Tambah {{ formatRupiah(nudgeGapAmount) }} lagi untuk pakai promo ini
    </div>
    <div class="bg-white rounded-t-xl border-t border-amber-200/60">
      <div class="px-4 py-3 flex items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="h-9 w-9 rounded-xl bg-amber-50 text-amber-700 border border-amber-200/70 flex items-center justify-center shrink-0">
            <Ticket class="h-4 w-4" aria-hidden="true" />
          </div>
          <div class="min-w-0 space-y-0.5">
            <p class="text-xs font-extrabold text-gray-900 tabular-nums truncate">
              {{ formatBenefitText(closestNudgeVoucher) }}
            </p>
            <div class="flex items-center gap-2 text-[11px] min-w-0 tabular-nums">
              <span class="text-gray-500 truncate">Min. {{ formatRupiah(BigInt(closestNudgeVoucher.minSubtotal)) }}</span>
              <span class="font-mono font-semibold text-gray-600 shrink-0">{{ closestNudgeVoucher.code }}</span>
            </div>
          </div>
        </div>
        <button
          type="button"
          disabled
          class="h-8 px-3.5 rounded-full border border-gray-200 bg-gray-50 text-gray-400 text-[11px] font-bold cursor-not-allowed shrink-0"
        >
          Pakai
        </button>
      </div>
      <button
        type="button"
        @click="emit('open-promo')"
        class="w-full min-h-[44px] px-4 py-2.5 border-t border-gray-100 flex items-center justify-between text-xs font-bold text-[#0F3822] hover:bg-gray-50/80 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <span>Cek promo lainnya</span>
        <ArrowRight class="h-4 w-4 shrink-0" aria-hidden="true" />
      </button>
    </div>
  </section>

  <section
    v-else
    class="rounded-2xl bg-white border border-gray-200/80 shadow-2xs overflow-hidden"
  >
    <!-- Fallback ringkas saat belum ada voucher aktif atau ada pesan galat -->
    <button
      type="button"
      @click="emit('open-promo')"
      class="w-full min-h-[44px] px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-gray-50/80 active:bg-gray-100/70 transition-colors duration-150 cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
    >
      <div class="flex items-center gap-2.5 min-w-0">
        <div class="h-9 w-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
          <Ticket class="h-4 w-4" aria-hidden="true" />
        </div>
        <div class="min-w-0">
          <p class="text-xs font-bold text-gray-900">
            {{ appliedVoucherCode ? `Promo ${appliedVoucherCode} Terpasang` : 'Pakai Kode Promo' }}
          </p>
          <p
            class="text-[11px] font-medium truncate tabular-nums"
            :class="totalDiscount > 0n ? 'text-emerald-700 font-bold' : voucherError ? 'text-red-600 font-semibold' : 'text-gray-500'"
          >
            {{
              voucherError
                ? voucherError
                : voucherDiscount > 0n
                  ? `Hemat ${formatRupiah(voucherDiscount)}`
                  : totalDiscount > 0n
                    ? `Promo otomatis aktif, hemat ${formatRupiah(totalDiscount)}`
                    : 'Cek kupon hemat yang tersedia'
            }}
          </p>
        </div>
      </div>
      <ChevronRight class="h-4 w-4 text-gray-400 shrink-0" aria-hidden="true" />
    </button>
  </section>

  <!-- 6B. PILIHAN UANG TUNAI COD (BANTU KURIR SIAPKAN KEMBALIAN) -->
  <section
    v-if="(isPayOnFulfillmentSelected || paymentMethodCode === 'cash' || paymentMethodCode === 'cash_pickup') && isCodAllowed"
    class="rounded-2xl bg-white border border-gray-200/80 p-4 shadow-2xs space-y-2.5"
  >
    <div class="flex items-center justify-between gap-2">
      <div class="flex items-center gap-2 min-w-0">
        <span class="h-7 w-7 rounded-xl bg-[#EAF1EC] text-[#0F3822] flex items-center justify-center shrink-0">
          <Banknote class="h-4 w-4" aria-hidden="true" />
        </span>
        <p class="text-xs font-extrabold text-gray-900 truncate">Pecahan Uang Tunai</p>
      </div>
      <span
        v-if="codCashAmount && codCashAmount > Number(grandTotal)"
        class="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-[11px] font-extrabold text-[#0F3822] tabular-nums whitespace-nowrap shrink-0"
      >
        Kembalian {{ formatRupiah(codCashAmount - Number(grandTotal)) }}
      </span>
    </div>

    <div class="grid grid-cols-2 gap-2">
      <button
        v-for="opt in COD_PRESET_OPTIONS"
        :key="opt.id"
        type="button"
        @click="emit('update:codCashPreset', opt.id)"
        class="h-10 rounded-xl text-xs font-bold tabular-nums transition-[background-color,border-color,color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        :class="codCashPreset === opt.id
          ? 'bg-[#EAF1EC] text-[#0F3822] border border-[#0F3822] ring-1 ring-inset ring-[#0F3822]'
          : 'bg-[#F7FAF8] text-gray-800 border border-[#DCE6DF] hover:bg-[#EDF3EF]'"
      >
        {{ opt.label }}
      </button>
    </div>

    <div v-if="codCashPreset === 'custom'" class="pt-0.5 space-y-1">
      <NumericField
        :model-value="codCustomAmount"
        prefix="Rp"
        size="sm"
        bg-class="bg-white"
        :border-class="codValidationError ? 'border-red-400' : 'border-gray-300'"
        placeholder="Contoh: 70.000"
        aria-label="Nominal uang tunai COD"
        @update:model-value="emit('update:codCustomAmount', String($event))"
      />
    </div>

    <p
      v-if="codValidationError"
      role="alert"
      class="text-[11px] font-semibold text-red-700"
    >
      {{ codValidationError }}
    </p>
  </section>

  <!-- 7. RINCIAN PEMBAYARAN -->
  <section class="rounded-2xl bg-white border border-gray-200/80 p-4 shadow-2xs space-y-2 text-xs">
    <h2 class="font-black text-gray-900 pb-1">Rincian Pembayaran</h2>
    <div class="flex items-center justify-between text-gray-600">
      <span>Subtotal ({{ totalItemsCount }} Menu)</span>
      <span class="font-semibold text-gray-900 tabular-nums">{{ formatRupiah(subtotal) }}</span>
    </div>
    <div v-if="orderType === 'delivery'" class="flex items-center justify-between text-gray-600 gap-2">
      <span class="flex items-center gap-1.5 flex-wrap">
        <span>Ongkos Kirim</span>
        <span
          v-if="isGoSendPeak"
          class="px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-800 text-[10px] font-bold"
        >
          Jam sibuk
        </span>
      </span>
      <div class="flex items-baseline gap-1.5 tabular-nums shrink-0">
        <template v-if="deliveryDiscount > 0n">
          <span class="text-[11px] font-medium text-gray-400 line-through">
            {{ formatRupiah(deliveryFee) }}
          </span>
          <span class="font-bold text-emerald-700">
            {{ netDeliveryFee === 0n ? 'Gratis' : formatRupiah(netDeliveryFee) }}
          </span>
        </template>
        <span v-else class="font-semibold text-gray-900">
          {{ formatRupiah(deliveryFee) }}
        </span>
      </div>
    </div>
    <div class="flex items-center justify-between text-gray-600">
      <span>Biaya Layanan</span>
      <span class="font-bold text-emerald-700">Gratis</span>
    </div>

    <div v-if="hasProductDiscounts" class="pt-2 border-t border-gray-100 space-y-1.5">
      <div v-if="voucherDiscount > 0n" class="flex items-center justify-between text-emerald-700 font-bold">
        <span>Voucher {{ appliedVoucherCode }}</span>
        <span class="tabular-nums">-{{ formatRupiah(voucherDiscount) }}</span>
      </div>
      <div v-if="paymentMethodDiscount > 0n" class="flex items-center justify-between text-emerald-700 font-bold">
        <span>Bonus Pembayaran</span>
        <span class="tabular-nums">-{{ formatRupiah(paymentMethodDiscount) }}</span>
      </div>
      <div v-if="exitIntentDiscount > 0n" class="flex items-center justify-between text-emerald-700 font-bold gap-2">
        <span class="flex items-center gap-1.5 flex-wrap">
          <span>Promo Ekstra</span>
          <span
            v-if="exitIntentClaimed && exitIntentRemainingSeconds > 0"
            class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200/80 text-[10px] font-bold tabular-nums"
          >
            <Clock class="h-3 w-3" aria-hidden="true" />
            <span>Ekstra Hemat {{ formattedExitCountdown }}</span>
          </span>
        </span>
        <span class="tabular-nums shrink-0">-{{ formatRupiah(exitIntentDiscount) }}</span>
      </div>
    </div>
    <div class="pt-3 border-t border-dashed border-gray-200 flex items-center justify-between">
      <span class="font-black text-gray-900">Total Pembayaran</span>
      <div class="flex items-baseline gap-2 tabular-nums">
        <span
          v-if="totalDiscount > 0n"
          class="text-xs font-semibold text-gray-400 line-through"
        >
          {{ formatRupiah(originalTotal) }}
        </span>
        <span class="text-base font-black text-[#0F3822]">{{ formatRupiah(grandTotal) }}</span>
      </div>
    </div>
  </section>
</template>
