<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import {
  DrawerRoot,
  DrawerPortal,
  DrawerOverlay,
  DrawerContent,
  DrawerTitle,
  DrawerDescription,
} from 'vaul-vue';
import {
  Check,
  Flame,
  SlidersHorizontal,
  Snowflake,
  Star,
  X,
} from 'lucide-vue-next';

export interface FilterState {
  categories: string[];
  temperature: 'all' | 'iced' | 'hot';
  dietary: string[];
  maxPrice: number;
  sortBy: 'popular' | 'rating' | 'cheapest' | 'newest';
}

const props = withDefaults(
  defineProps<{
    open: boolean;
    resultCount?: number;
    categories?: Array<{ id: string; slug: string; name: string }>;
  }>(),
  {
    resultCount: 10,
    categories: () => [],
  }
);

const emit = defineEmits<{
  (e: 'update:open', val: boolean): void;
  (e: 'apply', filters: FilterState): void;
  (e: 'reset'): void;
}>();

const route = useRoute();

watch(
  () => route.fullPath,
  () => {
    if (props.open) {
      emit('update:open', false);
    }
  },
);

// Filter States (Netral — tanpa default preset paksaan)
const selectedCategories = ref<string[]>([]);
const selectedTemperature = ref<'all' | 'iced' | 'hot'>('all');
const selectedDietary = ref<string[]>([]);
const maxPrice = ref<number>(50000);
const sortBy = ref<'popular' | 'rating' | 'cheapest' | 'newest'>('popular');

// Category Options Dinamis dari Katalog
const categoryOptions = computed(() => [
  { id: 'all', label: 'Semua' },
  ...props.categories.map((c) => ({ id: c.slug, label: c.name })),
]);

function toggleCategory(catId: string) {
  if (catId === 'all') {
    selectedCategories.value = [];
    return;
  }
  const index = selectedCategories.value.indexOf(catId);
  if (index > -1) {
    selectedCategories.value.splice(index, 1);
  } else {
    selectedCategories.value.push(catId);
  }
}

function isCategorySelected(catId: string) {
  if (catId === 'all') return selectedCategories.value.length === 0;
  return selectedCategories.value.includes(catId);
}

// Dietary Options Sesuai Gambar 1 Stitch
const dietaryOptions = [
  { id: 'plant_based', label: 'Plant-based / Oat' },
  { id: 'low_cal', label: 'Rendah Kalori' },
  { id: 'sugar_free', label: 'Bebas Gula (0%)' },
  { id: 'less_sweet', label: 'Less Sweet (50%)' },
  { id: 'non_dairy', label: 'Non-Dairy' },
];

function toggleDietary(dietId: string) {
  const index = selectedDietary.value.indexOf(dietId);
  if (index > -1) {
    selectedDietary.value.splice(index, 1);
  } else {
    selectedDietary.value.push(dietId);
  }
}

function isDietarySelected(dietId: string) {
  return selectedDietary.value.includes(dietId);
}

// Price Presets & Dynamic Slider Fill
const sliderPercentage = computed(() => {
  const min = 18000;
  const max = 50000;
  return Math.max(0, Math.min(100, ((maxPrice.value - min) / (max - min)) * 100));
});

const activePricePreset = computed(() => {
  if (maxPrice.value <= 25000) return '<25k';
  if (maxPrice.value <= 35000) return '25k-35k';
  return '>35k';
});

function setPricePreset(preset: '<25k' | '25k-35k' | '>35k') {
  if (preset === '<25k') maxPrice.value = 25000;
  else if (preset === '25k-35k') maxPrice.value = 35000;
  else maxPrice.value = 50000;
}

// Sorting Options
const sortingOptions = [
  { id: 'popular', label: 'Paling Populer', hasStar: true },
  { id: 'cheapest', label: 'Harga Termurah', hasStar: false },
  { id: 'newest', label: 'Menu Terbaru', hasStar: false },
];

function handleReset() {
  selectedCategories.value = [];
  selectedTemperature.value = 'all';
  selectedDietary.value = [];
  maxPrice.value = 50000;
  sortBy.value = 'popular';
  emit('reset');
}

function handleApply() {
  emit('apply', {
    categories: [...selectedCategories.value],
    temperature: selectedTemperature.value,
    dietary: [...selectedDietary.value],
    maxPrice: maxPrice.value,
    sortBy: sortBy.value,
  });
  emit('update:open', false);
}
</script>

