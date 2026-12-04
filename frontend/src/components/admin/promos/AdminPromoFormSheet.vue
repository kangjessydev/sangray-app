<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Loader2,
  ShieldAlert,
} from 'lucide-vue-next';
import BottomSheet from '@/components/BottomSheet.vue';
import DatePickerField from '@/components/DatePickerField.vue';
import { useToastStore } from '@/stores/toast';
import {
  fetchAdminPaymentMethods,
  fetchAdminShippingMethods,
  type PaymentMethodItem,
  type ShippingMethodItem,
} from '@/utils/shippingPaymentApi';
import {
  simulatePromoMargin,
  type PromoMarginStatus,
  type V2DiscountType,
  type V2PromoInput,
  type V2PromoRule,
  type V2PromoType,
  type V2TargetDeliveryType,
  type V2TargetPaymentMethod,
} from '@/utils/promoStorage';
import { formatRp, formatThousands, parseDigits } from '@/composables/useAdminPromos';

const FORM_PROMO_TYPES: { value: V2PromoType; label: string }[] = [
  { value: 'voucher', label: 'Voucher' },
  { value: 'payment_method', label: 'Metode Bayar' },
  { value: 'delivery', label: 'Ongkir' },
  { value: 'exit_intent', label: 'Exit-Intent' },
];

const PAYMENT_TARGET_OPTIONS: { value: V2TargetPaymentMethod; label: string }[] = [
  { value: 'gopay_qris', label: 'QRIS' },
  { value: 'bank_transfer', label: 'Transfer Bank' },
];

const DELIVERY_TARGET_OPTIONS: { value: V2TargetDeliveryType | 'all'; label: string }[] = [
  { value: 'all', label: 'Semua Antar' },
  { value: 'cafe_courier', label: 'Kurir Kafe' },
  { value: 'gosend_estimate', label: 'Estimasi GoSend' },
];

const EXIT_COUNTDOWN_OPTIONS: { value: number; label: string }[] = [
  { value: 180, label: '3 mnt' },
  { value: 300, label: '5 mnt' },
  { value: 600, label: '10 mnt' },
];

const props = defineProps<{
  open: boolean;
  editingPromo: V2PromoRule | null;
  allPromos: V2PromoRule[];
  sampleDeliveryFee: number;
  isSaving: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'submit', payload: V2PromoInput): void;
}>();

const toastStore = useToastStore();

const draftPromoType = ref<V2PromoType>('voucher');
const draftCode = ref('');
const draftTitle = ref('');
const draftDescription = ref('');
const draftValidUntil = ref('');
const draftTerms = ref('');
const draftHowToUse = ref('');
const draftDiscountType = ref<V2DiscountType>('fixed');
const draftDiscountValueInput = ref('5.000');
const draftMaxDiscountInput = ref('');
const draftMinSubtotalInput = ref('');
const draftIsStackable = ref(true);
const draftTargetPayment = ref<V2TargetPaymentMethod>('gopay_qris');
const draftTargetDelivery = ref<V2TargetDeliveryType | 'all'>('all');
const draftCountdownSeconds = ref(300);
const draftIsActive = ref(true);
const draftSendNotification = ref(false);

const dynamicPaymentMethods = ref<PaymentMethodItem[]>([]);
const dynamicShippingMethods = ref<ShippingMethodItem[]>([]);

const todayWibIso = computed(() =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date()),
);

const paymentTargetOptions = computed<{ value: string; label: string }[]>(() => {
  const activeCashless = dynamicPaymentMethods.value.filter(
    (m) => m.isActive && m.archetype !== 'pay_on_fulfillment',
  );
  if (activeCashless.length > 0) {
    return activeCashless.map((m) => ({ value: m.code, label: m.name }));
  }
  return PAYMENT_TARGET_OPTIONS;
});

const deliveryTargetOptions = computed<{ value: string; label: string }[]>(() => {
  const deliveryOnly = dynamicShippingMethods.value.filter(
    (m) => m.fulfillmentKind !== 'pickup',
  );
  if (deliveryOnly.length > 0) {
    return [
      { value: 'all', label: 'Semua Antar' },
      ...deliveryOnly.map((m) => ({ value: m.code, label: m.name })),
    ];
  }
  return DELIVERY_TARGET_OPTIONS;
});

