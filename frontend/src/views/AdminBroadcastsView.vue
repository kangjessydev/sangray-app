<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  Info,
  Loader2,
  Megaphone,
  Pin,
  PinOff,
  Plus,
  Tag,
  Trash2,
} from 'lucide-vue-next';
import BottomSheet from '@/components/BottomSheet.vue';
import StaffPageHeader from '@/components/StaffPageHeader.vue';
import { useToastStore } from '@/stores/toast';
import {
  deleteAdminBroadcastApi,
  fetchAdminBroadcasts,
  updateAdminBroadcastApi,
  type ServerNotificationCategory,
  type ServerNotificationItem,
} from '@/utils/notificationsApi';
import { safeFormatDateWib } from '@/utils/orderHelper';

type FilterTab = 'all' | ServerNotificationCategory;

const router = useRouter();
const toastStore = useToastStore();

const broadcasts = ref<ServerNotificationItem[]>([]);
const isLoading = ref(false);
const loadError = ref<string | null>(null);
const activeFilter = ref<FilterTab>('all');
const mutatingId = ref<string | null>(null);
const deleteTarget = ref<ServerNotificationItem | null>(null);

const isDeleteSheetOpen = computed({
  get: () => deleteTarget.value !== null,
  set: (value: boolean) => {
    if (!value && !mutatingId.value) {
      deleteTarget.value = null;
    }
  },
});

const promoCount = computed(
  () => broadcasts.value.filter((item) => item.category === 'promo').length,
);
const infoCount = computed(
  () => broadcasts.value.filter((item) => item.category === 'info').length,
);

const filteredBroadcasts = computed(() => {
  if (activeFilter.value === 'all') return broadcasts.value;
  return broadcasts.value.filter((item) => item.category === activeFilter.value);
});

