<script setup lang="ts">
import {
  Bike,
  Clock,
  Copy,
  Flag,
  Map as MapIcon,
  MapPin,
  Phone,
  Store,
} from 'lucide-vue-next';
import {
  formatDeliveryTiming,
  formatElapsedTime,
  getInitials,
  getServiceBadgeLabel,
} from '@/utils/adminOrderHelpers';

defineProps<{
  order: any;
  parsedAddress: { address: string; landmark: string | null };
  googleMapsUrl: string;
}>();

const emit = defineEmits<{
  copyPhone: [phone?: string];
  openWhatsApp: [];
}>();
</script>

<template>
  <section class="bg-white rounded-3xl border border-gray-200/80 p-4 shadow-sm space-y-3">
    <div class="flex items-center justify-between gap-3">
      <div class="flex items-center gap-3 min-w-0">
        <div class="h-11 w-11 rounded-full bg-[#EAF2EC] text-[#0F3822] font-black text-xs flex items-center justify-center shrink-0">
          {{ getInitials(order.customerName) }}
        </div>
        <div class="min-w-0">
          <h2 class="text-sm font-black text-gray-900 truncate">{{ order.customerName || 'Pelanggan' }}</h2>
          <button
            v-if="order.customerPhone"
            type="button"
            @click="emit('copyPhone', order.customerPhone)"
            class="text-xs text-gray-500 hover:text-[#0F3822] inline-flex items-center gap-1 cursor-pointer tabular-nums mt-0.5"
          >
            <span>{{ order.customerPhone }}</span>
            <Copy class="h-3 w-3 text-gray-400" />
          </button>
          <p v-else class="text-xs text-gray-400">-</p>
        </div>
      </div>

      <div v-if="order.customerPhone" class="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          aria-label="WhatsApp pelanggan"
          @click="emit('openWhatsApp')"
          class="h-9 w-9 rounded-full border border-emerald-200 bg-emerald-50/50 text-emerald-600 flex items-center justify-center hover:bg-emerald-100/70 active:scale-95 transition cursor-pointer"
        >
          <svg
            viewBox="0 0 24 24"
            class="h-4 w-4"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21" />
            <path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1" />
          </svg>
        </button>

        <a
          :href="`tel:${order.customerPhone}`"
          aria-label="Telepon pelanggan"
          class="h-9 w-9 rounded-full border border-gray-200 bg-white text-gray-700 flex items-center justify-center hover:bg-gray-50 active:scale-95 transition"
        >
          <Phone class="h-4 w-4" />
        </a>
      </div>
    </div>

    <!-- Baris Pill Layanan + Jadwal + Elapsed -->
    <div class="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-gray-100">
      <span
        class="px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
        :class="order.orderType === 'delivery'
          ? 'bg-amber-50/90 text-amber-900 border border-amber-200/80'
          : 'bg-[#F3F7F4] text-[#0F3822] border border-emerald-200/80'"
      >
        <Bike v-if="order.orderType === 'delivery'" class="h-3.5 w-3.5" />
        <Store v-else class="h-3.5 w-3.5" />
        <span>{{ getServiceBadgeLabel(order) }} • {{ order.hasPreorder ? 'Pre-Order (PO)' : formatDeliveryTiming(order) }}</span>
      </span>

      <span
        v-if="!['completed', 'cancelled'].includes(order.status)"
        class="px-2.5 py-1 rounded-full bg-gray-50/80 border border-gray-200/75 text-gray-500 text-[11px] font-medium tabular-nums inline-flex items-center gap-1 whitespace-nowrap"
      >
        <Clock class="h-3 w-3 text-gray-400" />
        <span>Masuk {{ formatElapsedTime(order.createdAt) }}</span>
      </span>
    </div>

    <!-- Khusus Antar: Kotak #F7FAF8 Alamat + Patokan -->
    <div
      v-if="order.orderType === 'delivery'"
      class="rounded-2xl bg-[#F7FAF8] border border-gray-200/70 p-3 space-y-2.5 text-xs"
    >
      <div class="flex items-start justify-between gap-2.5 min-w-0">
        <div class="flex items-start gap-2 min-w-0">
          <MapPin class="h-4 w-4 text-[#0F3822] shrink-0 mt-0.5" />
          <div class="min-w-0">
            <p class="text-[13px] font-bold text-gray-900 leading-snug">
              {{ parsedAddress.address || 'Alamat tidak dicantumkan' }}
            </p>
            <p v-if="order.straightLineDistanceM" class="text-[11px] text-gray-500 mt-1 tabular-nums">
              Jarak estimasi: <span class="font-bold text-[#0F3822]">{{ (order.straightLineDistanceM / 1000).toFixed(1) }} km</span>
            </p>
          </div>
        </div>

        <a
          v-if="googleMapsUrl"
          :href="googleMapsUrl"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Buka alamat di Google Maps"
          class="rounded-xl bg-white border border-emerald-200/90 px-2.5 py-1.5 text-xs font-bold text-[#0F3822] shadow-2xs inline-flex items-center gap-1.5 shrink-0 hover:bg-emerald-50/40"
        >
          <MapIcon class="h-3.5 w-3.5" />
          <span>Maps</span>
        </a>
      </div>

      <div class="flex items-start gap-2 pt-2 border-t border-gray-200/70">
        <Flag class="h-3.5 w-3.5 text-rose-500 fill-rose-500/15 shrink-0 mt-0.5" />
        <p class="leading-snug text-gray-600 font-medium">
          <strong class="font-bold text-gray-900">Patokan:</strong>{{ ' ' }}
          <span v-if="parsedAddress.landmark">{{ parsedAddress.landmark }}</span>
          <span v-else class="text-gray-400 italic font-normal">Belum dicantumkan</span>
        </p>
      </div>
    </div>
  </section>
</template>
