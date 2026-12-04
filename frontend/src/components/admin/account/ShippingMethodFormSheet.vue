<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { Calculator, Loader2, Plus, Trash2 } from 'lucide-vue-next';
import BottomSheet from '@/components/BottomSheet.vue';
import NumericField from '@/components/NumericField.vue';
import TimePickerField from '@/components/TimePickerField.vue';
import { formatRupiah } from '@/api/client';
import { useToastStore } from '@/stores/toast';
import { isStartBeforeEndTime } from '@/utils/operationalStorage';
import {
  createAdminShippingMethod,
  simulateAdminShippingPricing,
  updateAdminShippingMethod,
  type FulfillmentKind,
  type PricingMode,
  type ShippingBadgeType,
  type ShippingMethodItem,
  type ShippingPricingConfig,
  type SimulationPoint,
  type TieredZoneItem,
} from '@/utils/shippingPaymentApi';

const props = defineProps<{
  open: boolean;
  editingItem: ShippingMethodItem | null;
}>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'saved', item: ShippingMethodItem): void;
}>();

const toastStore = useToastStore();
const isEditMode = computed(() => Boolean(props.editingItem));
const isSaving = ref(false);
const isSimulating = ref(false);
const simulationPoints = ref<SimulationPoint[]>([]);
const customSimKm = ref('');

const FULFILLMENT_OPTIONS: Array<{
  value: FulfillmentKind;
  label: string;
  hint: string;
}> = [
  { value: 'internal_courier', label: 'Kurir Kafe', hint: 'Diantar kurir internal kafe' },
  { value: 'external_courier', label: 'Kurir Eksternal', hint: 'GoSend, GrabExpress, dll.' },
  { value: 'pickup', label: 'Ambil Sendiri', hint: 'Diambil langsung di kafe' },
];

const PRICING_OPTIONS: Array<{
  value: PricingMode;
  label: string;
  hint: string;
}> = [
  { value: 'free', label: 'Gratis', hint: 'Rp 0' },
  { value: 'flat', label: 'Tarif Flat', hint: 'Harga tetap' },
  { value: 'distance_base_per_km', label: 'Dasar + Per-KM', hint: 'Bulat Rp 1.000' },
  { value: 'tiered_zones', label: 'Zona Jarak', hint: 'Tarif bertingkat' },
];

const BADGE_OPTIONS: Array<{ value: ShippingBadgeType | null; label: string }> = [
  { value: null, label: 'Tanpa Badge' },
  { value: 'hemat', label: 'Hemat' },
  { value: 'instan', label: 'Instan' },
];

const form = reactive({
  code: '',
  name: '',
  description: '',
  fulfillmentKind: 'internal_courier' as FulfillmentKind,
  pricingMode: 'flat' as PricingMode,
  flatFee: 5000,
  baseFee: 5000,
  includedDistanceM: 1000,
  pricePerKm: 3000,
  roundingIncrement: 1000,
  tiers: [
    { label: 'Zona 1 (Dekat)', minDistanceM: 0, maxDistanceM: 1000, fee: 3000 },
    { label: 'Zona 2 (Menengah)', minDistanceM: 1001, maxDistanceM: 3000, fee: 7000 },
  ] as TieredZoneItem[],
  peakEnabled: false,
  peakStartTime: '16:00',
  peakEndTime: '19:00',
  peakSurcharge: 3000,
  startTime: '09:00',
  endTime: '19:00',
  prepMinutes: 15,
  badge: 'hemat' as ShippingBadgeType | null,
  maxDistanceKm: '3',
  sortOrder: 0,
  isActive: true,
});

