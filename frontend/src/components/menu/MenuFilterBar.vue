<script setup lang="ts">
import { ref } from 'vue';
import {
  Coffee,
  Flame,
  Heart,
  Search,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Star,
} from 'lucide-vue-next';
import type { V2CatalogCategory } from '@/utils/catalogApi';
import type { TaxonomyChip } from '@/composables/useMenuCatalog';

defineProps<{
  searchQuery: string;
  hasAdvancedFilter: boolean;
  hasBestSellerProducts?: boolean;
  isBestSellerOnly: boolean;
  isFavoriteOnly: boolean;
  favoriteCount: number;
  isPriceUnder30k: boolean;
  dynamicTaxonomyChips: TaxonomyChip[];
  selectedTaxonomyKeys: string[];
  activeCategories: V2CatalogCategory[];
  activeCategory: string;
}>();

const emit = defineEmits<{
  'update:searchQuery': [value: string];
  'open-filter-drawer': [];
  'toggle-best-seller': [];
  'toggle-favorite': [];
  'toggle-under-30k': [];
  'toggle-taxonomy': [key: string];
  'update:activeCategory': [slug: string];
}>();

const searchInputRef = ref<HTMLInputElement | null>(null);

defineExpose({
  focusSearchInput: () => searchInputRef.value?.focus(),
});
</script>

