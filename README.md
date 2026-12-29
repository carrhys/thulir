# THULIR (துளிர்)

Make time for your people. Watch your shared plant bloom.

Two people, or a small family, grow one plant by staying in touch. Talk on any app you like, tell the plant, and it grows. When life gets quiet it falls asleep, and one conversation wakes it. Built for the Sarvam Year-End Hackathon, Call Family More track.

THULIR never listens to calls and never scores a relationship.

**Try it:** https://thulir-murex.vercel.app. "See a sample family" needs no account and no second person. The sample family and its story are made up, and spoken by computer voices.

## One story, from Tamil to English to a call

1. Paatti taps **Talk**, tells a story in Tamil for up to 30 seconds, and chooses who may hear it.
2. It hangs on her branch as a fruit. Her grandchild hears Paatti's own voice first, then the same story narrated in English by a clearly marked AI voice.
3. Under it is one question that came out of the story, with the words it came from. **Ask Paatti about this** opens the app they already use to call.
4. They tap **We talked**. The plant grows, and when Paatti confirms, the flower opens in both their colours.

## Run it

Needs Node 22 or later.

```sh
npm install
cp .env.example .env.local   # optional: add SARVAM_API_KEY
npm run dev                  # http://localhost:3000
```

Without a Sarvam key the app works with sample responses, and says so on screen. Without `DATABASE_URL` it keeps its data in `./.data` using an embedded Postgres.

To see two people join, open the invitation link in a second browser or a private window. Recording needs `localhost` or an `https` address.

| Command | What it does |
|---|---|
| `npm test` | Tests the plant's rules, invitations, privacy, daily limits, wrong requests and wording |
| `npm run check` | The type check and all the tests, as run before each release |
| `npm run check:sarvam` | Makes one real call to each Sarvam product. Add `-- photo.jpg ta-IN` to have Vision read a page of your own |
| `npm run build && npm start`, then `node scripts/walkthrough.mjs` | Drives two browsers through the whole journey and saves pictures |
| The same, then `node scripts/walk-devices.mjs` | Opens a phone's plants in a second browser with a code, then closes them there |
| The same, then `node scripts/walk-reminders.mjs` | Streaks, special days, the plant's moods and a notification |
| `node scripts/make-voice.mjs` | Records the plant's lines again after one is changed |

## Host it

It runs on Vercel, in the same US East region as its Neon Postgres database (`vercel.json`). Keep the two together: each page makes several lookups. Set `SARVAM_API_KEY` and `DATABASE_URL` in the Vercel project; the tables are created on the first visit. Vercel runs the type check and the tests before each build (`npm run check`), so a push to `main` goes live only if they pass.

## The plant

The plant is a live 3D scene drawn with Three.js. Its leaves, petals, pot and floor are all made in code (`components/plant3d`), so the app downloads no models or pictures. Brush the leaves, tap a flower to see who talked and when, tap a thread to see whose branch it is, pat the pot, or drag to turn it. It moves less when the phone asks for reduced motion, lowers its detail when a phone struggles, and falls back to a drawn plant where 3D is not available.

## Languages on screen

People can read Thulir in Tamil, Hindi or English, each on their own phone. It starts in the phone's language. The words are in [`lib/words`](lib/words), one file for each part of the app, with the English sentence as the key: `t('Accept the seed')`. Adding a language to `LANGS` makes the type checker list every line still missing. Every screen and every notification is in all three. Apart from its first greeting, the plant itself speaks aloud only in Tamil or English.

## The first visit

- **How to use Thulir.** The question mark on the plant's page opens a four-step guide at any time, which can also be read aloud. It is on the invitation too.
- **Opening.** The floor's kolam draws itself in one unbroken line while the app loads, then lies down on the plant's floor. It is part of the first page the server sends, leaves as soon as the page is ready, and is not shown again while moving around the app.
- **Trying the plant.** A new visitor picks someone they have been meaning to call and grows a pretend plant with them in five taps, on the same 3D plant and rules as the real one. The form that follows already has that person's name, which stays on the phone.
- **Hearing the invitation.** Someone who finds reading hard can have the page explained aloud in their language. **Bulbul** says it once and the recording is kept. If Sarvam cannot be reached, the phone's own voice says it.
- **Joining.** The first time someone sees a plant they have joined, it greets them aloud in Tamil, Hindi or English (**Bulbul**), and a card says what Listen, Talk and Call do.