async function loadDynamicTargetMethods(): Promise<void> {
  try {
    const [pm, sm] = await Promise.all([
      fetchAdminPaymentMethods(),
      fetchAdminShippingMethods(),
    ]);
    dynamicPaymentMethods.value = Array.isArray(pm) ? pm : [];
    dynamicShippingMethods.value = Array.isArray(sm) ? sm : [];
    if (
      !props.editingPromo &&
      dynamicPaymentMethods.value.length > 0 &&
      !dynamicPaymentMethods.value.some((m) => m.code === draftTargetPayment.value)
    ) {
      draftTargetPayment.value = dynamicPaymentMethods.value[0].code;
    }
  } catch {
    // Pertahankan opsi default jika gagal memuat daftar dinamis
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      void loadDynamicTargetMethods();
    }
  },
  { immediate: true },
);

const simMarginPercentInput = ref('45');
const simSampleSubtotalInput = ref('50.000');

function resetDraftFromProps(): void {
  const promo = props.editingPromo;
  if (!promo) {
    draftPromoType.value = 'voucher';
    draftCode.value = '';
    draftTitle.value = '';
    draftDescription.value = '';
    draftValidUntil.value = '';
    draftTerms.value = '';
    draftHowToUse.value = '';
    draftDiscountType.value = 'fixed';
    draftDiscountValueInput.value = '5.000';
    draftMaxDiscountInput.value = '';
    draftMinSubtotalInput.value = '';
    draftIsStackable.value = true;
    draftTargetPayment.value = 'gopay_qris';
    draftTargetDelivery.value = 'all';
    draftCountdownSeconds.value = 300;
    draftIsActive.value = true;
    draftSendNotification.value = false;
    simMarginPercentInput.value = '45';
    simSampleSubtotalInput.value = '50.000';
    return;
  }

  draftPromoType.value = promo.promoType;
  draftCode.value = promo.code;
  draftTitle.value = promo.title;
  draftDescription.value = promo.description;
  draftValidUntil.value = promo.validUntil ?? '';
  draftTerms.value = promo.terms ?? '';
  draftHowToUse.value = promo.howToUse ?? '';
  draftDiscountType.value = promo.discountType;
  draftDiscountValueInput.value =
    promo.discountType === 'fixed'
      ? formatThousands(promo.discountValue)
      : String(promo.discountValue);
  draftMaxDiscountInput.value =
    promo.maxDiscountAmount && promo.maxDiscountAmount > 0
      ? formatThousands(promo.maxDiscountAmount)
      : '';
  draftMinSubtotalInput.value = promo.minSubtotal > 0 ? formatThousands(promo.minSubtotal) : '';
  draftIsStackable.value = promo.isStackable;
  draftTargetPayment.value = promo.targetPaymentMethod ?? 'gopay_qris';
  draftTargetDelivery.value = promo.targetDeliveryType ?? 'all';
  draftCountdownSeconds.value = promo.countdownSeconds || 300;
  draftIsActive.value = promo.isActive;
  draftSendNotification.value = false;
  simMarginPercentInput.value = '45';
  simSampleSubtotalInput.value =
    promo.minSubtotal > 50000 ? formatThousands(promo.minSubtotal) : '50.000';
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      resetDraftFromProps();
    }
  },
);

function onDiscountValueInput(event: Event): void {
  const target = event.target as HTMLInputElement;
  if (draftDiscountType.value === 'fixed') {
    const formatted = formatThousands(target.value);
    draftDiscountValueInput.value = formatted;
    target.value = formatted;
  } else {
    const digits = target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
    const clamped = digits ? String(Math.min(100, Number(digits))) : '';
    draftDiscountValueInput.value = clamped;
    target.value = clamped;
  }
}

function onMaxDiscountInput(event: Event): void {
  const target = event.target as HTMLInputElement;
  const formatted = formatThousands(target.value);
  draftMaxDiscountInput.value = formatted;
  target.value = formatted;
}

function onMinSubtotalInput(event: Event): void {
  const target = event.target as HTMLInputElement;
  const formatted = formatThousands(target.value);
  draftMinSubtotalInput.value = formatted;
  target.value = formatted;
}

