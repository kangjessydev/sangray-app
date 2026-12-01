<script setup lang="ts">
import { ref, watch } from 'vue';
import { Check, Loader2, MapPin, Phone, X } from 'lucide-vue-next';
import BottomSheet from '@/components/BottomSheet.vue';
import { useToastStore } from '@/stores/toast';
import type { BusinessProfileSettings } from '@/utils/operationalStorage';

const props = defineProps<{
  open: boolean;
  businessProfile: BusinessProfileSettings;
  saving?: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'save', profile: BusinessProfileSettings): void;
}>();

const toastStore = useToastStore();
const draftBusiness = ref<BusinessProfileSettings>({ ...props.businessProfile });

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return;
    draftBusiness.value = { ...props.businessProfile };
  },
  { immediate: true },
);

function submitBusinessSheet(): void {
  if (props.saving) return;
  if (!draftBusiness.value.storeName.trim()) {
    toastStore.error('Nama toko wajib diisi');
    return;
  }
  if (!draftBusiness.value.outletAddress.trim()) {
    toastStore.error('Alamat outlet wajib diisi');
    return;
  }
  const trimmedMapsUrl = draftBusiness.value.mapsUrl.trim();
  if (trimmedMapsUrl && !/^https?:\/\//i.test(trimmedMapsUrl)) {
    toastStore.error('Link Google Maps harus diawali https:// atau http://');
    return;
  }
  if (draftBusiness.value.cashierWhatsapp.trim().length < 6) {
    toastStore.error('Nomor WhatsApp kasir minimal 6 digit');
    return;
  }
  emit('save', {
    ...draftBusiness.value,
    storeName: draftBusiness.value.storeName.trim(),
    branchName: draftBusiness.value.branchName.trim(),
    outletAddress: draftBusiness.value.outletAddress.trim(),
    mapsUrl: trimmedMapsUrl,
    cashierWhatsapp: draftBusiness.value.cashierWhatsapp.trim(),
    tagline: draftBusiness.value.tagline.trim(),
  });
}
</script>

<template>
  <BottomSheet
    :open="open"
    title="Profil Outlet"
    description="Informasi toko, cabang, alamat, Maps & kontak kasir"
    max-height-class="max-h-[85vh]"
    content-class="p-0"
    :hide-handle="true"
    @update:open="emit('update:open', $event)"
  >
    <template #header="{ close }">
      <div class="p-5 pb-3 border-b border-gray-100">
        <div class="w-10 h-1 bg-gray-200 rounded-full mx-auto mb-3" aria-hidden="true" />
        <div class="flex items-center justify-between gap-2">
          <div>
            <p class="text-base font-extrabold text-gray-900">Profil Outlet</p>
            <p class="text-xs text-gray-500">Informasi toko, cabang, alamat, Maps &amp; kontak kasir</p>
          </div>
          <button
            type="button"
            @click="close"
            aria-label="Tutup"
            class="w-8 h-8 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center hover:bg-gray-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            <X class="w-4 h-4" />
          </button>
        </div>
      </div>
    </template>

    <div class="p-5 pb-10 space-y-3.5">
      <div>
        <label for="biz-name" class="block text-xs font-bold text-gray-700 mb-1.5">Nama Toko</label>
        <input
          id="biz-name"
          v-model="draftBusiness.storeName"
          type="text"
          maxlength="120"
          placeholder="Sangray"
          class="w-full h-11 px-3.5 rounded-2xl bg-[#F7FAF8] border border-gray-200 text-sm text-gray-900 focus:outline-none focus:border-[#0F3822]"
        />
      </div>

      <div>
        <label for="biz-branch" class="block text-xs font-bold text-gray-700 mb-1.5">Nama Cabang / Outlet</label>
        <input
          id="biz-branch"
          v-model="draftBusiness.branchName"
          type="text"
          maxlength="80"
          placeholder="Outlet Soreang"
          class="w-full h-11 px-3.5 rounded-2xl bg-[#F7FAF8] border border-gray-200 text-sm text-gray-900 focus:outline-none focus:border-[#0F3822]"
        />
      </div>

      <div>
        <label for="biz-tagline" class="block text-xs font-bold text-gray-700 mb-1.5">Tagline</label>
        <input
          id="biz-tagline"
          v-model="draftBusiness.tagline"
          type="text"
          maxlength="150"
          placeholder="Specialty Coffee & Roastery"
          class="w-full h-11 px-3.5 rounded-2xl bg-[#F7FAF8] border border-gray-200 text-sm text-gray-900 focus:outline-none focus:border-[#0F3822]"
        />
      </div>

      <div>
        <label for="biz-address" class="block text-xs font-bold text-gray-700 mb-1.5">Alamat Outlet</label>
        <textarea
          id="biz-address"
          v-model="draftBusiness.outletAddress"
          rows="2"
          maxlength="300"
          class="w-full p-3.5 rounded-2xl bg-[#F7FAF8] border border-gray-200 text-sm text-gray-900 focus:outline-none focus:border-[#0F3822]"
        />
      </div>

      <div>
        <label for="biz-maps" class="block text-xs font-bold text-gray-700 mb-1.5">
          Link Google Maps <span class="font-normal text-gray-400">(opsional)</span>
        </label>
        <div class="relative">
          <MapPin class="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5 pointer-events-none" />
          <input
            id="biz-maps"
            v-model="draftBusiness.mapsUrl"
            type="url"
            maxlength="500"
            placeholder="https://maps.google.com/?q=-7.0252,107.5454"
            class="w-full h-11 pl-10 pr-3.5 rounded-2xl bg-[#F7FAF8] border border-gray-200 text-sm text-gray-900 focus:outline-none focus:border-[#0F3822]"
          />
        </div>
        <p class="text-[11px] text-gray-400 mt-1">
          Kosongkan jika tombol "Buka Maps" di halaman pelanggan ingin disembunyikan.
        </p>
      </div>

      <div>
        <label for="biz-wa" class="block text-xs font-bold text-gray-700 mb-1.5">WhatsApp Kasir</label>
        <div class="relative">
          <Phone class="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5 pointer-events-none" />
          <input
            id="biz-wa"
            v-model="draftBusiness.cashierWhatsapp"
            type="tel"
            maxlength="30"
            placeholder="Contoh: 6281122334455"
            class="w-full h-11 pl-10 pr-3.5 rounded-2xl bg-[#F7FAF8] border border-gray-200 text-sm text-gray-900 tabular-nums focus:outline-none focus:border-[#0F3822]"
          />
        </div>
      </div>
    </div>

    <template #footer>
      <div class="p-5 pt-3 border-t border-gray-100 bg-white">
        <button
          type="button"
          :disabled="saving"
          @click="submitBusinessSheet"
          class="w-full h-11 rounded-full bg-[#0F3822] hover:bg-[#18492E] disabled:opacity-60 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <Loader2 v-if="saving" class="w-4 h-4 animate-spin" />
          <Check v-else class="w-4 h-4" />
          <span>{{ saving ? 'Menyimpan...' : 'Simpan Profil Outlet' }}</span>
        </button>
      </div>
    </template>
  </BottomSheet>
</template>
