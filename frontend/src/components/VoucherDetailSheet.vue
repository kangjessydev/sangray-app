<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import {
  Calendar,
  Check,
  ChevronDown,
  Copy,
  CreditCard,
  FileText,
  Info,
  ListChecks,
  ShoppingBag,
  Sparkles,
  Ticket,
  Truck,
  X,
} from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import { useCartStore } from '@/stores/cart';
import { useToastStore } from '@/stores/toast';
import {
  isPromoCurrentlyUsable,
  saveSelectedCheckoutVoucherCode,
  type V2PromoRule,
  type V2TargetDeliveryType,
  type V2TargetPaymentMethod,
} from '@/utils/promoStorage';
import BottomSheet from '@/components/BottomSheet.vue';

const props = withDefaults(
  defineProps<{
    open: boolean;
    promo: V2PromoRule | null;
    selectedVoucherCode?: string | null;
  }>(),
  {
    selectedVoucherCode: null,
  },
);

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'select-voucher', code: string | null): void;
}>();

const router = useRouter();
const cartStore = useCartStore();
const toastStore = useToastStore();

const copied = ref(false);
let copyResetTimer: ReturnType<typeof setTimeout> | null = null;

// Accordion state (default: Syarat & Ketentuan terbuka)
const openSections = ref<{ terms: boolean; howToUse: boolean; description: boolean }>({
  terms: true,
  howToUse: true,
  description: false,
});

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      openSections.value = {
        terms: true,
        howToUse: true,
        description: false,
      };
      copied.value = false;
    }
  },
);

onUnmounted(() => {
  if (copyResetTimer !== null) {
    clearTimeout(copyResetTimer);
    copyResetTimer = null;
  }
});

const isVoucher = computed(() => props.promo?.promoType === 'voucher');

const isSelected = computed(() => {
  if (!props.promo || !isVoucher.value || !props.selectedVoucherCode) return false;
  return props.selectedVoucherCode.trim().toUpperCase() === props.promo.code.trim().toUpperCase();
});

const hasCartItems = computed(() => cartStore.totalItemsCount > 0);

const promoKindMeta = computed(() => {
  const type = props.promo?.promoType ?? 'voucher';
  switch (type) {
    case 'payment_method':
      return {
        label: 'Diskon Bayar',
        badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
        heroBgClass: 'from-[#0F3822] via-[#13462B] to-[#0D2E1C]',
        icon: 'payment' as const,
      };
    case 'delivery':
      return {
        label: 'Diskon Ongkir',
        badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        heroBgClass: 'from-[#0F3822] via-[#164D30] to-[#0B2A1A]',
        icon: 'delivery' as const,
      };
    case 'exit_intent':
      return {
        label: 'Promo Khusus',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        heroBgClass: 'from-[#2A2018] via-[#3A2B1F] to-[#1D150F]',
        icon: 'special' as const,
      };
    default:
      return {
        label: 'Voucher',
        badgeClass: 'bg-[#FFF3E6] text-[#B86B1B] border-[#F6D6B8]',
        heroBgClass: 'from-[#0F3822] via-[#14472B] to-[#092416]',
        icon: 'voucher' as const,
      };
  }
});

const benefitLabel = computed(() => {
  const p = props.promo;
  if (!p) return '';
  if (p.discountType === 'percentage') {
    const cap =
      p.maxDiscountAmount !== null && p.maxDiscountAmount > 0
        ? ` • Maks. ${formatRupiah(BigInt(p.maxDiscountAmount))}`
        : '';
    return `Diskon ${p.discountValue}%${cap}`;
  }
  return `Potongan ${formatRupiah(BigInt(p.discountValue))}`;
});

function formatValidUntilLabel(validUntil?: string | null): string {
  if (!validUntil || !/^\d{4}-\d{2}-\d{2}$/.test(validUntil.trim())) {
    return 'Berlaku setiap hari';
  }
  const [y, m, d] = validUntil.trim().split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (Number.isNaN(date.getTime())) {
    return 'Berlaku setiap hari';
  }
  const formatted = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
  return `Berlaku hingga ${formatted}`;
}

