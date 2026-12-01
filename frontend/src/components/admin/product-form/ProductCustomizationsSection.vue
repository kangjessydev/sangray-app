<script setup lang="ts">
import { computed } from 'vue';
import { ChevronRight, Info, Plus, Sparkles, Trash2 } from 'lucide-vue-next';
import type { V2ProductAddonGroup, V2ProductVariant } from '@/utils/catalogStorage';
import { formatVariantPriceSummary, getDisplayTypeLabel } from './productFormHelpers';

const props = defineProps<{
  variants: V2ProductVariant[];
  addonGroups: V2ProductAddonGroup[];
  isPastryCategory: boolean;
  selectedCategoryName: string | null;
}>();

const emit = defineEmits<{
  (e: 'apply-drink-preset'): void;
  (e: 'clear-customizations'): void;
  (e: 'add-variant'): void;
  (e: 'edit-variant', index: number): void;
  (e: 'add-group'): void;
  (e: 'edit-group', index: number): void;
}>();

const hasCustomizations = computed(
  () => props.variants.length > 0 || props.addonGroups.length > 0,
);

function getGroupVariantSummary(group: V2ProductAddonGroup): string | null {
  if (!Array.isArray(group.visibleVariantIds) || group.visibleVariantIds.length === 0) {
    return null;
  }
  const names = group.visibleVariantIds
    .map((id) => props.variants.find((v) => v.id === id)?.name?.trim())
    .filter((n): n is string => Boolean(n));
  if (names.length === 0) return null;
  return `Hanya: ${names.join(', ')}`;
}
</script>

