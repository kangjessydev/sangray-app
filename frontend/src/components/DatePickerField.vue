<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-vue-next';
import BottomSheet from '@/components/BottomSheet.vue';
import TimePickerField from '@/components/TimePickerField.vue';

const props = withDefaults(
  defineProps<{
    modelValue: string;
    id?: string;
    title?: string;
    placeholder?: string;
    withTime?: boolean;
    defaultTime?: string;
    minValue?: string;
    nested?: boolean;
  }>(),
  {
    id: undefined,
    title: 'Pilih Tanggal',
    placeholder: 'Pilih tanggal (opsional)',
    withTime: false,
    defaultTime: '23:59',
    minValue: '',
    nested: true,
  },
);

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
}>();

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];
const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];
const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toYmd(d: Date): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  } catch {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }
}

function getWibTodayParts(): { year: number; month: number; day: number; ymd: string } {
  const ymd = toYmd(new Date());
  const [y, m, d] = ymd.split('-').map(Number);
  return {
    year: y || new Date().getFullYear(),
    month: (m || 1) - 1,
    day: d || 1,
    ymd,
  };
}

function addWibDays(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const utc = new Date(Date.UTC(y || 1970, (m || 1) - 1, (d || 1) + deltaDays));
  return `${utc.getUTCFullYear()}-${pad2(utc.getUTCMonth() + 1)}-${pad2(utc.getUTCDate())}`;
}

function getWibEndOfMonth(year: number, monthIndex0: number): string {
  const utc = new Date(Date.UTC(year, monthIndex0 + 1, 0));
  return `${utc.getUTCFullYear()}-${pad2(utc.getUTCMonth() + 1)}-${pad2(utc.getUTCDate())}`;
}

const initialWib = getWibTodayParts();
const isOpen = ref(false);
const viewYear = ref(initialWib.year);
const viewMonth = ref(initialWib.month);
const draftDatePart = ref('');
const draftTimePart = ref(props.defaultTime);
const timeInputId = `dp-time-${Math.random().toString(36).slice(2, 8)}`;

function parseParts(val: string): { date: string; time: string } {
  const trimmed = (val || '').trim();
  if (!trimmed) return { date: '', time: props.defaultTime };
  const [dPart, tPart] = trimmed.split('T');
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(dPart) ? dPart : '';
  const validTime = tPart && /^\d{2}:\d{2}/.test(tPart) ? tPart.slice(0, 5) : props.defaultTime;
  return { date: validDate, time: validTime };
}

const todayYmd = computed(() => toYmd(new Date()));

const minDatePart = computed(() => parseParts(props.minValue).date);

const displayLabel = computed(() => {
  const { date, time } = parseParts(props.modelValue);
  if (!date) return '';
  const [y, m, d] = date.split('-').map(Number);
  const monthLabel = MONTH_SHORT[(m || 1) - 1] ?? '';
  if (props.withTime) {
    return `${d} ${monthLabel} ${y}, ${time} WIB`;
  }
  return `${d} ${monthLabel} ${y}`;
});

function syncFromValue() {
  const { date, time } = parseParts(props.modelValue);
  draftDatePart.value = date;
  draftTimePart.value = time;
  if (date) {
    const [y, m] = date.split('-').map(Number);
    if (y && m) {
      viewYear.value = y;
      viewMonth.value = m - 1;
      return;
    }
  }
  const wibNow = getWibTodayParts();
  viewYear.value = wibNow.year;
  viewMonth.value = wibNow.month;
}

watch(isOpen, (open) => {
  if (open) syncFromValue();
});

const calendarCells = computed(() => {
  const firstOfMonth = new Date(viewYear.value, viewMonth.value, 1);
  // Senin = 0 .. Minggu = 6
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(viewYear.value, viewMonth.value + 1, 0).getDate();

  const cells: Array<{
    key: string;
    day: number | null;
    ymd: string;
    disabled: boolean;
  }> = [];

  for (let i = 0; i < startOffset; i += 1) {
    cells.push({ key: `empty-${i}`, day: null, ymd: '', disabled: true });
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const ymd = `${viewYear.value}-${pad2(viewMonth.value + 1)}-${pad2(day)}`;
    const disabled = Boolean(minDatePart.value && ymd < minDatePart.value);
    cells.push({ key: ymd, day, ymd, disabled });
  }

  return cells;
});