function formatDynamicCodeLabel(code: string): string {
  return code.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatPaymentMethodLabel(method: V2TargetPaymentMethod | null): string {
  if (!method) return 'Semua metode pembayaran';
  switch (method) {
    case 'gopay_qris':
      return 'GoPay / QRIS';
    case 'bank_transfer':
      return 'Transfer Bank';
    case 'cash':
    case 'cash_pickup':
      return 'Pembayaran Digital';
    default:
      return formatDynamicCodeLabel(method);
  }
}

function formatDeliveryTypeLabel(type: V2TargetDeliveryType | null): string {
  if (!type) return 'Semua layanan antar';
  switch (type) {
    case 'cafe_courier':
      return 'Kurir Kafe';
    case 'gosend_estimate':
      return 'Estimasi GoSend';
    default:
      return formatDynamicCodeLabel(type);
  }
}

const validityLabel = computed(() => formatValidUntilLabel(props.promo?.validUntil));

const generatedTermsList = computed<string[]>(() => {
  const p = props.promo;
  if (!p) return [];

  const points: string[] = [];

  if (p.minSubtotal > 0) {
    points.push(`Minimal belanja ${formatRupiah(BigInt(p.minSubtotal))} per pesanan.`);
  } else {
    points.push('Tanpa minimal belanja.');
  }

  if (p.discountType === 'percentage' && p.maxDiscountAmount !== null && p.maxDiscountAmount > 0) {
    points.push(`Maksimal potongan sebesar ${formatRupiah(BigInt(p.maxDiscountAmount))}.`);
  }

  if (p.promoType === 'payment_method') {
    points.push(`Khusus pembayaran melalui ${formatPaymentMethodLabel(p.targetPaymentMethod)}.`);
  }

  if (p.promoType === 'delivery') {
    points.push(`Berlaku untuk layanan antar: ${formatDeliveryTypeLabel(p.targetDeliveryType)}.`);
  }

  points.push(
    p.isStackable
      ? 'Bisa digabung dengan promo otomatis lainnya.'
      : 'Eksklusif, tidak dapat digabung dengan promo lain.',
  );

  if (p.terms && p.terms.trim()) {
    const customLines = p.terms
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-•*]\s*/, '').trim())
      .filter(Boolean);
    points.push(...customLines);
  }

  return points;
});

const howToUseSteps = computed<string[]>(() => {
  const p = props.promo;
  if (!p) return [];

  if (p.howToUse && p.howToUse.trim()) {
    return p.howToUse
      .split(/\r?\n/)
      .map((line) => line.replace(/^\d+[.)]\s*|^[-•*]\s*/, '').trim())
      .filter(Boolean);
  }

  if (p.promoType === 'voucher') {
    return [
      `Ketuk tombol "Pakai Voucher" di bawah atau salin kode ${p.code}.`,
      'Tambahkan menu pilihanmu ke keranjang belanja.',
      `Saat di halaman Checkout, kode ${p.code} otomatis diterapkan untuk memotong total pesanan.`,
    ];
  }

  if (p.promoType === 'payment_method') {
    return [
      'Pilih menu favoritmu dan lanjut ke halaman Checkout.',
      `Pilih metode pembayaran ${formatPaymentMethodLabel(p.targetPaymentMethod)}.`,
      'Potongan diskon akan diterapkan otomatis pada ringkasan pembayaran tanpa perlu memasukkan kode.',
    ];
  }

  if (p.promoType === 'delivery') {
    return [
      'Pilih menu favoritmu dan lanjut ke halaman Checkout.',
      `Pilih layanan Pesan Antar (${formatDeliveryTypeLabel(p.targetDeliveryType)}).`,
      'Subsidi ongkos kirim aktif otomatis saat syarat minimal belanja terpenuhi.',
    ];
  }

  return [
    'Promo ini hanya dapat diklaim saat penawaran khusus muncul di halaman Checkout.',
  ];
});

const descriptionText = computed(() => {
  const desc = props.promo?.description?.trim();
  return desc || 'Nikmati potongan harga spesial untuk pesananmu.';
});

