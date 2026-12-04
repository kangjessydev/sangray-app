<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Bike, GripVertical, Loader2, Pencil, Plus, Store, Trash2, Truck } from 'lucide-vue-next';
import { VueDraggable } from 'vue-draggable-plus';
import StaffPageHeader from '@/components/StaffPageHeader.vue';
import BottomSheet from '@/components/BottomSheet.vue';
import ShippingMethodFormSheet from '@/components/admin/account/ShippingMethodFormSheet.vue';
import { formatRupiah } from '@/api/client';
import { useToastStore } from '@/stores/toast';
import {
  deleteAdminShippingMethod,
  fetchAdminShippingMethods,
  reorderAdminShippingMethods,
  updateAdminShippingMethod,
  type ShippingMethodItem,
} from '@/utils/shippingPaymentApi';

const router = useRouter();
const toastStore = useToastStore();

const items = ref<ShippingMethodItem[]>([]);
const isLoading = ref(false);
const loadError = ref<string | null>(null);
const busyId = ref<string | null>(null);
const isFormOpen = ref(false);
const editingItem = ref<ShippingMethodItem | null>(null);
const isSavingReorder = ref(false);
const reorderContainerRef = ref<HTMLElement | null>(null);
let dragPrevSnapshot: ShippingMethodItem[] | null = null;

const canDirectReorder = computed(() => !isLoading.value && items.value.length >= 2);

function handleDragStart() {
  if (!canDirectReorder.value || isSavingReorder.value || busyId.value) return;
  dragPrevSnapshot = [...items.value];
}

async function commitDirectReorder(
  prevList: ShippingMethodItem[],
  nextList: ShippingMethodItem[],
) {
  const isUnchanged =
    prevList.length === nextList.length &&
    prevList.every((item, idx) => nextList[idx]?.id === item.id);
  if (isUnchanged) return;

  const changes = nextList
    .map((item, idx) => ({ id: item.id, nextOrder: idx + 1, prevOrder: item.sortOrder }))
    .filter((entry) => entry.nextOrder !== entry.prevOrder);
  if (changes.length === 0) return;

  isSavingReorder.value = true;
  try {
    await reorderAdminShippingMethods(
      changes.map((c) => ({ id: c.id, sortOrder: c.nextOrder })),
    );
    items.value = nextList.map((item, idx) => ({ ...item, sortOrder: idx + 1 }));
    toastStore.success('Urutan layanan pengiriman tersimpan');
  } catch (err) {
    items.value = prevList;
    toastStore.error(
      err instanceof Error ? err.message : 'Gagal menyimpan urutan layanan pengiriman.',
    );
  } finally {
    isSavingReorder.value = false;
  }
}

async function handleDragEnd() {
  const prev = dragPrevSnapshot;
  dragPrevSnapshot = null;
  if (!prev || !canDirectReorder.value) return;
  await commitDirectReorder(prev, items.value);
}

async function handleKeyboardReorder(fromIdx: number, delta: -1 | 1) {
  if (!canDirectReorder.value || isSavingReorder.value || busyId.value) return;
  const toIdx = fromIdx + delta;
  if (toIdx < 0 || toIdx >= items.value.length) return;

  const container = reorderContainerRef.value;
  const beforeTops = new Map<string, number>();
  if (container) {
    container.querySelectorAll<HTMLElement>('[data-item-id]').forEach((el) => {
      const id = el.dataset.itemId;
      if (id) beforeTops.set(id, el.getBoundingClientRect().top);
    });
  }

  const prev = [...items.value];
  const next = [...items.value];
  const [moved] = next.splice(fromIdx, 1);
  if (!moved) return;
  next.splice(toIdx, 0, moved);
  items.value = next;

  await nextTick();

  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  if (container && !reducedMotion) {
    const animatedEls: HTMLElement[] = [];
    container.querySelectorAll<HTMLElement>('[data-item-id]').forEach((el) => {
      const id = el.dataset.itemId;
      if (!id) return;
      const prevTop = beforeTops.get(id);
      if (prevTop === undefined) return;
      const deltaY = prevTop - el.getBoundingClientRect().top;
      if (Math.abs(deltaY) < 1) return;
      el.style.transition = 'none';
      el.style.transform = `translate3d(0, ${deltaY}px, 0)`;
      animatedEls.push(el);
    });

    if (animatedEls.length > 0) {
      void container.offsetHeight;
      window.requestAnimationFrame(() => {
        for (const el of animatedEls) {
          el.style.transition = 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)';
          el.style.transform = 'translate3d(0, 0, 0)';
        }
        window.setTimeout(() => {
          for (const el of animatedEls) {
            el.style.transition = '';
            el.style.transform = '';
          }
        }, 250);
      });
    }
  }

  const handleBtn = container?.querySelector<HTMLElement>(
    `[data-drag-handle-id="${moved.id}"]`,
  );
  handleBtn?.focus();

  await commitDirectReorder(prev, items.value);
}

