'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PLACES } from '@/lib/places';
import { GREETING } from '@/lib/words/onboarding';
import { timeThere } from '@/lib/clock';
import { hexOf, paint } from '@/lib/colours';
import { meaningOf } from '@/lib/moods';
import type { Kind } from '@/lib/plant';
import type { PlantView } from '@/lib/service';
import { REWARDS, rounds } from '@/lib/streak';
import { api, pendingCall, skipped, useAction, useLive } from './client';
import { FirstVisit, SendSeed } from './FirstVisit';
import { useWords } from './language';
import { DatesSheet, SoonCard } from './Dates';
import { GuideSheet } from './Guide';
import { GiftCard, GIFTS, GiveSheet } from './GestureSheets';
import { NoteSheet, readAloud } from './NoteSheet';
import { PlantStage } from './PlantStage';
import type { SceneInput, Splash, Touched } from './plant3d/scene';
import { PlaceSheet } from './PlaceSheet';
import { ReminderInvite, RemindersSheet } from './Reminders';
import { LetterSheet } from './LetterSheet';
import { CallSheet, FlowersSheet, ListenSheet, LogSheet, PeopleSheet, TalkSheet, VoiceNote, VoiceSheet } from './sheets';
import { StorySheet, TellSheet } from './StorySheets';
import { Opening } from './Splash';
import { StreakSheet, rewardsFor } from './Streak';
import { Icon } from './ui';
import { usePlantVoice } from './usePlantVoice';
import { usePush } from './usePush';

type Open = null | 'call' | 'log' | 'people' | 'flowers' | 'note' | 'voice' | 'listen' | 'talk' | 'tell' | 'letter' | 'give' | 'streak' | 'dates' | 'reminders' | 'place' | 'guide';