<template>
  <DrawerRoot :open="props.open" @update:open="emit('update:open', $event)">
    <DrawerPortal>
      <!-- Backdrop Overlay -->
      <DrawerOverlay class="fixed inset-0 z-50 bg-black/50 backdrop-blur-2xs transition-opacity duration-300" />

      <!-- Bottom Sheet Modal Container Berbasis Vaul-Vue -->
      <DrawerContent
        class="fixed bottom-0 left-0 right-0 z-50 mx-auto max-w-md rounded-t-3xl bg-white p-5 shadow-2xl flex flex-col focus:outline-none max-h-[88vh] select-none"
      >
        <!-- Drag Handle Bar Bawaan Vaul Gestur Sentuh -->
        <div class="w-12 h-1.5 bg-gray-300 rounded-full mx-auto mb-3 shrink-0 cursor-grab active:cursor-grabbing" />

        <!-- Drawer Header -->
        <div class="flex items-start justify-between pb-3 border-b border-gray-100 shrink-0">
          <div>
            <div class="flex items-center gap-2">
              <SlidersHorizontal class="h-[18px] w-[18px] text-[#0F3822]" />
              <DrawerTitle class="text-sm font-black text-gray-900 tracking-tight">
                Filter &amp; Preferensi Menu
              </DrawerTitle>
            </div>
            <DrawerDescription class="text-[11px] text-gray-500 mt-0.5">
              Sesuaikan menu sesuai selera Anda
            </DrawerDescription>
          </div>
          <button
            type="button"
            @click="emit('update:open', false)"
            class="h-7 w-7 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 hover:bg-gray-200 transition cursor-pointer"
            aria-label="Tutup Filter"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <!-- Scrollable Body Content (Isolated Overscroll Containment) -->
        <div class="overflow-y-auto overscroll-contain no-scrollbar py-3 px-1.5 -mx-1.5 space-y-5 flex-1">
          <!-- 1. KATEGORI MENU -->
          <div>
            <div class="flex items-center justify-between mb-2.5">
              <span class="text-xs font-black text-gray-900">Kategori Menu</span>
              <span class="text-[11px] font-bold text-emerald-800">
                {{ selectedCategories.length > 0 ? `${selectedCategories.length} Terpilih` : 'Semua Kategori' }}
              </span>
            </div>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="cat in categoryOptions"
                :key="cat.id"
                type="button"
                @click="toggleCategory(cat.id)"
                class="h-8 px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                :class="isCategorySelected(cat.id)
                  ? 'bg-[#0F3822] text-white shadow-xs'
                  : 'bg-[#E5ECE7] text-gray-800 hover:bg-[#DCE4DE]'"
              >
                <Check v-if="isCategorySelected(cat.id) && cat.id !== 'all'" class="h-3.5 w-3.5 stroke-[2.5]" />
                <span>{{ cat.label }}</span>
              </button>
            </div>
          </div>

          <!-- 2. SUHU SAJIAN (Floating Elevated Capsule Pill Sesuai Stitch) -->
          <div>
            <span class="text-xs font-black text-gray-900 block mb-2">Suhu Sajian</span>
            <div class="bg-[#E5ECE7] rounded-full p-1 flex items-center gap-1">
              <button
                type="button"
                @click="selectedTemperature = 'all'"
                class="flex-1 h-8 rounded-full text-xs font-semibold flex items-center justify-center transition-colors cursor-pointer"
                :class="selectedTemperature === 'all'
                  ? 'bg-white text-gray-900 font-bold shadow-sm'
                  : 'text-gray-700 hover:text-gray-900'"
              >
                Semua
              </button>
              <button
                type="button"
                @click="selectedTemperature = 'iced'"
                class="flex-1 h-8 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                :class="selectedTemperature === 'iced'
                  ? 'bg-white text-[#0F3822] font-bold shadow-sm'
                  : 'text-gray-700 hover:text-gray-900'"
              >
                <Snowflake class="h-3.5 w-3.5 text-[#0F3822] stroke-[2.2]" />
                <span>Dingin (Iced)</span>
              </button>
              <button
                type="button"
                @click="selectedTemperature = 'hot'"
                class="flex-1 h-8 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                :class="selectedTemperature === 'hot'
                  ? 'bg-white text-[#9E5D20] font-bold shadow-sm'
                  : 'text-gray-700 hover:text-gray-900'"
              >
                <Flame class="h-3.5 w-3.5 text-[#9E5D20] stroke-[2]" />
                <span>Hangat (Hot)</span>
              </button>
            </div>
          </div>

          <!-- 3. PREFERENSI RASA & DIET -->
          <div>
            <span class="text-xs font-black text-gray-900 block mb-2.5">Preferensi Rasa &amp; Diet</span>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="diet in dietaryOptions"
                :key="diet.id"
                type="button"
                @click="toggleDietary(diet.id)"
                class="h-8 px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                :class="isDietarySelected(diet.id)
                  ? 'bg-[#FCE0CB] text-[#3B2012] font-bold shadow-xs'
                  : 'bg-[#E5ECE7] text-gray-800 hover:bg-[#DCE4DE]'"
              >
                <Check v-if="isDietarySelected(diet.id)" class="h-3.5 w-3.5 stroke-[2.5] text-[#3B2012]" />
                <span>{{ diet.label }}</span>
              </button>
            </div>
          </div>

          <!-- 4. RENTANG HARGA (Rounded-2xl Presets & Custom Dual-Color Thick Slider) -->
          <div>
            <div class="flex items-center justify-between mb-2">
              <span class="text-xs font-black text-gray-900">Rentang Harga</span>
              <span class="text-xs font-black text-[#0F3822] tabular-nums">
                &lt; Rp {{ maxPrice.toLocaleString('id-ID') }}
              </span>
            </div>
            <div class="grid grid-cols-3 gap-2 mb-3">
              <button
                type="button"
                @click="setPricePreset('<25k')"
                class="h-9 rounded-2xl text-xs font-semibold flex items-center justify-center transition-colors cursor-pointer shadow-2xs"
                :class="activePricePreset === '<25k'
                  ? 'bg-[#0F3822] text-white shadow-xs font-bold'
                  : 'bg-[#E5ECE7] text-gray-800 hover:bg-[#DCE4DE]'"
              >
                &lt; Rp 25rb
              </button>
              <button
                type="button"
                @click="setPricePreset('25k-35k')"
                class="h-9 rounded-2xl text-xs font-semibold flex items-center justify-center transition-colors cursor-pointer shadow-2xs"
                :class="activePricePreset === '25k-35k'
                  ? 'bg-[#0F3822] text-white shadow-xs font-bold'
                  : 'bg-[#E5ECE7] text-gray-800 hover:bg-[#DCE4DE]'"
              >
                25rb – 35rb
              </button>
              <button
                type="button"
                @click="setPricePreset('>35k')"
                class="h-9 rounded-2xl text-xs font-semibold flex items-center justify-center transition-colors cursor-pointer shadow-2xs"
                :class="activePricePreset === '>35k'
                  ? 'bg-[#0F3822] text-white shadow-xs font-bold'
                  : 'bg-[#E5ECE7] text-gray-800 hover:bg-[#DCE4DE]'"
              >
                &gt; Rp 35rb
              </button>
            </div>

            <!-- Custom Dual-Color Slider Bar (Thick Rounded Track & Solid Forest Green Thumb) -->
            <input
              v-model.number="maxPrice"
              type="range"
              min="18000"
              max="50000"
              step="1000"
              aria-label="Rentang harga maksimal"
              :style="{
                background: `linear-gradient(to right, #0F3822 0%, #0F3822 ${sliderPercentage}%, #E5ECE7 ${sliderPercentage}%, #E5ECE7 100%)`
              }"
              class="custom-range-slider w-full h-2 rounded-full cursor-pointer appearance-none outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A32] focus-visible:ring-offset-2 mt-2"
            />
          </div>

          <!-- 5. URUTKAN BERDASARKAN -->
          <div>
            <span class="text-xs font-black text-gray-900 block mb-2.5">Urutkan Berdasarkan</span>
            <div class="grid grid-cols-2 gap-2.5">
              <button
                v-for="opt in sortingOptions"
                :key="opt.id"
                type="button"
                @click="sortBy = opt.id as any"
                class="p-2.5 rounded-2xl border text-xs font-semibold flex items-center justify-between transition cursor-pointer shadow-2xs"
                :class="sortBy === opt.id
                  ? 'bg-[#E8F3EB] border-[#0F3822]/30 text-gray-900 shadow-xs'
                  : 'bg-white border-gray-200/90 text-gray-700 hover:bg-gray-50'"
              >
                <div class="flex items-center gap-1.5 truncate pr-1">
                  <Star
                    v-if="opt.hasStar"
                    class="h-3.5 w-3.5 stroke-[1.8] text-[#9E6E27] shrink-0"
                  />
                  <span class="truncate">{{ opt.label }}</span>
                </div>
                <!-- Radio Circle Indicator -->
                <span
                  class="h-3.5 w-3.5 rounded-full flex items-center justify-center shrink-0 transition"
                  :class="sortBy === opt.id ? 'bg-[#0F3822]' : 'border border-gray-300'"
                >
                  <span v-if="sortBy === opt.id" class="h-1.5 w-1.5 rounded-full bg-white" />
                </span>
              </button>
            </div>
          </div>
        </div>

        <!-- Drawer Footer Action Bar -->
        <div class="pt-3 border-t border-gray-100 flex items-center gap-3 shrink-0">
          <button
            type="button"
            @click="handleReset"
            class="h-10 px-4 rounded-2xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50 active:scale-95 transition cursor-pointer shrink-0"
          >
            Reset
          </button>
          <button
            type="button"
            @click="handleApply"
            class="flex-1 h-10 rounded-2xl bg-[#0F3822] text-white text-xs font-bold shadow-md hover:bg-[#18492E] active:scale-95 transition cursor-pointer flex items-center justify-center gap-1.5"
          >
            <span>Terapkan Filter</span>
            <span class="text-emerald-200/90 font-normal">({{ resultCount }} Menu)</span>
          </button>
        </div>
      </DrawerContent>
    </DrawerPortal>
  </DrawerRoot>
</template>

<style scoped>
.no-scrollbar::-webkit-scrollbar {
  display: none;
}
.no-scrollbar {
  -ms-overflow-style: none;
  scrollbar-width: none;
}

/* Custom Dual-Color Track & Forest Green Thumb Sesuai Stitch */
.custom-range-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background-color: #0F3822;
  cursor: pointer;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
  border: none;
}

.custom-range-slider::-moz-range-thumb {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background-color: #0F3822;
  cursor: pointer;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
  border: none;
}
</style>
