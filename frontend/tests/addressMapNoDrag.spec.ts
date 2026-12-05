import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('AddressMapSheet drag isolation dari BottomSheet (vaul-vue)', () => {
  it('kontainer peta memiliki data-vaul-no-drag, touch-none, dan menghentikan propagasi pointer/touch/mouse ke BottomSheet', () => {
    const src = readFileSync(
      resolve(process.cwd(), 'src/components/AddressMapSheet.vue'),
      'utf8',
    );

    expect(src).toContain('data-vaul-no-drag');
    expect(src).toContain('touch-none');
    expect(src).toContain('@pointerdown.stop');
    expect(src).toContain('@touchstart.stop');
    expect(src).toContain('@mousedown.stop');
  });
});
