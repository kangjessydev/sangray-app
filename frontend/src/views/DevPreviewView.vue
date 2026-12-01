<script setup lang="ts">
import { ArrowLeft, ChevronRight, ClipboardList, CreditCard, PackageSearch, QrCode, ReceiptText, ShieldAlert, ShoppingBag } from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import { DEV_CHECKOUT_PRESETS } from '@/utils/devCheckoutFixtures';
import {
  DEV_INVOICE_PRESETS,
  DEV_ORDERS_PRESETS,
  DEV_PAYMENT_PRESETS,
  DEV_TRACKING_PRESETS,
  type DevTrackingPreset,
} from '@/utils/devPreviewFixtures';

const toneBadgeClass: Record<DevTrackingPreset['badgeTone'], string> = {
  amber: 'bg-amber-50 text-amber-800 border-amber-200/80',
  green: 'bg-emerald-50 text-[#0F3822] border-emerald-200/80',
  blue: 'bg-sky-50 text-sky-800 border-sky-200/80',
  red: 'bg-rose-50 text-rose-800 border-rose-200/80',
  gray: 'bg-gray-100 text-gray-700 border-gray-200',
};
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 font-sans max-w-md mx-auto pb-12">
    <header class="sticky top-0 z-30 bg-[#F3F7F4]/95 backdrop-blur-md border-b border-[#DFE7E1] px-4 py-3 flex items-center gap-3">
      <RouterLink
        to="/"
        aria-label="Kembali ke beranda"
        class="h-9 w-9 rounded-full bg-white border border-gray-200/90 flex items-center justify-center text-gray-800 hover:bg-gray-50 active:scale-95 transition-[background-color,transform] shrink-0 shadow-2xs"
      >
        <ArrowLeft class="h-4 w-4 stroke-[2.2]" />
      </RouterLink>

      <div class="min-w-0 flex-1">
        <h1 class="text-base font-black text-gray-900 tracking-tight leading-tight">
          Dev UI Preview
        </h1>
        <p class="text-[11px] font-medium text-gray-500 truncate">
          Inspeksi cepat Checkout, Pembayaran, Tracking, Struk &amp; Pesanan tanpa order asli
        </p>
      </div>

      <span class="px-2.5 py-1 rounded-full bg-[#0F3822] text-white text-[10px] font-extrabold tracking-wide shrink-0">
        DEV ONLY
      </span>
    </header>

    <main class="p-4 space-y-6">
      <div class="rounded-2xl bg-[#EAF1EC] border border-[#D5E3D8] px-3.5 py-2.5 flex items-start gap-2.5">
        <ShieldAlert class="h-4 w-4 text-[#0F3822] shrink-0 mt-0.5" />
        <p class="text-[11px] text-gray-700 leading-relaxed">
          Halaman ini hanya aktif di mode pengembangan dan memakai data preset lokal (tidak menyentuh database maupun riwayat pesanan).
        </p>
      </div>

      <!-- SECTION 0: HALAMAN CHECKOUT -->
      <section class="space-y-3">
        <div class="flex items-center justify-between gap-2 px-1">
          <div class="flex items-center gap-2">
            <ShoppingBag class="h-4 w-4 text-[#0F3822]" />
            <h2 class="text-sm font-black text-gray-900">Halaman Checkout</h2>
          </div>
          <span class="text-[11px] font-bold text-gray-500 tabular-nums">
            {{ DEV_CHECKOUT_PRESETS.length }} skenario
          </span>
        </div>

        <div class="space-y-2.5">
          <RouterLink
            v-for="preset in DEV_CHECKOUT_PRESETS"
            :key="preset.id"
            :to="{ path: '/checkout', query: { devPreview: preset.id } }"
            class="block rounded-2xl bg-white border border-gray-200/80 p-3.5 shadow-2xs hover:border-[#0F3822]/40 hover:bg-[#FAFDFB] active:scale-[0.99] transition-[background-color,border-color,transform] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex items-center gap-2 flex-wrap">
                  <span
                    class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border"
                    :class="toneBadgeClass[preset.badgeTone]"
                  >
                    {{ preset.badge }}
                  </span>
                </div>
                <p class="text-xs font-extrabold text-gray-900 leading-snug">
                  {{ preset.title }}
                </p>
                <p class="text-[11px] text-gray-500 leading-relaxed">
                  {{ preset.subtitle }}
                </p>
              </div>
              <ChevronRight class="h-4 w-4 text-gray-400 shrink-0 mt-1" />
            </div>
          </RouterLink>
        </div>
      </section>

      <!-- SECTION 1: PEMBAYARAN -->
      <section class="space-y-3">
        <div class="flex items-center justify-between gap-2 px-1">
          <div class="flex items-center gap-2">
            <CreditCard class="h-4 w-4 text-[#0F3822]" />
            <h2 class="text-sm font-black text-gray-900">Halaman Pembayaran</h2>
          </div>
          <span class="text-[11px] font-bold text-gray-500 tabular-nums">
            {{ DEV_PAYMENT_PRESETS.length }} varian
          </span>
        </div>

        <div class="space-y-2.5">
          <RouterLink
            v-for="preset in DEV_PAYMENT_PRESETS"
            :key="preset.id"
            :to="`/pembayaran/${preset.id}`"
            class="block rounded-2xl bg-white border border-gray-200/80 p-3.5 shadow-2xs hover:border-[#0F3822]/40 hover:bg-[#FAFDFB] active:scale-[0.99] transition-[background-color,border-color,transform] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex items-center gap-2 flex-wrap">
                  <span
                    class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border"
                    :class="
                      preset.methodGroup === 'qris'
                        ? 'bg-emerald-50 text-[#0F3822] border-emerald-200/80'
                        : preset.methodGroup === 'transfer'
                          ? 'bg-sky-50 text-sky-800 border-sky-200/80'
                          : 'bg-gray-100 text-gray-700 border-gray-200'
                    "
                  >
                    <QrCode v-if="preset.methodGroup === 'qris'" class="h-3 w-3" />
                    <span>{{ preset.badge }}</span>
                  </span>
                  <span class="text-[11px] font-bold text-[#0F3822] tabular-nums">
                    {{ formatRupiah(preset.order.totalAmount) }}
                  </span>
                </div>
                <p class="text-xs font-extrabold text-gray-900 leading-snug">
                  {{ preset.title }}
                </p>
                <p class="text-[11px] text-gray-500 leading-relaxed">
                  {{ preset.subtitle }}
                </p>
              </div>
              <ChevronRight class="h-4 w-4 text-gray-400 shrink-0 mt-1" />
            </div>
          </RouterLink>
        </div>
      </section>

      <!-- SECTION 2: TRACKING -->
      <section class="space-y-3">
        <div class="flex items-center justify-between gap-2 px-1">
          <div class="flex items-center gap-2">
            <PackageSearch class="h-4 w-4 text-[#0F3822]" />
            <h2 class="text-sm font-black text-gray-900">Halaman Tracking</h2>
          </div>
          <span class="text-[11px] font-bold text-gray-500 tabular-nums">
            {{ DEV_TRACKING_PRESETS.length }} status
          </span>
        </div>

        <div class="space-y-2.5">
          <RouterLink
            v-for="preset in DEV_TRACKING_PRESETS"
            :key="preset.id"
            :to="`/tracking/${preset.id}`"
            class="block rounded-2xl bg-white border border-gray-200/80 p-3.5 shadow-2xs hover:border-[#0F3822]/40 hover:bg-[#FAFDFB] active:scale-[0.99] transition-[background-color,border-color,transform] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex items-center gap-2 flex-wrap">
                  <span
                    class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border font-mono"
                    :class="toneBadgeClass[preset.badgeTone]"
                  >
                    {{ preset.badge }}
                  </span>
                  <span class="text-[11px] font-mono font-bold text-gray-500 tabular-nums">
                    #{{ preset.order.orderNumber }}
                  </span>
                </div>
                <p class="text-xs font-extrabold text-gray-900 leading-snug">
                  {{ preset.title }}
                </p>
                <p class="text-[11px] text-gray-500 leading-relaxed">
                  {{ preset.subtitle }}
                </p>
              </div>
              <ChevronRight class="h-4 w-4 text-gray-400 shrink-0 mt-1" />
            </div>
          </RouterLink>
        </div>
      </section>

      <!-- SECTION 3: INVOICE / STRUK -->
      <section class="space-y-3">
        <div class="flex items-center justify-between gap-2 px-1">
          <div class="flex items-center gap-2">
            <ReceiptText class="h-4 w-4 text-[#0F3822]" />
            <h2 class="text-sm font-black text-gray-900">Halaman Invoice / Struk</h2>
          </div>
          <span class="text-[11px] font-bold text-gray-500 tabular-nums">
            {{ DEV_INVOICE_PRESETS.length }} varian
          </span>
        </div>

        <div class="space-y-2.5">
          <RouterLink
            v-for="preset in DEV_INVOICE_PRESETS"
            :key="preset.id"
            :to="`/invoice/${preset.id}`"
            class="block rounded-2xl bg-white border border-gray-200/80 p-3.5 shadow-2xs hover:border-[#0F3822]/40 hover:bg-[#FAFDFB] active:scale-[0.99] transition-[background-color,border-color,transform] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex items-center gap-2 flex-wrap">
                  <span
                    class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border"
                    :class="toneBadgeClass[preset.badgeTone]"
                  >
                    {{ preset.badge }}
                  </span>
                  <span class="text-[11px] font-bold text-[#0F3822] tabular-nums">
                    {{ formatRupiah(Number(preset.order.totalAmount ?? 0)) }}
                  </span>
                  <span class="text-[11px] font-mono font-bold text-gray-500 tabular-nums">
                    #{{ preset.order.orderNumber }}
                  </span>
                </div>
                <p class="text-xs font-extrabold text-gray-900 leading-snug">
                  {{ preset.title }}
                </p>
                <p class="text-[11px] text-gray-500 leading-relaxed">
                  {{ preset.subtitle }}
                </p>
              </div>
              <ChevronRight class="h-4 w-4 text-gray-400 shrink-0 mt-1" />
            </div>
          </RouterLink>
        </div>
      </section>

      <!-- SECTION 4: HALAMAN PESANAN SAYA -->
      <section class="space-y-3">
        <div class="flex items-center justify-between gap-2 px-1">
          <div class="flex items-center gap-2">
            <ClipboardList class="h-4 w-4 text-[#0F3822]" />
            <h2 class="text-sm font-black text-gray-900">Halaman Pesanan Saya</h2>
          </div>
          <span class="text-[11px] font-bold text-gray-500 tabular-nums">
            {{ DEV_ORDERS_PRESETS.length }} skenario
          </span>
        </div>

        <div class="space-y-2.5">
          <RouterLink
            v-for="preset in DEV_ORDERS_PRESETS"
            :key="preset.id"
            :to="{ path: '/pesanan', query: { devPreview: preset.id } }"
            class="block rounded-2xl bg-white border border-gray-200/80 p-3.5 shadow-2xs hover:border-[#0F3822]/40 hover:bg-[#FAFDFB] active:scale-[0.99] transition-[background-color,border-color,transform] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex items-center gap-2 flex-wrap">
                  <span
                    class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border"
                    :class="toneBadgeClass[preset.badgeTone]"
                  >
                    {{ preset.badge }}
                  </span>
                </div>
                <p class="text-xs font-extrabold text-gray-900 leading-snug">
                  {{ preset.title }}
                </p>
                <p class="text-[11px] text-gray-500 leading-relaxed">
                  {{ preset.subtitle }}
                </p>
              </div>
              <ChevronRight class="h-4 w-4 text-gray-400 shrink-0 mt-1" />
            </div>
          </RouterLink>
        </div>
      </section>
    </main>
  </div>
</template>