## How Sarvam is used

### Story Fruits

1. **Saaras** (`saaras:v4`) writes the story out in the language it was told in, and the storyteller corrects names and family words before sharing.
2. **Sarvam 105B** (`sarvam-105b`) translates it into English, or into Tamil if it was told in English. It is told to keep words such as Thatha and Akka. In our one test story, the two dedicated translation models we tried each got a family word wrong and 105B did not.
3. **Sarvam 105B** then suggests one question. The server shows it only if the words it says it relied on are really in the story.
4. **Bulbul** (`bulbul:v4-flash`) narrates the translation, with a storyteller for each language ([`lib/voices.ts`](lib/voices.ts)). Translation and narration are made once and saved, so each story costs little however often it is heard. Anyone who can hear it can correct the translation.

### Old letters

A letter, recipe or note in someone's handwriting can hang on the plant beside the stories.

1. The phone shrinks the photo and leaves out where it was taken.
2. **Sarvam Vision** (`sarvam-vision-v1`, in its handwriting mode) reads the page. Its descriptions of pictures and signatures are dropped, because nobody wrote them.
3. The person checks the words against the page. Nothing is saved or shared before that.
4. **Bulbul** reads the letter aloud in its own language, clearly marked as an AI voice, and **Sarvam 105B** translates it and suggests a question, as for stories.

Letters are private in the same way as stories: only the people chosen can open one or know it exists.

### The plant's voice

The plant speaks Tamil, or English if you prefer, in a **Bulbul** voice. Its lines are written separately in each language ([`lib/moods.ts`](lib/moods.ts)), because a joke translated word for word stops being one. They are recorded ahead of time, so the plant talks at once and costs nothing to hear.

### Notes to yourself

After a conversation, a person can record a note of about 20 seconds.

1. **Saaras** writes it out, and the person can correct it.
2. **Sarvam 105B** suggests one thing to ask next time and must copy the words it relied on. The server checks that those words are really in the note. If they are not, the suggestion is not shown.
3. **Bulbul** reads the question aloud.

If a note is too thin, the app asks one follow-up. If that does not help, it offers a question labelled as general. The calls are in [`lib/sarvam.ts`](lib/sarvam.ts).

## Reaching someone

THULIR does not place calls or send messages to outside apps itself. It opens the app the person already uses, then asks whether they talked.

| Saved | Opens |
|---|---|
| Phone number | WhatsApp, the dialler or a text message |
| Telegram username | Their Telegram chat |
| Email, or any https link | The mail app, or that page |
| WhatsApp username | Copied, to paste into WhatsApp's search. WhatsApp has not published a link that opens a chat by username, and usernames are not open in every country |

Choosing from phone contacts works in Chrome and Samsung Internet on Android. iPhones do not offer it to web pages, so there the number is typed.

A voice note of up to a minute can be sent inside THULIR to anyone who has joined the plant.

The plant stands in the light of the other person's time of day, and says whether it is a good time to call (8 in the morning to 9 at night). Only a clock offset is shared, never a place, and it can be turned off.

## Moods, gifts and reminders

- **Three places.** Each person can keep the plant in a traditional home, on a window sill or on an office desk, each with its own pot and colours. It changes only their own view of the shared plant.
- **Gentle unless asked.** "Dramatic plant" is off until a person turns it on, and changes only their own view. It teases the reader and never names or blames a relative.
- **Thank you, sorry and small gifts.** A lamp, a bud, a filter coffee, jasmine, a mango or laddus wait beside the pot. Only the person they are for can see them. They earn no leaves, so nobody can buy growth.
- **Every day, every week, every two weeks or every month.** Chosen when planting, and changeable later under People and settings. Changing it never takes away a flower or a reward.
- **Streaks** count days, weeks, fortnights or months in a row, whichever the plant's rhythm is, with a conversation. Rewards are small things in the scene and are never taken away.
- **Reminders** come at most once a day: special days in the morning, the rest between six and nine in the evening. They leave names out of a locked phone until that phone's owner allows them. iPhones need Thulir on the home screen first.

