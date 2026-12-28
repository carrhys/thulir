import type { ReactNode } from 'react';

/** Shows **these words** in bold, so a sentence can be translated whole. */
export function Rich({ children }: { children: string }): ReactNode {
  return children.split('**').map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));
}
