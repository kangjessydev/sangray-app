<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Image as ImageIcon, Info, Link2, Loader2, Send, Tag, Trash2, Upload } from 'lucide-vue-next';
import BottomSheet from '@/components/BottomSheet.vue';
import DatePickerField from '@/components/DatePickerField.vue';
import StaffPageHeader from '@/components/StaffPageHeader.vue';
import { useToastStore } from '@/stores/toast';
import { compressImageToWebpDataUrl, isAllowedRasterImageFile } from '@/utils/imageWebp';
import {
  createAdminBroadcastApi,
  type ServerNotificationCategory,
} from '@/utils/notificationsApi';

const router = useRouter();
const toastStore = useToastStore();

const TARGET_PRESETS = [
  { label: 'Tanpa Tautan', path: '' },
  { label: 'Promo', path: '/promo' },
  { label: 'Menu', path: '/menu' },
] as const;

const isSending = ref(false);
const isConfirmSheetOpen = ref(false);
const isUploadingImg = ref(false);
const fileInputRef = ref<HTMLInputElement | null>(null);
const showImageUrlInput = ref(false);
const showCustomTargetInput = ref(false);
const imageLoadError = ref(false);
const compressedSizeKb = ref<number | null>(null);

const form = reactive({
  category: 'promo' as ServerNotificationCategory,
  title: '',
  body: '',
  imageUrl: '',
  targetPath: '/promo',
  expiresAt: '',
  isPinned: false,
  sendPush: true,
});

function getTodayWibYmd(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
}

const todayWibYmd = computed(() => getTodayWibYmd());

function parseWibDateTime(raw: string): Date | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let isoCandidate = trimmed;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    isoCandidate = `${trimmed}:00+07:00`;
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    isoCandidate = `${trimmed}T23:59:00+07:00`;
  }
  const dt = new Date(isoCandidate);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

const manualImageUrl = computed({
  get: () => (form.imageUrl.startsWith('data:') ? '' : form.imageUrl),
  set: (val: string) => {
    form.imageUrl = val;
    imageLoadError.value = false;
    compressedSizeKb.value = null;
  },
});

function selectCategory(category: ServerNotificationCategory): void {
  form.category = category;
  if (category === 'info' && form.targetPath.trim() === '/promo') {
    form.targetPath = '';
  } else if (category === 'promo' && form.targetPath.trim() === '') {
    form.targetPath = '/promo';
  }
}

function selectTargetPreset(path: string): void {
  form.targetPath = path;
  showCustomTargetInput.value = false;
}

function triggerImageUpload(): void {
  fileInputRef.value?.click();
}

function clearImage(): void {
  form.imageUrl = '';
  imageLoadError.value = false;
  compressedSizeKb.value = null;
}

async function handleImageUpload(event: Event): Promise<void> {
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
    imageLoadError.value = false;
    compressedSizeKb.value = compressed.sizeKb;
    toastStore.success(`Gambar terkompres (${compressed.sizeKb} KB).`);
  } catch (err) {
    toastStore.error(err instanceof Error ? err.message : 'Gagal memproses gambar.');
  } finally {
    isUploadingImg.value = false;
  }
}

function isValidBroadcastImageUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (/[\s\u0000-\u001f\u007f]/.test(trimmed)) return false;
  if (trimmed.startsWith('data:image/')) return true;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  return false;
}

function handleSubmit(): void {
  if (isSending.value || isUploadingImg.value) return;
  if (form.title.trim().length < 2) {
    toastStore.error('Judul notifikasi minimal 2 karakter.');
    return;
  }
  if (form.body.trim().length < 2) {
    toastStore.error('Isi pesan notifikasi minimal 2 karakter.');
    return;
  }
  if (!isValidBroadcastImageUrl(form.imageUrl)) {
    toastStore.error('URL gambar harus diawali https://, http://, atau /.');
    return;
  }
  const cleanTarget = form.targetPath.trim();
  if (
    cleanTarget &&
    (!cleanTarget.startsWith('/') ||
      cleanTarget.startsWith('//') ||
      cleanTarget.includes('\\') ||
      /[\u0000-\u001f\u007f]/.test(cleanTarget))
  ) {
    toastStore.error('Tautan tujuan harus diawali "/" (mis. /promo atau /menu).');
    return;
  }

  if (form.expiresAt.trim()) {
    const parsed = parseWibDateTime(form.expiresAt);
    if (!parsed || parsed.getTime() <= Date.now()) {
      toastStore.error('Waktu kedaluwarsa harus di masa depan (WIB).');
      return;
    }
  }

  isConfirmSheetOpen.value = true;
}

