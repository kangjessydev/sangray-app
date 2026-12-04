<script setup lang="ts">
import { computed, onUnmounted, ref, watch, type Component } from 'vue';
import {
  ArrowRight,
  Banknote,
  Bike,
  Check,
  Clock,
  Copy,
  CreditCard,
  Home,
  MessageCircle,
  ShieldCheck,
  ShoppingBag,
  Store,
  Upload,
  UtensilsCrossed,
  X,
} from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import PaymentMethodLogo from '@/components/payment/PaymentMethodLogo.vue';
import { getAdminPaymentMethodText } from '@/utils/adminOrderHelpers';
import {
  getPickupVerificationCode,
  getV2OrderEtaText,
  hasSubmittedPaymentProof,
  safeFormatDateWib,
  safeFormatTimeWib,
} from '@/utils/orderHelper';

const props = defineProps<{
  orderData: any;
  statusMeta: {
    label: string;
    badgeClass: string;
    isCompleted: boolean;
    isCancelled: boolean;
  };
  copiedOrderNumber: boolean;
  isAwaitingPaymentUnpaid: boolean;
  isAwaitingPaymentVerification: boolean;
  isPaymentExpired: boolean;
  whatsappCashierUrl: string;
  isDevPreview?: boolean;
  orderStepper: {
    currentStep: number;
    progressPercent: number;
    steps: Array<{
      key: string;
      step: number;
      label: string;
      isDone: boolean;
      isCurrent: boolean;
    }>;
  };
}>();

const emit = defineEmits<{
  copyOrderNumber: [];
  reuploadProof: [];
  reorderCancelled: [];
  simulateNext: [];
}>();

const isCancelled = computed(() => props.orderData?.status === 'cancelled');
const isCompleted = computed(() => props.orderData?.status === 'completed');
const isDelivery = computed(() => (props.orderData?.orderType || 'delivery') === 'delivery');

const showStepper = computed(
  () => !props.isAwaitingPaymentUnpaid && !props.isAwaitingPaymentVerification && !isCancelled.value,
);

const canReuploadProof = computed(() => {
  if (!props.isAwaitingPaymentVerification) return false;
  return paymentMethodArchetype.value !== 'pay_on_fulfillment';
});

const paymentMethodLabel = computed(() => {
  if (props.orderData?.paymentMethodSnapshot?.name) {
    return String(props.orderData.paymentMethodSnapshot.name);
  }
  return getAdminPaymentMethodText(
    props.orderData?.paymentMethodCodeSnapshot || props.orderData?.paymentMethodCode,
  );
});

const paymentMethodLogoUrl = computed(
  () => props.orderData?.paymentMethodSnapshot?.config?.logoUrl || null,
);

const paymentMethodArchetype = computed(() => {
  const snapArch = props.orderData?.paymentMethodSnapshot?.archetype;
  if (snapArch) return snapArch;
  const code = props.orderData?.paymentMethodCodeSnapshot || props.orderData?.paymentMethodCode || '';
  if (code === 'bank_transfer') return 'account_transfer';
  if (code === 'cash' || code === 'cash_pickup') return 'pay_on_fulfillment';
  return 'qr_image';
});

const paymentDeadlineWib = computed(() => {
  const raw = props.orderData?.paymentExpiresAt;
  if (!raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  try {
    const time = new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Asia/Jakarta',
    }).format(d);
    return `${time.replace('.', ':')} WIB`;
  } catch {
    return null;
  }
});

const hasAnyProof = computed(() =>
  Boolean(props.orderData?.hasPaymentProof || props.orderData?.paymentProofUrl),
);

const heroHeadline = computed(() => {
  if (props.isAwaitingPaymentUnpaid) return 'Selesaikan pembayaranmu';
  if (props.isAwaitingPaymentVerification) {
    return hasAnyProof.value
      ? 'Bukti pembayaran diterima'
      : 'Konfirmasi pembayaran diterima';
  }
  if (isCancelled.value) {
    return props.isPaymentExpired ? 'Waktu pembayaran habis' : 'Pesanan dibatalkan';
  }
  const status = String(props.orderData?.status || '').toLowerCase();
  if (status === 'completed') return 'Pesanan selesai';
  if (status === 'delivering') return 'Kurir sedang menuju lokasimu';
  if (status === 'ready') {
    return isDelivery.value ? 'Pesanan siap, menunggu kurir' : 'Pesanan siap diambil di kasir';
  }
  if (status === 'preparing') return 'Barista sedang meracik pesananmu';
  return 'Pesanan diterima kafe';
});

