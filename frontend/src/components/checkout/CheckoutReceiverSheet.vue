<script setup lang="ts">
import { ref, watch } from 'vue';
import BottomSheet from '@/components/BottomSheet.vue';
import {
  extractIndonesianLocalPhone,
  isValidIndonesianWhatsapp,
  normalizeIndonesianWhatsapp,
} from '@/stores/guestProfile';

const props = defineProps<{
  open: boolean;
  orderType: 'delivery' | 'pickup';
  initialName: string;
  initialPhone: string;
  initialAddress: string;
  initialAddressNote: string;
}>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (
    e: 'save',
    payload: {
      name: string;
      phone: string;
      address: string;
      addressNote: string;
    },
  ): void;
}>();

const formName = ref('');
const formPhone = ref('');
const receiverError = ref<string | null>(null);

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      formName.value = props.initialName;
      formPhone.value = extractIndonesianLocalPhone(props.initialPhone);
      receiverError.value = null;
    }
  },
  { immediate: true },
);

function handlePhoneInput(event: Event) {
  const input = event.target as HTMLInputElement;
  const cleaned = extractIndonesianLocalPhone(input.value);
  formPhone.value = cleaned;
  if (input.value !== cleaned) {
    input.value = cleaned;
  }
}

function handleSaveReceiver() {
  const cleanName = formName.value.trim();
  if (cleanName.length < 2) {
    receiverError.value = 'Nama minimal 2 karakter.';
    return;
  }
  if (cleanName.length > 100) {
    receiverError.value = 'Nama maksimal 100 karakter.';
    return;
  }
  if (!isValidIndonesianWhatsapp(formPhone.value)) {
    receiverError.value = 'Nomor WhatsApp harus 8–14 digit angka setelah +62 (contoh: 81234567890).';
    return;
  }
  emit('save', {
    name: cleanName,
    phone: normalizeIndonesianWhatsapp(formPhone.value),
    address: props.initialAddress,
    addressNote: props.initialAddressNote,
  });
  emit('update:open', false);
}
</script>

<template>
  <BottomSheet
    :open="open"
    :title="orderType === 'pickup' ? 'Data Pemesan' : 'Data Penerima'"
    description="Tersimpan otomatis di browser untuk pesanan berikutnya."
    max-height-class="max-h-[85dvh]"
    :show-close-button="true"
    close-label="Tutup"
    @update:open="emit('update:open', $event)"
  >
    <form @submit.prevent="handleSaveReceiver" class="space-y-3">
      <div>
        <label for="co-name" class="block text-[11px] font-bold text-gray-700 mb-1">
          {{ orderType === 'pickup' ? 'Nama Pemesan *' : 'Nama Penerima *' }}
        </label>
        <input
          id="co-name"
          v-model="formName"
          type="text"
          maxlength="100"
          placeholder="Contoh: Rian Ramadhan"
          class="w-full h-11 px-3.5 rounded-2xl bg-[#F0F5F2] border border-[#E2ECE5] text-xs font-semibold focus:outline-none focus:bg-white focus:border-[#0F3822]/40 focus:ring-4 focus:ring-[#0F3822]/10"
        />
      </div>
      <div>
        <label for="co-phone" class="block text-[11px] font-bold text-gray-700 mb-1">
          Nomor WhatsApp *
        </label>
        <div class="flex items-center h-11 rounded-2xl bg-[#F0F5F2] border border-[#E2ECE5] focus-within:bg-white focus-within:border-[#0F3822]/40 focus-within:ring-4 focus-within:ring-[#0F3822]/10 overflow-hidden transition-[background-color,border-color,box-shadow] duration-150">
          <div class="h-full px-3 flex items-center gap-1.5 border-r border-[#DCE6DF] bg-[#E8F0EB]/60 shrink-0">
            <svg width="16" height="12" viewBox="0 0 16 12" class="rounded-[2px] border border-gray-200 shrink-0" aria-hidden="true">
              <rect width="16" height="6" fill="#E11D48" />
              <rect y="6" width="16" height="6" fill="#FFFFFF" />
            </svg>
            <span class="text-xs font-extrabold text-[#0F3822] tabular-nums">+62</span>
          </div>
          <input
            id="co-phone"
            :value="formPhone"
            type="tel"
            inputmode="numeric"
            maxlength="14"
            placeholder="81234567890"
            class="flex-1 h-full px-3 bg-transparent text-xs font-semibold text-gray-900 placeholder:text-gray-400 focus:outline-none tabular-nums min-w-0"
            @input="handlePhoneInput"
          />
        </div>
      </div>
      <p v-if="receiverError" class="text-[11px] font-semibold text-red-600">
        {{ receiverError }}
      </p>
      <button
        type="submit"
        class="w-full h-11 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        Simpan Data
      </button>
    </form>
  </BottomSheet>
</template>
