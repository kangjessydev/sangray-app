<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Check, ChevronDown, Plus, Trash2, X } from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import BottomSheet from '@/components/BottomSheet.vue';
import { useToastStore } from '@/stores/toast';
import type {
  V2AddonDisplayType,
  V2ProductAddonGroup,
  V2ProductAddonOption,
  V2ProductVariant,
} from '@/utils/catalogStorage';
import ProductPresetPickerSheet from './ProductPresetPickerSheet.vue';
import {
  DISPLAY_TYPE_OPTIONS,
  ICON_OPTIONS,
  OPTION_BADGE_PRESETS,
  formatThousands,
  makeTempId,
  parseDigits,
} from './productFormHelpers';

const props = defineProps<{
  open: boolean;
  group: V2ProductAddonGroup | null;
  isEdit: boolean;
  variants: V2ProductVariant[];
  defaultSortOrder: number;
}>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'save', group: V2ProductAddonGroup): void;
  (e: 'delete'): void;
}>();

const toastStore = useToastStore();

const expandedOptionId = ref<string | null>(null);
const isOptionBadgeSheetOpen = ref(false);
const editingOptionBadgeIndex = ref<number | null>(null);

const groupDraft = ref<V2ProductAddonGroup>({
  id: '',
  name: '',
  displayType: 'radio',
  minSelections: 0,
  maxSelections: 1,
  sortOrder: 1,
  isActive: true,
  visibleVariantIds: null,
  options: [],
});

const editingOptionBadgeValue = computed({
  get: () => {
    if (editingOptionBadgeIndex.value === null) return '';
    return groupDraft.value.options[editingOptionBadgeIndex.value]?.badge || '';
  },
  set: (val: string) => {
    if (editingOptionBadgeIndex.value === null) return;
    const opt = groupDraft.value.options[editingOptionBadgeIndex.value];
    if (opt) opt.badge = val;
  },
});

function cloneGroup(g: V2ProductAddonGroup): V2ProductAddonGroup {
  return {
    ...g,
    displayType: g.displayType || (g.maxSelections > 1 ? 'checkbox' : 'radio'),
    visibleVariantIds:
      Array.isArray(g.visibleVariantIds) && g.visibleVariantIds.length > 0
        ? [...g.visibleVariantIds]
        : null,
    options: (g.options || []).map((o) => ({
      ...o,
      description: o.description || '',
      badge: o.badge || '',
      icon: o.icon ?? null,
    })),
  };
}

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) {
      isOptionBadgeSheetOpen.value = false;
      editingOptionBadgeIndex.value = null;
      expandedOptionId.value = null;
      return;
    }

    if (props.group) {
      const cloned = cloneGroup(props.group);
      if (Array.isArray(cloned.visibleVariantIds)) {
        const validVariantIds = new Set(props.variants.map((v) => v.id));
        const sanitized = cloned.visibleVariantIds.filter((id) => validVariantIds.has(id));
        cloned.visibleVariantIds = sanitized.length > 0 ? sanitized : null;
      }
      groupDraft.value = cloned;
      expandedOptionId.value = null;
    } else {
      const firstOptId = makeTempId('opt');
      groupDraft.value = {
        id: makeTempId('grp'),
        name: '',
        displayType: 'radio',
        minSelections: 0,
        maxSelections: 1,
        sortOrder: props.defaultSortOrder,
        isActive: true,
        visibleVariantIds: null,
        options: [
          {
            id: firstOptId,
            name: '',
            description: '',
            badge: '',
            icon: null,
            price: 0,
            isAvailable: true,
            sortOrder: 1,
          },
        ],
      };
      expandedOptionId.value = firstOptId;
    }
  },
  { immediate: true },
);

watch(isOptionBadgeSheetOpen, (open) => {
  if (!open) {
    editingOptionBadgeIndex.value = null;
  }
});

function onGroupMaxSelectionsInput(event: Event) {
  const target = event.target as HTMLInputElement;
  const digits = target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  target.value = digits;
  groupDraft.value.maxSelections = digits ? Number(digits) : 0;
}

function onOptionPriceInput(opt: V2ProductAddonOption, event: Event) {
  const target = event.target as HTMLInputElement;
  const formatted = formatThousands(target.value);
  target.value = formatted;
  opt.price = parseDigits(formatted) ?? 0;
}

function setGroupVariantScope(restricted: boolean) {
  if (!restricted) {
    groupDraft.value.visibleVariantIds = null;
    return;
  }
  const firstId = props.variants[0]?.id;
  groupDraft.value.visibleVariantIds = firstId ? [firstId] : [];
}

