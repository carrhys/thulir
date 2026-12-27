import type { Words } from './index';

/** Messages the server and the browser give in English. A {name} or {n} inside is recognised too. */
export const errors = {
  'You seem to be offline. Check your connection and try again.': { ta: 'இன்டர்நெட் இல்லைன்னு தோணுது. பார்த்துட்டு மறுபடியும் முயற்சி பண்ணுங்க.', hi: 'लगता है इंटरनेट नहीं है। देखकर फिर कोशिश कीजिए।' },
  'Something went wrong. Try again.': { ta: 'ஏதோ சரியா நடக்கல. மறுபடியும் முயற்சி பண்ணுங்க.', hi: 'कुछ गड़बड़ हो गई। फिर कोशिश कीजिए।' },
  'You are already part of this plant. Send the link to the person it is for.': { ta: 'நீங்க ஏற்கனவே இந்தச் செடியில இருக்கீங்க. இது யாருக்கோ, அவங்களுக்கு லிங்க்கை அனுப்புங்க.', hi: 'आप पहले से इस पौधे में हैं। यह लिंक जिनके लिए है, उन्हें भेजिए।' },
  'This seed has already been used, or its link has expired. Ask for a new one.': { ta: 'இந்த விதையை ஏற்கனவே நட்டாச்சு, இல்லன்னா லிங்க் காலாவதி ஆயிடுச்சு. புதுசா ஒண்ணு கேளுங்க.', hi: 'यह बीज पहले ही बोया जा चुका है, या लिंक पुराना हो गया है। नया लिंक माँगिए।' },
  'Enter {what}.': { ta: 'இந்த இடத்தை நிரப்புங்க.', hi: 'यह जगह भरिए।' },
  'Keep {what} under {n} characters.': { ta: '{n} எழுத்துக்குள்ள எழுதுங்க.', hi: '{n} अक्षरों के अंदर लिखिए।' },
} satisfies Words;
