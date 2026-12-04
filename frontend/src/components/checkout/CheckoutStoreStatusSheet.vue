<script setup lang="ts">
import { computed } from 'vue';
import { CalendarClock, Clock, Sparkles } from 'lucide-vue-next';
import BottomSheet from '@/components/BottomSheet.vue';

export type StoreStatusSheetMode = 'closed_initial' | 'just_opened' | 'just_closed';

const props = defineProps<{
  open: boolean;
  mode: StoreStatusSheetMode;
  minutesUntilOpen?: number | null;
  openTimeLabel?: string;
  scheduledSlotLabel?: string;
  hasScheduledSlot: boolean;
  allowScheduled?: boolean;
  orderType: 'delivery' | 'pickup';
}>();

const emit = defineEmits<{
  'update:open': [val: boolean];
  'use-scheduled': [];
  'choose-other-slot': [];
  'switch-asap': [];
  'back-to-menu': [];
}>();

const sheetTitle = computed(() => {
  if (props.mode === 'just_opened') return 'Sangray sudah buka!';
  if (props.mode === 'just_closed') return 'Jam buka hari ini selesai';
  if (props.minutesUntilOpen && props.minutesUntilOpen > 0 && props.minutesUntilOpen <= 30) {
    return `Sangray buka ${props.minutesUntilOpen} menit lagi`;
  }
  return 'Sangray sedang tutup';
});

function formatOpenTimeSentence(label?: string): string {
  const clean = (label || '').trim();
  if (!clean) return '';
  if (/^buka\b/i.test(clean)) return clean;
  return `Kafe buka kembali ${clean}`;
}

const showScheduledOptions = computed(() => props.allowScheduled ?? props.hasScheduledSlot);

const sheetBody = computed(() => {
  const openSentence = formatOpenTimeSentence(props.openTimeLabel);
  if (props.mode === 'just_opened') {
    if (!showScheduledOptions.value) {
      return 'Barista kami sudah siap meracik pesananmu. Yuk langsung pesan sekarang!';
    }
    return 'Barista kami sudah siap meracik pesananmu. Mau langsung diproses sekarang atau tetap sesuai jadwal?';
  }
  if (props.mode === 'just_closed') {
    if (props.hasScheduledSlot && props.scheduledSlotLabel) {
      return `Tenang, kamu tetap bisa pesan untuk jadwal berikutnya: ${props.scheduledSlotLabel}.`;
    }
    return openSentence
      ? `${openSentence}. Silakan pesan kembali saat kafe buka.`
      : 'Silakan pesan kembali saat kafe buka.';
  }
  if (props.hasScheduledSlot && props.scheduledSlotLabel) {
    return openSentence
      ? `${openSentence}. Pesananmu sudah kami arahkan ke jadwal terdekat: ${props.scheduledSlotLabel}.`
      : `Pesananmu sudah kami arahkan ke jadwal terdekat: ${props.scheduledSlotLabel}.`;
  }
  return openSentence
    ? `${openSentence}. Silakan pesan kembali saat kafe buka.`
    : 'Silakan pesan kembali saat kafe buka.';
});

const primaryLabel = computed(() => {
  if (props.mode === 'just_opened') {
    return props.orderType === 'pickup' ? 'Ambil Sekarang' : 'Pesan Sekarang';
  }
  return props.hasScheduledSlot ? 'Pakai Jadwal Ini' : 'Kembali ke Menu';
});

const secondaryLabel = computed(() => {
  if (props.mode === 'just_opened') {
    return showScheduledOptions.value ? 'Tetap sesuai jadwal' : null;
  }
  return props.hasScheduledSlot ? 'Pilih waktu lain' : null;
});

function handlePrimaryAction() {
  if (props.mode === 'just_opened') {
    emit('switch-asap');
    return;
  }
  if (props.hasScheduledSlot) {
    emit('use-scheduled');
  } else {
    emit('back-to-menu');
  }
}

function handleSecondaryAction() {
  if (props.mode === 'just_opened') {
    emit('update:open', false);
    return;
  }
  if (props.hasScheduledSlot) {
    emit('choose-other-slot');
  } else {
    emit('update:open', false);
  }
}
</script>

<template>
  <BottomSheet
    :open="open"
    :show-close-button="true"
    close-label="Tutup informasi jam operasional"
    @update:open="emit('update:open', $event)"
  >
    <div class="pt-1 pb-2 text-center space-y-4">
      <div class="h-14 w-14 rounded-2xl bg-[#E5ECE7] text-[#0F3822] flex items-center justify-center mx-auto">
        <Sparkles v-if="mode === 'just_opened'" class="h-7 w-7 stroke-[2]" aria-hidden="true" />
        <CalendarClock v-else-if="hasScheduledSlot" class="h-7 w-7 stroke-[2]" aria-hidden="true" />
        <Clock v-else class="h-7 w-7 stroke-[2]" aria-hidden="true" />
      </div>

      <div class="space-y-1.5">
        <h3 class="text-base font-black text-gray-900 tracking-tight">
          {{ sheetTitle }}
        </h3>
        <p class="text-xs text-gray-600 leading-relaxed max-w-xs mx-auto">
          {{ sheetBody }}
        </p>
      </div>

      <div class="space-y-2 pt-1">
        <button
          type="button"
          @click="handlePrimaryAction"
          class="w-full h-11 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,transform] cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          {{ primaryLabel }}
        </button>

        <button
          v-if="secondaryLabel"
          type="button"
          @click="handleSecondaryAction"
          class="w-full min-h-[44px] py-2.5 text-xs font-bold text-[#0F3822] hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] rounded-full"
        >
          {{ secondaryLabel }}
        </button>
      </div>
    </div>
  </BottomSheet>
</template>
