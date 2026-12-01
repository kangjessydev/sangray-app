<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { HelpCircle } from 'lucide-vue-next';
import BottomSheet from '@/components/BottomSheet.vue';

export interface ServerDeliverySlotItem {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  timeWindowLabel: string;
  isAvailable: boolean;
  unavailableReason: string | null;
}

export interface ServerDeliverySlotDay {
  dateKey: string;
  label: string;
  formattedDate: string;
  isToday: boolean;
  isClosed: boolean;
  closedReason: string | null;
  slots: ServerDeliverySlotItem[];
}

const props = defineProps<{
  open: boolean;
  timingMode: 'asap' | 'scheduled';
  allowAsap?: boolean;
  allowScheduled?: boolean;
  asapUnavailableReason?: string | null;
  deliveryDays: ServerDeliverySlotDay[];
  selectedDateKey: string;
  selectedSlotId: string;
}>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'update:timingMode', value: 'asap' | 'scheduled'): void;
  (e: 'update:selectedDateKey', value: string): void;
  (e: 'update:selectedSlotId', value: string): void;
}>();

const canSelectAsap = computed(() => props.allowAsap !== false);
const canSelectScheduled = computed(() => props.allowScheduled !== false);
const openTooltipDateKey = ref<string | null>(null);

const draftMode = ref<'asap' | 'scheduled'>(props.timingMode);
const draftDateKey = ref<string>(props.selectedDateKey);
const draftSlotId = ref<string>(props.selectedSlotId);

function isDayUnavailable(day: ServerDeliverySlotDay): boolean {
  return day.isClosed || !day.slots.some((s) => s.isAvailable);
}

function getDayUnavailableReason(day: ServerDeliverySlotDay): string {
  if (day.isClosed) {
    return day.closedReason || `Kafe libur pada ${day.label.toLowerCase()}.`;
  }
  const slotReason = day.slots.find((s) => s.unavailableReason)?.unavailableReason;
  if (day.isToday) {
    return 'Semua jadwal pengiriman hari ini sudah lewat. Pilih hari lain yang tersedia.';
  }
  return slotReason || 'Semua jadwal pengiriman pada hari ini tidak tersedia.';
}

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) {
      openTooltipDateKey.value = null;
      return;
    }
    draftMode.value =
      props.timingMode === 'asap' && !canSelectAsap.value && canSelectScheduled.value
        ? 'scheduled'
        : props.timingMode;
    draftDateKey.value = props.selectedDateKey;
    draftSlotId.value = props.selectedSlotId;

    const current = props.deliveryDays.find((d) => d.dateKey === draftDateKey.value);
    if (!current || isDayUnavailable(current)) {
      const firstOpen = props.deliveryDays.find((d) => !isDayUnavailable(d));
      if (firstOpen) {
        draftDateKey.value = firstOpen.dateKey;
        const firstSlot = firstOpen.slots.find((s) => s.isAvailable);
        draftSlotId.value = firstSlot?.id ?? '';
      }
    } else if (!current.slots.some((s) => s.id === draftSlotId.value && s.isAvailable)) {
      const firstSlot = current.slots.find((s) => s.isAvailable);
      draftSlotId.value = firstSlot?.id ?? '';
    }
  },
  { immediate: true },
);

const activeDay = computed<ServerDeliverySlotDay | null>(() => {
  const matched = props.deliveryDays.find((d) => d.dateKey === draftDateKey.value);
  if (matched && !isDayUnavailable(matched)) {
    return matched;
  }
  return props.deliveryDays.find((d) => !isDayUnavailable(d)) ?? null;
});

function selectAsap() {
  if (!canSelectAsap.value) return;
  openTooltipDateKey.value = null;
  draftMode.value = 'asap';
}

function onDayCardClick(day: ServerDeliverySlotDay) {
  if (isDayUnavailable(day)) {
    openTooltipDateKey.value =
      openTooltipDateKey.value === day.dateKey ? null : day.dateKey;
    return;
  }
  openTooltipDateKey.value = null;
  draftDateKey.value = day.dateKey;
  const firstAvailable = day.slots.find((s) => s.isAvailable);
  draftSlotId.value = firstAvailable?.id ?? '';
}

