<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { onBeforeRouteLeave, useRouter } from 'vue-router';
import { Check, Clock, Loader2, Plus, Trash2, X } from 'lucide-vue-next';
import StaffPageHeader from '@/components/StaffPageHeader.vue';
import TimePickerField from '@/components/TimePickerField.vue';
import { useToastStore } from '@/stores/toast';
import {
  fetchAdminOperationalSettingsFromApi,
  isStartBeforeEndTime,
  isValidScheduleTimeOrder,
  loadStoreOperations,
  syncOperationalSettingsToApi,
  type ScheduledTimeSlot,
  type StoreDaySchedule,
} from '@/utils/operationalStorage';

const router = useRouter();
const toastStore = useToastStore();

const storeOps = ref(loadStoreOperations());
const draftWeeklySchedule = ref<StoreDaySchedule[]>(
  storeOps.value.weeklySchedule.map((d) => ({ ...d, closesNextDay: Boolean(d.closesNextDay) })),
);
const draftAllowScheduled = ref<boolean>(Boolean(storeOps.value.allowScheduledOrders));
const draftSlotIntervalMinutes = ref<30 | 60>(
  storeOps.value.slotIntervalMinutes === 30 ? 30 : 60,
);
const draftDayOffsets = ref<number[]>(
  Array.isArray(storeOps.value.scheduledDayOffsets)
    ? [...storeOps.value.scheduledDayOffsets]
    : [0, 1],
);
const draftTimeSlots = ref<ScheduledTimeSlot[]>(
  Array.isArray(storeOps.value.scheduledTimeSlots)
    ? storeOps.value.scheduledTimeSlots.map((s) => ({ ...s }))
    : [],
);

const newSlotStart = ref('09:00');
const newSlotEnd = ref('10:00');
const isLoading = ref(false);
const isSaving = ref(false);
const justSaved = ref(false);

const firstOpenDayLabel = computed(
  () => draftWeeklySchedule.value.find((d) => d.isOpen)?.label ?? 'Senin',
);

const isDirty = computed(() => {
  const base = storeOps.value;
  const baseSchedule = JSON.stringify(
    base.weeklySchedule.map((d) => ({
      day: d.day,
      isOpen: Boolean(d.isOpen),
      openTime: d.openTime,
      closeTime: d.closeTime,
      closesNextDay: Boolean(d.closesNextDay),
    })),
  );
  const draftSchedule = JSON.stringify(
    draftWeeklySchedule.value.map((d) => ({
      day: d.day,
      isOpen: Boolean(d.isOpen),
      openTime: d.openTime,
      closeTime: d.closeTime,
      closesNextDay: Boolean(d.closesNextDay),
    })),
  );
  if (baseSchedule !== draftSchedule) return true;
  if (Boolean(base.allowScheduledOrders) !== draftAllowScheduled.value) return true;
  const baseInterval = base.slotIntervalMinutes === 30 ? 30 : 60;
  if (baseInterval !== draftSlotIntervalMinutes.value) return true;
  const baseOffsets = JSON.stringify(
    [...(Array.isArray(base.scheduledDayOffsets) ? base.scheduledDayOffsets : [0, 1])].sort(
      (a, b) => a - b,
    ),
  );
  const draftOffsets = JSON.stringify([...draftDayOffsets.value].sort((a, b) => a - b));
  if (baseOffsets !== draftOffsets) return true;
  const baseSlots = JSON.stringify(
    (Array.isArray(base.scheduledTimeSlots) ? base.scheduledTimeSlots : []).map((s) => ({
      startTime: s.startTime,
      endTime: s.endTime,
    })),
  );
  const draftSlots = JSON.stringify(
    draftTimeSlots.value.map((s) => ({ startTime: s.startTime, endTime: s.endTime })),
  );
  return baseSlots !== draftSlots;
});

function confirmDiscardIfDirty(): boolean {
  if (justSaved.value || !isDirty.value) return true;
  if (typeof window === 'undefined' || typeof window.confirm !== 'function') return true;
  return window.confirm('Perubahan jadwal belum disimpan. Keluar tanpa menyimpan?');
}

function handleBack(): void {
  if (isSaving.value) return;
  if (!confirmDiscardIfDirty()) return;
  router.push('/admin/account');
}