function onSimMarginInput(event: Event): void {
  const target = event.target as HTMLInputElement;
  const digits = target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  const clamped = digits ? String(Math.min(100, Number(digits))) : '';
  simMarginPercentInput.value = clamped;
  target.value = clamped;
}

function onSimSubtotalInput(event: Event): void {
  const target = event.target as HTMLInputElement;
  const formatted = formatThousands(target.value);
  simSampleSubtotalInput.value = formatted;
  target.value = formatted;
}

function switchDiscountType(nextType: V2DiscountType): void {
  if (draftDiscountType.value === nextType) return;
  draftDiscountType.value = nextType;
  if (nextType === 'percentage') {
    const current = parseDigits(draftDiscountValueInput.value);
    draftDiscountValueInput.value = current > 100 || current <= 0 ? '10' : String(current);
  } else {
    const current = parseDigits(draftDiscountValueInput.value);
    draftDiscountValueInput.value =
      current > 0 && current <= 100 ? '5.000' : formatThousands(current);
    draftMaxDiscountInput.value = '';
  }
}

function buildDraftPromoRule(): V2PromoRule {
  const discountValue =
    draftDiscountType.value === 'percentage'
      ? Math.min(100, Math.max(0, parseDigits(draftDiscountValueInput.value)))
      : parseDigits(draftDiscountValueInput.value);
  const maxDiscountRaw = parseDigits(draftMaxDiscountInput.value);

  return {
    id: props.editingPromo?.id ?? 'draft-preview',
    code: draftCode.value.trim().toUpperCase() || 'DRAFT',
    title: draftTitle.value.trim() || 'Draft Promo',
    description: draftDescription.value.trim(),
    promoType: draftPromoType.value,
    discountType: draftDiscountType.value,
    discountValue,
    maxDiscountAmount:
      draftDiscountType.value === 'percentage' && maxDiscountRaw > 0 ? maxDiscountRaw : null,
    minSubtotal: parseDigits(draftMinSubtotalInput.value),
    isStackable: draftIsStackable.value,
    targetPaymentMethod:
      draftPromoType.value === 'payment_method' ? draftTargetPayment.value : null,
    targetDeliveryType:
      draftPromoType.value === 'delivery' && draftTargetDelivery.value !== 'all'
        ? draftTargetDelivery.value
        : null,
    countdownSeconds: draftPromoType.value === 'exit_intent' ? draftCountdownSeconds.value : 300,
    isActive: draftIsActive.value,
    createdAt: new Date().toISOString(),
    validUntil: draftValidUntil.value.trim() || null,
    terms: draftTerms.value.trim(),
    howToUse: draftHowToUse.value.trim(),
  };
}

const marginSimulation = computed(() => {
  const draftPromo = buildDraftPromoRule();
  const marginPercent = Math.min(100, Math.max(0, parseDigits(simMarginPercentInput.value)));
  const sampleSubtotal = parseDigits(simSampleSubtotalInput.value);

  return simulatePromoMargin({
    promo: draftPromo,
    allPromos: props.allPromos,
    sampleSubtotal,
    sampleDeliveryFee: props.sampleDeliveryFee,
    marginPercent,
  });
});

function simulationStatusMeta(status: PromoMarginStatus): {
  label: string;
  desc: string;
  cardClass: string;
  badgeClass: string;
} {
  if (status === 'aman') {
    return {
      label: 'Aman',
      desc: 'Margin masih sehat setelah potongan promo.',
      cardClass: 'bg-emerald-50 border-emerald-200 text-emerald-900',
      badgeClass: 'bg-emerald-600 text-white',
    };
  }
  if (status === 'tipis') {
    return {
      label: 'Margin Tipis',
      desc: 'Laba bersih di bawah 35% dari margin kotor. Pantau kombinasi promo.',
      cardClass: 'bg-amber-50 border-amber-200 text-amber-900',
      badgeClass: 'bg-amber-600 text-white',
    };
  }
  return {
    label: 'Berisiko Nombok',
    desc: 'Total potongan menyamai atau melebihi margin kotor pada contoh belanja ini.',
    cardClass: 'bg-rose-50 border-rose-200 text-rose-900',
    badgeClass: 'bg-rose-600 text-white',
  };
}

