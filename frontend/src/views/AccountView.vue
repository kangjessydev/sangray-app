<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  CheckCircle2,
  ChevronRight,
  Info,
  MapPin,
  MessageCircle,
  Navigation,
  Pencil,
  ReceiptText,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trash2,
  User,
  X,
} from 'lucide-vue-next';
import {
  DrawerContent,
  DrawerDescription,
  DrawerOverlay,
  DrawerPortal,
  DrawerRoot,
  DrawerTitle,
} from 'vaul-vue';
import {
  extractIndonesianLocalPhone,
  isValidIndonesianWhatsapp,
  normalizeIndonesianWhatsapp,
  sanitizeAddressNote,
  useGuestProfileStore,
} from '../stores/guestProfile';
import { useCartStore } from '../stores/cart';
import { useToastStore } from '../stores/toast';
import {
  clearAllCustomerBrowserData,
  countActiveLocalCustomerOrders,
} from '../utils/customerStorageReset';
import {
  fetchOperationalSettingsFromApi,
  loadBusinessProfile,
  loadStoreOperations,
  type BusinessProfileSettings,
  type StoreOperationsSettings,
} from '../utils/operationalStorage';
import AppHeader from '../components/AppHeader.vue';
import AddressMapSheet from '../components/AddressMapSheet.vue';

const router = useRouter();
const guestStore = useGuestProfileStore();
const cartStore = useCartStore();
const toastStore = useToastStore();

const isPrivacyDrawerOpen = ref(false);
const isClearDrawerOpen = ref(false);
const activeLocalOrdersCount = ref(0);

// Profil usaha & jam operasional outlet (sinkron dari v2OperationalStorage)
const businessProfile = ref<BusinessProfileSettings>(loadBusinessProfile());
const storeOps = ref<StoreOperationsSettings>(loadStoreOperations());

function refreshOutletInfo() {
  businessProfile.value = loadBusinessProfile();
  storeOps.value = loadStoreOperations();
}

onMounted(() => {
  refreshOutletInfo();
  void fetchOperationalSettingsFromApi()
    .then(() => {
      refreshOutletInfo();
    })
    .catch(() => {
      // Tetap gunakan cache operasional lokal jika API gagal dihubungi
    });
  window.addEventListener('focus', refreshOutletInfo);
  window.addEventListener('storage', refreshOutletInfo);
});

onUnmounted(() => {
  window.removeEventListener('focus', refreshOutletInfo);
  window.removeEventListener('storage', refreshOutletInfo);
});

const normalizedWhatsappNumber = computed(() => {
  const digits = businessProfile.value.cashierWhatsapp.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return digits;
});

const todayOperatingHoursLabel = computed(() => {
  if (!storeOps.value.isOpen) {
    return storeOps.value.closedNote
      ? `Toko tutup sementara • ${storeOps.value.closedNote}`
      : 'Toko sedang tutup sementara';
  }
  const todayDay = new Date().getDay();
  const todaySchedule = storeOps.value.weeklySchedule.find((d) => d.day === todayDay);
  if (todaySchedule && todaySchedule.isOpen) {
    const openFmt = todaySchedule.openTime.replace(':', '.');
    const closeFmt = todaySchedule.closeTime.replace(':', '.');
    return `Respon cepat jam operasional ${openFmt} – ${closeFmt} WIB`;
  }
  const firstOpen = storeOps.value.weeklySchedule.find((d) => d.isOpen);
  if (firstOpen) {
    return `Hari ini tutup • Buka lagi hari ${firstOpen.label} ${firstOpen.openTime.replace(':', '.')} WIB`;
  }
  return 'Hubungi CS untuk informasi jam operasional terbaru';
});

// State BottomSheet Editor Profil & Alamat
const isProfileEditorOpen = ref(false);
const formName = ref('');
const formPhone = ref('');
const formAddress = ref('');
const formAddressNote = ref('');
const formLatitude = ref<number | null>(null);
const formLongitude = ref<number | null>(null);
const isMapSheetOpen = ref(false);
const formError = ref<string | null>(null);

