<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Banknote, Check, Coffee, FileText, ShieldCheck, X } from 'lucide-vue-next';
import BottomSheet from '@/components/BottomSheet.vue';
import { formatRupiah } from '@/api/client';
import { useToastStore } from '@/stores/toast';
import {
  getAdminPaymentMethodText,
  getItemOptionsText,
  getServiceBadgeLabel,
  isPayOnFulfillmentOrder,
  parseOrderNoteAndCod,
} from '@/utils/adminOrderHelpers';

const props = withDefaults(
  defineProps<{
    open: boolean;
    order: any | null;
    variant?: 'accept' | 'compact';
    loading?: boolean;
  }>(),
  {
    variant: 'compact',
    loading: false,
  },
);

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'confirm', prepMinutes: number): void;
  (e: 'reject', reason: string): void;
}>();

const toastStore = useToastStore();
const PREP_MINUTE_OPTIONS = [10, 15, 20, 30];
const ACCEPT_REJECT_REASONS = [
  'Stok menu habis',
  'Bahan baku sedang kosong',
  'Antrean dapur sedang penuh',
];

const selectedPrepMinutes = ref<number>(15);
const showRejectForm = ref(false);
const rejectReason = ref('');

const totalItemsCount = computed(() =>
  (props.order?.items || []).reduce((sum: number, item: any) => sum + Number(item.quantity || 1), 0),
);

const parsedNoteAndCod = computed(() =>
  parseOrderNoteAndCod(props.order?.customerNote, props.order?.totalAmount),
);

const sheetTitle = computed(() => {
  if (props.variant === 'accept') return 'Terima Pesanan';
  return props.order?.status === 'placed'
    ? 'Terima & Siapkan Pesanan'
    : 'Mulai Siapkan Pesanan';
});

const sheetDescription = computed(() => {
  if (props.variant === 'accept') {
    return `#${props.order?.orderNumber ?? ''} • ${props.order?.customerName ?? ''}`;
  }
  return `Pilih estimasi waktu penyiapan dapur untuk #${props.order?.orderNumber ?? ''}`;
});

watch(
  () => [props.open, props.order?.id] as const,
  ([isOpen]) => {
    if (isOpen) {
      selectedPrepMinutes.value = props.order?.prepEstimateMinutes || 15;
      showRejectForm.value = false;
      rejectReason.value = '';
    }
  },
  { immediate: true },
);

function handleConfirm() {
  emit('confirm', selectedPrepMinutes.value);
}

function handleReject() {
  if (!showRejectForm.value) {
    showRejectForm.value = true;
    return;
  }
  const reason = rejectReason.value.trim();
  if (!reason) {
    toastStore.error('Masukkan alasan penolakan pesanan');
    return;
  }
  emit('reject', reason);
}
</script>