function slugifyCode(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

const resolvedCode = computed(() => {
  if (isEditMode.value) return form.code;
  const generated = slugifyCode(form.name);
  return generated.length >= 2 ? generated : '';
});

function populateForm(item: ShippingMethodItem | null) {
  simulationPoints.value = [];
  customSimKm.value = '';
  if (!item) {
    form.code = '';
    form.name = '';
    form.description = '';
    form.fulfillmentKind = 'internal_courier';
    form.pricingMode = 'flat';
    form.flatFee = 5000;
    form.baseFee = 5000;
    form.includedDistanceM = 1000;
    form.pricePerKm = 3000;
    form.roundingIncrement = 1000;
    form.tiers = [
      { label: 'Zona 1', minDistanceM: 0, maxDistanceM: 1000, fee: 3000 },
      { label: 'Zona 2', minDistanceM: 1001, maxDistanceM: 3000, fee: 7000 },
    ];
    form.peakEnabled = false;
    form.peakStartTime = '16:00';
    form.peakEndTime = '19:00';
    form.peakSurcharge = 3000;
    form.startTime = '08:00';
    form.endTime = '21:00';
    form.prepMinutes = 15;
    form.badge = 'hemat';
    form.maxDistanceKm = '5';
    form.sortOrder = 0;
    form.isActive = true;
    return;
  }

  form.code = item.code;
  form.name = item.name;
  form.description = item.description ?? '';
  form.fulfillmentKind = item.fulfillmentKind;
  form.pricingMode = item.pricingMode;

  const cfg = item.pricingConfig ?? {};
  form.flatFee = Number(cfg.flatFee ?? 5000);
  form.baseFee = Number(cfg.baseFee ?? 5000);
  form.includedDistanceM = Number(cfg.includedDistanceM ?? 1000);
  form.pricePerKm = Number(cfg.pricePerKm ?? 3000);
  form.roundingIncrement = Number(cfg.roundingIncrement ?? 1000);
  form.tiers =
    Array.isArray(cfg.tiers) && cfg.tiers.length > 0
      ? cfg.tiers.map((t) => ({ ...t }))
      : [
          { label: 'Zona 1', minDistanceM: 0, maxDistanceM: 1000, fee: 3000 },
          { label: 'Zona 2', minDistanceM: 1001, maxDistanceM: 3000, fee: 7000 },
        ];
  form.peakEnabled = Boolean(cfg.peakHour?.enabled);
  form.peakStartTime = cfg.peakHour?.startTime ?? '16:00';
  form.peakEndTime = cfg.peakHour?.endTime ?? '19:00';
  form.peakSurcharge = Number(cfg.peakHour?.surcharge ?? 0);

  const op = item.operatingHours ?? {};
  form.startTime = op.startTime ?? '08:00';
  form.endTime = op.endTime ?? '21:00';
  form.prepMinutes = Number(op.prepMinutes ?? 15);
  form.badge =
    op.badge === 'hemat' || op.badge === 'instan'
      ? op.badge
      : op.badge === null
        ? null
        : item.fulfillmentKind === 'internal_courier'
          ? 'hemat'
          : item.fulfillmentKind === 'external_courier'
            ? 'instan'
            : null;
  form.maxDistanceKm =
    item.maxDistanceM !== null && item.maxDistanceM !== undefined
      ? String(Number((item.maxDistanceM / 1000).toFixed(2)))
      : '';
  form.sortOrder = Number(item.sortOrder ?? 0);
  form.isActive = item.isActive;
}

watch(
  () => [props.open, props.editingItem] as const,
  ([isOpen]) => {
    if (isOpen) {
      populateForm(props.editingItem);
    }
  },
  { immediate: true },
);

watch(
  () => form.fulfillmentKind,
  (next) => {
    if (next === 'pickup') {
      form.pricingMode = 'free';
      form.badge = null;
    } else if (!isEditMode.value) {
      form.badge = next === 'internal_courier' ? 'hemat' : 'instan';
    }
  },
);

function buildPricingConfig(): ShippingPricingConfig {
  if (form.pricingMode === 'free') {
    return {};
  }
  const peakHour = form.peakEnabled
    ? {
        enabled: true,
        startTime: form.peakStartTime,
        endTime: form.peakEndTime,
        surcharge: Math.max(0, Math.round(Number(form.peakSurcharge) || 0)),
      }
    : undefined;
  if (form.pricingMode === 'flat') {
    return {
      flatFee: Math.max(0, Math.round(Number(form.flatFee) || 0)),
      ...(peakHour ? { peakHour } : {}),
    };
  }
  if (form.pricingMode === 'distance_base_per_km') {
    return {
      baseFee: Math.max(0, Math.round(Number(form.baseFee) || 0)),
      includedDistanceM: Math.max(0, Math.round(Number(form.includedDistanceM) || 0)),
      pricePerKm: Math.max(0, Math.round(Number(form.pricePerKm) || 0)),
      roundingIncrement: Math.max(100, Math.round(Number(form.roundingIncrement) || 1000)),
      ...(peakHour ? { peakHour } : {}),
    };
  }
  return {
    tiers: form.tiers.map((t) => ({
      ...(t.label?.trim() ? { label: t.label.trim() } : {}),
      minDistanceM: Math.max(0, Math.round(Number(t.minDistanceM) || 0)),
      maxDistanceM: Math.max(1, Math.round(Number(t.maxDistanceM) || 1000)),
      fee: Math.max(0, Math.round(Number(t.fee) || 0)),
    })),
    ...(peakHour ? { peakHour } : {}),
  };
}

function resolveMaxDistanceM(): number | null {
  if (form.fulfillmentKind === 'pickup') return null;
  const parsed = Number(form.maxDistanceKm);
  if (!form.maxDistanceKm.trim() || !Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.round(parsed * 1000);
}

function addTierRow() {
  const last = form.tiers[form.tiers.length - 1];
  const nextMin = last ? last.maxDistanceM + 1 : 0;
  form.tiers.push({
    label: `Zona ${form.tiers.length + 1}`,
    minDistanceM: nextMin,
    maxDistanceM: nextMin + 2000,
    fee: (last?.fee ?? 5000) + 3000,
  });
}

function removeTierRow(idx: number) {
  if (form.tiers.length <= 1) return;
  form.tiers.splice(idx, 1);
}

async function runLiveSimulator() {
  isSimulating.value = true;
  try {
    const sampleDistancesM = [400, 1000, 1800, 3000, 4200, 5000];
    const customKm = Number(customSimKm.value);
    if (customSimKm.value.trim() && Number.isFinite(customKm) && customKm >= 0) {
      const m = Math.round(customKm * 1000);
      if (!sampleDistancesM.includes(m)) {
        sampleDistancesM.push(m);
        sampleDistancesM.sort((a, b) => a - b);
      }
    }
    const res = await simulateAdminShippingPricing({
      pricingMode: form.pricingMode,
      pricingConfig: buildPricingConfig(),
      maxDistanceM: resolveMaxDistanceM(),
      sampleDistancesM,
    });
    simulationPoints.value = res.points;
  } catch (err) {
    toastStore.error(err instanceof Error ? err.message : 'Gagal menjalankan simulasi ongkir.');
  } finally {
    isSimulating.value = false;
  }
}

async function handleSubmit() {
  if (isSaving.value) return;
  if (form.name.trim().length < 2) {
    toastStore.error('Nama layanan pengiriman minimal 2 karakter.');
    return;
  }

  if (form.fulfillmentKind !== 'pickup') {
    if (form.maxDistanceKm.trim()) {
      const parsedDist = Number(form.maxDistanceKm);
      if (!Number.isFinite(parsedDist) || parsedDist <= 0) {
        toastStore.error('Jarak maksimum harus lebih besar dari 0 km (atau kosongkan untuk tanpa batas).');
        return;
      }
    }
    if (!isStartBeforeEndTime(form.startTime, form.endTime)) {
      toastStore.error('Jam tutup layanan pengiriman harus lebih besar dari jam buka.');
      return;
    }
  }
  if (form.pricingMode !== 'free' && form.peakEnabled && !isStartBeforeEndTime(form.peakStartTime, form.peakEndTime)) {
    toastStore.error('Jam selesai jam sibuk harus lebih besar dari jam mulai.');
    return;
  }

  const finalCode = isEditMode.value
    ? form.code
    : resolvedCode.value || `kurir_${Date.now().toString(36).slice(-5)}`;

  const operatingHours =
    form.fulfillmentKind === 'pickup'
      ? { prepMinutes: Math.max(1, Math.round(Number(form.prepMinutes) || 15)) }
      : {
          startTime: form.startTime,
          endTime: form.endTime,
          badge: form.badge,
          ...(props.editingItem?.operatingHours?.activeSlots
            ? { activeSlots: props.editingItem.operatingHours.activeSlots }
            : {}),
        };

  isSaving.value = true;
  try {
    let saved: ShippingMethodItem;
    if (isEditMode.value && props.editingItem) {
      saved = await updateAdminShippingMethod(props.editingItem.id, {
        name: form.name.trim(),
        description: form.description.trim() || null,
        fulfillmentKind: form.fulfillmentKind,
        pricingMode: form.pricingMode,
        pricingConfig: buildPricingConfig(),
        operatingHours,
        maxDistanceM: resolveMaxDistanceM(),
        sortOrder: form.sortOrder,
        isActive: form.isActive,
      });
      toastStore.success(`Layanan '${saved.name}' berhasil diperbarui.`);
    } else {
      saved = await createAdminShippingMethod({
        code: finalCode,
        name: form.name.trim(),
        description: form.description.trim() || null,
        fulfillmentKind: form.fulfillmentKind,
        pricingMode: form.pricingMode,
        pricingConfig: buildPricingConfig(),
        operatingHours,
        maxDistanceM: resolveMaxDistanceM(),
        isActive: form.isActive,
      });
      toastStore.success(`Layanan '${saved.name}' berhasil ditambahkan.`);
    }
    emit('saved', saved);
    emit('update:open', false);
  } catch (err) {
    toastStore.error(err instanceof Error ? err.message : 'Gagal menyimpan layanan pengiriman.');
  } finally {
    isSaving.value = false;
  }
}
</script>

<template>
  <BottomSheet
    :open="open"
    :title="isEditMode ? 'Edit Metode Pengiriman' : 'Tambah Metode Pengiriman'"
    description="Atur jenis layanan, ongkos kirim, jam aktif, dan uji jarak langsung."
    :show-close-button="true"
    close-label="Tutup form metode pengiriman"
    expandable
    initial-snap="full"
    content-class="px-5 pt-4 pb-6"
    @update:open="emit('update:open', $event)"
  >
    <form id="shipping-method-form" class="space-y-4 pb-2" @submit.prevent="handleSubmit">
      <!-- Nama & Deskripsi -->
      <div class="space-y-3">
        <div>
          <label for="ship-name" class="block text-[11px] font-bold text-gray-700 mb-1.5">
            Nama Layanan *
          </label>
          <input
            id="ship-name"
            v-model="form.name"
            type="text"
            placeholder="mis. Kurir Kafe, Ambil Sendiri, atau GoSend"
            class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-medium text-gray-900 placeholder:text-gray-400 focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15 transition-colors"
          />
          <p v-if="resolvedCode" class="mt-1 text-[10px] font-medium text-gray-400">
            Kode otomatis: <span class="font-mono text-gray-500">{{ resolvedCode }}</span>
          </p>
        </div>

        <div>
          <label for="ship-desc" class="block text-[11px] font-bold text-gray-700 mb-1.5">
            Deskripsi Singkat (Opsional)
          </label>
          <textarea
            id="ship-desc"
            v-model="form.description"
            rows="2"
            placeholder="Keterangan singkat yang tampil di halaman checkout pelanggan"
            class="w-full px-3.5 py-2.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-medium text-gray-900 placeholder:text-gray-400 focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15 transition-colors"
          />
        </div>
      </div>

      <!-- Jenis Layanan (Radio Cards) -->
      <div>
        <p class="text-[11px] font-bold text-gray-700 mb-1.5">Jenis Layanan</p>
        <div class="grid grid-cols-1 gap-2">
          <button
            v-for="opt in FULFILLMENT_OPTIONS"
            :key="opt.value"
            type="button"
            class="w-full px-3.5 py-2.5 rounded-2xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            :class="
              form.fulfillmentKind === opt.value
                ? 'bg-[#F0F5F2] border-2 border-[#0F3822]'
                : 'bg-white border-gray-200 hover:bg-[#F7FAF8]'
            "
            @click="form.fulfillmentKind = opt.value"
          >
            <div>
              <p class="text-xs font-extrabold text-gray-900">{{ opt.label }}</p>
              <p class="text-[11px] text-gray-500">{{ opt.hint }}</p>
            </div>
            <span
              class="h-4 w-4 rounded-full border-2 flex items-center justify-center shrink-0"
              :class="
                form.fulfillmentKind === opt.value
                  ? 'border-[#0F3822] bg-[#0F3822]'
                  : 'border-gray-300 bg-white'
              "
            >
              <span v-if="form.fulfillmentKind === opt.value" class="h-1.5 w-1.5 rounded-full bg-white" />
            </span>
          </button>
        </div>
      </div>

      <!-- Badge di Checkout (disembunyikan untuk Ambil Sendiri) -->
      <div v-if="form.fulfillmentKind !== 'pickup'">
        <div class="flex items-center justify-between gap-2 mb-1.5">
          <p class="text-[11px] font-bold text-gray-700">Badge di Checkout</p>
          <span class="text-[10px] font-medium text-gray-400">Tampil di samping nama layanan</span>
        </div>
        <div class="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#F3F7F4] border border-[#DFE7E1]">
          <button
            v-for="opt in BADGE_OPTIONS"
            :key="opt.label"
            type="button"
            class="h-9 rounded-xl text-xs font-extrabold transition-[background-color,border-color,color] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            :class="
              form.badge === opt.value
                ? opt.value === 'hemat'
                  ? 'bg-emerald-100 text-[#0F3822] border border-emerald-300 shadow-2xs'
                  : opt.value === 'instan'
                    ? 'bg-sky-100 text-sky-900 border border-sky-300 shadow-2xs'
                    : 'bg-white text-gray-800 border border-gray-300 shadow-2xs'
                : 'bg-transparent text-gray-500 border border-transparent hover:text-gray-800'
            "
            @click="form.badge = opt.value"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <!-- Mode Ongkos Kirim (disembunyikan untuk Ambil Sendiri karena selalu Gratis) -->
      <div v-if="form.fulfillmentKind !== 'pickup'">
        <p class="text-[11px] font-bold text-gray-700 mb-1.5">Mode Ongkos Kirim</p>
        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="opt in PRICING_OPTIONS"
            :key="opt.value"
            type="button"
            class="px-3 py-2.5 rounded-2xl border text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            :class="
              form.pricingMode === opt.value
                ? 'bg-[#F0F5F2] border-2 border-[#0F3822]'
                : 'bg-white border-gray-200 hover:bg-[#F7FAF8]'
            "
            @click="form.pricingMode = opt.value"
          >
            <p class="text-xs font-extrabold text-gray-900">{{ opt.label }}</p>
            <p class="text-[10px] font-medium text-gray-500 mt-0.5">{{ opt.hint }}</p>
          </button>
        </div>
      </div>

      <!-- Konfigurasi Tarif Dinamis -->
      <div
        v-if="form.pricingMode === 'flat'"
        class="p-3.5 rounded-2xl bg-[#F7FAF8] border border-gray-200/80 space-y-2"
      >
        <label for="ship-flat-fee" class="block text-[11px] font-bold text-gray-700">
          Tarif Flat
        </label>
        <NumericField
          id="ship-flat-fee"
          v-model="form.flatFee"
          prefix="Rp"
          bg-class="bg-white"
          placeholder="5.000"
        />
      </div>

      <div
        v-else-if="form.pricingMode === 'distance_base_per_km'"
        class="p-3.5 rounded-2xl bg-[#F7FAF8] border border-gray-200/80 space-y-3"
      >
        <p class="text-[11px] font-bold text-gray-700">Pengaturan Tarif Dasar &amp; Per-KM</p>
        <div class="grid grid-cols-2 gap-2.5">
          <div>
            <label class="block text-[10px] font-semibold text-gray-600 mb-1">Tarif Dasar</label>
            <NumericField
              v-model="form.baseFee"
              prefix="Rp"
              size="sm"
              bg-class="bg-white"
              placeholder="5.000"
              aria-label="Tarif dasar"
            />
          </div>
          <div>
            <label class="block text-[10px] font-semibold text-gray-600 mb-1">Jarak Gratis Awal</label>
            <NumericField
              v-model="form.includedDistanceM"
              suffix="m"
              size="sm"
              bg-class="bg-white"
              placeholder="1.000"
              aria-label="Jarak gratis awal dalam meter"
            />
          </div>
          <div>
            <label class="block text-[10px] font-semibold text-gray-600 mb-1">Tambahan / KM</label>
            <NumericField
              v-model="form.pricePerKm"
              prefix="Rp"
              size="sm"
              bg-class="bg-white"
              placeholder="3.000"
              aria-label="Tarif tambahan per km"
            />
          </div>
          <div>
            <label class="block text-[10px] font-semibold text-gray-600 mb-1">Pembulatan</label>
            <NumericField
              v-model="form.roundingIncrement"
              prefix="Rp"
              size="sm"
              bg-class="bg-white"
              placeholder="1.000"
              aria-label="Kelipatan pembulatan"
            />
          </div>
        </div>
      </div>

      <div
        v-else-if="form.pricingMode === 'tiered_zones'"
        class="p-3.5 rounded-2xl bg-[#F7FAF8] border border-gray-200/80 space-y-2.5"
      >
        <div class="flex items-center justify-between">
          <p class="text-[11px] font-bold text-gray-700">Daftar Zona Jarak (meter)</p>
          <button
            type="button"
            class="h-8 px-3 rounded-full bg-[#0F3822] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            @click="addTierRow"
          >
            <Plus class="h-3.5 w-3.5" />
            <span>Zona</span>
          </button>
        </div>
        <div
          v-for="(tier, idx) in form.tiers"
          :key="idx"
          class="p-3 rounded-2xl bg-white border border-gray-200 space-y-2"
        >
          <div class="flex items-center gap-2">
            <input
              v-model="tier.label"
              type="text"
              placeholder="Nama zona"
              class="flex-1 h-9 px-3 rounded-xl border border-gray-200 bg-[#F7FAF8] text-xs focus:outline-none focus:bg-white focus:border-[#0F3822]"
            />
            <button
              v-if="form.tiers.length > 1"
              type="button"
              class="h-9 w-9 rounded-xl text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              aria-label="Hapus zona"
              @click="removeTierRow(idx)"
            >
              <Trash2 class="h-4 w-4" />
            </button>
          </div>
          <div class="grid grid-cols-3 gap-2">
            <div>
              <label class="block text-[10px] text-gray-500 mb-0.5">Min (m)</label>
              <NumericField
                v-model="tier.minDistanceM"
                size="sm"
                placeholder="0"
                aria-label="Jarak minimum meter"
              />
            </div>
            <div>
              <label class="block text-[10px] text-gray-500 mb-0.5">Maks (m)</label>
              <NumericField
                v-model="tier.maxDistanceM"
                size="sm"
                placeholder="1.000"
                aria-label="Jarak maksimum meter"
              />
            </div>
            <div>
              <label class="block text-[10px] text-gray-500 mb-0.5">Tarif (Rp)</label>
              <NumericField
                v-model="tier.fee"
                size="sm"
                placeholder="5.000"
                aria-label="Tarif zona"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- Tambahan Jam Sibuk -->
      <div
        v-if="form.pricingMode !== 'free'"
        class="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-3"
      >
        <div class="flex items-center justify-between gap-3">
          <div>
            <p class="text-xs font-bold text-amber-950">Tambahan Jam Sibuk (WIB)</p>
            <p class="text-[10px] text-amber-800/90">Biaya tambahan otomatis di jam ramai.</p>
          </div>
          <button
            type="button"
            role="switch"
            :aria-checked="form.peakEnabled"
            aria-label="Aktifkan tambahan jam sibuk"
            class="relative inline-flex h-6 w-11 p-0.5 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
            :class="form.peakEnabled ? 'bg-[#0F3822]' : 'bg-amber-300/80'"
            @click="form.peakEnabled = !form.peakEnabled"
          >
            <span
              class="inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform"
              :class="form.peakEnabled ? 'translate-x-5' : 'translate-x-0'"
            />
          </button>
        </div>

        <div v-if="form.peakEnabled" class="space-y-2.5">
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-[10px] font-semibold text-amber-900 mb-1">Jam Mulai</label>
              <TimePickerField
                v-model="form.peakStartTime"
                title="Jam Mulai Jam Sibuk (WIB)"
                size="sm"
                bg-class="bg-white"
                border-class="border-amber-200"
              />
            </div>
            <div>
              <label class="block text-[10px] font-semibold text-amber-900 mb-1">Jam Selesai</label>
              <TimePickerField
                v-model="form.peakEndTime"
                title="Jam Selesai Jam Sibuk (WIB)"
                size="sm"
                bg-class="bg-white"
                border-class="border-amber-200"
              />
            </div>
          </div>
          <div>
            <label class="block text-[10px] font-semibold text-amber-900 mb-1">Biaya Tambahan</label>
            <NumericField
              v-model="form.peakSurcharge"
              prefix="Rp"
              size="sm"
              bg-class="bg-white"
              border-class="border-amber-200"
              placeholder="3.000"
              aria-label="Biaya tambahan jam sibuk"
            />
          </div>
        </div>
      </div>

      <!-- Jam Operasional & Radius -->
      <div class="grid grid-cols-2 gap-3">
        <template v-if="form.fulfillmentKind === 'pickup'">
          <div class="col-span-2">
            <label class="block text-[11px] font-bold text-gray-700 mb-1.5">
              Estimasi Penyiapan Pesanan
            </label>
            <NumericField
              v-model="form.prepMinutes"
              suffix="mnt"
              placeholder="15"
              aria-label="Estimasi penyiapan pesanan dalam menit"
            />
            <p class="mt-1 text-[10px] font-medium text-gray-500">
              Estimasi rata-rata pesanan siap diambil di kasir (termasuk antrean dapur, bukan penjumlahan tiap menu).
            </p>
          </div>
        </template>
        <template v-else>
          <div>
            <label class="block text-[11px] font-bold text-gray-700 mb-1.5">Jam Mulai (WIB)</label>
            <TimePickerField
              v-model="form.startTime"
              title="Jam Mulai Layanan (WIB)"
            />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-gray-700 mb-1.5">Jam Selesai (WIB)</label>
            <TimePickerField
              v-model="form.endTime"
              title="Jam Selesai Layanan (WIB)"
            />
          </div>
          <div class="col-span-2">
            <label class="block text-[11px] font-bold text-gray-700 mb-1.5">
              Batas Jarak Maksimal (kosongkan jika tanpa batas)
            </label>
            <NumericField
              v-model="form.maxDistanceKm"
              suffix="km"
              allow-decimal
              placeholder="mis. 3 atau 15"
              aria-label="Batas jarak maksimal dalam km"
            />
          </div>
        </template>
      </div>

      <!-- Status Aktif -->
      <div class="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#F7FAF8] border border-gray-200/80">
        <div>
          <p class="text-xs font-bold text-gray-900">Aktifkan Layanan Ini</p>
          <p class="text-[10px] text-gray-500">Tampilkan di halaman checkout pelanggan.</p>
        </div>
        <button
          type="button"
          role="switch"
          :aria-checked="form.isActive"
          aria-label="Aktifkan layanan pengiriman"
          class="relative inline-flex h-6 w-11 p-0.5 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
          :class="form.isActive ? 'bg-[#0F3822]' : 'bg-gray-300'"
          @click="form.isActive = !form.isActive"
        >
          <span
            class="inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform"
            :class="form.isActive ? 'translate-x-5' : 'translate-x-0'"
          />
        </button>
      </div>

      <!-- Simulasi Ongkir -->
      <div
        v-if="form.fulfillmentKind !== 'pickup'"
        class="p-3.5 rounded-2xl bg-[#F3F7F4] border border-[#0F3822]/15 space-y-3"
      >
        <div class="flex items-center justify-between gap-2">
          <div>
            <p class="text-xs font-black text-[#0F3822]">Simulasi Ongkos Kirim</p>
            <p class="text-[11px] text-gray-600">Cek estimasi tarif berdasarkan jarak sebelum disimpan.</p>
          </div>
          <button
            type="button"
            :disabled="isSimulating"
            class="h-9 px-3 rounded-full bg-[#0F3822] text-white text-[11px] font-bold inline-flex items-center gap-1.5 hover:bg-[#14472C] disabled:opacity-60 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            @click="runLiveSimulator"
          >
            <Loader2 v-if="isSimulating" class="h-3.5 w-3.5 animate-spin" />
            <Calculator v-else class="h-3.5 w-3.5" />
            <span>Uji Jarak</span>
          </button>
        </div>

        <NumericField
          v-model="customSimKm"
          suffix="km"
          size="sm"
          bg-class="bg-white"
          allow-decimal
          placeholder="Opsional: coba jarak tertentu, mis. 2.5"
          aria-label="Titik uji jarak km"
        />

        <div v-if="simulationPoints.length > 0" class="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
          <table class="w-full text-left text-[11px]">
            <thead class="bg-[#F7FAF8] text-gray-600 font-bold">
              <tr>
                <th class="px-3 py-2">Jarak</th>
                <th class="px-3 py-2 text-right">Normal</th>
                <th class="px-3 py-2 text-right">Jam Sibuk</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="pt in simulationPoints" :key="pt.distanceM">
                <td class="px-3 py-2 font-semibold tabular-nums">
                  {{ pt.distanceKm }} km
                  <span v-if="pt.matchedTierLabel" class="block text-[10px] text-gray-400 font-normal">
                    {{ pt.matchedTierLabel }}
                  </span>
                </td>
                <td class="px-3 py-2 text-right font-bold tabular-nums">
                  <span v-if="pt.available">{{ formatRupiah(pt.normalFee) }}</span>
                  <span v-else class="text-rose-600 font-semibold">Di luar jangkauan</span>
                </td>
                <td class="px-3 py-2 text-right font-bold tabular-nums text-amber-800">
                  <span v-if="pt.available">{{ formatRupiah(pt.peakFee) }}</span>
                  <span v-else class="text-gray-400">-</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </form>

    <template #footer="{ close }">
      <div class="grid grid-cols-2 gap-2.5 pt-3 border-t border-gray-100">
        <button
          type="button"
          class="h-11 rounded-2xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-50 cursor-pointer transition-colors"
          @click="close"
        >
          Batal
        </button>
        <button
          type="submit"
          form="shipping-method-form"
          :disabled="isSaving"
          class="h-11 rounded-2xl bg-[#0F3822] text-white text-xs font-bold hover:bg-[#14472C] disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-[background-color,opacity]"
        >
          <Loader2 v-if="isSaving" class="h-4 w-4 animate-spin" />
          <span>{{ isEditMode ? 'Simpan' : 'Buat Layanan' }}</span>
        </button>
      </div>
    </template>
  </BottomSheet>
</template>
