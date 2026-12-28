/**
 * Everything the plant says. Each line exists once in Tamil and once in English, and the
 * dramatic ones are written separately in each: a joke translated word for word stops being
 * one. `means` is the plain sense of the Tamil, for people who do not read it.
 *
 * It teases only the person reading. It never names a relative, or hints that somebody
 * else did not answer. Every line is recorded ahead by scripts/make-voice.mjs, so run that
 * again after changing one.
 */
import { schedule, type Mood, type Rhythm, type Stage } from './plant';
import { rounds } from './streak';
import { say, translate, type Lang } from './words';

export type Tongue = 'ta' | 'en';
export type Step = 'hello' | 'sad' | 'angry' | 'dramatic' | 'asleep' | 'faded' | 'goodbye';
export interface Line {
  title: string;
  body: string;
}
interface Script {
  id: string;
  ta: string;
  means: string;
  /** The same sense in Hindi, to read. It is not recorded, so the plant never says it. */
  hi: string;
  en: string;
}

const FACE: Record<Step, Mood> = {
  hello: 'hopeful', sad: 'sad', angry: 'angry', dramatic: 'dramatic', asleep: 'sleepy', faded: 'dramatic', goodbye: 'sleepy',
};
export const faceOf = (s: Step) => FACE[s];

/** Said only to someone who has turned on "Dramatic plant". */
const DRAMA: Record<Step, Script[]> = {
  hello: [
    {
      id: 'hello-1',
      ta: 'வெயில் இருக்கு, தண்ணி இருக்கு. வீட்டு நியூஸ் மட்டும் ஒண்ணும் வரல! நான் என்ன செடியா, இல்ல சிலையா?',
      means: 'I have sun, I have water. Only the family news hasn’t arrived! What am I, a plant or a statue?',
      hi: 'धूप है, पानी है। बस घर की कोई ख़बर नहीं आई! मैं पौधा हूँ या मूर्ति?',
      en: 'I have sun. I have water. You know what I don’t have? Gossip.',
    },
    {
      id: 'hello-2',
      ta: 'சும்மாதான் கூப்பிட்டேன். ஒண்ணுமில்ல. ஒண்ணுமே இல்ல. ஆமா, உன் போன் எங்க?',
      means: 'I called you for no reason. It’s nothing. Nothing at all. By the way, where’s your phone?',
      hi: 'बस यूँ ही आवाज़ दी। कुछ नहीं। सच में कुछ नहीं। वैसे, आपका फ़ोन कहाँ है?',
      en: 'Good day for a call, don’t you think? No pressure. A little pressure.',
    },
  ],
  sad: [
    {
      id: 'sad-1',
      ta: 'நான் ஒண்ணும் அழல! கண்ணுல தூசி விழுந்துடுச்சு. பல நாளா அதே தூசி.',
      means: 'I’m not crying at all! Some dust fell in my eye. The same dust, for days.',
      hi: 'मैं रो नहीं रहा! आँख में धूल चली गई है। कई दिनों से वही धूल।',
      en: 'I’m not crying. It’s just dew. Several days of dew.',
    },
    {
      id: 'sad-2',
      ta: 'எல்லாரையும் சாப்டியான்னு கேக்க நான் இருக்கேன். என்னை யாரு கேக்கறா?',
      means: 'I’m here to ask everyone if they’ve eaten. And who asks me?',
      hi: 'सबसे “खाना खाया?” पूछने के लिए मैं हूँ। मुझसे कौन पूछता है?',
      en: 'I practised my smile for you. Then I put it away again. It’s fine. I’m fine.',
    },
  ],
  angry: [
    {
      id: 'angry-1',
      ta: 'ஓ! உன் போன் வேலை செய்யுதா? ரீல்ஸ் மட்டும்தான் ஓடும்னு நெனச்சேன்!',
      means: 'Oh! Your phone works? I thought it only played reels!',
      hi: 'ओहो! आपका फ़ोन चलता है? मुझे लगा उस पर सिर्फ़ रील्स चलती हैं!',
      en: 'Oh, so your phone does work. You read this. A call uses the very same phone.',
    },
    {
      id: 'angry-2',
      ta: 'எனக்கு ஒண்ணும் கோவம் இல்ல. என் மூஞ்சியே இப்படித்தான்!',
      means: 'I’m not angry at all. This is just my face!',
      hi: 'मैं बिल्कुल ग़ुस्सा नहीं हूँ। मेरा चेहरा ही ऐसा है!',
      en: 'Fine. I’ll just photosynthesise alone.',
    },
  ],
  dramatic: [
    {
      id: 'dramatic-1',
      ta: 'ஐயோ! மயக்கமா வருதே! யாராவது சோடா கொண்டு வாங்க! வேண்டாம், வேண்டாம். ஒரு போன் பண்ணு, போதும்.',
      means: 'Aiyo! I feel faint! Somebody bring a soda! No, no. Just make one phone call, that will do.',
      hi: 'हाय! चक्कर आ रहा है! कोई सोडा लाओ! नहीं, नहीं। बस एक फ़ोन कर दीजिए, काफ़ी है।',
      en: 'Tell my pot I loved it. I’m fainting. Slowly. With plenty of time for you to call.',
    },
    {
      id: 'dramatic-2',
      ta: 'இதுதான் என் கடைசி இலை! சரி, கடைசி இல்ல. ஆனா பின்னாடி வயலின் சத்தம் கேட்டுச்சா, இல்லையா?',
      means: 'This is my very last leaf! All right, it isn’t. But you heard the violins behind me, didn’t you?',
      hi: 'यह मेरी आख़िरी पत्ती है! अच्छा, आख़िरी नहीं है। पर पीछे वायलिन की आवाज़ तो सुनाई दी न?',
      en: 'This is my last leaf. It isn’t. I have lots. But you felt something. Now go and call.',
    },
  ],
  asleep: [
    {
      id: 'asleep-1',
      ta: 'நான் தூங்கறேன். யாரும் எழுப்பாதீங்க. ஒரு போன் பண்ணிட்டு வேணா எழுப்பு.',
      means: 'I’m asleep. Nobody wake me. Well, you may, after one phone call.',
      hi: 'मैं सो रहा हूँ। कोई न जगाए। हाँ, एक फ़ोन करने के बाद जगा सकते हैं।',
      en: 'I’ve gone to sleep. I told the pot to wake me only for you. One conversation does it.',
    },
  ],
  faded: [
    {
      id: 'faded-1',
      ta: 'எனக்கு ஒண்ணும் இல்ல. நான் ரொம்ப ஸ்ட்ராங். பக்கத்து வீட்டு துளசிகிட்ட மட்டும் கொஞ்சம் பொலம்பினேன்.',
      means: 'I’m fine. I’m very strong. I only moaned a little to the tulsi next door.',
      hi: 'मुझे कुछ नहीं हुआ। मैं बहुत मज़बूत हूँ। बस पड़ोस की तुलसी से थोड़ा दुखड़ा रोया।',
      en: 'I’m being very brave about this. Don’t mind me. One conversation wakes me.',
    },
  ],
  goodbye: [
    {
      id: 'goodbye-1',
      ta: 'என் டயலாக் எல்லாம் முடிஞ்சு போச்சு. இனி தொல்லை பண்ண மாட்டேன். நீ பேசற அன்னைக்கு நானே எழுந்துக்கறேன்.',
      means: 'I’ve run out of dialogues. I won’t bother you any more. The day you talk, I’ll get up by myself.',
      hi: 'मेरे सारे डायलॉग ख़त्म हो गए। अब और तंग नहीं करूँगा। जिस दिन आप बात करेंगे, मैं ख़ुद उठ जाऊँगा।',
      en: 'These reminders don’t seem to be working, so I’ll stop now. I’m here whenever you talk.',
    },
  ],
};

