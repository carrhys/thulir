import type { Words } from './index';

/** Questions the app falls back on when a note says too little. They are stored in English and shown, or read aloud, in the reader's language. */
export const standIns = {
  'Ask {name} what made them smile this week.': { ta: '{name}கிட்ட இந்த வாரம் அவங்களைச் சிரிக்க வெச்சது என்னன்னு கேளுங்க.', hi: '{name} से पूछिए कि इस हफ़्ते किस बात पर उन्हें हँसी आई।' },
  'Ask what made them smile this week.': { ta: 'இந்த வாரம் அவங்களைச் சிரிக்க வெச்சது என்னன்னு கேளுங்க.', hi: 'पूछिए कि इस हफ़्ते किस बात पर उन्हें हँसी आई।' },
  'What is {name} looking forward to?': { ta: '{name} எதை ஆவலா எதிர்பார்த்துட்டு இருக்காங்க?', hi: '{name} को किस बात का इंतज़ार है?' },
} satisfies Words;
