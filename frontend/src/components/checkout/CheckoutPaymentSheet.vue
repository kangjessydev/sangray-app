<script setup lang="ts">
import { ref, watch } from 'vue';
import { HelpCircle } from 'lucide-vue-next';
import BottomSheet from '@/components/BottomSheet.vue';
import PaymentMethodLogo from '@/components/payment/PaymentMethodLogo.vue';
import { formatRupiah } from '@/api/client';
import type { PaymentMethodItem } from '@/utils/shippingPaymentApi';

const props = defineProps<{
  open: boolean;
  paymentMethodCode: string;
  dynamicPaymentMethods?: PaymentMethodItem[];
  grandTotal?: bigint;
  qrisEnabled: boolean;
  bankTransferEnabled: boolean;
  codEnabled: boolean;
  isCodAllowed: boolean;
  codBlockedReason?: string | null;
  qrisPromoBadge: string | null;
  bankPromoBadge: string | null;
  cashPromoBadge: string | null;
  getPromoBadge?: (code: string) => string | null;
  loadError?: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'select', method: string): void;
  (e: 'retry'): void;
}>();

const openTooltipCode = ref<string | null>(null);

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) openTooltipCode.value = null;
  },
);

function getMethodDisabledReason(m: PaymentMethodItem): string | null {
  const total = props.grandTotal ?? 0n;
  if (m.minOrderAmount && /^\d+$/.test(m.minOrderAmount)) {
    const minVal = BigInt(m.minOrderAmount);
    if (total < minVal) {
      return `Minimal total pesanan ${formatRupiah(minVal)}`;
    }
  }
  if (m.maxOrderAmount && /^\d+$/.test(m.maxOrderAmount)) {
    const maxVal = BigInt(m.maxOrderAmount);
    if (total > maxVal) {
      return `Maksimal total pesanan ${formatRupiah(maxVal)}. Pilih metode non-tunai lainnya.`;
    }
  }
  return null;
}

function resolvePromoBadge(code: string): string | null {
  if (props.getPromoBadge) return props.getPromoBadge(code);
  if (code === 'gopay_qris') return props.qrisPromoBadge;
  if (code === 'bank_transfer') return props.bankPromoBadge;
  if (code === 'cash') return props.cashPromoBadge;
  return null;
}

function selectMethod(method: string) {
  emit('select', method);
  emit('update:open', false);
}

function onMethodClick(item: PaymentMethodItem) {
  if (getMethodDisabledReason(item)) {
    openTooltipCode.value = openTooltipCode.value === item.code ? null : item.code;
    return;
  }
  openTooltipCode.value = null;
  selectMethod(item.code);
}
</script>