const heroSubtitle = computed(() => {
  if (props.isAwaitingPaymentUnpaid) {
    return 'Selesaikan pembayaran agar pesananmu langsung masuk antrean kafe.';
  }
  if (props.isAwaitingPaymentVerification) {
    return 'Kasir sedang mengecek pembayaranmu (biasanya 1–5 menit di jam buka). Pesanan aman dan tidak dibatalkan otomatis selama dicek.';
  }
  if (isCancelled.value) {
    if (props.isPaymentExpired) {
      return 'Batas waktu pembayaran telah berakhir.';
    }
    return props.orderData?.cancellationReason
      ? `Alasan: ${props.orderData.cancellationReason}`
      : 'Pesanan dibatalkan. Kamu bisa membuat pesanan baru kapan saja.';
  }
  if (isCompleted.value) {
    return isDelivery.value
      ? 'Terima kasih sudah memesan. Semoga suka dengan hidangannya.'
      : 'Terima kasih sudah mengambil pesananmu di outlet.';
  }
  return null;
});

const cancelledTimeWib = computed(() => {
  if (!isCancelled.value || !props.orderData?.cancelledAt) return null;
  const t = safeFormatTimeWib(props.orderData.cancelledAt);
  return t !== '-' ? `${t.replace('.', ':')} WIB` : null;
});

const cancelledRefundInfo = computed<{
  tone: 'emerald' | 'amber' | 'neutral';
  text: string;
  showCashierChat: boolean;
} | null>(() => {
  if (!isCancelled.value) return null;
  const paymentStatus = String(props.orderData?.paymentStatus || '').trim().toLowerCase();
  const formattedTotal = formatRupiah(props.orderData?.totalAmount ?? 0);

  if (paymentStatus === 'refunded') {
    return {
      tone: 'emerald',
      text: `Dana ${formattedTotal} telah dikembalikan.`,
      showCashierChat: false,
    };
  }
  if (paymentStatus === 'partially_refunded') {
    return {
      tone: 'emerald',
      text: 'Sebagian dana telah dikembalikan.',
      showCashierChat: true,
    };
  }
  if (paymentStatus === 'paid' || hasSubmittedPaymentProof(props.orderData)) {
    return {
      tone: 'amber',
      text: `Pembayaran sudah masuk. Hubungi kasir untuk pengembalian dana ${formattedTotal}.`,
      showCashierChat: true,
    };
  }
  return {
    tone: 'neutral',
    text: 'Tidak ada dana yang terpotong.',
    showCashierChat: false,
  };
});

const isProofLightboxOpen = ref(false);

function handleProofKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    isProofLightboxOpen.value = false;
  }
}

watch(isProofLightboxOpen, (open) => {
  if (typeof window === 'undefined') return;
  if (open) {
    window.addEventListener('keydown', handleProofKeydown);
  } else {
    window.removeEventListener('keydown', handleProofKeydown);
  }
});

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handleProofKeydown);
  }
});

const submittedTimeWib = computed(() => {
  const raw = props.orderData?.paymentSubmittedAt;
  if (!raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  try {
    const time = new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Asia/Jakarta',
    }).format(d);
    return `${time.replace('.', ':')} WIB`;
  } catch {
    return null;
  }
});

const isCodOrder = computed(() => paymentMethodArchetype.value === 'pay_on_fulfillment');

const pickupCode = computed(() => getPickupVerificationCode(props.orderData?.orderNumber));

const showPickupTicket = computed(
  () =>
    !isDelivery.value &&
    String(props.orderData?.status || '').trim().toLowerCase() === 'ready' &&
    Boolean(pickupCode.value),
);

const activeSegmentStyle = computed(() => {
  const step = Number(props.orderStepper?.currentStep || 0);
  if (step < 1 || step >= 4 || isCompleted.value) return null;
  const leftPercent = ((step - 1) / 3) * 100;
  return {
    left: `${leftPercent}%`,
    width: '33.3333%',
  };
});

