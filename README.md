# THULIR (துளிர்)

Make time for your people. Watch your shared plant bloom.

Two people, or a small family, grow one plant by staying in touch. Talk on any app you like, tell the plant, and it grows. When life gets quiet it falls asleep, and one conversation wakes it. Built for the Sarvam Year-End Hackathon, Call Family More track.

THULIR never listens to calls and never scores a relationship.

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
| `npm test` | Tests the plant's rules, invitations, privacy and daily limits |
| `npm run check:sarvam` | Makes one real call to each Sarvam product |
| `npm run build && npm start`, then `node scripts/walkthrough.mjs` | Drives two browsers through the whole demo and saves pictures |

## Host it

It runs on Vercel, in the same US East region as its Neon Postgres database (`vercel.json`). Keep the two together: each page makes several lookups. Set `SARVAM_API_KEY` and `DATABASE_URL` in the Vercel project; the tables are created on the first visit. Every push to `main` goes live.

## The plant

The plant is a live 3D scene drawn with Three.js. Its leaves, petals, pot and floor are all made in code (`components/plant3d`), so the app downloads no models or pictures. Brush the leaves, tap a flower to see who talked and when, tap a thread to see whose branch it is, pat the pot, or drag to turn it. It moves less when the phone asks for reduced motion, lowers its detail when a phone struggles, and falls back to a drawn plant where 3D is not available.

## How Sarvam is used

After a conversation, a person can record a note of about 20 seconds.

1. **Saaras** (`saaras:v4`) writes it out, and the person can correct it.
2. **Sarvam 105B** (`sarvam-105b`) suggests one thing to ask next time and must copy the words it relied on. The server checks that those words are really in the note. If they are not, the suggestion is not shown.
3. **Bulbul** (`bulbul:v3`) reads the question aloud.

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
- Longer rhythms keep the weekly proportions. For two weeks: 29, 43 and 71 days.

## Privacy

- Audio for a note to yourself is held in memory for one request and is not saved by THULIR. An invitation's voice message is saved until it is accepted.
- What Sarvam keeps is set separately in the Sarvam workspace, under data retention and model training. Check both, then set `SARVAM_PRIVACY_CHECKED=true`. Until then the app asks for test notes only.
- Notes are private to the phone that made them and shared one at a time.
- Voice notes between members are stored so the other person can play them. Only the two of them can. They are deleted after 30 days, when either person deletes them, or when either leaves. They are not sent to Sarvam. The sender is not told whether a note was played.
- Phone numbers, usernames, emails and links stay in the browser that saved them. On phones that let a web page open the contact list, THULIR receives only the one entry the person picks.
- A phone is recognised by a cookie. That shows which phone it is, not who is holding it, so the person who sent the invitation confirms each new member. Clearing the cookie loses access.

## Not built yet

Background reminders, photos, keeping a recording, moving a member to a new phone, and ending a plant together.