<template>
  <BottomSheet
    :open="open"
    title="Pilih Pembayaran"
    :show-close-button="true"
    close-label="Tutup"
    @update:open="emit('update:open', $event)"
  >
    <!-- Daftar Metode Dinamis dari Server (ADR-013) -->
    <div
      v-if="dynamicPaymentMethods && dynamicPaymentMethods.length > 0"
      class="space-y-2.5"
      @click="openTooltipCode = null"
    >
      <div
        v-for="item in dynamicPaymentMethods"
        :key="item.id"
        class="relative"
      >
        <button
          type="button"
          :aria-disabled="Boolean(getMethodDisabledReason(item))"
          :aria-expanded="getMethodDisabledReason(item) ? openTooltipCode === item.code : undefined"
          @click.stop="onMethodClick(item)"
          class="w-full p-3.5 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer text-left transition-[background-color,border-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          :class="getMethodDisabledReason(item)
            ? 'bg-gray-50 border-gray-200 text-gray-400 hover:bg-gray-100/80'
            : paymentMethodCode === item.code
              ? 'bg-[#F0F5F2] border-[#0F3822] ring-1 ring-inset ring-[#0F3822]'
              : 'bg-white border-gray-200 hover:bg-gray-50'"
        >
          <div class="flex items-center gap-3 min-w-0">
            <PaymentMethodLogo
              :logo-url="item.config?.logoUrl"
              :archetype="item.archetype"
              :alt="item.name"
              :disabled="Boolean(getMethodDisabledReason(item))"
              size="md"
            />

            <div class="min-w-0">
              <div class="flex items-center gap-1.5 flex-wrap">
                <p
                  class="text-xs font-extrabold"
                  :class="getMethodDisabledReason(item) ? 'text-gray-500' : 'text-gray-900'"
                >
                  {{ item.name }}
                </p>
                <span
                  v-if="!getMethodDisabledReason(item) && resolvePromoBadge(item.code)"
                  class="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[9px] font-bold tabular-nums"
                >
                  {{ resolvePromoBadge(item.code) }}
                </span>
              </div>
              <p
                class="text-[11px] mt-0.5 leading-snug"
                :class="getMethodDisabledReason(item) ? 'text-gray-400' : 'text-gray-500'"
              >
                {{
                  item.description ||
                    item.config?.instruction ||
                    (item.archetype === 'pay_on_fulfillment'
                      ? 'Bayar tunai langsung saat serah terima'
                      : 'Unggah bukti pembayaran setelah checkout')
                }}
              </p>
            </div>
          </div>

          <HelpCircle
            v-if="getMethodDisabledReason(item)"
            class="h-4 w-4 text-gray-400 shrink-0"
            aria-hidden="true"
          />
          <span
            v-else
            class="h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors"
            :class="paymentMethodCode === item.code
              ? 'border-[#0F3822] bg-[#0F3822]'
              : 'border-gray-300 bg-white'"
            aria-hidden="true"
          >
            <span
              v-if="paymentMethodCode === item.code"
              class="h-2 w-2 rounded-full bg-white"
            />
          </span>
        </button>

        <Transition
          enter-active-class="transition-[opacity,transform] duration-150 ease-out"
          enter-from-class="opacity-0 -translate-y-1 scale-95"
          enter-to-class="opacity-100 translate-y-0 scale-100"
          leave-active-class="transition-[opacity,transform] duration-100 ease-in"
          leave-from-class="opacity-100 translate-y-0 scale-100"
          leave-to-class="opacity-0 -translate-y-1 scale-95"
        >
          <div
            v-if="getMethodDisabledReason(item) && openTooltipCode === item.code"
            role="tooltip"
            @click.stop
            class="absolute z-30 top-full right-0 mt-1.5 w-60 max-w-[calc(100vw-3rem)] rounded-xl bg-gray-900 text-white px-3 py-2 text-[11px] font-medium leading-snug shadow-lg"
          >
            <span
              class="absolute -top-1 right-4 h-2 w-2 rotate-45 bg-gray-900"
              aria-hidden="true"
            />
            {{ getMethodDisabledReason(item) }}
          </div>
        </Transition>
      </div>
    </div>

    <!-- Empty state jujur saat kafe belum mengatur metode pembayaran atau gagal memuat -->
    <div
      v-else
      class="rounded-2xl bg-[#F7FAF8] border border-gray-200/80 px-4 py-5 text-center space-y-2"
    >
      <p class="text-xs font-extrabold text-gray-800">
        {{ loadError ? 'Gagal Memuat Metode Pembayaran' : 'Metode Pembayaran Belum Tersedia' }}
      </p>
      <p class="text-[11px] font-medium text-gray-500 leading-relaxed">
        {{
          loadError
            ? 'Koneksi ke server terganggu saat mengambil daftar metode pembayaran.'
            : 'Kafe belum mengaktifkan metode pembayaran untuk layanan ini. Silakan hubungi kasir atau coba beberapa saat lagi.'
        }}
      </p>
      <button
        v-if="loadError"
        type="button"
        @click="emit('retry')"
        class="mt-1 inline-flex items-center justify-center px-4 h-9 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer"
      >
        Coba Lagi
      </button>
    </div>
  </BottomSheet>
</template>
