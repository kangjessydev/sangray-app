<script setup lang="ts">
import { ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import {
  DrawerRoot,
  DrawerPortal,
  DrawerOverlay,
  DrawerContent,
  DrawerTitle,
  DrawerDescription,
} from 'vaul-vue';
import { ArrowRight, Coffee, Minus, Pencil, Plus, ShoppingBag, Trash2, X } from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import { useCartStore } from '@/stores/cart';
import { useCartUndo } from '@/composables/useCartUndo';
import { fetchPublicCatalog } from '@/utils/catalogApi';
import type { CartItem } from '@/types';

const props = defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'checkout'): void;
}>();

const router = useRouter();
const cartStore = useCartStore();
const { removeItemWithUndo, decrementItemWithUndo } = useCartUndo();
const productImageByKey = ref<Map<string, string>>(new Map());
const hasLoadedCatalogImages = ref(false);

watch(
  () => props.open,
  async (isOpen) => {
    if (!isOpen || hasLoadedCatalogImages.value || cartStore.items.length === 0) return;
    try {
      const res = await fetchPublicCatalog();
      const map = new Map<string, string>();
      for (const p of res.products) {
        if (!p.imagePath) continue;
        map.set(p.id, p.imagePath);
        if (p.slug) map.set(p.slug, p.imagePath);
      }
      productImageByKey.value = map;
      hasLoadedCatalogImages.value = true;
    } catch {
      // Abaikan kegagalan muat gambar agar keranjang tetap berfungsi normal
    }
  },
);

function resolveCartItemImage(item: CartItem): string {
  return (
    productImageByKey.value.get(item.productId) ||
    (item.productSlug ? productImageByKey.value.get(item.productSlug) : '') ||
    ''
  );
}

function formatItemOptions(item: CartItem): string {
  const parts: string[] = [];
  if (item.variantName) parts.push(item.variantName);
  if (item.selectedAddons.length > 0) {
    parts.push(item.selectedAddons.map((a) => a.name).join(', '));
  }
  return parts.join(' • ');
}

// Tutup otomatis jika keranjang menjadi kosong saat item dikurangi
watch(
  () => cartStore.totalItemsCount,
  (count) => {
    if (props.open && count === 0) {
      emit('update:open', false);
    }
  },
);

function handleProceedCheckout() {
  emit('update:open', false);
  emit('checkout');
}

function handleEditItem(item: CartItem) {
  emit('update:open', false);
  router.push({
    path: `/menu/${item.productSlug || item.productId}`,
    query: { editCartItemId: item.cartItemId },
  });
}
</script>

