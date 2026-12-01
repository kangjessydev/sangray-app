<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  ArrowLeft,
  ArrowRight,
  BellOff,
  BellRing,
  CheckCheck,
  Info,
  Loader2,
  Pin,
  ReceiptText,
  RefreshCw,
  Tag,
} from 'lucide-vue-next';
import {
  useNotificationStore,
  type GuestNotificationViewItem,
  type NotificationCategory,
} from '@/stores/notifications';
import { useToastStore } from '@/stores/toast';
import {
  disableWebPush,
  enableWebPush,
  inspectWebPushStatus,
  type WebPushStatus,
} from '@/utils/webPush';
import { safeFormatDateWib, safeFormatTimeWib } from '@/utils/orderHelper';

const router = useRouter();
const notificationStore = useNotificationStore();
const toastStore = useToastStore();

const activeTab = ref<NotificationCategory>('promo');
const pushStatus = ref<WebPushStatus>('unsupported');
const isTogglingPush = ref(false);

const activeItems = computed(() =>
  activeTab.value === 'promo'
    ? notificationStore.promoItems
    : notificationStore.infoItems,
);

const activeTabUnread = computed(() =>
  activeTab.value === 'promo'
    ? notificationStore.promoUnreadCount
    : notificationStore.infoUnreadCount,
);

function handleGoBack() {
  if (window.history.length > 1) {
    router.back();
  } else {
    router.push('/');
  }
}

function formatNotifTimestamp(iso: string): string {
  const datePart = safeFormatDateWib(iso);
  const timePart = safeFormatTimeWib(iso);
  if (datePart && timePart) return `${datePart} • ${timePart}`;
  return datePart || timePart || '';
}

function handleOpenItem(item: GuestNotificationViewItem) {
  notificationStore.markAsRead(item.id);
  if (item.targetPath && item.targetPath.startsWith('/') && !item.targetPath.startsWith('//')) {
    router.push(item.targetPath);
  }
}

async function handleEnablePush() {
  if (isTogglingPush.value) return;
  isTogglingPush.value = true;
  try {
    const res = await enableWebPush({
      mode: 'guest',
      guestDeviceId: notificationStore.guestDeviceId,
    });
    pushStatus.value = res.status;
    if (res.ok) {
      toastStore.success(res.message);
    } else {
      toastStore.error(res.message);
    }
  } catch (err) {
    toastStore.error(
      err instanceof Error ? err.message : 'Gagal mengaktifkan notifikasi push.',
    );
  } finally {
    isTogglingPush.value = false;
  }
}

async function handleDisablePush() {
  if (isTogglingPush.value) return;
  isTogglingPush.value = true;
  try {
    await disableWebPush('guest');
    pushStatus.value = 'unsubscribed';
    toastStore.success('Notifikasi push dinonaktifkan untuk perangkat ini.');
  } catch (err) {
    toastStore.error(
      err instanceof Error ? err.message : 'Gagal menonaktifkan notifikasi push.',
    );
  } finally {
    isTogglingPush.value = false;
  }
}

