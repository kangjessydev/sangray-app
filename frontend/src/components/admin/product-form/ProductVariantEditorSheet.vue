<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Trash2, X } from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import BottomSheet from '@/components/BottomSheet.vue';
import { useToastStore } from '@/stores/toast';
import type { V2ProductVariant } from '@/utils/catalogStorage';
import {
  ICON_OPTIONS,
  formatThousands,
  makeTempId,
  parseDigits,
} from './productFormHelpers';

const props = defineProps<{
  open: boolean;
  variant: V2ProductVariant | null;
  isEdit: boolean;
  basePrice?: number;
}>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'save', variant: V2ProductVariant): void;
  (e: 'delete'): void;
}>();

const toastStore = useToastStore();

const variantPriceInput = ref<string>('0');
const variantDraft = ref<V2ProductVariant>({
  id: '',
  name: '',
  priceAdjustment: 0,
  isAvailable: true,
  icon: null,
});

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return;
    if (props.variant) {
      variantPriceInput.value = formatThousands(props.variant.priceAdjustment, true) || '0';
      variantDraft.value = {
        ...props.variant,
        icon: props.variant.icon ?? null,
      };
    } else {
      variantPriceInput.value = '0';
      variantDraft.value = {
        id: makeTempId('var'),
        name: '',
        priceAdjustment: 0,
        isAvailable: true,
        icon: null,
      };
    }
  },
  { immediate: true },
);

function onVariantPriceInput(event: Event) {
  const target = event.target as HTMLInputElement;
  const formatted = formatThousands(target.value, true);
  variantPriceInput.value = formatted;
  target.value = formatted;
  const parsed = parseDigits(formatted, true);
  variantDraft.value.priceAdjustment = parsed ?? 0;
}

const effectivePrice = computed(() => {
  const base = Number.isFinite(props.basePrice) ? Number(props.basePrice) : 0;
  return base + (Number(variantDraft.value.priceAdjustment) || 0);
});

const isEffectivePriceInvalid = computed(() => effectivePrice.value < 0);

function handleSave() {
  const trimmed = variantDraft.value.name.trim();
  if (!trimmed) {
    toastStore.error('Nama varian wajib diisi');
    return;
  }
  const rawPrice = variantPriceInput.value.trim();
  if (rawPrice === '-') {
    toastStore.error('Selisih harga varian tidak valid');
    return;
  }
  const adj = rawPrice === '' ? 0 : parseDigits(rawPrice, true);
  if (adj === null || !Number.isFinite(adj)) {
    toastStore.error('Selisih harga varian tidak valid');
    return;
  }
  const base = Number.isFinite(props.basePrice) ? Number(props.basePrice) : 0;
  if (base + adj < 0) {
    toastStore.error(
      `Harga efektif varian (${formatRupiah(base + adj)}) tidak boleh kurang dari Rp 0`,
    );
    return;
  }

  emit('save', {
    id: variantDraft.value.id || makeTempId('var'),
    name: trimmed,
    priceAdjustment: adj,
    isAvailable: Boolean(variantDraft.value.isAvailable),
    icon: variantDraft.value.icon || null,
  });
  emit('update:open', false);
}

function handleDelete() {
  emit('delete');
  emit('update:open', false);
}
</script>

