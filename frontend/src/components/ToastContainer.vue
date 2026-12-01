<script setup lang="ts">
import { AlertCircle, CheckCircle2, Copy, Trash2, X } from 'lucide-vue-next';
import { useToastStore, type ToastItem, type ToastVariant } from '@/stores/toast';

const toastStore = useToastStore();

function handleAction(toast: ToastItem) {
  if (toast.onAction) {
    toast.onAction();
  }
  toastStore.dismiss(toast.id);
}

const VARIANT_CLASSES: Record<ToastVariant, string> = {
  success: 'bg-[#0F3822] text-white border border-emerald-700/40 shadow-lg shadow-emerald-950/20',
  copy: 'bg-white text-gray-900 border border-gray-200/90 shadow-lg shadow-black/10',
  error: 'bg-[#4A2622] text-white border border-red-400/20 shadow-lg shadow-black/20',
  undo: 'bg-[#1B211E] text-white border border-white/10 shadow-lg shadow-black/20',
};

const ICON_WRAPPER_CLASSES: Record<ToastVariant, string> = {
  success: 'bg-emerald-400/20 text-emerald-300',
  copy: 'bg-amber-100 text-amber-700',
  error: 'bg-red-400/20 text-red-200',
  undo: 'bg-white/10 text-gray-300',
};

const ACTION_BUTTON_CLASSES: Record<ToastVariant, string> = {
  success: 'bg-emerald-200 text-[#0F3822] hover:bg-emerald-100 px-2.5 py-1 rounded-full text-[11px] font-bold',
  copy: 'bg-amber-100 text-amber-800 hover:bg-amber-200/80 px-2.5 py-1 rounded-full text-[11px] font-bold',
  error: 'bg-red-100 text-[#4A2622] hover:bg-white px-2.5 py-1 rounded-full text-[11px] font-bold',
  undo: 'text-emerald-300 hover:text-emerald-200 px-1.5 py-1 text-xs font-bold',
};

function getVariantIcon(variant: ToastVariant) {
  switch (variant) {
    case 'success':
      return CheckCircle2;
    case 'copy':
      return Copy;
    case 'error':
      return AlertCircle;
    case 'undo':
      return Trash2;
  }
}
</script>

<template>
  <div
    class="fixed top-3 left-0 right-0 max-w-md mx-auto z-[60] px-3 pointer-events-none flex flex-col gap-2"
    aria-live="polite"
    aria-atomic="true"
  >
    <TransitionGroup name="v2-toast">
      <div
        v-for="toast in toastStore.toasts"
        :key="toast.id"
        :role="toast.variant === 'error' ? 'alert' : 'status'"
        class="pointer-events-auto rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 backdrop-blur-md select-none"
        :class="VARIANT_CLASSES[toast.variant]"
      >
        <!-- Icon -->
        <span
          class="h-7 w-7 rounded-full flex items-center justify-center shrink-0"
          :class="ICON_WRAPPER_CLASSES[toast.variant]"
        >
          <component :is="getVariantIcon(toast.variant)" class="h-4 w-4 stroke-[2.2]" />
        </span>

        <!-- Text Content -->
        <div class="min-w-0 flex-1">
          <p class="text-xs font-bold leading-snug break-words">
            {{ toast.title }}
          </p>
          <p
            v-if="toast.description"
            class="text-[11px] leading-snug mt-0.5 line-clamp-2"
            :class="toast.variant === 'copy' ? 'text-gray-500' : 'text-white/80'"
          >
            {{ toast.description }}
          </p>
        </div>

        <!-- Optional Action Pill / Button -->
        <button
          v-if="toast.actionLabel && toast.onAction"
          type="button"
          @click="handleAction(toast)"
          class="shrink-0 transition-[background-color,color,transform] active:scale-95 cursor-pointer"
          :class="ACTION_BUTTON_CLASSES[toast.variant]"
        >
          {{ toast.actionLabel }}
        </button>

        <!-- Dismiss Button -->
        <button
          type="button"
          @click="toastStore.dismiss(toast.id)"
          aria-label="Tutup notifikasi"
          class="h-8 w-8 rounded-full flex items-center justify-center shrink-0 transition-[background-color,color,transform] cursor-pointer"
          :class="toast.variant === 'copy' ? 'text-gray-400 hover:bg-gray-100 hover:text-gray-700' : 'text-white/60 hover:bg-white/10 hover:text-white'"
        >
          <X class="h-3.5 w-3.5" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