function prevMonth() {
  if (viewMonth.value === 0) {
    viewMonth.value = 11;
    viewYear.value -= 1;
  } else {
    viewMonth.value -= 1;
  }
}

function nextMonth() {
  if (viewMonth.value === 11) {
    viewMonth.value = 0;
    viewYear.value += 1;
  } else {
    viewMonth.value += 1;
  }
}

function commitValue(ymd: string, time = draftTimePart.value) {
  if (!ymd) {
    emit('update:modelValue', '');
    isOpen.value = false;
    return;
  }
  const finalVal = props.withTime ? `${ymd}T${time || props.defaultTime}` : ymd;
  emit('update:modelValue', finalVal);
  isOpen.value = false;
}

function selectDay(ymd: string) {
  draftDatePart.value = ymd;
  if (!props.withTime) {
    commitValue(ymd);
  }
}

function applyPreset(preset: 'today' | 'plus7' | 'plus30' | 'endOfMonth' | 'clear') {
  if (preset === 'clear') {
    commitValue('');
    return;
  }
  const wibNow = getWibTodayParts();
  let ymd = wibNow.ymd;
  if (preset === 'plus7') {
    ymd = addWibDays(wibNow.ymd, 7);
  } else if (preset === 'plus30') {
    ymd = addWibDays(wibNow.ymd, 30);
  } else if (preset === 'endOfMonth') {
    ymd = getWibEndOfMonth(wibNow.year, wibNow.month);
  }

  if (minDatePart.value && ymd < minDatePart.value) {
    ymd = minDatePart.value;
  }

  const [y, m] = ymd.split('-').map(Number);
  draftDatePart.value = ymd;
  if (y && m) {
    viewYear.value = y;
    viewMonth.value = m - 1;
  }
  if (!props.withTime) {
    commitValue(ymd);
  }
}

function clearDirect() {
  emit('update:modelValue', '');
}
</script>

