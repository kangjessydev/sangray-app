<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Coffee, Minus, Pencil, Plus, ShoppingBag, StickyNote, Trash2 } from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import BottomSheet from '@/components/BottomSheet.vue';
import type { CartItem } from '@/types';
import { fetchPublicCatalog, type V2CatalogProduct } from '@/utils/catalogApi';

export interface CheckoutUpsellProduct {
  id: string;
  slug: string;
  name: string;
  price: number;
  tag: string;
  image: string;
  hasOptions: boolean;
  category: 'pastry' | 'drink';
  isPreorder: boolean;
  poBatchId?: string | null;
  defaultVariantId?: string;
  defaultVariantName?: string;
  defaultVariantAdjustment?: number;
}

const PASTRY_KEYWORD_RE = /pastry|snack|bakery|roti|croissant|makanan|food|cake|kue|cemilan/i;

function resolveUpsellCategory(product: V2CatalogProduct): 'pastry' | 'drink' {
  const hint = `${product.categoryId || ''} ${product.categorySubtitle || ''} ${product.tag || ''} ${product.name}`;
  return PASTRY_KEYWORD_RE.test(hint) ? 'pastry' : 'drink';
}

function toCheckoutUpsellProduct(product: V2CatalogProduct): CheckoutUpsellProduct {
  const availableVariants = (product.variants ?? []).filter((v) => v.isAvailable !== false);
  const hasActiveVariants = availableVariants.length > 0;
  const hasActiveAddons =
    product.addonGroups?.some((g) => g.isActive && g.options.some((o) => o.isAvailable)) ?? false;
  const defaultVariant = availableVariants[0];
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    price: product.price,
    tag: product.tag || product.badge || product.categorySubtitle || 'Rekomendasi',
    image: product.imagePath || '',
    hasOptions: hasActiveVariants || hasActiveAddons,
    category: resolveUpsellCategory(product),
    isPreorder: Boolean(product.isPreorder),
    poBatchId: product.poBatchId ?? null,
    defaultVariantId: defaultVariant?.id,
    defaultVariantName: defaultVariant?.name,
    defaultVariantAdjustment: defaultVariant?.priceAdjustment ?? 0,
  };
}

const props = defineProps<{
  items: CartItem[];
  totalItemsCount: number;
  orderNote?: string;
  previewUpsells?: CheckoutUpsellProduct[];
}>();

const emit = defineEmits<{
  (e: 'add-menu'): void;
  (e: 'edit-item', item: CartItem): void;
  (e: 'update-item-note', payload: { cartItemId: string; note: string }): void;
  (e: 'update:orderNote', value: string): void;
  (e: 'remove-item', item: CartItem): void;
  (e: 'decrement-item', item: CartItem): void;
  (e: 'increment-item', cartItemId: string): void;
  (e: 'quick-upsell', item: CheckoutUpsellProduct): void;
}>();

const editingNoteItem = ref<CartItem | null>(null);
const draftItemNote = ref('');
const isOrderNoteSheetOpen = ref(false);
const draftOrderNote = ref('');

function openItemNoteSheet(item: CartItem) {
  editingNoteItem.value = item;
  draftItemNote.value = item.note ?? '';
}

function saveItemNote() {
  if (!editingNoteItem.value) return;
  emit('update-item-note', {
    cartItemId: editingNoteItem.value.cartItemId,
    note: draftItemNote.value.trim().slice(0, 150),
  });
  editingNoteItem.value = null;
}

function openOrderNoteSheet() {
  draftOrderNote.value = props.orderNote ?? '';
  isOrderNoteSheetOpen.value = true;
}

function saveOrderNote() {
  emit('update:orderNote', draftOrderNote.value.trim().slice(0, 200));
  isOrderNoteSheetOpen.value = false;
}

const catalogProducts = ref<V2CatalogProduct[]>([]);

