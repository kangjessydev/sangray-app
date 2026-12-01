<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { Clock } from 'lucide-vue-next';
import BottomSheet from '@/components/BottomSheet.vue';

const props = withDefaults(
  defineProps<{
    modelValue: string;
    id?: string;
    title?: string;
    placeholder?: string;
    size?: 'md' | 'sm';
    bgClass?: string;
    borderClass?: string;
    nested?: boolean;
    ariaLabel?: string;
  }>(),
  {
    id: undefined,
    title: 'Pilih Jam (WIB)',
    placeholder: '08:00',
    size: 'md',
    bgClass: 'bg-[#F7FAF8]',
    borderClass: 'border-gray-200',
    nested: true,
    ariaLabel: undefined,
  },
);

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
}>();

const isOpen = ref(false);
const draftHour = ref('08');
const draftMinute = ref('00');
const initialMinute = ref<string | null>(null);
const hourListRef = ref<HTMLElement | null>(null);
const minuteListRef = ref<HTMLElement | null>(null);

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const BASE_MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));
const QUICK_PRESETS = ['07:00', '08:00', '09:00', '10:00', '16:00', '19:00', '21:00', '22:00'];

const minuteOptions = computed(() => {
  const extras = new Set(BASE_MINUTES);
  if (initialMinute.value) extras.add(initialMinute.value);
  if (draftMinute.value) extras.add(draftMinute.value);
  return Array.from(extras).sort();
});

function parseHHmm(raw: string): { hour: string; minute: string } {
  const match = /^(\d{1,2}):(\d{2})$/.exec((raw || '').trim());
  if (!match) return { hour: '08', minute: '00' };
  const h = Math.min(23, Math.max(0, Number(match[1])));
  const m = Math.min(59, Math.max(0, Number(match[2])));
  return {
    hour: String(h).padStart(2, '0'),
    minute: String(m).padStart(2, '0'),
  };
}

function openPicker() {
  const parsed = parseHHmm(props.modelValue || props.placeholder);
  draftHour.value = parsed.hour;
  draftMinute.value = parsed.minute;
  initialMinute.value = parsed.minute;
  isOpen.value = true;
}

watch(isOpen, async (open) => {
  if (!open) return;
  await nextTick();
  const activeHourEl = hourListRef.value?.querySelector<HTMLElement>('[data-active="true"]');
  const activeMinEl = minuteListRef.value?.querySelector<HTMLElement>('[data-active="true"]');
  activeHourEl?.scrollIntoView({ block: 'center', behavior: 'instant' });
  activeMinEl?.scrollIntoView({ block: 'center', behavior: 'instant' });
});

function selectPreset(preset: string) {
  const parsed = parseHHmm(preset);
  draftHour.value = parsed.hour;
  draftMinute.value = parsed.minute;
  void nextTick(() => {
    hourListRef.value?.querySelector<HTMLElement>('[data-active="true"]')?.scrollIntoView({
      block: 'center',
      behavior: 'smooth',
    });
    minuteListRef.value?.querySelector<HTMLElement>('[data-active="true"]')?.scrollIntoView({
      block: 'center',
      behavior: 'smooth',
    });
  });
}

function confirmTime() {
  emit('update:modelValue', `${draftHour.value}:${draftMinute.value}`);
  isOpen.value = false;
}

const displayText = computed(() => {
  const raw = (props.modelValue || '').trim();
  return /^\d{2}:\d{2}$/.test(raw) ? raw : props.placeholder;
});

const heightClass = computed(() => (props.size === 'sm' ? 'h-10' : 'h-11'));
</script>