async function handleCopyCode() {
  if (!props.promo) return;
  const code = props.promo.code;
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(code);
    } else {
      throw new Error('Clipboard API unavailable');
    }
  } catch {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = code;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    } catch {
      // Abaikan jika browser memblokir fallback salin
    }
  }

  copied.value = true;
  toastStore.copied(`Kode ${code} tersalin`);
  if (copyResetTimer !== null) clearTimeout(copyResetTimer);
  copyResetTimer = setTimeout(() => {
    copied.value = false;
    copyResetTimer = null;
  }, 2200);
}

function handleToggleVoucher() {
  if (!props.promo || !isVoucher.value) return;

  if (isSelected.value) {
    const res = saveSelectedCheckoutVoucherCode(null);
    if (!res.ok) {
      toastStore.error('Gagal melepas voucher', 'Penyimpanan browser tidak tersedia.');
      return;
    }
    emit('select-voucher', null);
    toastStore.success('Voucher dilepas', `Kode ${props.promo.code} tidak lagi dipasang untuk checkout.`);
    return;
  }

  if (!isPromoCurrentlyUsable(props.promo)) {
    toastStore.error('Promo sudah berakhir', 'Voucher ini sudah tidak aktif atau melewati masa berlaku.');
    return;
  }

  const res = saveSelectedCheckoutVoucherCode(props.promo.code);
  if (!res.ok) {
    toastStore.error('Gagal menyimpan voucher', 'Ruang penyimpanan browser penuh.');
    return;
  }
  emit('select-voucher', props.promo.code);
  toastStore.success(
    `Voucher ${props.promo.code} dipilih`,
    hasCartItems.value
      ? 'Otomatis diterapkan saat kamu lanjut ke Checkout.'
      : 'Siap otomatis terpasang setelah kamu memilih menu.',
  );
  emit('update:open', false);
}

function handleGoShopOrCheckout() {
  emit('update:open', false);
  router.push(hasCartItems.value ? '/checkout' : '/menu');
}

function toggleSection(key: 'terms' | 'howToUse' | 'description') {
  openSections.value[key] = !openSections.value[key];
}
</script>

