<script setup lang="ts">
import { watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  DrawerRoot,
  DrawerPortal,
  DrawerOverlay,
  DrawerContent,
  DrawerTitle,
  DrawerDescription,
} from 'vaul-vue';
import {
  CheckCircle2,
  ChevronRight,
  Headphones,
  MapPin,
  ReceiptText,
  ShieldCheck,
  Ticket,
  User,
  X,
} from 'lucide-vue-next';
import { useGuestProfileStore } from '../stores/guestProfile';
import { useToastStore } from '../stores/toast';
import {
  formatOperationalWhatsappNumber,
  loadBusinessProfile,
} from '../utils/operationalStorage';

const props = defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:open', val: boolean): void;
}>();

const router = useRouter();
const route = useRoute();
const guestStore = useGuestProfileStore();
const toastStore = useToastStore();

// Aksi Menu Cepat
function navigateFromDrawer(path: string) {
  emit('update:open', false);
  void router.push(path);
}

function handleOpenVouchers() {
  navigateFromDrawer('/promo');
}

function handleOpenHistory() {
  navigateFromDrawer('/pesanan');
}

function handleOpenAddress() {
  navigateFromDrawer('/akun');
}

function handleContactBarista() {
  const waNumber = formatOperationalWhatsappNumber(loadBusinessProfile().cashierWhatsapp);
  if (!waNumber) {
    toastStore.error('Nomor WhatsApp outlet belum dikonfigurasi oleh admin.');
    return;
  }
  const text = encodeURIComponent('Halo Barista Sangray Soreang, saya ingin bertanya seputar resep kopi / pesanan saya:');
  window.open(`https://wa.me/${waNumber}?text=${text}`, '_blank', 'noopener,noreferrer');
}

watch(
  () => route.fullPath,
  () => {
    if (props.open) {
      emit('update:open', false);
    }
  },
);
</script>