<template>
  <DrawerRoot :open="open" @update:open="emit('update:open', $event)">
    <DrawerPortal>
      <DrawerOverlay class="fixed inset-0 z-50 bg-black/50 backdrop-blur-2xs transition-opacity duration-300" />
      <DrawerContent
        class="fixed bottom-0 left-0 right-0 z-50 mx-auto max-w-md rounded-t-3xl bg-white p-5 pb-7 shadow-2xl border-t border-gray-100 outline-none flex flex-col max-h-[82dvh]"
      >
        <div class="mx-auto w-10 h-1 rounded-full bg-gray-200 mb-4 shrink-0" />

        <!-- Header -->
        <div class="flex items-start justify-between gap-3 mb-3 shrink-0">
          <div>
            <div class="flex items-center gap-2">
              <DrawerTitle class="text-base font-extrabold text-gray-900">
                Keranjang Kamu
              </DrawerTitle>
              <span class="px-2 py-0.5 rounded-full bg-[#E5ECE7] text-[#0F3822] text-[10px] font-black tabular-nums">
                {{ cartStore.totalItemsCount }} item
              </span>
            </div>
            <DrawerDescription class="text-xs font-medium text-gray-500 mt-0.5">
              Periksa pesananmu sebelum lanjut ke checkout.
            </DrawerDescription>
          </div>

          <button
            type="button"
            @click="emit('update:open', false)"
            class="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 hover:bg-gray-200 active:scale-90 transition-transform cursor-pointer shrink-0"
            aria-label="Tutup keranjang"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <!-- Daftar Item -->
        <div class="overflow-y-auto overscroll-contain space-y-2.5 px-1.5 py-1 -mx-1.5 flex-1">
          <div
            v-if="cartStore.items.length === 0"
            class="rounded-2xl bg-[#F7FAF8] border border-[#E2ECE5] p-6 text-center space-y-2"
          >
            <ShoppingBag class="h-7 w-7 text-[#0F3822]/60 mx-auto" />
            <p class="text-xs font-bold text-gray-700">Keranjang masih kosong</p>
          </div>

          <div
            v-for="item in cartStore.items"
            :key="item.cartItemId"
            class="rounded-2xl bg-[#F7FAF8] border border-[#E2ECE5] p-3.5"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex items-center gap-1.5">
                  <p class="text-[13px] font-extrabold text-gray-900 leading-snug truncate">
                    {{ item.productName }}
                  </p>
                  <span
                    v-if="item.isPreorder"
                    class="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[9px] font-extrabold shrink-0"
                  >
                    PO
                  </span>
                </div>

                <p
                  v-if="formatItemOptions(item)"
                  class="text-[11px] font-medium text-gray-500 leading-relaxed"
                >
                  {{ formatItemOptions(item) }}
                </p>

                <p
                  v-else-if="!item.note"
                  class="text-[10px] font-medium text-gray-400"
                >
                  Racikan standar
                </p>

                <p v-if="item.note" class="text-[10px] italic text-gray-500 line-clamp-2">
                  Catatan: "{{ item.note }}"
                </p>
              </div>

              <div
                class="h-16 w-16 rounded-2xl overflow-hidden bg-white border border-gray-200/70 shrink-0 flex items-center justify-center"
              >
                <img
                  v-if="resolveCartItemImage(item)"
                  :src="resolveCartItemImage(item)"
                  :alt="item.productName"
                  width="64"
                  height="64"
                  loading="lazy"
                  class="h-full w-full object-cover"
                />
                <Coffee v-else class="h-5 w-5 text-[#0F3822]/45" aria-hidden="true" />
              </div>
            </div>

            <div class="mt-2.5 flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <p class="text-[13px] font-black text-[#0F3822] tabular-nums">
                  {{ formatRupiah(item.unitPrice * BigInt(item.quantity)) }}
                </p>
                <button
                  type="button"
                  @click="handleEditItem(item)"
                  class="h-7 px-2.5 rounded-full bg-white border border-gray-200 text-[#0F3822] text-[10px] font-bold inline-flex items-center gap-1 hover:bg-[#F0F5F2] active:scale-95 transition cursor-pointer shrink-0"
                  :aria-label="`Ubah racikan ${item.productName}`"
                >
                  <Pencil class="h-2.5 w-2.5" aria-hidden="true" />
                  <span>Ubah</span>
                </button>
              </div>

              <!-- Smart Stepper (🗑 saat qty 1, − saat qty > 1) -->
              <div class="flex items-center gap-1.5 bg-white border border-gray-200 rounded-full p-0.5 shrink-0 shadow-2xs">
                <button
                  type="button"
                  @click="item.quantity <= 1 ? removeItemWithUndo(item) : decrementItemWithUndo(item)"
                  class="h-7 w-7 rounded-full flex items-center justify-center active:scale-90 transition-[background-color,border-color,color,transform] cursor-pointer"
                  :class="item.quantity <= 1 ? 'bg-rose-50 text-rose-500 hover:bg-rose-100' : 'bg-[#F0F5F2] text-[#0F3822] hover:bg-[#E2ECE5]'"
                  :aria-label="item.quantity <= 1 ? `Hapus ${item.productName}` : `Kurangi ${item.productName}`"
                >
                  <Trash2 v-if="item.quantity <= 1" class="h-3.5 w-3.5" aria-hidden="true" />
                  <Minus v-else class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span class="min-w-5 text-center text-xs font-black text-gray-900 tabular-nums">
                  {{ item.quantity }}
                </span>
                <button
                  type="button"
                  @click="cartStore.updateQuantity(item.cartItemId, 1)"
                  class="h-7 w-7 rounded-full bg-[#0F3822] text-white flex items-center justify-center hover:bg-[#174E31] active:scale-90 transition-[background-color,border-color,color,transform] cursor-pointer"
                  :aria-label="`Tambah ${item.productName}`"
                >
                  <Plus class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Footer Sticky -->
        <div class="pt-3.5 mt-3 border-t border-gray-100 space-y-3 shrink-0">
          <div class="flex items-center justify-between gap-2">
            <div>
              <p class="text-[11px] font-semibold text-gray-500">Subtotal Pesanan</p>
              <p class="text-[10px] text-gray-400">Ongkir &amp; kupon dihitung di checkout</p>
            </div>
            <p class="text-base font-black text-gray-900 tabular-nums">
              {{ formatRupiah(cartStore.subtotal) }}
            </p>
          </div>

          <button
            type="button"
            :disabled="cartStore.items.length === 0"
            @click="handleProceedCheckout"
            class="w-full h-11 rounded-full bg-[#0F3822] text-white text-xs font-bold flex items-center justify-center gap-2 hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,border-color,color,transform] cursor-pointer shadow-xs disabled:opacity-50"
          >
            <span>Lanjut Pesan</span>
            <ArrowRight class="h-4 w-4" />
          </button>
        </div>
      </DrawerContent>
    </DrawerPortal>
  </DrawerRoot>
</template>
