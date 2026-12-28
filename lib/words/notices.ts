import type { Words } from './index';

/** What reaches a locked phone. {name} is a day, such as "Appa’s birthday", or a person. */
export const notices = {
  'Your plant has something to say': { ta: 'உங்க செடி பேசுது', hi: 'आपका पौधा कुछ कह रहा है' },
  'Happy birthday': { ta: 'பிறந்தநாள் வாழ்த்துகள்', hi: 'जन्मदिन मुबारक हो' },
  'Happy birthday, {name}': { ta: '{name}, பிறந்தநாள் வாழ்த்துகள்', hi: '{name}, जन्मदिन मुबारक हो' },
  'From me and the whole pot. I put on my best leaves.': { ta: 'நானும் என் தொட்டியும் சேர்ந்து சொல்றோம். இன்னைக்குன்னே நல்ல இலையா போட்டிருக்கேன்.', hi: 'मेरी और पूरे गमले की तरफ़ से। आज मैंने अपनी सबसे अच्छी पत्तियाँ पहनी हैं।' },
  'A birthday is in a week': { ta: 'அடுத்த வாரம் ஒரு பிறந்தநாள்', hi: 'एक हफ़्ते में किसी का जन्मदिन है' },
  'An anniversary is in a week': { ta: 'அடுத்த வாரம் ஒரு திருமண நாள்', hi: 'एक हफ़्ते में किसी की सालगिरह है' },
  'A special day is in a week': { ta: 'அடுத்த வாரம் ஒரு விசேஷ நாள்', hi: 'एक हफ़्ते में एक ख़ास दिन है' },
  'A birthday is tomorrow': { ta: 'நாளைக்கு ஒரு பிறந்தநாள்', hi: 'कल किसी का जन्मदिन है' },
  'An anniversary is tomorrow': { ta: 'நாளைக்கு ஒரு திருமண நாள்', hi: 'कल किसी की सालगिरह है' },
  'A special day is tomorrow': { ta: 'நாளைக்கு ஒரு விசேஷ நாள்', hi: 'कल एक ख़ास दिन है' },
  'A birthday is today': { ta: 'இன்னைக்கு ஒரு பிறந்தநாள்', hi: 'आज किसी का जन्मदिन है' },
  'An anniversary is today': { ta: 'இன்னைக்கு ஒரு திருமண நாள்', hi: 'आज किसी की सालगिरह है' },
  'A special day is today': { ta: 'இன்னைக்கு ஒரு விசேஷ நாள்', hi: 'आज एक ख़ास दिन है' },
  'Open Thulir to see whose. Plenty of time to plan.': { ta: 'என்னன்னு துளிரைத் திறந்து பாருங்க. பிளான் பண்ண நிறைய நேரம் இருக்கு.', hi: 'तुलिर खोलकर देखिए। तैयारी के लिए काफ़ी समय है।' },
  'Keep five minutes free to call. Open Thulir to see who.': { ta: 'கூப்பிட அஞ்சு நிமிஷம் ஒதுக்கி வைங்க. யாரைன்னு துளிரைத் திறந்து பாருங்க.', hi: 'फ़ोन के लिए पाँच मिनट बचाकर रखिए। किसे करना है, तुलिर खोलकर देखिए।' },
  'Open Thulir, then call before everyone else does.': { ta: 'துளிரைத் திறங்க. மத்தவங்க கூப்பிடறதுக்கு முன்னாடி நீங்க கூப்பிடுங்க.', hi: 'तुलिर खोलिए, और सबसे पहले आप फ़ोन कीजिए।' },
  '{name} is in a week': { ta: 'அடுத்த வாரம் {name}', hi: 'एक हफ़्ते में {name}' },
  'Today is {name}': { ta: 'இன்னைக்கு {name}', hi: 'आज {name}' },
  'Plenty of time to plan something. I will be checking.': { ta: 'ஏதாவது பிளான் பண்ண நிறைய நேரம் இருக்கு. நான் பாத்துட்டே இருப்பேன்.', hi: 'कुछ सोचने के लिए काफ़ी समय है। मेरी नज़र रहेगी।' },
  'Keep five minutes free to call. I’ll wear my good flowers.': { ta: 'கூப்பிட அஞ்சு நிமிஷம் ஒதுக்கி வைங்க. நான் நல்ல பூவா வச்சுக்கறேன்.', hi: 'फ़ोन के लिए पाँच मिनट बचाकर रखिए। मैं अपने अच्छे वाले फूल लगा लेता हूँ।' },
  'Call before everyone else does. I want us to be first.': { ta: 'மத்தவங்க கூப்பிடறதுக்கு முன்னாடி கூப்பிடுங்க. நம்மதான் முதல்ல இருக்கணும்.', hi: 'सबसे पहले फ़ोन कीजिए। पहला नंबर हमारा होना चाहिए।' },
  'Your streak of {rounds} ends tonight': { ta: 'தொடர்ந்து {rounds}! இன்னைக்கு ராத்திரியோட முடியுது', hi: 'लगातार {rounds}! यह सिलसिला आज रात ख़त्म हो जाएगा' },
  'One conversation today keeps it going. Your rewards stay either way.': { ta: 'இன்னைக்கு ஒரு தடவை பேசினா போதும், தொடரும். எப்படி இருந்தாலும் உங்க பரிசு உங்ககிட்டயே இருக்கும்.', hi: 'आज एक बार बात कर लीजिए, सिलसिला चलता रहेगा। इनाम हर हाल में आपके ही रहेंगे।' },
  'I would never pressure you. I have only told every plant on this street about it.': { ta: 'நான் ஒண்ணும் கட்டாயப்படுத்தல. தெருவுல இருக்கிற எல்லா செடிகிட்டயும் சொல்லிட்டேன், அவ்வளவுதான்.', hi: 'मैं कोई दबाव नहीं डाल रहा। बस मोहल्ले के हर पौधे को बता दिया है।' },
} satisfies Words;