function sortBroadcastList(list: ServerNotificationItem[]): ServerNotificationItem[] {
  return [...list].sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

function isExpired(iso: string | null): boolean {
  if (!iso) return false;
  const ts = new Date(iso).getTime();
  return !Number.isNaN(ts) && ts <= Date.now();
}

function formatTime(iso: string): string {
  return safeFormatDateWib(iso) || '';
}

let loadSeq = 0;

function selectFilter(tab: FilterTab): void {
  activeFilter.value = tab;
}

async function loadBroadcasts(showLoading = true): Promise<void> {
  const seq = ++loadSeq;
  if (showLoading) isLoading.value = true;
  loadError.value = null;
  try {
    const items = await fetchAdminBroadcasts(50);
    if (seq !== loadSeq) return;
    broadcasts.value = sortBroadcastList(items);
  } catch (err) {
    if (seq !== loadSeq) return;
    loadError.value =
      err instanceof Error ? err.message : 'Gagal memuat riwayat broadcast.';
  } finally {
    if (seq === loadSeq) {
      isLoading.value = false;
    }
  }
}

function handleWindowFocus(): void {
  void loadBroadcasts(false);
}

async function handleTogglePin(item: ServerNotificationItem): Promise<void> {
  if (mutatingId.value) return;
  mutatingId.value = item.id;
  try {
    const updated = await updateAdminBroadcastApi(item.id, {
      isPinned: !item.isPinned,
    });
    loadSeq += 1;
    broadcasts.value = sortBroadcastList(
      broadcasts.value.map((entry) => (entry.id === item.id ? updated : entry)),
    );
    toastStore.success(
      updated.isPinned ? 'Broadcast disematkan.' : 'Sematan broadcast dilepas.',
    );
  } catch (err) {
    toastStore.error(
      err instanceof Error ? err.message : 'Gagal memperbarui sematan broadcast.',
    );
  } finally {
    mutatingId.value = null;
  }
}

async function handleDeleteBroadcast(): Promise<void> {
  const target = deleteTarget.value;
  if (!target || mutatingId.value) return;
  mutatingId.value = target.id;
  try {
    await deleteAdminBroadcastApi(target.id);
    loadSeq += 1;
    broadcasts.value = broadcasts.value.filter((entry) => entry.id !== target.id);
    deleteTarget.value = null;
    toastStore.success('Broadcast dihapus.');
  } catch (err) {
    toastStore.error(
      err instanceof Error ? err.message : 'Gagal menghapus broadcast.',
    );
  } finally {
    mutatingId.value = null;
  }
}

onMounted(() => {
  window.addEventListener('focus', handleWindowFocus);
  void loadBroadcasts(true);
});

onUnmounted(() => {
  window.removeEventListener('focus', handleWindowFocus);
});
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 pb-28">
    <StaffPageHeader
      title="Broadcast Notifikasi"
      subtitle="Kelola pengumuman & promo ke pelanggan"
      show-back
      back-label="Kembali ke Dashboard"
      @back="router.push('/admin')"
    />

    <main class="max-w-md mx-auto px-4 pt-4 space-y-4">
      <!-- Filter Kategori (Tonal Active) -->
      <div
        role="tablist"
        aria-label="Filter kategori broadcast"
        class="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-white border border-gray-200/80 shadow-2xs"
      >
        <button
          type="button"
          role="tab"
          :aria-selected="activeFilter === 'all'"
          @click="selectFilter('all')"
          class="h-10 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          :class="
            activeFilter === 'all'
              ? 'bg-[#EAF1EC] text-[#0F3822]'
              : 'text-gray-600 hover:text-gray-900'
          "
        >
          <span>Semua</span>
          <span class="text-[10px] font-black tabular-nums">({{ broadcasts.length }})</span>
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeFilter === 'promo'"
          @click="selectFilter('promo')"
          class="h-10 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          :class="
            activeFilter === 'promo'
              ? 'bg-[#EAF1EC] text-[#0F3822]'
              : 'text-gray-600 hover:text-gray-900'
          "
        >
          <Tag class="h-3.5 w-3.5" aria-hidden="true" />
          <span>Promo</span>
          <span class="text-[10px] font-black tabular-nums">({{ promoCount }})</span>
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeFilter === 'info'"
          @click="selectFilter('info')"
          class="h-10 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          :class="
            activeFilter === 'info'
              ? 'bg-[#EAF1EC] text-[#0F3822]'
              : 'text-gray-600 hover:text-gray-900'
          "
        >
          <Info class="h-3.5 w-3.5" aria-hidden="true" />
          <span>Info</span>
          <span class="text-[10px] font-black tabular-nums">({{ infoCount }})</span>
        </button>
      </div>

      <!-- Error / Loading / List / Empty -->
      <div
        v-if="loadError && broadcasts.length === 0"
        class="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-2.5"
      >
        <p class="font-bold">Gagal memuat riwayat broadcast</p>
        <p>{{ loadError }}</p>
        <button
          type="button"
          @click="loadBroadcasts(true)"
          class="h-9 px-4 rounded-full bg-rose-700 text-white text-[11px] font-bold hover:bg-rose-800 active:scale-95 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"
        >
          Coba Lagi
        </button>
      </div>

      <div v-else-if="isLoading && broadcasts.length === 0" class="space-y-3">
        <div
          v-for="n in 3"
          :key="n"
          class="p-4 rounded-2xl bg-white border border-gray-200/80 space-y-2.5 animate-pulse"
        >
          <div class="h-3.5 w-1/3 rounded bg-gray-200" />
          <div class="h-3 w-full rounded bg-gray-100" />
          <div class="h-3 w-2/3 rounded bg-gray-100" />
        </div>
      </div>

      <div v-else-if="filteredBroadcasts.length > 0" class="space-y-3">
        <article
          v-for="item in filteredBroadcasts"
          :key="item.id"
          class="rounded-2xl bg-white border border-gray-200/80 shadow-2xs overflow-hidden"
        >
          <img
            v-if="item.imageUrl"
            :src="item.imageUrl"
            :alt="item.title"
            width="640"
            height="360"
            loading="lazy"
            class="w-full aspect-video object-cover bg-gray-100 border-b border-gray-100"
          />

          <div class="p-3.5 space-y-2">
            <div class="flex items-start justify-between gap-2">
              <div class="flex items-center gap-1.5 flex-wrap min-w-0">
                <span
                  class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border"
                  :class="
                    item.category === 'promo'
                      ? 'bg-amber-50 text-amber-800 border-amber-200/70'
                      : 'bg-slate-100 text-slate-700 border-slate-200/70'
                  "
                >
                  <Tag v-if="item.category === 'promo'" class="h-3 w-3" aria-hidden="true" />
                  <Info v-else class="h-3 w-3" aria-hidden="true" />
                  <span>{{ item.category === 'promo' ? 'Promo' : 'Info' }}</span>
                </span>
                <span
                  v-if="item.isPinned"
                  class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-extrabold"
                >
                  <Pin class="h-3 w-3" aria-hidden="true" />
                  <span>Disematkan</span>
                </span>
                <span
                  v-if="isExpired(item.expiresAt)"
                  class="inline-flex items-center px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200/70 text-[10px] font-extrabold"
                >
                  Kedaluwarsa
                </span>
              </div>
              <span class="text-[10px] font-semibold text-gray-400 tabular-nums shrink-0">
                {{ formatTime(item.createdAt) }}
              </span>
            </div>

            <div class="space-y-1">
              <h2 class="text-xs font-black text-gray-900 leading-snug">
                {{ item.title }}
              </h2>
              <p class="text-[11px] text-gray-600 leading-relaxed line-clamp-3 whitespace-pre-line">
                {{ item.body }}
              </p>
            </div>

            <div
              v-if="item.targetPath || item.expiresAt"
              class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px]"
            >
              <span v-if="item.targetPath" class="font-mono text-gray-500">
                Tujuan: {{ item.targetPath }}
              </span>
              <span
                v-if="item.expiresAt"
                class="font-medium tabular-nums"
                :class="isExpired(item.expiresAt) ? 'text-rose-700' : 'text-amber-800'"
              >
                Berakhir: {{ formatTime(item.expiresAt) }}
              </span>
            </div>

            <div class="pt-2 flex items-center justify-end gap-2 border-t border-gray-100">
              <button
                type="button"
                :disabled="Boolean(mutatingId)"
                @click="handleTogglePin(item)"
                class="relative after:absolute after:-inset-1.5 h-8 px-2.5 rounded-xl border border-gray-200 bg-white text-[11px] font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
              >
                <PinOff v-if="item.isPinned" class="h-3 w-3" aria-hidden="true" />
                <Pin v-else class="h-3 w-3" aria-hidden="true" />
                <span>{{ item.isPinned ? 'Lepas Sematan' : 'Sematkan' }}</span>
              </button>

              <button
                type="button"
                :disabled="Boolean(mutatingId)"
                @click="deleteTarget = item"
                class="relative after:absolute after:-inset-1.5 h-8 px-2.5 rounded-xl border border-rose-200 bg-white text-[11px] font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"
              >
                <Trash2 class="h-3 w-3" aria-hidden="true" />
                <span>Hapus</span>
              </button>
            </div>
          </div>
        </article>
      </div>

      <div
        v-else
        class="py-14 px-6 rounded-2xl bg-white border border-gray-200/80 text-center space-y-2.5"
      >
        <div
          class="h-12 w-12 mx-auto rounded-2xl bg-[#F3F7F4] text-gray-400 flex items-center justify-center"
        >
          <Megaphone class="h-6 w-6" aria-hidden="true" />
        </div>
        <p class="text-xs font-extrabold text-gray-800">
          Belum ada broadcast
        </p>
        <p class="text-[11px] text-gray-500">
          Buat broadcast baru untuk mengirim promo atau pengumuman ke pelanggan.
        </p>
      </div>
    </main>

    <!-- 1 Sticky Bottom Primary CTA -->
    <div
      class="fixed bottom-0 inset-x-0 z-30 max-w-md mx-auto px-4 py-3 bg-[#F3F7F4]/95 backdrop-blur-md border-t border-[#DFE7E1]"
    >
      <button
        type="button"
        @click="router.push('/admin/broadcasts/new')"
        class="w-full h-12 rounded-full bg-[#0F3822] text-white text-xs font-extrabold hover:bg-[#174E31] active:scale-[0.99] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-[background-color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F3822]"
      >
        <Plus class="h-4 w-4" aria-hidden="true" />
        <span>Buat Broadcast</span>
      </button>
    </div>

    <!-- BottomSheet Konfirmasi Hapus Broadcast -->
    <BottomSheet
      v-model:open="isDeleteSheetOpen"
      title="Hapus Broadcast?"
      :description="
        deleteTarget
          ? `Broadcast &quot;${deleteTarget.title}&quot; akan dihapus permanen dari daftar notifikasi pelanggan.`
          : ''
      "
      show-close-button
      close-label="Tutup konfirmasi hapus"
    >
      <template #footer="{ close }">
        <div class="grid grid-cols-2 gap-2.5 pt-3 border-t border-gray-100">
          <button
            type="button"
            :disabled="Boolean(mutatingId)"
            @click="close"
            class="h-11 rounded-2xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            Batal
          </button>
          <button
            type="button"
            :disabled="Boolean(mutatingId)"
            @click="handleDeleteBroadcast"
            class="h-11 rounded-2xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-[background-color,opacity] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-rose-600"
          >
            <Loader2 v-if="mutatingId" class="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>{{ mutatingId ? 'Menghapus...' : 'Ya, Hapus' }}</span>
          </button>
        </div>
      </template>
    </BottomSheet>
  </div>
</template>