onMounted(async () => {
  void notificationStore.syncGuestNotifications(true);
  const inspected = await inspectWebPushStatus();
  pushStatus.value = inspected.status;
});
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 pb-10">
    <!-- 1. TOP HEADER BAR -->
    <header
      class="sticky top-0 z-40 px-4 py-3 bg-[#F3F7F4]/95 backdrop-blur-md border-b border-[#DFE7E1] flex items-center justify-between gap-3"
    >
      <button
        type="button"
        @click="handleGoBack"
        class="h-10 px-3 rounded-full bg-white border border-gray-200/90 text-xs font-bold text-gray-700 flex items-center gap-1.5 hover:bg-gray-50 active:scale-95 transition-[background-color,border-color,color,transform] duration-150 cursor-pointer shadow-2xs shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <ArrowLeft class="h-3.5 w-3.5" aria-hidden="true" />
        <span>Kembali</span>
      </button>

      <h1 class="text-sm font-black tracking-tight text-gray-900 truncate">
        Notifikasi
      </h1>

      <button
        type="button"
        :disabled="notificationStore.isLoading"
        @click="notificationStore.syncGuestNotifications(true)"
        class="h-10 w-10 rounded-full bg-white border border-gray-200/90 text-gray-700 flex items-center justify-center hover:bg-gray-50 active:scale-95 transition-[background-color,transform] duration-150 cursor-pointer shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
        aria-label="Muat ulang notifikasi"
      >
        <RefreshCw
          class="h-4 w-4"
          :class="notificationStore.isLoading ? 'animate-spin' : ''"
          aria-hidden="true"
        />
      </button>
    </header>

    <!-- 2. DUA TAB ALA ALFAGIFT (PROMO & INFO) -->
    <div
      role="tablist"
      aria-label="Kategori notifikasi"
      class="sticky top-[65px] z-30 bg-white border-b border-[#DFE7E1] grid grid-cols-2"
    >
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'promo'"
        @click="activeTab = 'promo'"
        class="relative h-12 flex items-center justify-center gap-2 text-xs font-extrabold transition-[color,background-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F3822]"
        :class="activeTab === 'promo' ? 'text-[#0F3822] bg-[#F3F7F4]/50' : 'text-gray-500 hover:text-gray-800'"
      >
        <Tag class="h-4 w-4" aria-hidden="true" />
        <span>Promo</span>
        <span
          v-if="notificationStore.promoUnreadCount > 0"
          class="h-5 min-w-5 px-1.5 rounded-full text-[10px] font-black flex items-center justify-center tabular-nums"
          :class="activeTab === 'promo' ? 'bg-[#0F3822] text-white' : 'bg-rose-100 text-rose-700'"
        >
          {{ notificationStore.promoUnreadCount }}
        </span>
        <span
          v-if="activeTab === 'promo'"
          class="absolute bottom-0 inset-x-4 h-0.5 rounded-full bg-[#0F3822]"
        />
      </button>

      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'info'"
        @click="activeTab = 'info'"
        class="relative h-12 flex items-center justify-center gap-2 text-xs font-extrabold transition-[color,background-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F3822]"
        :class="activeTab === 'info' ? 'text-[#0F3822] bg-[#F3F7F4]/50' : 'text-gray-500 hover:text-gray-800'"
      >
        <Info class="h-4 w-4" aria-hidden="true" />
        <span>Info</span>
        <span
          v-if="notificationStore.infoUnreadCount > 0"
          class="h-5 min-w-5 px-1.5 rounded-full text-[10px] font-black flex items-center justify-center tabular-nums"
          :class="activeTab === 'info' ? 'bg-[#0F3822] text-white' : 'bg-rose-100 text-rose-700'"
        >
          {{ notificationStore.infoUnreadCount }}
        </span>
        <span
          v-if="activeTab === 'info'"
          class="absolute bottom-0 inset-x-4 h-0.5 rounded-full bg-[#0F3822]"
        />
      </button>
    </div>

    <main class="px-4 pt-4 space-y-4">
      <!-- 3. KARTU OPT-IN RAMAH WEB PUSH (iOS 16.4+ PWA & Android) -->
      <section
        v-if="pushStatus === 'unsubscribed'"
        class="p-3.5 rounded-2xl bg-white border border-[#1B5E3B]/20 shadow-2xs flex items-center justify-between gap-3"
      >
        <div class="flex items-start gap-2.5 min-w-0">
          <div class="h-9 w-9 rounded-xl bg-[#E5ECE7] text-[#0F3822] flex items-center justify-center shrink-0">
            <BellRing class="h-4 w-4" aria-hidden="true" />
          </div>
          <div class="min-w-0">
            <p class="text-xs font-extrabold text-gray-900">Aktifkan Notifikasi Push</p>
            <p class="text-[11px] text-gray-600 leading-snug mt-0.5">
              Dapatkan pengumuman &amp; promo spesial Sangray langsung di perangkatmu.
            </p>
          </div>
        </div>
        <button
          type="button"
          :disabled="isTogglingPush"
          @click="handleEnablePush"
          class="h-10 px-3.5 rounded-xl bg-[#0F3822] text-white text-xs font-extrabold shrink-0 inline-flex items-center gap-1.5 hover:bg-[#14472C] disabled:opacity-60 transition-[background-color,opacity] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F3822]"
        >
          <Loader2 v-if="isTogglingPush" class="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          <span>Aktifkan</span>
        </button>
      </section>

      <section
        v-else-if="pushStatus === 'subscribed'"
        class="px-3.5 py-2.5 rounded-2xl bg-emerald-50/80 border border-emerald-200/80 flex items-center justify-between gap-3"
      >
        <div class="flex items-center gap-2 min-w-0">
          <BellRing class="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
          <p class="text-[11px] font-bold text-emerald-900 truncate">
            Notifikasi Push aktif di perangkat ini
          </p>
        </div>
        <button
          type="button"
          :disabled="isTogglingPush"
          @click="handleDisablePush"
          class="text-[11px] font-bold text-emerald-800 underline hover:text-emerald-950 shrink-0 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 rounded px-1"
        >
          Nonaktifkan
        </button>
      </section>

      <section
        v-else-if="pushStatus === 'denied'"
        class="p-3 rounded-2xl bg-amber-50 border border-amber-200/80 text-[11px] text-amber-950 leading-relaxed"
      >
        <p class="font-extrabold">Izin Notifikasi Diblokir Browser</p>
        <p class="mt-0.5">
          Aktifkan kembali izin notifikasi untuk situs ini di pengaturan browser agar promo &amp; pengumuman dapat diterima.
        </p>
      </section>

      <section
        v-else-if="pushStatus === 'ios_needs_install'"
        class="p-3 rounded-2xl bg-amber-50 border border-amber-200/80 text-[11px] text-amber-950 leading-relaxed"
      >
        <p class="font-extrabold">Tips Pengguna iPhone / iPad</p>
        <p class="mt-0.5">
          Ketuk tombol <strong>Bagikan (Share)</strong> lalu pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong> untuk mengaktifkan notifikasi push di iOS.
        </p>
      </section>

      <!-- 4. BAR STATUS UNREAD + TANDAI DIBACA -->
      <div class="flex items-center justify-between gap-3 px-0.5">
        <p class="text-xs font-semibold text-gray-600 truncate">
          <template v-if="activeTabUnread > 0">
            <span class="font-black text-gray-900 tabular-nums">{{ activeTabUnread }}</span> belum dibaca
          </template>
          <template v-else>
            Semua pesan {{ activeTab === 'promo' ? 'Promo' : 'Info' }} sudah dibaca
          </template>
        </p>

        <button
          v-if="activeTabUnread > 0"
          type="button"
          @click="notificationStore.markAllAsRead(activeTab)"
          class="inline-flex items-center gap-1 text-[11px] font-bold text-[#0F3822] hover:underline cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] rounded px-1"
        >
          <CheckCheck class="h-3.5 w-3.5" aria-hidden="true" />
          <span>Tandai Dibaca</span>
        </button>
      </div>

      <!-- 5. ERROR / LOADING / LIST / EMPTY -->
      <div
        v-if="notificationStore.loadError"
        class="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-2.5"
      >
        <p class="font-bold">Gagal memuat notifikasi</p>
        <p>{{ notificationStore.loadError }}</p>
        <button
          type="button"
          @click="notificationStore.syncGuestNotifications(true)"
          class="px-4 py-2 rounded-full bg-rose-700 text-white text-[11px] font-bold hover:bg-rose-800 active:scale-95 transition-transform cursor-pointer"
        >
          Coba Lagi
        </button>
      </div>

      <div
        v-else-if="notificationStore.isLoading && activeItems.length === 0"
        class="space-y-3"
      >
        <div
          v-for="n in 3"
          :key="n"
          class="p-4 rounded-2xl bg-white border border-gray-100 space-y-2.5 animate-pulse"
        >
          <div class="h-3.5 w-1/3 rounded bg-gray-200" />
          <div class="h-3 w-full rounded bg-gray-100" />
          <div class="h-3 w-2/3 rounded bg-gray-100" />
        </div>
      </div>

      <div v-else-if="activeItems.length > 0" class="space-y-3">
        <article
          v-for="item in activeItems"
          :key="item.id"
          class="rounded-2xl bg-white border overflow-hidden shadow-2xs transition-[border-color,background-color] duration-150"
          :class="item.read ? 'border-gray-200/80' : 'border-[#0F3822]/30 bg-[#FAFDFB]'"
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
                  v-if="item.isPinned"
                  class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-extrabold"
                >
                  <Pin class="h-3 w-3" aria-hidden="true" />
                  <span>Disematkan</span>
                </span>
                <span
                  v-if="item.audience === 'guest_order'"
                  class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-[10px] font-extrabold"
                >
                  <ReceiptText class="h-3 w-3" aria-hidden="true" />
                  <span>Status Pesanan</span>
                </span>
                <span
                  v-if="!item.read"
                  class="h-2 w-2 rounded-full bg-rose-500 shrink-0"
                  aria-label="Belum dibaca"
                />
              </div>

              <span class="text-[10px] font-semibold text-gray-400 tabular-nums shrink-0">
                {{ formatNotifTimestamp(item.createdAt) }}
              </span>
            </div>

            <div class="space-y-1">
              <h2 class="text-xs font-black text-gray-900 leading-snug">
                {{ item.title }}
              </h2>
              <p class="text-[11px] text-gray-600 leading-relaxed whitespace-pre-line">
                {{ item.body }}
              </p>
            </div>

            <div class="pt-1 flex items-center justify-between gap-2">
              <button
                v-if="item.targetPath"
                type="button"
                @click="handleOpenItem(item)"
                class="h-9 px-3 rounded-xl bg-[#0F3822] text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 hover:bg-[#14472C] transition-[background-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
              >
                <span>{{ item.category === 'promo' ? 'Lihat Promo' : 'Lihat Detail' }}</span>
                <ArrowRight class="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                v-else-if="!item.read"
                type="button"
                @click="notificationStore.markAsRead(item.id)"
                class="text-[11px] font-bold text-[#0F3822] hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] rounded px-1"
              >
                Tandai sudah dibaca
              </button>
            </div>
          </div>
        </article>
      </div>

      <div
        v-else
        class="py-14 px-6 rounded-3xl bg-white border border-gray-200/80 text-center space-y-2.5"
      >
        <div class="h-12 w-12 mx-auto rounded-2xl bg-[#F3F7F4] text-gray-400 flex items-center justify-center">
          <BellOff class="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 class="text-sm font-black text-gray-900">
          Belum ada notifikasi {{ activeTab === 'promo' ? 'Promo' : 'Info' }}
        </h2>
        <p class="text-xs text-gray-500 max-w-xs mx-auto leading-relaxed">
          {{
            activeTab === 'promo'
              ? 'Promo spesial dan penawaran terbaru dari Sangray akan muncul di sini.'
              : 'Informasi penting dan pembaruan status pesanan Anda akan tampil di sini.'
          }}
        </p>
      </div>
    </main>
  </div>
</template>
