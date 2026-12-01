<script setup lang="ts">
import { computed } from 'vue';
import { Check, Lock } from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import type { V2PromoRule } from '@/utils/promoStorage';
import BottomSheet from '@/components/BottomSheet.vue';

const props = defineProps<{
  open: boolean;
  promoInput: string;
  appliedPromoCode: string | null;
  promoError: string | null;
  voucherError: string | null;
  activeVoucherList: V2PromoRule[];
  autoPromos?: V2PromoRule[];
  appliedPromoIds?: string[];
  orderType?: 'delivery' | 'pickup';
  selectedDeliveryType?: string;
  paymentMethodCode?: string;
  subtotal: bigint;
  formatPromoBenefit: (promo: V2PromoRule) => string;
}>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'update:promoInput', value: string): void;
  (e: 'apply', code: string): void;
  (e: 'remove'): void;
}>();

function isVoucherEligible(promo: V2PromoRule): boolean {
  return Number(props.subtotal) >= promo.minSubtotal;
}

function isVoucherApplied(promo: V2PromoRule): boolean {
  return Boolean(
    props.appliedPromoCode &&
      props.appliedPromoCode.toUpperCase() === promo.code.toUpperCase(),
  );
}

function handleVoucherClick(promo: V2PromoRule) {
  if (isVoucherApplied(promo)) {
    emit('remove');
    return;
  }
  if (isVoucherEligible(promo)) {
    emit('apply', promo.code);
  }
}

const sortedVoucherList = computed<V2PromoRule[]>(() => {
  const eligible: V2PromoRule[] = [];
  const ineligible: V2PromoRule[] = [];
  for (const promo of props.activeVoucherList) {
    if (isVoucherEligible(promo)) {
      eligible.push(promo);
    } else {
      ineligible.push(promo);
    }
  }
  return [...eligible, ...ineligible];
});

const appliedVoucherRule = computed<V2PromoRule | null>(() => {
  if (!props.appliedPromoCode) return null;
  return (
    props.activeVoucherList.find(
      (p) => p.code.toUpperCase() === props.appliedPromoCode?.toUpperCase(),
    ) ?? null
  );
});

function isAutoPromoApplied(promo: V2PromoRule): boolean {
  return Boolean(props.appliedPromoIds?.includes(promo.id));
}

const deliveryPromoList = computed<V2PromoRule[]>(() => {
  const list = (props.autoPromos ?? []).filter((p) => p.promoType === 'delivery');
  return [...list].sort((a, b) => Number(isAutoPromoApplied(b)) - Number(isAutoPromoApplied(a)));
});

const paymentPromoList = computed<V2PromoRule[]>(() => {
  const list = (props.autoPromos ?? []).filter((p) => p.promoType === 'payment_method');
  return [...list].sort((a, b) => Number(isAutoPromoApplied(b)) - Number(isAutoPromoApplied(a)));
});

function formatTargetDeliveryLabel(code: string | null): string {
  if (code === 'cafe_courier') return 'Kurir Kafe';
  if (code === 'gosend_estimate') return 'GoSend Instant';
  return code || 'layanan antar tertentu';
}

function formatTargetPaymentLabel(code: string | null): string {
  if (code === 'gopay_qris') return 'QRIS Sangray';
  if (code === 'bank_transfer') return 'Transfer Bank';
  if (code === 'cash' || code === 'cash_pickup') return 'Tunai';
  return code || 'metode bayar tertentu';
}

function getDeliveryPromoDisabledReason(promo: V2PromoRule): string {
  if (props.orderType === 'pickup') {
    return 'Tersedia khusus untuk Pesan Antar';
  }
  if (
    promo.targetDeliveryType &&
    props.selectedDeliveryType &&
    promo.targetDeliveryType !== props.selectedDeliveryType
  ) {
    return `Pilih ${formatTargetDeliveryLabel(promo.targetDeliveryType)} untuk dapat hemat ini`;
  }
  if (Number(props.subtotal) < promo.minSubtotal) {
    return `Tambah ${formatRupiah(BigInt(promo.minSubtotal) - props.subtotal)} lagi untuk dapat hemat ini`;
  }
  if (
    appliedVoucherRule.value &&
    !appliedVoucherRule.value.isStackable &&
    isVoucherEligible(appliedVoucherRule.value)
  ) {
    return `Lepas ${appliedVoucherRule.value.code} dulu untuk pakai promo ini`;
  }
  if (!promo.isStackable && appliedVoucherRule.value) {
    return `Lepas ${appliedVoucherRule.value.code} dulu untuk pakai promo ini`;
  }
  return 'Belum memenuhi syarat pesanan ini';
}

