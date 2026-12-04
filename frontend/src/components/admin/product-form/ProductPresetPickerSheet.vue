<script setup lang="ts">
import { ref, watch } from 'vue';
import { Check, X } from 'lucide-vue-next';
import BottomSheet from '@/components/BottomSheet.vue';

const props = withDefaults(
  defineProps<{
    open: boolean;
    modelValue: string;
    title: string;
    description: string;
    presets: readonly string[];
    layout?: 'pills' | 'radio-list';
    nested?: boolean;
    emptyLabel?: string;
    customPlaceholder?: string;
    customAriaLabel?: string;
    customInputId?: string;
    saveButtonLabel?: string;
    closeLabel?: string;
    maxHeightClass?: string;
  }>(),
  {
    layout: 'pills',
    nested: false,
    emptyLabel: 'Kosongkan / Tidak Tampil',
    customPlaceholder: 'Tulis nilai custom...',
    customAriaLabel: 'Isi custom',
    customInputId: 'custom-preset-input',
    saveButtonLabel: 'Simpan',
    closeLabel: 'Tutup panel',
    maxHeightClass: 'max-h-[82vh]',
  },
);

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'update:modelValue', value: string): void;
}>();

const isCustomMode = ref(false);
const customInput = ref('');

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return;
    const current = (props.modelValue || '').trim();
    const isPreset = props.presets.includes(current);
    if (current && !isPreset) {
      isCustomMode.value = true;
      customInput.value = current;
    } else {
      isCustomMode.value = false;
      customInput.value = '';
    }
  },
  { immediate: true },
);

function selectPreset(value: string) {
  emit('update:modelValue', value);
  isCustomMode.value = false;
  emit('update:open', false);
}

function saveCustom() {
  emit('update:modelValue', customInput.value.trim());
  emit('update:open', false);
}
</script>