<template>
  <!-- 3. SMART SEARCH BAR & QUICK FILTERS -->
  <div class="px-4 pt-2">
    <div class="flex items-center gap-2">
      <div class="relative flex-1 group">
        <Search class="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 group-focus-within:text-[#0F3822] transition-colors duration-150" />
        <input
          ref="searchInputRef"
          :value="searchQuery"
          @input="emit('update:searchQuery', ($event.target as HTMLInputElement).value)"
          type="text"
          aria-label="Cari menu"
          placeholder="Cari kopi, pastry, atau beans..."
          class="w-full h-10 pl-10 pr-4 rounded-2xl bg-white border border-gray-200/90 text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#0F3822]/40 focus:ring-4 focus:ring-[#0F3822]/10 shadow-2xs transition-colors duration-150 ease-out"
        />
      </div>
      <button
        type="button"
        @click="emit('open-filter-drawer')"
        class="h-10 w-10 rounded-2xl bg-white border border-gray-200/90 flex items-center justify-center text-gray-700 shadow-2xs hover:bg-gray-50 active:scale-95 transition-transform duration-150 relative cursor-pointer shrink-0"
        aria-label="Filter Lanjutan"
      >
        <SlidersHorizontal class="h-4 w-4" />
        <span
          v-if="hasAdvancedFilter"
          class="absolute top-2.5 right-2.5 h-1.5 w-1.5 rounded-full bg-amber-500"
        />
      </button>
    </div>

    <!-- Quick Filter Chips (Dinamis dari Varian & Addon Aktual Produk) -->
    <div class="flex gap-2 overflow-x-auto no-scrollbar py-2.5 mt-0.5">
      <button
        v-if="hasBestSellerProducts"
        type="button"
        @click="emit('toggle-best-seller')"
        class="h-8 px-3 rounded-full text-[11px] font-semibold flex items-center gap-1.5 shadow-2xs transition-colors shrink-0 cursor-pointer"
        :class="isBestSellerOnly ? 'bg-[#FCE0CB] text-[#3B2012]' : 'bg-[#E5ECE7] text-gray-800 hover:bg-[#DCE4DE]'"
      >
        <Flame class="h-3.5 w-3.5 stroke-[2]" :class="isBestSellerOnly ? 'text-[#3B2012]' : 'text-amber-600'" />
        <span>Terlaris</span>
      </button>

      <button
        type="button"
        @click="emit('toggle-favorite')"
        class="h-8 px-3 rounded-full text-[11px] font-semibold flex items-center gap-1.5 shadow-2xs transition-colors shrink-0 cursor-pointer"
        :class="isFavoriteOnly ? 'bg-[#0F3822] text-white' : 'bg-[#E5ECE7] text-gray-800 hover:bg-[#DCE4DE]'"
      >
        <Heart
          class="h-3.5 w-3.5 stroke-[2]"
          :class="isFavoriteOnly ? 'fill-rose-300 text-rose-300' : 'fill-rose-500 text-rose-500'"
        />
        <span>Favorit</span>
        <span v-if="favoriteCount > 0" class="text-[10px] font-black tabular-nums opacity-85">
          ({{ favoriteCount }})
        </span>
      </button>

      <button
        type="button"
        @click="emit('toggle-under-30k')"
        class="h-8 px-3 rounded-full text-[11px] font-medium flex items-center gap-1 shadow-2xs transition-colors shrink-0 cursor-pointer"
        :class="isPriceUnder30k ? 'bg-[#0F3822] text-white font-semibold' : 'bg-[#E5ECE7] text-gray-800 hover:bg-[#DCE4DE]'"
      >
        <span>Harga &lt; 30rb</span>
      </button>

      <button
        v-for="chip in dynamicTaxonomyChips"
        :key="chip.key"
        type="button"
        @click="emit('toggle-taxonomy', chip.key)"
        class="h-8 px-3 rounded-full text-[11px] font-medium flex items-center gap-1.5 shadow-2xs transition-colors shrink-0 cursor-pointer"
        :class="selectedTaxonomyKeys.includes(chip.key) ? 'bg-[#0F3822] text-white font-semibold' : 'bg-[#E5ECE7] text-gray-800 hover:bg-[#DCE4DE]'"
      >
        <Snowflake
          v-if="chip.icon === 'snowflake'"
          class="h-3.5 w-3.5 stroke-[2]"
          :class="selectedTaxonomyKeys.includes(chip.key) ? 'text-emerald-200' : 'text-gray-700'"
        />
        <Flame
          v-else-if="chip.icon === 'flame'"
          class="h-3.5 w-3.5 stroke-[2]"
          :class="selectedTaxonomyKeys.includes(chip.key) ? 'text-amber-300' : 'text-gray-700'"
        />
        <Coffee
          v-else-if="chip.icon === 'coffee'"
          class="h-3.5 w-3.5 stroke-[2]"
          :class="selectedTaxonomyKeys.includes(chip.key) ? 'text-emerald-200' : 'text-gray-700'"
        />
        <Sparkles
          v-else-if="chip.icon === 'sparkles'"
          class="h-3.5 w-3.5 stroke-[2]"
          :class="selectedTaxonomyKeys.includes(chip.key) ? 'text-emerald-200' : 'text-gray-700'"
        />
        <span>{{ chip.label }}</span>
      </button>
    </div>
  </div>

  <!-- 4. CATEGORY PILLS FILTER (Dinamis dari Kategori Aktif) -->
  <div class="px-4 py-1">
    <div class="flex gap-2 overflow-x-auto no-scrollbar py-1">
      <button
        type="button"
        @click="emit('update:activeCategory', 'all')"
        class="h-8 rounded-full px-4 text-xs font-semibold transition-colors duration-150 cursor-pointer shadow-2xs shrink-0 flex items-center"
        :class="activeCategory === 'all' ? 'bg-[#0F3822] text-white shadow-xs' : 'bg-white text-gray-800 border border-gray-100 hover:bg-gray-50'"
      >
        Semua
      </button>
      <button
        v-for="cat in activeCategories"
        :key="cat.id"
        type="button"
        @click="emit('update:activeCategory', cat.slug)"
        class="h-8 rounded-full px-3.5 text-xs font-semibold transition-colors duration-150 cursor-pointer shadow-2xs shrink-0 flex items-center gap-1.5"
        :class="activeCategory === cat.slug ? 'bg-[#0F3822] text-white shadow-xs' : 'bg-white text-gray-800 border border-gray-100 hover:bg-gray-50'"
      >
        <Star
          v-if="cat.slug.includes('signature')"
          class="h-3.5 w-3.5 stroke-[1.8] transition-colors"
          :class="activeCategory === cat.slug ? 'text-amber-300' : 'text-[#9E6E27]'"
        />
        <span>{{ cat.name }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.no-scrollbar::-webkit-scrollbar {
  display: none;
}
.no-scrollbar {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
</style>
