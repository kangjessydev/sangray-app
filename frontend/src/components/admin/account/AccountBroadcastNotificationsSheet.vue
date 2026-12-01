<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import { Loader2, Megaphone, Pin, Send, Upload } from 'lucide-vue-next';
import BottomSheet from '@/components/BottomSheet.vue';
import { useToastStore } from '@/stores/toast';
import { compressImageToWebpDataUrl, isAllowedRasterImageFile } from '@/utils/imageWebp';
import {
  createAdminBroadcastApi,
  fetchAdminBroadcasts,
  type ServerNotificationCategory,
  type ServerNotificationItem,
} from '@/utils/notificationsApi';
import { safeFormatDateWib, safeFormatTimeWib } from '@/utils/orderHelper';

const props = defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
}>();

const toastStore = useToastStore();
const broadcasts = ref<ServerNotificationItem[]>([]);
const isLoading = ref(false);
const isSending = ref(false);
const isUploadingImg = ref(false);

const form = reactive({
  category: 'promo' as ServerNotificationCategory,
  title: '',
  body: '',
  imageUrl: '',
  targetPath: '/promo',
  isPinned: false,
  sendPush: true,
});

async function loadBroadcasts() {
  isLoading.value = true;
  try {
    broadcasts.value = await fetchAdminBroadcasts(20);
  } catch (err) {
    toastStore.error(
      err instanceof Error ? err.message : 'Gagal memuat riwayat broadcast.',
    );
  } finally {
    isLoading.value = false;
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      void loadBroadcasts();
    }
  },
  { immediate: true },
);

async function handleImageUpload(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (!isAllowedRasterImageFile(file)) {
    toastStore.error('Format gambar harus PNG, JPG, atau WebP.');
    return;
  }
  isUploadingImg.value = true;
  try {
    const compressed = await compressImageToWebpDataUrl(file, {
      maxWidth: 1080,
      maxHeight: 608,
      maxSizeKb: 450,
    });
    form.imageUrl = compressed.dataUrl;
    toastStore.success(`Gambar terkompres (${compressed.sizeKb} KB).`);
  } catch (err) {
    toastStore.error(err instanceof Error ? err.message : 'Gagal memproses gambar.');
  } finally {
    isUploadingImg.value = false;
  }
}

async function handleSubmit() {
  if (isSending.value) return;
  if (form.title.trim().length < 2) {
    toastStore.error('Judul notifikasi minimal 2 karakter.');
    return;
  }
  if (form.body.trim().length < 2) {
    toastStore.error('Isi pesan notifikasi minimal 2 karakter.');
    return;
  }
  const cleanTarget = form.targetPath.trim();
  if (cleanTarget && (!cleanTarget.startsWith('/') || cleanTarget.startsWith('//'))) {
    toastStore.error('Tautan tujuan harus diawali "/" (mis. /promo atau /menu).');
    return;
  }

  isSending.value = true;
  try {
    const res = await createAdminBroadcastApi({
      category: form.category,
      title: form.title.trim(),
      body: form.body.trim(),
      imageUrl: form.imageUrl.trim() || null,
      targetPath: cleanTarget || null,
      isPinned: form.isPinned,
      sendPush: form.sendPush,
    });
    broadcasts.value = [res.notification, ...broadcasts.value];
    form.title = '';
    form.body = '';
    form.imageUrl = '';
    form.isPinned = false;
    const pushNote = res.push.enabled
      ? ` (Terkirim ke ${res.push.sent}/${res.push.attempted} perangkat)`
      : ' (Tersimpan di Notifikasi Aplikasi)';
    toastStore.success(`Broadcast berhasil dikirim!${pushNote}`);
  } catch (err) {
    toastStore.error(err instanceof Error ? err.message : 'Gagal mengirim broadcast.');
  } finally {
    isSending.value = false;
  }
}

function formatTime(iso: string): string {
  const d = safeFormatDateWib(iso);
  const t = safeFormatTimeWib(iso);
  return d && t ? `${d} • ${t}` : d || t || '';
}
</script>