function getPaymentPromoDisabledReason(promo: V2PromoRule): string {
  if (
    promo.targetPaymentMethod &&
    props.paymentMethodCode &&
    promo.targetPaymentMethod !== props.paymentMethodCode
  ) {
    return `Pilih ${formatTargetPaymentLabel(promo.targetPaymentMethod)} untuk dapat potongan ini`;
  }
  if (Number(props.subtotal) < promo.minSubtotal) {
    return `Tambah ${formatRupiah(BigInt(promo.minSubtotal) - props.subtotal)} lagi untuk dapat hemat ini`;
  }
  if (
    appliedVoucherRule.value &&
    !appliedVoucherRule.value.isStackable &&
    isVoucherEligible(appliedVoucherRule.value)
  ) {
    return `Lepas ${appliedVoucherRule.value.code} dulu untuk pakai promo ini`;
  }
  if (!promo.isStackable && appliedVoucherRule.value) {
    return `Lepas ${appliedVoucherRule.value.code} dulu untuk pakai promo ini`;
  }
  return 'Belum memenuhi syarat pesanan ini';
}

function formatSectionPromoBenefit(promo: V2PromoRule): string {
  if (promo.promoType === 'delivery' && promo.discountType === 'fixed') {
    return `Hemat Ongkir ${formatRupiah(BigInt(promo.discountValue))}`;
  }
  return props.formatPromoBenefit(promo);
}
</script>