if (typeof onBeforeRouteLeave === 'function') {
  onBeforeRouteLeave(() => {
    if (!confirmDiscardIfDirty()) return false;
    return true;
  });
}

function dayOffsetLabel(offset: number): string {
  if (offset === 0) return 'Hari Ini';
  if (offset === 1) return 'Besok';
  if (offset === 2) return 'Lusa';
  return `H+${offset}`;
}

const extraDayOffsets = computed(() =>
  draftDayOffsets.value.filter((d) => d >= 2).sort((a, b) => a - b),
);

const nextAddableDayOffset = computed<number | null>(() => {
  for (let d = 2; d <= 7; d++) {
    if (!draftDayOffsets.value.includes(d)) return d;
  }
  return null;
});

function toggleCoreDay(offset: 0 | 1): void {
  if (draftDayOffsets.value.includes(offset)) {
    draftDayOffsets.value = draftDayOffsets.value.filter((d) => d !== offset);
  } else {
    draftDayOffsets.value = [...draftDayOffsets.value, offset].sort((a, b) => a - b);
  }
}

function addExtraDay(): void {
  const next = nextAddableDayOffset.value;
  if (next === null) return;
  draftDayOffsets.value = [...draftDayOffsets.value, next].sort((a, b) => a - b);
}

function removeExtraDay(offset: number): void {
  draftDayOffsets.value = draftDayOffsets.value.filter((d) => d !== offset);
}

function addCustomSlot(): void {
  const start = newSlotStart.value.trim();
  const end = newSlotEnd.value.trim();
  if (!isStartBeforeEndTime(start, end)) {
    toastStore.error('Jam selesai slot harus lebih besar dari jam mulai.');
    return;
  }
  const duplicate = draftTimeSlots.value.some(
    (s) => s.startTime === start && s.endTime === end,
  );
  if (duplicate) {
    toastStore.error(`Slot ${start} – ${end} WIB sudah ada.`);
    return;
  }
  if (draftTimeSlots.value.length >= 24) {
    toastStore.error('Maksimal 24 slot waktu.');
    return;
  }
  draftTimeSlots.value = [...draftTimeSlots.value, { startTime: start, endTime: end }].sort(
    (a, b) => a.startTime.localeCompare(b.startTime),
  );

  // Otomatis majukan jam usulan berikutnya +1 jam agar cepat saat input banyak slot
  const [eh, em] = end.split(':').map(Number);
  if (Number.isFinite(eh) && eh < 23) {
    newSlotStart.value = end;
    newSlotEnd.value = `${String(Math.min(23, eh + 1)).padStart(2, '0')}:${String(em || 0).padStart(2, '0')}`;
  }
}

function removeCustomSlot(idx: number): void {
  draftTimeSlots.value = draftTimeSlots.value.filter((_, i) => i !== idx);
}

function hydrateFromStore() {
  const latest = loadStoreOperations();
  storeOps.value = latest;
  draftWeeklySchedule.value = latest.weeklySchedule.map((d) => ({
    ...d,
    closesNextDay: Boolean(d.closesNextDay),
  }));
  draftAllowScheduled.value = Boolean(latest.allowScheduledOrders);
  draftSlotIntervalMinutes.value = latest.slotIntervalMinutes === 30 ? 30 : 60;
  draftDayOffsets.value = Array.isArray(latest.scheduledDayOffsets)
    ? [...latest.scheduledDayOffsets]
    : [0, 1];
  draftTimeSlots.value = Array.isArray(latest.scheduledTimeSlots)
    ? latest.scheduledTimeSlots.map((s) => ({ ...s }))
    : [];
}

const loadError = ref<string | null>(null);

async function loadScheduleFromServer(): Promise<void> {
  isLoading.value = true;
  loadError.value = null;
  try {
    const res = await fetchAdminOperationalSettingsFromApi();
    if (!res.synced) {
      loadError.value =
        'Gagal memuat jadwal terbaru dari server. Muat ulang sebelum menyimpan.';
      return;
    }
    hydrateFromStore();
  } finally {
    isLoading.value = false;
  }
}

onMounted(() => {
  void loadScheduleFromServer();
});