function toggleGroupVisibleVariant(variantId: string) {
  const current = Array.isArray(groupDraft.value.visibleVariantIds)
    ? [...groupDraft.value.visibleVariantIds]
    : [];
  const idx = current.indexOf(variantId);
  if (idx >= 0) {
    current.splice(idx, 1);
  } else {
    current.push(variantId);
  }
  groupDraft.value.visibleVariantIds = current;
}

function setDraftRequired(required: boolean) {
  groupDraft.value.minSelections = required ? Math.max(1, groupDraft.value.minSelections || 1) : 0;
  if (groupDraft.value.maxSelections < groupDraft.value.minSelections) {
    groupDraft.value.maxSelections = groupDraft.value.minSelections;
  }
}

function setDraftDisplayType(displayType: V2AddonDisplayType) {
  groupDraft.value.displayType = displayType;
  if (displayType === 'tab' || displayType === 'radio') {
    groupDraft.value.maxSelections = 1;
    if (groupDraft.value.minSelections > 1) {
      groupDraft.value.minSelections = 1;
    }
  } else if (groupDraft.value.maxSelections <= 1) {
    groupDraft.value.maxSelections = Math.max(2, groupDraft.value.options.length || 3);
  }
}

function toggleOptionAccordion(optionId: string) {
  expandedOptionId.value = expandedOptionId.value === optionId ? null : optionId;
}

function addDraftOption() {
  const newOptId = makeTempId('opt');
  groupDraft.value.options.push({
    id: newOptId,
    name: '',
    description: '',
    badge: '',
    icon: null,
    price: 0,
    isAvailable: true,
    sortOrder: groupDraft.value.options.length + 1,
  });
  expandedOptionId.value = newOptId;
}

function removeDraftOption(optionIndex: number) {
  const removed = groupDraft.value.options[optionIndex];
  groupDraft.value.options.splice(optionIndex, 1);
  if (removed && expandedOptionId.value === removed.id) {
    expandedOptionId.value = null;
  }
}

function openOptionBadgeSheet(optionIndex: number) {
  if (!groupDraft.value.options[optionIndex]) return;
  editingOptionBadgeIndex.value = optionIndex;
  isOptionBadgeSheetOpen.value = true;
}

function handleSave() {
  const trimmedName = groupDraft.value.name.trim();
  if (!trimmedName) {
    toastStore.error('Nama grup opsi wajib diisi');
    return;
  }

  const minSel = Math.max(0, Math.floor(Number(groupDraft.value.minSelections) || 0));
  if (minSel >= 1 && groupDraft.value.options.length < minSel) {
    toastStore.error(`Grup opsi ini mewajibkan minimal ${minSel} pilihan opsi.`);
    return;
  }

  for (let i = 0; i < groupDraft.value.options.length; i++) {
    const opt = groupDraft.value.options[i];
    if (!opt.name.trim()) {
      toastStore.error(`Nama opsi ke-${i + 1} belum diisi`);
      return;
    }
    if (!Number.isFinite(Number(opt.price)) || Number(opt.price) < 0) {
      toastStore.error(`Harga opsi "${opt.name}" harus 0 atau lebih`);
      return;
    }
  }

  const displayType: V2AddonDisplayType = groupDraft.value.displayType || 'radio';
  const maxSel =
    displayType === 'checkbox'
      ? Math.max(minSel || 1, Math.floor(Number(groupDraft.value.maxSelections) || 2))
      : 1;

  const validDraftVariantIds = new Set(props.variants.map((v) => v.id));
  const sanitizedDraftVisibleIds = Array.isArray(groupDraft.value.visibleVariantIds)
    ? groupDraft.value.visibleVariantIds.filter((id) => validDraftVariantIds.has(id))
    : [];

  if (Array.isArray(groupDraft.value.visibleVariantIds) && sanitizedDraftVisibleIds.length === 0) {
    toastStore.error('Pilih minimal 1 varian atau pilih "Semua Varian"');
    return;
  }

  emit('save', {
    id: groupDraft.value.id || makeTempId('grp'),
    name: trimmedName,
    displayType,
    minSelections: minSel,
    maxSelections: maxSel,
    sortOrder: props.isEdit ? groupDraft.value.sortOrder || props.defaultSortOrder : props.defaultSortOrder,
    isActive: Boolean(groupDraft.value.isActive),
    visibleVariantIds: sanitizedDraftVisibleIds.length > 0 ? sanitizedDraftVisibleIds : null,
    options: groupDraft.value.options.map((o, idx) => ({
      id: o.id || makeTempId('opt'),
      name: o.name.trim(),
      description: o.description?.trim() || null,
      badge: o.badge?.trim() || null,
      icon: displayType === 'tab' ? o.icon || null : null,
      price: Math.max(0, Number(o.price) || 0),
      isAvailable: Boolean(o.isAvailable),
      sortOrder: idx + 1,
    })),
  });
  emit('update:open', false);
}

