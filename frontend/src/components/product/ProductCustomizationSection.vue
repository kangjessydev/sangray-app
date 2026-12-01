<script setup lang="ts">
import { Check, Coffee, Flame, Snowflake, Sparkles } from 'lucide-vue-next';
import type {
  V2ProductAddonGroup,
  V2ProductAddonOption,
  V2ProductVariant,
} from '@/utils/catalogApi';
import { getGroupDisplayType, getSortedAddonOptions } from '@/composables/useProductDetail';

const props = defineProps<{
  variants: V2ProductVariant[];
  selectedVariantId: string | null;
  activeAddonGroups: V2ProductAddonGroup[];
  selectedAddonIds: Record<string, string[]>;
  kitchenNotes: string;
}>();

const emit = defineEmits<{
  'select-variant': [variant: V2ProductVariant];
  'select-single-option': [group: V2ProductAddonGroup, option: V2ProductAddonOption];
  'toggle-checkbox-option': [group: V2ProductAddonGroup, option: V2ProductAddonOption];
  'update:kitchenNotes': [value: string];
}>();

function isOptionSelected(groupId: string, optionId: string): boolean {
  return (props.selectedAddonIds[groupId] || []).includes(optionId);
}

function isCheckboxOptionDisabled(group: V2ProductAddonGroup, option: V2ProductAddonOption): boolean {
  if (option.isAvailable === false) return true;
  if (isOptionSelected(group.id, option.id)) return false;
  const current = props.selectedAddonIds[group.id] || [];
  return group.maxSelections > 0 && current.length >= group.maxSelections;
}
</script>

