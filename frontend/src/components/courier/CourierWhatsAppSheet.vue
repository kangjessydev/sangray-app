<script setup lang="ts">
import { MessageSquare, Send } from 'lucide-vue-next';
import BottomSheet from '@/components/BottomSheet.vue';

defineProps<{
  open: boolean;
  order: any | null;
}>();

const emit = defineEmits<{
  'update:open': [value: boolean];
  sendWhatsApp: [templateText: string];
}>();
</script>

<template>
  <BottomSheet
    :open="open"
    title="Kirim Pesan WhatsApp"
    :description="
      order
        ? `Pilih pesan cepat untuk ${order.customerName} (${order.orderNumber}).`
        : ''
    "
    :show-close-button="true"
    content-class="p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
    @update:open="emit('update:open', $event)"
  >
    <div v-if="order" class="space-y-2.5">
      <button
        type="button"
        @click="emit('sendWhatsApp', `Halo Kak ${order.customerName}, saya kurir dari Sangray Kopi & Culture. Pesanan ${order.orderNumber} sudah dalam perjalanan menuju lokasi ya. Mohon ditunggu, terima kasih!`)"
        class="w-full text-left rounded-2xl border border-gray-200 p-3.5 hover:border-[#0F3822] hover:bg-[#F3F7F4] transition-[background-color,border-color] duration-150 cursor-pointer flex items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <div>
          <p class="text-xs font-black text-gray-900">Sedang Menuju Lokasi</p>
          <p class="text-[11px] text-gray-500 mt-0.5">Beritahu pelanggan bahwa pesanan sudah berangkat.</p>
        </div>
        <Send class="h-4 w-4 text-[#0F3822] shrink-0" aria-hidden="true" />
      </button>

      <button
        type="button"
        @click="emit('sendWhatsApp', `Halo Kak ${order.customerName}, saya kurir dari Sangray Kopi & Culture sudah sampai di alamat tujuan untuk pesanan ${order.orderNumber}. Saya tunggu di depan ya Kak, terima kasih!`)"
        class="w-full text-left rounded-2xl border border-gray-200 p-3.5 hover:border-[#0F3822] hover:bg-[#F3F7F4] transition-[background-color,border-color] duration-150 cursor-pointer flex items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <div>
          <p class="text-xs font-black text-gray-900">Sudah Tiba di Lokasi</p>
          <p class="text-[11px] text-gray-500 mt-0.5">Kabari pelanggan untuk menerima pesanan di depan.</p>
        </div>
        <Send class="h-4 w-4 text-[#0F3822] shrink-0" aria-hidden="true" />
      </button>

      <button
        type="button"
        @click="emit('sendWhatsApp', `Halo Kak ${order.customerName}, saya kurir dari Sangray Kopi & Culture mau mengantar pesanan ${order.orderNumber}. Boleh dibantu info patokan alamatnya supaya lebih mudah ketemu ya Kak? Terima kasih!`)"
        class="w-full text-left rounded-2xl border border-gray-200 p-3.5 hover:border-[#0F3822] hover:bg-[#F3F7F4] transition-[background-color,border-color] duration-150 cursor-pointer flex items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <div>
          <p class="text-xs font-black text-gray-900">Konfirmasi Patokan Alamat</p>
          <p class="text-[11px] text-gray-500 mt-0.5">Tanyakan detail patokan jika lokasi sulit ditemukan.</p>
        </div>
        <Send class="h-4 w-4 text-[#0F3822] shrink-0" aria-hidden="true" />
      </button>

      <button
        type="button"
        @click="emit('sendWhatsApp', '')"
        class="w-full text-left rounded-2xl border border-dashed border-gray-300 p-3.5 hover:border-[#0F3822] hover:bg-[#F3F7F4] transition-[background-color,border-color] duration-150 cursor-pointer flex items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <div>
          <p class="text-xs font-black text-gray-900">Tulis Pesan Sendiri</p>
          <p class="text-[11px] text-gray-500 mt-0.5">Buka chat WhatsApp tanpa teks otomatis.</p>
        </div>
        <MessageSquare class="h-4 w-4 text-gray-600 shrink-0" aria-hidden="true" />
      </button>
    </div>
  </BottomSheet>
</template>
