/**
 * The story in the sample family. The words are invented, and the voice standing in for
 * Paatti is Bulbul's; the app says so. scripts/make-voice.mjs makes both recordings.
 */
export const SAMPLE_STORY = {
  title: 'வாசல் மல்லிகை',
  words:
    'நம்ம வாசல்ல இருக்கற மல்லிகைச் செடி இருக்கே, அது உங்க தாத்தா எனக்குக் கொடுத்த முதல் பரிசு. நகை வாங்கக் காசு இல்ல, அதனால ஒரு சின்னச் செடி வாங்கிட்டு வந்தார். தினமும் நான் தண்ணி ஊத்த மறந்துடுவேன், அவர்தான் யாருக்கும் தெரியாம ஊத்துவார். இப்பவும் அது பூக்கும்போது, அவர் வாசல்ல நிக்கற மாதிரியே இருக்கும்.',
  url: '/samples/jasmine.ta.mp3',
  seconds: 20,
  english: {
    words:
      'You know the jasmine plant at our gate? That was the first gift your Thatha ever gave me. He had no money for jewellery, so he came home with a little plant. Every day I would forget to water it, and he would quietly do it without telling anyone. Even now, when it flowers, it feels as if he is standing there at the gate.',
    question: 'Paatti, when did you find out Thatha was secretly watering the jasmine?',
    sourceWords: 'he would quietly do it without telling anyone',
    url: '/samples/jasmine.en.mp3',
  },
} as const;

/** An old letter for the sample family. The words are invented and the page is drawn; the app says so. */
export const SAMPLE_LETTER = {
  title: 'மாமரத்துக் கடிதம்',
  writer: 'Thatha',
  words:
    'அன்புள்ள செல்லத்துக்கு,\nநலம். நீ அனுப்பிய படம் கிடைத்தது. அதை என் மேசை மேல் வைத்திருக்கிறேன்.\nஇங்கே மாமரம் இந்த வருஷம் நிறைய காய்த்திருக்கிறது. நீ ஊருக்கு வரும்வரை பழங்களைப் பறிக்க வேண்டாம் என்று அம்மாவிடம் சொல்லிவிட்டேன்.\nபரீட்சையைப் பற்றிக் கவலைப்படாதே. சீக்கிரம் வா.\nஅன்புடன்,\nஅப்பா',
  url: '/samples/letter.jpg',
  english: {
    words:
      'My dear child,\nI am well. The picture you sent has arrived. I keep it on my desk.\nThe mango tree has given so much fruit this year. I have told Amma not to pick any until you come home.\nDo not worry about the exam. Come soon.\nWith love,\nAppa',
    question: 'Appa, were the mangoes still on the tree when you got home?',
    sourceWords: 'I have told Amma not to pick any until you come home',
  },
} as const;
