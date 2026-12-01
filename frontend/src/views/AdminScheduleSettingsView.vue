<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Check, Clock, Loader2, Plus, Trash2, X } from 'lucide-vue-next';
import StaffPageHeader from '@/components/StaffPageHeader.vue';
import TimePickerField from '@/components/TimePickerField.vue';
import { useToastStore } from '@/stores/toast';
import {
  fetchOperationalSettingsFromApi,
  isStartBeforeEndTime,
  loadStoreOperations,
  syncOperationalSettingsToApi,
  trySaveStoreOperations,
  type ScheduledTimeSlot,
  type StoreDaySchedule,
} from '@/utils/operationalStorage';

const router = useRouter();
const toastStore = useToastStore();

const storeOps = ref(loadStoreOperations());
const draftWeeklySchedule = ref<StoreDaySchedule[]>(
  storeOps.value.weeklySchedule.map((d) => ({ ...d })),
);
const draftAllowScheduled = ref<boolean>(storeOps.value.allowScheduledOrders !== false);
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
  draftWeeklySchedule.value = latest.weeklySchedule.map((d) => ({ ...d }));
  draftAllowScheduled.value = latest.allowScheduledOrders !== false;
  draftDayOffsets.value = Array.isArray(latest.scheduledDayOffsets)
    ? [...latest.scheduledDayOffsets]
    : [0, 1];
  draftTimeSlots.value = Array.isArray(latest.scheduledTimeSlots)
    ? latest.scheduledTimeSlots.map((s) => ({ ...s }))
    : [];
}

onMounted(async () => {
  isLoading.value = true;
  try {
    await fetchOperationalSettingsFromApi();
    hydrateFromStore();
  } finally {
    isLoading.value = false;
  }
});

function equalizeOpenDaysSchedule(): void {
  const firstOpen = draftWeeklySchedule.value.find((d) => d.isOpen);
  if (!firstOpen) {
    toastStore.error('Aktifkan minimal 1 hari buka terlebih dahulu.');
    return;
  }
  if (!isStartBeforeEndTime(firstOpen.openTime, firstOpen.closeTime)) {
    toastStore.error(`Jam tutup hari ${firstOpen.label} harus lebih besar dari jam buka.`);
    return;
  }
  draftWeeklySchedule.value = draftWeeklySchedule.value.map((day) =>
    day.isOpen
      ? { ...day, openTime: firstOpen.openTime, closeTime: firstOpen.closeTime }
      : day,
  );
  toastStore.success(`Jam hari buka disamakan ke ${firstOpen.openTime} – ${firstOpen.closeTime} WIB`);
}

async function handleSave(): Promise<void> {
  if (isSaving.value) return;
  for (const day of draftWeeklySchedule.value) {
    if (day.isOpen && !isStartBeforeEndTime(day.openTime, day.closeTime)) {
      toastStore.error(`Jam tutup hari ${day.label} harus lebih besar dari jam buka.`);
      return;
    }
  }
  if (draftAllowScheduled.value && draftDayOffsets.value.length === 0) {
    toastStore.error('Aktifkan minimal 1 hari jadwal (Hari Ini atau Besok).');
    return;
  }

  const previous = {
    ...storeOps.value,
    weeklySchedule: storeOps.value.weeklySchedule.map((d) => ({ ...d })),
  };

  const maxOffset =
    draftDayOffsets.value.length > 0 ? Math.max(...draftDayOffsets.value) : 1;

  const res = trySaveStoreOperations({
    ...storeOps.value,
    weeklySchedule: draftWeeklySchedule.value.map((d) => ({ ...d })),
    allowScheduledOrders: draftAllowScheduled.value,
    scheduledMaxDaysAhead: maxOffset,
    scheduledDayOffsets: [...draftDayOffsets.value].sort((a, b) => a - b),
    scheduledTimeSlots: draftTimeSlots.value.map((s) => ({ ...s })),
  });

  if (!res.ok) {
    toastStore.error('Gagal menyimpan jadwal ke penyimpanan perangkat.');
    return;
  }

  isSaving.value = true;
  try {
    const syncRes = await syncOperationalSettingsToApi({ storeOperations: res.data });
    if (!syncRes.synced) {
      storeOps.value = trySaveStoreOperations(previous).data;
      toastStore.error(
        'Gagal menyimpan jadwal ke server',
        syncRes.error || 'Periksa koneksi atau sesi login Anda.',
      );
      return;
    }
    storeOps.value = syncRes.data?.storeOperations ?? res.data;
    toastStore.success('Jam buka & slot pesanan terjadwal berhasil disimpan.');
    router.push('/admin/account');
  } finally {
    isSaving.value = false;
  }
}
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 pb-28">
    <StaffPageHeader
      title="Jam Buka & Pesanan Terjadwal"
      subtitle="Atur hari jadwal, slot jam kirim, & jam buka"
      show-back
      back-label="Kembali ke Akun & Pengaturan"
      @back="router.push('/admin/account')"
    />

    <main class="max-w-md mx-auto px-4 pt-4 space-y-4">
      <div
        v-if="isLoading"
        class="rounded-3xl bg-white border border-gray-100 p-6 flex items-center justify-center gap-2 text-xs text-gray-500"
      >
        <Loader2 class="h-4 w-4 animate-spin text-[#0F3822]" />
        <span>Memuat jadwal operasional...</span>
      </div>

      <template v-else>
        <!-- Bagian 1: Pengaturan Pesanan Terjadwal (100% Custom Admin) -->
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
            <!-- 1A. Pilihan Hari Jadwal -->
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

            <!-- 1B. Daftar Slot Jam Kirim / Ambil (Custom 24-Jam WIB) -->
            <div class="pt-3 border-t border-gray-100 space-y-3">
              <div>
                <p class="text-xs font-bold text-gray-700">Daftar Slot Jam Kirim / Ambil</p>
                <p class="text-[11px] text-gray-500 mt-0.5">
                  Hanya jam yang Anda tambahkan di sini yang akan tampil di checkout pelanggan.
                </p>
              </div>

              <!-- Daftar Slot Terdaftar -->
              <div v-if="draftTimeSlots.length === 0" class="rounded-2xl bg-[#F7FAF8] border border-dashed border-gray-300 px-3.5 py-4 text-center text-xs text-gray-500">
                Belum ada slot jam. Tambahkan estimasi jam kirim di bawah.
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

        <!-- Bagian 2: Jam Buka Mingguan (7 Hari) -->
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
              Samakan Jam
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

              <div v-if="item.isOpen" class="mt-2.5 grid grid-cols-2 gap-2">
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
            </div>
          </div>
        </section>
      </template>
    </main>

    <!-- Sticky Footer Simpan -->
    <div class="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-gray-200/80 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] max-w-md mx-auto">
      <button
        type="button"
        :disabled="isSaving || isLoading"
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
