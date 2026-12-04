<script setup lang="ts">
import { Loader2, Trash2 } from 'lucide-vue-next';
import BottomSheet from '@/components/BottomSheet.vue';
import type { V2PromoRule } from '@/utils/promoStorage';

defineProps<{
  open: boolean;
  promo: V2PromoRule | null;
  isDeleting: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'confirm'): void;
}>();
</script>

<template>
  <BottomSheet
    :open="open"
    @update:open="emit('update:open', $event)"
    :title="`Hapus Promo ${promo?.code ?? ''}?`"
    :description="`Aturan promo &quot;${promo?.title ?? ''}&quot; akan dihapus permanen (atau diarsipkan bila sudah pernah digunakan dalam transaksi).`"
    max-height-class="max-h-[90dvh]"
    content-class="p-5"
  >
    <div class="flex items-center gap-3">
      <div class="w-10 h-10 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
        <Trash2 class="w-5 h-5" />
      </div>
      <p class="text-xs text-gray-600 leading-relaxed">
        Aturan promo <span class="font-bold text-gray-900">"{{ promo?.title }}"</span> akan dihapus permanen (atau diarsipkan jika sudah pernah digunakan dalam transaksi).
      </p>
    </div>

    <template #footer>
      <div class="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] flex gap-2.5">
        <button
          type="button"
          :disabled="isDeleting"
          @click="emit('update:open', false)"
          class="flex-1 h-11 rounded-2xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          Batal
        </button>
        <button
          type="button"
          :disabled="isDeleting"
          @click="emit('confirm')"
          class="flex-1 h-11 rounded-2xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
        >
          <Loader2 v-if="isDeleting" class="w-3.5 h-3.5 animate-spin" />
          <span>{{ isDeleting ? 'Menghapus...' : 'Ya, Hapus' }}</span>
        </button>
      </div>
    </template>
  </BottomSheet>
</template>