function handleSubmit(): void {
  if (props.isSaving) return;

  const cleanCode = draftCode.value.trim().toUpperCase().replace(/\s+/g, '');
  const cleanTitle = draftTitle.value.trim();
  const discountValue = parseDigits(draftDiscountValueInput.value);

  if (cleanCode.length < 2) {
    toastStore.error('Kode promo minimal 2 karakter');
    return;
  }
  if (!cleanTitle) {
    toastStore.error('Judul promo wajib diisi');
    return;
  }
  if (discountValue <= 0) {
    toastStore.error('Nilai potongan harus lebih dari 0');
    return;
  }
  if (draftDiscountType.value === 'percentage' && discountValue > 100) {
    toastStore.error('Persentase potongan maksimal 100%');
    return;
  }

  const cleanValidUntil = draftValidUntil.value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleanValidUntil) && cleanValidUntil < todayWibIso.value) {
    toastStore.error('Tanggal berakhir promo tidak boleh di masa lalu (WIB).');
    return;
  }

  const editingId = props.editingPromo?.id ?? null;
  const duplicate = props.allPromos.find(
    (p) => p.code.toUpperCase() === cleanCode && p.id !== editingId,
  );
  if (duplicate) {
    toastStore.error(`Kode promo ${cleanCode} sudah digunakan`);
    return;
  }

  const maxDiscountRaw = parseDigits(draftMaxDiscountInput.value);
  const input: V2PromoInput = {
    id: editingId ?? undefined,
    code: cleanCode,
    title: cleanTitle,
    description: draftDescription.value.trim(),
    promoType: draftPromoType.value,
    discountType: draftDiscountType.value,
    discountValue,
    maxDiscountAmount:
      draftDiscountType.value === 'percentage' && maxDiscountRaw > 0 ? maxDiscountRaw : null,
    minSubtotal: parseDigits(draftMinSubtotalInput.value),
    isStackable: draftIsStackable.value,
    targetPaymentMethod:
      draftPromoType.value === 'payment_method' ? draftTargetPayment.value : null,
    targetDeliveryType:
      draftPromoType.value === 'delivery' && draftTargetDelivery.value !== 'all'
        ? draftTargetDelivery.value
        : null,
    countdownSeconds: draftPromoType.value === 'exit_intent' ? draftCountdownSeconds.value : 300,
    isActive: draftIsActive.value,
    sendNotification: draftSendNotification.value,
    validUntil: draftValidUntil.value.trim() || null,
    terms: draftTerms.value.trim(),
    howToUse: draftHowToUse.value.trim(),
  };

  emit('submit', input);
}
</script>