<template>
  <BottomSheet
    :open="open"
    :nested="nested"
    :title="title"
    :description="description"
    :max-height-class="maxHeightClass"
    content-class="p-0"
    :hide-handle="true"
    @update:open="emit('update:open', $event)"
  >
    <template #header="{ close }">
      <div class="px-5 pt-3 pb-3 border-b border-gray-100 space-y-2.5">
        <div class="mx-auto h-1.5 w-12 rounded-full bg-gray-200" aria-hidden="true" />
        <div class="flex items-center justify-between gap-2">
          <div>
            <p class="text-base font-black text-gray-900">{{ title }}</p>
            <p class="text-[11px] text-gray-500">{{ description }}</p>
          </div>
          <button
            type="button"
            :aria-label="closeLabel"
            @click="close"
            class="relative after:content-[''] after:absolute after:-inset-1.5 h-8 w-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            <X class="w-4 h-4" />
          </button>
        </div>
      </div>
    </template>

    <!-- Layout Radio List (contoh: Badge Opsi Addon) -->
    <div
      v-if="layout === 'radio-list'"
      class="p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-2"
    >
      <button
        type="button"
        :aria-pressed="!modelValue && !isCustomMode"
        @click="selectPreset('')"
        class="w-full h-11 px-4 rounded-2xl border flex items-center justify-between gap-3 text-xs transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
        :class="
          !modelValue && !isCustomMode
            ? 'bg-[#EAF2EC]/75 border-[#0F3822] text-[#0F3822] font-bold'
            : 'bg-white border-gray-200 text-gray-800 font-semibold hover:bg-gray-50'
        "
      >
        <span>{{ emptyLabel }}</span>
        <span
          class="w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors duration-150"
          :class="
            !modelValue && !isCustomMode
              ? 'border-[#0F3822] bg-[#0F3822]'
              : 'border-gray-300 bg-white'
          "
          aria-hidden="true"
        >
          <span v-if="!modelValue && !isCustomMode" class="w-2 h-2 rounded-full bg-white" />
        </span>
      </button>

      <button
        v-for="preset in presets"
        :key="preset"
        type="button"
        :aria-pressed="modelValue === preset && !isCustomMode"
        @click="selectPreset(preset)"
        class="w-full h-11 px-4 rounded-2xl border flex items-center justify-between gap-3 text-xs transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
        :class="
          modelValue === preset && !isCustomMode
            ? 'bg-[#EAF2EC]/75 border-[#0F3822] text-[#0F3822] font-bold'
            : 'bg-white border-gray-200 text-gray-800 font-semibold hover:bg-gray-50'
        "
      >
        <span>{{ preset }}</span>
        <span
          class="w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors duration-150"
          :class="
            modelValue === preset && !isCustomMode
              ? 'border-[#0F3822] bg-[#0F3822]'
              : 'border-gray-300 bg-white'
          "
          aria-hidden="true"
        >
          <span v-if="modelValue === preset && !isCustomMode" class="w-2 h-2 rounded-full bg-white" />
        </span>
      </button>

      <div class="pt-1 space-y-2">
        <button
          type="button"
          :aria-pressed="isCustomMode"
          @click="isCustomMode = !isCustomMode"
          class="w-full h-11 px-4 rounded-2xl border flex items-center justify-between gap-3 text-xs transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
          :class="
            isCustomMode
              ? 'bg-[#EAF2EC]/75 border-[#0F3822] text-[#0F3822] font-bold'
              : 'bg-white border-gray-200 text-gray-800 font-semibold hover:bg-gray-50'
          "
        >
          <span>Isi Sendiri (Custom)</span>
          <span
            class="w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors duration-150"
            :class="isCustomMode ? 'border-[#0F3822] bg-[#0F3822]' : 'border-gray-300 bg-white'"
            aria-hidden="true"
          >
            <span v-if="isCustomMode" class="w-2 h-2 rounded-full bg-white" />
          </span>
        </button>

        <div
          v-if="isCustomMode"
          class="rounded-2xl bg-[#F7FAF8] border border-gray-200/80 p-3 space-y-2.5"
        >
          <input
            :id="customInputId"
            v-model="customInput"
            type="text"
            :placeholder="customPlaceholder"
            :aria-label="customAriaLabel"
            class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-white text-xs font-semibold text-gray-900 placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
          />
        </div>
      </div>
    </div>

    <!-- Layout Pills (default: Waktu Saji, Badge Sorotan, Tag Singkat) -->
    <div
      v-else
      class="p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3"
    >
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          :aria-pressed="!modelValue && !isCustomMode"
          @click="selectPreset('')"
          class="h-9 px-3.5 rounded-full text-xs font-semibold transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
          :class="
            !modelValue && !isCustomMode
              ? 'bg-[#0F3822] text-white shadow-xs inline-flex items-center gap-1.5'
              : 'bg-[#E5ECE7] text-gray-800 hover:bg-[#DCE4DE]'
          "
        >
          <Check v-if="!modelValue && !isCustomMode" class="h-3.5 w-3.5 shrink-0" />
          <span>{{ emptyLabel }}</span>
        </button>

        <button
          v-for="preset in presets"
          :key="preset"
          type="button"
          :aria-pressed="modelValue === preset && !isCustomMode"
          @click="selectPreset(preset)"
          class="h-9 px-3.5 rounded-full text-xs font-semibold transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
          :class="
            modelValue === preset && !isCustomMode
              ? 'bg-[#0F3822] text-white shadow-xs inline-flex items-center gap-1.5'
              : 'bg-[#E5ECE7] text-gray-800 hover:bg-[#DCE4DE]'
          "
        >
          <Check v-if="modelValue === preset && !isCustomMode" class="h-3.5 w-3.5 shrink-0" />
          <span>{{ preset }}</span>
        </button>

        <button
          type="button"
          :aria-pressed="isCustomMode"
          @click="isCustomMode = !isCustomMode"
          class="h-9 px-3.5 rounded-full text-xs font-semibold transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
          :class="
            isCustomMode
              ? 'bg-[#0F3822] text-white shadow-xs inline-flex items-center gap-1.5'
              : 'bg-[#E5ECE7] text-gray-800 hover:bg-[#DCE4DE]'
          "
        >
          <Check v-if="isCustomMode" class="h-3.5 w-3.5 shrink-0" />
          <span>Isi Sendiri (Custom)</span>
        </button>
      </div>

      <div
        v-if="isCustomMode"
        class="rounded-2xl bg-[#F7FAF8] border border-gray-200/80 p-3 space-y-2.5"
      >
        <input
          :id="customInputId"
          v-model="customInput"
          type="text"
          :placeholder="customPlaceholder"
          :aria-label="customAriaLabel"
          class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-white text-xs font-semibold text-gray-900 placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
        />
      </div>
    </div>

    <template v-if="isCustomMode" #footer>
      <div class="p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          @click="saveCustom"
          class="w-full h-11 rounded-full bg-[#0F3822] hover:bg-[#18492E] text-white text-xs font-bold transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F3822]"
        >
          {{ saveButtonLabel }}
        </button>
      </div>
    </template>
  </BottomSheet>
</template>
