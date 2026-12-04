import { computed, onMounted, ref } from 'vue';
import { useToastStore } from '@/stores/toast';
import { loadDeliveryOperations } from '@/utils/operationalStorage';
import {
  createAdminPromoApi,
  deleteAdminPromoApi,
  fetchAdminBannersFromApi,
  fetchAdminPromosFromApi,
  updateAdminPromoApi,
  type V2PromoInput,
  type V2PromoRule,
  type V2PromoType,
} from '@/utils/promoStorage';

export type PromoFilterType = 'all' | V2PromoType;

export const PROMO_TYPE_OPTIONS: { value: PromoFilterType; label: string }[] = [
  { value: 'all', label: 'Semua' },
  { value: 'voucher', label: 'Voucher' },
  { value: 'payment_method', label: 'Metode Bayar' },
  { value: 'delivery', label: 'Ongkir' },
  { value: 'exit_intent', label: 'Exit-Intent' },
];

export function formatThousands(val: number | string | null | undefined): string {
  if (val === null || val === undefined || val === '') return '';
  const digits = String(val).replace(/\D/g, '');
  if (!digits) return '';
  const normalized = digits.replace(/^0+(?=\d)/, '');
  return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function parseDigits(val: string): number {
  const digits = val.replace(/\D/g, '');
  if (!digits) return 0;
  const num = Number(digits);
  return Number.isFinite(num) ? Math.max(0, Math.round(num)) : 0;
}

export function formatRp(amount: number): string {
  const rounded = Math.round(amount);
  const absFormatted = Math.abs(rounded).toLocaleString('id-ID');
  return rounded < 0 ? `-Rp ${absFormatted}` : `Rp ${absFormatted}`;
}

export function promoTypeLabel(type: V2PromoType): string {
  switch (type) {
    case 'voucher':
      return 'Voucher';
    case 'payment_method':
      return 'Metode Bayar';
    case 'delivery':
      return 'Ongkir';
    case 'exit_intent':
      return 'Exit-Intent';
  }
}

export function promoTypeBadgeClass(type: V2PromoType): string {
  switch (type) {
    case 'voucher':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200/70';
    case 'payment_method':
      return 'bg-sky-50 text-sky-800 border-sky-200/70';
    case 'delivery':
      return 'bg-amber-50 text-amber-800 border-amber-200/70';
    case 'exit_intent':
      return 'bg-violet-50 text-violet-800 border-violet-200/70';
  }
}

export function formatDiscountSummary(promo: V2PromoRule): string {
  if (promo.discountType === 'fixed') {
    return formatRp(promo.discountValue);
  }
  const base = `${promo.discountValue}%`;
  if (promo.maxDiscountAmount && promo.maxDiscountAmount > 0) {
    return `${base} (Maks ${formatRp(promo.maxDiscountAmount)})`;
  }
  return base;
}

export function formatTargetSummary(promo: V2PromoRule): string | null {
  if (promo.promoType === 'payment_method') {
    const code = promo.targetPaymentMethod?.trim().toLowerCase() ?? '';
    if (!code || code === 'all') return 'Target: Semua Bayar';
    if (code === 'gopay_qris') return 'Target: QRIS';
    if (code === 'bank_transfer') return 'Target: Transfer Bank';
    if (code === 'cash') return 'Target: COD';
    if (code === 'cash_pickup') return 'Target: Bayar di Kasir';
    return `Target: ${code.replace(/_/g, ' ').toUpperCase()}`;
  }
  if (promo.promoType === 'delivery') {
    const code = promo.targetDeliveryType?.trim().toLowerCase() ?? '';
    if (!code || code === 'all') return 'Target: Semua Antar';
    if (code === 'cafe_courier' || code === 'kurir_kafe') return 'Target: Kurir Kafe';
    if (code === 'gosend_estimate') return 'Target: Estimasi GoSend';
    if (code === 'gosend') return 'Target: GoSend';
    return `Target: ${code.replace(/_/g, ' ').toUpperCase()}`;
  }
  if (promo.promoType === 'exit_intent') {
    const minutes = Math.max(1, Math.round(promo.countdownSeconds / 60));
    return `Countdown: ${minutes} menit`;
  }
  return null;
}

export function formatValidUntilLabel(validUntil?: string | null): string {
  if (!validUntil) return 'Berlaku setiap hari';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(validUntil.trim());
  if (!match) return 'Berlaku setiap hari';
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(date.getTime())) return 'Berlaku setiap hari';
  const formatted = date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return `Berlaku s/d ${formatted}`;
}

function extractApiErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return fallback;
}

