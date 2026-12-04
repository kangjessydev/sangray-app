<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useSlots, watch } from 'vue';
import {
  DrawerContent,
  DrawerDescription,
  DrawerOverlay,
  DrawerPortal,
  DrawerRoot,
  DrawerRootNested,
  DrawerTitle,
} from 'vaul-vue';
import { X } from 'lucide-vue-next';

const HALF_SNAP = 0.55;
const FULL_SNAP = 0.96;
const EXPANDABLE_SNAP_POINTS: (number | string)[] = [HALF_SNAP, FULL_SNAP];

const props = withDefaults(
  defineProps<{
    open: boolean;
    title?: string;
    description?: string;
    nested?: boolean;
    maxHeightClass?: string;
    contentClass?: string;
    hideHandle?: boolean;
    showCloseButton?: boolean;
    closeLabel?: string;
    dismissible?: boolean;
    expandable?: boolean;
    initialSnap?: 'half' | 'full';
  }>(),
  {
    title: '',
    description: '',
    nested: false,
    maxHeightClass: 'max-h-[90dvh]',
    contentClass: 'p-5 pb-[max(1.75rem,env(safe-area-inset-bottom))]',
    hideHandle: false,
    showCloseButton: false,
    closeLabel: 'Tutup panel',
    dismissible: true,
    expandable: false,
    initialSnap: 'full',
  },
);

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
}>();

const slots = useSlots();

const rootComponent = computed(() => (props.nested ? DrawerRootNested : DrawerRoot));
const hasHeaderSlot = computed(() => Boolean(slots.header));
const hasFooterSlot = computed(() => Boolean(slots.footer));
const hasBuiltInHeader = computed(
  () => !hasHeaderSlot.value && Boolean(props.title || props.description || props.showCloseButton),
);

const bodyScrollInsetClass = computed(() => {
  if (/\bp-0\b/.test(props.contentClass)) return '';
  const hasZeroBottom = /\bpb-0\b/.test(props.contentClass) || hasFooterSlot.value;
  return hasZeroBottom
    ? 'px-1.5 -mx-1.5 pt-1.5 -mt-1.5 pb-1'
    : 'p-1.5 -m-1.5';
});

const activeSnapPoint = ref<number | string | null>(null);
let snapRafId: number | null = null;
let lastOpenedAt = 0;

function cancelPendingSnap() {
  if (snapRafId !== null && typeof window !== 'undefined') {
    window.cancelAnimationFrame(snapRafId);
    snapRafId = null;
  }
}

watch(
  () => props.open,
  async (isOpen) => {
    cancelPendingSnap();
    if (!props.expandable) return;
    if (!isOpen) {
      activeSnapPoint.value = null;
      return;
    }
    lastOpenedAt = Date.now();
    await nextTick();
    if (!props.open) return;
    const targetSnap = props.initialSnap === 'half' ? HALF_SNAP : FULL_SNAP;
    if (typeof window !== 'undefined') {
      snapRafId = window.requestAnimationFrame(() => {
        snapRafId = null;
        if (!props.open) return;
        activeSnapPoint.value = targetSnap;
      });
    } else {
      activeSnapPoint.value = targetSnap;
    }
  },
  { immediate: true, flush: 'post' },
);

onBeforeUnmount(cancelPendingSnap);

const rootSnapBindings = computed<Record<string, unknown>>(() => {
  if (!props.expandable) return {};
  // vaul-vue@0.4.1 salah mengetik fadeFromIndex?: never di .d.ts meski runtime mendukung number
  return {
    snapPoints: EXPANDABLE_SNAP_POINTS,
    fadeFromIndex: 0,
    activeSnapPoint: activeSnapPoint.value,
  };
});

const isHalfSnap = computed(
  () => props.expandable && activeSnapPoint.value === HALF_SNAP,
);

function toggleSnapHeight() {
  if (!props.expandable) return;
  activeSnapPoint.value = activeSnapPoint.value === HALF_SNAP ? FULL_SNAP : HALF_SNAP;
}

function handleUpdateActiveSnapPoint(value: number | string | null) {
  if (!props.expandable || !props.open) return;
  if (
    props.initialSnap === 'full' &&
    value === HALF_SNAP &&
    Date.now() - lastOpenedAt < 650
  ) {
    return;
  }
  activeSnapPoint.value = value;
}