<template>
  <BottomSheet
    :open="open"
    :title="promo?.title || 'Detail Promo'"
    :description="benefitLabel || 'Informasi lengkap syarat dan cara pakai promo'"
    max-height-class="max-h-[88dvh]"
    content-class="p-0 overflow-hidden"
    :hide-handle="true"
    @update:open="emit('update:open', $event)"
  >
    <template #header="{ close }">
      <div
        v-if="promo"
        class="relative bg-gradient-to-br text-white px-5 pt-3 pb-4"
        :class="promoKindMeta.heroBgClass"
      >
        <!-- Drag handle -->
        <div class="mx-auto w-10 h-1 rounded-full bg-white/30 mb-3" aria-hidden="true" />

        <!-- Top row: badges & close button -->
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-center gap-1.5 flex-wrap pt-1">
            <span
              class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border"
              :class="promoKindMeta.badgeClass"
            >
              <Ticket v-if="promoKindMeta.icon === 'voucher'" class="h-3 w-3" />
              <CreditCard v-else-if="promoKindMeta.icon === 'payment'" class="h-3 w-3" />
              <Truck v-else-if="promoKindMeta.icon === 'delivery'" class="h-3 w-3" />
              <Sparkles v-else class="h-3 w-3" />
              <span>{{ promoKindMeta.label }}</span>
            </span>

            <span
              class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border"
              :class="
                promo.isStackable
                  ? 'bg-emerald-400/15 text-emerald-100 border-emerald-300/30'
                  : 'bg-amber-400/15 text-amber-100 border-amber-300/30'
              "
            >
              {{ promo.isStackable ? 'Bisa Digabung' : 'Eksklusif' }}
            </span>
          </div>

          <button
            type="button"
            @click="close"
            class="h-11 w-11 -mr-2 -mt-1 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            aria-label="Tutup detail promo"
          >
            <X class="h-[18px] w-[18px]" />
          </button>
        </div>

        <!-- Title & Benefit -->
        <div class="mt-2.5 space-y-1">
          <p class="text-xs font-extrabold text-amber-300 tabular-nums">
            {{ benefitLabel }}
          </p>
          <h2 class="text-lg font-black leading-snug tracking-tight text-white">
            {{ promo.title }}
          </h2>
        </div>

        <!-- Voucher Code Copy Bar -->
        <div
          v-if="isVoucher"
          class="mt-3.5 flex items-center justify-between gap-2 rounded-2xl bg-black/25 border border-white/15 px-3.5 py-2"
        >
          <div class="min-w-0">
            <span class="block text-[10px] font-semibold text-emerald-100/80">Kode Voucher</span>
            <span class="font-mono text-sm font-black tracking-wider text-amber-300 select-text">
              {{ promo.code }}
            </span>
          </div>

          <button
            type="button"
            @click="handleCopyCode"
            class="h-9 px-3 rounded-xl bg-white/95 text-[#0F3822] text-xs font-extrabold inline-flex items-center gap-1.5 hover:bg-white active:scale-95 transition-transform duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            :aria-label="`Salin kode voucher ${promo.code}`"
          >
            <Check v-if="copied" class="h-3.5 w-3.5 text-emerald-700 stroke-[2.75]" />
            <Copy v-else class="h-3.5 w-3.5" />
            <span>{{ copied ? 'Tersalin' : 'Salin' }}</span>
          </button>
        </div>
      </div>
    </template>

    <!-- Main Scrollable Body -->
    <div v-if="promo" class="px-5 py-4 space-y-3 bg-[#F6F9F7]">
      <!-- Baris Masa Berlaku -->
      <div class="rounded-2xl bg-white border border-gray-200/80 px-3.5 py-3 flex items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="h-8 w-8 rounded-xl bg-[#EAF2EC] text-[#0F3822] flex items-center justify-center shrink-0">
            <Calendar class="h-4 w-4" />
          </div>
          <div class="min-w-0">
            <p class="text-[10px] font-bold uppercase tracking-wider text-gray-400">Masa Berlaku</p>
            <p class="text-xs font-extrabold text-gray-900 tabular-nums">{{ validityLabel }}</p>
          </div>
        </div>
        <span
          v-if="!isVoucher"
          class="px-2.5 py-1 rounded-full bg-emerald-50 text-[#0F3822] text-[10px] font-extrabold shrink-0"
        >
          Otomatis
        </span>
      </div>

      <!-- 1. Syarat & Ketentuan -->
      <section class="rounded-2xl bg-white border border-gray-200/80 overflow-hidden">
        <button
          type="button"
          @click="toggleSection('terms')"
          :aria-expanded="openSections.terms"
          class="w-full min-h-11 px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-gray-50/70 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F3822]"
        >
          <span class="flex items-center gap-2 text-xs font-black text-gray-900">
            <ListChecks class="h-4 w-4 text-[#0F3822] shrink-0" />
            <span>Syarat &amp; Ketentuan</span>
          </span>
          <ChevronDown
            class="h-4 w-4 text-gray-400 transition-transform duration-200 shrink-0"
            :class="openSections.terms ? 'rotate-180' : ''"
          />
        </button>

        <div
          v-show="openSections.terms"
          class="px-4 pb-3.5 pt-1 border-t border-gray-100 space-y-2"
        >
          <ul class="space-y-1.5 text-xs text-gray-600 leading-relaxed">
            <li
              v-for="(point, idx) in generatedTermsList"
              :key="idx"
              class="flex items-start gap-2 tabular-nums"
            >
              <span class="h-1.5 w-1.5 rounded-full bg-[#0F3822] mt-1.5 shrink-0" aria-hidden="true" />
              <span>{{ point }}</span>
            </li>
          </ul>
        </div>
      </section>

      <!-- 2. Cara Pakai -->
      <section class="rounded-2xl bg-white border border-gray-200/80 overflow-hidden">
        <button
          type="button"
          @click="toggleSection('howToUse')"
          :aria-expanded="openSections.howToUse"
          class="w-full min-h-11 px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-gray-50/70 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F3822]"
        >
          <span class="flex items-center gap-2 text-xs font-black text-gray-900">
            <Info class="h-4 w-4 text-[#0F3822] shrink-0" />
            <span>Cara Pakai</span>
          </span>
          <ChevronDown
            class="h-4 w-4 text-gray-400 transition-transform duration-200 shrink-0"
            :class="openSections.howToUse ? 'rotate-180' : ''"
          />
        </button>

        <div
          v-show="openSections.howToUse"
          class="px-4 pb-3.5 pt-1 border-t border-gray-100"
        >
          <ol class="space-y-2 text-xs text-gray-600 leading-relaxed">
            <li
              v-for="(step, idx) in howToUseSteps"
              :key="idx"
              class="flex items-start gap-2.5"
            >
              <span
                class="h-5 w-5 rounded-full bg-[#EAF2EC] text-[#0F3822] text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5 tabular-nums"
              >
                {{ idx + 1 }}
              </span>
              <span>{{ step }}</span>
            </li>
          </ol>
        </div>
      </section>

      <!-- 3. Deskripsi Promo -->
      <section class="rounded-2xl bg-white border border-gray-200/80 overflow-hidden">
        <button
          type="button"
          @click="toggleSection('description')"
          :aria-expanded="openSections.description"
          class="w-full min-h-11 px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-gray-50/70 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F3822]"
        >
          <span class="flex items-center gap-2 text-xs font-black text-gray-900">
            <FileText class="h-4 w-4 text-[#0F3822] shrink-0" />
            <span>Deskripsi Promo</span>
          </span>
          <ChevronDown
            class="h-4 w-4 text-gray-400 transition-transform duration-200 shrink-0"
            :class="openSections.description ? 'rotate-180' : ''"
          />
        </button>

        <div
          v-show="openSections.description"
          class="px-4 pb-3.5 pt-2 border-t border-gray-100"
        >
          <p class="text-xs text-gray-600 leading-relaxed whitespace-pre-line">
            {{ descriptionText }}
          </p>
        </div>
      </section>
    </div>

    <!-- Sticky Footer CTA -->
    <template #footer>
      <div
        v-if="promo"
        class="px-5 py-3.5 pb-6 bg-white border-t border-gray-200/80 flex items-center gap-2.5"
      >
        <template v-if="isVoucher">
          <button
            v-if="isSelected"
            type="button"
            @click="handleToggleVoucher"
            class="h-11 px-4 rounded-2xl border border-gray-300 bg-white text-gray-700 text-xs font-extrabold hover:bg-gray-50 active:scale-[0.98] transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            :class="hasCartItems ? 'shrink-0' : 'flex-1'"
          >
            Lepas Voucher
          </button>

          <button
            v-if="isSelected && hasCartItems"
            type="button"
            @click="handleGoShopOrCheckout"
            class="flex-1 h-11 px-4 rounded-2xl bg-[#0F3822] text-white text-xs font-extrabold hover:bg-[#174E31] active:scale-[0.98] transition-transform duration-150 inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-2"
          >
            <ShoppingBag class="h-4 w-4" />
            <span>Lanjut ke Checkout</span>
          </button>

          <button
            v-if="!isSelected"
            type="button"
            @click="handleToggleVoucher"
            class="flex-1 h-11 px-4 rounded-2xl bg-[#0F3822] text-white text-xs font-extrabold hover:bg-[#174E31] active:scale-[0.98] transition-transform duration-150 inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-2"
          >
            <Ticket class="h-4 w-4" />
            <span>Pakai Voucher</span>
          </button>
        </template>

        <button
          v-else
          type="button"
          @click="handleGoShopOrCheckout"
          class="flex-1 h-11 px-4 rounded-2xl bg-[#0F3822] text-white text-xs font-extrabold hover:bg-[#174E31] active:scale-[0.98] transition-transform duration-150 inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-2"
        >
          <ShoppingBag class="h-4 w-4" />
          <span>{{ hasCartItems ? 'Lanjut ke Checkout' : 'Belanja Sekarang' }}</span>
        </button>
      </div>
    </template>
  </BottomSheet>
</template>