async function loadItems() {
  isLoading.value = true;
  loadError.value = null;
  try {
    items.value = await fetchAdminShippingMethods();
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gagal memuat layanan pengiriman.';
    loadError.value = msg;
    toastStore.error(msg);
  } finally {
    isLoading.value = false;
  }
}

onMounted(() => {
  void loadItems();
});

function openCreate() {
  editingItem.value = null;
  isFormOpen.value = true;
}

function openEdit(item: ShippingMethodItem) {
  editingItem.value = item;
  isFormOpen.value = true;
}

async function handleToggleActive(item: ShippingMethodItem) {
  if (busyId.value) return;
  busyId.value = item.id;
  try {
    const updated = await updateAdminShippingMethod(item.id, { isActive: !item.isActive });
    items.value = items.value.map((x) => (x.id === updated.id ? updated : x));
    toastStore.success(`${updated.name} ${updated.isActive ? 'diaktifkan' : 'dinonaktifkan'}.`);
  } catch (err) {
    toastStore.error(err instanceof Error ? err.message : 'Gagal mengubah status layanan.');
  } finally {
    busyId.value = null;
  }
}

const deleteTarget = ref<ShippingMethodItem | null>(null);
const isDeleteSheetOpen = computed({
  get: () => deleteTarget.value !== null,
  set: (value: boolean) => {
    if (!value && !busyId.value) {
      deleteTarget.value = null;
    }
  },
});

function requestDelete(item: ShippingMethodItem) {
  if (busyId.value || isSavingReorder.value) return;
  deleteTarget.value = item;
}

async function confirmDelete() {
  const item = deleteTarget.value;
  if (!item || busyId.value) return;
  busyId.value = item.id;
  try {
    const res = await deleteAdminShippingMethod(item.id);
    deleteTarget.value = null;
    if (res.archived) {
      toastStore.success(`'${item.name}' diarsipkan karena sudah pernah dipakai di pesanan.`);
    } else {
      toastStore.success(`'${item.name}' berhasil dihapus.`);
    }
    await loadItems();
  } catch (err) {
    toastStore.error(err instanceof Error ? err.message : 'Gagal menghapus layanan pengiriman.');
  } finally {
    busyId.value = null;
  }
}

function formatPricingBadge(item: ShippingMethodItem): string {
  const cfg = item.pricingConfig ?? {};
  switch (item.pricingMode) {
    case 'free':
      return 'Gratis';
    case 'flat':
      return `Flat ${formatRupiah(cfg.flatFee ?? 0)}`;
    case 'distance_base_per_km':
      return `${formatRupiah(cfg.baseFee ?? 0)} + ${formatRupiah(cfg.pricePerKm ?? 0)}/km`;
    case 'tiered_zones':
      return `${cfg.tiers?.length ?? 0} Zona Jarak`;
  }
}

function fulfillmentLabel(kind: ShippingMethodItem['fulfillmentKind']): string {
  if (kind === 'pickup') return 'Ambil Sendiri';
  if (kind === 'internal_courier') return 'Kurir Kafe';
  return 'Kurir Eksternal';
}

function resolveAdminBadge(item: ShippingMethodItem): 'hemat' | 'instan' | null {
  if (item.fulfillmentKind === 'pickup') return null;
  const raw = item.operatingHours?.badge;
  if (raw === 'hemat' || raw === 'instan') return raw;
  if (raw === null) return null;
  return item.fulfillmentKind === 'internal_courier' ? 'hemat' : 'instan';
}
</script>

