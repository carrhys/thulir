import type { Words } from './index';

/** Opening the same plants on another device with a code. */
export const linking = {
  'Open on another device': { ta: 'வேற சாதனத்துலயும் திறங்க', hi: 'दूसरे डिवाइस पर भी खोलिए' },
  'Bring my plants here': { ta: 'என் செடிகளை இங்க கொண்டு வாங்க', hi: 'मेरे पौधे यहाँ लाइए' },

  // The device that has the plants
  'Your plants can open on your computer or a second phone too, as you.': { ta: 'உங்க கம்ப்யூட்டர்லயோ இன்னொரு ஃபோன்லயோ இதே செடிகள் உங்க பேர்லயே திறக்கும்.', hi: 'आपके यही पौधे आपके कंप्यूटर या दूसरे फ़ोन पर भी, आपके ही नाम से खुल सकते हैं।' },
  'On the other device, open **{site}**.': { ta: 'இன்னொரு சாதனத்துல **{site}** திறங்க.', hi: 'दूसरे डिवाइस पर **{site}** खोलिए।' },
  'Tap **Bring my plants here**.': { ta: '**என் செடிகளை இங்க கொண்டு வாங்க** தொடுங்க.', hi: '**मेरे पौधे यहाँ लाइए** दबाइए।' },
  'Type the code from this screen.': { ta: 'இங்க தெரியுற குறியீட்டை அங்க டைப் பண்ணுங்க.', hi: 'इस स्क्रीन का कोड वहाँ लिखिए।' },
  'Show the code': { ta: 'குறியீட்டைக் காட்டுங்க', hi: 'कोड दिखाइए' },
  'Show a new code': { ta: 'புதுக் குறியீட்டைக் காட்டுங்க', hi: 'नया कोड दिखाइए' },
  'Your code': { ta: 'உங்க குறியீடு', hi: 'आपका कोड' },
  'It works once, for {n} more minutes.': { ta: 'ஒரு தடவைதான் வேலை செய்யும். இன்னும் {n} நிமிஷம் இருக்கு.', hi: 'यह एक ही बार चलेगा, {n} मिनट और।' },
  'It works once, for less than a minute more.': { ta: 'ஒரு தடவைதான் வேலை செய்யும். ஒரு நிமிஷத்துக்கும் குறைவாதான் இருக்கு.', hi: 'यह एक ही बार चलेगा, एक मिनट से भी कम समय बचा है।' },
  'This code has run out.': { ta: 'இந்தக் குறியீட்டோட நேரம் முடிஞ்சிருச்சு.', hi: 'इस कोड का समय खत्म हो गया।' },
  'Use it only on your own devices. Whoever types it can open your plants as you.': { ta: 'உங்க சொந்தச் சாதனத்துல மட்டும் பயன்படுத்துங்க. இதை டைப் பண்றவங்க யாரா இருந்தாலும் உங்க பேர்ல உங்க செடிகளைத் திறக்கலாம்.', hi: 'इसे सिर्फ़ अपने डिवाइस पर इस्तेमाल कीजिए। जो भी इसे लिखेगा, वह आपके नाम से आपके पौधे खोल सकेगा।' },
  'Done. Your plants are open on the other device too.': { ta: 'முடிஞ்சது. உங்க செடிகள் இன்னொரு சாதனத்துலயும் திறந்திருக்கு.', hi: 'हो गया। आपके पौधे दूसरे डिवाइस पर भी खुल गए हैं।' },
  'Your plants are open in {n} browsers, counting this one.': { ta: 'இதையும் சேர்த்து {n} பிரவுசர்ல உங்க செடிகள் திறந்திருக்கு.', hi: 'इसे मिलाकर {n} ब्राउज़रों में आपके पौधे खुले हैं।' },
  'Close them everywhere else': { ta: 'மத்த எல்லா இடத்துலயும் மூடுங்க', hi: 'बाकी सब जगह बंद कीजिए' },
  'All your plants stay here. To open them there again, you would need a new code.': { ta: 'எல்லாச் செடியும் இங்கயே இருக்கும். அங்க மறுபடி திறக்கப் புதுக் குறியீடு வேணும்.', hi: 'सारे पौधे यहीं रहेंगे। वहाँ फिर से खोलने के लिए नया कोड चाहिए होगा।' },
  'Close the others': { ta: 'மத்ததை மூடுங்க', hi: 'बाकी बंद कीजिए' },
  'Closed. Your plants now open only here.': { ta: 'மூடியாச்சு. உங்க செடிகள் இப்போ இங்க மட்டும்தான் திறக்கும்.', hi: 'बंद हो गए। आपके पौधे अब सिर्फ़ यहीं खुलेंगे।' },

  // The device they are coming to
  'On the device that has your plants, open Thulir, tap **Open on another device** and show the code.': { ta: 'உங்க செடி இருக்கிற சாதனத்துல துளிரைத் திறந்து, **வேற சாதனத்துலயும் திறங்க** தொட்டுக் குறியீட்டை எடுங்க.', hi: 'जिस डिवाइस पर आपके पौधे हैं, वहाँ तुलिर खोलिए, **दूसरे डिवाइस पर भी खोलिए** दबाइए और कोड देखिए।' },
  'The 12 numbers': { ta: '12 எண்கள்', hi: '12 अंक' },
  'Find my plants': { ta: 'என் செடிகளைக் கண்டுபிடிங்க', hi: 'मेरे पौधे ढूँढिए' },
  'Are these your plants?': { ta: 'இதெல்லாம் உங்க செடிகளா?', hi: 'क्या ये आपके पौधे हैं?' },
  'The plants already in this browser will open on that device too. Go on only if it is yours.': { ta: 'இந்த பிரவுசர்ல ஏற்கனவே இருக்கிற செடிகளும் அந்தச் சாதனத்துல திறக்கும். அது உங்களோடதுன்னா மட்டும் தொடருங்க.', hi: 'इस ब्राउज़र में पहले से मौजूद पौधे भी उस डिवाइस पर खुलेंगे। वह डिवाइस आपका हो, तभी आगे बढ़िए।' },
  'On a shared computer, anyone who uses this browser can open them.': { ta: 'பல பேர் பயன்படுத்துற கம்ப்யூட்டரா இருந்தா, இந்த பிரவுசரைத் திறக்கிற யாரும் இதையெல்லாம் பார்க்கலாம்.', hi: 'साझा कंप्यूटर पर, इस ब्राउज़र का इस्तेमाल करने वाला कोई भी इन्हें खोल सकता है।' },
  'Open them here': { ta: 'இங்க திறங்க', hi: 'यहाँ खोलिए' },
  'Your plants are here': { ta: 'உங்க செடிகள் இங்க வந்தாச்சு', hi: 'आपके पौधे यहाँ आ गए' },
  'Phone numbers and other contact details stay on the device where you saved them. Add them here again when you want to call.': { ta: 'ஃபோன் நம்பர் மாதிரி விவரங்கள் நீங்க சேமிச்ச சாதனத்துலயேதான் இருக்கும். இங்கிருந்து கூப்பிடணும்னா மறுபடி சேருங்க.', hi: 'फ़ोन नंबर और संपर्क की बाकी जानकारी उसी डिवाइस पर रहती है जहाँ आपने सहेजी थी। यहाँ से फ़ोन करना हो तो उसे फिर से जोड़िए।' },
  'See your plants': { ta: 'உங்க செடிகளைப் பாருங்க', hi: 'अपने पौधे देखिए' },
} satisfies Words;