<template>
  <BottomSheet
    :open="open"
    :title="sheetTitle"
    :description="sheetDescription"
    max-height-class="max-h-[90dvh]"
    content-class="p-5"
    @update:open="emit('update:open', $event)"
  >
    <template v-if="variant === 'accept'" #header="{ close }">
      <div class="flex items-start justify-between gap-3 pb-3 border-b border-gray-100">
        <div class="flex items-start gap-3 min-w-0">
          <div class="h-10 w-10 rounded-2xl bg-[#EAF2EC] text-[#0F3822] flex items-center justify-center shrink-0">
            <Coffee class="h-5 w-5" />
          </div>
          <div class="min-w-0">
            <p class="text-base font-black text-gray-900">Terima Pesanan</p>
            <p class="text-xs text-gray-500 mt-0.5 tabular-nums truncate">
              #{{ order?.orderNumber }} • {{ order?.customerName }}
            </p>
          </div>
        </div>

        <button
          type="button"
          @click="close"
          aria-label="Tutup konfirmasi terima pesanan"
          class="h-8 w-8 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center hover:bg-gray-200 transition cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <X class="h-4 w-4" />
        </button>
      </div>
    </template>

    <!-- Variant: Accept (Full summary + prep + inline reject) -->
    <div v-if="variant === 'accept' && order" class="py-4 space-y-4">
      <!-- Ringkasan Pelanggan & Item -->
      <div class="rounded-2xl bg-[#F7FAF8] border border-gray-200/80 p-3.5 space-y-2.5">
        <div class="flex items-center justify-between gap-2 text-xs">
          <span class="font-bold text-gray-900">
            {{ order.customerName }} • {{ getServiceBadgeLabel(order) }}
          </span>
          <span class="px-2 py-0.5 rounded-full bg-white border border-gray-200 text-[11px] font-bold text-gray-700 tabular-nums">
            {{ totalItemsCount }} item
          </span>
        </div>

        <!-- Ringkasan Metode Bayar & Info COD -->
        <div
          class="rounded-xl px-3 py-2 border flex flex-col gap-1"
          :class="
            isPayOnFulfillmentOrder(order) && order.paymentStatus !== 'paid'
              ? 'bg-amber-50/80 border-amber-200/80'
              : 'bg-emerald-50/80 border-emerald-200/80'
          "
        >
          <div class="flex items-center justify-between gap-2 text-xs">
            <span
              class="inline-flex items-center gap-1.5 font-extrabold"
              :class="
                isPayOnFulfillmentOrder(order) && order.paymentStatus !== 'paid'
                  ? 'text-amber-950'
                  : 'text-[#0F3822]'
              "
            >
              <Banknote
                v-if="isPayOnFulfillmentOrder(order)"
                class="h-3.5 w-3.5 text-[#C75A1F] shrink-0"
              />
              <ShieldCheck v-else class="h-3.5 w-3.5 text-[#0F3822] shrink-0" />
              <span>
                {{
                  order.paymentStatus === 'paid'
                    ? 'LUNAS'
                    : isPayOnFulfillmentOrder(order)
                      ? 'BAYAR DI TEMPAT'
                      : 'BELUM LUNAS'
                }} •
                {{ getAdminPaymentMethodText(order.paymentMethodCodeSnapshot) }}
              </span>
            </span>
            <span class="font-black text-gray-900 tabular-nums">
              {{ formatRupiah(order.totalAmount) }}
            </span>
          </div>
          <template v-if="isPayOnFulfillmentOrder(order)">
            <div
              v-if="parsedNoteAndCod.isExactCash"
              class="text-[11px] font-semibold text-emerald-800 flex items-center justify-between"
            >
              <span>Pembayaran Tunai (Historis)</span>
              <span>Uang Pas</span>
            </div>
            <div
              v-else-if="parsedNoteAndCod.codPaidAmount"
              class="text-[11px] font-semibold text-amber-900 flex items-center justify-between tabular-nums"
            >
              <span>Bayar {{ formatRupiah(parsedNoteAndCod.codPaidAmount) }}</span>
              <span v-if="parsedNoteAndCod.codChangeAmount > 0">
                Kembalian {{ formatRupiah(parsedNoteAndCod.codChangeAmount) }}
              </span>
              <span v-else>Uang Pas</span>
            </div>
          </template>
        </div>

        <div class="divide-y divide-gray-200/60 border-t border-gray-200/60 pt-2">
          <div
            v-for="(item, idx) in order.items || []"
            :key="item.id || `accept-item-${idx}`"
            class="py-1.5 first:pt-0 last:pb-0 flex items-start justify-between gap-2 text-xs"
          >
            <div class="min-w-0">
              <p class="font-semibold text-gray-900">
                <span class="tabular-nums">{{ item.quantity }}x</span> {{ item.productNameSnapshot }}
              </p>
              <p v-if="getItemOptionsText(item)" class="text-[11px] text-gray-500">
                {{ getItemOptionsText(item) }}
              </p>
              <p v-if="item.note" class="text-[11px] font-medium text-amber-800 mt-0.5">
                Catatan item: {{ item.note }}
              </p>
            </div>
          </div>
        </div>

        <div
          v-if="parsedNoteAndCod.cleanNote"
          class="rounded-xl bg-amber-50/80 border border-amber-200/80 px-3 py-2 flex items-start gap-2 text-xs text-amber-950"
        >
          <FileText class="h-3.5 w-3.5 text-amber-700 shrink-0 mt-0.5" />
          <p class="leading-snug">
            <strong class="font-bold">Catatan Pelanggan:</strong>
            {{ parsedNoteAndCod.cleanNote }}
          </p>
        </div>
      </div>

      <!-- Estimasi Waktu Siap -->
      <div class="space-y-2">
        <p class="text-xs font-black text-gray-900">Estimasi Waktu Siap</p>
        <div class="grid grid-cols-4 gap-2">
          <button
            v-for="minutes in PREP_MINUTE_OPTIONS"
            :key="minutes"
            type="button"
            @click="selectedPrepMinutes = minutes"
            class="h-10 rounded-full text-xs font-extrabold border transition cursor-pointer tabular-nums"
            :class="
              selectedPrepMinutes === minutes
                ? 'bg-[#0F3822] text-white border-[#0F3822]'
                : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
            "
          >
            {{ minutes }} mnt
          </button>
        </div>
      </div>

      <!-- Form Tolak / Stok Habis -->
      <div v-if="showRejectForm" class="rounded-2xl bg-rose-50/70 border border-rose-200/80 p-3.5 space-y-2.5">
        <label for="accept-reject-reason" class="block text-xs font-bold text-rose-900">
          Alasan Penolakan / Stok Habis
        </label>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="preset in ACCEPT_REJECT_REASONS"
            :key="preset"
            type="button"
            @click="rejectReason = preset"
            class="px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer"
            :class="
              rejectReason === preset
                ? 'bg-rose-700 text-white border-rose-700'
                : 'bg-white text-rose-800 border-rose-200 hover:bg-rose-100/60'
            "
          >
            {{ preset }}
          </button>
        </div>
        <input
          id="accept-reject-reason"
          v-model="rejectReason"
          type="text"
          placeholder="Tulis alasan penolakan pesanan..."
          class="w-full h-10 px-3 rounded-xl border border-rose-200 bg-white text-xs text-gray-900 focus:outline-none focus:border-rose-500"
        />
      </div>
    </div>

    <!-- Variant: Compact (Detail View) -->
    <div v-else class="space-y-4">
      <div class="space-y-2">
        <p class="text-xs font-black text-gray-900">Estimasi Waktu Siap</p>
        <div class="grid grid-cols-4 gap-2">
          <button
            v-for="minutes in PREP_MINUTE_OPTIONS"
            :key="minutes"
            type="button"
            @click="selectedPrepMinutes = minutes"
            class="h-10 rounded-full text-xs font-extrabold border transition cursor-pointer tabular-nums"
            :class="
              selectedPrepMinutes === minutes
                ? 'bg-[#0F3822] text-white border-[#0F3822]'
                : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
            "
          >
            {{ minutes }} mnt
          </button>
        </div>
      </div>
    </div>

    <template #footer>
      <div
        v-if="variant === 'accept'"
        class="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-2"
      >
        <button
          type="button"
          :disabled="loading"
          @click="handleConfirm"
          class="w-full h-11 rounded-full bg-[#0F3822] text-white text-xs font-extrabold flex items-center justify-center gap-2 hover:bg-[#18492E] transition disabled:opacity-60 cursor-pointer"
        >
          <Check class="h-4 w-4" />
          <span>Terima &amp; Mulai Siapkan</span>
        </button>
        <button
          type="button"
          :disabled="loading"
          @click="handleReject"
          class="w-full h-10 rounded-full border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-rose-100 transition disabled:opacity-60 cursor-pointer"
        >
          <X class="h-3.5 w-3.5" />
          <span>{{ showRejectForm ? 'Konfirmasi Tolak Pesanan' : 'Tolak / Stok Habis' }}</span>
        </button>
      </div>
      <div
        v-else
        class="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] flex gap-2.5"
      >
        <button
          type="button"
          :disabled="loading"
          @click="emit('update:open', false)"
          class="flex-1 h-11 rounded-full border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-60 cursor-pointer"
        >
          Batal
        </button>
        <button
          type="button"
          :disabled="loading"
          @click="handleConfirm"
          class="flex-2 h-11 rounded-full bg-[#0F3822] hover:bg-[#18492E] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
        >
          <Check class="h-4 w-4" />
          <span>{{ loading ? 'Memproses...' : 'Mulai Siapkan Sekarang' }}</span>
        </button>
      </div>
    </template>
  </BottomSheet>
</template>
