<script setup lang="ts">
import { computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import {
  DrawerRoot,
  DrawerPortal,
  DrawerOverlay,
  DrawerContent,
  DrawerTitle,
  DrawerDescription,
} from 'vaul-vue';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  Store,
  X,
  XCircle,
} from 'lucide-vue-next';
import {
  evaluateStoreLiveStatus,
  formatTimeDot,
  loadBusinessProfile,
  loadStoreOperations,
  type BusinessProfileSettings,
  type StoreLiveStatus,
  type StoreOperationsSettings,
} from '@/utils/operationalStorage';

const props = defineProps<{
  open: boolean;
  storeOps?: StoreOperationsSettings;
  businessProfile?: BusinessProfileSettings;
  liveStatus?: StoreLiveStatus;
}>();

const emit = defineEmits<{
  (e: 'update:open', val: boolean): void;
}>();

const resolvedStoreOps = computed<StoreOperationsSettings>(
  () => props.storeOps ?? loadStoreOperations(),
);
const resolvedProfile = computed<BusinessProfileSettings>(
  () => props.businessProfile ?? loadBusinessProfile(),
);
const resolvedLiveStatus = computed<StoreLiveStatus>(
  () => props.liveStatus ?? evaluateStoreLiveStatus(resolvedStoreOps.value),
);

const safeMapsUrl = computed<string>(() => {
  const raw = resolvedProfile.value.mapsUrl?.trim() ?? '';
  return /^https?:\/\//i.test(raw) ? raw : '';
});

// Urutan Senin (1) .. Sabtu (6) .. Minggu (0)
const orderedWeeklySchedule = computed(() => {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const byDay = new Map(resolvedStoreOps.value.weeklySchedule.map((item) => [item.day, item]));
  return order
    .map((day) => byDay.get(day))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
});

const statusBadgeClass = computed(() => {
  if (resolvedLiveStatus.value.isOpenNow) return 'bg-[#0F3822] text-white';
  if (resolvedLiveStatus.value.reason === 'temporary_closed') return 'bg-rose-600 text-white';
  return 'bg-amber-600 text-white';
});

const cardBorderClass = computed(() => {
  if (resolvedLiveStatus.value.isOpenNow) return 'border-[#0F3822] bg-[#F2F7F4]';
  if (resolvedLiveStatus.value.reason === 'temporary_closed') return 'border-rose-300 bg-rose-50/40';
  return 'border-amber-300 bg-amber-50/40';
});