<template>
  <BottomSheet
    :open="open"
    title="Broadcast Notifikasi"
    description="Kirim info atau promo langsung ke halaman Notifikasi pelanggan."
    :show-close-button="true"
    close-label="Tutup panel broadcast"
    expandable
    initial-snap="full"
    content-class="px-5 pt-4 pb-6"
    @update:open="emit('update:open', $event)"
  >
    <div class="space-y-5 pb-2">
      <form id="broadcast-notification-form" class="space-y-3.5" @submit.prevent="handleSubmit">
        <!-- Pilih Tab Kategori (Pill Buttons) -->
        <div>
          <p class="text-[11px] font-bold text-gray-700 mb-1.5">Tab Kategori *</p>
          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              class="h-10 rounded-2xl border text-xs font-bold transition-colors cursor-pointer"
              :class="
                form.category === 'promo'
                  ? 'bg-[#0F3822] text-white border-[#0F3822]'
                  : 'bg-[#F7FAF8] text-gray-700 border-gray-200 hover:bg-white'
              "
              @click="form.category = 'promo'"
            >
              Promo
            </button>
            <button
              type="button"
              class="h-10 rounded-2xl border text-xs font-bold transition-colors cursor-pointer"
              :class="
                form.category === 'info'
                  ? 'bg-[#0F3822] text-white border-[#0F3822]'
                  : 'bg-[#F7FAF8] text-gray-700 border-gray-200 hover:bg-white'
              "
              @click="form.category = 'info'"
            >
              Info
            </button>
          </div>
        </div>

        <div>
          <label for="bc-title" class="block text-[11px] font-bold text-gray-700 mb-1.5">
            Judul Notifikasi *
          </label>
          <input
            id="bc-title"
            v-model="form.title"
            type="text"
            maxlength="140"
            placeholder="mis. Diskon Kopi Susu Sore Ini!"
            class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-medium text-gray-900 placeholder:text-gray-400 focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15 transition-colors"
          />
        </div>

        <div>
          <label for="bc-body" class="block text-[11px] font-bold text-gray-700 mb-1.5">
            Isi Pesan *
          </label>
          <textarea
            id="bc-body"
            v-model="form.body"
            rows="3"
            placeholder="Tulis informasi singkat & jelas untuk pelanggan..."
            class="w-full px-3.5 py-2.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-medium text-gray-900 placeholder:text-gray-400 focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15 transition-colors"
          />
        </div>

        <div>
          <label for="bc-target" class="block text-[11px] font-bold text-gray-700 mb-1.5">
            Halaman Tujuan Saat Diklik (Opsional)
          </label>
          <input
            id="bc-target"
            v-model="form.targetPath"
            type="text"
            placeholder="/promo atau /menu"
            class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-mono text-gray-900 placeholder:text-gray-400 focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15 transition-colors"
          />
        </div>

        <div>
          <label for="bc-image" class="block text-[11px] font-bold text-gray-700 mb-1.5">
            Gambar Banner (Opsional)
          </label>
          <div class="flex items-center gap-2">
            <input
              id="bc-image"
              v-model="form.imageUrl"
              type="text"
              placeholder="Tempel tautan atau unggah gambar"
              class="flex-1 h-10 px-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs focus:outline-none focus:bg-white focus:border-[#0F3822]"
            />
            <label
              class="h-10 px-3.5 rounded-2xl bg-[#0F3822] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 hover:bg-[#14472C] transition-colors"
            >
              <Loader2 v-if="isUploadingImg" class="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <Upload v-else class="h-3.5 w-3.5" aria-hidden="true" />
              <span>Unggah</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                class="hidden"
                @change="handleImageUpload"
              />
            </label>
          </div>
          <img
            v-if="form.imageUrl"
            :src="form.imageUrl"
            alt="Pratinjau gambar broadcast"
            width="320"
            height="180"
            class="mt-2.5 w-full max-w-[260px] aspect-video object-cover rounded-2xl border border-gray-200 bg-gray-50"
          />
        </div>

        <!-- Opsi Switch -->
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80">
            <div>
              <p class="text-xs font-bold text-amber-950">Sematkan di Paling Atas</p>
              <p class="text-[10px] text-amber-800">
                Tetap tampil untuk semua pelanggan, termasuk pengunjung baru.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              :aria-checked="form.isPinned"
              aria-label="Sematkan notifikasi di paling atas"
              class="relative inline-flex h-6 w-11 p-0.5 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
              :class="form.isPinned ? 'bg-[#0F3822]' : 'bg-amber-300/80'"
              @click="form.isPinned = !form.isPinned"
            >
              <span
                class="inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform"
                :class="form.isPinned ? 'translate-x-5' : 'translate-x-0'"
              />
            </button>
          </div>

          <div class="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#F7FAF8] border border-gray-200/80">
            <div>
              <p class="text-xs font-bold text-gray-900">Kirim Notifikasi ke Layar HP</p>
              <p class="text-[10px] text-gray-500">
                Muncul di perangkat pelanggan yang mengaktifkan notifikasi.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              :aria-checked="form.sendPush"
              aria-label="Kirim notifikasi ke layar HP"
              class="relative inline-flex h-6 w-11 p-0.5 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
              :class="form.sendPush ? 'bg-[#0F3822]' : 'bg-gray-300'"
              @click="form.sendPush = !form.sendPush"
            >
              <span
                class="inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform"
                :class="form.sendPush ? 'translate-x-5' : 'translate-x-0'"
              />
            </button>
          </div>
        </div>
      </form>

      <!-- Riwayat Broadcast -->
      <section class="pt-3 border-t border-gray-100 space-y-2.5">
        <div class="flex items-center justify-between">
          <h4 class="text-xs font-black text-gray-800 flex items-center gap-1.5">
            <Megaphone class="h-3.5 w-3.5 text-[#0F3822]" aria-hidden="true" />
            <span>Riwayat Broadcast Terakhir</span>
          </h4>
          <span class="text-[10px] font-bold text-gray-400 tabular-nums">
            {{ broadcasts.length }} item
          </span>
        </div>

        <div v-if="isLoading" class="py-4 text-center text-xs text-gray-400">
          Memuat riwayat...
        </div>
        <div v-else-if="broadcasts.length === 0" class="py-4 text-center text-xs text-gray-400">
          Belum ada broadcast yang dikirim.
        </div>
        <div v-else class="space-y-2">
          <div
            v-for="item in broadcasts"
            :key="item.id"
            class="p-3 rounded-2xl bg-[#F7FAF8] border border-gray-200/80 space-y-1"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span
                  class="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase"
                  :class="
                    item.category === 'promo'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-sky-100 text-sky-800'
                  "
                >
                  {{ item.category }}
                </span>
                <span
                  v-if="item.isPinned"
                  class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold"
                >
                  <Pin class="h-2.5 w-2.5" aria-hidden="true" />
                  Disematkan
                </span>
              </div>
              <span class="text-[10px] text-gray-400 tabular-nums">
                {{ formatTime(item.createdAt) }}
              </span>
            </div>
            <p class="text-xs font-bold text-gray-900">{{ item.title }}</p>
            <p class="text-[11px] text-gray-600 line-clamp-2">{{ item.body }}</p>
          </div>
        </div>
      </section>
    </div>

    <template #footer="{ close }">
      <div class="grid grid-cols-2 gap-2.5 pt-3 border-t border-gray-100">
        <button
          type="button"
          class="h-11 rounded-2xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-50 cursor-pointer transition-colors"
          @click="close"
        >
          Tutup
        </button>
        <button
          type="submit"
          form="broadcast-notification-form"
          :disabled="isSending"
          class="h-11 rounded-2xl bg-[#0F3822] text-white text-xs font-bold hover:bg-[#14472C] disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-[background-color,opacity]"
        >
          <Loader2 v-if="isSending" class="h-4 w-4 animate-spin" aria-hidden="true" />
          <Send v-else class="h-3.5 w-3.5" aria-hidden="true" />
          <span>{{ isSending ? 'Mengirim...' : 'Kirim Broadcast' }}</span>
        </button>
      </div>
    </template>
  </BottomSheet>
</template>