const plain = (id: string, ta: string, en: string, hi: string): Script => ({ id, ta, means: en, hi, en });
const CALM = {
  hello: plain('calm-hello', 'இன்னைக்கு ஒரு ஹலோ சொல்ல நல்ல நாள்.', 'A good day to say hello.', 'आज हालचाल पूछने के लिए अच्छा दिन है।'),
  planted: plain('planted', 'இப்பதான் நட்டிருக்கீங்க. முதல் தடவை பேசினதும் முதல் மொட்டு வரும்.', 'Freshly planted. Your first conversation brings the first bud.', 'अभी-अभी बोया है। पहली बातचीत पर पहली कली आएगी।'),
  budding: plain('budding', 'புது மொட்டு வந்திருக்கு! சீக்கிரம் பூத்துடும்.', 'There is a new bud! It will open soon.', 'नई कली आई है! जल्दी ही खिलेगी।'),
  happy: plain('happy', 'நான் சந்தோஷமா இருக்கேன். நீங்க எப்படி இருக்கீங்க?', 'Happy and well. How are you?', 'मैं ख़ुश हूँ। आप कैसे हैं?'),
  awake: plain('awake', 'முழிச்சுட்டேன்! இன்னொரு நாளும் பேசினா பூவெல்லாம் விரியும்.', 'Awake again! Talk on another day and the flowers will open too.', 'मैं जाग गया! किसी और दिन भी बात होगी तो फूल भी खिल जाएँगे।'),
  asleep: plain('calm-asleep', 'நல்லா தூங்கறேன். ஒரு தடவை பேசினா முழிச்சுக்குவேன்.', 'Fast asleep. One conversation wakes me.', 'गहरी नींद में हूँ। एक बार बात होगी तो जाग जाऊँगा।'),
  faded: plain('calm-faded', 'இன்னும் தூக்கம்தான். ஒரு தடவை பேசினா முழிச்சுக்குவேன்.', 'Still dozing. One conversation wakes me.', 'अब भी ऊँघ रहा हूँ। एक बार बात होगी तो जाग जाऊँगा।'),
  dry: plain('calm-dry', 'ஆழ்ந்த ஓய்வுல இருக்கேன். பூவெல்லாம் பத்திரம். ஒரு தடவை பேசினா முழிச்சுக்குவேன்.', 'Resting deeply. Your flowers are safe, and one conversation wakes me.', 'गहरे आराम में हूँ। फूल सुरक्षित हैं। एक बार बात होगी तो जाग जाऊँगा।'),
};
export const SCRIPTS: Script[] = [...Object.values(DRAMA).flat(), ...Object.values(CALM)];
/** What a Tamil line means, in the language someone reads. Tamil readers need no help with it. */
export function meaningOf(id: string, reads: 'en' | 'ta' | 'hi'): string | null {
  const s = SCRIPTS.find((x) => x.id === id);
  return !s || reads === 'ta' ? null : reads === 'hi' ? s.hi : s.means;
}