<template>
  <div class="px-4 mt-2">
    <div class="bg-white rounded-3xl p-5 shadow-xs border border-gray-100/90 space-y-6">
      <!-- VARIAN PRODUK (hanya tampil jika variants.length > 0) -->
      <div v-if="variants.length > 0">
        <div class="flex items-center justify-between mb-2">
          <h3 class="text-xs font-black text-gray-900">Pilihan Varian</h3>
          <span class="text-[9px] font-bold text-emerald-800 bg-[#E5ECE7] px-2 py-0.5 rounded-full">
            WAJIB
          </span>
        </div>
        <div class="bg-[#E5ECE7] rounded-2xl p-1 flex flex-wrap items-center gap-1">
          <button
            v-for="variant in variants"
            :key="variant.id"
            type="button"
            :disabled="variant.isAvailable === false"
            @click="emit('select-variant', variant)"
            class="flex-1 min-w-[100px] h-9 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            :class="[
              variant.isAvailable === false
                ? 'opacity-45 text-gray-400 cursor-not-allowed line-through'
                : selectedVariantId === variant.id
                  ? 'bg-[#0F3822] text-white font-bold shadow-xs cursor-pointer'
                  : 'text-gray-700 hover:text-gray-900 cursor-pointer',
            ]"
          >
            <Snowflake v-if="variant.icon === 'snowflake'" class="h-3.5 w-3.5 stroke-[2.2] shrink-0" />
            <Flame v-else-if="variant.icon === 'flame'" class="h-3.5 w-3.5 stroke-[2] shrink-0" />
            <Coffee v-else-if="variant.icon === 'coffee'" class="h-3.5 w-3.5 stroke-[2] shrink-0" />
            <Sparkles v-else-if="variant.icon === 'sparkles'" class="h-3.5 w-3.5 stroke-[2] shrink-0" />
            <span class="truncate">{{ variant.name }}</span>
            <span
              v-if="variant.priceAdjustment !== 0"
              class="text-[10px] tabular-nums opacity-85"
            >
              ({{ variant.priceAdjustment > 0 ? '+' : '-' }}Rp {{ Math.abs(variant.priceAdjustment).toLocaleString('id-ID') }})
            </span>
          </button>
        </div>
      </div>

      <!-- GRUP ADDON DINAMIS (tab / radio / checkbox) -->
      <div v-for="group in activeAddonGroups" :key="group.id">
        <div class="flex items-center justify-between mb-0.5">
          <h3 class="text-xs font-bold text-gray-900">{{ group.name }}</h3>
          <span
            v-if="group.minSelections >= 1"
            class="text-[9px] font-bold text-emerald-800 bg-[#E5ECE7] px-2 py-0.5 rounded-full"
          >
            WAJIB
          </span>
          <span
            v-else
            class="text-[9px] font-bold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full"
          >
            OPSIONAL
          </span>
        </div>
        <p class="text-[10px] text-gray-500 mb-2">
          <template v-if="getGroupDisplayType(group) === 'checkbox'">
            Pilih maksimal {{ group.maxSelections }}
            <template v-if="group.minSelections > 0"> (min. {{ group.minSelections }})</template>
          </template>
          <template v-else>
            {{ group.minSelections >= 1 ? 'Pilih 1 opsi' : 'Opsional • Pilih 1 opsi' }}
          </template>
        </p>

        <!-- DISPLAY TYPE: TAB -->
        <div
          v-if="getGroupDisplayType(group) === 'tab'"
          class="bg-[#E5ECE7] rounded-2xl p-1 flex flex-wrap items-center gap-1"
        >
          <button
            v-for="opt in getSortedAddonOptions(group)"
            :key="opt.id"
            type="button"
            :disabled="opt.isAvailable === false"
            @click="emit('select-single-option', group, opt)"
            class="flex-1 min-w-[96px] min-h-9 px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            :class="[
              opt.isAvailable === false
                ? 'opacity-45 text-gray-400 cursor-not-allowed line-through'
                : isOptionSelected(group.id, opt.id)
                  ? 'bg-[#0F3822] text-white font-bold shadow-xs cursor-pointer'
                  : 'text-gray-700 hover:text-gray-900 cursor-pointer',
            ]"
          >
            <Snowflake v-if="opt.icon === 'snowflake'" class="h-3.5 w-3.5 shrink-0" />
            <Flame v-else-if="opt.icon === 'flame'" class="h-3.5 w-3.5 shrink-0" />
            <Coffee v-else-if="opt.icon === 'coffee'" class="h-3.5 w-3.5 shrink-0" />
            <Sparkles v-else-if="opt.icon === 'sparkles'" class="h-3.5 w-3.5 shrink-0" />
            <span class="truncate">{{ opt.name }}</span>
            <span v-if="opt.badge" class="text-[9px] px-1.5 py-0.5 rounded bg-white/20">
              {{ opt.badge }}
            </span>
            <span class="text-[10px] tabular-nums opacity-85">
              {{ opt.price > 0 ? `+Rp ${opt.price.toLocaleString('id-ID')}` : 'Gratis' }}
            </span>
          </button>
        </div>

        <!-- DISPLAY TYPE: RADIO -->
        <div
          v-else-if="getGroupDisplayType(group) === 'radio'"
          role="radiogroup"
          :aria-label="group.name"
          class="space-y-1"
        >
          <button
            v-for="opt in getSortedAddonOptions(group)"
            :key="opt.id"
            type="button"
            role="radio"
            :aria-checked="isOptionSelected(group.id, opt.id)"
            :disabled="opt.isAvailable === false"
            @click="emit('select-single-option', group, opt)"
            class="w-full text-left flex items-center justify-between p-2.5 rounded-2xl border transition-colors duration-150 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            :class="[
              opt.isAvailable === false
                ? 'opacity-50 cursor-not-allowed bg-gray-50/50 border-transparent'
                : isOptionSelected(group.id, opt.id)
                  ? 'bg-[#F0F5F2] border-[#D5E3D8] cursor-pointer'
                  : 'bg-transparent border-transparent hover:bg-gray-50/70 cursor-pointer group',
            ]"
          >
            <div class="flex items-center gap-2.5 min-w-0 pr-2">
              <div
                class="h-4 w-4 rounded-full border flex items-center justify-center shrink-0 transition-colors bg-white"
                :class="isOptionSelected(group.id, opt.id) ? 'border-[#0F3822]' : 'border-gray-300 group-hover:border-gray-400'"
              >
                <div v-if="isOptionSelected(group.id, opt.id)" class="h-2 w-2 rounded-full bg-[#0F3822]" />
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span
                    class="text-xs font-semibold text-gray-900 tracking-tight"
                    :class="opt.isAvailable === false ? 'line-through text-gray-400' : ''"
                  >
                    {{ opt.name }}
                  </span>
                  <span
                    v-if="opt.badge"
                    class="text-[9px] font-medium text-[#C75A1F] bg-[#FFE7D9] px-1.5 py-0.5 rounded-md"
                  >
                    {{ opt.badge }}
                  </span>
                  <span
                    v-if="opt.isAvailable === false"
                    class="text-[9px] font-bold text-gray-500 bg-gray-200 px-1.5 py-0.5 rounded-md"
                  >
                    Habis
                  </span>
                </div>
                <p
                  v-if="opt.description"
                  class="text-[11px] text-gray-500 font-normal mt-0.5 leading-relaxed"
                >
                  {{ opt.description }}
                </p>
              </div>
            </div>
            <span
              class="text-xs tabular-nums shrink-0"
              :class="opt.price > 0 ? 'font-semibold text-gray-900' : 'font-medium text-gray-500'"
            >
              {{ opt.price > 0 ? `+Rp ${opt.price.toLocaleString('id-ID')}` : 'Gratis' }}
            </span>
          </button>
        </div>

        <!-- DISPLAY TYPE: CHECKBOX -->
        <div v-else class="space-y-1">
          <label
            v-for="opt in getSortedAddonOptions(group)"
            :key="opt.id"
            class="flex items-center justify-between p-2.5 rounded-2xl border transition-colors select-none"
            :class="[
              isCheckboxOptionDisabled(group, opt)
                ? 'opacity-50 cursor-not-allowed bg-gray-50/50 border-transparent'
                : isOptionSelected(group.id, opt.id)
                  ? 'bg-[#F0F5F2] border-[#D5E3D8] cursor-pointer'
                  : 'bg-transparent border-transparent hover:bg-gray-50/70 cursor-pointer group',
            ]"
          >
            <div class="flex items-center gap-2.5 min-w-0 pr-2">
              <div
                class="h-5 w-5 rounded-[6px] border flex items-center justify-center shrink-0 transition-colors"
                :class="
                  isOptionSelected(group.id, opt.id)
                    ? 'bg-[#0F3822] border-[#0F3822] text-white shadow-2xs'
                    : 'bg-white border-gray-300 group-hover:border-gray-400'
                "
              >
                <Check v-if="isOptionSelected(group.id, opt.id)" class="h-3.5 w-3.5 stroke-[3]" />
              </div>
              <input
                type="checkbox"
                :checked="isOptionSelected(group.id, opt.id)"
                :disabled="isCheckboxOptionDisabled(group, opt)"
                @change="emit('toggle-checkbox-option', group, opt)"
                class="sr-only"
              />
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span
                    class="text-xs font-semibold text-gray-900 tracking-tight"
                    :class="opt.isAvailable === false ? 'line-through text-gray-400' : ''"
                  >
                    {{ opt.name }}
                  </span>
                  <span
                    v-if="opt.badge"
                    class="text-[9px] font-medium text-[#C75A1F] bg-[#FFE7D9] px-1.5 py-0.5 rounded-md"
                  >
                    {{ opt.badge }}
                  </span>
                  <span
                    v-if="opt.isAvailable === false"
                    class="text-[9px] font-bold text-gray-500 bg-gray-200 px-1.5 py-0.5 rounded-md"
                  >
                    Habis
                  </span>
                </div>
                <p
                  v-if="opt.description"
                  class="text-[11px] text-gray-500 font-normal mt-0.5 leading-relaxed"
                >
                  {{ opt.description }}
                </p>
              </div>
            </div>
            <span
              class="text-xs tabular-nums shrink-0"
              :class="opt.price > 0 ? 'font-semibold text-gray-900' : 'font-medium text-gray-500'"
            >
              {{ opt.price > 0 ? `+Rp ${opt.price.toLocaleString('id-ID')}` : 'Gratis' }}
            </span>
          </label>
        </div>
      </div>

      <!-- Catatan untuk Dapur -->
      <div>
        <div class="flex items-center justify-between mb-1.5">
          <h3 class="text-xs font-bold text-gray-900">Catatan untuk Dapur</h3>
          <span class="text-[10px] text-gray-400 font-medium tabular-nums">{{ kitchenNotes.length }}/150</span>
        </div>
        <textarea
          :value="kitchenNotes"
          @input="emit('update:kitchenNotes', ($event.target as HTMLTextAreaElement).value)"
          maxlength="150"
          rows="2"
          placeholder="Contoh: es dipisah, sedotan ramah lingkungan, dll."
          class="w-full rounded-2xl bg-[#F0F5F2] border border-[#E2ECE5] p-3 text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:bg-white focus:border-[#0F3822]/40 focus:ring-4 focus:ring-[#0F3822]/10 resize-none shadow-2xs transition-colors duration-150 ease-out"
        ></textarea>
      </div>
    </div>
  </div>
</template>