export function useAdminPromos() {
  const toastStore = useToastStore();

  const bannerStats = ref({ total: 0, active: 0 });
  const promos = ref<V2PromoRule[]>([]);
  const isLoadingPromos = ref(true);
  const loadError = ref<string | null>(null);
  const isSavingPromo = ref(false);
  const togglingPromoId = ref<string | null>(null);
  const isDeletingPromo = ref(false);
  const activeFilter = ref<PromoFilterType>('all');
  const searchQuery = ref('');
  const sampleDeliveryFee = ref(loadDeliveryOperations().cafeCourierFee);

  async function refreshPromos(silent = false): Promise<void> {
    if (!silent || promos.value.length === 0) {
      isLoadingPromos.value = true;
    }
    loadError.value = null;
    try {
      promos.value = await fetchAdminPromosFromApi();
    } catch (err) {
      loadError.value = extractApiErrorMessage(
        err,
        'Gagal memuat daftar promo dari server. Periksa koneksi atau sesi login admin.',
      );
    } finally {
      isLoadingPromos.value = false;
    }
  }

  async function refreshBannerStats(): Promise<void> {
    try {
      const loaded = await fetchAdminBannersFromApi();
      bannerStats.value = {
        total: loaded.length,
        active: loaded.filter((b) => b.isActive).length,
      };
    } catch {
      // Error detail akan ditampilkan pada tab Banner Beranda saat dibuka
    }
  }

  function refreshSampleDeliveryFee(): void {
    sampleDeliveryFee.value = loadDeliveryOperations().cafeCourierFee;
  }

  onMounted(() => {
    void refreshPromos();
    void refreshBannerStats();
    refreshSampleDeliveryFee();
  });

  function getTypeCount(type: PromoFilterType): number {
    if (type === 'all') return promos.value.length;
    return promos.value.filter((p) => p.promoType === type).length;
  }

  const activePromoCount = computed(() => promos.value.filter((p) => p.isActive).length);

  const filteredPromos = computed(() => {
    const q = searchQuery.value.trim().toLowerCase();
    return promos.value.filter((promo) => {
      if (activeFilter.value !== 'all' && promo.promoType !== activeFilter.value) {
        return false;
      }
      if (!q) return true;
      return (
        promo.code.toLowerCase().includes(q) ||
        promo.title.toLowerCase().includes(q) ||
        promo.description.toLowerCase().includes(q)
      );
    });
  });

  async function handleToggleActive(promo: V2PromoRule): Promise<void> {
    if (togglingPromoId.value || isSavingPromo.value || isDeletingPromo.value) return;
    togglingPromoId.value = promo.id;
    try {
      const updated = await updateAdminPromoApi(promo.id, { isActive: !promo.isActive });
      promos.value = promos.value.map((item) => (item.id === promo.id ? updated : item));
      toastStore.success(
        updated.isActive ? `Promo ${updated.code} diaktifkan` : `Promo ${updated.code} dinonaktifkan`,
      );
    } catch (err) {
      toastStore.error(extractApiErrorMessage(err, 'Gagal mengubah status promo di server.'));
    } finally {
      togglingPromoId.value = null;
    }
  }

  async function savePromo(input: V2PromoInput): Promise<boolean> {
    if (isSavingPromo.value || togglingPromoId.value || isDeletingPromo.value) return false;
    isSavingPromo.value = true;
    try {
      if (input.id) {
        const existing = promos.value.find((item) => item.id === input.id);
        const updated = await updateAdminPromoApi(input.id, {
          ...input,
          backendDiscountType: input.backendDiscountType ?? existing?.backendDiscountType,
        });
        promos.value = promos.value.map((item) => (item.id === updated.id ? updated : item));
        toastStore.success(`Promo ${updated.code} diperbarui`);
      } else {
        const created = await createAdminPromoApi(input);
        promos.value = [created, ...promos.value];
        toastStore.success(`Promo ${created.code} ditambahkan`);
      }
      return true;
    } catch (err) {
      toastStore.error(extractApiErrorMessage(err, 'Gagal menyimpan aturan promo ke server.'));
      return false;
    } finally {
      isSavingPromo.value = false;
    }
  }

  async function deletePromo(target: V2PromoRule): Promise<boolean> {
    if (isDeletingPromo.value || togglingPromoId.value || isSavingPromo.value) return false;
    isDeletingPromo.value = true;
    try {
      const result = await deleteAdminPromoApi(target.id);
      if (result.archived) {
        promos.value = promos.value.map((item) =>
          item.id === target.id ? { ...item, isActive: false } : item,
        );
        toastStore.success(`Promo ${target.code} diarsipkan (nonaktif)`);
      } else {
        promos.value = promos.value.filter((item) => item.id !== target.id);
        toastStore.success(`Promo ${target.code} dihapus`);
      }
      return true;
    } catch (err) {
      toastStore.error(extractApiErrorMessage(err, 'Gagal menghapus promo di server.'));
      return false;
    } finally {
      isDeletingPromo.value = false;
    }
  }

  return {
    bannerStats,
    promos,
    isLoadingPromos,
    loadError,
    isSavingPromo,
    togglingPromoId,
    isDeletingPromo,
    activeFilter,
    searchQuery,
    sampleDeliveryFee,
    activePromoCount,
    filteredPromos,
    refreshPromos,
    refreshSampleDeliveryFee,
    getTypeCount,
    handleToggleActive,
    savePromo,
    deletePromo,
  };
}
