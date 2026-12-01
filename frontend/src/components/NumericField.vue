<script setup lang="ts">
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    modelValue: number | string | null | undefined;
    id?: string;
    prefix?: string;
    suffix?: string;
    placeholder?: string;
    allowDecimal?: boolean;
    size?: 'md' | 'sm';
    bgClass?: string;
    borderClass?: string;
    disabled?: boolean;
    ariaLabel?: string;
  }>(),
  {
    id: undefined,
    prefix: '',
    suffix: '',
    placeholder: '0',
    allowDecimal: false,
    size: 'md',
    bgClass: 'bg-[#F7FAF8]',
    borderClass: 'border-gray-200',
    disabled: false,
    ariaLabel: undefined,
  },
);

const emit = defineEmits<{
  (e: 'update:modelValue', value: number | string): void;
}>();

function formatThousands(digits: string): string {
  if (!digits) return '';
  const normalized = digits.replace(/^0+(?=\d)/, '');
  return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

const displayValue = computed(() => {
  const val = props.modelValue;
  if (val === null || val === undefined || val === '') return '';

  if (props.allowDecimal) {
    const str = String(val).replace(',', '.');
    const [intPart = '', decPart] = str.split('.');
    const cleanInt = intPart.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
    if (decPart !== undefined) {
      return `${cleanInt || '0'}.${decPart.replace(/\D/g, '')}`;
    }
    return cleanInt;
  }

  const digits = String(val).replace(/\D/g, '');
  if (!digits) return '';
  return formatThousands(digits);
});

function handleInput(event: Event) {
  const input = event.target as HTMLInputElement;
  const raw = input.value;
  const isNumberModel = typeof props.modelValue === 'number';

  if (props.allowDecimal) {
    const cleaned = raw.replace(',', '.').replace(/[^0-9.]/g, '');
    const parts = cleaned.split('.');
    const normalized =
      parts.length > 1 ? `${parts[0]}.${parts.slice(1).join('').slice(0, 2)}` : parts[0];
    if (input.value !== normalized) {
      input.value = normalized;
    }

    if (isNumberModel) {
      const parsed = Number(normalized);
      emit('update:modelValue', normalized && Number.isFinite(parsed) ? parsed : 0);
    } else {
      emit('update:modelValue', normalized);
    }
    return;
  }

  const digits = raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  const formatted = digits ? formatThousands(digits) : '';
  if (input.value !== formatted) {
    input.value = formatted;
  }

  if (isNumberModel) {
    emit('update:modelValue', digits ? Number(digits) : 0);
  } else {
    emit('update:modelValue', digits);
  }
}

const heightClass = computed(() => (props.size === 'sm' ? 'h-10' : 'h-11'));
const leftPadClass = computed(() => (props.prefix ? 'pl-10' : 'pl-3.5'));
const rightPadClass = computed(() => (props.suffix ? 'pr-12' : 'pr-3.5'));
</script>

<template>
  <div class="relative flex items-center">
    <span
      v-if="prefix"
      class="pointer-events-none absolute left-3.5 text-xs font-bold text-gray-400 select-none"
    >
      {{ prefix }}
    </span>
    <input
      :id="id"
      type="text"
      :inputmode="allowDecimal ? 'decimal' : 'numeric'"
      :value="displayValue"
      :placeholder="placeholder"
      :disabled="disabled"
      :aria-label="ariaLabel"
      autocomplete="off"
      class="w-full rounded-2xl border text-xs font-bold text-gray-900 tabular-nums placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15 transition-colors disabled:opacity-60"
      :class="[heightClass, leftPadClass, rightPadClass, bgClass, borderClass]"
      @input="handleInput"
    />
    <span
      v-if="suffix"
      class="pointer-events-none absolute right-3.5 text-[11px] font-bold text-gray-400 select-none"
    >
      {{ suffix }}
    </span>
  </div>
</template>