<template>
  <DrawerRoot :open="props.open" @update:open="emit('update:open', $event)">
    <DrawerPortal>
      <!-- Backdrop Overlay -->
      <DrawerOverlay class="fixed inset-0 z-50 bg-black/50 backdrop-blur-2xs transition-opacity duration-300" />

      <!-- Bottom Sheet Modal Container Berbasis Vaul-Vue -->
      <DrawerContent
        class="fixed bottom-0 left-0 right-0 z-50 mx-auto max-w-md rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl flex flex-col focus:outline-none max-h-[90vh] select-none"
      >
        <!-- Drag Handle Bar -->
        <div class="w-10 h-1 bg-gray-300 rounded-full mx-auto mb-3 shrink-0 cursor-grab active:cursor-grabbing" />

        <!-- Header -->
        <div class="flex items-start justify-between pb-3 shrink-0">
          <div>
            <DrawerTitle class="text-base font-black text-gray-900 tracking-tight">
              Profil Tamu Cepat
            </DrawerTitle>
            <DrawerDescription class="text-xs text-gray-500 mt-0.5">
              Data tersimpan lokal di browser untuk checkout cepat
            </DrawerDescription>
          </div>
          <button
            type="button"
            @click="emit('update:open', false)"
            class="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 hover:bg-gray-200 active:scale-90 transition cursor-pointer"
            aria-label="Tutup Dialog Profil"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <!-- Scrollable Body Content -->
        <div class="overflow-y-auto overscroll-contain no-scrollbar py-2 px-1.5 -mx-1.5 space-y-3.5 flex-1">
          <!-- 1. Hero Card: Profil Tamu Lokal Hijau Tua -->
          <div class="bg-[#0F3822] text-white rounded-2xl p-4 flex items-center justify-between shadow-xs relative overflow-hidden">
            <!-- Watermark Lingkaran Hiasan Halus -->
            <div class="absolute -right-6 -bottom-6 w-28 h-28 rounded-full border-4 border-white/5 pointer-events-none" />
            <div class="absolute -right-2 -bottom-2 w-16 h-16 rounded-full border-2 border-white/5 pointer-events-none" />

            <div class="flex items-center gap-3 min-w-0 z-10">
              <!-- Avatar Inisial / Ikon Tamu -->
              <div class="h-11 w-11 rounded-full bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                <span v-if="guestStore.initials" class="font-black text-xs text-white">
                  {{ guestStore.initials }}
                </span>
                <User v-else class="h-5 w-5 text-emerald-100 stroke-[2]" />
              </div>

              <!-- Info Profil Lokal -->
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <h4 class="text-sm font-black text-white truncate tracking-tight">
                    {{ guestStore.profile.name || 'Tamu Sangray' }}
                  </h4>
                  <CheckCircle2 v-if="guestStore.isComplete" class="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                </div>
                <div class="flex items-center gap-1 mt-0.5">
                  <ShieldCheck class="h-3 w-3 text-emerald-200 shrink-0" />
                  <span class="text-[10px] font-bold text-emerald-200 tracking-wide">
                    GUEST CHECKOUT • BROWSER LOKAL
                  </span>
                </div>
                <span class="text-[10px] text-emerald-100/80 block mt-0.5 truncate">
                  {{ guestStore.hasBasicInfo ? guestStore.profile.phone : 'Belum ada data tersimpan' }}
                </span>
              </div>
            </div>

            <button
              type="button"
              @click="handleOpenAddress"
              class="px-3 py-1.5 rounded-full bg-white text-[#0F3822] text-[11px] font-black shrink-0 z-10 hover:bg-[#E5ECE7] cursor-pointer"
            >
              {{ guestStore.hasBasicInfo ? 'Kelola' : 'Atur' }}
            </button>
          </div>

          <!-- 2. Quick Action Rows -->
          <div class="space-y-2">
            <!-- Row 1: Promo & Voucher -->
            <div
              role="button"
              tabindex="0"
              @click="handleOpenVouchers"
              @keydown.enter="handleOpenVouchers"
              class="p-3 rounded-2xl border border-gray-100 bg-white hover:bg-gray-50/80 active:scale-[0.99] transition-[background-color,transform] flex items-center justify-between shadow-2xs cursor-pointer group select-none"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div class="h-9 w-9 rounded-xl bg-[#FDF6E7] text-amber-600 flex items-center justify-center shrink-0">
                  <Ticket class="h-[18px] w-[18px] stroke-[2]" />
                </div>
                <div class="min-w-0">
                  <h5 class="text-xs font-bold text-gray-900 tracking-tight group-hover:text-amber-800 transition-colors">
                    Promo &amp; Voucher Tersedia
                  </h5>
                  <p class="text-[10px] text-gray-500 mt-0.5 truncate">
                    Lihat promo spesial Sangray hari ini
                  </p>
                </div>
              </div>
              <ChevronRight class="h-4 w-4 text-gray-400 group-hover:text-gray-600 transition-colors shrink-0" />
            </div>

            <!-- Row 2: Pesanan & Lacak Kode -->
            <div
              role="button"
              tabindex="0"
              @click="handleOpenHistory"
              @keydown.enter="handleOpenHistory"
              class="p-3 rounded-2xl border border-gray-100 bg-white hover:bg-gray-50/80 active:scale-[0.99] transition-[background-color,transform] flex items-center justify-between shadow-2xs cursor-pointer group select-none"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div class="h-9 w-9 rounded-xl bg-[#EBF5EE] text-[#0F3822] flex items-center justify-center shrink-0">
                  <ReceiptText class="h-[18px] w-[18px] stroke-[2]" />
                </div>
                <div class="min-w-0">
                  <h5 class="text-xs font-bold text-gray-900 tracking-tight group-hover:text-[#0F3822] transition-colors">
                    Pesanan &amp; Lacak Kode
                  </h5>
                  <p class="text-[10px] text-gray-500 mt-0.5 truncate">
                    Pantau status pesanan aktif atau riwayat
                  </p>
                </div>
              </div>
              <ChevronRight class="h-4 w-4 text-gray-400 group-hover:text-gray-600 transition-colors shrink-0" />
            </div>

            <!-- Row 3: Alamat & Profil Checkout -->
            <div
              role="button"
              tabindex="0"
              @click="handleOpenAddress"
              @keydown.enter="handleOpenAddress"
              class="p-3 rounded-2xl border border-gray-100 bg-white hover:bg-gray-50/80 active:scale-[0.99] transition-[background-color,transform] flex items-center justify-between shadow-2xs cursor-pointer group select-none"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div class="h-9 w-9 rounded-xl bg-[#EBF3F2] text-emerald-700 flex items-center justify-center shrink-0">
                  <MapPin class="h-[18px] w-[18px] stroke-[2]" />
                </div>
                <div class="min-w-0">
                  <h5 class="text-xs font-bold text-gray-900 tracking-tight group-hover:text-emerald-800 transition-colors">
                    Alamat &amp; Profil Checkout
                  </h5>
                  <p class="text-[10px] text-gray-500 mt-0.5 truncate">
                    {{ guestStore.profile.address || 'Atur alamat & data diri di halaman Akun' }}
                  </p>
                </div>
              </div>
              <ChevronRight class="h-4 w-4 text-gray-400 group-hover:text-gray-600 transition-colors shrink-0" />
            </div>

            <!-- Row 4: Bantuan Barista / CS -->
            <div
              role="button"
              tabindex="0"
              @click="handleContactBarista"
              @keydown.enter="handleContactBarista"
              class="p-3 rounded-2xl border border-gray-100 bg-white hover:bg-gray-50/80 active:scale-[0.99] transition-[background-color,transform] flex items-center justify-between shadow-2xs cursor-pointer group select-none"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div class="h-9 w-9 rounded-xl bg-[#F2F4F3] text-gray-600 flex items-center justify-center shrink-0">
                  <Headphones class="h-[18px] w-[18px] stroke-[2]" />
                </div>
                <div class="min-w-0">
                  <h5 class="text-xs font-bold text-gray-900 tracking-tight group-hover:text-gray-900 transition-colors">
                    Bantuan Barista / CS
                  </h5>
                  <p class="text-[10px] text-gray-500 mt-0.5 truncate">
                    Tanya resep, alergi, atau pesanan
                  </p>
                </div>
              </div>
              <ChevronRight class="h-4 w-4 text-gray-400 group-hover:text-gray-600 transition-colors shrink-0" />
            </div>
          </div>

          <!-- 3. Tombol Selesai Bawah -->
          <button
            type="button"
            @click="emit('update:open', false)"
            class="w-full h-11 rounded-2xl bg-[#EAF2ED] text-gray-900 font-bold text-xs hover:bg-[#DFEBE3] active:scale-98 transition flex items-center justify-center cursor-pointer mt-1"
          >
            Selesai
          </button>
        </div>
      </DrawerContent>
    </DrawerPortal>
  </DrawerRoot>
</template>
