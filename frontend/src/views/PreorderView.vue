<script setup lang="ts">
import { onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, CalendarClock, Coffee } from 'lucide-vue-next';

const router = useRouter();

function handleBack() {
  if (typeof window !== 'undefined' && window.history.length > 1) {
    router.back();
  } else {
    router.push('/menu');
  }
}

onMounted(() => {
  window.scrollTo({ top: 0, behavior: 'instant' });
});
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 pb-24 max-w-md mx-auto relative select-none">
    <!-- HEADER SUB-NAVIGASI -->
    <header class="sticky top-0 z-40 px-4 py-3 bg-[#F3F7F4]/95 backdrop-blur-md border-b border-[#DFE7E1] flex items-center justify-between gap-3">
      <button
        type="button"
        @click="handleBack"
        class="h-9 px-3 rounded-full bg-white border border-gray-200/90 text-xs font-bold text-gray-700 flex items-center gap-1.5 hover:bg-gray-50 active:scale-95 transition-transform duration-150 cursor-pointer shadow-2xs shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <ArrowLeft class="h-3.5 w-3.5" />
        <span>Kembali</span>
      </button>

      <div class="text-center min-w-0">
        <h1 class="text-sm font-black tracking-tight text-gray-900 truncate">Pre-Order</h1>
        <p class="text-[10px] font-semibold text-gray-500 truncate">Sangray Roastery</p>
      </div>

      <div class="w-[82px] shrink-0" aria-hidden="true" />
    </header>

    <!-- STATE JUJUR: FITUR PRE-ORDER SEDANG DISIAPKAN -->
    <main class="px-4 pt-8">
      <section
        aria-labelledby="po-coming-soon-title"
        class="rounded-3xl bg-white border border-gray-200/80 p-7 text-center space-y-4 shadow-sm"
      >
        <div class="w-14 h-14 rounded-2xl bg-[#EAF2EC] text-[#0F3822] flex items-center justify-center mx-auto">
          <CalendarClock class="h-7 w-7" />
        </div>

        <div class="space-y-1.5">
          <span class="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-[10px] font-extrabold uppercase tracking-wide">
            Segera Hadir
          </span>
          <h2 id="po-coming-soon-title" class="text-base font-black text-gray-900">
            Fitur Pre-Order Sedang Disiapkan
          </h2>
          <p class="text-xs text-gray-500 leading-relaxed max-w-xs mx-auto">
            Layanan pemesanan Pre-Order terjadwal belum tersedia saat ini. Anda tetap dapat memesan menu kopi dan sajian segar kami yang siap disiapkan hari ini.
          </p>
        </div>

        <div class="pt-1 flex flex-col gap-2">
          <button
            type="button"
            @click="router.push('/menu')"
            class="w-full h-11 rounded-full bg-[#0F3822] hover:bg-[#174E31] active:scale-[0.99] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-[transform,background-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
          >
            <Coffee class="h-4 w-4" />
            <span>Lihat Katalog Utama</span>
          </button>
          <button
            type="button"
            @click="router.push('/')"
            class="w-full h-10 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
          >
            Kembali ke Beranda
          </button>
        </div>
      </section>
    </main>
  </div>
</template>
