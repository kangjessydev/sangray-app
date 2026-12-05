<script setup lang="ts">
import {
  AlertCircle,
  ArrowRight,
  Banknote,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  FileText,
  Flag,
  MapPin,
  Navigation,
  Phone,
} from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import {
  formatDeliveryTiming,
  formatElapsedTime,
  getAdminPaymentMethodText,
  getElapsedTimeBadgeClass,
  getInitials,
  getItemCustomizationText,
  getPaymentStatusLabel,
  parseDeliveryAddress,
  parseOrderNoteAndCod,
} from '@/utils/adminOrderHelpers';
import { formatDistanceKm, needsCodCollection } from '@/composables/useCourierDashboard';

defineProps<{
  order: any;
  isItemsExpanded: boolean;
  isActionLoading: boolean;
}>();

const emit = defineEmits<{
  copyText: [text: string | undefined, label: string];
  openMaps: [order: any];
  toggleExpandItems: [orderId: string];
  triggerWa: [order: any];
  callCustomer: [phone?: string];
  startDelivery: [orderId: string];
  triggerComplete: [order: any];
}>();
</script>

<template>
  <article
    class="rounded-3xl bg-white border border-gray-200/80 border-l-4 p-4 shadow-sm space-y-3"
    :class="order.status === 'delivering' ? 'border-l-amber-500' : 'border-l-[#0F3822]'"
  >
    <!-- Header Kartu -->
    <div class="flex items-center justify-between gap-2">
      <div class="flex items-center gap-2 min-w-0">
        <span class="font-mono text-xs font-semibold text-gray-500 whitespace-nowrap truncate">
          {{ order.orderNumber }}
        </span>
        <span
          class="px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0"
          :class="order.status === 'delivering'
            ? 'bg-amber-50 text-amber-800 border border-amber-200/80'
            : 'bg-emerald-50 text-[#0F3822] border border-emerald-200/80'"
        >
          {{ order.status === 'delivering' ? 'Sedang Diantar' : 'Siap Diantar' }}
        </span>
      </div>

      <span
        class="px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 tabular-nums"
        :class="order.status === 'ready'
          ? 'bg-emerald-50 text-[#0F3822]'
          : getElapsedTimeBadgeClass(order.createdAt)"
      >
        {{ order.status === 'ready' ? 'Siap di Dapur' : formatElapsedTime(order.createdAt) }}
      </span>
    </div>

    <span
      v-if="order.deliveryTimingType === 'scheduled' && (order.deliverySlotStart || order.scheduledAt)"
      class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-[10px] font-bold text-indigo-800"
    >
      <Clock class="h-3 w-3" />
      <span>Terjadwal: {{ formatDeliveryTiming(order) }}</span>
    </span>

    <!-- Pelanggan & Jarak -->
    <div class="flex items-center justify-between gap-2 pt-0.5">
      <div class="flex items-center gap-2.5 min-w-0">
        <div
          class="h-10 w-10 rounded-full font-black text-xs flex items-center justify-center shrink-0"
          :class="order.status === 'delivering'
            ? 'bg-amber-50 text-amber-800'
            : 'bg-[#EAF2EC] text-[#0F3822]'"
        >
          {{ getInitials(order.customerName) }}
        </div>
        <div class="min-w-0">
          <h3 class="text-sm font-black text-gray-900 truncate">{{ order.customerName }}</h3>
          <button
            v-if="order.customerPhone"
            type="button"
            aria-label="Salin nomor HP pelanggan"
            @click="emit('copyText', order.customerPhone, 'Nomor HP')"
            class="min-h-9 py-1 -my-1 px-1.5 -ml-1.5 rounded-lg text-xs font-medium text-gray-600 hover:text-[#0F3822] hover:bg-emerald-50/70 flex items-center gap-1.5 cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            <span>{{ order.customerPhone }}</span>
            <Copy class="h-3.5 w-3.5 text-gray-500" aria-hidden="true" />
          </button>
        </div>
      </div>

      <span
        v-if="formatDistanceKm(order.straightLineDistanceM)"
        class="px-2.5 py-1 rounded-full text-xs font-bold shrink-0 tabular-nums"
        :class="order.status === 'delivering'
          ? 'bg-amber-50 text-amber-900 border border-amber-200/70'
          : 'bg-[#F3F7F4] text-[#0F3822] border border-emerald-200/70'"
      >
        {{ formatDistanceKm(order.straightLineDistanceM) }}
      </span>
    </div>

    <!-- Kotak Alamat + Patokan + Catatan -->
    <div class="rounded-2xl bg-[#F7FAF8] border border-gray-200/70 p-3 space-y-2.5">
      <div class="flex items-start justify-between gap-2">
        <button
          type="button"
          @click="emit('copyText', parseDeliveryAddress(order.deliveryAddress).address, 'Alamat')"
          class="flex-1 text-left flex items-start gap-2 text-xs text-gray-800 hover:text-gray-950 cursor-pointer min-w-0"
        >
          <MapPin class="h-4 w-4 text-[#0F3822] shrink-0 mt-0.5" />
          <span class="leading-relaxed font-medium">{{ parseDeliveryAddress(order.deliveryAddress).address }}</span>
        </button>

        <button
          type="button"
          @click="emit('openMaps', order)"
          class="min-h-10 px-3 rounded-xl bg-white border border-gray-200 text-gray-800 text-xs font-bold flex items-center gap-1.5 hover:bg-gray-50 active:scale-95 transition cursor-pointer shrink-0 shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        >
          <Navigation class="h-3.5 w-3.5 text-[#0F3822]" aria-hidden="true" />
          <span>Maps</span>
        </button>
      </div>

      <div class="flex items-start gap-2 text-xs text-gray-700">
        <Flag class="h-3.5 w-3.5 text-[#0F3822] shrink-0 mt-0.5" />
        <p class="leading-snug">
          <strong class="font-bold text-gray-900">Patokan:</strong>{{ ' ' }}
          <span v-if="order.deliveryLandmark || parseDeliveryAddress(order.deliveryAddress).landmark">
            {{ order.deliveryLandmark || parseDeliveryAddress(order.deliveryAddress).landmark }}
          </span>
          <span v-else class="text-gray-600 italic">Belum dicantumkan</span>
        </p>
      </div>

      <div
        v-if="parseOrderNoteAndCod(order.customerNote, order.totalAmount).cleanNote"
        class="flex items-start gap-2 text-xs text-gray-600 pt-2.5 border-t border-gray-200/70"
      >
        <FileText class="h-3.5 w-3.5 text-gray-400 shrink-0 mt-0.5" />
        <p class="leading-snug">
          <strong class="font-bold text-gray-800">Catatan:</strong>
          {{ parseOrderNoteAndCod(order.customerNote, order.totalAmount).cleanNote }}
        </p>
      </div>
    </div>

    <!-- Kotak Daftar Item (Tanpa Ikon Kiri, Tanpa Harga, Subteks Addon & Smooth Expand) -->
    <div class="rounded-2xl bg-[#F7FAF8] border border-gray-200/70 px-3.5 py-3">
      <div class="space-y-2">
        <div
          v-for="(item, idx) in (order.items || []).slice(0, 2)"
          :key="item.id || idx"
          class="flex items-baseline gap-2.5 text-xs text-gray-800"
        >
          <span class="font-bold text-[#0F3822] tabular-nums shrink-0 min-w-[20px]">
            {{ item.quantity }}x
          </span>
          <div class="min-w-0 leading-snug">
            <span class="font-medium text-gray-900">{{ item.productNameSnapshot }}</span>
            <p
              v-if="getItemCustomizationText(item)"
              class="text-[11px] text-gray-600 mt-0.5 leading-tight"
            >
              {{ getItemCustomizationText(item) }}
            </p>
          </div>
        </div>
      </div>

      <!-- Smooth Accordion untuk item ke-3 dst -->
      <div
        v-if="(order.items?.length || 0) > 2"
        class="grid transition-[grid-template-rows,opacity] duration-200 ease-out"
        :class="isItemsExpanded ? 'grid-rows-[1fr] opacity-100 mt-2' : 'grid-rows-[0fr] opacity-0'"
      >
        <div class="overflow-hidden space-y-2">
          <div
            v-for="(item, idx) in (order.items || []).slice(2)"
            :key="item.id || `extra-${idx}`"
            class="flex items-baseline gap-2.5 text-xs text-gray-800"
          >
            <span class="font-bold text-[#0F3822] tabular-nums shrink-0 min-w-[20px]">
              {{ item.quantity }}x
            </span>
            <div class="min-w-0 leading-snug">
              <span class="font-medium text-gray-900">{{ item.productNameSnapshot }}</span>
              <p
                v-if="getItemCustomizationText(item)"
                class="text-[11px] text-gray-600 mt-0.5 leading-tight"
              >
                {{ getItemCustomizationText(item) }}
              </p>
            </div>
          </div>
        </div>
      </div>

      <button
        v-if="(order.items?.length || 0) > 2"
        type="button"
        :aria-expanded="isItemsExpanded"
        @click="emit('toggleExpandItems', order.id)"
        class="mt-2 inline-flex items-center gap-1 min-h-9 py-1.5 rounded-lg text-xs font-bold text-[#0F3822] hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <span>{{ isItemsExpanded ? 'Sembunyikan item' : `+${order.items.length - 2} item lainnya` }}</span>
        <ChevronDown
          class="h-3 w-3 transition-transform duration-200"
          :class="{ 'rotate-180': isItemsExpanded }"
        />
      </button>
    </div>

    <!-- Status Pembayaran (COD Format Struk Mini vs LUNAS) -->
    <div
      v-if="needsCodCollection(order)"
      class="rounded-2xl bg-amber-50/60 border border-amber-300/80 p-3.5 space-y-2"
    >
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <Banknote class="h-4 w-4 text-[#C75A1F] shrink-0" />
          <span class="text-xs font-extrabold uppercase tracking-wide text-amber-950">Tagih Tunai (COD)</span>
        </div>
        <span class="text-base font-black text-gray-900 tabular-nums shrink-0">
          {{ formatRupiah(order.totalAmount) }}
        </span>
      </div>

      <div class="pt-2 border-t border-amber-200/70 space-y-1.5 text-xs">
        <template v-if="parseOrderNoteAndCod(order.customerNote, order.totalAmount).codPaidAmount">
          <div class="flex items-center justify-between gap-2 text-amber-950/80">
            <span>Uang Pelanggan</span>
            <span class="font-bold text-gray-900 tabular-nums">
              {{ formatRupiah(parseOrderNoteAndCod(order.customerNote, order.totalAmount).codPaidAmount!) }}
            </span>
          </div>
          <div class="flex items-center justify-between gap-2">
            <span class="font-semibold text-amber-950">Siapkan Kembalian</span>
            <span
              v-if="parseOrderNoteAndCod(order.customerNote, order.totalAmount).codChangeAmount > 0"
              class="px-2 py-0.5 rounded-md bg-[#0F3822] text-white font-bold tabular-nums"
            >
              {{ formatRupiah(parseOrderNoteAndCod(order.customerNote, order.totalAmount).codChangeAmount) }}
            </span>
            <span
              v-else
              class="px-2 py-0.5 rounded-md bg-emerald-100 text-[#0F3822] font-bold"
            >
              Uang Pas
            </span>
          </div>
        </template>

        <div
          v-else-if="parseOrderNoteAndCod(order.customerNote, order.totalAmount).isExactCash"
          class="flex items-center justify-between gap-2"
        >
          <span class="text-amber-950/80">Uang Pelanggan</span>
          <span class="px-2 py-0.5 rounded-md bg-emerald-100 text-[#0F3822] font-bold">Uang Pas</span>
        </div>

        <div v-else class="flex items-center justify-between gap-2 text-amber-950/75">
          <span>Pecahan Uang</span>
          <span class="font-medium italic">Belum dicatat</span>
        </div>
      </div>
    </div>

    <div
      v-else-if="order.paymentStatus === 'paid'"
      class="rounded-2xl bg-emerald-50/75 border border-emerald-200/80 p-3 flex items-center gap-2.5"
    >
      <div class="h-8 w-8 rounded-full bg-[#0F3822] text-white flex items-center justify-center shrink-0">
        <Check class="h-4 w-4" />
      </div>
      <div class="min-w-0">
        <p class="text-xs font-extrabold text-[#0F3822] truncate tabular-nums">
          LUNAS • {{ getAdminPaymentMethodText(order.paymentMethodCodeSnapshot) }} ({{ formatRupiah(order.totalAmount) }})
        </p>
        <p class="text-[11px] text-emerald-900/75 leading-snug">
          Pembayaran sudah terverifikasi kasir — langsung serahkan ke penerima
        </p>
      </div>
    </div>

    <div
      v-else
      class="rounded-2xl bg-rose-50/75 border border-rose-200/80 p-3 flex items-center gap-2.5"
    >
      <div class="h-8 w-8 rounded-full bg-rose-600 text-white flex items-center justify-center shrink-0">
        <AlertCircle class="h-4 w-4" />
      </div>
      <div class="min-w-0">
        <p class="text-xs font-extrabold text-rose-800 truncate tabular-nums">
          {{ getPaymentStatusLabel(order.paymentStatus, order.paymentMethodCodeSnapshot) }} • {{ getAdminPaymentMethodText(order.paymentMethodCodeSnapshot) }} ({{ formatRupiah(order.totalAmount) }})
        </p>
        <p class="text-[11px] text-rose-700 leading-snug">
          Belum Terverifikasi Kasir — konfirmasi ke kasir sebelum serah terima
        </p>
      </div>
    </div>

    <!-- Baris Aksi 1 Baris: Target Outdoor h-12 (48px) -->
    <div class="flex items-center gap-2 pt-0.5">
      <button
        type="button"
        @click="emit('triggerWa', order)"
        aria-label="WhatsApp pelanggan"
        class="h-12 w-12 rounded-full border border-emerald-200 bg-emerald-50 text-[#25D366] flex items-center justify-center hover:bg-emerald-100 active:scale-95 transition cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <svg viewBox="0 0 24 24" class="h-5 w-5 fill-current" aria-hidden="true">
          <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.82 14.12c-.25.7-1.44 1.34-2 1.42-.52.08-1.18.11-1.9-.12-.44-.14-1-.33-1.72-.64-3.03-1.31-5-4.35-5.15-4.55-.15-.2-1.23-1.64-1.23-3.13 0-1.49.78-2.22 1.06-2.52.28-.3.61-.38.81-.38.2 0 .41.01.59.01.19 0 .44-.07.69.53.25.61.86 2.1.94 2.25.08.15.13.33.03.53-.1.2-.15.33-.3.5-.15.17-.32.38-.45.51-.15.15-.31.31-.13.62.18.3.79 1.31 1.7 2.12 1.17 1.04 2.15 1.36 2.46 1.51.3.15.48.13.66-.08.18-.2.76-.88.96-1.18.2-.3.4-.25.67-.15.28.1 1.75.83 2.05.98.3.15.5.23.57.35.08.13.08.73-.17 1.43z" />
        </svg>
      </button>

      <button
        type="button"
        @click="emit('callCustomer', order.customerPhone)"
        aria-label="Telepon pelanggan"
        class="h-12 w-12 rounded-full border border-gray-200 bg-white text-gray-700 flex items-center justify-center hover:bg-gray-50 active:scale-95 transition cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <Phone class="h-5 w-5" aria-hidden="true" />
      </button>

      <button
        v-if="order.status === 'ready'"
        type="button"
        @click="emit('startDelivery', order.id)"
        :disabled="isActionLoading"
        class="flex-1 h-12 px-4 rounded-full bg-[#0F3822] text-white text-sm font-extrabold flex items-center justify-center gap-1.5 shadow-sm hover:bg-[#18492E] active:scale-[0.98] transition cursor-pointer disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F3822]"
      >
        <span>{{ isActionLoading ? 'Memproses...' : 'Mulai Antar' }}</span>
        <ArrowRight class="h-4 w-4 shrink-0" aria-hidden="true" />
      </button>

      <button
        v-else-if="order.status === 'delivering'"
        type="button"
        @click="emit('triggerComplete', order)"
        :disabled="isActionLoading"
        class="flex-1 h-12 px-4 rounded-full bg-[#C75A1F] text-white text-sm font-extrabold flex items-center justify-center gap-1.5 shadow-sm hover:bg-[#B34D16] active:scale-[0.98] transition cursor-pointer disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#C75A1F]"
      >
        <CheckCircle2 class="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Selesai</span>
      </button>
    </div>
  </article>
</template>
