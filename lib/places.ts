/** Where a person keeps the plant on their own phone. Everyone still shares one plant. */
export const PLACES = {
  home: { name: 'Traditional home', about: 'A red floor, a kolam and a painted clay pot' },
  sill: { name: 'Window sill', about: 'A bright window, oak and a glazed modern pot' },
  desk: { name: 'Office desk', about: 'A laptop, a pen mug and a small concrete pot' },
} as const;
export type Place = keyof typeof PLACES;
export const isPlace = (v: unknown): v is Place => typeof v === 'string' && Object.hasOwn(PLACES, v);
