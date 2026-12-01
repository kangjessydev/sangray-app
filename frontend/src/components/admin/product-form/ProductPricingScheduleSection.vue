<script setup lang="ts">
import { ChevronDown } from 'lucide-vue-next';
import { formatThousands } from './productFormHelpers';

defineProps<{
  priceInput: string;
  hasDiscountPrice: boolean;
  originalPriceInput: string;
  prepTime: string;
  isAvailable: boolean;
  isActive: boolean;
  isPreorder: boolean;
  preorderLeadDays: number;
  preorderNote: string;
  poBatchId?: string | null;
  poBatches?: Array<{ id: string; name: string }>;
}>();

const emit = defineEmits<{
  (e: 'update:priceInput', value: string): void;
  (e: 'update:hasDiscountPrice', value: boolean): void;
  (e: 'update:originalPriceInput', value: string): void;
  (e: 'update:isAvailable', value: boolean): void;
  (e: 'update:isActive', value: boolean): void;
  (e: 'update:isPreorder', value: boolean): void;
  (e: 'update:preorderLeadDays', value: number): void;
  (e: 'update:preorderNote', value: string): void;
  (e: 'update:poBatchId', value: string | null): void;
  (e: 'open-prep-time'): void;
}>();

function onPriceInput(event: Event) {
  const target = event.target as HTMLInputElement;
  const formatted = formatThousands(target.value);
  target.value = formatted;
  emit('update:priceInput', formatted);
}

function onOriginalPriceInput(event: Event) {
  const target = event.target as HTMLInputElement;
  const formatted = formatThousands(target.value);
  target.value = formatted;
  emit('update:originalPriceInput', formatted);
}

function onPreorderLeadDaysInput(event: Event) {
  const target = event.target as HTMLInputElement;
  const digits = target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  target.value = digits;
  emit('update:preorderLeadDays', digits ? Number(digits) : 0);
}
</script>