<template>
  <BottomSheet
    :open="open"
    title="Pilih Promo Hemat"
    :show-close-button="true"
    close-label="Tutup"
    @update:open="emit('update:open', $event)"
  >
    <div class="space-y-4">
      <form @submit.prevent="promoInput.trim() && emit('apply', promoInput)" class="flex gap-2">
        <input
          :value="promoInput"
          type="text"
          placeholder="Punya kode promo? Ketik di sini"
          @input="emit('update:promoInput', ($event.target as HTMLInputElement).value)"
          class="flex-1 h-11 px-3.5 rounded-2xl bg-[#F0F5F2] border border-[#E2ECE5] text-xs font-bold uppercase focus:outline-none focus:bg-white focus:border-[#0F3822]/40 focus:ring-2 focus:ring-[#0F3822]/20"
        />
        <button
          type="submit"
          :disabled="promoInput.trim().length === 0"
          class="h-11 px-5 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#174E31] active:scale-95 transition-[background-color,transform] duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          Pakai
        </button>
      </form>

      <div v-if="promoError || voucherError" class="flex items-center justify-between gap-2">
        <p class="text-[11px] font-semibold text-red-600">
          {{ promoError || voucherError }}
        </p>
        <button
          v-if="appliedPromoCode"
          type="button"
          @click="emit('remove')"
          class="text-[11px] font-bold text-gray-600 underline shrink-0 cursor-pointer"
        >
          Lepas
        </button>
      </div>

      <div class="space-y-4 max-h-[60dvh] overflow-y-auto p-1 -m-1">
        <!-- 1. DISKON PESANAN -->
        <section v-if="sortedVoucherList.length > 0" class="space-y-2">
          <div class="px-0.5">
            <h3 class="text-[11px] font-extrabold uppercase tracking-wide text-gray-500">
              Diskon Pesanan
            </h3>
          </div>

          <div class="space-y-2">
            <button
              v-for="promo in sortedVoucherList"
              :key="promo.id"
              type="button"
              :disabled="!isVoucherEligible(promo) && !isVoucherApplied(promo)"
              @click="handleVoucherClick(promo)"
              class="w-full p-3.5 rounded-2xl border text-left flex items-start justify-between gap-3 transition-[background-color,border-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
              :class="isVoucherApplied(promo)
                ? 'bg-[#F0F5F2] border-[#0F3822] ring-1 ring-inset ring-[#0F3822] cursor-pointer'
                : !isVoucherEligible(promo)
                  ? 'border-gray-200 bg-gray-50 opacity-60 cursor-not-allowed'
                  : 'border-gray-200 bg-white hover:bg-gray-50 cursor-pointer'"
            >
              <div class="min-w-0 space-y-1 flex-1">
                <p class="text-xs font-extrabold text-[#0F3822] tabular-nums">
                  {{ formatPromoBenefit(promo) }}
                </p>
                <div class="flex items-center gap-2 text-[11px] min-w-0">
                  <span class="font-mono font-bold text-gray-900 shrink-0">{{ promo.code }}</span>
                  <span class="text-gray-600 truncate">{{ promo.title }}</span>
                </div>
                <div class="flex items-center gap-2 flex-wrap text-[11px] font-medium text-gray-500 tabular-nums">
                  <span>
                    {{
                      promo.minSubtotal > 0
                        ? `Min. belanja ${formatRupiah(BigInt(promo.minSubtotal))}`
                        : 'Tanpa minimal belanja'
                    }}
                  </span>
                  <span
                    v-if="!isVoucherEligible(promo)"
                    class="text-amber-700 font-bold"
                  >
                    Tambah {{ formatRupiah(BigInt(promo.minSubtotal) - subtotal) }} lagi untuk dapat hemat ini
                  </span>
                </div>
              </div>

              <span
                v-if="isVoucherApplied(promo)"
                class="h-5 w-5 rounded-full bg-[#0F3822] text-white flex items-center justify-center shrink-0 mt-0.5"
                aria-hidden="true"
              >
                <Check class="h-3 w-3 stroke-[2.5]" />
              </span>
              <Lock
                v-else-if="!isVoucherEligible(promo)"
                class="h-4 w-4 text-gray-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span
                v-else
                class="h-5 w-5 rounded-full border-2 border-gray-300 bg-white shrink-0 mt-0.5"
                aria-hidden="true"
              />
            </button>
          </div>
        </section>

        <!-- 2. HEMAT ONGKIR -->
        <section v-if="deliveryPromoList.length > 0" class="space-y-2">
          <div class="px-0.5">
            <h3 class="text-[11px] font-extrabold uppercase tracking-wide text-gray-500">
              Hemat Ongkir
            </h3>
          </div>

          <div class="space-y-2">
            <div
              v-for="promo in deliveryPromoList"
              :key="promo.id"
              class="w-full p-3.5 rounded-2xl border flex items-start justify-between gap-3"
              :class="isAutoPromoApplied(promo)
                ? 'bg-[#F0F5F2] border-[#B9E2CC]'
                : 'bg-gray-50 border-gray-200 opacity-60'"
            >
              <div class="min-w-0 space-y-1 flex-1">
                <p
                  class="text-xs font-extrabold tabular-nums"
                  :class="isAutoPromoApplied(promo) ? 'text-[#0F3822]' : 'text-gray-700'"
                >
                  {{ formatSectionPromoBenefit(promo) }}
                </p>
                <p class="text-[11px] text-gray-600 leading-snug">{{ promo.title }}</p>
                <p
                  v-if="!isAutoPromoApplied(promo)"
                  class="text-[11px] font-bold text-amber-700"
                >
                  {{ getDeliveryPromoDisabledReason(promo) }}
                </p>
                <p v-else class="text-[11px] font-medium text-gray-500 tabular-nums">
                  {{
                    promo.minSubtotal > 0
                      ? `Min. belanja ${formatRupiah(BigInt(promo.minSubtotal))}`
                      : 'Tanpa minimal belanja'
                  }}
                </p>
              </div>

              <span
                v-if="isAutoPromoApplied(promo)"
                class="px-2 py-0.5 rounded-full bg-[#E5F4EC] border border-[#B9E2CC] text-[10px] font-extrabold text-[#0F3822] shrink-0"
              >
                Terpasang
              </span>
              <Lock
                v-else
                class="h-4 w-4 text-gray-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
            </div>
          </div>
        </section>

        <!-- 3. BONUS METODE BAYAR -->
        <section v-if="paymentPromoList.length > 0" class="space-y-2">
          <div class="px-0.5">
            <h3 class="text-[11px] font-extrabold uppercase tracking-wide text-gray-500">
              Bonus Metode Bayar
            </h3>
          </div>

          <div class="space-y-2">
            <div
              v-for="promo in paymentPromoList"
              :key="promo.id"
              class="w-full p-3.5 rounded-2xl border flex items-start justify-between gap-3"
              :class="isAutoPromoApplied(promo)
                ? 'bg-[#F0F5F2] border-[#B9E2CC]'
                : 'bg-gray-50 border-gray-200 opacity-60'"
            >
              <div class="min-w-0 space-y-1 flex-1">
                <p
                  class="text-xs font-extrabold tabular-nums"
                  :class="isAutoPromoApplied(promo) ? 'text-[#0F3822]' : 'text-gray-700'"
                >
                  {{ formatSectionPromoBenefit(promo) }}
                </p>
                <p class="text-[11px] text-gray-600 leading-snug">{{ promo.title }}</p>
                <p
                  v-if="!isAutoPromoApplied(promo)"
                  class="text-[11px] font-bold text-amber-700"
                >
                  {{ getPaymentPromoDisabledReason(promo) }}
                </p>
                <p v-else class="text-[11px] font-medium text-gray-500 tabular-nums">
                  {{
                    promo.minSubtotal > 0
                      ? `Min. belanja ${formatRupiah(BigInt(promo.minSubtotal))}`
                      : 'Tanpa minimal belanja'
                  }}
                </p>
              </div>

              <span
                v-if="isAutoPromoApplied(promo)"
                class="px-2 py-0.5 rounded-full bg-[#E5F4EC] border border-[#B9E2CC] text-[10px] font-extrabold text-[#0F3822] shrink-0"
              >
                Terpasang
              </span>
              <Lock
                v-else
                class="h-4 w-4 text-gray-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
            </div>
          </div>
        </section>

        <p
          v-if="sortedVoucherList.length === 0 && deliveryPromoList.length === 0 && paymentPromoList.length === 0"
          class="text-xs text-gray-500 text-center py-6"
        >
          Belum ada voucher atau promo yang aktif saat ini.
        </p>
      </div>
    </div>
  </BottomSheet>
</template>
