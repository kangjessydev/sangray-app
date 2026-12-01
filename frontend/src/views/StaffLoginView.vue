<script setup lang="ts">
import { ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import {
  ArrowLeft,
  Coffee,
  Eye,
  EyeOff,
  LogIn,
  ShieldCheck,
} from 'lucide-vue-next';
import { ApiError } from '@/api/client';
import { resolveAuthenticatedStaffRedirect } from '@/router';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';

const isDevMode = import.meta.env.DEV;
const DEV_OWNER_EMAIL = 'owner@sangray.id';
const DEV_OWNER_PASSWORD = 'AdminSangray2026!';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const toastStore = useToastStore();

const email = ref('');
const password = ref('');
const showPassword = ref(false);
const errorMessage = ref('');
const isSubmitting = ref(false);

async function handleSubmit(): Promise<void> {
  if (isSubmitting.value) return;
  errorMessage.value = '';
  const normalizedEmail = email.value.trim().toLowerCase();

  if (!normalizedEmail || !password.value) {
    errorMessage.value = 'Email dan kata sandi wajib diisi.';
    toastStore.error('Email dan kata sandi wajib diisi');
    return;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    errorMessage.value = 'Format email tidak valid.';
    toastStore.error('Format email tidak valid');
    return;
  }

  isSubmitting.value = true;
  try {
    const user = await authStore.login(normalizedEmail, password.value);
    const toastTitle =
      user.uiRole === 'COURIER'
        ? 'Berhasil masuk Mode Kurir'
        : 'Berhasil masuk Sangray Admin';
    toastStore.success(toastTitle, `Masuk sebagai ${user.fullName || user.name || user.email}`);
    await router.replace(resolveAuthenticatedStaffRedirect(user.uiRole, route.query.redirect));
  } catch (err: unknown) {
    if (err instanceof ApiError) {
      if (err.statusCode === 401) {
        errorMessage.value = 'Email atau kata sandi salah. Silakan periksa kembali kredensial Anda.';
      } else if (err.statusCode === 429) {
        errorMessage.value = 'Terlalu banyak percobaan masuk. Mohon tunggu beberapa saat.';
      } else {
        errorMessage.value = err.message || 'Gagal masuk ke portal staf.';
      }
    } else {
      errorMessage.value =
        'Tidak dapat terhubung ke server autentikasi. Pastikan koneksi dan server backend aktif.';
    }
    toastStore.error('Gagal masuk', errorMessage.value);
  } finally {
    isSubmitting.value = false;
  }
}

async function handleDevOwnerLogin(): Promise<void> {
  if (!isDevMode || isSubmitting.value) return;
  email.value = DEV_OWNER_EMAIL;
  password.value = DEV_OWNER_PASSWORD;
  await handleSubmit();
}
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 flex flex-col justify-center px-5 py-10 max-w-md mx-auto">
    <div class="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 sm:p-7">
      <!-- Header / Branding Ringkas -->
      <div class="w-12 h-12 rounded-2xl bg-[#0F3822] text-white flex items-center justify-center mb-5 shadow-sm">
        <Coffee class="w-6 h-6" />
      </div>

      <h1 class="text-xl font-extrabold tracking-tight text-gray-900">Portal Staf Sangray</h1>
      <p class="text-sm text-gray-500 mt-1 leading-relaxed">
        Masuk sebagai Admin, Dapur, atau Kurir Kafe
      </p>

      <!-- Form Email & Password -->
      <form class="mt-6 space-y-4" novalidate @submit.prevent="handleSubmit">
        <div>
          <label for="staff-login-email" class="block text-xs font-semibold text-gray-700 mb-1.5">
            Email Staf
          </label>
          <input
            id="staff-login-email"
            v-model="email"
            type="email"
            autocomplete="email"
            required
            placeholder="owner@sangray.id"
            class="w-full h-11 px-4 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#0F3822]/15 focus:border-[#0F3822] focus:bg-white transition-colors"
          />
        </div>

        <div>
          <label for="staff-login-password" class="block text-xs font-semibold text-gray-700 mb-1.5">
            Kata Sandi
          </label>
          <div class="relative">
            <input
              id="staff-login-password"
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              autocomplete="current-password"
              required
              placeholder="Masukkan kata sandi"
              class="w-full h-11 pl-4 pr-11 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#0F3822]/15 focus:border-[#0F3822] focus:bg-white transition-colors"
            />
            <button
              type="button"
              :aria-label="showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'"
              @click="showPassword = !showPassword"
              class="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-xl text-gray-500 hover:text-gray-800 hover:bg-gray-200/60 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/25"
            >
              <EyeOff v-if="showPassword" class="w-4 h-4" />
              <Eye v-else class="w-4 h-4" />
            </button>
          </div>
        </div>

        <p v-if="errorMessage" role="alert" class="text-xs font-semibold text-rose-600">
          {{ errorMessage }}
        </p>

        <button
          type="submit"
          :disabled="isSubmitting"
          class="w-full h-11 rounded-full bg-[#0F3822] hover:bg-[#0b2a19] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/30"
        >
          <LogIn class="w-4 h-4" />
          <span>{{ isSubmitting ? 'Memproses...' : 'Masuk' }}</span>
        </button>
      </form>

      <!-- Akses Cepat Development (Login API Asli, hanya tampil di mode Development) -->
      <div
        v-if="isDevMode"
        class="mt-6 rounded-2xl bg-[#F7FAF8] border border-gray-200/70 p-4 space-y-2.5"
      >
        <p class="text-[11px] font-bold uppercase tracking-wider text-gray-500">
          Login Cepat Development (API Asli)
        </p>
        <button
          type="button"
          :disabled="isSubmitting"
          @click="handleDevOwnerLogin"
          class="w-full h-10 px-3.5 rounded-full bg-white border border-gray-200 hover:border-[#0F3822]/40 hover:bg-[#0F3822]/5 disabled:opacity-60 text-xs font-semibold text-gray-800 flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/20"
        >
          <ShieldCheck class="w-3.5 h-3.5 text-[#0F3822] shrink-0" />
          <span>Masuk sebagai Owner Dev (owner@sangray.id)</span>
        </button>
      </div>

      <!-- Footer Ringkas -->
      <div class="mt-6 pt-4 border-t border-gray-100 text-center">
        <RouterLink
          to="/"
          class="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-[#0F3822] transition-colors"
        >
          <ArrowLeft class="w-3.5 h-3.5" />
          <span>Kembali ke Katalog Pelanggan</span>
        </RouterLink>
      </div>
    </div>
  </div>
</template>
