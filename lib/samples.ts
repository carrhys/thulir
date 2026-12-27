/**
 * The story in the sample family. The words are invented, and the voice standing in for
 * Paatti is Bulbul's; the app says so. scripts/make-voice.mjs makes both recordings.
 */
export const SAMPLE_STORY = {
  title: 'வாசல் மல்லிகை',
  words:
    'நம்ம வாசல்ல இருக்கற மல்லிகைச் செடி இருக்கே, அது உங்க தாத்தா எனக்குக் கொடுத்த முதல் பரிசு. நகை வாங்கக் காசு இல்ல, அதனால ஒரு சின்னச் செடி வாங்கிட்டு வந்தார். தினமும் நான் தண்ணி ஊத்த மறந்துடுவேன், அவர்தான் யாருக்கும் தெரியாம ஊத்துவார். இப்பவும் அது பூக்கும்போது, அவர் வாசல்ல நிக்கற மாதிரியே இருக்கும்.',
  url: '/samples/jasmine.ta.mp3',
  seconds: 21,
  english: {
    words:
      'You know the jasmine plant at our gate? That was the first gift your Thatha ever gave me. He had no money for jewellery, so he came home with a little plant. Every day I would forget to water it, and he would quietly do it without telling anyone. Even now, when it flowers, it feels as if he is standing there at the gate.',
    question: 'Paatti, when did you find out Thatha was secretly watering the jasmine?',
    sourceWords: 'he would quietly do it without telling anyone',
    url: '/samples/jasmine.en.mp3',
  },
} as const;
