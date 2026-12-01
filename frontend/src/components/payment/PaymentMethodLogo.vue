<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Banknote, Landmark } from 'lucide-vue-next';
import defaultQrisLogo from '@/assets/qris-logo.svg';

const props = withDefaults(
  defineProps<{
    logoUrl?: string | null;
    archetype?: 'qr_image' | 'account_transfer' | 'pay_on_fulfillment' | string | null;
    alt?: string;
    size?: 'sm' | 'md';
    disabled?: boolean;
  }>(),
  {
    logoUrl: null,
    archetype: 'qr_image',
    alt: 'Logo metode pembayaran',
    size: 'md',
    disabled: false,
  },
);

const imgError = ref(false);

const normalizedLogoUrl = computed(() => {
  const raw = typeof props.logoUrl === 'string' ? props.logoUrl.trim() : '';
  return raw.length > 0 ? raw : null;
});

watch(normalizedLogoUrl, () => {
  imgError.value = false;
});

const hasCustomLogo = computed(() => Boolean(normalizedLogoUrl.value) && !imgError.value);

const boxSizeClass = computed(() =>
  props.size === 'sm' ? 'h-9 w-9 rounded-xl' : 'h-10 w-10 rounded-2xl',
);

const iconSizeClass = computed(() => (props.size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'));
</script>

<template>
  <div
    class="border flex items-center justify-center shrink-0 overflow-hidden"
    :class="[
      boxSizeClass,
      disabled
        ? 'bg-gray-100 text-gray-400 border-gray-200 grayscale opacity-75'
        : hasCustomLogo || archetype === 'qr_image'
          ? 'bg-white border-gray-200/80'
          : archetype === 'account_transfer'
            ? 'bg-sky-50 text-sky-700 border-sky-200/70'
            : 'bg-emerald-50 text-[#0F3822] border-emerald-200/70',
    ]"
  >
    <img
      v-if="hasCustomLogo && normalizedLogoUrl"
      :src="normalizedLogoUrl"
      :alt="alt"
      class="w-full h-full object-contain p-1"
      @error="imgError = true"
    />
    <img
      v-else-if="archetype === 'qr_image'"
      :src="defaultQrisLogo"
      alt="QRIS"
      class="w-full h-full object-contain p-0.5"
    />
    <Landmark v-else-if="archetype === 'account_transfer'" :class="iconSizeClass" class="stroke-[2.1]" />
    <Banknote v-else :class="iconSizeClass" class="stroke-[2.1]" />
  </div>
</template>