const route = useRoute();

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
        class="fixed bottom-0 left-0 right-0 z-50 mx-auto max-w-md rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl flex flex-col focus:outline-none max-h-[85vh] select-none"
      >
        <!-- Drag Handle Bar -->
        <div class="w-10 h-1 bg-gray-300 rounded-full mx-auto mb-3 shrink-0 cursor-grab active:cursor-grabbing" />

        <!-- Header -->
        <div class="flex items-start justify-between pb-3 shrink-0">
          <div>
            <DrawerTitle class="text-base font-black text-gray-900 tracking-tight">
              Info Outlet &amp; Jam Buka
            </DrawerTitle>
            <DrawerDescription class="text-xs text-gray-500 mt-0.5">
              Lokasi layanan, status real-time &amp; jadwal operasional
            </DrawerDescription>
          </div>
          <button
            type="button"
            @click="emit('update:open', false)"
            class="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 hover:bg-gray-200 active:scale-90 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            aria-label="Tutup Info Outlet"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <!-- Body Content -->
        <div class="overflow-y-auto overscroll-contain no-scrollbar py-1.5 px-1.5 -mx-1.5 space-y-3 flex-1">
          <!-- Banner Alasan Tutup Sementara (bila !storeOps.isOpen) -->
          <div
            v-if="!resolvedStoreOps.isOpen"
            role="status"
            class="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-3 flex items-start gap-2.5 text-rose-800"
          >
            <AlertTriangle class="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
            <div class="min-w-0">
              <p class="text-xs font-extrabold leading-snug">Outlet Sedang Tutup Sementara</p>
              <p class="text-[11px] text-rose-700 leading-relaxed mt-0.5">
                {{ resolvedStoreOps.closedNote || 'Pemesanan sementara dihentikan oleh kasir. Silakan cek kembali beberapa saat lagi.' }}
              </p>
            </div>
          </div>

          <!-- Kartu Outlet Utama -->
          <div
            class="rounded-2xl border-2 p-4 shadow-2xs space-y-3"
            :class="cardBorderClass"
          >
            <!-- Baris 1: Nama Outlet & Badge Status Real-Time -->
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <h3 class="text-sm font-black text-gray-900 leading-snug">
                  {{ resolvedProfile.storeName }}
                </h3>
                <span
                  v-if="resolvedProfile.branchName"
                  class="text-[11px] font-bold text-[#0F3822] mt-0.5 block"
                >
                  {{ resolvedProfile.branchName }}
                </span>
                <span
                  v-if="resolvedProfile.tagline"
                  class="text-[11px] text-gray-500 block mt-0.5"
                >
                  {{ resolvedProfile.tagline }}
                </span>
              </div>

              <span
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0"
                :class="statusBadgeClass"
              >
                <CheckCircle2 v-if="resolvedLiveStatus.isOpenNow" class="h-3 w-3" />
                <XCircle v-else class="h-3 w-3" />
                <span>{{ resolvedLiveStatus.badgeLabel }}</span>
              </span>
            </div>

            <!-- Baris 2: Alamat Lengkap Full-Width -->
            <div v-if="resolvedProfile.outletAddress" class="flex items-start gap-2 text-xs text-gray-700 leading-relaxed">
              <MapPin class="h-4 w-4 text-[#0F3822] shrink-0 mt-0.5" />
              <p>{{ resolvedProfile.outletAddress }}</p>
            </div>

            <!-- Baris 3: Status Hari Ini & Aksi Buka Maps -->
            <div class="pt-2.5 border-t border-black/10 flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 text-[11px] font-semibold text-gray-700 tabular-nums min-w-0">
                <Clock class="h-3.5 w-3.5 text-[#0F3822] shrink-0" />
                <span class="truncate">
                  <template v-if="resolvedLiveStatus.todaySchedule?.isOpen">
                    Hari ini {{ resolvedLiveStatus.todayHoursDot }} WIB
                  </template>
                  <template v-else>
                    Hari ini Libur
                  </template>
                </span>
              </div>

              <a
                v-if="safeMapsUrl"
                :href="safeMapsUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="h-8 px-3 rounded-xl bg-white border border-[#C6D8CC] text-[#0F3822] text-[11px] font-bold flex items-center gap-1.5 hover:bg-[#E8EFEA] active:scale-95 transition-transform cursor-pointer shadow-2xs shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
              >
                <span>Buka Maps</span>
                <ExternalLink class="h-3 w-3" />
              </a>
            </div>
          </div>

          <!-- Jadwal Operasional 7 Hari (Senin–Minggu) -->
          <section
            aria-labelledby="outlet-weekly-schedule-heading"
            class="rounded-2xl border border-gray-200/80 bg-white p-3.5 space-y-2"
          >
            <div class="flex items-center justify-between gap-2 pb-1 border-b border-gray-100">
              <div class="flex items-center gap-1.5">
                <CalendarDays class="h-3.5 w-3.5 text-[#0F3822]" />
                <h4 id="outlet-weekly-schedule-heading" class="text-xs font-extrabold text-gray-900">
                  Jadwal Buka 7 Hari
                </h4>
              </div>
              <span class="text-[10px] font-semibold text-gray-400">WIB</span>
            </div>

            <ul class="space-y-1">
              <li
                v-for="item in orderedWeeklySchedule"
                :key="item.day"
                class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-xs"
                :class="item.day === resolvedLiveStatus.todayDay
                  ? 'bg-[#F2F7F4] text-[#0F3822] font-bold ring-1 ring-[#0F3822]/15'
                  : 'text-gray-700'"
              >
                <div class="flex items-center gap-1.5 min-w-0">
                  <span>{{ item.label }}</span>
                  <span
                    v-if="item.day === resolvedLiveStatus.todayDay"
                    class="px-1.5 py-0.5 rounded-md bg-[#0F3822] text-white text-[9px] font-bold uppercase tracking-wide"
                  >
                    Hari ini
                  </span>
                </div>

                <span
                  v-if="item.isOpen"
                  class="tabular-nums text-[11px]"
                  :class="item.day === resolvedLiveStatus.todayDay ? 'text-[#0F3822] font-extrabold' : 'text-gray-600 font-semibold'"
                >
                  {{ formatTimeDot(item.openTime) }} – {{ formatTimeDot(item.closeTime) }}
                </span>
                <span
                  v-else
                  class="px-2 py-0.5 rounded-full bg-rose-50 text-rose-600 text-[10px] font-bold"
                >
                  Tutup
                </span>
              </li>
            </ul>
          </section>

          <!-- Info Halus Multi-Cabang Segera Hadir -->
          <div class="rounded-2xl border border-dashed border-gray-200 bg-gray-50/80 px-3.5 py-3 flex items-center gap-2.5 text-gray-500">
            <div class="h-8 w-8 rounded-xl bg-white border border-gray-200/80 flex items-center justify-center shrink-0 text-gray-400">
              <Store class="h-4 w-4" />
            </div>
            <p class="text-[11px] font-medium leading-snug">
              Cabang Bandung Raya lainnya segera hadir untuk pengalaman ngopi lebih dekat.
            </p>
          </div>
        </div>

        <!-- Tombol Tutup Bawah -->
        <div class="pt-3 shrink-0">
          <button
            type="button"
            @click="emit('update:open', false)"
            class="w-full py-3 rounded-2xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold transition-colors active:scale-[0.99] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            Tutup
          </button>
        </div>
      </DrawerContent>
    </DrawerPortal>
  </DrawerRoot>
</template>