## The plant's rules

All in [`lib/plant.ts`](lib/plant.ts), as functions with no database or clock.

| Contact | Earns, once a day per pair |
|---|---|
| Tried, no answer | Water: holds the clock for seven days |
| Voice note | One leaf, and holds the clock for seven days |
| Conversation | Three leaves and a bud |
| Meeting | Three leaves and a special flower |

A bud opens after 48 hours, or as soon as the other person confirms and adds their colour. On a weekly rhythm the plant sleeps from day 15, fades from day 22 and is dry from day 36.

Choices made where the brief left a rule open:

- Holds do not stack. Two attempts a day apart hold for eight days, not fourteen.
- Only a conversation or a meeting resets the clock or wakes the plant.
- One person can always grow the plant. The clock stops only when a circle that had two active people has fewer than two.
- Flowers are never lost. After sleep they stay closed until a second conversation on a later day.
- An invitation is used up by the Accept button, not by opening the link.
- A day begins at midnight in the time zone where the plant was created.
- Longer rhythms keep the weekly proportions. For two weeks: 29, 43 and 71 days. A daily plant sleeps from day 6, fades from day 10 and is dry from day 18.
- Further talks on the same day earn no leaves, so growth can't be tapped up. The first one opens that day's bud at once, and up to three each add a ring of petals.
- A plant that is awake when its rhythm changes starts the new rhythm from that day.

## Privacy

- Audio for a note to yourself is held in memory for one request and is not saved by THULIR. An invitation's voice message is saved until the invitation is accepted, replaced by a new one, or runs out after seven days.
- Sarvam may keep recordings of stories and notes, and use them to improve its AI. The app says so before anyone records. What Sarvam keeps is set in the Sarvam workspace, under data retention and model training; if you change those settings, change the wording in `components/StorySheets.tsx` and `components/NoteSheet.tsx` too.
- Notes are private to the phone that made them and shared one at a time.
- Voice notes between members are stored so the other person can play them. Only the two of them can. They are deleted after 30 days, when either person deletes them, or when either leaves. They are not sent to Sarvam. The sender is not told whether a note was played.
- Stories are saved until the storyteller removes them or leaves. Only the people the storyteller chose can hear one or know it exists. The recording goes to Sarvam to be written out, and the words to be translated and narrated.
- An old letter's photo goes to Sarvam to be read, and its words to be translated and read aloud. Sarvam's documents say Document AI data is kept for 8 days. The photo and words stay in THULIR until the person who shared them removes the letter or leaves.
- Phone numbers, usernames, emails and links stay in the browser that saved them. On phones that let a web page open the contact list, THULIR receives only the one entry the person picks.
- Vercel Web Analytics counts visits without cookies. Invitation and plant links are hidden before anything is sent (`lib/analytics.ts`).
- A phone is recognised by a cookie. That shows which phone it is, not who is holding it, so the person who sent the invitation confirms each new member. Clearing the cookie loses access, unless the plants are also open on another device.
- A person can open their plants on another device with a 12-digit code from the first. It works once, for ten minutes, and only its hash is stored. Both browsers then count as the same person, and either one can close the plants everywhere else. Whoever types the code gets in, so both screens say to use it only on one's own devices. A browser that is already in one of the plants as someone else is refused. The code is in [`lib/link.ts`](lib/link.ts).

## Not built yet

Calls inside THULIR, photo albums and video clips, letters longer than one page, story languages beyond Tamil and English narration, getting plants back when the only device is lost, and ending a plant together.