<template>
  <BottomSheet
    :open="open"
    :title="isEdit ? 'Edit Varian' : 'Tambah Varian'"
    description="Atur nama, selisih harga, ikon, dan status ketersediaan"
    max-height-class="max-h-[85vh]"
    content-class="p-0"
    :hide-handle="true"
    @update:open="emit('update:open', $event)"
  >
    <template #header="{ close }">
      <div class="px-5 pt-3 pb-3 border-b border-gray-100 space-y-2.5">
        <div class="mx-auto h-1.5 w-12 rounded-full bg-gray-200" aria-hidden="true" />
        <div class="flex items-center justify-between gap-2">
          <div>
            <p class="text-base font-black text-gray-900">
              {{ isEdit ? 'Edit Varian' : 'Tambah Varian' }}
            </p>
            <p class="text-[11px] text-gray-500">
              Atur nama, selisih harga, ikon, dan status ketersediaan
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup editor varian"
            @click="close"
            class="h-8 w-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer"
          >
            <X class="w-4 h-4" />
          </button>
        </div>
      </div>
    </template>

    <div class="p-5 space-y-4">
      <div class="space-y-1.5">
        <label for="variant-draft-name" class="text-xs font-bold text-gray-700 block">
          Nama Varian <span class="text-rose-500">*</span>
        </label>
        <input
          id="variant-draft-name"
          v-model="variantDraft.name"
          type="text"
          placeholder="Contoh: Iced, Hot, atau Large"
          class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-semibold text-gray-900 placeholder:text-gray-400 focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
        />
      </div>

      <div class="space-y-1.5">
        <label for="variant-draft-price" class="text-xs font-bold text-gray-700 block">
          Selisih Harga (0 = Gratis)
        </label>
        <div class="relative">
          <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">Rp</span>
          <input
            id="variant-draft-price"
            :value="variantPriceInput"
            @input="onVariantPriceInput"
            type="text"
            inputmode="numeric"
            placeholder="0"
            class="w-full h-11 pl-10 pr-3.5 rounded-2xl border bg-[#F7FAF8] text-xs font-semibold text-gray-900 tabular-nums placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:bg-white focus:ring-2"
            :class="
              isEffectivePriceInvalid
                ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                : 'border-gray-200 focus:border-[#0F3822] focus:ring-[#0F3822]/15'
            "
          />
        </div>
        <p
          v-if="isEffectivePriceInvalid"
          role="alert"
          class="text-[11px] font-semibold text-rose-600 tabular-nums"
        >
          Harga efektif menjadi {{ formatRupiah(effectivePrice) }}. Minimal Rp 0.
        </p>
        <p v-else class="text-[11px] text-gray-500 tabular-nums">
          Harga efektif varian: <strong class="text-gray-800">{{ formatRupiah(effectivePrice) }}</strong>
        </p>
      </div>

      <div class="space-y-1.5">
        <span class="text-xs font-bold text-gray-700 block">Ikon Varian</span>
        <div class="flex flex-wrap gap-2" role="group" aria-label="Ikon Varian">
          <button
            v-for="ico in ICON_OPTIONS"
            :key="String(ico.value)"
            type="button"
            :aria-pressed="variantDraft.icon === ico.value"
            @click="variantDraft.icon = ico.value"
            class="h-9 px-3.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
            :class="
              variantDraft.icon === ico.value
                ? 'bg-[#0F3822] text-white'
                : 'bg-[#E5ECE7] text-gray-800 hover:bg-[#DCE6DF]'
            "
          >
            <component v-if="ico.iconComponent" :is="ico.iconComponent" class="w-3.5 h-3.5 shrink-0" />
            <span>{{ ico.shortLabel }}</span>
          </button>
        </div>
      </div>

      <div class="rounded-2xl bg-[#F7FAF8] border border-gray-200/70 p-3.5 flex items-center justify-between gap-3">
        <div>
          <p class="text-xs font-bold text-gray-900">Varian Tersedia</p>
          <p class="text-[11px] text-gray-500">Pelanggan dapat memilih varian ini</p>
        </div>
        <button
          type="button"
          role="switch"
          :aria-checked="variantDraft.isAvailable"
          aria-label="Varian Tersedia"
          @click="variantDraft.isAvailable = !variantDraft.isAvailable"
          class="w-11 h-6 rounded-full p-0.5 transition-colors duration-150 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
          :class="variantDraft.isAvailable ? 'bg-[#0F3822]' : 'bg-gray-300'"
        >
          <span
            class="block w-5 h-5 rounded-full bg-white shadow-xs transition-transform duration-150"
            :class="variantDraft.isAvailable ? 'translate-x-5' : 'translate-x-0'"
          />
        </button>
      </div>
    </div>

    <template #footer>
      <div class="p-4 border-t border-gray-100 bg-white flex items-center gap-2.5">
        <button
          v-if="isEdit"
          type="button"
          @click="handleDelete"
          class="h-11 px-4 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors duration-150"
        >
          <Trash2 class="w-4 h-4" />
          <span>Hapus</span>
        </button>
        <button
          type="button"
          @click="handleSave"
          class="flex-1 h-11 rounded-full bg-[#0F3822] hover:bg-[#18492E] text-white text-xs font-bold cursor-pointer transition-colors duration-150"
        >
          Simpan Varian
        </button>
      </div>
    </template>
  </BottomSheet>
</template>
