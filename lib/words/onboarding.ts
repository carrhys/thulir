import type { Words } from './index';

/** Opening the app, trying the plant for the first time, planting a seed, and the welcome after joining. */
export const onboarding = {
  'Your connection is slow. Still opening.': { ta: 'இன்டர்நெட் மெதுவா இருக்கு. திறந்துட்டே இருக்கு.', hi: 'इंटरनेट धीमा है। अभी खुल रहा है।' },
  'Thulir': { ta: 'துளிர்', hi: 'तुलिर' },

  // Home
  'Make time for your people. Watch your shared plant bloom.': { ta: 'உங்க மக்களுக்காக நேரம் ஒதுக்குங்க. நீங்க சேர்ந்து வளர்க்கிற செடி பூக்கும்.', hi: 'अपनों के लिए समय निकालिए। आपका साझा पौधा खिलेगा।' },
  'A potted plant with two branches, each tied with its owner’s thread, and flowers in both colours': { ta: 'ரெண்டு கிளை உள்ள ஒரு தொட்டிச் செடி. ஒவ்வொரு கிளையிலும் ஒரு நூல், ரெண்டு நிறத்துல பூக்கள்.', hi: 'दो डालियों वाला गमले का पौधा। हर डाली पर एक धागा, और दोनों रंगों के फूल।' },
  'Your plants': { ta: 'உங்க செடிகள்', hi: 'आपके पौधे' },
  'Sample': { ta: 'மாதிரி', hi: 'नमूना' },
  'Plant a seed with someone you miss. Each time you talk, on any app, tell the plant and it grows.': { ta: 'யாரைப் பார்க்கணும்னு தோணுதோ, அவங்களோட ஒரு விதை நடுங்க. எந்த ஆப்ல பேசினாலும் செடிகிட்ட சொல்லுங்க, அது வளரும்.', hi: 'जिनकी याद आती है, उनके साथ एक बीज बोइए। किसी भी ऐप पर बात करें, पौधे को बताइए, और वह बढ़ेगा।' },
  'Plant a seed': { ta: 'விதை நடுங்க', hi: 'बीज बोइए' },
  'See a sample family': { ta: 'ஒரு மாதிரிக் குடும்பத்தைப் பாருங்க', hi: 'एक नमूना परिवार देखिए' },
  'Show me how it works': { ta: 'எப்படி வேலை செய்யுதுன்னு காட்டுங்க', hi: 'दिखाइए, यह कैसे चलता है' },
  'Thulir never listens to your calls.': { ta: 'உங்க பேச்சைத் துளிர் ஒருபோதும் கேட்காது.', hi: 'तुलिर आपकी बातें कभी नहीं सुनता।' },

  // Trying the plant
  'One plant for two people. It grows each time you talk.': { ta: 'ரெண்டு பேருக்கு ஒரே செடி. நீங்க பேசப் பேச அது வளரும்.', hi: 'दो लोगों का एक पौधा। हर बातचीत से बढ़ता है।' },
  'Who have you been meaning to call?': { ta: 'யாருக்குக் கூப்பிடணும்னு நினைச்சுட்டே இருக்கீங்க?', hi: 'किन्हें फ़ोन करने का मन है?' },
  'Someone else': { ta: 'வேற ஒருத்தர்', hi: 'कोई और' },
  'Next': { ta: 'அடுத்து', hi: 'आगे' },
  'Back': { ta: 'பின்னாடி', hi: 'पीछे' },
  'Skip': { ta: 'இதைத் தவிர்க்க', hi: 'इसे छोड़ें' },
  'Step {n} of {all}': { ta: '{all}ல {n}வது படி', hi: '{all} में से चरण {n}' },
  'This is how you and {name} would start': { ta: '{name}கூட இப்படித்தான் ஆரம்பிக்கும்', hi: 'आप और {name} ऐसे शुरू करेंगे' },
  'Call {name} on whatever app you already use. Afterwards, tell the plant. Try it now.': { ta: 'எப்பவும் பேசுற ஆப்லயே {name}கிட்ட பேசுங்க. பேசி முடிச்சதும் செடிகிட்ட சொல்லுங்க. இப்போ சும்மா முயற்சி பண்ணுங்க.', hi: 'अपने रोज़ के ऐप से {name} को फ़ोन कीजिए। फिर पौधे को बताइए। अभी आज़माइए।' },
  'We talked': { ta: 'நாங்க பேசினோம்', hi: 'हमने बात की' },
  'Three new leaves and a bud': { ta: 'மூணு புது இலை, ஒரு மொட்டு', hi: 'तीन नई पत्तियाँ और एक कली' },
  'Thulir asks {name} too. A yes from both of you opens the flower.': { ta: '{name}கிட்டயும் துளிர் கேட்கும். ரெண்டு பேரும் ஆமான்னு சொன்னா பூ விரியும்.', hi: 'तुलिर {name} से भी पूछता है। दोनों की हाँ से फूल खिलता है।' },
  '{name} says yes': { ta: '{name}: ஆமா, பேசினோம்', hi: '{name}: हाँ, बात हुई' },
  'One flower, in both your colours': { ta: 'ஒரே பூ, உங்க ரெண்டு பேர் நிறத்துலயும்', hi: 'एक फूल, आप दोनों के रंगों में' },
  'Some weeks get busy, and that is all right. See what the plant does.': { ta: 'சில வாரம் வேலை அதிகமா இருக்கும், பரவாயில்ல. அப்போ செடி என்ன பண்ணுதுன்னு பாருங்க.', hi: 'कुछ हफ़्ते व्यस्त होते हैं, कोई बात नहीं। देखिए तब पौधा क्या करता है।' },
  'Let three quiet weeks pass': { ta: 'மூணு வாரம் கழிச்சுப் பார்க்க', hi: 'तीन हफ़्ते बाद देखिए' },
  'It falls asleep. It never dies.': { ta: 'அது தூங்கும். ஒருபோதும் சாகாது.', hi: 'वह सो जाता है। कभी मरता नहीं।' },
  'No flower is ever lost. One conversation wakes it, and the next one opens the flowers again.': { ta: 'ஒரு பூகூட போகாது. ஒரு தடவை பேசினா முழிச்சுக்கும். அடுத்த தடவை பேசினா பூவெல்லாம் மறுபடியும் விரியும்.', hi: 'कोई फूल कभी नहीं खोता। एक बातचीत उसे जगाती है, और अगली से फूल फिर खिलते हैं।' },
  'Wake it up': { ta: 'செடியை எழுப்புங்க', hi: 'पौधे को जगाइए' },
  'Now plant the real one': { ta: 'இப்போ நிஜமான செடியை நடுங்க', hi: 'अब असली पौधा लगाइए' },
  'You send {name} a link. There is nothing to install, and Thulir never listens to your calls.': { ta: '{name}கிட்ட ஒரு லிங்க் அனுப்புவீங்க. எதுவும் இன்ஸ்டால் பண்ண வேண்டாம். உங்க பேச்சைத் துளிர் ஒருபோதும் கேட்காது.', hi: '{name} को एक लिंक भेजना है। कुछ इंस्टॉल नहीं करना है, और तुलिर आपकी बातें कभी नहीं सुनता।' },
  'Plant a seed with {name}': { ta: '{name}கூட விதை நடுங்க', hi: '{name} के साथ बीज बोइए' },
  'A plant to try, in a pot with a face': { ta: 'முயற்சி பண்ண ஒரு தொட்டிச் செடி', hi: 'आज़माने के लिए गमले का एक पौधा' },

  // Planting
  'Who is it for?': { ta: 'இது யாருக்கு?', hi: 'यह किनके लिए है?' },
  'Two people': { ta: 'ரெண்டு பேர்', hi: 'दो लोग' },
  'You and one person you miss': { ta: 'நீங்களும் உங்க மனசுக்குப் பிடிச்ச ஒருத்தரும்', hi: 'आप और कोई एक, जिनकी याद आती है' },
  'A small family': { ta: 'ஒரு சின்னக் குடும்பம்', hi: 'एक छोटा परिवार' },
  'Up to eight, sharing one plant': { ta: 'எட்டு பேர் வரைக்கும், ஒரே செடி', hi: 'आठ लोगों तक, एक ही पौधा' },
  'Your name': { ta: 'உங்க பேர்', hi: 'आपका नाम' },
  'Who do you want to grow it with?': { ta: 'யாரோட சேர்ந்து வளர்க்கணும்?', hi: 'किनके साथ उगाना है?' },
  'Who do you want to invite first?': { ta: 'முதல்ல யாரைக் கூப்பிடணும்?', hi: 'सबसे पहले किन्हें बुलाना है?' },
  'What you call them, such as Appa': { ta: 'நீங்க கூப்பிடுற பேர். அப்பா மாதிரி.', hi: 'जो कहकर उन्हें बुलाएँ, जैसे पापा' },
  'More choices': { ta: 'இன்னும் சில விருப்பங்கள்', hi: 'और विकल्प' },
  'Plant name, demo plant': { ta: 'செடியோட பேர், டெமோ செடி', hi: 'पौधे का नाम, डेमो पौधा' },
  'Name your plant': { ta: 'உங்க செடிக்கு ஒரு பேர்', hi: 'अपने पौधे का नाम' },
  '{me} and {them}': { ta: '{me}, {them} செடி', hi: '{me} और {them}' },
  'It changes the plant for everyone here. Rewards and flowers stay.': { ta: 'இதை மாத்தினா இங்க இருக்கிற எல்லாருக்கும் மாறும். பரிசும் பூவும் அப்படியே இருக்கும்.', hi: 'यह यहाँ सबके लिए बदल जाएगा। इनाम और फूल बने रहेंगे।' },
  'How often do you hope to talk?': { ta: 'எவ்வளவு நாளுக்கு ஒரு தடவை பேசணும்னு ஆசை?', hi: 'कितने दिनों में बात करने का मन है?' },
  'Every day': { ta: 'தினமும்', hi: 'हर दिन' },
  'Every week': { ta: 'வாரம் ஒரு தடவை', hi: 'हर हफ़्ते' },
  'Every two weeks': { ta: 'ரெண்டு வாரத்துக்கு ஒரு தடவை', hi: 'हर दो हफ़्ते' },
  'Every month': { ta: 'மாசம் ஒரு தடவை', hi: 'हर महीने' },
  'Make this a demo plant': { ta: 'இதை ஒரு டெமோ செடியா வைங்க', hi: 'इसे डेमो पौधा बनाइए' },
  'Lets you move its clock by hand to see it sleep, fade and recover. This can’t be changed later.': { ta: 'செடி தூங்குறது, வாடுறது, மறுபடி முழிக்கிறது எல்லாத்தையும் நாளை நகர்த்திப் பார்க்கலாம். இதை அப்புறம் மாத்த முடியாது.', hi: 'इसका समय आगे बढ़ाकर देखा जा सकता है कि यह कैसे सोता, मुरझाता और फिर ठीक होता है। यह बाद में बदला नहीं जा सकता।' },
  'Plant the seed': { ta: 'விதையை நடுங்க', hi: 'बीज बो दीजिए' },

  // The first visit to a plant
  'Now send {name} the seed': { ta: 'இப்போ {name}கிட்ட விதையை அனுப்புங்க', hi: 'अब {name} को बीज भेजिए' },
  'It is a link you can send on WhatsApp. Add your voice, so {name} knows it is from you.': { ta: 'இது வாட்ஸ்அப்ல அனுப்பக்கூடிய ஒரு லிங்க். உங்க குரலையும் சேருங்க, அப்போ இது உங்ககிட்ட இருந்துதான்னு {name} தெரிஞ்சுக்குவாங்க.', hi: 'यह एक लिंक है, जो वॉट्सऐप पर भेजा जा सकता है। अपनी आवाज़ भी जोड़िए, ताकि {name} जान सकें कि यह आपने भेजा है।' },
  'Send {name} the seed': { ta: '{name}கிட்ட விதையை அனுப்புங்க', hi: '{name} को बीज भेजिए' },
  'Your plant is growing': { ta: 'உங்க செடி வளர ஆரம்பிச்சாச்சு', hi: 'आपका पौधा उगने लगा है' },
  'Hello! I am your plant. Keep talking to your people the way you always do. When you have talked, tell me, and I will grow.': { ta: 'வணக்கம்! நான்தான் உங்க செடி. எப்பவும் பேசுற மாதிரியே உங்க மக்கள்கிட்ட பேசுங்க. பேசி முடிச்சதும் என்கிட்ட சொல்லுங்க, நான் வளருவேன்.', hi: 'नमस्ते! मैं आपका पौधा हूँ। अपनों से हमेशा की तरह बात करते रहिए। बात हो जाए तो मुझे बताइए, मैं बढ़ूँगा।' },
  'Listen': { ta: 'கேளுங்க', hi: 'सुनिए' },
  'Voice notes, stories and letters sent to you': { ta: 'உங்களுக்கு வந்த குரல் செய்திகளும் கதைகளும் கடிதங்களும்', hi: 'आपके लिए आए वॉइस नोट, कहानियाँ और चिट्ठियाँ' },
  'Talk': { ta: 'பேசுங்க', hi: 'बोलिए' },
  'Send your own voice, or tell a story': { ta: 'உங்க குரலை அனுப்புங்க, இல்லன்னா ஒரு கதை சொல்லுங்க', hi: 'अपनी आवाज़ भेजिए, या कोई कहानी सुनाइए' },
  'Call': { ta: 'கூப்பிடுங்க', hi: 'फ़ोन' },
  'Opens your phone or WhatsApp to call': { ta: 'உங்க ஃபோன் இல்லன்னா வாட்ஸ்அப் திறக்கும்', hi: 'आपका फ़ोन या वॉट्सऐप खुलेगा' },
  'Got it': { ta: 'புரிஞ்சுது', hi: 'समझ आ गया' },
} satisfies Words;

/** The people most often missed, called what each language calls them. */
export const PEOPLE = {
  en: ['Amma', 'Appa', 'Mummy', 'Papa', 'Grandma', 'Grandpa'],
  ta: ['அம்மா', 'அப்பா', 'பாட்டி', 'தாத்தா', 'அக்கா', 'அண்ணா'],
  hi: ['माँ', 'पापा', 'दादी', 'दादाजी', 'नानी', 'नानाजी'],
} as const;

/** What the plant says on a person's first visit. It is spoken in the language of the screen, from public/voice/welcome.{language}.mp3. */
export const GREETING = 'Hello! I am your plant. Keep talking to your people the way you always do. When you have talked, tell me, and I will grow.';
export const HELLO = { en: GREETING, ...onboarding[GREETING] };