function openProfileEditor() {
  formName.value = guestStore.profile.name;
  formPhone.value = extractIndonesianLocalPhone(guestStore.profile.phone);
  formAddress.value = guestStore.profile.address;
  formAddressNote.value = guestStore.profile.addressNote;
  formLatitude.value = guestStore.profile.latitude;
  formLongitude.value = guestStore.profile.longitude;
  formError.value = null;
  isProfileEditorOpen.value = true;
}

function handlePhoneInput(event: Event) {
  const input = event.target as HTMLInputElement;
  const cleaned = extractIndonesianLocalPhone(input.value);
  formPhone.value = cleaned;
  if (input.value !== cleaned) {
    input.value = cleaned;
  }
}

function handleAddressMapConfirm(payload: { address: string; latitude: number; longitude: number }) {
  formAddress.value = payload.address;
  formLatitude.value = payload.latitude;
  formLongitude.value = payload.longitude;
}

function handleSaveProfile() {
  const cleanName = formName.value.trim();
  if (cleanName.length < 2) {
    formError.value = 'Nama lengkap minimal 2 karakter.';
    return;
  }
  if (cleanName.length > 100) {
    formError.value = 'Nama lengkap maksimal 100 karakter.';
    return;
  }
  if (!isValidIndonesianWhatsapp(formPhone.value)) {
    formError.value = 'Nomor WhatsApp harus 8–14 digit angka setelah +62 (contoh: 81234567890).';
    return;
  }

  guestStore.updateProfile({
    name: cleanName,
    phone: normalizeIndonesianWhatsapp(formPhone.value),
    address: formAddress.value.trim().slice(0, 360),
    addressNote: sanitizeAddressNote(formAddressNote.value),
    latitude: formLatitude.value,
    longitude: formLongitude.value,
  });

  isProfileEditorOpen.value = false;
  toastStore.success('Data profil & alamat berhasil disimpan di browser.');
}

function handleOpenWhatsApp() {
  const waNumber = normalizedWhatsappNumber.value;
  if (!waNumber) {
    toastStore.error('Nomor WhatsApp CS belum diatur oleh outlet.');
    return;
  }
  const msg = encodeURIComponent(
    `Halo CS ${businessProfile.value.storeName}, saya ingin bertanya seputar pesanan / menu.`,
  );
  window.open(`https://wa.me/${waNumber}?text=${msg}`, '_blank', 'noopener,noreferrer');
}

function openClearDrawer() {
  activeLocalOrdersCount.value = countActiveLocalCustomerOrders();
  isClearDrawerOpen.value = true;
}