/** The latest point the quiet has reached. A plant with drama off speaks up only on the two gentle days. */
export function stepFor(rhythm: Rhythm, quietDays: number, drama: boolean): Step | null {
  const { nudges, asleep, faded, dry } = schedule(rhythm);
  const period = nudges[0]!;
  if (!drama) return nudges.includes(quietDays) ? 'hello' : null;
  const at = (sevenths: number) => Math.round((period * sevenths) / 7);
  const [sad, angry, dramatic] = rhythm === 'daily' ? [3, 4, 5] : [at(9), at(11), at(13)];
  const steps: [number, Step][] = [
    [dry, 'goodbye'], [faded, 'faded'], [asleep, 'asleep'], [dramatic!, 'dramatic'], [angry!, 'angry'], [sad!, 'sad'], [period, 'hello'],
  ];
  return steps.find(([from]) => quietDays >= from)?.[1] ?? null;
}

const pick = <T>(list: T[], seed: string) => list[[...seed].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % list.length]!;

export interface Say {
  /** Names the recording: /voice/{id}.{tongue}.mp3 */
  id: string;
  tongue: Tongue;
  text: string;
  means: string | null;
}
/** What the plant says on screen. The seed keeps one line in place through a quiet spell. */
export function sayNow(p: {
  step: Step | null; stage: Stage; nudge: boolean; flowersShown: boolean; flowers: number; budding: boolean; seed: string; tongue: Tongue;
}): Say {
  const s = p.step
    ? pick(DRAMA[p.step], p.seed + p.step)
    : p.stage !== 'fresh'
      ? CALM[p.stage]
      : !p.flowersShown && p.flowers > 1
        ? CALM.awake
        : p.nudge
          ? CALM.hello
          : !p.flowers
            ? CALM.planted
            : p.budding
              ? CALM.budding
              : CALM.happy;
  return { id: s.id, tongue: p.tongue, text: s[p.tongue], means: p.tongue === 'ta' ? s.means : null };
}

const MARK: Record<Step, string> = { hello: '🌱', sad: '🥺', angry: '😤', dramatic: '😭', asleep: '😴', faded: '🥀', goodbye: '🌱' };
/** A notification is read, not heard, so it follows the language of the screens. */
export function lineFor(step: Step, seed: string, drama: boolean, lang: Lang): Line {
  const s = drama ? pick(DRAMA[step], seed + step) : CALM.hello;
  return { title: `${say(lang, 'Your plant has something to say')} ${drama ? MARK[step] : '🌱'}`, body: s[lang] };
}

export function streakLine(count: number, rhythm: Rhythm, drama: boolean, lang: Lang = 'en'): Line {
  return {
    title: `${say(lang, 'Your streak of {rounds} ends tonight', { rounds: translate(lang, rounds(count, rhythm)) })} 🔥`,
    body: say(lang, drama ? 'I would never pressure you. I have only told every plant on this street about it.' : 'One conversation today keeps it going. Your rewards stay either way.'),
  };
}
