import type { Lang } from './index';

/**
 * Pages that can be heard, for someone who finds reading hard. Bulbul says each one once in each
 * language, and the recording is kept for everyone. No names are in them, so nothing private is sent.
 */
export const SPOKEN: Record<'invitation', Record<Lang, string>> = {
  invitation: {
    en: 'Someone in your family has sent you a seed. If they recorded a message, press the round button to hear it. Then check your name, choose a flower, and press the green button at the bottom. That is all. There is nothing to install, and you can go on calling the way you always do.',
    ta: 'உங்க குடும்பத்துல ஒருத்தர் உங்களுக்கு ஒரு விதை அனுப்பியிருக்காங்க. அவங்க குரல் செய்தி இருந்தா, வட்டமான பட்டனைத் தட்டிக் கேளுங்க. அப்புறம் உங்க பேர் சரியான்னு பாருங்க. ஒரு பூவைத் தேர்ந்தெடுங்க. கடைசியில இருக்கிற பச்சை பட்டனைத் தட்டுங்க. அவ்வளவுதான். எதுவும் இன்ஸ்டால் பண்ண வேண்டாம். எப்பவும் போலவே ஃபோன்ல பேசலாம்.',
    hi: 'आपके परिवार में किसी ने आपको एक बीज भेजा है। अगर उन्होंने कोई संदेश रिकॉर्ड किया है, तो गोल बटन दबाकर सुनिए। फिर अपना नाम देख लीजिए, एक फूल चुनिए, और सबसे नीचे हरा बटन दबाइए। बस इतना ही। कुछ इंस्टॉल नहीं करना है। फ़ोन पर बात वैसे ही करते रहिए, जैसे हमेशा करते हैं।',
  },
};