function handleConfirmClear() {
  guestStore.clearProfile();
  cartStore.clearCart();
  clearAllCustomerBrowserData();
  isClearDrawerOpen.value = false;
  window.location.replace('/');
}
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 font-sans pb-36 max-w-md mx-auto relative select-none">
    <!-- 1. TOP BAR V2 -->
    <AppHeader sticky />

    <div class="p-4 space-y-5">
      <!-- 2. HEADER PROFIL LOKAL -->
      <section class="flex items-center justify-between gap-3 pt-1">
        <div class="flex items-center gap-3 min-w-0">
          <div class="relative shrink-0">
            <div
              class="h-14 w-14 rounded-full flex items-center justify-center font-black text-base tracking-tight border-2 shadow-2xs"
              :class="guestStore.initials
                ? 'bg-white border-[#0F3822] text-[#0F3822]'
                : 'bg-[#E5ECE7] border-[#D5E3D8] text-[#0F3822]'"
            >
              <span v-if="guestStore.initials">{{ guestStore.initials }}</span>
              <User v-else class="h-6 w-6 stroke-[2]" />
            </div>
            <span
              v-if="guestStore.isComplete"
              class="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-full bg-[#0F3822] text-white flex items-center justify-center ring-2 ring-[#F3F7F4]"
            >
              <CheckCircle2 class="h-3.5 w-3.5 stroke-[2.5]" />
            </span>
          </div>

          <div class="min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap">
              <h1 class="text-base font-black text-gray-900 tracking-tight truncate">
                {{ guestStore.profile.name || 'Tamu Sangray' }}
              </h1>
              <span
                class="px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0"
                :class="guestStore.isComplete
                  ? 'bg-[#E5ECE7] text-[#0F3822]'
                  : 'bg-[#FFE7D9] text-[#C75A1F]'"
              >
                {{ guestStore.isComplete ? 'Tersimpan' : 'Tamu' }}
              </span>
            </div>

            <p v-if="guestStore.hasBasicInfo" class="text-xs text-gray-600 truncate mt-0.5 tabular-nums">
              {{ guestStore.profile.phone }}
            </p>
            <p v-else class="text-xs text-gray-500 mt-0.5">
              Lengkapi data agar guest checkout lebih cepat
            </p>
          </div>
        </div>

        <button
          type="button"
          @click="openProfileEditor"
          class="px-3 py-1.5 rounded-full bg-white border border-gray-200/90 text-xs font-bold text-gray-800 flex items-center gap-1.5 hover:bg-gray-50 active:scale-95 transition-[background-color,border-color,color,transform] cursor-pointer shadow-2xs shrink-0"
        >
          <Pencil class="h-3.5 w-3.5 text-[#0F3822] stroke-[2.2]" />
          <span>{{ guestStore.hasBasicInfo ? 'Ubah' : 'Atur' }}</span>
        </button>
      </section>

      <!-- 3. KARTU HIGHLIGHT: GUEST CHECKOUT CEPAT -->
      <section class="rounded-3xl bg-gradient-to-br from-[#0F3822] via-[#0D311E] to-[#082215] p-5 text-white shadow-sm space-y-4">
        <div class="flex items-start justify-between gap-3">
          <div class="space-y-1 min-w-0">
            <div class="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-200/90">
              <Sparkles class="h-3.5 w-3.5" />
              <span>Profil Tamu • Browser Ini</span>
            </div>
            <h2 class="text-lg font-black tracking-tight text-white">
              {{ guestStore.isComplete ? 'Siap Guest Checkout' : 'Data Checkout Belum Lengkap' }}
            </h2>
          </div>

          <span class="px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[10px] font-bold text-emerald-100 shrink-0">
            Tanpa Login
          </span>
        </div>

        <div class="rounded-2xl bg-white/10 border border-white/10 p-3 flex items-start gap-2.5">
          <MapPin class="h-4 w-4 text-emerald-200 shrink-0 mt-0.5" />
          <div class="min-w-0 flex-1">
            <span class="text-[10px] font-bold uppercase tracking-wider text-emerald-100/75 block">
              Alamat Antar Utama
            </span>
            <p class="text-xs font-semibold text-white leading-snug mt-0.5">
              {{ guestStore.profile.address || 'Belum ada alamat tersimpan. Tambahkan alamat untuk pengantaran cepat.' }}
            </p>
            <p v-if="guestStore.profile.addressNote" class="text-[11px] text-emerald-100/85 mt-1 truncate">
              Patokan: {{ guestStore.profile.addressNote }}
            </p>
          </div>
        </div>

        <div class="flex items-center justify-between gap-3 pt-0.5">
          <p class="text-[11px] text-emerald-100/80 leading-snug">
            Hanya tersimpan di memori browser perangkat ini.
          </p>
          <button
            type="button"
            @click="openProfileEditor"
            class="px-4 py-2 rounded-full bg-white text-[#0F3822] text-xs font-black hover:bg-[#E5ECE7] active:scale-[0.97] transition-[background-color,border-color,color,transform] cursor-pointer shrink-0 shadow-xs"
          >
            Edit Data
          </button>
        </div>
      </section>

      <!-- 4. GRUP MENU 1: PESANAN & PROMO -->
      <section class="space-y-2">
        <h3 class="text-[11px] font-black uppercase tracking-wider text-gray-400 px-1">
          Pesanan &amp; Promo
        </h3>
        <div class="rounded-3xl bg-white border border-gray-200/80 shadow-2xs divide-y divide-gray-100 overflow-hidden">
          <button
            type="button"
            @click="router.push('/pesanan')"
            class="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-gray-50/80 active:bg-gray-100/70 transition-colors cursor-pointer text-left"
          >
            <div class="flex items-center gap-3 min-w-0">
              <div class="h-9 w-9 rounded-2xl bg-[#F0F5F2] text-[#0F3822] flex items-center justify-center shrink-0">
                <ReceiptText class="h-[18px] w-[18px] stroke-[2]" />
              </div>
              <div class="min-w-0">
                <p class="text-xs font-bold text-gray-900">Pesanan Saya</p>
                <p class="text-[11px] text-gray-500 truncate">Pantau pesanan aktif &amp; riwayat lokal</p>
              </div>
            </div>
            <ChevronRight class="h-4 w-4 text-gray-400 shrink-0" />
          </button>

          <button
            type="button"
            @click="router.push('/tracking')"
            class="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-gray-50/80 active:bg-gray-100/70 transition-colors cursor-pointer text-left"
          >
            <div class="flex items-center gap-3 min-w-0">
              <div class="h-9 w-9 rounded-2xl bg-[#F0F5F2] text-[#0F3822] flex items-center justify-center shrink-0">
                <Search class="h-[18px] w-[18px] stroke-[2]" />
              </div>
              <div class="min-w-0">
                <p class="text-xs font-bold text-gray-900">Lacak Kode Pesanan</p>
                <p class="text-[11px] text-gray-500 truncate">Cek status menggunakan nomor &amp; token</p>
              </div>
            </div>
            <ChevronRight class="h-4 w-4 text-gray-400 shrink-0" />
          </button>

          <button
            type="button"
            @click="router.push('/promo')"
            class="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-gray-50/80 active:bg-gray-100/70 transition-colors cursor-pointer text-left"
          >
            <div class="flex items-center gap-3 min-w-0">
              <div class="h-9 w-9 rounded-2xl bg-[#FFE7D9] text-[#C75A1F] flex items-center justify-center shrink-0">
                <Ticket class="h-[18px] w-[18px] stroke-[2]" />
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <p class="text-xs font-bold text-gray-900">Promo &amp; Voucher</p>
                  <span class="px-1.5 py-0.5 rounded-md bg-[#E5ECE7] text-[#0F3822] text-[9px] font-black">
                    Hemat
                  </span>
                </div>
                <p class="text-[11px] text-gray-500 truncate">Lihat promo spesial Sangray hari ini</p>
              </div>
            </div>
            <ChevronRight class="h-4 w-4 text-gray-400 shrink-0" />
          </button>
        </div>
      </section>

      <!-- 5. GRUP MENU 2: DATA & PREFERENSI CHECKOUT -->
      <section class="space-y-2">
        <h3 class="text-[11px] font-black uppercase tracking-wider text-gray-400 px-1">
          Data &amp; Preferensi Checkout
        </h3>
        <div class="rounded-3xl bg-white border border-gray-200/80 shadow-2xs divide-y divide-gray-100 overflow-hidden">
          <button
            type="button"
            @click="openProfileEditor"
            class="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-gray-50/80 active:bg-gray-100/70 transition-colors cursor-pointer text-left"
          >
            <div class="flex items-center gap-3 min-w-0">
              <div class="h-9 w-9 rounded-2xl bg-[#F0F5F2] text-[#0F3822] flex items-center justify-center shrink-0">
                <User class="h-[18px] w-[18px] stroke-[2]" />
              </div>
              <div class="min-w-0">
                <p class="text-xs font-bold text-gray-900">Data Diri</p>
                <p class="text-[11px] text-gray-500 truncate tabular-nums">
                  {{ guestStore.hasBasicInfo
                    ? `${guestStore.profile.name} • ${guestStore.profile.phone}`
                    : 'Nama lengkap & nomor WhatsApp' }}
                </p>
              </div>
            </div>
            <ChevronRight class="h-4 w-4 text-gray-400 shrink-0" />
          </button>

          <button
            type="button"
            @click="openProfileEditor"
            class="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-gray-50/80 active:bg-gray-100/70 transition-colors cursor-pointer text-left"
          >
            <div class="flex items-center gap-3 min-w-0">
              <div class="h-9 w-9 rounded-2xl bg-[#F0F5F2] text-[#0F3822] flex items-center justify-center shrink-0">
                <MapPin class="h-[18px] w-[18px] stroke-[2]" />
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <p class="text-xs font-bold text-gray-900">Alamat Antar Utama</p>
                  <span
                    v-if="guestStore.profile.latitude !== null && guestStore.profile.longitude !== null"
                    class="inline-flex items-center px-1.5 py-0.5 rounded-full bg-emerald-50 text-[#0F3822] text-[9px] font-extrabold tracking-wide shrink-0"
                  >
                    GPS
                  </span>
                </div>
                <p class="text-[11px] text-gray-500 truncate">
                  {{ guestStore.profile.address || 'Belum diatur' }}
                </p>
                <p v-if="guestStore.profile.addressNote" class="text-[10px] text-gray-400 truncate mt-0.5">
                  Patokan: {{ guestStore.profile.addressNote }}
                </p>
              </div>
            </div>
            <ChevronRight class="h-4 w-4 text-gray-400 shrink-0" />
          </button>
        </div>
      </section>

      <!-- 6. GRUP MENU 3: LAYANAN & INFORMASI -->
      <section class="space-y-2">
        <h3 class="text-[11px] font-black uppercase tracking-wider text-gray-400 px-1">
          Layanan &amp; Informasi
        </h3>
        <div class="rounded-3xl bg-white border border-gray-200/80 shadow-2xs divide-y divide-gray-100 overflow-hidden">
          <button
            type="button"
            @click="handleOpenWhatsApp"
            class="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-gray-50/80 active:bg-gray-100/70 transition-colors cursor-pointer text-left"
          >
            <div class="flex items-center gap-3 min-w-0">
              <div class="h-9 w-9 rounded-2xl bg-[#F0F5F2] text-[#0F3822] flex items-center justify-center shrink-0">
                <MessageCircle class="h-[18px] w-[18px] stroke-[2]" />
              </div>
              <div class="min-w-0">
                <p class="text-xs font-bold text-gray-900">Hubungi CS Sangray</p>
                <p class="text-[11px] text-gray-500 truncate">{{ todayOperatingHoursLabel }}</p>
              </div>
            </div>
            <ChevronRight class="h-4 w-4 text-gray-400 shrink-0" />
          </button>

          <button
            type="button"
            @click="isPrivacyDrawerOpen = true"
            class="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-gray-50/80 active:bg-gray-100/70 transition-colors cursor-pointer text-left"
          >
            <div class="flex items-center gap-3 min-w-0">
              <div class="h-9 w-9 rounded-2xl bg-[#F0F5F2] text-[#0F3822] flex items-center justify-center shrink-0">
                <ShieldCheck class="h-[18px] w-[18px] stroke-[2]" />
              </div>
              <div class="min-w-0">
                <p class="text-xs font-bold text-gray-900">Privasi Penyimpanan Browser</p>
                <p class="text-[11px] text-gray-500 truncate">Cara kerja profil tanpa akun login</p>
              </div>
            </div>
            <ChevronRight class="h-4 w-4 text-gray-400 shrink-0" />
          </button>

          <div class="px-4 py-3.5 flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <div class="h-9 w-9 rounded-2xl bg-gray-100 text-gray-600 flex items-center justify-center shrink-0">
                <Info class="h-[18px] w-[18px] stroke-[2]" />
              </div>
              <div class="min-w-0">
                <p class="text-xs font-bold text-gray-900">{{ businessProfile.storeName }}</p>
                <p class="text-[11px] text-gray-500 truncate">{{ businessProfile.outletAddress }}</p>
              </div>
            </div>
            <span class="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[10px] font-bold shrink-0">
              V2
            </span>
          </div>
        </div>
      </section>

      <!-- 7. HAPUS DATA DARI BROWSER (PENGGANTI KELUAR DARI AKUN) -->
      <section class="pt-1 space-y-3">
        <button
          type="button"
          @click="openClearDrawer"
          class="w-full h-11 rounded-2xl bg-white border border-red-200/80 text-red-600 text-xs font-bold flex items-center justify-center gap-2 hover:bg-red-50/70 active:scale-[0.98] transition-[transform,background-color] duration-150 cursor-pointer shadow-2xs"
        >
          <Trash2 class="h-4 w-4 stroke-[2]" />
          <span>Hapus Data dari Browser</span>
        </button>

        <p class="text-center text-[11px] text-gray-400">
          {{ businessProfile.storeName }}{{ businessProfile.tagline ? ` • ${businessProfile.tagline}` : '' }}
        </p>
      </section>
    </div>

    <!-- 8. BOTTOM SHEET DRAWER: PRIVASI PENYIMPANAN BROWSER -->
    <DrawerRoot v-model:open="isPrivacyDrawerOpen">
      <DrawerPortal>
        <DrawerOverlay class="fixed inset-0 z-50 bg-black/50 backdrop-blur-2xs transition-opacity duration-300" />
        <DrawerContent
          class="fixed bottom-0 left-0 right-0 z-50 mx-auto max-w-md rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl flex flex-col focus:outline-none max-h-[85vh] select-none"
        >
          <div class="w-10 h-1 bg-gray-300 rounded-full mx-auto mb-3 shrink-0 cursor-grab active:cursor-grabbing" />

          <div class="flex items-start justify-between pb-3 shrink-0">
            <div class="flex items-center gap-2.5">
              <div class="h-9 w-9 rounded-2xl bg-[#E5ECE7] text-[#0F3822] flex items-center justify-center shrink-0">
                <ShieldCheck class="h-[18px] w-[18px] stroke-[2.2]" />
              </div>
              <div>
                <DrawerTitle class="text-base font-black text-gray-900 tracking-tight">
                  Privasi &amp; Penyimpanan Lokal
                </DrawerTitle>
                <DrawerDescription class="text-xs text-gray-500 mt-0.5">
                  Transparansi data pada sistem Guest Checkout
                </DrawerDescription>
              </div>
            </div>

            <button
              type="button"
              @click="isPrivacyDrawerOpen = false"
              class="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 hover:bg-gray-200 active:scale-90 transition-transform cursor-pointer"
              aria-label="Tutup"
            >
              <X class="h-4 w-4" />
            </button>
          </div>

          <div class="space-y-3 text-xs text-gray-600 leading-relaxed">
            <p>
              Sangray tidak mewajibkan pendaftaran akun atau login untuk pelanggan. Nama, nomor WhatsApp, alamat antar, dan catatan pesanan default Anda hanya disimpan di memori browser perangkat ini (<code class="font-mono text-[11px] text-[#0F3822]">localStorage</code>).
            </p>
            <p>
              Jika Anda menghapus cache/data browser atau berganti perangkat, data profil lokal ini akan terhapus. Pastikan selalu menyimpan nomor invoice dan token lacak setelah checkout.
            </p>
            <button
              type="button"
              @click="isPrivacyDrawerOpen = false"
              class="w-full h-10 rounded-full bg-[#0F3822] text-white text-xs font-bold cursor-pointer mt-2"
            >
              Mengerti
            </button>
          </div>
        </DrawerContent>
      </DrawerPortal>
    </DrawerRoot>

    <!-- 9. BOTTOM SHEET KONFIRMASI: HAPUS DATA BROWSER -->
    <DrawerRoot v-model:open="isClearDrawerOpen">
      <DrawerPortal>
        <DrawerOverlay class="fixed inset-0 z-50 bg-black/50 backdrop-blur-2xs transition-opacity duration-300" />
        <DrawerContent
          class="fixed bottom-0 left-0 right-0 z-50 mx-auto max-w-md rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl flex flex-col focus:outline-none max-h-[85vh] select-none"
        >
          <div class="w-10 h-1 bg-gray-300 rounded-full mx-auto mb-4 shrink-0 cursor-grab active:cursor-grabbing" />

          <div class="text-center space-y-3 pb-4">
            <div class="h-12 w-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
              <Trash2 class="h-6 w-6 stroke-[2]" />
            </div>
            <div class="space-y-1">
              <DrawerTitle class="text-base font-black text-gray-900 tracking-tight">
                Hapus Data dari Browser?
              </DrawerTitle>
              <DrawerDescription class="text-xs text-gray-500 leading-relaxed max-w-xs mx-auto">
                Seluruh data lokal di browser ini (profil, alamat, keranjang, riwayat &amp; token lacak pesanan, favorit, voucher) akan dihapus dan halaman dimuat ulang.
              </DrawerDescription>
            </div>
            <div
              v-if="activeLocalOrdersCount > 0"
              class="rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-left text-[11px] font-medium text-amber-900 leading-relaxed"
            >
              Anda masih memiliki <strong class="font-bold">{{ activeLocalOrdersCount }} pesanan aktif</strong> di browser ini. Pastikan invoice atau tautan lacak sudah diunduh/disimpan sebelum menghapus.
            </div>
          </div>

          <div class="space-y-2.5">
            <button
              type="button"
              @click="handleConfirmClear"
              class="w-full h-11 rounded-full bg-red-600 text-white text-xs font-bold hover:bg-red-700 active:scale-[0.98] transition-[background-color,border-color,color,transform] cursor-pointer shadow-xs"
            >
              Ya, Hapus Data Lokal
            </button>
            <button
              type="button"
              @click="isClearDrawerOpen = false"
              class="w-full h-10 rounded-full bg-white border border-gray-200 text-gray-700 text-xs font-bold hover:bg-gray-50 transition-colors cursor-pointer"
            >
              Batal
            </button>
          </div>
        </DrawerContent>
      </DrawerPortal>
    </DrawerRoot>

    <!-- 10. BOTTOM SHEET EDITOR: DATA DIRI & ALAMAT ANTAR -->
    <DrawerRoot v-model:open="isProfileEditorOpen">
      <DrawerPortal>
        <DrawerOverlay class="fixed inset-0 z-50 bg-black/50 backdrop-blur-2xs transition-opacity duration-300" />
        <DrawerContent
          class="fixed bottom-0 left-0 right-0 z-50 mx-auto max-w-md rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl flex flex-col focus:outline-none max-h-[90vh] select-none"
        >
          <div class="w-10 h-1 bg-gray-300 rounded-full mx-auto mb-3 shrink-0 cursor-grab active:cursor-grabbing" />

          <div class="flex items-start justify-between pb-3 shrink-0">
            <div>
              <DrawerTitle class="text-base font-black text-gray-900 tracking-tight">
                Data Diri &amp; Alamat Antar
              </DrawerTitle>
              <DrawerDescription class="text-xs text-gray-500 mt-0.5">
                Tersimpan otomatis di browser perangkat ini
              </DrawerDescription>
            </div>
            <button
              type="button"
              @click="isProfileEditorOpen = false"
              class="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 hover:bg-gray-200 active:scale-90 transition-transform cursor-pointer"
              aria-label="Tutup"
            >
              <X class="h-4 w-4" />
            </button>
          </div>

          <form @submit.prevent="handleSaveProfile" class="overflow-y-auto overscroll-contain space-y-3.5 px-1.5 py-1 -mx-1.5">
            <div>
              <label for="guest-name" class="block text-[11px] font-bold text-gray-700 mb-1">
                Nama Lengkap <span class="text-red-500">*</span>
              </label>
              <input
                id="guest-name"
                v-model="formName"
                type="text"
                maxlength="100"
                placeholder="Contoh: Rian Ramadhan"
                class="w-full h-11 px-3.5 rounded-2xl bg-[#F0F5F2] border border-[#E2ECE5] text-xs font-semibold text-gray-900 placeholder:text-gray-400 placeholder:font-medium focus:outline-none focus:bg-white focus:border-[#0F3822]/40 focus:ring-4 focus:ring-[#0F3822]/10 shadow-2xs transition-[background-color,border-color,box-shadow] duration-150 ease-out"
              />
            </div>

            <div>
              <label for="guest-phone" class="block text-[11px] font-bold text-gray-700 mb-1">
                Nomor WhatsApp <span class="text-red-500">*</span>
              </label>
              <div class="flex items-center h-11 rounded-2xl bg-[#F0F5F2] border border-[#E2ECE5] focus-within:bg-white focus-within:border-[#0F3822]/40 focus-within:ring-4 focus-within:ring-[#0F3822]/10 overflow-hidden shadow-2xs transition-[background-color,border-color,box-shadow] duration-150 ease-out">
                <div class="h-full px-3 flex items-center gap-1.5 border-r border-[#DCE6DF] bg-[#E8F0EB]/60 shrink-0">
                  <svg width="16" height="12" viewBox="0 0 16 12" class="rounded-[2px] border border-gray-200 shrink-0" aria-hidden="true">
                    <rect width="16" height="6" fill="#E11D48" />
                    <rect y="6" width="16" height="6" fill="#FFFFFF" />
                  </svg>
                  <span class="text-xs font-extrabold text-[#0F3822] tabular-nums">+62</span>
                </div>
                <input
                  id="guest-phone"
                  :value="formPhone"
                  type="tel"
                  inputmode="numeric"
                  maxlength="14"
                  placeholder="81234567890"
                  class="flex-1 h-full px-3 bg-transparent text-xs font-semibold text-gray-900 placeholder:text-gray-400 placeholder:font-medium focus:outline-none tabular-nums min-w-0"
                  @input="handlePhoneInput"
                />
              </div>
            </div>

            <div>
              <div class="flex items-center justify-between gap-2 mb-1">
                <label for="guest-address" class="block text-[11px] font-bold text-gray-700">
                  Alamat Antar Utama
                </label>
                <button
                  type="button"
                  @click="isMapSheetOpen = true"
                  class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F0F5F2] text-[#0F3822] border border-[#E2ECE5] text-[10px] font-bold hover:bg-[#E4EFE8] active:scale-95 transition-[background-color,border-color,color,transform] cursor-pointer"
                >
                  <Navigation class="h-3 w-3" />
                  <span>{{ formLatitude !== null && formLongitude !== null ? 'Ubah Titik GPS' : 'Pilih Titik / GPS' }}</span>
                </button>
              </div>
              <textarea
                id="guest-address"
                v-model="formAddress"
                rows="2"
                maxlength="360"
                placeholder="Contoh: Jl. Sukaramai No. 111, Cingcin, Soreang"
                class="w-full rounded-2xl bg-[#F0F5F2] border border-[#E2ECE5] p-3 text-xs font-semibold text-gray-900 placeholder:text-gray-400 placeholder:font-medium focus:outline-none focus:bg-white focus:border-[#0F3822]/40 focus:ring-4 focus:ring-[#0F3822]/10 shadow-2xs transition-[background-color,border-color,box-shadow] duration-150 ease-out resize-none"
              />
              <p
                v-if="formLatitude !== null && formLongitude !== null"
                class="mt-1 text-[10px] font-semibold text-[#0F3822] flex items-center gap-1 tabular-nums"
              >
                <CheckCircle2 class="h-3 w-3 shrink-0" />
                <span>Titik peta tersimpan ({{ formLatitude.toFixed(5) }}, {{ formLongitude.toFixed(5) }})</span>
              </p>
            </div>

            <div>
              <label for="guest-note" class="block text-[11px] font-bold text-gray-700 mb-1">
                Patokan / Catatan untuk Kurir (Opsional)
              </label>
              <input
                id="guest-note"
                v-model="formAddressNote"
                type="text"
                maxlength="120"
                placeholder="Contoh: Pagar hitam depan warung, titip satpam"
                class="w-full h-11 px-3.5 rounded-2xl bg-[#F0F5F2] border border-[#E2ECE5] text-xs font-semibold text-gray-900 placeholder:text-gray-400 placeholder:font-medium focus:outline-none focus:bg-white focus:border-[#0F3822]/40 focus:ring-4 focus:ring-[#0F3822]/10 shadow-2xs transition-[background-color,border-color,box-shadow] duration-150 ease-out"
              />
            </div>

            <p v-if="formError" class="text-[11px] font-semibold text-red-600">
              {{ formError }}
            </p>

            <button
              type="submit"
              class="w-full h-11 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,border-color,color,transform] cursor-pointer shadow-xs"
            >
              Simpan Data Checkout
            </button>
          </form>
        </DrawerContent>
      </DrawerPortal>
    </DrawerRoot>

    <!-- 11B. BOTTOM SHEET PETA & GPS ALAMAT -->
    <AddressMapSheet
      v-model:open="isMapSheetOpen"
      :initial-lat="formLatitude"
      :initial-lng="formLongitude"
      :initial-address="formAddress"
      @confirm="handleAddressMapConfirm"
    />

    <!-- 12. BOTTOM NAVIGATION BAR V2 -->
  </div>
</template>