onMounted(async () => {
  if (props.previewUpsells && props.previewUpsells.length > 0) {
    return;
  }
  try {
    const res = await fetchPublicCatalog();
    catalogProducts.value = res.products;
  } catch {
    // Sembunyi rapi bila katalog gagal dimuat
    catalogProducts.value = [];
  }
});

const productImageByKey = computed(() => {
  const map = new Map<string, string>();
  for (const p of catalogProducts.value) {
    if (!p.imagePath) continue;
    map.set(p.id, p.imagePath);
    if (p.slug) map.set(p.slug, p.imagePath);
  }
  return map;
});

function resolveCartItemImage(item: CartItem): string {
  return (
    productImageByKey.value.get(item.productId) ||
    (item.productSlug ? productImageByKey.value.get(item.productSlug) : '') ||
    ''
  );
}

const recommendedUpsells = computed<CheckoutUpsellProduct[]>(() => {
  if (props.items.length === 0) return [];
  if (props.previewUpsells && props.previewUpsells.length > 0) {
    const inCartKeys = new Set<string>();
    for (const item of props.items) {
      inCartKeys.add(item.productId);
      if (item.productSlug) inCartKeys.add(item.productSlug);
    }
    return props.previewUpsells.filter(
      (u) => !inCartKeys.has(u.id) && !inCartKeys.has(u.slug),
    );
  }
  const catalog = catalogProducts.value;
  if (catalog.length === 0) return [];

  const isPreorderCart = props.items.some((i) => i.isPreorder);
  const cartPoBatchId = props.items.find((i) => i.isPreorder && i.poBatchId)?.poBatchId ?? null;
  const inCartKeys = new Set<string>();
  for (const item of props.items) {
    inCartKeys.add(item.productId);
    if (item.productSlug) inCartKeys.add(item.productSlug);
  }

  const eligible = catalog
    .filter(
      (p) =>
        p.isActive &&
        p.isAvailable &&
        Boolean(p.isPreorder) === isPreorderCart &&
        (!isPreorderCart || !cartPoBatchId || (p.poBatchId ?? null) === cartPoBatchId) &&
        ((p.variants?.length ?? 0) === 0 || (p.variants ?? []).some((v) => v.isAvailable !== false)) &&
        !inCartKeys.has(p.id) &&
        !inCartKeys.has(p.slug),
    )
    .sort((a, b) => {
      const bestDiff = Number(Boolean(b.isBestSeller)) - Number(Boolean(a.isBestSeller));
      return bestDiff !== 0 ? bestDiff : a.sortOrder - b.sortOrder;
    });

  if (eligible.length === 0) return [];

  const inCartCatalog = catalog.filter((p) => inCartKeys.has(p.id) || inCartKeys.has(p.slug));
  const hasDrinkInCart =
    inCartCatalog.length > 0
      ? inCartCatalog.some((p) => resolveUpsellCategory(p) === 'drink')
      : props.items.some((i) => !PASTRY_KEYWORD_RE.test(i.productName));

  const targetCategory: 'pastry' | 'drink' = hasDrinkInCart ? 'pastry' : 'drink';
  const mapped = eligible.map(toCheckoutUpsellProduct);
  const preferred = mapped.filter((u) => u.category === targetCategory);
  return (preferred.length > 0 ? preferred : mapped).slice(0, 6);
});
function toSafeQuantityBigInt(qty: unknown): bigint {
  const num = Number(qty);
  if (!Number.isFinite(num) || num <= 0) return 1n;
  return BigInt(Math.floor(num));
}

function formatItemOptions(item: CartItem): string {
  const parts: string[] = [];
  if (item.variantName) parts.push(item.variantName);
  if (item.selectedAddons.length > 0) {
    parts.push(...item.selectedAddons.map((a) => a.name));
  }
  return parts.join(', ');
}
</script>

