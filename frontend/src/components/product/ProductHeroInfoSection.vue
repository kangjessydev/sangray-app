<script setup lang="ts">
import { Clock, Leaf, Star } from 'lucide-vue-next';
import type { V2CatalogCategory, V2CatalogProduct } from '@/utils/catalogApi';

defineProps<{
  product: V2CatalogProduct;
  category?: V2CatalogCategory;
  discountPercent: number;
}>();
</script>

<template>
  <!-- 2. HERO IMAGE WITH OVERLAY BADGES -->
  <div class="relative w-full aspect-[16/11] overflow-hidden bg-gray-100">
    <img
      :src="product.imagePath"
      :alt="product.name"
      fetchpriority="high"
      decoding="async"
      class="h-full w-full object-cover object-[center_35%]"
      :class="!product.isAvailable ? 'grayscale opacity-75' : ''"
    />
    <!-- Overlay Habis -->
    <div
      v-if="!product.isAvailable"
      class="absolute inset-0 bg-black/45 flex items-center justify-center"
    >
      <span class="rounded-full bg-white/95 px-4 py-1.5 text-xs font-black text-gray-900 uppercase tracking-wider shadow-md">
        Stok Habis
      </span>
    </div>

    <!-- Badge Best Seller -->
    <span
      v-if="product.isBestSeller"
      class="absolute top-3 left-3 rounded-md bg-white/95 backdrop-blur-xs px-2 py-0.5 text-[9px] font-bold text-gray-900 shadow-xs flex items-center gap-1"
    >
      <Star class="h-3 w-3 fill-amber-400 text-amber-400" />
      <span>BEST SELLER</span>
    </span>

    <!-- Bottom Overlay Pills (Strict v-if Hide-If-Empty) -->
    <div
      v-if="(product.rating && Number(String(product.rating).replace(',', '.')) > 0) || product.prepTime"
      class="absolute bottom-3 inset-x-3 flex items-center justify-between"
    >
      <span
        v-if="product.rating && Number(String(product.rating).replace(',', '.')) > 0"
        class="rounded-full bg-black/60 backdrop-blur-xs px-2.5 py-1 text-[10px] font-bold text-white shadow-xs flex items-center gap-1.5"
      >
        <Star class="h-3 w-3 fill-amber-400 text-amber-400" />
        <span>{{ product.rating }}</span>
        <span v-if="product.reviewCount" class="text-gray-300 font-normal">
          ({{ product.reviewCount }})
        </span>
      </span>
      <span v-else />
      <span
        v-if="product.prepTime"
        class="rounded-full bg-black/60 backdrop-blur-xs px-2.5 py-1 text-[10px] font-bold text-white shadow-xs flex items-center gap-1.5"
      >
        <Clock class="h-3 w-3" />
        <span>{{ product.prepTime }}</span>
      </span>
    </div>
  </div>

  <!-- 3. PRODUCT METADATA & DESCRIPTION -->
  <div class="px-4 pt-3.5 pb-2">
    <div
      v-if="product.badge || product.tag || product.categorySubtitle || category || product.isPreorder"
      class="flex items-center gap-1.5 flex-wrap text-xs font-semibold text-gray-500 mb-1"
    >
      <span
        v-if="product.badge"
        class="bg-emerald-50 text-[#0F3822] text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-200/60 uppercase tracking-wider"
      >
        {{ product.badge }}
      </span>
      <span
        v-else-if="category"
        class="bg-emerald-50 text-[#0F3822] text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-200/60 uppercase tracking-wider"
      >
        {{ category.name }}
      </span>
      <span
        v-if="product.tag"
        class="bg-gray-100 text-gray-700 text-[10px] font-semibold px-2 py-0.5 rounded-full"
      >
        {{ product.tag }}
      </span>
      <span
        v-if="product.isPreorder"
        class="bg-amber-100 text-amber-900 text-[10px] font-bold px-2 py-0.5 rounded-full"
      >
        PO H-{{ product.preorderLeadDays || 1 }}
      </span>
      <template v-if="product.categorySubtitle">
        <span v-if="product.badge || category || product.tag">•</span>
        <span class="text-gray-500 text-[11px]">{{ product.categorySubtitle }}</span>
      </template>
    </div>

    <h2 class="text-xl font-black text-gray-900 leading-tight tracking-tight mt-1">
      {{ product.name }}
    </h2>

    <div class="mt-1.5 flex items-baseline gap-2">
      <span class="text-2xl font-black text-gray-900 tabular-nums">
        Rp {{ product.price.toLocaleString('id-ID') }}
      </span>
      <template v-if="product.originalPrice && product.originalPrice > product.price">
        <span class="text-xs text-gray-400 line-through tabular-nums">
          Rp {{ product.originalPrice.toLocaleString('id-ID') }}
        </span>
        <span
          v-if="discountPercent > 0"
          class="text-[10px] font-bold text-[#C75A1F] bg-[#FFE7D9] px-2 py-0.5 rounded-full tabular-nums"
        >
          Hemat {{ discountPercent }}%
        </span>
      </template>
    </div>

    <p
      v-if="product.isPreorder && product.preorderNote"
      class="mt-2 text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200/70 rounded-xl px-3 py-1.5"
    >
      {{ product.preorderNote }}
    </p>

    <div
      v-if="product.nutritionNote"
      class="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EAF2ED] text-[11px] text-[#0F3822] font-medium border border-[#D5E3D8]/60"
    >
      <Leaf class="h-3.5 w-3.5 text-[#0F3822] stroke-[1.8] shrink-0" />
      <span>{{ product.nutritionNote }}</span>
    </div>

    <p v-if="product.description" class="text-xs text-gray-600 leading-relaxed mt-2.5">
      {{ product.description }}
    </p>
  </div>
</template>
