import { expect, test } from 'vitest';
import { COLOURS, contrast, field } from '@/lib/colours';

test.each(COLOURS.map((c) => [c.name, c.hex]))('%s can be read as a field and as dots', (_, hex) => {
  const f = field(hex);
  expect(contrast(f.who, f.on)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(f.dots, '#f3f6f0')).toBeGreaterThanOrEqual(3);
});