<template>
  <!-- 4. RINGKASAN PESANAN (KOMPAK) -->
  <section class="rounded-2xl bg-white border border-gray-200/80 p-4 shadow-2xs space-y-3">
    <div class="flex items-center justify-between gap-2">
      <h2 class="text-xs font-black text-gray-900 tabular-nums">
        Pesanan ({{ totalItemsCount }} Menu)
      </h2>
      <button
        type="button"
        @click="emit('add-menu')"
        class="relative h-8 px-2 -mr-2 rounded-full inline-flex items-center gap-1 text-[11px] font-bold text-[#0F3822] hover:underline cursor-pointer after:content-[''] after:absolute after:-inset-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <Plus class="h-3.5 w-3.5" aria-hidden="true" />
        <span>Tambah Menu</span>
      </button>
    </div>

    <div
      v-if="items.length === 0"
      class="rounded-xl bg-[#F7FAF8] border border-[#E2ECE5] p-5 text-center space-y-2.5"
    >
      <ShoppingBag class="h-7 w-7 text-[#0F3822]/50 mx-auto" aria-hidden="true" />
      <p class="text-xs font-bold text-gray-700">Keranjangmu masih kosong</p>
      <button
        type="button"
        @click="emit('add-menu')"
        class="h-10 px-5 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#174E31] active:scale-95 transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        Pilih Menu
      </button>
    </div>

    <div v-else class="divide-y divide-gray-100">
      <div
        v-for="item in items"
        :key="item.cartItemId"
        class="py-3.5 first:pt-0 last:pb-0"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0 flex-1 space-y-1">
            <p class="text-[13px] font-extrabold text-gray-900 leading-snug">
              {{ item.productName }}
            </p>
            <p
              v-if="formatItemOptions(item)"
              class="text-[11px] font-medium text-gray-500 leading-relaxed"
            >
              {{ formatItemOptions(item) }}
            </p>
            <button
              v-if="item.note"
              type="button"
              @click="openItemNoteSheet(item)"
              class="text-left text-[11px] font-medium text-gray-600 hover:underline line-clamp-1 cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
            >
              Catatan: {{ item.note }}
            </button>
            <p class="pt-0.5 text-[13px] font-black text-[#0F3822] tabular-nums whitespace-nowrap">
              {{ formatRupiah(item.unitPrice * toSafeQuantityBigInt(item.quantity)) }}
            </p>
          </div>

          <div
            class="h-16 w-16 rounded-xl overflow-hidden bg-[#F3F7F4] border border-gray-100 shrink-0 flex items-center justify-center"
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
          <div class="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              @click="emit('edit-item', item)"
              class="relative h-7 px-2.5 rounded-full bg-[#F7FAF8] border border-gray-200/80 text-[11px] font-bold text-[#0F3822] hover:bg-[#E5ECE7] active:scale-95 transition-[background-color,transform] duration-150 inline-flex items-center gap-1 cursor-pointer shrink-0 after:content-[''] after:absolute after:-inset-y-1.5 after:-inset-x-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
              :aria-label="`Ubah racikan ${item.productName}`"
            >
              <Pencil class="h-2.5 w-2.5" aria-hidden="true" />
              <span>Ubah</span>
            </button>
            <button
              type="button"
              @click="openItemNoteSheet(item)"
              class="relative h-7 px-2.5 rounded-full border text-[11px] font-bold active:scale-95 transition-[background-color,border-color,transform] duration-150 inline-flex items-center gap-1 cursor-pointer shrink-0 after:content-[''] after:absolute after:-inset-y-1.5 after:-inset-x-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
              :class="item.note
                ? 'bg-[#EAF1EC] border-[#B9E2CC] text-[#0F3822]'
                : 'bg-[#F7FAF8] border-gray-200/80 text-gray-700 hover:bg-[#E5ECE7]'"
              :aria-label="`Catatan untuk ${item.productName}`"
            >
              <StickyNote class="h-2.5 w-2.5" aria-hidden="true" />
              <span>Catatan</span>
            </button>
          </div>

          <!-- Smart Stepper (🗑 saat qty 1, − saat qty > 1) -->
          <div class="flex items-center gap-1 bg-[#F7FAF8] border border-gray-200 rounded-full p-0.5 shrink-0">
            <button
              type="button"
              @click="item.quantity <= 1 ? emit('remove-item', item) : emit('decrement-item', item)"
              class="relative h-7 w-7 rounded-full bg-white flex items-center justify-center shadow-2xs active:scale-90 transition-[background-color,transform] duration-150 cursor-pointer after:content-[''] after:absolute after:-inset-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
              :class="item.quantity <= 1 ? 'text-rose-500 hover:bg-rose-50' : 'text-[#0F3822] hover:bg-gray-50'"
              :aria-label="item.quantity <= 1 ? `Hapus ${item.productName}` : `Kurangi ${item.productName}`"
            >
              <Trash2 v-if="item.quantity <= 1" class="h-3 w-3" aria-hidden="true" />
              <Minus v-else class="h-3 w-3" aria-hidden="true" />
            </button>
            <span class="min-w-5 text-center text-xs font-black text-gray-900 tabular-nums">
              {{ item.quantity }}
            </span>
            <button
              type="button"
              @click="emit('increment-item', item.cartItemId)"
              class="relative h-7 w-7 rounded-full bg-[#0F3822] text-white flex items-center justify-center hover:bg-[#174E31] active:scale-90 transition-[background-color,transform] duration-150 cursor-pointer after:content-[''] after:absolute after:-inset-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
              :aria-label="`Tambah ${item.productName}`"
            >
              <Plus class="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Bar Datar Catatan Pesanan (Tingkat Transaksi — customerNote) -->
    <div v-if="items.length > 0" class="border-t border-gray-100 pt-2">
      <button
        type="button"
        @click="openOrderNoteSheet"
        class="w-full min-h-[36px] flex items-center justify-between gap-2.5 text-left cursor-pointer rounded-lg hover:text-[#0F3822] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
      >
        <StickyNote class="h-3.5 w-3.5 text-[#0F3822] shrink-0" aria-hidden="true" />
        <span
          class="text-xs truncate flex-1"
          :class="orderNote ? 'font-semibold text-gray-800' : 'font-medium text-gray-500'"
        >
          {{ orderNote || 'Tambah catatan pesanan untuk kafe...' }}
        </span>
        <Pencil class="h-3.5 w-3.5 text-[#0F3822] shrink-0" aria-hidden="true" />
      </button>
    </div>
  </section>

  <!-- 5. SMART CROSS-SELL UPSELL (HEMAT RUANG) -->
  <section v-if="recommendedUpsells.length > 0" class="space-y-2">
    <div class="flex items-center justify-between px-0.5">
      <h2 class="text-xs font-black text-gray-900">Pelengkap Pas Buat Pesananmu</h2>
      <span class="text-[10px] font-semibold text-gray-400">Rekomendasi</span>
    </div>

    <div class="flex gap-2.5 overflow-x-auto no-scrollbar px-1 py-1 -mx-1">
      <div
        v-for="upsell in recommendedUpsells"
        :key="upsell.slug"
        class="w-60 shrink-0 rounded-2xl bg-white border border-gray-200/80 p-2.5 flex items-center gap-2.5 shadow-2xs"
      >
        <img
          v-if="upsell.image"
          :src="upsell.image"
          :alt="upsell.name"
          width="48"
          height="48"
          loading="lazy"
          class="h-12 w-12 rounded-xl object-cover bg-gray-100 shrink-0"
        />
        <div
          v-else
          class="h-12 w-12 rounded-xl bg-[#F3F7F4] text-[#0F3822]/60 flex items-center justify-center shrink-0"
        >
          <ShoppingBag class="h-5 w-5" aria-hidden="true" />
        </div>
        <div class="min-w-0 flex-1">
          <p class="text-[11px] font-extrabold text-gray-900 truncate">{{ upsell.name }}</p>
          <p class="text-[10px] font-medium text-gray-400">{{ upsell.tag }}</p>
          <p class="text-xs font-black text-[#0F3822] tabular-nums mt-0.5">
            {{ formatRupiah(upsell.price) }}
          </p>
        </div>
        <button
          type="button"
          @click="emit('quick-upsell', upsell)"
          class="relative h-8 w-8 rounded-full bg-[#0F3822] text-white flex items-center justify-center hover:bg-[#174E31] active:scale-90 transition-[background-color,transform] duration-150 cursor-pointer shrink-0 after:content-[''] after:absolute after:-inset-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          :aria-label="`Tambah ${upsell.name}`"
        >
          <Plus class="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  </section>

  <!-- Sheet Edit Cepat Catatan per Item -->
  <BottomSheet
    :open="Boolean(editingNoteItem)"
    :title="editingNoteItem ? `Catatan ${editingNoteItem.productName}` : 'Catatan Menu'"
    description="Tulis instruksi khusus untuk dapur pada menu ini."
    :show-close-button="true"
    close-label="Tutup"
    @update:open="!$event && (editingNoteItem = null)"
  >
    <form @submit.prevent="saveItemNote" class="space-y-3">
      <div>
        <div class="flex items-center justify-between gap-2 mb-1">
          <label for="co-item-note-input" class="block text-[11px] font-bold text-gray-700">
            Catatan untuk Dapur
          </label>
          <span class="text-[10px] font-medium text-gray-400 tabular-nums">
            {{ draftItemNote.length }}/150
          </span>
        </div>
        <textarea
          id="co-item-note-input"
          v-model="draftItemNote"
          rows="2"
          maxlength="150"
          placeholder="Contoh: es dipisah, kurang manis, tanpa sedotan"
          class="w-full rounded-2xl bg-[#F0F5F2] border border-[#E2ECE5] p-3 text-xs font-semibold text-gray-900 placeholder:text-gray-400 focus:outline-none focus:bg-white focus:border-[#0F3822]/40 focus:ring-4 focus:ring-[#0F3822]/10 resize-none"
        />
      </div>
      <button
        type="submit"
        class="w-full h-11 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,transform] cursor-pointer"
      >
        Simpan Catatan
      </button>
    </form>
  </BottomSheet>

  <!-- Sheet Edit Catatan Pesanan (Transaksi) -->
  <BottomSheet
    :open="isOrderNoteSheetOpen"
    title="Catatan Pesanan"
    description="Catatan umum untuk seluruh pesanan ini (mis. sedotan atau kantong)."
    :show-close-button="true"
    close-label="Tutup"
    @update:open="isOrderNoteSheetOpen = $event"
  >
    <form @submit.prevent="saveOrderNote" class="space-y-3">
      <div>
        <div class="flex items-center justify-between gap-2 mb-1">
          <label for="co-order-note-input" class="block text-[11px] font-bold text-gray-700">
            Catatan untuk Kafe
          </label>
          <span class="text-[10px] font-medium text-gray-400 tabular-nums">
            {{ draftOrderNote.length }}/200
          </span>
        </div>
        <textarea
          id="co-order-note-input"
          v-model="draftOrderNote"
          rows="3"
          maxlength="200"
          placeholder="Contoh: Minta sedotan 2, pakai kantong terpisah"
          class="w-full rounded-2xl bg-[#F0F5F2] border border-[#E2ECE5] p-3 text-xs font-semibold text-gray-900 placeholder:text-gray-400 focus:outline-none focus:bg-white focus:border-[#0F3822]/40 focus:ring-4 focus:ring-[#0F3822]/10 resize-none"
        />
      </div>
      <button
        type="submit"
        class="w-full h-11 rounded-full bg-[#0F3822] text-white text-xs font-bold hover:bg-[#174E31] active:scale-[0.98] transition-[background-color,transform] cursor-pointer"
      >
        Simpan Catatan
      </button>
    </form>
  </BottomSheet>
</template>