<template>
  <div>
    <button
      :id="id"
      type="button"
      :aria-label="ariaLabel || title"
      class="w-full px-3.5 rounded-2xl border flex items-center justify-between gap-2 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/25 focus-visible:border-[#0F3822]"
      :class="[heightClass, bgClass, borderClass]"
      @click="openPicker"
    >
      <span class="text-xs font-bold text-gray-900 tabular-nums">
        {{ displayText }}
      </span>
      <Clock class="h-3.5 w-3.5 text-gray-400 shrink-0" aria-hidden="true" />
    </button>

    <BottomSheet
      :open="isOpen"
      :nested="nested"
      :title="title"
      description="Format 24 jam (WIB) — geser atau pilih langsung."
      :show-close-button="true"
      close-label="Tutup pemilih jam"
      max-height-class="max-h-[80vh]"
      content-class="px-5 pt-4 pb-5"
      @update:open="isOpen = $event"
    >
      <div class="space-y-4 pb-2">
        <!-- Pratinjau Besar 24 Jam -->
        <div class="rounded-2xl bg-[#F3F7F4] border border-[#0F3822]/15 py-3 text-center">
          <p class="text-2xl font-black tracking-tight text-[#0F3822] tabular-nums">
            {{ draftHour }}:{{ draftMinute }}
            <span class="text-xs font-bold text-[#0F3822]/70 ml-1">WIB</span>
          </p>
        </div>

        <!-- Preset Cepat 1-Tap -->
        <div class="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            v-for="preset in QUICK_PRESETS"
            :key="preset"
            type="button"
            :aria-pressed="`${draftHour}:${draftMinute}` === preset"
            class="h-8 px-3 rounded-full text-[11px] font-bold tabular-nums border shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            :class="
              `${draftHour}:${draftMinute}` === preset
                ? 'bg-[#0F3822] text-white border-[#0F3822]'
                : 'bg-[#F7FAF8] text-gray-700 border-gray-200 hover:bg-white'
            "
            @click="selectPreset(preset)"
          >
            {{ preset }}
          </button>
        </div>

        <!-- 2 Kolom Scroll-Snap (Jam | Menit) -->
        <div class="grid grid-cols-2 gap-3">
          <div class="space-y-1.5">
            <p class="text-[11px] font-bold text-gray-500 text-center">Jam (00–23)</p>
            <div
              ref="hourListRef"
              class="h-48 overflow-y-auto snap-y snap-mandatory rounded-2xl bg-[#F7FAF8] border border-gray-200/80 p-1.5 space-y-1"
            >
              <button
                v-for="h in HOURS"
                :key="h"
                type="button"
                :data-active="draftHour === h"
                :aria-pressed="draftHour === h"
                class="w-full h-10 rounded-xl text-sm font-bold tabular-nums snap-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
                :class="
                  draftHour === h
                    ? 'bg-[#0F3822] text-white font-black'
                    : 'text-gray-700 hover:bg-white'
                "
                @click="draftHour = h"
              >
                {{ h }}
              </button>
            </div>
          </div>

          <div class="space-y-1.5">
            <p class="text-[11px] font-bold text-gray-500 text-center">Menit</p>
            <div
              ref="minuteListRef"
              class="h-48 overflow-y-auto snap-y snap-mandatory rounded-2xl bg-[#F7FAF8] border border-gray-200/80 p-1.5 space-y-1"
            >
              <button
                v-for="m in minuteOptions"
                :key="m"
                type="button"
                :data-active="draftMinute === m"
                :aria-pressed="draftMinute === m"
                class="w-full h-10 rounded-xl text-sm font-bold tabular-nums snap-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
                :class="
                  draftMinute === m
                    ? 'bg-[#0F3822] text-white font-black'
                    : 'text-gray-700 hover:bg-white'
                "
                @click="draftMinute = m"
              >
                {{ m }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <template #footer="{ close }">
        <div class="grid grid-cols-2 gap-2.5 pt-3 border-t border-gray-100">
          <button
            type="button"
            class="h-11 rounded-2xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-50 cursor-pointer"
            @click="close"
          >
            Batal
          </button>
          <button
            type="button"
            class="h-11 rounded-2xl bg-[#0F3822] text-white text-xs font-bold hover:bg-[#14472C] cursor-pointer"
            @click="confirmTime"
          >
            Pilih {{ draftHour }}:{{ draftMinute }}
          </button>
        </div>
      </template>
    </BottomSheet>
  </div>
</template>