function selectSlot(slot: ServerDeliverySlotItem) {
  if (!slot.isAvailable) return;
  openTooltipDateKey.value = null;
  draftSlotId.value = slot.id;
  draftMode.value = 'scheduled';
}

function handleConfirm() {
  if (draftMode.value === 'asap') {
    if (!canSelectAsap.value) return;
    emit('update:timingMode', 'asap');
    emit('update:open', false);
    return;
  }
  if (!canSelectScheduled.value || !draftSlotId.value) return;
  emit('update:selectedDateKey', draftDateKey.value);
  emit('update:selectedSlotId', draftSlotId.value);
  emit('update:timingMode', 'scheduled');
  emit('update:open', false);
}
</script>

<template>
  <BottomSheet
    :open="open"
    title="Waktu Pemenuhan"
    :show-close-button="true"
    close-label="Tutup"
    @update:open="emit('update:open', $event)"
  >
    <div class="space-y-4" @click="openTooltipDateKey = null">
      <div
        role="tablist"
        aria-label="Pilih mode waktu pemenuhan"
        class="p-1 rounded-full bg-[#E5ECE7] grid grid-cols-2 gap-1"
      >
        <button
          type="button"
          role="tab"
          :aria-selected="draftMode === 'asap' && canSelectAsap"
          :disabled="!canSelectAsap"
          @click="selectAsap"
          class="h-10 rounded-full text-xs font-bold flex items-center justify-center transition-[background-color,color,box-shadow] duration-150 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          :class="draftMode === 'asap' && canSelectAsap ? 'bg-white text-[#0F3822] shadow-xs cursor-pointer' : 'text-[#0F3822]/75 hover:text-[#0F3822] cursor-pointer'"
        >
          Kirim Sekarang
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="draftMode === 'scheduled' && canSelectScheduled"
          :disabled="!canSelectScheduled"
          @click="canSelectScheduled && (draftMode = 'scheduled')"
          class="h-10 rounded-full text-xs font-bold flex items-center justify-center transition-[background-color,color,box-shadow] duration-150 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          :class="draftMode === 'scheduled' && canSelectScheduled ? 'bg-white text-[#0F3822] shadow-xs cursor-pointer' : 'text-[#0F3822]/75 hover:text-[#0F3822] cursor-pointer'"
        >
          Jadwalkan Waktu
        </button>
      </div>

      <p
        v-if="!canSelectScheduled"
        class="text-[11px] font-medium text-gray-600 bg-[#F7FAF8] border border-gray-200 rounded-xl px-3 py-2.5"
      >
        Kafe saat ini hanya melayani pesanan langsung (tidak menerima pesanan terjadwal).
      </p>

      <p
        v-if="!canSelectAsap && asapUnavailableReason"
        class="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5"
      >
        {{ asapUnavailableReason }}
      </p>

      <div
        v-if="draftMode === 'asap' && canSelectAsap"
        class="rounded-xl bg-[#F7FAF8] border border-[#E2ECE5] px-3.5 py-3 text-xs text-gray-700 leading-relaxed"
      >
        Pesanan langsung disiapkan dapur begitu dikonfirmasi.
      </div>

      <div v-if="draftMode === 'scheduled'" class="space-y-3.5">
        <div v-if="deliveryDays.length > 0" class="space-y-1.5">
          <p class="text-[11px] font-bold text-gray-500">Pilih Tanggal</p>
          <div
            class="grid gap-2"
            :class="deliveryDays.length >= 3 ? 'grid-cols-3' : 'grid-cols-2'"
          >
            <div
              v-for="(day, idx) in deliveryDays"
              :key="day.dateKey"
              class="relative"
            >
              <button
                type="button"
                :aria-disabled="isDayUnavailable(day)"
                :aria-expanded="isDayUnavailable(day) ? openTooltipDateKey === day.dateKey : undefined"
                @click.stop="onDayCardClick(day)"
                class="w-full py-2 px-2.5 rounded-xl border text-left transition-colors relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
                :class="
                  isDayUnavailable(day)
                    ? 'bg-gray-50 border-gray-200 text-gray-400 cursor-pointer hover:bg-gray-100/80'
                    : activeDay?.dateKey === day.dateKey
                      ? 'bg-[#EAF1EC] border-[#B9E2CC] text-[#0F3822] cursor-pointer'
                      : 'bg-white border-gray-200 text-gray-600 cursor-pointer hover:bg-[#F7FAF8]'
                "
              >
                <HelpCircle
                  v-if="isDayUnavailable(day)"
                  class="h-3.5 w-3.5 text-gray-400 absolute top-2 right-2"
                  aria-hidden="true"
                />
                <p
                  class="text-xs font-bold truncate"
                  :class="isDayUnavailable(day) ? 'pr-4' : ''"
                >
                  {{ day.label }}
                </p>
                <p class="text-[10px] font-medium opacity-80 truncate">{{ day.formattedDate }}</p>
              </button>

              <Transition
                enter-active-class="transition-[opacity,transform] duration-150 ease-out"
                enter-from-class="opacity-0 -translate-y-1 scale-95"
                enter-to-class="opacity-100 translate-y-0 scale-100"
                leave-active-class="transition-[opacity,transform] duration-100 ease-in"
                leave-from-class="opacity-100 translate-y-0 scale-100"
                leave-to-class="opacity-0 -translate-y-1 scale-95"
              >
                <div
                  v-if="isDayUnavailable(day) && openTooltipDateKey === day.dateKey"
                  role="tooltip"
                  @click.stop
                  class="absolute z-30 top-full mt-2 w-56 max-w-[calc(100vw-3rem)] rounded-xl bg-gray-900 text-white px-3 py-2 text-[11px] font-medium leading-snug shadow-lg"
                  :class="
                    idx === 0
                      ? 'left-0'
                      : idx === deliveryDays.length - 1
                        ? 'right-0'
                        : 'left-1/2 -translate-x-1/2'
                  "
                >
                  <span
                    class="absolute -top-1 h-2 w-2 rotate-45 bg-gray-900"
                    :class="
                      idx === 0
                        ? 'left-5'
                        : idx === deliveryDays.length - 1
                          ? 'right-5'
                          : 'left-1/2 -translate-x-1/2'
                    "
                    aria-hidden="true"
                  />
                  {{ getDayUnavailableReason(day) }}
                </div>
              </Transition>
            </div>
          </div>
        </div>

        <div v-if="activeDay && activeDay.slots.length > 0" class="space-y-1.5">
          <p class="text-[11px] font-bold text-gray-500">Pilih Jam</p>
          <div class="grid grid-cols-2 gap-2">
            <button
              v-for="slot in activeDay.slots"
              :key="slot.id"
              type="button"
              :disabled="!slot.isAvailable"
              @click="selectSlot(slot)"
              class="h-10 px-3 rounded-xl border text-xs font-bold tabular-nums transition-[background-color,border-color,color] duration-150 disabled:bg-gray-50 disabled:border-gray-200 disabled:text-gray-400 disabled:line-through disabled:opacity-70 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
              :class="
                draftSlotId === slot.id && slot.isAvailable
                  ? 'bg-[#EAF1EC] border-[#0F3822] text-[#0F3822] ring-1 ring-inset ring-[#0F3822] cursor-pointer'
                  : 'bg-white border-gray-200 text-gray-700 cursor-pointer hover:bg-[#F7FAF8]'
              "
            >
              {{ slot.timeWindowLabel }}
            </button>
          </div>
        </div>

        <p v-else class="text-xs font-medium text-gray-500">
          Belum ada slot jadwal yang tersedia pada hari-hari terdekat.
        </p>
      </div>

      <button
        type="button"
        :disabled="draftMode === 'asap' ? !canSelectAsap : !canSelectScheduled || !draftSlotId"
        @click="handleConfirm"
        class="w-full h-11 rounded-full bg-[#0F3822] text-white text-xs font-extrabold hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        {{ draftMode === 'asap' ? 'Gunakan Kirim Sekarang' : 'Terapkan Jadwal' }}
      </button>
    </div>
  </BottomSheet>
</template>
