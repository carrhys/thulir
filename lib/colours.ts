/** Each member picks a flower. The id is what is stored. */
export const COLOURS = [
  { id: 'hibiscus', name: 'Hibiscus', hex: '#e5316f' },
  { id: 'marigold', name: 'Marigold', hex: '#f7a81b' },
  { id: 'sangu', name: 'Blue pea', hex: '#4456d6' },
  { id: 'jasmine', name: 'Jasmine', hex: '#fffdf2' },
  { id: 'crossandra', name: 'Crossandra', hex: '#ff6a3c' },
  { id: 'lotus', name: 'Lotus', hex: '#f59ac0' },
  { id: 'thumbai', name: 'Wild violet', hex: '#8a4fc4' },
  { id: 'sampangi', name: 'Champak', hex: '#ffe06b' },
] as const;

export const hexOf = (id: string) => COLOURS.find((c) => c.id === id)?.hex ?? '#e5316f';

const PAPER = '#f3f6f0';
const DARK = '#1d1208';
const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

/** A person's flower colour as a flat field on screen, with words on it and dots drawn in it that can be read. */
export function field(hex: string) {
  // The petal pink is a little too light to carry white words.
  const who = hex === '#e5316f' ? '#d4245e' : hex;
  return {
    who,
    on: contrast(who, '#ffffff') >= 4.5 ? '#ffffff' : DARK,
    dots: contrast(who, PAPER) >= 3 ? who : DARK,
  };
}
export const paint = (hex: string) => {
  const f = field(hex);
  return { '--who': f.who, '--on-who': f.on, '--dots': f.dots } as Record<string, string>;
};
