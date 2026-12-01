<script setup lang="ts">
import {
  AlertCircle,
  KeyRound,
  Loader2,
  ReceiptText,
  Search,
  ShieldCheck,
} from 'lucide-vue-next';

defineProps<{
  orderNumberInput: string;
  tokenInput: string;
  loading: boolean;
  errorMessage: string | null;
}>();

const emit = defineEmits<{
  'update:orderNumberInput': [value: string];
  'update:tokenInput': [value: string];
  submit: [];
}>();
</script>

<template>
  <section class="space-y-4">
    <div class="rounded-3xl bg-white border border-gray-200/80 p-5 shadow-2xs space-y-4">
      <div class="flex items-start gap-3">
        <div class="h-10 w-10 rounded-2xl bg-[#E5ECE7] text-[#0F3822] flex items-center justify-center shrink-0">
          <ReceiptText class="h-5 w-5 stroke-[2]" />
        </div>
        <div>
          <h2 class="text-sm font-black text-gray-900 leading-snug">
            Pantau Status Pesananmu
          </h2>
          <p class="text-xs text-gray-500 mt-0.5 leading-relaxed">
            Masukkan nomor pesanan dan token akses yang tertera pada struk atau tautan pesanan.
          </p>
        </div>
      </div>

      <form @submit.prevent="emit('submit')" class="space-y-3.5">
        <div>
          <label
            for="tracking-order-number"
            class="block text-[11px] font-bold text-gray-700 mb-1.5"
          >
            Nomor Pesanan
          </label>
          <div class="relative">
            <Search class="h-4 w-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="tracking-order-number"
              :value="orderNumberInput"
              @input="emit('update:orderNumberInput', ($event.target as HTMLInputElement).value)"
              type="text"
              placeholder="Contoh: SG-20261128-A1B2C3"
              autocomplete="off"
              class="w-full h-11 pl-10 pr-3.5 rounded-2xl bg-[#F0F5F2] border border-[#E2ECE5] text-xs font-bold text-gray-900 placeholder:text-gray-400 placeholder:font-medium focus:outline-none focus:bg-white focus:border-[#0F3822]/40 focus:ring-4 focus:ring-[#0F3822]/10 shadow-2xs transition-[background-color,border-color,box-shadow] duration-150 ease-out uppercase"
            />
          </div>
        </div>

        <div>
          <label
            for="tracking-token"
            class="block text-[11px] font-bold text-gray-700 mb-1.5"
          >
            Token Akses
          </label>
          <div class="relative">
            <KeyRound class="h-4 w-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="tracking-token"
              :value="tokenInput"
              @input="emit('update:tokenInput', ($event.target as HTMLInputElement).value)"
              type="text"
              placeholder="Masukkan token dari struk / tautan"
              autocomplete="off"
              class="w-full h-11 pl-10 pr-3.5 rounded-2xl bg-[#F0F5F2] border border-[#E2ECE5] text-xs font-mono font-semibold text-gray-900 placeholder:font-sans placeholder:text-gray-400 placeholder:font-medium focus:outline-none focus:bg-white focus:border-[#0F3822]/40 focus:ring-4 focus:ring-[#0F3822]/10 shadow-2xs transition-[background-color,border-color,box-shadow] duration-150 ease-out"
            />
          </div>
        </div>

        <div
          v-if="errorMessage"
          role="alert"
          class="rounded-2xl bg-red-50 border border-red-200/80 p-3 flex items-start gap-2.5 text-red-700"
        >
          <AlertCircle class="h-4 w-4 shrink-0 mt-0.5" />
          <p class="text-xs font-semibold leading-snug">
            {{ errorMessage }}
          </p>
        </div>

        <button
          type="submit"
          :disabled="loading"
          class="w-full h-11 rounded-full bg-[#0F3822] text-white text-xs font-bold flex items-center justify-center gap-2 hover:bg-[#174E31] active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed transition-[background-color,border-color,color,transform] cursor-pointer shadow-xs"
        >
          <Loader2 v-if="loading" class="h-4 w-4 animate-spin" />
          <Search v-else class="h-4 w-4 stroke-[2.2]" />
          <span>{{ loading ? 'Mencari Pesanan...' : 'Lacak Pesanan' }}</span>
        </button>
      </form>
    </div>

    <div class="rounded-2xl bg-[#EAF1EC] border border-[#D5E3D8] p-3.5 space-y-2">
      <div class="flex items-start gap-2.5">
        <ShieldCheck class="h-4 w-4 text-[#0F3822] shrink-0 mt-0.5" />
        <p class="text-[11px] text-gray-600 leading-relaxed">
          Kombinasi nomor pesanan dan token menjaga agar detail alamat serta kontak pemesan hanya dapat dilihat oleh Anda.
        </p>
      </div>
    </div>
  </section>
</template>
