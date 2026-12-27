import type { Lang } from './index';

/**
 * Pages that can be heard, for someone who finds reading hard. Bulbul says each one once in each
 * language, and the recording is kept for everyone. No names are in them, so nothing private is sent.
 */
export const SPOKEN: Record<'invitation' | 'guide', Record<Lang, string>> = {
  guide: {
    en: 'Thulir is a plant you share with someone you love. Call them the way you always do. Afterwards, open Thulir and press, We were in touch. New leaves and a bud appear. When the other person says yes too, the bud opens into a flower. In between, press Talk to send your voice, and Listen to hear theirs. If life gets busy, the plant only falls asleep. One conversation wakes it.',
    ta: 'துளிர், நீங்களும் உங்களுக்குப் பிடிச்சவங்களும் சேர்ந்து வளர்க்கிற ஒரு செடி. எப்பவும் போல அவங்களுக்குக் கூப்பிட்டுப் பேசுங்க. பேசி முடிச்சதும், துளிரைத் திறந்து, நாங்க தொடர்புல இருந்தோம் அப்படிங்கிற பட்டனைத் தட்டுங்க. புது இலையும் ஒரு மொட்டும் வரும். அவங்களும் ஆமான்னு சொன்னா, அந்த மொட்டு பூவா விரியும். நடுவுல, உங்க குரலை அனுப்ப, பேசுங்க பட்டனைத் தட்டுங்க. அவங்க குரலைக் கேட்க, கேளுங்க பட்டனைத் தட்டுங்க. வேலை அதிகமா இருந்தா செடி தூங்கும், அவ்வளவுதான். ஒரு தடவை பேசினா முழிச்சுக்கும்.',
    hi: 'तुलिर एक पौधा है, जिसे आप अपने किसी प्यारे के साथ मिलकर उगाते हैं। जैसे हमेशा करते हैं, वैसे ही उन्हें फ़ोन कीजिए। बात होने के बाद तुलिर खोलिए, और, हमारी बात हुई, वाला बटन दबाइए। नई पत्तियाँ और एक कली आ जाएगी। जब वे भी हाँ कहेंगे, तो कली खिलकर फूल बन जाएगी। बीच में, अपनी आवाज़ भेजने के लिए, बोलिए दबाइए। उनकी आवाज़ सुनने के लिए, सुनिए दबाइए। व्यस्त हो जाएँ, तो पौधा बस सो जाता है। एक बातचीत उसे जगा देती है।',
  },
  invitation: {
    en: 'Someone in your family has sent you a seed. If they recorded a message, press the round button to hear it. Then check your name, choose a flower, and press the green button at the bottom. That is all. There is nothing to install, and you can go on calling the way you always do.',
    ta: 'உங்க குடும்பத்துல ஒருத்தர் உங்களுக்கு ஒரு விதை அனுப்பியிருக்காங்க. அவங்க குரல் செய்தி இருந்தா, வட்டமான பட்டனைத் தட்டிக் கேளுங்க. அப்புறம் உங்க பேர் சரியான்னு பாருங்க. ஒரு பூவைத் தேர்ந்தெடுங்க. கடைசியில இருக்கிற பச்சை பட்டனைத் தட்டுங்க. அவ்வளவுதான். எதுவும் இன்ஸ்டால் பண்ண வேண்டாம். எப்பவும் போலவே ஃபோன்ல பேசலாம்.',
    hi: 'आपके परिवार में किसी ने आपको एक बीज भेजा है। अगर उन्होंने कोई संदेश रिकॉर्ड किया है, तो गोल बटन दबाकर सुनिए। फिर अपना नाम देख लीजिए, एक फूल चुनिए, और सबसे नीचे हरा बटन दबाइए। बस इतना ही। कुछ इंस्टॉल नहीं करना है। फ़ोन पर बात वैसे ही करते रहिए, जैसे हमेशा करते हैं।',
  },
};