const timelineSteps = computed(() => {
  const iconMap: Record<string, Component> = {
    received: Check,
    preparing: UtensilsCrossed,
    fulfillment: isDelivery.value ? Bike : Store,
    completed: Home,
  };
  return props.orderStepper.steps.map((s) => ({
    ...s,
    icon: iconMap[s.key] ?? Check,
  }));
});
</script>

<template>
  <div class="rounded-3xl bg-white border border-gray-200/80 p-4 shadow-2xs space-y-4">
    <!-- Baris Metadata 2-Tingkat (Kebal Overflow untuk Nomor Order 19 Karakter di 360px) -->
    <div class="space-y-1.5">
      <div class="flex items-center justify-between gap-2">
        <span
          class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0"
          :class="statusMeta.badgeClass"
        >
          <span
            v-if="!statusMeta.isCompleted && !statusMeta.isCancelled"
            class="h-1.5 w-1.5 rounded-full bg-current animate-pulse shrink-0"
          />
          <span>{{ statusMeta.label }}</span>
        </span>

        <span class="text-[11px] text-gray-500 whitespace-nowrap shrink-0 tabular-nums">
          {{ safeFormatDateWib(orderData.createdAt) }}
        </span>
      </div>

      <button
        type="button"
        @click="emit('copyOrderNumber')"
        :aria-label="`Salin nomor pesanan ${orderData.orderNumber}`"
        class="inline-flex items-center gap-1.5 font-mono text-xs font-extrabold text-gray-800 hover:text-[#0F3822] cursor-pointer transition-colors"
      >
        <span>#{{ orderData.orderNumber }}</span>
        <Check v-if="copiedOrderNumber" class="h-3.5 w-3.5 text-[#0F3822]" />
        <Copy v-else class="h-3.5 w-3.5 text-gray-400" />
      </button>
    </div>

    <!-- Hero Headline Adaptif (Bersih tanpa kotak berlapis + transisi saat status berubah) -->
    <Transition name="v2-tab-switch" mode="out-in">
      <div :key="heroHeadline" class="space-y-1.5">
        <h2 class="text-lg font-black text-gray-900 tracking-tight leading-snug">
          {{ heroHeadline }}
        </h2>

        <p v-if="heroSubtitle" class="text-xs text-gray-600 leading-relaxed">
          {{ heroSubtitle }}
        </p>

        <!-- Batas Waktu Bayar (Khusus Unpaid) -->
        <div
          v-if="isAwaitingPaymentUnpaid && paymentDeadlineWib"
          class="pt-0.5 inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 tabular-nums"
        >
          <Clock class="h-3.5 w-3.5 shrink-0" />
          <span>Bayar sebelum {{ paymentDeadlineWib }}</span>
        </div>

        <!-- Info Jadwal Pengantaran (Khusus Pesanan Terjadwal) -->
        <div
          v-if="
            orderData?.deliveryTimingType === 'scheduled' &&
            orderData?.scheduledSlotLabel &&
            !isCancelled &&
            !isCompleted
          "
          class="pt-0.5"
        >
          <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F7FAF8] border border-gray-200/80 text-[11px] font-bold text-gray-800 tabular-nums">
            <Clock class="h-3 w-3 text-[#0F3822] shrink-0" />
            <span>Jadwal: {{ orderData.scheduledSlotLabel }}</span>
          </span>
        </div>

        <!-- ETA Tunggal (Khusus Pesanan Aktif) -->
        <div
          v-if="showStepper && !isCompleted"
          class="pt-0.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#0F3822] tabular-nums"
        >
          <Clock class="h-3.5 w-3.5 shrink-0" />
          <span>{{ getV2OrderEtaText(orderData) }}</span>
        </div>

        <!-- Pengingat Halus Khusus COD -->
        <div
          v-if="showStepper && !isCompleted && isCodOrder"
          class="pt-0.5 flex items-center gap-1.5 text-xs font-semibold text-gray-600 tabular-nums"
        >
          <Banknote class="h-3.5 w-3.5 text-[#0F3822] shrink-0" />
          <span>
            Siapkan uang tunai {{ formatRupiah(orderData.totalAmount ?? 0) }}
            {{ isDelivery ? 'saat kurir tiba' : 'di kasir saat ambil' }}
          </span>
        </div>

        <!-- Status Dana / Refund & Waktu Pembatalan (Khusus Cancelled / Expired) -->
        <div
          v-if="isCancelled && cancelledRefundInfo"
          class="pt-1 space-y-1 text-xs"
        >
          <div
            class="flex items-start gap-1.5 font-semibold leading-snug tabular-nums"
            :class="
              cancelledRefundInfo.tone === 'emerald'
                ? 'text-[#0F3822]'
                : cancelledRefundInfo.tone === 'amber'
                  ? 'text-amber-800'
                  : 'text-gray-500'
            "
          >
            <ShieldCheck class="h-3.5 w-3.5 shrink-0 mt-0.5" />
            <span>{{ cancelledRefundInfo.text }}</span>
          </div>
          <p v-if="cancelledTimeWib" class="text-[11px] text-gray-400 tabular-nums">
            Dibatalkan {{ cancelledTimeWib }}
          </p>
        </div>
      </div>
    </Transition>

    <!-- Ringkasan Nominal & Tombol Bayar Tunggal (Khusus Unpaid — Opsi 4A tanpa sticky bar) -->
    <div v-if="isAwaitingPaymentUnpaid" class="space-y-3">
      <div class="rounded-2xl bg-[#F7FAF8] border border-gray-200/70 p-3 flex items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 min-w-0">
          <PaymentMethodLogo
            :logo-url="paymentMethodLogoUrl"
            :archetype="paymentMethodArchetype"
            :alt="paymentMethodLabel"
            size="sm"
          />
          <div class="min-w-0">
            <p class="text-[10px] font-semibold text-gray-500">Total Tagihan</p>
            <p class="text-xs font-extrabold text-gray-900 truncate">
              {{ paymentMethodLabel }}
            </p>
          </div>
        </div>
        <span class="text-base font-black text-[#0F3822] tabular-nums whitespace-nowrap shrink-0">
          {{ formatRupiah(orderData.totalAmount ?? 0) }}
        </span>
      </div>

      <button
        type="button"
        @click="emit('reuploadProof')"
        class="w-full h-11 rounded-full bg-[#0F3822] text-white text-xs font-extrabold flex items-center justify-center gap-2 hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,transform] cursor-pointer shadow-2xs tabular-nums"
      >
        <CreditCard class="h-4 w-4 stroke-[2.2]" />
        <span>Bayar Sekarang • {{ formatRupiah(orderData.totalAmount ?? 0) }}</span>
      </button>
    </div>

    <!-- Ringkas Bukti Terkirim (Datar, menyatu dengan kartu — Khusus Verifying) -->
    <div
      v-if="isAwaitingPaymentVerification && hasAnyProof"
      class="pt-3 border-t border-gray-100 flex items-center gap-3"
    >
      <button
        v-if="orderData.paymentProofUrl"
        type="button"
        @click="isProofLightboxOpen = true"
        aria-label="Lihat bukti pembayaran yang dikirim"
        class="h-10 w-10 rounded-xl overflow-hidden border border-gray-200 bg-[#F7FAF8] shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <img
          :src="orderData.paymentProofUrl"
          alt="Bukti pembayaran"
          class="h-full w-full object-cover"
        />
      </button>
      <div
        v-else
        class="h-10 w-10 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0"
        aria-hidden="true"
      >
        <Check class="h-4 w-4 stroke-[2.5]" />
      </div>
      <div class="min-w-0 flex-1">
        <p class="text-xs font-bold text-gray-900 leading-snug">
          {{ orderData.paymentProofUrl ? 'Bukti pembayaran' : 'Bukti pembayaran tersimpan' }}
        </p>
        <p class="text-[11px] text-gray-500 tabular-nums">
          {{ submittedTimeWib ? `Terkirim ${submittedTimeWib}` : 'Sudah diterima sistem' }}
        </p>
      </div>
      <button
        v-if="orderData.paymentProofUrl"
        type="button"
        @click="isProofLightboxOpen = true"
        class="px-2.5 py-1 rounded-full text-xs font-bold text-[#0F3822] hover:bg-[#EFF5F1] transition-colors cursor-pointer shrink-0"
      >
        Lihat
      </button>
    </div>

    <!-- Aksi Sekunder (Khusus Menunggu Verifikasi) -->
    <div
      v-if="isAwaitingPaymentVerification && (canReuploadProof || whatsappCashierUrl)"
      class="flex items-center gap-2 pt-0.5"
    >
      <button
        v-if="canReuploadProof"
        type="button"
        @click="emit('reuploadProof')"
        class="flex-1 h-10 px-3 rounded-full bg-[#F7FAF8] border border-gray-200 text-gray-800 text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap hover:bg-[#EFF5F1] active:scale-[0.98] transition-[background-color,transform] cursor-pointer"
      >
        <Upload class="h-3.5 w-3.5 text-[#0F3822] shrink-0" />
        <span>{{ hasAnyProof ? 'Ganti Bukti' : 'Lampirkan Bukti' }}</span>
      </button>

      <a
        v-if="whatsappCashierUrl"
        :href="whatsappCashierUrl"
        target="_blank"
        rel="noopener noreferrer"
        class="flex-1 h-10 px-3 rounded-full bg-[#E5ECE7] text-[#0F3822] text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#D5E3D8] active:scale-[0.98] transition-[background-color,transform]"
      >
        <MessageCircle class="h-3.5 w-3.5" />
        <span>Chat Kasir</span>
      </a>
    </div>

    <!-- Aksi Pesan Lagi (Khusus Batal / Kedaluwarsa) -->
    <div v-if="isCancelled" class="flex items-center gap-2">
      <a
        v-if="cancelledRefundInfo?.showCashierChat && whatsappCashierUrl"
        :href="whatsappCashierUrl"
        target="_blank"
        rel="noopener noreferrer"
        class="flex-1 h-11 px-3 rounded-full bg-[#E5ECE7] text-[#0F3822] text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#D5E3D8] active:scale-[0.98] transition-[background-color,transform]"
      >
        <MessageCircle class="h-3.5 w-3.5" />
        <span>Chat Kasir</span>
      </a>

      <button
        type="button"
        @click="emit('reorderCancelled')"
        class="flex-1 h-11 rounded-full bg-[#0F3822] text-white text-xs font-extrabold flex items-center justify-center gap-2 hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,transform] cursor-pointer shadow-2xs"
      >
        <ShoppingBag class="h-3.5 w-3.5 stroke-[2.2]" />
        <span>Pesan Lagi</span>
      </button>
    </div>

    <!-- Tiket Ambil (Opsi 1 — Verifikasi Kasir Saat Pickup Ready) -->
    <div
      v-if="showPickupTicket"
      class="rounded-2xl bg-[#F2F7F4] border border-[#0F3822]/20 p-4 text-center space-y-1.5"
    >
      <span class="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#0F3822]/80">
        <span class="h-1.5 w-1.5 rounded-full bg-emerald-600 animate-pulse" />
        <span>Kode Ambil Pesanan</span>
      </span>
      <p class="font-mono text-2xl font-black tracking-[0.18em] text-[#0F3822] tabular-nums">
        {{ pickupCode }}
      </p>
      <p class="text-xs font-bold text-gray-900">
        {{ orderData.customerName || 'Pelanggan' }} • {{ orderData.items?.length || 0 }} menu
      </p>
      <p class="text-[11px] text-gray-600 leading-relaxed">
        Tunjukkan kode ini ke kasir untuk mengambil pesananmu.
      </p>
    </div>

    <!-- Stepper Timeline 4-Langkah (GPU-Only + Radar Pulse + Shimmer Menuju Tahap Berikutnya) -->
    <div v-if="showStepper" class="relative pt-2 pb-1 px-1 border-t border-gray-100">
      <div class="relative py-1">
        <!-- Garis Rel Dasar & Progress (Sejajar tengah dengan 4 kolom grid-cols-4) -->
        <div class="absolute top-5 left-[12.5%] right-[12.5%] h-0.5 bg-gray-200 z-0 overflow-hidden rounded-full">
          <div
            class="h-full w-full bg-[#0F3822] origin-left transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
            :style="{ transform: `scaleX(${Math.max(0, Math.min(1, orderStepper.progressPercent / 100))})` }"
          />
          <div
            v-if="activeSegmentStyle"
            class="absolute inset-y-0 overflow-hidden"
            :style="activeSegmentStyle"
          >
            <div class="h-full w-1/2 bg-gradient-to-r from-transparent via-[#0F3822]/45 to-transparent v2-line-shimmer" />
          </div>
        </div>

        <div class="relative z-10 grid grid-cols-4 gap-1">
          <div
            v-for="item in timelineSteps"
            :key="item.step"
            class="flex flex-col items-center text-center"
          >
            <div class="relative h-8 w-8 flex items-center justify-center">
              <span
                v-if="item.isCurrent && !isCompleted"
                aria-hidden="true"
                class="absolute inset-0 rounded-full bg-[#0F3822] v2-radar-pulse"
              />
              <div
                class="relative h-8 w-8 rounded-full flex items-center justify-center transition-colors duration-300"
                :class="item.isDone
                  ? 'bg-[#0F3822] text-white'
                  : item.isCurrent
                    ? 'bg-[#0F3822] text-white ring-4 ring-[#D5E3D8]'
                    : 'bg-gray-100 text-gray-400 border border-gray-200'"
              >
                <component :is="item.icon" class="h-3.5 w-3.5 stroke-[2.2]" />
              </div>
            </div>
            <span
              class="text-[10px] mt-1.5 tracking-tight"
              :class="item.isDone || item.isCurrent ? 'font-bold text-[#0F3822]' : 'font-medium text-gray-400'"
            >
              {{ item.label }}
            </span>
          </div>
        </div>
      </div>

      <!-- Tombol Simulasi Animasi Tahap (DEV Preview Only) -->
      <div v-if="isDevPreview" class="pt-3 flex justify-center">
        <button
          type="button"
          @click="emit('simulateNext')"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F2F7F4] border border-[#D5E3D8] text-[11px] font-bold text-[#0F3822] hover:bg-[#E4EFE8] active:scale-95 transition-[background-color,transform] cursor-pointer"
        >
          <span>{{ isCompleted ? 'Ulangi simulasi tahap' : 'Simulasikan tahap berikutnya' }}</span>
          <ArrowRight class="h-3 w-3" />
        </button>
      </div>
    </div>

    <!-- Catatan Penyelesaian -->
    <div
      v-if="isCompleted && orderData.completionNotes"
      class="pt-3 border-t border-gray-100 text-xs space-y-0.5"
    >
      <span class="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
        Catatan Penerimaan
      </span>
      <p class="font-semibold text-gray-800 leading-snug">
        {{ orderData.completionNotes }}
      </p>
    </div>

    <!-- Pembaruan Terakhir -->
    <div
      v-if="orderData.statusHistories && orderData.statusHistories.length > 0"
      class="pt-3 border-t border-gray-100 text-xs space-y-0.5"
    >
      <p
        v-if="
          !isAwaitingPaymentVerification &&
          !(
            isCompleted &&
            orderData.completionNotes &&
            String(orderData.statusHistories[0].note || '')
              .trim()
              .toLowerCase() === String(orderData.completionNotes).trim().toLowerCase()
          )
        "
        class="font-semibold text-gray-800 leading-snug"
      >
        {{ orderData.statusHistories[0].note || 'Pesanan sedang diproses' }}
      </p>
      <p class="text-[11px] text-gray-500">
        Diperbarui {{ safeFormatDateWib(orderData.statusHistories[0].createdAt) }}
      </p>
    </div>

    <!-- Lightbox Preview Bukti Pembayaran -->
    <Teleport to="body">
      <Transition name="v2-modal">
        <div
          v-if="isProofLightboxOpen && orderData.paymentProofUrl"
          role="dialog"
          aria-modal="true"
          aria-label="Preview bukti pembayaran"
          class="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          @click.self="isProofLightboxOpen = false"
        >
          <div class="v2-modal-panel w-full max-w-sm rounded-3xl bg-white p-4 shadow-xl space-y-3">
            <div class="flex items-center justify-between gap-2">
              <p class="text-xs font-black text-gray-900">Bukti Pembayaran</p>
              <button
                type="button"
                aria-label="Tutup preview bukti"
                @click="isProofLightboxOpen = false"
                class="h-8 w-8 rounded-full bg-gray-100 text-gray-700 flex items-center justify-center hover:bg-gray-200 cursor-pointer"
              >
                <X class="h-4 w-4 stroke-[2.2]" />
              </button>
            </div>
            <img
              :src="orderData.paymentProofUrl"
              alt="Bukti pembayaran ukuran penuh"
              class="w-full max-h-[65vh] object-contain rounded-2xl border border-gray-200 bg-[#F7FAF8]"
            />
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