export function PlantScreen({ id }: { id: string }) {
  const { data: v, error, refresh } = useLive<PlantView>(`plants/${id}`);
  const [open, setOpen] = useState<Open>(null);
  const [story, setStory] = useState<string | null>(null);
  /** Who a call is for, and what to ask them. */
  const [calling, setCalling] = useState<{ id: string | null; ask: string }>({ id: null, ask: '' });
  const [giveTo, setGiveTo] = useState<string | null>(null);
  const [inviting, setInviting] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [calledId, setCalledId] = useState<string | null>(null);
  const setCalled = (who: string | null) => { setCalledId(who); pendingCall.set(id, who); };
  useEffect(() => setCalledId(pendingCall.get(id)), [id]);
  const [voiceTo, setVoiceTo] = useState<string | null>(null);
  // A voice note stays in view while it plays, though it stops being new.
  const [playing, setPlaying] = useState<string[]>([]);
  const [, redraw] = useState(0);
  const act = useAction();
  const { lang, t, tr, ask, time } = useWords();
  const push = usePush();
  // The plant stands clear of whatever it is saying, however long that is.
  const [heading, setHeading] = useState(205);
  const watching = useRef<ResizeObserver | null>(null);
  const bubble = useCallback((el: HTMLDivElement | null) => {
    watching.current?.disconnect();
    if (!el) return;
    watching.current = new ResizeObserver(() => setHeading(el.offsetTop + el.offsetHeight));
    watching.current.observe(el);
  }, []);
  const loudness = useRef<((level: number) => void) | null>(null);
  const voice = usePlantVoice(loudness);
  const [splash, setSplash] = useState<{ kind: Splash; n: number } | null>(null);
  const play = (kind: Splash) => setSplash((s) => ({ kind, n: (s?.n ?? 0) + 1 }));

  // Growth from the other phone gets the same moment as growth from this one.
  const seen = useRef<{ leaves: number; colours: number; flowers: number; best: number } | null>(null);
  useEffect(() => {
    if (!v) return;
    const now = {
      leaves: v.people.reduce((n, p) => n + p.leaves, 0),
      flowers: v.flowers.length,
      best: v.streak.earned,
      colours: v.flowers.reduce((n, f) => n + f.colours.length, 0),
    };
    const was = seen.current;
    seen.current = now;
    if (!was) return;
    const won = REWARDS.find((x) => x.at > was.best && x.at <= now.best);
    if (won) setTimeout(() => setToast(t('{rounds} in a row! You earned {reward}.', { rounds: tr(rounds(won.at, v.rhythm)), reward: lang === 'en' ? won.name.toLowerCase() : t(won.name) })), 1200);
    if (now.flowers > was.flowers) play('bud');
    else if (now.colours > was.colours) play('flower');
    else if (now.leaves > was.leaves) play('leaf');
  }, [v]);

  // The phone's own clock setting, so that others can see what time it is here.
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const clockIsOld = !!v && v.me.shareTime && v.me.timeZone !== zone;
  useEffect(() => {
    if (clockIsOld) void api(`plants/${id}/clock`, { timeZone: zone }).catch(() => {});
  }, [clockIsOld, id, zone]);

  // What the plant was saying no longer fits once its mood changes.
  const { stop } = voice;
  useEffect(() => stop, [v?.plant.say.id, stop]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  if (!v && !error) return <Opening>{t('Opening your plant')}</Opening>;
  if (!v)
    return (
      <main className="house"><div className="floor" style={{ paddingTop: 40 }}><div className="stack">
        {error && (
          <>
            <h1>{t(error.status === 404 ? 'This plant is not on this phone' : 'The plant could not load')}</h1>
            <p>{error.status === 404 ? t('If it is on another device of yours, go to Thulir here, tap “Bring my plants here” and use a code from that device.') : error.message}</p>
            <Link className="btn main" href="/">{t('Go to Thulir')}</Link>
          </>
        )}
      </div></div></main>
    );

  const name = (mid: string | null) => v.people.find((p) => p.id === mid)?.name ?? t('someone who was here');
  const others = v.people.filter((p) => p.id !== v.me.id && p.status !== 'left');
  const called = others.some((p) => p.id === calledId) ? calledId : null;
  const only = v.circle === 'pair' ? others[0] : undefined;
  const close = () => { setOpen(null); setStory(null); setInviting(null); };
  const call = (who: string | null = null, ask = '') => { setStory(null); setCalling({ id: who, ask }); setOpen('call'); };

  const log = (kind: Kind, withId: string) =>
    act.run(async () => {
      const r = await api<{ result: string; leaves: number }>(`plants/${id}/contact`, { kind, withId });
      setCalled(null);
      setOpen(null);
      await refresh();
      if (kind === 'attempt' && r.result === 'grew') {
        scrollTo({ top: 0 });
        play('water');
      }
      if (r.result === 'fuller') scrollTo({ top: 0 });
      setToast(
        r.result === 'fuller'
          ? t('Another talk today! Your flower is growing fuller.')
          : r.result === 'already'
          ? t(kind === 'attempt' ? 'Watered again. Trying counts every time.' : kind === 'voice' ? 'Another voice note today. The plant is happy.' : 'Today’s flower is as full as it can be. Keep talking!')
          : r.result === 'confirmed'
            ? t('Your colour is in the flower.')
            : kind === 'attempt'
              ? t('Watered. Trying counts.')
              : kind === 'voice'
                ? t('One new leaf.')
                : t('Three new leaves and a bud.'),
      );
    });
  const post = (path: string, body: object, done?: string) =>
    act.run(async () => {
      const r = await api<{ message?: string }>(`plants/${id}/${path}`, body);
      await refresh();
      if (done || r.message) setToast(done || tr(r.message!));
    });

  const sendVoice = (to: string | null) => { setVoiceTo(to); setOpen('voice'); };
  const newVoices = v.voices.filter((x) => x.isNew || playing.includes(x.id));
  const newStories = v.stories.filter((x) => x.isNew);
  const unheard = v.voices.filter((x) => x.isNew).length + newStories.length;
  const soon = v.dates.filter((d) => d.inDays <= (d.mine ? 0 : 7) && !skipped.has(`soon:${d.id}:${d.on}`));
  const request = v.requests[0];
  const confirm = v.toConfirm.find((e) => !skipped.has(e.id));
  const check = v.unchecked.find((e) => !skipped.has(`check:${e.id}`));
  const invitee = others.find((p) => p.status === 'invited');
  const used = v.notes.filter((n) => n.mine && n.status === 'used');
  const shared = v.notes.filter((n) => !n.mine);
  const waiting = v.notes.find((n) => n.mine && (n.status === 'follow_up' || n.status === 'suggested'));

  const near = others.find((p) => p.id === (newVoices[0]?.from ?? newStories[0]?.by) && p.clock !== null) ?? others.find((p) => p.clock !== null);
  const there = near ? timeThere(near.clock!, Date.now()) : null;
  const opened = v.stories.find((x) => x.id === story);
  const askPush = (push.state === 'off' || push.state === 'install') && !skipped.has('push') && v.flowers.length > 0;
  // Somebody has joined, and nothing has grown yet: say once what the three buttons are for.
  const newHere = !request && !v.sample && !v.flowers.length && others.some((p) => p.status === 'active') && !skipped.has(`welcome:${id}`);
  const say: { id: string; tongue: string; text: string; means: string | null } = newHere ? { id: 'welcome', tongue: lang, text: t(GREETING), means: null } : v.plant.say;
  // The Tamil lines come with a meaning, in the language this person reads.
  const means = say.id !== 'welcome' && say.tongue === 'ta' ? meaningOf(say.id, lang) : say.means;
  const quiet = !newHere && !request && !called && !confirm && !newVoices.length && !newStories.length && !used[0];

  return (
    <main className="house split plant-page" data-stage={v.plant.stage} data-light={there?.light} data-place={v.me.place}
      style={paint(hexOf(v.people.find((p) => p.id === v.me.id)?.colour ?? '')) as React.CSSProperties}>
      <section className="wall" data-testid="wall">
        <div className="wall-head">
          <h1>{v.sample ? tr(v.name) : v.name}</h1>
          <button className="round speak" onClick={() => voice.speak(say)} aria-label={t(voice.speaking ? 'Stop the plant' : 'Hear the plant')}><Icon name={voice.speaking ? 'stop' : 'sound'} /></button>
          <button className="round" onClick={() => setOpen('guide')} aria-label={t('How to use Thulir')}><Icon name="help" /></button>
          <button className="round" onClick={() => setOpen('people')} aria-label={t('People and settings')}><Icon name="people" /></button>
        </div>
        <div className="says" ref={bubble}>
          <p role="status" data-testid="words" data-mood={v.plant.mood}>
            <span lang={say.tongue} className="line">{say.text}</span>
            {means && <span className="means">{means}</span>}
          </p>
        </div>
        <LivePlant v={v} heading={heading} splash={splash} light={there?.light} loudness={loudness}
          onTouch={(t) => { if (t.kind === 'pot') voice.speak(say); else if (t.kind === 'charm') setStory(t.id); }} />
      </section>

      <section className="floor">
        <div className="stack">
          {error && <p className="error stale" role="alert"><Icon name="offline" /><span><strong>{t('Not up to date.')}</strong> {error.message}</span></p>}
          {voice.failed && <p className="error" role="alert">{t('The plant’s voice could not play. Check your connection and tap again.')}</p>}
          {there && !newHere && (
            <p className="there" data-testid="there"><strong>{t('{time} for {name}', { time: time(there.time), name: near!.name! })}</strong> <span>{t(there.good ? 'A good time to call.' : 'A voice note can wait for the morning.')}</span></p>
          )}

          {newHere && <FirstVisit onGuide={() => setOpen('guide')} onDone={() => { skipped.add(`welcome:${id}`); voice.stop(); redraw((n) => n + 1); }} />}

          {request && (
            <div className="paper" data-testid="request">
              <h2>{t('Is this {name}?', { name: request.invitedAs! })}</h2>
              <p>{t('Someone accepted the seed you sent to {name}. Check with them if you are not sure. They can see nothing until you say yes.', { name: request.invitedAs! })}{request.name !== request.invitedAs && ` ${t('They go by “{name}”.', { name: request.name! })}`}</p>
              <div className="row">
                <button className="btn main" disabled={act.busy} onClick={() => post(`people/${request.memberId}/answer`, { yes: true }, t('{name} has joined.', { name: request.name! }))}>{t('Yes, let them in')}</button>
                <button className="btn line" disabled={act.busy} onClick={() => post(`people/${request.memberId}/answer`, { yes: false }, t('They were not let in. Send a new link when you are ready.'))}>{t('No')}</button>
              </div>
            </div>
          )}

          {called && (
            <div className="paper" data-testid="called">
              <h2>{t('Did you get through to {name}?', { name: name(called) })}</h2>
              <button className="btn main" disabled={act.busy} onClick={() => log('conversation', called)}>{t('We talked')}</button>
              <div className="thirds">
                <button className="btn line" disabled={act.busy} onClick={() => log('attempt', called)}>{t('I tried')}</button>
                <button className="btn line" disabled={act.busy} onClick={() => log('meeting', called)}>{t('We met')}</button>
                <button className="btn line" onClick={() => setCalled(null)}>{t('Not now')}</button>
              </div>
            </div>
          )}

          {!called && confirm && (
            <div className="paper" data-testid="confirm">
              <h2>{t(confirm.kind === 'meeting' ? 'Did you and {name} meet?' : 'Did you and {name} talk?', { name: name(confirm.by) })}</h2>
              <p>{t('Say yes and your colour joins the flower.')}</p>
              <div className="row">
                <button className="btn main" disabled={act.busy} onClick={() => post(`events/${confirm.id}/confirm`, {}, t('Your colour is in the flower.'))}>{t('Yes, we did')}</button>
                <button className="btn line" onClick={() => { skipped.add(confirm.id); redraw((n) => n + 1); }}>{t('Not now')}</button>
              </div>
            </div>
          )}

          {!called && !confirm && !request && others.length > 0 && !(invitee && others.length === 1) && (
            <button className="btn line" onClick={() => setOpen('log')}>{t('We were in touch')}</button>
          )}

          {newVoices.map((x) => (
            <div className="paper" key={x.id} data-testid="voice">
              <h2>{t('{name} sent you a voice note', { name: name(x.from) })}</h2>
              <VoiceNote v={v} note={x} refresh={refresh} onPlay={() => setPlaying((p) => (p.includes(x.id) ? p : [...p, x.id]))} />
              <button className="btn line small" onClick={() => sendVoice(x.from)}>{t('Reply with your voice')}</button>
            </div>
          ))}

          {newStories.map((x) => (
            <div className="paper" key={x.id} data-testid="story">
              <h2>{t(x.kind === 'letter' ? '{name} shared an old letter' : '{name} told you a story', { name: name(x.by) })}</h2>
              <p className="storied"><span lang={x.language === 'Tamil' ? 'ta' : undefined}>{x.title}</span><span className="soft">{x.seconds ? `${t('{n} seconds', { n: x.seconds })}, ` : ''}{x.kind === 'letter' && x.writer ? t('{name}’s handwriting, in {language}', { name: v.sample ? tr(x.writer) : x.writer, language: tr(x.language) }) : t('in {language}', { language: tr(x.language) })}</span></p>
              <button className="btn main" onClick={() => setStory(x.id)}><Icon name={x.kind === 'letter' ? 'letter' : 'sound'} />{x.kind === 'letter' ? t('Open the letter') : t('Hear {name}', { name: name(x.by) })}</button>
            </div>
          ))}

          {v.gestures.map((x) => <GiftCard key={x.id} v={v} gift={x} onCall={call} refresh={refresh} />)}

          {!called && !confirm && check && (
            <Check key={check.id} who={name(check.about)} save={(b) => api(`plants/${id}/events/${check.id}/check`, b)}
              done={() => { skipped.add(`check:${check.id}`); redraw((n) => n + 1); }} />
          )}

          {v.branchReady && <p className="paper">{t('Your branch is ready for a new leaf. Only you can see this.')}</p>}

          {soon.map((d) => <SoonCard key={d.id} day={d} onCall={others.length ? () => call(d.about) : undefined} onSkip={() => { skipped.add(`soon:${d.id}:${d.on}`); redraw((n) => n + 1); }} />)}

          {used[0] && (
            <div className="paper" data-testid="next">
              <h3>{used[0].about ? t('Something to ask {name}', { name: name(used[0].about) }) : t('For next time')}</h3>
              <p className="ask">{ask(used[0].question ?? '')}</p>
              <button className="btn main" onClick={() => call(used[0]!.about, ask(used[0]!.question!))}><Icon name="call" />{t('Call {name}', { name: name(used[0].about) })}</button>
              <div className="row">
                <button className="btn line small" onClick={() => act.run(async () => setToast((await readAloud(used[0]!.id, ask(used[0]!.question!))) ?? ''))} disabled={act.busy}><Icon name="sound" />{t('Read aloud')}</button>
                <button className="btn line small" onClick={() => setOpen('note')}>{t('See your notes')}</button>
              </div>
            </div>
          )}
          {shared.map((n) => (
            <div className="paper" key={n.id}>
              <h3>{t('{name} shared a note', { name: name(n.by) })}</h3>
              <p>{n.transcript}</p>
              {n.question && <p><strong>{ask(n.question)}</strong></p>}
            </div>
          ))}

          {act.error && <p className="error" role="alert">{act.error}</p>}

          {invitee && !request ? (
            <SendSeed name={invitee.name ?? ''} onSend={() => { setInviting(invitee.id); setOpen('people'); }} />
          ) : quiet && others.length > 0 && (
            <div className="paper" data-testid="start">
              <h2>{only ? t('Say something to {name}', { name: only.name! }) : t('Say something to someone here')}</h2>
              <p>{t('It doesn’t have to be news. What you had for lunch is enough.')}</p>
              <button className="btn main" onClick={() => sendVoice(null)}><Icon name="mic" />{t('Send a voice note')}</button>
            </div>
          )}

          {askPush && !called && !confirm && !request && (
            <ReminderInvite push={push} onOpen={() => { skipped.add('push'); setOpen('reminders'); }} onSkip={() => { skipped.add('push'); redraw((n) => n + 1); }} />
          )}

          {v.sample && <p className="sample">{t('This is a sample family. You are real; Paatti, Appa and Meena are not.')}</p>}

          <nav className="tiles" aria-label={t('More')}>
            <button className="tile" onClick={() => { setGiveTo(null); setOpen('give'); }} disabled={!others.length}><strong>{t('Leave something')}</strong><span>{t('Thank you, sorry or a gift')}</span></button>
            <button className="tile" onClick={() => setOpen('note')} disabled={!others.length}><strong>{t(waiting ? 'Finish your note' : 'Note to yourself')}</strong><span>{t('What to ask next time')}</span></button>
            <button className="tile" onClick={() => setOpen('streak')} data-testid="streak">
              <strong>{v.streak.count ? t('{rounds} in a row', { rounds: tr(rounds(v.streak.count, v.rhythm)) }) : t('Start a streak')}</strong>
              <span>{v.streak.count && !v.streak.safe && !v.streak.held ? (v.streak.daysLeft ? t('{n} days left to talk', { n: v.streak.daysLeft + 1 }) : t('Ends tonight')) : t('Rewards')}</span>
            </button>
            <button className="tile" onClick={() => setOpen('dates')} data-testid="dates">
              <strong>{t('Special days')}</strong>
              <span>{v.dates[0] ? t('{name} next', { name: tr(v.dates[0].name) }) : t('Add a birthday')}</span>
            </button>
            <button className="tile" onClick={() => setOpen('reminders')}><strong>{t('Reminders')}</strong><span>{t(push.state === 'on' ? 'On for this phone' : 'Off for this phone')}</span></button>
            <button className="tile" onClick={() => { scrollTo({ top: 0 }); setOpen('place'); }}><strong>{t('Move the plant')}</strong><span>{t(PLACES[v.me.place].name)}</span></button>
          </nav>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <button className="link" onClick={() => setOpen('flowers')}>{t('All your flowers ({n})', { n: v.flowers.length })}</button>
            <Link className="link" href="/">{t('Your plants')}</Link>
          </div>

          {v.demo && (
            <section className="demo" aria-label={t('Demo time')} data-testid="demo">
              <div>
                <h3>{t('Demo time')}</h3>
                <p className="quiet">
                  {t("This plant's clock is moved by hand.")} {t('Days moved: {n}.', { n: v.demo.movedDays })} {t('Quiet days: {n}.', { n: v.demo.quietDays })}
                  {v.demo.frozen ? ` ${t('The clock is stopped.')}` : v.demo.held ? ` ${t('Water is holding the clock.')}` : ''}
                </p>
              </div>
              <div className="row">
                {([[1, '1 day later'], [2, '2 days later'], [7, '1 week later']] as const).map(([d, label]) => (
                  <button key={d} className="btn line small" disabled={act.busy} onClick={() => post('demo/time', { days: d })}>{t(label)}</button>
                ))}
                {(['asleep', 'faded', 'dry'] as const).map((s) => (
                  <button key={s} className="btn line small" disabled={act.busy} onClick={() => post('demo/time', { to: s })}>{t(`Until ${s}`)}</button>
                ))}
              </div>
              {v.sample && <button className="btn line small" disabled={act.busy} onClick={() => post('demo/talk', {})}>{t('Have two others talk')}</button>}
            </section>
          )}
        </div>
        <nav className="dock" aria-label={t('Stay in touch')}>
          <button onClick={() => setOpen('listen')}><Icon name="sound" size={28} />{t('Listen')}{unheard > 0 && <span className="count" aria-label={t('{n} new', { n: unheard })}>{unheard}</span>}</button>
          <button onClick={() => setOpen('talk')} disabled={!others.length}><Icon name="mic" size={28} />{t('Talk')}</button>
          <button className="call" onClick={() => call()} disabled={!others.length}><Icon name="call" size={28} />{t('Call')}</button>
        </nav>
      </section>

      {open === 'call' && <CallSheet people={others} start={calling.id} ask={calling.ask} onClose={close} onCalled={(mid) => { setCalled(mid); close(); scrollTo({ top: 0 }); }} onVoice={sendVoice} />}
      {open === 'listen' && <ListenSheet v={v} refresh={refresh} onStory={setStory} onTell={() => setOpen('tell')} onClose={close} />}
      {open === 'talk' && <TalkSheet people={others} waiting={!!waiting} onClose={close} onPick={(x) => { if (x === 'voice') return sendVoice(null); setGiveTo(null); setOpen(x); }} />}
      {open === 'guide' && <GuideSheet onClose={close} />}
      {open === 'tell' && <TellSheet v={v} people={others} onClose={close} refresh={refresh} onDone={(m) => { close(); setToast(m); scrollTo({ top: 0 }); }} />}
      {open === 'letter' && <LetterSheet v={v} people={others} onClose={close} refresh={refresh} onDone={(m) => { close(); setToast(m); scrollTo({ top: 0 }); }} />}
      {open === 'give' && <GiveSheet v={v} people={others} to={giveTo} onClose={close} refresh={refresh} onSent={(m, to) => { setToast(m); if (to) sendVoice(to); else close(); }} />}
      {open === 'voice' && <VoiceSheet v={v} people={others} to={voiceTo} onClose={close} refresh={refresh} onInvite={() => setOpen('people')}
        onSent={(r, who) => { close(); setToast(t(r.result === 'grew' ? 'Sent to {name}. One new leaf.' : 'Sent to {name}.', { name: who })); }} />}
      {open === 'log' && <LogSheet people={others} busy={act.busy} error={act.error} onClose={close} onLog={log} />}
      {open === 'people' && <PeopleSheet v={v} start={inviting} onClose={close} refresh={refresh} />}
      {open === 'flowers' && <FlowersSheet v={v} onClose={close} />}
      {open === 'note' && <NoteSheet v={v} people={others} start={waiting ?? null} onClose={close} refresh={refresh} />}
      {open === 'streak' && <StreakSheet v={v} onClose={close} />}
      {open === 'dates' && <DatesSheet v={v} onClose={close} refresh={refresh} />}
      {open === 'place' && <PlaceSheet v={v} onClose={close} refresh={refresh} />}
      {open === 'reminders' && <RemindersSheet v={v} push={push} onClose={close} refresh={refresh} />}
      {opened && <StorySheet key={opened.id} v={v} story={opened} refresh={refresh} onClose={() => setStory(null)}
        onAsk={(who, question) => call(who, question)} onReply={(who) => { setStory(null); sendVoice(who); }} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </main>
  );
}

function LivePlant({ v, heading, splash, light, loudness, onTouch }: {
  v: PlantView; heading: number; splash: { kind: Splash; n: number } | null; light?: SceneInput['light'];
  loudness: { current: ((level: number) => void) | null }; onTouch: (t: Touched) => void;
}) {
  const { t, tr, date } = useWords();
  const who = (id: string) => (id === v.me.id ? t('you') : (v.people.find((p) => p.id === id)?.name ?? t('someone who was here')));
  const start = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const open = v.flowers.filter((f) => f.open).length;
  const told = v.stories.filter((x) => x.kind !== 'letter');
  const letters = v.stories.length - told.length;
  const title =
    `${v.sample ? tr(v.name) : v.name}, ${t(v.plant.stage)}. ${t('{n} leaves', { n: v.people.reduce((s, p) => s + p.leaves, 0) })}, ` +
    `${t(open === 1 ? '{n} flower' : '{n} flowers', { n: open })}${v.plant.flowersShown ? '' : `, ${t('closed for now')}`}, ${t('{n} in bud', { n: v.flowers.length - open })}.` +
    (told.length ? ` ${t(told.length === 1 ? '{n} story hanging as fruit.' : '{n} stories hanging as fruit.', { n: told.length })}` : '') +
    (letters ? ` ${t(letters === 1 ? '{n} old letter tied to a branch.' : '{n} old letters tied to a branch.', { n: letters })}` : '');
  const describe = (x: Touched) => {
    if (x.kind === 'flower') {
      const f = v.flowers.find((y) => y.id === x.id);
      if (!f) return null;
      const [a, b] = f.with === v.me.id ? [f.with, f.by] : [f.by, f.with];
      return `${t(f.special ? '{a} and {b} met' : '{a} and {b} talked', { a: start(who(a)), b: who(b) })}, ${date(f.day)}`;
    }
    if (x.kind === 'gift') {
      const g = v.gestures.find((y) => y.id === x.id);
      return g ? t(GIFTS[g.kind].left, { name: start(who(g.from)) }) : null;
    }
    if (x.kind === 'thread') return x.id === v.me.id ? t('Your branch') : t("{name}'s branch", { name: start(who(x.id)) });
    return null;
  };
  return (
    <PlantStage
      title={title}
      describe={describe}
      splash={splash}
      onTouch={onTouch}
      loudness={loudness}
      light={light}
      heading={heading}
      place={v.me.place}
      rewards={rewardsFor(v.streak.earned)}
      charms={v.stories.map((x) => ({ id: x.id, memberId: x.by, kind: x.kind }))}
      gifts={v.gestures.map((x) => ({ id: x.id, kind: x.kind }))}
      stage={v.plant.stage}
      mood={v.plant.mood}
      flowersShown={v.plant.flowersShown}
      branches={v.people
        .filter((p) => p.status !== 'left' || p.leaves > 0)
        .map((p) => ({ memberId: p.id, colour: hexOf(p.colour), name: p.name, leaves: p.leaves }))}
      blooms={v.flowers.map((f) => ({
        id: f.id, memberId: f.by, special: f.special, open: f.open, more: f.more,
        colours: f.colours.map((mid) => hexOf(v.people.find((p) => p.id === mid)?.colour ?? '')),
      }))}
    />
  );
}

function Check({ who, save, done }: { who: string; save: (b: object) => Promise<unknown>; done: () => void }) {
  const { t } = useWords();
  const [step, setStep] = useState<'glad' | 'anyway'>('glad');
  const act = useAction();
  const answer = (b: object, next: () => void) => act.run(async () => { await save(b); next(); });
  return (
    <div className="paper" data-testid="check">
      <h2>{step === 'glad' ? t('Glad you talked to {name}?', { name: who }) : t('Would you have called today anyway?')}</h2>
      <p className="soft">{t('Only for you. Nobody in the plant sees your answer.')}</p>
      {act.error && <p className="error" role="alert">{act.error}</p>}
      <div className="row">
        {[true, false].map((yes) => (
          <button key={String(yes)} className="btn line" disabled={act.busy}
            onClick={() => step === 'glad' ? answer({ glad: yes }, () => setStep('anyway')) : answer({ wouldHave: yes }, done)}>
            {t(yes ? 'Yes' : 'No')}
          </button>
        ))}
      </div>
      <button className="link" onClick={done}>{t('Skip')}</button>
    </div>
  );
}