<template>
  <section
    aria-labelledby="card-variants-title"
    class="rounded-3xl bg-white border border-gray-200/70 p-4 shadow-sm space-y-4"
  >
    <div class="flex items-center justify-between">
      <div>
        <h2 id="card-variants-title" class="text-sm font-black text-gray-900">Varian &amp; Grup Addon</h2>
        <p class="text-[11px] text-gray-500 tabular-nums">
          {{ variants.length }} varian • {{ addonGroups.length }} grup addon
        </p>
      </div>
    </div>

    <!-- Banner Kontekstual: Pastry vs Minuman/Paket -->
    <div
      v-if="isPastryCategory"
      class="rounded-2xl bg-[#F7FAF8] border border-gray-200/80 p-3.5 space-y-2.5"
    >
      <div class="flex items-start gap-2.5">
        <Info class="w-4 h-4 text-[#0F3822] shrink-0 mt-0.5" />
        <p class="text-xs text-gray-700 leading-relaxed">
          Menu kategori <span class="font-bold">{{ selectedCategoryName }}</span> umumnya tidak memerlukan varian suhu, es batu, atau takaran gula minuman.
        </p>
      </div>
      <button
        v-if="hasCustomizations"
        type="button"
        @click="emit('clear-customizations')"
        class="h-9 px-3.5 rounded-full bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors duration-150"
      >
        <Trash2 class="w-3.5 h-3.5" />
        <span>Kosongkan Varian &amp; Opsi</span>
      </button>
    </div>

    <div
      v-else
      class="rounded-2xl bg-[#0F3822]/5 border border-[#0F3822]/15 p-3.5 space-y-2.5"
    >
      <div class="flex items-start gap-2.5">
        <Sparkles class="w-4 h-4 text-[#0F3822] shrink-0 mt-0.5" />
        <div class="text-xs text-gray-700 leading-relaxed">
          <p class="font-bold text-[#0F3822]">Preset Minuman Sangray</p>
          <p class="text-[11px] text-gray-600 mt-0.5">
            Isi otomatis varian Iced/Hot &amp; 4 grup standar (Gula Aren, Es Batu, Pilihan Susu, Topping).
          </p>
        </div>
      </div>
      <div class="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          @click="emit('apply-drink-preset')"
          class="h-9 px-4 rounded-full bg-[#E5ECE7] text-[#0F3822] hover:bg-[#DCE6DF] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors duration-150"
        >
          <Sparkles class="w-3.5 h-3.5" />
          <span>Gunakan Preset Minuman Sangray</span>
        </button>

        <button
          v-if="hasCustomizations"
          type="button"
          @click="emit('clear-customizations')"
          class="h-9 px-3.5 rounded-full bg-white border border-gray-200 text-gray-800 hover:bg-gray-50 text-[11px] font-bold cursor-pointer transition-colors duration-150"
        >
          Kosongkan
        </button>
      </div>
    </div>

    <!-- SUB-BAGIAN A: DAFTAR KARTU RINGKAS VARIAN -->
    <div class="space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <h3 class="text-xs font-black text-gray-800 uppercase tracking-wide">Varian Menu</h3>
        <button
          type="button"
          @click="emit('add-variant')"
          class="h-8 px-3.5 rounded-full bg-[#E5ECE7] text-[#0F3822] hover:bg-[#DCE6DF] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors duration-150"
        >
          <Plus class="w-3.5 h-3.5" />
          <span>Tambah Varian</span>
        </button>
      </div>

      <div
        v-if="variants.length === 0"
        class="rounded-2xl bg-[#F7FAF8] border border-dashed border-gray-200 p-3.5 text-center text-[11px] text-gray-500"
      >
        Belum ada varian (contoh: Iced, Hot, Regular, Large).
      </div>

      <div v-else class="space-y-2">
        <button
          v-for="(variant, vIdx) in variants"
          :key="variant.id"
          type="button"
          @click="emit('edit-variant', vIdx)"
          class="w-full rounded-2xl bg-[#F7FAF8] hover:bg-[#F3F7F4] border border-gray-200/80 px-3.5 py-3 flex items-center justify-between gap-3 text-left transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
        >
          <div class="min-w-0 space-y-0.5">
            <p class="text-xs font-bold text-gray-900 truncate">
              {{ variant.name || `Varian #${vIdx + 1}` }}
            </p>
            <p class="text-[11px] text-gray-500 tabular-nums truncate">
              {{ formatVariantPriceSummary(variant.priceAdjustment) }}
              <span class="mx-1">•</span>
              <span :class="variant.isAvailable ? 'text-emerald-700 font-semibold' : 'text-rose-600 font-semibold'">
                {{ variant.isAvailable ? 'Tersedia' : 'Habis' }}
              </span>
            </p>
          </div>
          <ChevronRight class="w-4 h-4 text-gray-400 shrink-0" />
        </button>
      </div>
    </div>

    <!-- SUB-BAGIAN B: DAFTAR KARTU RINGKAS GRUP ADDON -->
    <div class="space-y-2.5 pt-2 border-t border-gray-100">
      <div class="flex items-center justify-between gap-2">
        <h3 class="text-xs font-black text-gray-800 uppercase tracking-wide">Grup Opsi Addon</h3>
        <button
          type="button"
          @click="emit('add-group')"
          class="h-8 px-3.5 rounded-full bg-[#E5ECE7] text-[#0F3822] hover:bg-[#DCE6DF] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors duration-150"
        >
          <Plus class="w-3.5 h-3.5" />
          <span>Tambah Grup Opsi</span>
        </button>
      </div>

      <div
        v-if="addonGroups.length === 0"
        class="rounded-2xl bg-[#F7FAF8] border border-dashed border-gray-200 p-3.5 text-center text-[11px] text-gray-500"
      >
        Belum ada grup opsi (contoh: Takaran Gula, Pilihan Susu, Topping).
      </div>

      <div v-else class="space-y-2">
        <button
          v-for="(group, gIdx) in addonGroups"
          :key="group.id"
          type="button"
          @click="emit('edit-group', gIdx)"
          class="w-full rounded-2xl bg-[#F7FAF8] hover:bg-[#F3F7F4] border border-gray-200/80 px-3.5 py-3 flex items-center justify-between gap-3 text-left transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
        >
          <div class="min-w-0 space-y-0.5">
            <div class="flex items-center gap-2">
              <p class="text-xs font-bold text-gray-900 truncate">
                {{ group.name || `Grup #${gIdx + 1}` }}
              </p>
              <span
                v-if="!group.isActive"
                class="px-2 py-0.5 rounded-full bg-gray-200 text-gray-600 text-[10px] font-bold shrink-0"
              >
                Nonaktif
              </span>
            </div>
            <p class="text-[11px] text-gray-500 tabular-nums truncate">
              {{ getDisplayTypeLabel(group.displayType) }}
              <span class="mx-1">•</span>
              {{ group.minSelections > 0 ? 'Wajib' : 'Opsional' }}
              <span class="mx-1">•</span>
              {{ group.options.length }} opsi
              <template v-if="getGroupVariantSummary(group)">
                <span class="mx-1">•</span>
                <span class="font-semibold text-[#0F3822]">{{ getGroupVariantSummary(group) }}</span>
              </template>
            </p>
          </div>
          <ChevronRight class="w-4 h-4 text-gray-400 shrink-0" />
        </button>
      </div>
    </div>
  </section>
</template>
