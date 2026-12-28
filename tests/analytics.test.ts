import { describe, expect, it } from 'vitest';
import { hideSecrets } from '@/lib/analytics';

describe('addresses sent to analytics', () => {
  it.each([
    ['https://thulir.app/', 'https://thulir.app/'],
    ['https://thulir.app/new', 'https://thulir.app/new'],
    ['https://thulir.app/s/sEcr3t_tok-en', 'https://thulir.app/s/[token]'],
    ['https://thulir.app/p/9f1c-22', 'https://thulir.app/p/[id]'],
    ['https://thulir.app/s/sEcr3t/', 'https://thulir.app/s/[token]'],
    ['https://thulir.app/s/sEcr3t/extra', 'https://thulir.app/s/[token]'],
    ['https://thulir.app/s/sEcr3t?a=1#b', 'https://thulir.app/s/[token]'],
    ['https://thulir.app/?utm_source=x#y', 'https://thulir.app/'],
  ])('%s becomes %s', (from, to) => expect(hideSecrets(from)).toBe(to));
});