<template>
  <div class="min-h-screen bg-[#F3F7F4] text-gray-900 pb-16">
    <StaffPageHeader
      title="Layanan Pengiriman"
      subtitle="Kelola kurir, Ambil Sendiri, tarif & jangkauan"
      show-back
      back-label="Kembali ke Akun & Pengaturan"
      @back="router.push('/admin/account')"
    >
      <template #actions>
        <button
          type="button"
          class="h-9 px-3.5 rounded-full bg-[#0F3822] text-white text-xs font-bold inline-flex items-center gap-1 hover:bg-[#14472C] active:scale-95 transition-[background-color,transform] cursor-pointer"
          @click="openCreate"
        >
          <Plus class="h-3.5 w-3.5" />
          <span>Tambah</span>
        </button>
      </template>
    </StaffPageHeader>

    <main class="max-w-md mx-auto px-4 pt-4 space-y-3">
      <div
        v-if="isLoading"
        class="rounded-3xl bg-white border border-gray-100 py-12 flex items-center justify-center gap-2 text-xs text-gray-500"
      >
        <Loader2 class="h-4 w-4 animate-spin text-[#0F3822]" />
        <span>Memuat layanan pengiriman...</span>
      </div>

      <div
        v-else-if="loadError && items.length === 0"
        class="rounded-3xl bg-rose-50 border border-rose-200 p-6 text-center space-y-3"
      >
        <p class="text-xs font-bold text-rose-800 leading-relaxed">{{ loadError }}</p>
        <button
          type="button"
          class="h-10 px-5 rounded-full bg-rose-600 text-white text-xs font-bold inline-flex items-center justify-center hover:bg-rose-700 cursor-pointer"
          @click="loadItems"
        >
          Muat Ulang
        </button>
      </div>

      <div
        v-else-if="items.length === 0"
        class="rounded-3xl bg-white border border-gray-100 p-8 text-center space-y-3"
      >
        <div class="w-12 h-12 rounded-2xl bg-[#F3F7F4] text-[#0F3822] mx-auto flex items-center justify-center">
          <Truck class="h-6 w-6" />
        </div>
        <div>
          <p class="text-sm font-extrabold text-gray-900">Belum Ada Layanan Pengiriman</p>
          <p class="text-xs text-gray-500 mt-1">
            Tambahkan layanan seperti Kurir Kafe, Ambil Sendiri, atau GoSend agar tampil di checkout pelanggan.
          </p>
        </div>
        <button
          type="button"
          class="h-10 px-5 rounded-full bg-[#0F3822] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#14472C] cursor-pointer"
          @click="openCreate"
        >
          <Plus class="h-4 w-4" />
          <span>Tambah Layanan Pertama</span>
        </button>
      </div>

      <div v-else ref="reorderContainerRef">
        <VueDraggable
          v-model="items"
          :disabled="!canDirectReorder || isSavingReorder || Boolean(busyId)"
          handle=".sangray-drag-handle"
          :animation="220"
          easing="cubic-bezier(0.22, 1, 0.36, 1)"
          :swap-threshold="0.65"
          :force-fallback="true"
          :fallback-on-body="true"
          :fallback-tolerance="4"
          :scroll="true"
          :scroll-sensitivity="64"
          :scroll-speed="14"
          chosen-class="sangray-drag-chosen"
          fallback-class="sangray-drag-fallback"
          ghost-class="sangray-drag-ghost"
          class="space-y-2.5"
          @start="handleDragStart"
          @end="handleDragEnd"
        >
          <article
            v-for="(item, idx) in items"
            :key="item.id"
            :data-item-id="item.id"
            class="p-4 rounded-3xl border bg-white shadow-2xs space-y-3 transition-[opacity,border-color,box-shadow]"
            :class="item.isActive ? 'border-gray-100' : 'border-gray-200/70 opacity-70'"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="flex items-start gap-3 min-w-0">
                <div
                  class="h-10 w-10 rounded-2xl flex items-center justify-center shrink-0"
                  :class="
                    item.fulfillmentKind === 'pickup'
                      ? 'bg-emerald-50 text-[#0F3822]'
                      : item.fulfillmentKind === 'internal_courier'
                        ? 'bg-[#F3F7F4] text-[#0F3822]'
                        : 'bg-sky-50 text-sky-700'
                  "
                >
                  <Store v-if="item.fulfillmentKind === 'pickup'" class="h-5 w-5" />
                  <Bike v-else-if="item.fulfillmentKind === 'internal_courier'" class="h-5 w-5" />
                  <Truck v-else class="h-5 w-5" />
                </div>
                <div class="min-w-0">
                  <p class="text-sm font-extrabold text-gray-900 truncate">{{ item.name }}</p>
                  <div class="flex items-center gap-1.5 flex-wrap mt-1">
                    <span class="px-2 py-0.5 rounded-full bg-[#F3F7F4] text-[#0F3822] text-[10px] font-bold">
                      {{ fulfillmentLabel(item.fulfillmentKind) }}
                    </span>
                    <span class="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 text-[10px] font-bold tabular-nums">
                      {{ formatPricingBadge(item) }}
                    </span>
                    <span
                      v-if="resolveAdminBadge(item) === 'hemat'"
                      class="px-2 py-0.5 rounded-full bg-emerald-100 text-[#0F3822] text-[10px] font-extrabold"
                    >
                      Hemat
                    </span>
                    <span
                      v-else-if="resolveAdminBadge(item) === 'instan'"
                      class="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-extrabold"
                    >
                      Instan
                    </span>
                  </div>
                  <p v-if="item.description" class="text-xs text-gray-500 mt-1.5 line-clamp-2">
                    {{ item.description }}
                  </p>
                  <p class="text-[11px] text-gray-400 mt-1 tabular-nums">
                    <template v-if="item.fulfillmentKind === 'pickup'">
                      Siap ±{{ item.operatingHours?.prepMinutes ?? 15 }} menit
                    </template>
                    <template v-else>
                      <template v-if="item.operatingHours?.startTime && item.operatingHours?.endTime">
                        {{ item.operatingHours.startTime }}–{{ item.operatingHours.endTime }} WIB
                      </template>
                      <template v-else>
                        Ikuti jam buka kafe
                      </template>
                      <template v-if="item.maxDistanceM">
                        • Maks. {{ (item.maxDistanceM / 1000).toFixed(1) }} km
                      </template>
                    </template>
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                :aria-checked="item.isActive"
                :disabled="Boolean(busyId) || isSavingReorder"
                :aria-label="`Toggle aktif ${item.name}`"
                class="relative inline-flex h-6 w-11 p-0.5 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50"
                :class="item.isActive ? 'bg-[#0F3822]' : 'bg-gray-300'"
                @click="handleToggleActive(item)"
              >
                <span
                  class="inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform"
                  :class="item.isActive ? 'translate-x-5' : 'translate-x-0'"
                />
              </button>
            </div>

            <div class="flex items-center justify-between gap-2 pt-2.5 border-t border-gray-100">
              <button
                v-if="canDirectReorder"
                type="button"
                :disabled="isSavingReorder || Boolean(busyId)"
                :data-drag-handle-id="item.id"
                :aria-label="`Seret atau tekan panah atas/bawah untuk ubah urutan ${item.name}`"
                @keydown.up.prevent="handleKeyboardReorder(idx, -1)"
                @keydown.down.prevent="handleKeyboardReorder(idx, 1)"
                class="h-9 w-9 -ml-1 rounded-2xl text-gray-400 hover:bg-[#F3F7F4] hover:text-[#0F3822] flex items-center justify-center shrink-0 cursor-grab active:cursor-grabbing sangray-drag-handle transition-colors duration-150 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
              >
                <GripVertical class="w-4 h-4" aria-hidden="true" />
              </button>

              <div class="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  :disabled="Boolean(busyId) || isSavingReorder"
                  class="h-8 px-3 rounded-full bg-[#F7FAF8] hover:bg-[#E5ECE7] text-[#0F3822] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                  @click="openEdit(item)"
                >
                  <Pencil class="h-3.5 w-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  :disabled="Boolean(busyId) || isSavingReorder"
                  class="h-8 px-3 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                  @click="requestDelete(item)"
                >
                  <Trash2 class="h-3.5 w-3.5" />
                  <span>Hapus</span>
                </button>
              </div>
            </div>
          </article>
        </VueDraggable>
      </div>
    </main>

    <!-- 1-Lapis BottomSheet Form (Nol Tumpukan) -->
    <ShippingMethodFormSheet
      v-model:open="isFormOpen"
      :editing-item="editingItem"
      @saved="loadItems"
    />

    <!-- BottomSheet Konfirmasi Hapus Layanan Pengiriman -->
    <BottomSheet
      v-model:open="isDeleteSheetOpen"
      title="Hapus Layanan Pengiriman?"
      :description="
        deleteTarget
          ? `Layanan &quot;${deleteTarget.name}&quot; akan dihapus (atau diarsipkan jika sudah pernah dipakai di pesanan).`
          : ''
      "
      show-close-button
      close-label="Tutup konfirmasi hapus"
    >
      <template #footer="{ close }">
        <div class="grid grid-cols-2 gap-2.5 pt-3 border-t border-gray-100">
          <button
            type="button"
            :disabled="Boolean(busyId)"
            @click="close"
            class="h-11 rounded-2xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]"
          >
            Batal
          </button>
          <button
            type="button"
            :disabled="Boolean(busyId)"
            @click="confirmDelete"
            class="h-11 rounded-2xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-[background-color,opacity] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-rose-600"
          >
            <Loader2 v-if="busyId" class="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>{{ busyId ? 'Menghapus...' : 'Ya, Hapus' }}</span>
          </button>
        </div>
      </template>
    </BottomSheet>
  </div>
</template>
