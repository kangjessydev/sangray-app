import { Coffee, Flame, Snowflake, Sparkles } from 'lucide-vue-next';
import { formatRupiah } from '@/api/client';
import type { V2AddonDisplayType, V2OptionIcon } from '@/utils/catalogStorage';

export const ICON_OPTIONS: Array<{
  value: V2OptionIcon | null;
  label: string;
  shortLabel: string;
  iconComponent: typeof Coffee | null;
}> = [
  { value: null, label: 'Tanpa Ikon', shortLabel: 'Tanpa', iconComponent: null },
  { value: 'snowflake', label: 'Dingin / Es', shortLabel: 'Dingin', iconComponent: Snowflake },
  { value: 'flame', label: 'Panas / Api', shortLabel: 'Panas', iconComponent: Flame },
  { value: 'coffee', label: 'Kopi', shortLabel: 'Kopi', iconComponent: Coffee },
  { value: 'sparkles', label: 'Bintang / Spesial', shortLabel: 'Spesial', iconComponent: Sparkles },
];

export const PREP_TIME_PRESETS = ['5–10 mnt', '10–15 mnt', '15–20 mnt', '20–30 mnt'] as const;
export const BADGE_PRESETS = ['FAVORIT DAPUR', 'WARM OVEN', 'FAVORIT', 'BARU'] as const;
export const TAG_PRESETS = [
  'Dingin / Hangat',
  'Siap Minum • Botol Kaca',
  'Aroma Daun Pandan Asli',
  'Pilihan Oatmilk Tersedia',
  '0 Kalori • Tanpa Gula',
  'Bisa Dihangatkan',
  'Favorit Teman Kopi',
] as const;
export const NUTRITION_PRESETS = [
  '185 kkal • 100% Gula Aren',
  '240 kkal • French Butter',
  '0 kkal • Tanpa Gula',
] as const;
export const OPTION_BADGE_PRESETS = ['Favorit', 'Rekomendasi', 'Best Seller', 'Hemat', 'Baru'] as const;

export const DISPLAY_TYPE_OPTIONS: Array<{ value: V2AddonDisplayType; label: string }> = [
  { value: 'tab', label: 'Tab' },
  { value: 'radio', label: 'Radio / Toggle' },
  { value: 'checkbox', label: 'Checkbox' },
];

export function formatThousands(val: number | string | null | undefined, allowNegative = false): string {
  if (val === null || val === undefined || val === '') return '';
  const rawStr = String(val);
  const isNeg = allowNegative && rawStr.trim().startsWith('-');
  const digits = rawStr.replace(/\D/g, '');
  if (!digits) return isNeg ? '-' : '';
  const normalized = digits.replace(/^0+(?=\d)/, '');
  const formatted = normalized.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return isNeg ? `-${formatted}` : formatted;
}

export function parseDigits(val: string, allowNegative = false): number | null {
  const trimmed = val.trim();
  if (!trimmed) return null;
  const isNeg = allowNegative && trimmed.startsWith('-');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;
  const num = Number(digits);
  if (!Number.isFinite(num)) return null;
  return isNeg ? -num : num;
}

export function formatReviewCountLabel(raw: string | number | null | undefined): string | null {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (!digits) return null;
  const n = Number(digits);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n < 1000) return `${n} ulasan`;
  if (n < 1_000_000) {
    const k = Math.floor((n / 1000) * 10) / 10;
    return `${k}rb ulasan`;
  }
  const m = Math.floor((n / 1_000_000) * 10) / 10;
  return `${m}jt ulasan`;
}

export function parseReviewCountLabelToDigits(label: string | null | undefined): string {
  const s = String(label ?? '').trim().toLowerCase();
  if (!s) return '';
  const match = s.match(/^([\d.,]+)\s*(jt|juta|rb|ribu)?/);
  if (!match) return '';
  const numPart = match[1];
  const unit = match[2];
  let parsed = 0;
  if (unit === 'jt' || unit === 'juta') {
    parsed = Math.round(parseFloat(numPart.replace(',', '.')) * 1_000_000);
  } else if (unit === 'rb' || unit === 'ribu') {
    parsed = Math.round(parseFloat(numPart.replace(',', '.')) * 1_000);
  } else {
    const digitsOnly = numPart.replace(/\D/g, '');
    parsed = digitsOnly ? Number(digitsOnly) : 0;
  }
  if (!Number.isFinite(parsed) || parsed <= 0) return '';
  return formatThousands(parsed);
}

export function makeTempId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function formatVariantPriceSummary(priceAdj: number): string {
  const val = Number(priceAdj) || 0;
  if (val === 0) return 'Gratis';
  if (val > 0) return `+${formatRupiah(val)}`;
  return `-${formatRupiah(Math.abs(val))}`;
}

export function getDisplayTypeLabel(displayType?: V2AddonDisplayType): string {
  if (displayType === 'tab') return 'Tab';
  if (displayType === 'checkbox') return 'Checkbox';
  return 'Radio';
}