async function executeBroadcast(): Promise<void> {
  if (isSending.value || isUploadingImg.value) return;
  isConfirmSheetOpen.value = false;
  const cleanTarget = form.targetPath.trim();
  const parsedExpiresAt = form.expiresAt.trim() ? parseWibDateTime(form.expiresAt) : null;

  isSending.value = true;
  try {
    const res = await createAdminBroadcastApi({
      category: form.category,
      title: form.title.trim(),
      body: form.body.trim(),
      imageUrl: form.imageUrl.trim() || null,
      targetPath: cleanTarget || null,
      expiresAt: parsedExpiresAt ? parsedExpiresAt.toISOString() : null,
      isPinned: form.isPinned,
      sendPush: form.sendPush,
    });
    const pushNote = !form.sendPush
      ? ' (Tersimpan di Notifikasi Aplikasi)'
      : res.push.queued
        ? ' (Web Push diproses di latar belakang)'
        : res.push.enabled
          ? ` (Terkirim ke ${res.push.sent}/${res.push.attempted} perangkat)`
          : ' (Tersimpan di Notifikasi Aplikasi)';
    toastStore.success(`Broadcast berhasil dikirim!${pushNote}`);
    await router.replace('/admin/broadcasts');
  } catch (err) {
    toastStore.error(err instanceof Error ? err.message : 'Gagal mengirim broadcast.');
  } finally {
    isSending.value = false;
  }
}
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 pb-28">
    <StaffPageHeader
      title="Buat Broadcast"
      subtitle="Kirim promo atau info ke halaman Notifikasi pelanggan"
      show-back
      back-label="Kembali ke Riwayat Broadcast"
      @back="router.push('/admin/broadcasts')"
    />

    <main class="max-w-md mx-auto px-4 pt-4">
      <form id="admin-broadcast-create-form" class="space-y-4" @submit.prevent="handleSubmit">
        <!-- Kartu 1: Komposisi Pesan -->
        <section class="p-4 rounded-2xl bg-white border border-gray-200/80 shadow-2xs space-y-3.5">
          <div>
            <p class="text-[11px] font-bold text-gray-700 mb-1.5">Tab Kategori *</p>
            <div class="grid grid-cols-2 gap-2">
              <button
                type="button"
                class="h-11 rounded-2xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
                :class="
                  form.category === 'promo'
                    ? 'bg-[#EAF1EC] text-[#0F3822] border-[#0F3822]/40'
                    : 'bg-[#F7FAF8] text-gray-700 border-gray-200 hover:bg-white'
                "
                @click="selectCategory('promo')"
              >
                <Tag class="h-4 w-4" aria-hidden="true" />
                <span>Promo</span>
              </button>
              <button
                type="button"
                class="h-11 rounded-2xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
                :class="
                  form.category === 'info'
                    ? 'bg-[#EAF1EC] text-[#0F3822] border-[#0F3822]/40'
                    : 'bg-[#F7FAF8] text-gray-700 border-gray-200 hover:bg-white'
                "
                @click="selectCategory('info')"
              >
                <Info class="h-4 w-4" aria-hidden="true" />
                <span>Info</span>
              </button>
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between mb-1.5">
              <label for="bc-title" class="block text-[11px] font-bold text-gray-700">
                Judul Notifikasi *
              </label>
              <span class="text-[10px] font-semibold text-gray-400 tabular-nums">
                {{ form.title.length }}/140
              </span>
            </div>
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
            <div class="flex items-center justify-between mb-1.5">
              <label for="bc-body" class="block text-[11px] font-bold text-gray-700">
                Isi Pesan *
              </label>
              <span class="text-[10px] font-semibold text-gray-400 tabular-nums">
                {{ form.body.length }}/1000
              </span>
            </div>
            <textarea
              id="bc-body"
              v-model="form.body"
              rows="4"
              maxlength="1000"
              placeholder="Tulis informasi singkat & jelas untuk pelanggan..."
              class="w-full px-3.5 py-2.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-medium text-gray-900 placeholder:text-gray-400 focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15 transition-colors"
            />
          </div>

          <div class="space-y-2">
            <label class="block text-[11px] font-bold text-gray-700">
              Halaman Tujuan Saat Diklik (Opsional)
            </label>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="preset in TARGET_PRESETS"
                :key="preset.label"
                type="button"
                @click="selectTargetPreset(preset.path)"
                class="h-9 px-3 rounded-full text-[11px] font-bold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
                :class="
                  !showCustomTargetInput && form.targetPath.trim() === preset.path
                    ? 'bg-[#EAF1EC] text-[#0F3822] border-[#0F3822]/40'
                    : 'bg-[#F7FAF8] text-gray-700 border-gray-200 hover:bg-white'
                "
              >
                {{ preset.label }}
              </button>
            </div>
            <div class="space-y-2">
              <button
                type="button"
                @click="showCustomTargetInput = !showCustomTargetInput"
                class="relative after:absolute after:-inset-2 text-[11px] font-bold text-[#0F3822] hover:underline inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] rounded px-1"
              >
                <Link2 class="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {{
                    showCustomTargetInput
                      ? 'Sembunyikan input rute kustom'
                      : 'Atau ketik rute kustom'
                  }}
                </span>
              </button>
              <input
                v-if="showCustomTargetInput"
                id="bc-target"
                v-model="form.targetPath"
                type="text"
                maxlength="255"
                placeholder="/promo atau /menu"
                aria-label="Rute tujuan kustom"
                class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-mono text-gray-900 placeholder:text-gray-400 focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15 transition-colors"
              />
            </div>
          </div>

          <div>
            <label for="bc-expires" class="block text-[11px] font-bold text-gray-700 mb-1.5">
              Kedaluwarsa Pada (Opsional)
            </label>
            <DatePickerField
              id="bc-expires"
              v-model="form.expiresAt"
              with-time
              default-time="23:59"
              :min-value="todayWibYmd"
              :nested="false"
              title="Kedaluwarsa Pada"
              placeholder="Pilih tanggal &amp; jam (opsional)"
            />
          </div>

          <div class="space-y-2">
            <label class="block text-[11px] font-bold text-gray-700">
              Gambar Banner (Opsional)
            </label>

            <input
              ref="fileInputRef"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              class="hidden"
              @change="handleImageUpload"
            />

            <!-- Kondisi Terisi: Preview Penuh + Overlay Aksi -->
            <div
              v-if="form.imageUrl && !imageLoadError"
              class="relative aspect-video w-full rounded-2xl overflow-hidden border border-gray-200 bg-gray-50"
            >
              <img
                :src="form.imageUrl"
                alt="Pratinjau gambar broadcast"
                width="640"
                height="360"
                class="w-full h-full object-cover"
                @error="imageLoadError = true"
              />

              <div class="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                <button
                  type="button"
                  :disabled="isUploadingImg"
                  @click="triggerImageUpload"
                  class="h-8 px-3 rounded-full bg-black/60 hover:bg-black/75 active:scale-95 text-white text-[11px] font-bold inline-flex items-center gap-1.5 backdrop-blur-xs transition-[transform,background-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                >
                  <Loader2 v-if="isUploadingImg" class="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <Upload v-else class="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Ganti Foto</span>
                </button>
                <button
                  type="button"
                  aria-label="Hapus gambar banner"
                  @click="clearImage"
                  class="h-8 w-8 rounded-full bg-black/60 hover:bg-rose-600 active:scale-95 text-white flex items-center justify-center backdrop-blur-xs transition-[transform,background-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                >
                  <Trash2 class="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <div
                v-if="compressedSizeKb !== null"
                class="absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-full bg-black/60 text-white text-[10px] font-bold tabular-nums backdrop-blur-xs"
              >
                WebP • {{ compressedSizeKb }} KB
              </div>
            </div>

            <!-- Kondisi Kosong / Error: Tap-to-Upload -->
            <button
              v-else
              type="button"
              :disabled="isUploadingImg"
              @click="triggerImageUpload"
              class="aspect-video w-full rounded-2xl border-2 border-dashed border-gray-200 bg-[#F7FAF8] hover:border-[#0F3822]/40 hover:bg-[#F3F7F4] active:scale-[0.99] flex flex-col items-center justify-center px-4 text-center space-y-2 transition-[transform,background-color,border-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
            >
              <div
                class="w-11 h-11 rounded-2xl bg-white border border-gray-200/80 text-[#0F3822] flex items-center justify-center shadow-2xs"
              >
                <Loader2 v-if="isUploadingImg" class="w-5 h-5 animate-spin" aria-hidden="true" />
                <ImageIcon v-else class="w-5 h-5" aria-hidden="true" />
              </div>
              <div class="space-y-0.5">
                <p class="text-xs font-bold text-gray-800">
                  {{
                    isUploadingImg
                      ? 'Mengompres ke WebP...'
                      : imageLoadError
                        ? 'URL gambar gagal dimuat — ketuk untuk unggah'
                        : 'Ketuk untuk unggah gambar banner'
                  }}
                </p>
                <p class="text-[11px] text-gray-500">
                  Otomatis resize &amp; konversi WebP ringan
                </p>
              </div>
            </button>

            <!-- Progressive Disclosure Link URL Opsional -->
            <div class="space-y-2">
              <button
                type="button"
                @click="showImageUrlInput = !showImageUrlInput"
                class="relative after:absolute after:-inset-2 text-[11px] font-bold text-[#0F3822] hover:underline inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] rounded px-1"
              >
                <Link2 class="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {{
                    showImageUrlInput
                      ? 'Sembunyikan input link URL'
                      : 'Atau tempel link gambar (URL)'
                  }}
                </span>
              </button>

              <input
                v-if="showImageUrlInput"
                id="bc-image"
                v-model="manualImageUrl"
                type="text"
                inputmode="url"
                placeholder="https://contoh.com/banner-promo.webp atau /banners/..."
                aria-label="URL gambar banner"
                class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-semibold text-gray-900 placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
              />
            </div>
          </div>
        </section>

        <!-- Kartu 2: Pengaturan Pengiriman (Flat Rhythm, Netral) -->
        <section class="rounded-2xl bg-white border border-gray-200/80 shadow-2xs overflow-hidden">
          <div class="flex items-center justify-between gap-3 p-4">
            <div class="min-w-0">
              <p class="text-xs font-bold text-gray-900">Sematkan di Paling Atas</p>
              <p class="text-[11px] text-gray-500 mt-0.5">
                Tetap tampil untuk semua pelanggan, termasuk pengunjung baru.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              :aria-checked="form.isPinned"
              aria-label="Sematkan notifikasi di paling atas"
              class="relative inline-flex h-6 w-11 p-0.5 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-1"
              :class="form.isPinned ? 'bg-[#0F3822]' : 'bg-gray-300'"
              @click="form.isPinned = !form.isPinned"
            >
              <span
                class="inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform"
                :class="form.isPinned ? 'translate-x-5' : 'translate-x-0'"
              />
            </button>
          </div>

          <div class="flex items-center justify-between gap-3 p-4 border-t border-gray-100">
            <div class="min-w-0">
              <p class="text-xs font-bold text-gray-900">Kirim Notifikasi ke Layar HP</p>
              <p class="text-[11px] text-gray-500 mt-0.5">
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
        </section>
      </form>
    </main>

    <!-- 1 Sticky Bottom Primary CTA -->
    <div
      class="fixed bottom-0 inset-x-0 z-30 max-w-md mx-auto px-4 py-3 bg-[#F3F7F4]/95 backdrop-blur-md border-t border-[#DFE7E1]"
    >
      <button
        type="submit"
        form="admin-broadcast-create-form"
        :disabled="isSending || isUploadingImg"
        class="w-full h-12 rounded-full bg-[#0F3822] text-white text-xs font-extrabold hover:bg-[#174E31] disabled:opacity-60 active:scale-[0.99] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-[background-color,opacity,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F3822]"
      >
        <Loader2 v-if="isSending" class="h-4 w-4 animate-spin" aria-hidden="true" />
        <Send v-else class="h-3.5 w-3.5" aria-hidden="true" />
        <span>{{ isSending ? 'Mengirim...' : 'Kirim Broadcast' }}</span>
      </button>
    </div>

    <BottomSheet
      v-model:open="isConfirmSheetOpen"
      title="Konfirmasi Kirim Broadcast"
    >
      <div class="space-y-3 text-xs text-gray-700">
        <p class="leading-relaxed">
          Pastikan pesan sudah benar sebelum dikirim ke halaman Notifikasi seluruh pelanggan.
        </p>
        <div class="rounded-2xl bg-[#F7FAF8] border border-gray-200/80 p-3 space-y-1.5">
          <p class="font-extrabold text-gray-900">{{ form.title.trim() }}</p>
          <p class="text-[11px] text-gray-600">
            Kategori: <span class="font-bold uppercase">{{ form.category }}</span> •
            Web Push: <span class="font-bold">{{ form.sendPush ? 'Aktif' : 'Nonaktif' }}</span>
          </p>
        </div>
      </div>
      <template #footer>
        <div class="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            class="h-11 rounded-full bg-gray-100 text-gray-800 text-xs font-bold hover:bg-gray-200 cursor-pointer"
            @click="isConfirmSheetOpen = false"
          >
            Batal
          </button>
          <button
            type="button"
            class="h-11 rounded-full bg-[#0F3822] text-white text-xs font-extrabold hover:bg-[#174E31] cursor-pointer"
            @click="executeBroadcast"
          >
            Ya, Kirim Broadcast
          </button>
        </div>
      </template>
    </BottomSheet>
  </div>
</template>