<template>
  <div class="relative flex items-center">
    <button
      :id="id"
      type="button"
      @click="isOpen = true"
      class="w-full h-11 pl-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] hover:bg-white text-left flex items-center justify-between gap-2 transition-[background-color,border-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      :class="displayLabel ? 'pr-10' : 'pr-3.5'"
    >
      <span
        class="text-xs font-semibold truncate tabular-nums min-w-0"
        :class="[
          displayLabel ? 'text-gray-900 pr-6' : 'text-gray-400',
        ]"
      >
        {{ displayLabel || placeholder }}
      </span>
      <span class="flex items-center gap-1 shrink-0">
        <Calendar class="h-4 w-4 text-[#0F3822]" aria-hidden="true" />
      </span>
    </button>

    <button
      v-if="displayLabel"
      type="button"
      aria-label="Hapus tanggal"
      @click.stop="clearDirect"
      class="absolute right-9 h-7 w-7 rounded-full text-gray-400 hover:bg-gray-200/70 hover:text-gray-700 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
    >
      <X class="h-3.5 w-3.5" aria-hidden="true" />
    </button>

    <BottomSheet
      v-model:open="isOpen"
      :title="title"
      description="Pilih pintasan cepat atau ketuk tanggal di kalender."
      :nested="nested"
      :show-close-button="true"
      content-class="p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      <div class="space-y-4 pb-2">
        <!-- Pintasan Cepat 1-Tap (1 Baris Horizontal) -->
        <div class="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          <button
            type="button"
            @click="applyPreset('today')"
            class="h-8 px-3 rounded-full bg-[#F3F7F4] hover:bg-[#E5ECE7] text-[#0F3822] text-[11px] font-bold transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            Hari Ini
          </button>
          <button
            type="button"
            @click="applyPreset('plus7')"
            class="h-8 px-3 rounded-full bg-[#F3F7F4] hover:bg-[#E5ECE7] text-[#0F3822] text-[11px] font-bold transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            +7 Hari
          </button>
          <button
            type="button"
            @click="applyPreset('plus30')"
            class="h-8 px-3 rounded-full bg-[#F3F7F4] hover:bg-[#E5ECE7] text-[#0F3822] text-[11px] font-bold transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            +30 Hari
          </button>
          <button
            type="button"
            @click="applyPreset('endOfMonth')"
            class="h-8 px-3 rounded-full bg-[#F3F7F4] hover:bg-[#E5ECE7] text-[#0F3822] text-[11px] font-bold transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            Akhir Bulan
          </button>
          <button
            type="button"
            @click="applyPreset('clear')"
            class="h-8 px-3 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 text-[11px] font-bold transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            Tanpa Batas
          </button>
        </div>

        <!-- Header Bulan & Navigasi -->
        <div class="flex items-center justify-between px-1">
          <button
            type="button"
            aria-label="Bulan sebelumnya"
            @click="prevMonth"
            class="h-9 w-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            <ChevronLeft class="h-4 w-4" aria-hidden="true" />
          </button>
          <p class="text-sm font-black text-gray-900 tabular-nums">
            {{ MONTH_NAMES[viewMonth] }} {{ viewYear }}
          </p>
          <button
            type="button"
            aria-label="Bulan berikutnya"
            @click="nextMonth"
            class="h-9 w-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            <ChevronRight class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <!-- Grid Kalender Bulanan -->
        <div class="space-y-1.5">
          <div class="grid grid-cols-7 gap-1 text-center">
            <span
              v-for="wd in WEEKDAYS"
              :key="wd"
              class="text-[10px] font-bold text-gray-400 py-1"
            >
              {{ wd }}
            </span>
          </div>

          <div class="grid grid-cols-7 gap-1">
            <template v-for="cell in calendarCells" :key="cell.key">
              <div v-if="cell.day === null" class="h-10" />
              <button
                v-else
                type="button"
                :disabled="cell.disabled"
                @click="selectDay(cell.ymd)"
                class="h-10 w-full rounded-xl text-xs font-bold tabular-nums flex items-center justify-center transition-[background-color,color] duration-150 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
                :class="
                  draftDatePart === cell.ymd
                    ? 'bg-[#0F3822] text-white shadow-xs'
                    : cell.ymd === todayYmd
                      ? 'bg-[#E5ECE7] text-[#0F3822] ring-1 ring-[#0F3822]/30'
                      : 'text-gray-800 hover:bg-gray-100'
                "
              >
                {{ cell.day }}
              </button>
            </template>
          </div>
        </div>

        <!-- Jam (khusus mode withTime) -->
        <div
          v-if="withTime"
          class="pt-3 border-t border-gray-100 flex items-center justify-between gap-3"
        >
          <label :for="timeInputId" class="text-xs font-bold text-gray-700">
            Jam (WIB)
          </label>
          <div class="w-36">
            <TimePickerField
              :id="timeInputId"
              v-model="draftTimePart"
              title="Pilih Jam (WIB)"
              size="sm"
            />
          </div>
        </div>
      </div>

      <!-- Sticky Footer CTA (khusus mode withTime) -->
      <template v-if="withTime" #footer>
        <div class="pt-3 mt-2 border-t border-gray-100">
          <button
            type="button"
            :disabled="!draftDatePart"
            @click="commitValue(draftDatePart, draftTimePart)"
            class="w-full h-11 rounded-2xl bg-[#0F3822] hover:bg-[#174E31] disabled:opacity-50 text-white text-xs font-black transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F3822]"
          >
            Terapkan Tanggal &amp; Jam
          </button>
        </div>
      </template>
    </BottomSheet>
  </div>
</template>