<template>
  <section
    aria-labelledby="card-pricing-title"
    class="rounded-3xl bg-white border border-gray-200/70 p-4 shadow-sm space-y-4"
  >
    <div class="flex items-center justify-between">
      <h2 id="card-pricing-title" class="text-sm font-black text-gray-900">
        Harga, Waktu Saji &amp; Ketersediaan
      </h2>
    </div>

    <!-- Harga Jual (1 kolom penuh) -->
    <div class="space-y-1.5">
      <label for="product-price" class="text-xs font-bold text-gray-700 block">
        Harga Jual <span class="text-rose-500">*</span>
      </label>
      <div class="relative">
        <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">Rp</span>
        <input
          id="product-price"
          :value="priceInput"
          @input="onPriceInput"
          type="text"
          inputmode="numeric"
          required
          placeholder="0"
          class="w-full h-11 pl-10 pr-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-semibold text-gray-900 tabular-nums placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
        />
      </div>
    </div>

    <!-- Toggle Harga Diskon / Coret -->
    <div class="rounded-2xl bg-[#F7FAF8] border border-gray-200/70 p-3.5 space-y-3">
      <div class="flex items-center justify-between gap-3">
        <div>
          <p class="text-xs font-bold text-gray-900">Aktifkan Harga Diskon / Coret</p>
          <p class="text-[11px] text-gray-500">Tampilkan harga sebelum diskon yang dicoret</p>
        </div>
        <button
          type="button"
          role="switch"
          :aria-checked="hasDiscountPrice"
          aria-label="Aktifkan Harga Diskon / Coret"
          @click="emit('update:hasDiscountPrice', !hasDiscountPrice)"
          class="w-11 h-6 rounded-full p-0.5 transition-colors duration-150 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
          :class="hasDiscountPrice ? 'bg-[#0F3822]' : 'bg-gray-300'"
        >
          <span
            class="block w-5 h-5 rounded-full bg-white shadow-xs transition-transform duration-150"
            :class="hasDiscountPrice ? 'translate-x-5' : 'translate-x-0'"
          />
        </button>
      </div>

      <div v-if="hasDiscountPrice" class="pt-3 border-t border-gray-200/60 space-y-1.5">
        <label for="product-original-price" class="text-xs font-bold text-gray-700 block">
          Harga Coret / Sebelum Diskon <span class="text-rose-500">*</span>
        </label>
        <div class="relative">
          <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">Rp</span>
          <input
            id="product-original-price"
            :value="originalPriceInput"
            @input="onOriginalPriceInput"
            type="text"
            inputmode="numeric"
            placeholder="26.000"
            class="w-full h-11 pl-10 pr-3.5 rounded-2xl border border-gray-200 bg-white text-xs font-semibold text-gray-900 tabular-nums placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
          />
        </div>
        <p class="text-[11px] text-gray-500">Harus lebih besar dari harga jual.</p>
      </div>
    </div>

    <!-- Estimasi Waktu Saji (1 kolom penuh) -->
    <div class="space-y-1.5">
      <label for="meta-preptime" class="text-xs font-bold text-gray-700 block">
        Estimasi Waktu Saji <span class="text-gray-400 font-normal">(Opsional)</span>
      </label>
      <button
        id="meta-preptime"
        type="button"
        @click="emit('open-prep-time')"
        class="w-full h-11 rounded-2xl bg-[#F7FAF8] border border-gray-200 px-3.5 flex items-center justify-between text-xs font-semibold transition-colors duration-150 cursor-pointer hover:bg-gray-50 focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
        :class="prepTime ? 'text-gray-900' : 'text-gray-400 font-normal'"
      >
        <span class="truncate">{{ prepTime || 'Pilih estimasi waktu saji' }}</span>
        <ChevronDown class="w-4 h-4 text-gray-400 shrink-0" />
      </button>
    </div>

    <!-- Switches Status -->
    <div class="rounded-2xl bg-[#F7FAF8] border border-gray-200/70 divide-y divide-gray-200/60">
      <!-- Tersedia Sekarang -->
      <div class="p-3.5 flex items-center justify-between gap-3">
        <div>
          <p class="text-xs font-bold text-gray-900">Tersedia Sekarang</p>
          <p class="text-[11px] text-gray-500">Matikan jika stok sedang habis (Sold Out)</p>
        </div>
        <button
          type="button"
          role="switch"
          :aria-checked="isAvailable"
          aria-label="Tersedia Sekarang"
          @click="emit('update:isAvailable', !isAvailable)"
          class="w-11 h-6 rounded-full p-0.5 transition-colors duration-150 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
          :class="isAvailable ? 'bg-[#0F3822]' : 'bg-gray-300'"
        >
          <span
            class="block w-5 h-5 rounded-full bg-white shadow-xs transition-transform duration-150"
            :class="isAvailable ? 'translate-x-5' : 'translate-x-0'"
          />
        </button>
      </div>

      <!-- Tampilkan di Katalog Publik -->
      <div class="p-3.5 flex items-center justify-between gap-3">
        <div>
          <p class="text-xs font-bold text-gray-900">Tampilkan di Katalog Publik</p>
          <p class="text-[11px] text-gray-500">Sembunyikan sementara tanpa menghapus menu</p>
        </div>
        <button
          type="button"
          role="switch"
          :aria-checked="isActive"
          aria-label="Tampilkan di Katalog Publik"
          @click="emit('update:isActive', !isActive)"
          class="w-11 h-6 rounded-full p-0.5 transition-colors duration-150 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
          :class="isActive ? 'bg-[#0F3822]' : 'bg-gray-300'"
        >
          <span
            class="block w-5 h-5 rounded-full bg-white shadow-xs transition-transform duration-150"
            :class="isActive ? 'translate-x-5' : 'translate-x-0'"
          />
        </button>
      </div>

      <!-- Mode Pre-Order -->
      <div class="p-3.5 space-y-3">
        <div class="flex items-center justify-between gap-3">
          <div>
            <p class="text-xs font-bold text-gray-900">Mode Pre-Order (PO)</p>
            <p class="text-[11px] text-gray-500">Aktifkan untuk menu yang perlu waktu persiapan</p>
          </div>
          <button
            type="button"
            role="switch"
            :aria-checked="isPreorder"
            aria-label="Mode Pre-Order"
            @click="emit('update:isPreorder', !isPreorder)"
            class="w-11 h-6 rounded-full p-0.5 transition-colors duration-150 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
            :class="isPreorder ? 'bg-[#0F3822]' : 'bg-gray-300'"
          >
            <span
              class="block w-5 h-5 rounded-full bg-white shadow-xs transition-transform duration-150"
              :class="isPreorder ? 'translate-x-5' : 'translate-x-0'"
            />
          </button>
        </div>

        <div v-if="isPreorder" class="pt-3 border-t border-gray-200/60 space-y-3">
          <div class="space-y-1.5">
            <label for="preorder-lead-days" class="text-xs font-bold text-gray-700 block">
              Estimasi Lead Time (Hari)
            </label>
            <input
              id="preorder-lead-days"
              :value="preorderLeadDays || ''"
              @input="onPreorderLeadDaysInput"
              type="text"
              inputmode="numeric"
              placeholder="1"
              class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-white text-xs font-semibold text-gray-900 tabular-nums placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
            />
          </div>

          <div class="space-y-1.5">
            <label for="preorder-note" class="text-xs font-bold text-gray-700 block">
              Catatan Pre-Order
            </label>
            <input
              id="preorder-note"
              :value="preorderNote"
              @input="emit('update:preorderNote', ($event.target as HTMLInputElement).value)"
              type="text"
              placeholder="Contoh: Siap diambil atau dikirim H+1 pemesanan"
              class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-white text-xs font-semibold text-gray-900 placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
            />
          </div>

          <div class="space-y-1.5">
            <label for="preorder-batch-id" class="text-xs font-bold text-gray-700 block">
              Batch Pre-Order <span class="text-gray-400 font-normal">(Opsional)</span>
            </label>
            <select
              id="preorder-batch-id"
              :value="poBatchId || ''"
              @change="emit('update:poBatchId', ($event.target as HTMLSelectElement).value || null)"
              class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-white text-xs font-semibold text-gray-900 focus:outline-none focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
            >
              <option value="">Tanpa Batch PO (Umum)</option>
              <option
                v-for="batch in poBatches || []"
                :key="batch.id"
                :value="batch.id"
              >
                {{ batch.name }}
              </option>
              <option
                v-if="poBatchId && !(poBatches || []).some((b) => b.id === poBatchId)"
                :value="poBatchId"
              >
                Batch tersimpan ({{ poBatchId.slice(0, 8) }}…)
              </option>
            </select>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
