<script setup lang="ts">
import { Check, ShoppingBag } from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import { getChecklistItemKey, getKitchenOptionRows } from '@/composables/useAdminOrderDetail';

defineProps<{
  items: any[];
  checkedItemIds: Record<string, boolean>;
  totalChecklistItems: number;
  checkedChecklistCount: number;
}>();

const emit = defineEmits<{
  toggleItem: [item: any, idx: number];
}>();

function isItemDone(checkedMap: Record<string, boolean>, item: any, idx: number): boolean {
  return Boolean(checkedMap[getChecklistItemKey(item, idx)]);
}
</script>

<template>
  <section class="bg-white rounded-3xl border border-gray-200/80 p-4 shadow-sm space-y-3">
    <div class="flex items-center justify-between gap-2">
      <h2 class="text-xs font-extrabold text-gray-600 flex items-center gap-1.5 whitespace-nowrap">
        <ShoppingBag class="h-3.5 w-3.5 text-[#0F3822] shrink-0" />
        <span>Daftar Pesanan ({{ totalChecklistItems }})</span>
      </h2>
      <span
        class="bg-[#F3F7F4] text-[#0F3822] border border-emerald-200/70 px-2.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0"
      >
        {{
          checkedChecklistCount > 0
            ? `${checkedChecklistCount}/${totalChecklistItems} Beres`
            : 'Dapur'
        }}
      </span>
    </div>

    <div class="space-y-4">
      <button
        v-for="(item, idx) in items"
        :key="getChecklistItemKey(item, idx)"
        type="button"
        :aria-pressed="isItemDone(checkedItemIds, item, idx)"
        :class="[
          'w-full text-left border-b border-gray-100 pb-4 last:border-b-0 last:pb-0 transition-opacity duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3822]/40 focus-visible:ring-offset-2 rounded-2xl',
          isItemDone(checkedItemIds, item, idx) ? 'opacity-55' : 'opacity-100',
        ]"
        @click="emit('toggleItem', item, idx)"
      >
        <div class="flex items-start gap-3">
          <span
            :class="[
              'h-8 w-8 rounded-xl border text-xs font-extrabold flex items-center justify-center shrink-0 tabular-nums transition-colors duration-150',
              isItemDone(checkedItemIds, item, idx)
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'border-emerald-200 bg-[#F3F7F4] text-[#0F3822]',
            ]"
          >
            <Check v-if="isItemDone(checkedItemIds, item, idx)" class="h-4 w-4" />
            <span v-else>{{ item.quantity }}x</span>
          </span>

          <div class="flex-1 min-w-0 space-y-2.5">
            <div class="flex items-start justify-between gap-3 pt-0.5">
              <p
                :class="[
                  'text-[13px] font-bold leading-snug min-w-0',
                  isItemDone(checkedItemIds, item, idx) ? 'line-through text-gray-500' : 'text-gray-900',
                ]"
              >
                <span>{{ item.productNameSnapshot }}</span>
                <span
                  v-if="item.isPreorder"
                  class="ml-1.5 px-1.5 py-0.5 rounded-full bg-violet-100 text-violet-800 text-[10px] font-bold align-middle no-underline inline-block"
                >
                  PO H-{{ item.preorderLeadDays || 1 }}
                </span>
              </p>

              <span
                :class="[
                  'tabular-nums text-[13px] font-black shrink-0',
                  isItemDone(checkedItemIds, item, idx) ? 'text-gray-400' : 'text-gray-900',
                ]"
              >
                {{ formatRupiah(item.subtotal || 0) }}
              </span>
            </div>

            <div
              v-if="getKitchenOptionRows(item).length > 0 || String(item.note || '').trim()"
              class="rounded-2xl bg-[#F7FAF8] border border-gray-200/70 px-3.5 py-2.5 text-xs"
            >
              <div
                v-if="getKitchenOptionRows(item).length > 0"
                class="grid grid-cols-[90px_1fr] gap-x-3 gap-y-1.5 items-baseline text-xs leading-snug"
              >
                <template
                  v-for="(opt, optIdx) in getKitchenOptionRows(item)"
                  :key="`${opt.label}-${optIdx}`"
                >
                  <span class="text-gray-500 text-left">{{ opt.label }}</span>
                  <span
                    :class="[
                      'text-left min-w-0 break-words',
                      opt.value === '-'
                        ? 'text-gray-400 font-normal'
                        : 'font-bold text-[#0F3822]',
                    ]"
                  >
                    {{ opt.value }}
                  </span>
                </template>
              </div>

              <div
                v-if="String(item.note || '').trim()"
                :class="[
                  'text-xs leading-snug',
                  getKitchenOptionRows(item).length > 0
                    ? 'border-t border-gray-200/80 pt-2 mt-2'
                    : '',
                ]"
              >
                <span class="font-bold text-amber-800">Catatan: </span>
                <span class="italic text-gray-800">{{ String(item.note).trim() }}</span>
              </div>
            </div>
          </div>
        </div>
      </button>
    </div>
  </section>
</template>