function handleUpdateOpen(value: boolean) {
  emit('update:open', value);
}

function handleClose() {
  emit('update:open', false);
}
</script>

<template>
  <component
    :is="rootComponent"
    :open="open"
    :dismissible="dismissible"
    v-bind="rootSnapBindings"
    @update:active-snap-point="handleUpdateActiveSnapPoint"
    @update:open="handleUpdateOpen"
  >
    <DrawerPortal>
      <DrawerOverlay
        class="fixed inset-0 z-50 bg-black/50 backdrop-blur-2xs transition-opacity duration-200"
      />
      <DrawerContent
        :class="[
          'fixed bottom-0 left-0 right-0 z-50 mx-auto max-w-md rounded-t-3xl bg-white shadow-2xl border-t border-gray-100 outline-none flex flex-col',
          expandable ? 'h-full' : maxHeightClass,
          !expandable ? contentClass : 'p-0',
        ]"
      >
        <div
          :class="[
            'flex flex-col flex-1 min-h-0',
            expandable ? contentClass : '',
            isHalfSnap ? 'max-h-[55dvh]' : expandable ? 'max-h-[96dvh]' : '',
          ]"
        >
          <!-- Drag Handle (tap to toggle half/full when expandable) -->
          <button
            v-if="!hideHandle && expandable"
            type="button"
            :aria-label="isHalfSnap ? 'Perluas panel ke layar penuh' : 'Perkecil panel ke setengah layar'"
            class="mx-auto py-1.5 px-6 -mt-1 mb-2.5 shrink-0 cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] rounded-full"
            @click="toggleSnapHeight"
          >
            <span class="block w-10 h-1.5 rounded-full bg-gray-300" aria-hidden="true" />
          </button>
          <div
            v-else-if="!hideHandle"
            class="mx-auto w-10 h-1 rounded-full bg-gray-200 mb-4 shrink-0"
            aria-hidden="true"
          />

          <!-- Custom Header Slot + A11y sr-only fallback -->
          <template v-if="hasHeaderSlot">
            <DrawerTitle class="sr-only">
              {{ title || 'Dialog' }}
            </DrawerTitle>
            <DrawerDescription class="sr-only">
              {{ description || title || 'Panel informasi' }}
            </DrawerDescription>
            <div class="shrink-0">
              <slot name="header" :close="handleClose" />
            </div>
          </template>

          <!-- Built-in Header (jika title / description / showCloseButton dipakai) -->
          <div
            v-else-if="hasBuiltInHeader"
            class="flex items-start justify-between gap-3 mb-4 shrink-0"
          >
            <div class="min-w-0 flex-1">
              <DrawerTitle
                :class="title ? 'text-base font-extrabold text-[#1B3B2B]' : 'sr-only'"
              >
                {{ title || 'Dialog' }}
              </DrawerTitle>
              <DrawerDescription
                :class="description ? 'text-xs font-medium text-gray-500 mt-1' : 'sr-only'"
              >
                {{ description || title || 'Panel informasi' }}
              </DrawerDescription>
            </div>

            <button
              v-if="showCloseButton"
              type="button"
              @click="handleClose"
              class="h-11 w-11 -mr-1 -mt-1 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 hover:bg-gray-200 active:scale-95 transition-transform duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3B2B]"
              :aria-label="closeLabel"
            >
              <X class="h-4 w-4" />
            </button>
          </div>

          <!-- A11y fallback saat tidak ada header sama sekali -->
          <template v-else>
            <DrawerTitle class="sr-only">
              {{ title || 'Dialog' }}
            </DrawerTitle>
            <DrawerDescription class="sr-only">
              {{ description || title || 'Panel informasi' }}
            </DrawerDescription>
          </template>

          <!-- Konten Utama -->
          <div :class="['overflow-y-auto overscroll-contain flex-1 min-h-0', bodyScrollInsetClass]">
            <slot />
          </div>

          <!-- Footer Opsional -->
          <div v-if="hasFooterSlot" class="shrink-0">
            <slot name="footer" :close="handleClose" />
          </div>
        </div>
      </DrawerContent>
    </DrawerPortal>
  </component>
</template>
