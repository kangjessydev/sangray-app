import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Batch E2-A: AdminView InlineErrorBanner & PaymentView Anti-False-404', () => {
  it('AdminView menggunakan InlineErrorBanner dan classifyApiError (memiliki tombol Coba Lagi)', () => {
    const source = readFileSync(resolve(__dirname, '../src/views/AdminView.vue'), 'utf-8');
    expect(source).toContain('InlineErrorBanner');
    expect(source).toContain('classifyApiError');
    expect(source).toContain('@retry="fetchDashboard()"');
  });

  it('PaymentView menggunakan ErrorStateCard dan classifyApiError untuk membedakan offline/500 vs 404', () => {
    const source = readFileSync(resolve(__dirname, '../src/views/PaymentView.vue'), 'utf-8');
    expect(source).toContain('ErrorStateCard');
    expect(source).toContain('classifyApiError');
    expect(source).toContain('loadErrorClassified');
    expect(source).toContain("classified.kind === 'not_found'");
  });
});