<template>
  <BottomSheet
    :open="open"
    @update:open="emit('update:open', $event)"
    :title="editingPromo ? 'Edit Aturan Promo' : 'Tambah Promo Baru'"
    description="Atur potongan, syarat gabung, masa berlaku, & cek simulasi margin."
    show-close-button
    expandable
    initial-snap="full"
    content-class="px-5 pt-3 pb-0"
  >
    <div class="space-y-4 pb-4">
      <!-- Jenis Promo (Wrapping Chip) -->
      <div class="space-y-1.5">
        <p class="text-xs font-bold text-gray-700">Jenis Promo</p>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="opt in FORM_PROMO_TYPES"
            :key="opt.value"
            type="button"
            @click="draftPromoType = opt.value"
            :class="[
              'px-3 py-1.5 rounded-full text-xs font-bold border transition-colors duration-150 cursor-pointer',
              draftPromoType === opt.value
                ? 'bg-[#0F3822] text-white border-[#0F3822]'
                : 'bg-[#F7FAF8] text-gray-700 border-gray-200 hover:bg-gray-100',
            ]"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <!-- Kode & Judul -->
      <div class="grid grid-cols-1 gap-3">
        <div>
          <label for="promo-code" class="block text-xs font-bold text-gray-700 mb-1">
            Kode Promo
          </label>
          <input
            id="promo-code"
            v-model="draftCode"
            type="text"
            placeholder="Contoh: SOREANG5"
            class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] font-mono font-bold uppercase text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0F3822]/20 focus:border-[#0F3822] focus:bg-white"
          />
        </div>

        <div>
          <label for="promo-title" class="block text-xs font-bold text-gray-700 mb-1">
            Judul Promo
          </label>
          <input
            id="promo-title"
            v-model="draftTitle"
            type="text"
            placeholder="Contoh: Diskon Warga Soreang Rp 5rb"
            class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0F3822]/20 focus:border-[#0F3822] focus:bg-white"
          />
        </div>

        <div>
          <label for="promo-desc" class="block text-xs font-bold text-gray-700 mb-1">
            Deskripsi (opsional)
          </label>
          <textarea
            id="promo-desc"
            v-model="draftDescription"
            rows="2"
            placeholder="Penjelasan singkat syarat promo untuk pelanggan..."
            class="w-full px-3.5 py-2.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0F3822]/20 focus:border-[#0F3822] focus:bg-white resize-none"
          />
        </div>
      </div>

      <!-- Tipe Potongan (Segmented Control) -->
      <div class="space-y-1.5">
        <p class="text-xs font-bold text-gray-700">Tipe Potongan</p>
        <div class="grid grid-cols-2 p-1 rounded-2xl bg-[#F7FAF8] border border-gray-200/80 gap-1">
          <button
            type="button"
            @click="switchDiscountType('fixed')"
            :class="[
              'py-2 rounded-xl text-xs font-bold transition-colors duration-150 cursor-pointer',
              draftDiscountType === 'fixed'
                ? 'bg-[#0F3822] text-white shadow-sm'
                : 'text-gray-600 hover:text-gray-900',
            ]"
          >
            Nominal Rp
          </button>
          <button
            type="button"
            @click="switchDiscountType('percentage')"
            :class="[
              'py-2 rounded-xl text-xs font-bold transition-colors duration-150 cursor-pointer',
              draftDiscountType === 'percentage'
                ? 'bg-[#0F3822] text-white shadow-sm'
                : 'text-gray-600 hover:text-gray-900',
            ]"
          >
            Persen %
          </button>
        </div>
      </div>

      <!-- Nilai Potongan & Maks Potongan -->
      <div class="grid grid-cols-2 gap-3">
        <div :class="draftDiscountType === 'fixed' ? 'col-span-2' : 'col-span-1'">
          <label for="promo-value" class="block text-xs font-bold text-gray-700 mb-1">
            {{ draftDiscountType === 'fixed' ? 'Nilai Potongan (Rp)' : 'Persentase (%)' }}
          </label>
          <div class="relative">
            <span
              v-if="draftDiscountType === 'fixed'"
              class="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-500"
            >
              Rp
            </span>
            <input
              id="promo-value"
              :value="draftDiscountValueInput"
              @input="onDiscountValueInput"
              type="text"
              inputmode="numeric"
              :placeholder="draftDiscountType === 'fixed' ? '5.000' : '15'"
              :class="[
                'w-full h-11 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-sm font-bold text-gray-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F3822]/20 focus:border-[#0F3822] focus:bg-white',
                draftDiscountType === 'fixed' ? 'pl-10 pr-3.5' : 'pl-3.5 pr-9',
              ]"
            />
            <span
              v-if="draftDiscountType === 'percentage'"
              class="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-500"
            >
              %
            </span>
          </div>
        </div>

        <div v-if="draftDiscountType === 'percentage'">
          <label for="promo-max" class="block text-xs font-bold text-gray-700 mb-1">
            Maks Potongan (Rp)
          </label>
          <div class="relative">
            <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-500">
              Rp
            </span>
            <input
              id="promo-max"
              :value="draftMaxDiscountInput"
              @input="onMaxDiscountInput"
              type="text"
              inputmode="numeric"
              placeholder="Tanpa batas"
              class="w-full h-11 pl-10 pr-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-sm font-bold text-gray-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F3822]/20 focus:border-[#0F3822] focus:bg-white"
            />
          </div>
        </div>
      </div>

      <!-- Min Belanja -->
      <div>
        <label for="promo-min-subtotal" class="block text-xs font-bold text-gray-700 mb-1">
          Minimal Belanja (Rp)
        </label>
        <div class="relative">
          <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-500">
            Rp
          </span>
          <input
            id="promo-min-subtotal"
            :value="draftMinSubtotalInput"
            @input="onMinSubtotalInput"
            type="text"
            inputmode="numeric"
            placeholder="0 (Tanpa minimal)"
            class="w-full h-11 pl-10 pr-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-sm font-bold text-gray-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F3822]/20 focus:border-[#0F3822] focus:bg-white"
          />
        </div>
      </div>

      <!-- Aturan Gabung (Segmented Control) -->
      <div class="space-y-1.5">
        <p class="text-xs font-bold text-gray-700">Aturan Gabung Promo</p>
        <div class="grid grid-cols-2 p-1 rounded-2xl bg-[#F7FAF8] border border-gray-200/80 gap-1">
          <button
            type="button"
            @click="draftIsStackable = true"
            :class="[
              'py-2 rounded-xl text-xs font-bold transition-colors duration-150 cursor-pointer',
              draftIsStackable
                ? 'bg-[#0F3822] text-white shadow-sm'
                : 'text-gray-600 hover:text-gray-900',
            ]"
          >
            Boleh Digabung
          </button>
          <button
            type="button"
            @click="draftIsStackable = false"
            :class="[
              'py-2 rounded-xl text-xs font-bold transition-colors duration-150 cursor-pointer',
              !draftIsStackable
                ? 'bg-[#0F3822] text-white shadow-sm'
                : 'text-gray-600 hover:text-gray-900',
            ]"
          >
            Eksklusif
          </button>
        </div>
      </div>

      <!-- Field Kondisional: Metode Bayar -->
      <div v-if="draftPromoType === 'payment_method'" class="space-y-1.5">
        <p class="text-xs font-bold text-gray-700">Target Metode Pembayaran</p>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="opt in paymentTargetOptions"
            :key="opt.value"
            type="button"
            @click="draftTargetPayment = opt.value"
            :class="[
              'px-3 py-1.5 rounded-full text-xs font-bold border transition-colors duration-150 cursor-pointer',
              draftTargetPayment === opt.value
                ? 'bg-[#0F3822] text-white border-[#0F3822]'
                : 'bg-[#F7FAF8] text-gray-700 border-gray-200 hover:bg-gray-100',
            ]"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <!-- Field Kondisional: Target Pengiriman -->
      <div v-if="draftPromoType === 'delivery'" class="space-y-1.5">
        <p class="text-xs font-bold text-gray-700">Target Pengiriman</p>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="opt in deliveryTargetOptions"
            :key="opt.value"
            type="button"
            @click="draftTargetDelivery = opt.value"
            :class="[
              'px-3 py-1.5 rounded-full text-xs font-bold border transition-colors duration-150 cursor-pointer',
              draftTargetDelivery === opt.value
                ? 'bg-[#0F3822] text-white border-[#0F3822]'
                : 'bg-[#F7FAF8] text-gray-700 border-gray-200 hover:bg-gray-100',
            ]"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <!-- Field Kondisional: Durasi Exit-Intent -->
      <div v-if="draftPromoType === 'exit_intent'" class="space-y-1.5">
        <p class="text-xs font-bold text-gray-700">Durasi Countdown Exit-Intent</p>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="opt in EXIT_COUNTDOWN_OPTIONS"
            :key="opt.value"
            type="button"
            @click="draftCountdownSeconds = opt.value"
            :class="[
              'px-3 py-1.5 rounded-full text-xs font-bold border transition-colors duration-150 tabular-nums cursor-pointer',
              draftCountdownSeconds === opt.value
                ? 'bg-[#0F3822] text-white border-[#0F3822]'
                : 'bg-[#F7FAF8] text-gray-700 border-gray-200 hover:bg-gray-100',
            ]"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <!-- Masa Berlaku, S&K Tambahan, & Cara Pakai -->
      <div class="space-y-3">
        <div>
          <div class="flex items-center justify-between gap-2 mb-1">
            <label for="promo-valid-until" class="block text-xs font-bold text-gray-700">
              Masa Berlaku (opsional)
            </label>
            <button
              v-if="draftValidUntil"
              type="button"
              @click="draftValidUntil = ''"
              class="text-[11px] font-bold text-[#0F3822] hover:underline cursor-pointer"
            >
              Jadikan Berlaku Setiap Hari
            </button>
          </div>
          <DatePickerField
            id="promo-valid-until"
            v-model="draftValidUntil"
            :min-value="todayWibIso"
            title="Masa Berlaku Promo"
            placeholder="Pilih tanggal berakhir (opsional)"
          />
          <p class="mt-1 text-[11px] text-gray-500">
            Kosongkan jika promo berlaku setiap hari tanpa tanggal berakhir.
          </p>
        </div>

        <div>
          <label for="promo-terms" class="block text-xs font-bold text-gray-700 mb-1">
            Syarat &amp; Ketentuan Tambahan (opsional)
          </label>
          <textarea
            id="promo-terms"
            v-model="draftTerms"
            rows="2"
            placeholder="Contoh: Berlaku untuk semua menu reguler, tidak berlaku untuk paket bundling..."
            class="w-full px-3.5 py-2.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0F3822]/20 focus:border-[#0F3822] focus:bg-white resize-none"
          />
        </div>

        <div>
          <label for="promo-how-to-use" class="block text-xs font-bold text-gray-700 mb-1">
            Cara Pakai (opsional)
          </label>
          <textarea
            id="promo-how-to-use"
            v-model="draftHowToUse"
            rows="2"
            placeholder="Kosongkan untuk menampilkan panduan standar sesuai jenis promo."
            class="w-full px-3.5 py-2.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0F3822]/20 focus:border-[#0F3822] focus:bg-white resize-none"
          />
        </div>
      </div>

      <!-- Status Aktif -->
      <div class="flex items-center justify-between gap-3 bg-[#F7FAF8] rounded-2xl p-3.5 border border-gray-100">
        <div>
          <p class="text-xs font-bold text-gray-900">Status Promo</p>
          <p class="text-[11px] text-gray-500">
            {{ draftIsActive ? 'Langsung aktif untuk pelanggan' : 'Simpan sebagai nonaktif dulu' }}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          :aria-checked="draftIsActive"
          :aria-label="draftIsActive ? 'Nonaktifkan status promo' : 'Aktifkan status promo'"
          @click="draftIsActive = !draftIsActive"
          :class="[
            'w-11 h-6 rounded-full p-0.5 transition-colors duration-150 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1',
            draftIsActive ? 'bg-[#0F3822]' : 'bg-gray-300',
          ]"
        >
          <span
            :class="[
              'block w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-150',
              draftIsActive ? 'translate-x-5' : 'translate-x-0',
            ]"
          />
        </button>
      </div>

      <!-- Simulasi Worth It vs Nombok (Live) -->
      <div class="bg-[#F7FAF8] rounded-3xl p-4 border border-gray-200/80 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <div class="w-8 h-8 rounded-xl bg-white border border-gray-200/70 text-[#0F3822] flex items-center justify-center shrink-0">
              <Calculator class="w-4 h-4" />
            </div>
            <div>
              <p class="text-xs font-extrabold text-gray-900">Simulasi Anti-Nombok</p>
              <p class="text-[11px] text-gray-500 tabular-nums">
                Skenario terburuk (ongkir acuan {{ formatRp(sampleDeliveryFee) }})
              </p>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2.5">
          <div>
            <label for="sim-margin" class="block text-[11px] font-bold text-gray-600 mb-1">
              Estimasi Margin (%)
            </label>
            <div class="relative">
              <input
                id="sim-margin"
                :value="simMarginPercentInput"
                @input="onSimMarginInput"
                type="text"
                inputmode="numeric"
                placeholder="45"
                class="w-full h-10 pl-3 pr-7 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F3822]/20 focus:border-[#0F3822]"
              />
              <span class="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-gray-400">
                %
              </span>
            </div>
          </div>

          <div>
            <label for="sim-subtotal" class="block text-[11px] font-bold text-gray-600 mb-1">
              Contoh Belanja (Rp)
            </label>
            <div class="relative">
              <span class="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-gray-400">
                Rp
              </span>
              <input
                id="sim-subtotal"
                :value="simSampleSubtotalInput"
                @input="onSimSubtotalInput"
                type="text"
                inputmode="numeric"
                placeholder="50.000"
                class="w-full h-10 pl-8 pr-3 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F3822]/20 focus:border-[#0F3822]"
              />
            </div>
          </div>
        </div>

        <!-- Kartu Hasil Simulasi -->
        <div
          :class="[
            'rounded-2xl p-3.5 border space-y-2.5',
            simulationStatusMeta(marginSimulation.status).cardClass,
          ]"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5">
              <CheckCircle2 v-if="marginSimulation.status === 'aman'" class="w-4 h-4 shrink-0" />
              <AlertTriangle v-else-if="marginSimulation.status === 'tipis'" class="w-4 h-4 shrink-0" />
              <ShieldAlert v-else class="w-4 h-4 shrink-0" />
              <span class="text-xs font-extrabold">
                {{ simulationStatusMeta(marginSimulation.status).label }}
              </span>
            </div>
            <span
              :class="[
                'text-[10px] font-extrabold px-2 py-0.5 rounded-full tabular-nums',
                simulationStatusMeta(marginSimulation.status).badgeClass,
              ]"
            >
              Laba {{ formatRp(marginSimulation.netProfit) }}
            </span>
          </div>

          <p class="text-[11px] leading-snug opacity-90">
            {{ simulationStatusMeta(marginSimulation.status).desc }}
          </p>

          <div class="pt-2 border-t border-current/15 space-y-1 text-[11px] tabular-nums">
            <div class="flex items-center justify-between">
              <span>Margin kotor</span>
              <span class="font-bold">{{ formatRp(marginSimulation.grossProfit) }}</span>
            </div>
            <div class="flex items-center justify-between">
              <span>Potongan promo ini</span>
              <span class="font-bold">-{{ formatRp(marginSimulation.promoOwnDiscount) }}</span>
            </div>
            <div v-if="marginSimulation.stackedPartnerDiscount > 0" class="flex items-center justify-between">
              <span>Promo lain tergabung</span>
              <span class="font-bold">-{{ formatRp(marginSimulation.stackedPartnerDiscount) }}</span>
            </div>
          </div>

          <div
            v-if="marginSimulation.stackedPromoCodes.length > 0"
            class="pt-1.5 flex flex-wrap items-center gap-1"
          >
            <span class="text-[10px] font-bold opacity-80">Ikut tergabung:</span>
            <span
              v-for="code in marginSimulation.stackedPromoCodes"
              :key="code"
              class="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-white/70 border border-current/15"
            >
              {{ code }}
            </span>
          </div>
        </div>
      </div>

      <!-- Hybrid Broadcast Notifikasi (ADR-014 — default false agar edit typo tidak spam) -->
      <div
        class="flex items-center justify-between gap-3 bg-[#F7FAF8] rounded-2xl p-3.5 border border-[#0F3822]/15"
      >
        <div>
          <p class="text-xs font-bold text-gray-900">Kirim Notifikasi Promo ke Pelanggan</p>
          <p class="text-[11px] text-gray-500">
            Aktifkan jika ingin menyiarkan promo ini ke tab Promo &amp; layar HP pelanggan.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          :aria-checked="draftSendNotification"
          aria-label="Kirim notifikasi promo ke pelanggan"
          @click="draftSendNotification = !draftSendNotification"
          class="relative inline-flex h-6 w-11 p-0.5 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
          :class="draftSendNotification ? 'bg-[#0F3822]' : 'bg-gray-300'"
        >
          <span
            class="inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform"
            :class="draftSendNotification ? 'translate-x-5' : 'translate-x-0'"
          />
        </button>
      </div>
    </div>

    <template #footer>
      <div class="py-4 border-t border-gray-100 bg-white flex gap-2.5">
        <button
          type="button"
          :disabled="isSaving"
          @click="emit('update:open', false)"
          class="flex-1 h-11 rounded-2xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          Batal
        </button>
        <button
          type="button"
          :disabled="isSaving"
          @click="handleSubmit"
          class="flex-1 h-11 rounded-2xl bg-[#0F3822] text-white text-xs font-bold hover:bg-[#0b2a19] disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-2"
        >
          <Loader2 v-if="isSaving" class="w-3.5 h-3.5 animate-spin" />
          <span>{{ isSaving ? 'Menyimpan...' : editingPromo ? 'Simpan Perubahan' : 'Simpan Promo' }}</span>
        </button>
      </div>
    </template>
  </BottomSheet>
</template>
