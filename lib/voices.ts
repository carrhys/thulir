/** Bulbul v4 names a voice by who speaks, the language it was made for and its manner. */
export const TTS_MODEL = 'bulbul:v4-flash';

/** The plant. One lively voice reads its Tamil and its English, so it stays one character. */
export const PLANT_VOICE = { ta: 'ritu_en_reels', en: 'ritu_en_reels', hi: 'ritu_hi_reels' } as const;

/** Reads stories, letters, pages and questions: one voice for each language Bulbul speaks. */
const STORYTELLERS: Record<string, string> = {
  'ta-IN': 'meenakshi_ta_narration',
  'hi-IN': 'simran_hi_narration',
  'en-IN': 'chandrika_en_stories',
  'te-IN': 'kavitha_te_narration',
  'ml-IN': 'anagha_ml_companion',
  'kn-IN': 'hamsa_kn_narration',
  'bn-IN': 'roopa_bn_conversational',
  'mr-IN': 'mrunal_mr_narration',
  'gu-IN': 'pooja_gu_conversational',
  'pa-IN': 'harpreet_pa_narration',
  'od-IN': 'barsha_or_stories',
};
export const storyteller = (language: string) => STORYTELLERS[language] ?? STORYTELLERS['en-IN']!;
