<script setup lang="ts">
import { LayoutGrid, List, Plus, Star } from 'lucide-vue-next';
import type { V2CatalogProduct } from '@/utils/catalogApi';
import { getBadgeBgClass, type MenuSectionView } from '@/composables/useMenuCatalog';

defineProps<{
  section: MenuSectionView;
  sectionIndex: number;
  viewMode: 'list' | 'grid';
}>();

const emit = defineEmits<{
  'update:viewMode': [mode: 'list' | 'grid'];
  'open-product': [slug: string];
  'add-product': [product: V2CatalogProduct];
}>();
</script>

<template>
  <div>
    <!-- Section Header -->
    <div class="flex items-center justify-between mb-3">
      <div class="flex items-center gap-2 min-w-0 pr-2">
        <span class="h-4 w-1 rounded-full shrink-0" :class="section.indicatorClass" />
        <h2 class="text-sm font-black text-gray-900 tracking-tight truncate">{{ section.title }}</h2>
      </div>
      <!-- Toggle Grid vs List Segmented Pill -->
      <div v-if="sectionIndex === 0" class="bg-[#E5ECE7] p-0.5 rounded-lg flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          @click="emit('update:viewMode', 'list')"
          class="h-8 w-8 rounded-md flex items-center justify-center transition-colors cursor-pointer"
          :class="viewMode === 'list' ? 'bg-white text-[#0F3822] shadow-2xs' : 'text-gray-500 hover:text-gray-700'"
          aria-label="Tampilan Baris / List"
        >
          <List class="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          @click="emit('update:viewMode', 'grid')"
          class="h-8 w-8 rounded-md flex items-center justify-center transition-colors cursor-pointer"
          :class="viewMode === 'grid' ? 'bg-white text-[#0F3822] shadow-2xs' : 'text-gray-500 hover:text-gray-700'"
          aria-label="Tampilan Grid 2-Kolom"
        >
          <LayoutGrid class="h-3.5 w-3.5" />
        </button>
      </div>
    </div>

    <!-- TAMPILAN MODE 1: LIST CARD (Horizontal 1:1 Thumbnail) -->
    <div v-if="viewMode === 'list'" class="space-y-3">
      <div
        v-for="item in section.items"
        :key="item.id"
        tabindex="0"
        role="link"
        :aria-label="`Lihat detail menu ${item.name}`"
        @click="emit('open-product', item.slug)"
        @keydown.enter="emit('open-product', item.slug)"
        class="rounded-2xl border border-gray-200/90 bg-white p-3 shadow-2xs flex gap-3 hover:border-gray-300 transition group cursor-pointer focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:outline-none"
        :class="!item.isAvailable ? 'opacity-75' : ''"
      >
        <div class="relative w-24 h-24 rounded-xl overflow-hidden bg-gray-100 shrink-0 aspect-square">
          <img
            :src="item.imagePath"
            :alt="item.name"
            class="h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-110"
            :class="!item.isAvailable ? 'grayscale' : ''"
          />
          <span
            v-if="!item.isAvailable"
            class="absolute inset-0 bg-black/45 flex items-center justify-center text-[10px] font-black text-white uppercase tracking-wider"
          >
            Habis
          </span>
          <span
            v-else-if="item.badge"
            :class="getBadgeBgClass(item.badge)"
            class="absolute top-1.5 left-1.5 rounded-md px-1.5 py-0.5 text-[8px] font-bold text-white shadow-xs"
          >
            {{ item.badge }}
          </span>
          <span
            v-if="item.isPreorder && item.isAvailable"
            class="absolute bottom-1.5 left-1.5 rounded-md bg-amber-500 px-1.5 py-0.5 text-[8px] font-bold text-gray-900 shadow-xs"
          >
            PO H-{{ item.preorderLeadDays || 1 }}
          </span>
        </div>
        <div class="flex-1 min-w-0 flex flex-col justify-between py-0.5">
          <div>
            <h3 class="text-xs font-black text-gray-900 truncate">{{ item.name }}</h3>
            <p v-if="item.description" class="text-[10px] text-gray-500 line-clamp-2 mt-0.5 leading-snug">
              {{ item.description }}
            </p>
            <div v-if="item.tag || item.isPreorder" class="mt-1 flex items-center gap-1 flex-wrap">
              <span
                v-if="item.tag"
                class="text-[9px] font-semibold text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded-md"
              >
                {{ item.tag }}
              </span>
              <span
                v-if="item.isPreorder"
                class="text-[9px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded-md"
              >
                Pre-Order H-{{ item.preorderLeadDays || 1 }}
              </span>
            </div>
          </div>
          <div class="mt-2 flex items-center justify-between">
            <div>
              <span
                v-if="item.originalPrice && item.originalPrice > item.price"
                class="text-[9px] text-gray-400 line-through tabular-nums block leading-none"
              >
                Rp {{ item.originalPrice.toLocaleString('id-ID') }}
              </span>
              <span class="tabular-nums font-black text-xs text-gray-900 mt-0.5 block">
                Rp {{ item.price.toLocaleString('id-ID') }}
              </span>
            </div>
            <button
              type="button"
              :disabled="!item.isAvailable"
              @click.stop="emit('add-product', item)"
              class="h-8 w-8 rounded-full flex items-center justify-center transition-transform shrink-0 shadow-xs"
              :class="
                item.isAvailable
                  ? 'bg-[#0F3822] text-white hover:bg-[#18492E] active:scale-90 cursor-pointer'
                  : 'bg-gray-200 text-gray-400 cursor-not-allowed'
              "
              :aria-label="item.isAvailable ? `Tambah ${item.name}` : `${item.name} sedang habis`"
            >
              <Plus class="h-4 w-4 stroke-[2.5]" />
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- TAMPILAN MODE 2: GRID CARD (2-Column Grid) -->
    <div v-else class="grid grid-cols-2 gap-3">
      <div
        v-for="item in section.items"
        :key="item.id"
        tabindex="0"
        role="link"
        :aria-label="`Lihat detail menu ${item.name}`"
        @click="emit('open-product', item.slug)"
        @keydown.enter="emit('open-product', item.slug)"
        class="rounded-2xl border border-gray-200 bg-white p-2.5 shadow-2xs flex flex-col justify-between hover:border-gray-300 transition group cursor-pointer focus-visible:ring-2 focus-visible:ring-[#0F3822] focus-visible:outline-none"
        :class="!item.isAvailable ? 'opacity-75' : ''"
      >
        <div>
          <div class="relative aspect-square w-full rounded-xl overflow-hidden bg-gray-100">
            <img
              :src="item.imagePath"
              :alt="item.name"
              class="h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-110"
              :class="!item.isAvailable ? 'grayscale' : ''"
            />
            <span
              v-if="!item.isAvailable"
              class="absolute inset-0 bg-black/45 flex items-center justify-center text-[11px] font-black text-white uppercase tracking-wider"
            >
              Habis
            </span>
            <template v-else>
              <span
                v-if="item.isBestSeller"
                class="absolute top-1.5 left-1.5 rounded-full bg-black/65 backdrop-blur-xs h-6 w-6 flex items-center justify-center shadow-xs border border-white/20"
              >
                <Star class="h-3 w-3 fill-amber-400 text-amber-400" />
              </span>
              <span
                v-else-if="item.badge"
                :class="getBadgeBgClass(item.badge)"
                class="absolute top-1.5 left-1.5 rounded-md px-1.5 py-0.5 text-[8px] font-bold text-white shadow-xs"
              >
                {{ item.badge }}
              </span>
              <span
                v-if="item.isPreorder"
                class="absolute bottom-1.5 left-1.5 rounded-md bg-amber-500 px-1.5 py-0.5 text-[8px] font-bold text-gray-900 shadow-xs"
              >
                PO H-{{ item.preorderLeadDays || 1 }}
              </span>
            </template>
          </div>
          <h3 class="text-xs font-black text-gray-900 mt-2 truncate">{{ item.name }}</h3>
          <p v-if="item.description" class="text-[10px] text-gray-500 line-clamp-2 mt-0.5 leading-snug">
            {{ item.description }}
          </p>
          <span
            v-if="item.tag"
            class="inline-block mt-1 text-[9px] font-semibold text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded-md"
          >
            {{ item.tag }}
          </span>
        </div>

        <div class="mt-2.5 pt-2 border-t border-gray-100 flex items-center justify-between">
          <div>
            <span
              v-if="item.originalPrice && item.originalPrice > item.price"
              class="text-[9px] text-gray-400 line-through tabular-nums block leading-none"
            >
              Rp {{ item.originalPrice.toLocaleString('id-ID') }}
            </span>
            <span class="tabular-nums font-black text-xs text-gray-900 mt-0.5 block">
              Rp {{ item.price.toLocaleString('id-ID') }}
            </span>
          </div>
          <button
            type="button"
            :disabled="!item.isAvailable"
            @click.stop="emit('add-product', item)"
            class="h-8 w-8 rounded-full flex items-center justify-center transition-transform shrink-0 shadow-xs"
            :class="
              item.isAvailable
                ? 'bg-[#0F3822] text-white hover:bg-[#18492E] active:scale-90 cursor-pointer'
                : 'bg-gray-200 text-gray-400 cursor-not-allowed'
            "
            :aria-label="item.isAvailable ? `Tambah ${item.name}` : `${item.name} sedang habis`"
          >
            <Plus class="h-4 w-4 stroke-[2.5]" />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
