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
