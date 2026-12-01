<script setup lang="ts">
import { RouterLink, useRouter } from 'vue-router';
import { ArrowLeft, Compass, Home } from 'lucide-vue-next';

const router = useRouter();

function handleBack() {
  if (window.history.length > 1) {
    router.back();
    return;
  }
  router.replace('/');
}
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 flex flex-col justify-center px-5 py-10 max-w-md mx-auto">
    <div class="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 sm:p-7 text-center">
      <div class="w-14 h-14 rounded-2xl bg-[#0F3822]/10 text-[#0F3822] flex items-center justify-center mx-auto mb-5">
        <Compass class="w-7 h-7" aria-hidden="true" />
      </div>

      <p class="text-xs font-bold uppercase tracking-widest text-[#0F3822]/70 tabular-nums mb-1">
        404 • Halaman Tidak Ditemukan
      </p>
      <h1 class="text-xl font-bold tracking-tight text-gray-900">
        Halaman ini tidak tersedia
      </h1>
      <p class="text-sm text-gray-500 mt-2 leading-relaxed">
        Tautan yang Anda buka mungkin sudah dipindahkan atau tidak lagi aktif. Mari kembali ke beranda Sangray.
      </p>

      <div class="mt-6 flex flex-col gap-2.5">
        <RouterLink
          to="/"
          class="w-full min-h-[44px] px-4 rounded-2xl bg-[#0F3822] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#0b2a19] active:scale-[0.98] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-2"
        >
          <Home class="w-4 h-4" aria-hidden="true" />
          <span>Kembali ke Beranda</span>
        </RouterLink>

        <button
          type="button"
          @click="handleBack"
          class="w-full min-h-[44px] px-4 rounded-2xl border border-gray-200 bg-white text-gray-700 text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-gray-50 active:scale-[0.98] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:ring-offset-2"
        >
          <ArrowLeft class="w-4 h-4" aria-hidden="true" />
          <span>Halaman Sebelumnya</span>
        </button>
      </div>
    </div>
  </div>
</template>