function handleDelete() {
  emit('delete');
  emit('update:open', false);
}
</script>

<template>
  <BottomSheet
    :open="open"
    :title="isEdit ? 'Edit Grup Opsi' : 'Tambah Grup Opsi'"
    description="Atur aturan pemilihan grup beserta daftar opsinya"
    max-height-class="max-h-[88vh]"
    content-class="p-0"
    :hide-handle="true"
    @update:open="emit('update:open', $event)"
  >
    <template #header="{ close }">
      <div class="px-5 pt-3 pb-3 border-b border-gray-100 space-y-2.5">
        <div class="mx-auto h-1.5 w-12 rounded-full bg-gray-200" aria-hidden="true" />
        <div class="flex items-center justify-between gap-2">
          <div>
            <p class="text-base font-black text-gray-900">
              {{ isEdit ? 'Edit Grup Opsi' : 'Tambah Grup Opsi' }}
            </p>
            <p class="text-[11px] text-gray-500">
              Atur aturan pemilihan grup beserta daftar opsinya
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup editor grup opsi"
            @click="close"
            class="h-8 w-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer"
          >
            <X class="w-4 h-4" />
          </button>
        </div>
      </div>
    </template>

    <!-- Body Scrollable 1-Kolom Lega -->
    <div class="p-5 space-y-4">
      <!-- Nama Grup -->
      <div class="space-y-1.5">
        <label for="group-draft-name" class="text-xs font-bold text-gray-700 block">
          Nama Grup <span class="text-rose-500">*</span>
        </label>
        <input
          id="group-draft-name"
          v-model="groupDraft.name"
          type="text"
          placeholder="Contoh: Pilihan Susu, Takaran Gula, Topping"
          class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-semibold text-gray-900 placeholder:text-gray-400 focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
        />
      </div>

      <!-- Tipe Tampilan -->
      <div class="space-y-1.5">
        <span class="text-xs font-bold text-gray-700 block">Tipe Tampilan</span>
        <div class="rounded-full bg-[#E5ECE7] p-1 grid grid-cols-3 gap-1" role="group" aria-label="Tipe Tampilan">
          <button
            v-for="dt in DISPLAY_TYPE_OPTIONS"
            :key="dt.value"
            type="button"
            :aria-pressed="(groupDraft.displayType || 'radio') === dt.value"
            @click="setDraftDisplayType(dt.value)"
            class="h-9 px-2.5 rounded-full text-[11px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
            :class="
              (groupDraft.displayType || 'radio') === dt.value
                ? 'bg-white text-[#0F3822] font-bold shadow-2xs'
                : 'text-gray-700 font-semibold hover:text-gray-900'
            "
          >
            {{ dt.label }}
          </button>
        </div>
      </div>

      <!-- Aturan Wajib & Maksimal Pilih -->
      <div class="rounded-2xl bg-[#F7FAF8] border border-gray-200/70 divide-y divide-gray-200/60">
        <div class="p-3.5 space-y-2">
          <div>
            <p class="text-xs font-bold text-gray-900">Aturan Pilih</p>
            <p class="text-[11px] text-gray-500">Minimal pilih 1 opsi sebelum masuk keranjang</p>
          </div>
          <div class="rounded-full bg-[#E5ECE7] p-1 grid grid-cols-2 gap-1" role="group" aria-label="Aturan Pilih">
            <button
              type="button"
              :aria-pressed="groupDraft.minSelections >= 1"
              @click="setDraftRequired(true)"
              class="h-9 px-3 rounded-full text-[11px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
              :class="
                groupDraft.minSelections >= 1
                  ? 'bg-white text-[#0F3822] font-bold shadow-2xs'
                  : 'text-gray-700 font-semibold hover:text-gray-900'
              "
            >
              Wajib
            </button>
            <button
              type="button"
              :aria-pressed="groupDraft.minSelections === 0"
              @click="setDraftRequired(false)"
              class="h-9 px-3 rounded-full text-[11px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
              :class="
                groupDraft.minSelections === 0
                  ? 'bg-white text-[#0F3822] font-bold shadow-2xs'
                  : 'text-gray-700 font-semibold hover:text-gray-900'
              "
            >
              Opsional
            </button>
          </div>
        </div>

        <div v-if="groupDraft.displayType === 'checkbox'" class="p-3.5 space-y-1.5">
          <label for="group-draft-max" class="text-xs font-bold text-gray-700 block">
            Maksimal Pilihan (Multi-Pilih)
          </label>
          <input
            id="group-draft-max"
            :value="groupDraft.maxSelections || ''"
            @input="onGroupMaxSelectionsInput"
            type="text"
            inputmode="numeric"
            placeholder="2"
            class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-white text-xs font-semibold text-gray-900 tabular-nums placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
          />
        </div>

        <div class="p-3.5 flex items-center justify-between gap-3">
          <div>
            <p class="text-xs font-bold text-gray-900">Grup Aktif</p>
            <p class="text-[11px] text-gray-500">Tampilkan grup ini di halaman menu user</p>
          </div>
          <button
            type="button"
            role="switch"
            :aria-checked="groupDraft.isActive"
            aria-label="Grup Aktif"
            @click="groupDraft.isActive = !groupDraft.isActive"
            class="w-11 h-6 rounded-full p-0.5 transition-colors duration-150 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
            :class="groupDraft.isActive ? 'bg-[#0F3822]' : 'bg-gray-300'"
          >
            <span
              class="block w-5 h-5 rounded-full bg-white shadow-xs transition-transform duration-150"
              :class="groupDraft.isActive ? 'translate-x-5' : 'translate-x-0'"
            />
          </button>
        </div>
      </div>

      <!-- Tampil untuk Varian (Relasi visibleVariantIds) -->
      <div v-if="variants.length > 0" class="rounded-2xl bg-[#F7FAF8] border border-gray-200/70 p-3.5 space-y-3">
        <div class="space-y-1">
          <p class="text-xs font-bold text-gray-900">Tampil untuk Varian</p>
          <p class="text-[11px] text-gray-500">
            Batasi grup opsi ini hanya muncul saat varian tertentu dipilih
          </p>
        </div>

        <div
          class="rounded-full bg-[#E5ECE7] p-1 grid grid-cols-2 gap-1"
          role="group"
          aria-label="Tampil untuk Varian"
        >
          <button
            type="button"
            :aria-pressed="groupDraft.visibleVariantIds === null"
            @click="setGroupVariantScope(false)"
            class="h-9 px-3 rounded-full text-[11px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
            :class="
              groupDraft.visibleVariantIds === null
                ? 'bg-white text-[#0F3822] font-bold shadow-2xs'
                : 'text-gray-700 font-semibold hover:text-gray-900'
            "
          >
            Semua Varian
          </button>
          <button
            type="button"
            :aria-pressed="groupDraft.visibleVariantIds !== null"
            @click="setGroupVariantScope(true)"
            class="h-9 px-3 rounded-full text-[11px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
            :class="
              groupDraft.visibleVariantIds !== null
                ? 'bg-white text-[#0F3822] font-bold shadow-2xs'
                : 'text-gray-700 font-semibold hover:text-gray-900'
            "
          >
            Varian Tertentu
          </button>
        </div>

        <div v-if="groupDraft.visibleVariantIds !== null" class="flex flex-wrap gap-2 pt-1">
          <button
            v-for="v in variants"
            :key="v.id"
            type="button"
            :aria-pressed="Boolean(groupDraft.visibleVariantIds?.includes(v.id))"
            @click="toggleGroupVisibleVariant(v.id)"
            class="h-9 px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
            :class="
              groupDraft.visibleVariantIds?.includes(v.id)
                ? 'bg-[#0F3822] text-white'
                : 'bg-[#E5ECE7] text-gray-800 hover:bg-[#DCE6DF]'
            "
          >
            <Check v-if="groupDraft.visibleVariantIds?.includes(v.id)" class="w-3.5 h-3.5 shrink-0" />
            <span>{{ v.name }}</span>
          </button>
        </div>
      </div>

      <!-- Daftar Opsi Addon (1 Kolom Lega) -->
      <div class="space-y-3 pt-1">
        <div class="flex items-center justify-between">
          <h4 class="text-xs font-black text-gray-800 uppercase tracking-wide tabular-nums">
            Daftar Opsi ({{ groupDraft.options.length }})
          </h4>
        </div>

        <p
          v-if="groupDraft.minSelections >= 1 && groupDraft.options.length === 0"
          role="alert"
          class="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-[11px] font-semibold text-rose-700"
        >
          Grup dengan aturan Wajib harus memiliki minimal 1 opsi sebelum disimpan.
        </p>

        <div
          v-for="(opt, oIdx) in groupDraft.options"
          :key="opt.id"
          class="rounded-2xl bg-white border border-gray-200/80 overflow-hidden"
        >
          <button
            type="button"
            :aria-expanded="expandedOptionId === opt.id"
            @click="toggleOptionAccordion(opt.id)"
            class="w-full px-3.5 py-3 flex items-center justify-between gap-2.5 text-left hover:bg-[#F7FAF8] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F3822]/40"
          >
            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="text-xs font-bold text-gray-900 truncate">
                  {{ opt.name.trim() || `Opsi #${oIdx + 1}` }}
                </span>
                <span
                  v-if="opt.badge"
                  class="px-1.5 py-0.5 rounded-full bg-[#E8F1EC] text-[#0F3822] text-[10px] font-bold shrink-0"
                >
                  {{ opt.badge }}
                </span>
                <span
                  v-if="!opt.isAvailable"
                  class="px-1.5 py-0.5 rounded-full bg-rose-50 text-rose-600 border border-rose-200 text-[10px] font-bold shrink-0"
                >
                  Habis
                </span>
              </div>
              <div class="flex items-center gap-2 text-[11px] text-gray-500">
                <span class="font-semibold tabular-nums">
                  {{ Number(opt.price) > 0 ? `+${formatRupiah(Number(opt.price))}` : 'Gratis' }}
                </span>
                <span aria-hidden="true">•</span>
                <span :class="opt.isAvailable ? 'text-emerald-700 font-semibold' : 'text-rose-600 font-semibold'">
                  {{ opt.isAvailable ? 'Tersedia' : 'Nonaktif' }}
                </span>
              </div>
            </div>
            <ChevronDown
              class="w-4 h-4 text-gray-400 shrink-0 transition-transform duration-150"
              :class="expandedOptionId === opt.id ? 'rotate-180 text-[#0F3822]' : ''"
            />
          </button>

          <div
            v-if="expandedOptionId === opt.id"
            class="p-3.5 pt-3 border-t border-gray-100 space-y-3"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] font-black text-gray-500 tabular-nums">Opsi #{{ oIdx + 1 }}</span>
              <button
                type="button"
                :aria-label="`Hapus opsi ${opt.name || oIdx + 1}`"
                @click="removeDraftOption(oIdx)"
                class="h-8 px-2.5 rounded-full bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors duration-150"
              >
                <Trash2 class="w-3.5 h-3.5" />
                <span>Hapus Opsi</span>
              </button>
            </div>

            <div class="space-y-1.5">
              <label :for="`opt-name-${opt.id}`" class="text-xs font-bold text-gray-700 block">
                Nama Opsi <span class="text-rose-500">*</span>
              </label>
              <input
                :id="`opt-name-${opt.id}`"
                v-model="opt.name"
                type="text"
                placeholder="Contoh: Oatmilk"
                class="w-full h-11 px-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-semibold text-gray-900 placeholder:text-gray-400 focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
              />
            </div>

            <div class="space-y-1.5">
              <label :for="`opt-price-${opt.id}`" class="text-xs font-bold text-gray-700 block">
                Harga Tambahan (0 = Gratis)
              </label>
              <div class="relative">
                <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">Rp</span>
                <input
                  :id="`opt-price-${opt.id}`"
                  :value="formatThousands(opt.price)"
                  @input="onOptionPriceInput(opt, $event)"
                  type="text"
                  inputmode="numeric"
                  placeholder="0"
                  class="w-full h-11 pl-10 pr-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-semibold text-gray-900 tabular-nums placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
                />
              </div>
            </div>

            <div class="space-y-1.5">
              <label :for="`opt-desc-${opt.id}`" class="text-xs font-bold text-gray-700 block">
                Deskripsi Singkat <span class="text-gray-400 font-normal">(Opsional)</span>
              </label>
              <textarea
                :id="`opt-desc-${opt.id}`"
                v-model="opt.description"
                rows="2"
                placeholder="Contoh: Susu nabati creamy"
                class="w-full p-3.5 rounded-2xl border border-gray-200 bg-[#F7FAF8] text-xs font-semibold text-gray-900 placeholder:text-gray-400 placeholder:font-normal leading-relaxed focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
              />
            </div>

            <div class="space-y-1.5">
              <label :for="`opt-badge-${opt.id}`" class="text-xs font-bold text-gray-700 block">
                Badge Opsi <span class="text-gray-400 font-normal">(Opsional)</span>
              </label>
              <button
                :id="`opt-badge-${opt.id}`"
                type="button"
                @click="openOptionBadgeSheet(oIdx)"
                class="w-full h-11 rounded-2xl bg-[#F7FAF8] border border-gray-200 px-3.5 flex items-center justify-between text-xs font-semibold transition-colors duration-150 cursor-pointer hover:bg-gray-50 focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15"
                :class="opt.badge ? 'text-gray-900' : 'text-gray-400 font-normal'"
              >
                <span class="truncate">{{ opt.badge || 'Pilih badge opsi (mis. Favorit)' }}</span>
                <ChevronDown class="w-4 h-4 text-gray-400 shrink-0" />
              </button>
            </div>

            <div v-if="groupDraft.displayType === 'tab'" class="space-y-1.5">
              <span class="text-xs font-bold text-gray-700 block">Ikon Tab Opsi</span>
              <div class="flex flex-wrap gap-2" role="group" :aria-label="`Ikon tab opsi ${opt.name || oIdx + 1}`">
                <button
                  v-for="ico in ICON_OPTIONS"
                  :key="String(ico.value)"
                  type="button"
                  :aria-pressed="opt.icon === ico.value"
                  @click="opt.icon = ico.value"
                  class="h-9 px-3.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
                  :class="
                    opt.icon === ico.value
                      ? 'bg-[#0F3822] text-white'
                      : 'bg-[#E5ECE7] text-gray-800 hover:bg-[#DCE6DF]'
                  "
                >
                  <component v-if="ico.iconComponent" :is="ico.iconComponent" class="w-3.5 h-3.5 shrink-0" />
                  <span>{{ ico.shortLabel }}</span>
                </button>
              </div>
            </div>

            <div class="flex items-center justify-between pt-1">
              <span class="text-xs font-bold text-gray-700">Opsi Tersedia</span>
              <button
                type="button"
                role="switch"
                :aria-checked="opt.isAvailable"
                :aria-label="`Opsi ${opt.name || oIdx + 1} tersedia`"
                @click="opt.isAvailable = !opt.isAvailable"
                class="w-11 h-6 rounded-full p-0.5 transition-colors duration-150 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40"
                :class="opt.isAvailable ? 'bg-[#0F3822]' : 'bg-gray-300'"
              >
                <span
                  class="block w-5 h-5 rounded-full bg-white shadow-xs transition-transform duration-150"
                  :class="opt.isAvailable ? 'translate-x-5' : 'translate-x-0'"
                />
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          @click="addDraftOption"
          class="w-full h-11 rounded-full bg-[#E5ECE7] text-[#0F3822] hover:bg-[#DCE6DF] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
        >
          <Plus class="w-4 h-4" />
          <span>Tambah Opsi</span>
        </button>
      </div>
    </div>

    <template #footer>
      <div class="p-4 border-t border-gray-100 bg-white flex items-center gap-2.5">
        <button
          v-if="isEdit"
          type="button"
          @click="handleDelete"
          class="h-11 px-4 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors duration-150"
        >
          <Trash2 class="w-4 h-4" />
          <span>Hapus Grup</span>
        </button>
        <button
          type="button"
          @click="handleSave"
          class="flex-1 h-11 rounded-full bg-[#0F3822] hover:bg-[#18492E] text-white text-xs font-bold cursor-pointer transition-colors duration-150"
        >
          Simpan Grup
        </button>
      </div>
    </template>

    <!-- NESTED BOTTOMSHEET PILIH BADGE OPSI ADDON -->
    <ProductPresetPickerSheet
      v-model:open="isOptionBadgeSheetOpen"
      v-model="editingOptionBadgeValue"
      :nested="true"
      layout="radio-list"
      title="Pilih Badge Opsi"
      description="Sorotan singkat di samping nama opsi addon"
      :presets="OPTION_BADGE_PRESETS"
      empty-label="Kosongkan / Tidak Ada"
      custom-input-id="custom-option-badge-input"
      custom-placeholder="Contoh: Paling Laris"
      custom-aria-label="Badge opsi custom"
      save-button-label="Simpan Badge Opsi"
      close-label="Tutup pilihan badge opsi"
      max-height-class="max-h-[80vh]"
    />
  </BottomSheet>
</template>