function equalizeOpenDaysSchedule(): void {
  const firstOpen = draftWeeklySchedule.value.find((d) => d.isOpen);
  if (!firstOpen) {
    toastStore.error('Aktifkan minimal 1 hari buka terlebih dahulu.');
    return;
  }
  const firstOvernight = Boolean(firstOpen.closesNextDay);
  if (!isValidScheduleTimeOrder(firstOpen.openTime, firstOpen.closeTime, firstOvernight)) {
    toastStore.error(
      firstOvernight
        ? `Untuk jadwal lewat tengah malam hari ${firstOpen.label}, jam tutup harus lebih kecil dari jam buka.`
        : `Jam tutup hari ${firstOpen.label} harus lebih besar dari jam buka.`,
    );
    return;
  }
  draftWeeklySchedule.value = draftWeeklySchedule.value.map((day) =>
    day.isOpen
      ? {
          ...day,
          openTime: firstOpen.openTime,
          closeTime: firstOpen.closeTime,
          closesNextDay: firstOvernight,
        }
      : day,
  );
  toastStore.success(`Jam hari buka disamakan ke ${firstOpen.openTime} – ${firstOpen.closeTime} WIB`);
}

async function handleSave(): Promise<void> {
  if (isSaving.value || loadError.value) return;
  for (const day of draftWeeklySchedule.value) {
    const overnight = Boolean(day.closesNextDay);
    if (day.isOpen && !isValidScheduleTimeOrder(day.openTime, day.closeTime, overnight)) {
      toastStore.error(
        overnight
          ? `Untuk jadwal lewat tengah malam hari ${day.label}, jam tutup harus lebih kecil dari jam buka.`
          : `Jam tutup hari ${day.label} harus lebih besar dari jam buka.`,
      );
      return;
    }
  }
  if (draftAllowScheduled.value && draftDayOffsets.value.length === 0) {
    toastStore.error('Aktifkan minimal 1 hari jadwal (Hari Ini atau Besok).');
    return;
  }

  const maxOffset =
    draftDayOffsets.value.length > 0 ? Math.max(...draftDayOffsets.value) : 1;

  const nextPayload = {
    ...storeOps.value,
    weeklySchedule: draftWeeklySchedule.value.map((d) => ({
      ...d,
      closesNextDay: Boolean(d.closesNextDay),
    })),
    allowScheduledOrders: draftAllowScheduled.value,
    slotIntervalMinutes: draftSlotIntervalMinutes.value,
    scheduledMaxDaysAhead: maxOffset,
    scheduledDayOffsets: [...draftDayOffsets.value].sort((a, b) => a - b),
    scheduledTimeSlots: draftTimeSlots.value.map((s) => ({ ...s })),
  };

  isSaving.value = true;
  try {
    // Write-After-Success: sinkronkan ke backend terlebih dahulu sebelum menyentuh localStorage
    const syncRes = await syncOperationalSettingsToApi({ storeOperations: nextPayload });
    if (!syncRes.synced) {
      toastStore.error(
        'Gagal menyimpan jadwal ke server',
        syncRes.error || 'Periksa koneksi atau sesi login Anda.',
      );
      return;
    }
    storeOps.value = syncRes.data?.storeOperations ?? nextPayload;
    justSaved.value = true;
    toastStore.success('Jam operasional berhasil disimpan.');
    router.push('/admin/account');
  } finally {
    isSaving.value = false;
  }
}
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 pb-28">
    <StaffPageHeader
      title="Jam Operasional"
      subtitle="Atur jam buka Senin–Minggu (WIB)"
      show-back
      back-label="Kembali ke Akun & Pengaturan"
      @back="handleBack"
    />

    <main class="max-w-md mx-auto px-4 pt-4 space-y-4">
      <div
        v-if="isLoading"
        class="rounded-3xl bg-white border border-gray-100 p-6 flex items-center justify-center gap-2 text-xs text-gray-500"
      >
        <Loader2 class="h-4 w-4 animate-spin text-[#0F3822]" />
        <span>Memuat jadwal operasional...</span>
      </div>

      <div
        v-else-if="loadError"
        class="rounded-3xl bg-rose-50 border border-rose-200 p-5 text-center space-y-3"
      >
        <p class="text-xs font-bold text-rose-800 leading-relaxed">{{ loadError }}</p>
        <button
          type="button"
          class="min-h-10 px-4 rounded-full bg-[#0F3822] text-white text-xs font-extrabold hover:bg-[#14472C] cursor-pointer"
          @click="loadScheduleFromServer"
        >
          Muat Ulang dari Server
        </button>
      </div>

      <template v-else>
        <!-- Bagian 1: Jam Buka Mingguan (7 Hari) -->
        <section class="rounded-3xl bg-white border border-gray-100 shadow-sm p-4 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <div>
              <h2 class="text-sm font-extrabold text-gray-900">Jam Buka Mingguan</h2>
              <p class="text-[11px] text-gray-500">Atur jam operasional Senin–Minggu (WIB)</p>
            </div>
            <button
              type="button"
              class="h-8 px-3 rounded-full bg-[#F3F7F4] hover:bg-[#E5ECE7] border border-gray-200/80 text-[11px] font-bold text-[#0F3822] transition-colors cursor-pointer shrink-0"
              @click="equalizeOpenDaysSchedule"
            >
              Samakan dari {{ firstOpenDayLabel }}
            </button>
          </div>

          <div class="space-y-2.5">
            <div
              v-for="item in draftWeeklySchedule"
              :key="item.day"
              class="rounded-2xl p-3 border transition-colors"
              :class="item.isOpen ? 'bg-[#F7FAF8] border-gray-200/70' : 'bg-gray-50 border-gray-100'"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-extrabold text-gray-900">{{ item.label }}</span>
                <div class="flex items-center gap-2">
                  <span
                    class="text-[11px] font-semibold"
                    :class="item.isOpen ? 'text-[#0F3822]' : 'text-gray-400'"
                  >
                    {{ item.isOpen ? 'Buka' : 'Libur' }}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    :aria-checked="item.isOpen"
                    :aria-label="`Toggle buka hari ${item.label}`"
                    class="relative inline-flex h-6 w-11 p-0.5 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
                    :class="item.isOpen ? 'bg-[#0F3822]' : 'bg-gray-300'"
                    @click="item.isOpen = !item.isOpen"
                  >
                    <span
                      class="inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform"
                      :class="item.isOpen ? 'translate-x-5' : 'translate-x-0'"
                    />
                  </button>
                </div>
              </div>

              <div v-if="item.isOpen" class="mt-2.5 space-y-2">
                <div class="grid grid-cols-2 gap-2">
                  <div>
                    <span class="block text-[10px] font-semibold text-gray-500 mb-1">Jam Buka</span>
                    <TimePickerField
                      v-model="item.openTime"
                      :title="`Jam Buka ${item.label}`"
                      :aria-label="`Jam buka ${item.label}`"
                      :nested="false"
                      size="sm"
                      bg-class="bg-white"
                    />
                  </div>
                  <div>
                    <span class="block text-[10px] font-semibold text-gray-500 mb-1">Jam Tutup</span>
                    <TimePickerField
                      v-model="item.closeTime"
                      :title="`Jam Tutup ${item.label}`"
                      :aria-label="`Jam tutup ${item.label}`"
                      :nested="false"
                      size="sm"
                      bg-class="bg-white"
                    />
                  </div>
                </div>
                <label class="inline-flex items-center gap-2 text-[11px] font-medium text-gray-600 cursor-pointer select-none">
                  <input
                    v-model="item.closesNextDay"
                    type="checkbox"
                    class="h-3.5 w-3.5 rounded border-gray-300 text-[#0F3822] focus:ring-[#0F3822]"
                  />
                  <span>Tutup lewat tengah malam (hari berikutnya)</span>
                </label>
              </div>
            </div>
          </div>
        </section>

        <!-- Bagian 2: Pengaturan Pesanan Terjadwal (Opsional) -->
        <section class="rounded-3xl bg-white border border-gray-100 shadow-sm p-4 space-y-4">
          <div class="flex items-center justify-between gap-3">
            <div>
              <h2 class="text-sm font-extrabold text-gray-900">Izinkan Pesanan Terjadwal</h2>
              <p class="text-xs text-gray-500 mt-0.5">
                Pelanggan dapat memilih hari &amp; jam kirim yang Anda buka di bawah ini.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              :aria-checked="draftAllowScheduled"
              aria-label="Izinkan pesanan terjadwal"
              class="relative inline-flex h-6 w-11 p-0.5 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
              :class="draftAllowScheduled ? 'bg-[#0F3822]' : 'bg-gray-300'"
              @click="draftAllowScheduled = !draftAllowScheduled"
            >
              <span
                class="inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform"
                :class="draftAllowScheduled ? 'translate-x-5' : 'translate-x-0'"
              />
            </button>
          </div>

          <template v-if="draftAllowScheduled">
            <!-- 2A. Pilihan Hari Jadwal -->
            <div class="pt-3 border-t border-gray-100 space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <p class="text-xs font-bold text-gray-700">Pilihan Hari di Checkout</p>
                <button
                  v-if="nextAddableDayOffset !== null"
                  type="button"
                  class="h-7 px-2.5 rounded-full bg-[#F3F7F4] hover:bg-[#E5ECE7] border border-gray-200/80 text-[11px] font-bold text-[#0F3822] inline-flex items-center gap-1 cursor-pointer transition-colors"
                  @click="addExtraDay"
                >
                  <Plus class="h-3 w-3" />
                  <span>Tambah {{ dayOffsetLabel(nextAddableDayOffset) }}</span>
                </button>
              </div>

              <div class="flex flex-wrap gap-2">
                <!-- Hari Ini & Besok (Bawaan, bisa On/Off) -->
                <button
                  type="button"
                  class="h-9 px-3.5 rounded-full text-xs font-bold border transition-colors cursor-pointer"
                  :class="
                    draftDayOffsets.includes(0)
                      ? 'bg-[#0F3822] text-white border-[#0F3822]'
                      : 'bg-[#F7FAF8] text-gray-500 border-gray-200 hover:bg-white'
                  "
                  @click="toggleCoreDay(0)"
                >
                  Hari Ini
                </button>

                <button
                  type="button"
                  class="h-9 px-3.5 rounded-full text-xs font-bold border transition-colors cursor-pointer"
                  :class="
                    draftDayOffsets.includes(1)
                      ? 'bg-[#0F3822] text-white border-[#0F3822]'
                      : 'bg-[#F7FAF8] text-gray-500 border-gray-200 hover:bg-white'
                  "
                  @click="toggleCoreDay(1)"
                >
                  Besok
                </button>

                <!-- Hari Tambahan (Lusa, H+3, dst. bisa dihapus) -->
                <span
                  v-for="offset in extraDayOffsets"
                  :key="offset"
                  class="h-9 pl-3.5 pr-1.5 rounded-full text-xs font-bold bg-[#0F3822] text-white inline-flex items-center gap-1.5"
                >
                  <span>{{ dayOffsetLabel(offset) }}</span>
                  <button
                    type="button"
                    :aria-label="`Hapus ${dayOffsetLabel(offset)}`"
                    class="h-6 w-6 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                    @click="removeExtraDay(offset)"
                  >
                    <X class="h-3 w-3" />
                  </button>
                </span>
              </div>
            </div>

            <!-- 2B. Interval Slot Otomatis -->
            <div class="pt-3 border-t border-gray-100 space-y-2">
              <div>
                <p class="text-xs font-bold text-gray-700">Interval Slot Otomatis</p>
                <p class="text-[11px] text-gray-500 mt-0.5">
                  Digunakan saat daftar slot jam khusus di bawah dibiarkan kosong.
                </p>
              </div>
              <div class="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  class="h-9 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer"
                  :class="
                    draftSlotIntervalMinutes === 30
                      ? 'bg-[#0F3822] text-white border-[#0F3822]'
                      : 'bg-[#F7FAF8] text-gray-600 border-gray-200 hover:bg-white'
                  "
                  @click="draftSlotIntervalMinutes = 30"
                >
                  30 menit
                </button>
                <button
                  type="button"
                  class="h-9 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer"
                  :class="
                    draftSlotIntervalMinutes === 60
                      ? 'bg-[#0F3822] text-white border-[#0F3822]'
                      : 'bg-[#F7FAF8] text-gray-600 border-gray-200 hover:bg-white'
                  "
                  @click="draftSlotIntervalMinutes = 60"
                >
                  60 menit
                </button>
              </div>
            </div>

            <!-- 2C. Daftar Slot Jam Kirim / Ambil (Custom 24-Jam WIB) -->
            <div class="pt-3 border-t border-gray-100 space-y-3">
              <div>
                <p class="text-xs font-bold text-gray-700">Daftar Slot Jam Kirim / Ambil</p>
                <p class="text-[11px] text-gray-500 mt-0.5">
                  Kosongkan untuk generate otomatis tiap {{ draftSlotIntervalMinutes }} menit, atau isi jam khusus di bawah.
                </p>
              </div>

              <!-- Daftar Slot Terdaftar -->
              <div v-if="draftTimeSlots.length === 0" class="rounded-2xl bg-[#F7FAF8] border border-dashed border-gray-300 px-3.5 py-4 text-center text-xs text-gray-500">
                Belum ada slot khusus. Sistem otomatis membuat slot setiap {{ draftSlotIntervalMinutes }} menit mengikuti jam buka.
              </div>
              <div v-else class="space-y-1.5">
                <div
                  v-for="(slot, idx) in draftTimeSlots"
                  :key="`${slot.startTime}-${slot.endTime}`"
                  class="px-3.5 py-2.5 rounded-2xl bg-[#F7FAF8] border border-gray-200/80 flex items-center justify-between gap-2"
                >
                  <div class="flex items-center gap-2 min-w-0">
                    <Clock class="h-3.5 w-3.5 text-[#0F3822] shrink-0" />
                    <span class="text-xs font-extrabold text-gray-900 tabular-nums">
                      {{ slot.startTime }} – {{ slot.endTime }} WIB
                    </span>
                  </div>
                  <button
                    type="button"
                    :aria-label="`Hapus slot ${slot.startTime} - ${slot.endTime}`"
                    class="h-7 w-7 rounded-full text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer shrink-0"
                    @click="removeCustomSlot(idx)"
                  >
                    <Trash2 class="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <!-- Tambah Slot Baru (Pakai TimePickerField 24-Jam WIB) -->
              <div class="p-3 rounded-2xl bg-[#F3F7F4] border border-[#0F3822]/15 space-y-2.5">
                <p class="text-[11px] font-bold text-[#0F3822]">Tambah Slot Jam Baru</p>
                <div class="grid grid-cols-2 gap-2">
                  <div>
                    <span class="block text-[10px] font-semibold text-gray-600 mb-1">Dari Jam</span>
                    <TimePickerField
                      v-model="newSlotStart"
                      title="Jam Mulai Slot (WIB)"
                      :nested="false"
                      size="sm"
                      bg-class="bg-white"
                    />
                  </div>
                  <div>
                    <span class="block text-[10px] font-semibold text-gray-600 mb-1">Sampai Jam</span>
                    <TimePickerField
                      v-model="newSlotEnd"
                      title="Jam Selesai Slot (WIB)"
                      :nested="false"
                      size="sm"
                      bg-class="bg-white"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  class="w-full h-9 rounded-xl bg-[#0F3822] hover:bg-[#14472C] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  @click="addCustomSlot"
                >
                  <Plus class="h-3.5 w-3.5" />
                  <span>Tambahkan Slot {{ newSlotStart }} – {{ newSlotEnd }} WIB</span>
                </button>
              </div>
            </div>
          </template>
        </section>
      </template>
    </main>

    <!-- Sticky Footer Simpan -->
    <div class="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-gray-200/80 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] max-w-md mx-auto">
      <button
        type="button"
        :disabled="isSaving || isLoading || Boolean(loadError)"
        class="w-full h-11 rounded-2xl bg-[#0F3822] hover:bg-[#14472C] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        @click="handleSave"
      >
        <Loader2 v-if="isSaving" class="h-4 w-4 animate-spin" />
        <Check v-else class="h-4 w-4" />
        <span>{{ isSaving ? 'Menyimpan...' : 'Simpan Jadwal & Pengaturan' }}</span>
      </button>
    </div>
  </div>
</template>
