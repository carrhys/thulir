'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PLACES } from '@/lib/places';
import { GREETING } from '@/lib/words/onboarding';
import { timeThere } from '@/lib/clock';
import { hexOf } from '@/lib/colours';
import type { Kind } from '@/lib/plant';
import type { PlantView } from '@/lib/service';
import { REWARDS, rounds } from '@/lib/streak';
import { api, pendingCall, skipped, useAction, useLive } from './client';
import { FirstVisit, SendSeed } from './FirstVisit';
import { useWords } from './language';
import { DatesSheet, SoonCard } from './Dates';
import { GiftCard, GIFTS, GiveSheet } from './GestureSheets';
import { NoteSheet, readAloud } from './NoteSheet';
import { PlantStage } from './PlantStage';
import type { SceneInput, Splash, Touched } from './plant3d/scene';
import { PlaceSheet } from './PlaceSheet';
import { ReminderInvite, RemindersSheet } from './Reminders';
import { CallSheet, FlowersSheet, ListenSheet, LogSheet, PeopleSheet, TalkSheet, VoiceNote, VoiceSheet } from './sheets';
import { StorySheet, TellSheet } from './StorySheets';
import { Opening } from './Splash';
import { StreakSheet, earned } from './Streak';
import { Icon } from './ui';
import { usePlantVoice } from './usePlantVoice';
import { usePush } from './usePush';

type Open = null | 'call' | 'log' | 'people' | 'flowers' | 'note' | 'voice' | 'listen' | 'talk' | 'tell' | 'give' | 'streak' | 'dates' | 'reminders' | 'place';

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
  const { lang, t } = useWords();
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
      best: v.streak.best,
      colours: v.flowers.reduce((n, f) => n + f.colours.length, 0),
    };
    const was = seen.current;
    seen.current = now;
    if (!was) return;
    const won = REWARDS.find((x) => x.at > was.best && x.at <= now.best);
    if (won) setTimeout(() => setToast(`${rounds(won.at, v.rhythm)} in a row! You earned ${won.name.toLowerCase()}.`), 1200);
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
            <h1>{error.status === 404 ? 'This plant is not on this phone' : 'The plant could not load'}</h1>
            <p>{error.status === 404 ? 'A plant opens only on the phone that accepted its seed. Ask for a new link to use this one.' : error.message}</p>
            <Link className="btn main" href="/">Go to Thulir</Link>
          </>
        )}
      </div></div></main>
    );

  const name = (mid: string | null) => v.people.find((p) => p.id === mid)?.name ?? 'someone who was here';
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
      setToast(
        r.result === 'already'
          ? 'Already counted today. Come back tomorrow for more.'
          : r.result === 'confirmed'
            ? 'Your colour is in the flower.'
            : kind === 'attempt'
              ? 'Watered. Trying counts.'
              : kind === 'voice'
                ? 'One new leaf.'
                : 'Three new leaves and a bud.',
      );
    });
  const post = (path: string, body: object, done?: string) =>
    act.run(async () => {
      const r = await api<{ message?: string }>(`plants/${id}/${path}`, body);
      await refresh();
      if (done || r.message) setToast(done || r.message!);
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
  const quiet = !newHere && !request && !called && !confirm && !newVoices.length && !newStories.length && !used[0];

  return (
    <main className="house split plant-page" data-stage={v.plant.stage} data-light={there?.light} data-place={v.me.place}>
      <section className="wall" data-testid="wall">
        <div className="wall-head">
          <h1>{v.name}</h1>
          <button className="round" onClick={() => setOpen('people')} aria-label="People and settings"><Icon name="people" /></button>
        </div>
        <div className="says" ref={bubble}>
          <p role="status" data-testid="words" data-mood={v.plant.mood}>
            <span lang={say.tongue} className="line">{say.text}</span>
            {say.means && <span className="means">{say.means}</span>}
          </p>
          <button className="round" onClick={() => voice.speak(say)} aria-label={voice.speaking ? 'Stop the plant' : 'Hear the plant'}><Icon name={voice.speaking ? 'stop' : 'sound'} /></button>
        </div>
        <LivePlant v={v} heading={heading} splash={splash} light={there?.light} loudness={loudness}
          onTouch={(t) => { if (t.kind === 'pot') voice.speak(say); else if (t.kind === 'charm') setStory(t.id); }} />
      </section>

      <section className="floor">
        <div className="stack">
          {error && <p className="error" role="alert">Not up to date. {error.message}</p>}
          {voice.failed && <p className="error" role="alert">The plant’s voice could not play. Check your connection and tap again.</p>}
          {there && !newHere && (
            <p className="there" data-testid="there"><Icon name="clock" /><span>It’s <strong>{there.time}</strong> for {near!.name}. {there.good ? 'A good time to call.' : 'A voice note can wait for the morning.'}</span></p>
          )}

          {newHere && <FirstVisit onDone={() => { skipped.add(`welcome:${id}`); voice.stop(); redraw((n) => n + 1); }} />}

          {request && (
            <div className="paper" data-testid="request">
              <h2>Is this {request.invitedAs}?</h2>
              <p>Someone accepted the seed you sent to {request.invitedAs}{request.name !== request.invitedAs && <> and goes by “{request.name}”</>}. Check with them if you are not sure. They can see nothing until you say yes.</p>
              <div className="row">
                <button className="btn main" disabled={act.busy} onClick={() => post(`people/${request.memberId}/answer`, { yes: true }, `${request.name} has joined.`)}>Yes, let them in</button>
                <button className="btn line" disabled={act.busy} onClick={() => post(`people/${request.memberId}/answer`, { yes: false }, 'They were not let in. Send a new link when you are ready.')}>No</button>
              </div>
            </div>
          )}

          {called && (
            <div className="paper" data-testid="called">
              <h2>Did you get through to {name(called)}?</h2>
              <button className="btn main" disabled={act.busy} onClick={() => log('conversation', called)}>We talked</button>
              <div className="thirds">
                <button className="btn line" disabled={act.busy} onClick={() => log('attempt', called)}>I tried</button>
                <button className="btn line" disabled={act.busy} onClick={() => log('meeting', called)}>We met</button>
                <button className="btn line" onClick={() => setCalled(null)}>Not now</button>
              </div>
            </div>
          )}

          {!called && confirm && (
            <div className="paper" data-testid="confirm">
              <h2>{confirm.kind === 'meeting' ? `Did you and ${name(confirm.by)} meet?` : `Did you and ${name(confirm.by)} talk?`}</h2>
              <p>Say yes and your colour joins the flower.</p>
              <div className="row">
                <button className="btn main" disabled={act.busy} onClick={() => post(`events/${confirm.id}/confirm`, {}, 'Your colour is in the flower.')}>Yes, we did</button>
                <button className="btn line" onClick={() => { skipped.add(confirm.id); redraw((n) => n + 1); }}>Not now</button>
              </div>
            </div>
          )}

          {!called && !confirm && !request && others.length > 0 && !(invitee && others.length === 1) && (
            <button className="btn line" onClick={() => setOpen('log')}>We were in touch</button>
          )}

          {newVoices.map((x) => (
            <div className="paper" key={x.id} data-testid="voice">
              <h2>{name(x.from)} sent you a voice note</h2>
              <VoiceNote v={v} note={x} refresh={refresh} onPlay={() => setPlaying((p) => (p.includes(x.id) ? p : [...p, x.id]))} />
              <button className="btn line small" onClick={() => sendVoice(x.from)}>Reply with your voice</button>
            </div>
          ))}

          {newStories.map((x) => (
            <div className="paper" key={x.id} data-testid="story">
              <h2>{name(x.by)} told you a story</h2>
              <p className="storied"><span lang={x.language === 'Tamil' ? 'ta' : undefined}>{x.title}</span><span className="soft">{x.seconds ? `${x.seconds} seconds, ` : ''}in {x.language}</span></p>
              <button className="btn main" onClick={() => setStory(x.id)}><Icon name="sound" />Hear {name(x.by)}</button>
            </div>
          ))}

          {v.gestures.map((x) => <GiftCard key={x.id} v={v} gift={x} onCall={call} refresh={refresh} />)}

          {!called && !confirm && check && (
            <Check key={check.id} who={name(check.about)} save={(b) => api(`plants/${id}/events/${check.id}/check`, b)}
              done={() => { skipped.add(`check:${check.id}`); redraw((n) => n + 1); }} />
          )}

          {v.branchReady && <p className="paper">Your branch is ready for a new leaf. Only you can see this.</p>}

          {soon.map((d) => <SoonCard key={d.id} day={d} onCall={others.length ? () => call(d.about) : undefined} onSkip={() => { skipped.add(`soon:${d.id}:${d.on}`); redraw((n) => n + 1); }} />)}

          {used[0] && (
            <div className="paper" data-testid="next">
              <h3>{used[0].about ? `Something to ask ${name(used[0].about)}` : 'For next time'}</h3>
              <p className="ask">{used[0].question}</p>
              <button className="btn main" onClick={() => call(used[0]!.about, used[0]!.question!)}><Icon name="call" />Call {name(used[0].about)}</button>
              <div className="row">
                <button className="btn line small" onClick={() => act.run(async () => setToast((await readAloud(used[0]!.id, used[0]!.question!)) ?? ''))} disabled={act.busy}><Icon name="sound" />Read aloud</button>
                <button className="btn line small" onClick={() => setOpen('note')}>See your notes</button>
              </div>
            </div>
          )}
          {shared.map((n) => (
            <div className="paper" key={n.id}>
              <h3>{name(n.by)} shared a note</h3>
              <p>{n.transcript}</p>
              {n.question && <p><strong>{n.question}</strong></p>}
            </div>
          ))}

          {act.error && <p className="error" role="alert">{act.error}</p>}

          {invitee && !request ? (
            <SendSeed name={invitee.name ?? ''} onSend={() => { setInviting(invitee.id); setOpen('people'); }} />
          ) : quiet && others.length > 0 && (
            <div className="paper" data-testid="start">
              <h2>{only ? `Say something to ${only.name}` : 'Say something to someone here'}</h2>
              <p>It doesn’t have to be news. What you had for lunch is enough.</p>
              <button className="btn main" onClick={() => sendVoice(null)}><Icon name="mic" />Send a voice note</button>
            </div>
          )}

          {askPush && !called && !confirm && !request && (
            <ReminderInvite push={push} onOpen={() => { skipped.add('push'); setOpen('reminders'); }} onSkip={() => { skipped.add('push'); redraw((n) => n + 1); }} />
          )}

          {v.sample && <p className="sample">This is a sample family. You are real; Paatti, Appa and Meena are not.</p>}

          <nav className="tiles" aria-label="More">
            <button className="tile" onClick={() => { setGiveTo(null); setOpen('give'); }} disabled={!others.length}><strong>Leave something</strong><span>Thank you, sorry or a gift</span></button>
            <button className="tile" onClick={() => setOpen('note')} disabled={!others.length}><strong>{waiting ? 'Finish your note' : 'Note to yourself'}</strong><span>What to ask next time</span></button>
            <button className="tile" onClick={() => setOpen('streak')} data-testid="streak">
              <strong>{v.streak.count ? `${rounds(v.streak.count, v.rhythm)} in a row` : 'Start a streak'}</strong>
              <span>{v.streak.count && !v.streak.safe && !v.streak.held ? (v.streak.daysLeft ? `${v.streak.daysLeft + 1} days left to talk` : 'Ends tonight') : 'Rewards'}</span>
            </button>
            <button className="tile" onClick={() => setOpen('dates')} data-testid="dates">
              <strong>Special days</strong>
              <span>{v.dates[0] ? `${v.dates[0].name} next` : 'Add a birthday'}</span>
            </button>
            <button className="tile" onClick={() => setOpen('reminders')}><strong>Reminders</strong><span>{push.state === 'on' ? 'On for this phone' : 'Off for this phone'}</span></button>
            <button className="tile" onClick={() => { scrollTo({ top: 0 }); setOpen('place'); }}><strong>Move the plant</strong><span>{PLACES[v.me.place].name}</span></button>
          </nav>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <button className="link" onClick={() => setOpen('flowers')}>All your flowers ({v.flowers.length})</button>
            <Link className="link" href="/">Your plants</Link>
          </div>

          {v.demo && (
            <section className="demo" aria-label="Demo time" data-testid="demo">
              <div>
                <h3>Demo time</h3>
                <p className="quiet">
                  This plant's clock is moved by hand{v.demo.movedDays ? `, ${v.demo.movedDays} ${v.demo.movedDays === 1 ? 'day' : 'days'} so far` : ''}. Quiet for {v.demo.quietDays} {v.demo.quietDays === 1 ? 'day' : 'days'}
                  {v.demo.frozen ? '; the clock is stopped' : v.demo.held ? '; water is holding the clock' : ''}.
                </p>
              </div>
              <div className="row">
                {([[1, '1 day later'], [2, '2 days later'], [7, '1 week later']] as const).map(([d, t]) => (
                  <button key={d} className="btn line small" disabled={act.busy} onClick={() => post('demo/time', { days: d })}>{t}</button>
                ))}
                {(['asleep', 'faded', 'dry'] as const).map((s) => (
                  <button key={s} className="btn line small" disabled={act.busy} onClick={() => post('demo/time', { to: s })}>Until {s}</button>
                ))}
              </div>
              {v.sample && <button className="btn line small" disabled={act.busy} onClick={() => post('demo/talk', {})}>Have two others talk</button>}
            </section>
          )}
        </div>
        <nav className="dock" aria-label="Stay in touch">
          <button onClick={() => setOpen('listen')}><Icon name="sound" size={28} />Listen{unheard > 0 && <span className="count" aria-label={`${unheard} new`}>{unheard}</span>}</button>
          <button onClick={() => setOpen('talk')} disabled={!others.length}><Icon name="mic" size={28} />Talk</button>
          <button className="call" onClick={() => call()} disabled={!others.length}><Icon name="call" size={28} />Call</button>
        </nav>
      </section>

      {open === 'call' && <CallSheet people={others} start={calling.id} ask={calling.ask} onClose={close} onCalled={(mid) => { setCalled(mid); close(); scrollTo({ top: 0 }); }} onVoice={sendVoice} />}
      {open === 'listen' && <ListenSheet v={v} refresh={refresh} onStory={setStory} onTell={() => setOpen('tell')} onClose={close} />}
      {open === 'talk' && <TalkSheet people={others} waiting={!!waiting} onClose={close} onPick={(x) => { if (x === 'voice') return sendVoice(null); setGiveTo(null); setOpen(x); }} />}
      {open === 'tell' && <TellSheet v={v} people={others} onClose={close} refresh={refresh} onDone={(m) => { close(); setToast(m); scrollTo({ top: 0 }); }} />}
      {open === 'give' && <GiveSheet v={v} people={others} to={giveTo} onClose={close} refresh={refresh} onSent={(m, to) => { setToast(m); if (to) sendVoice(to); else close(); }} />}
      {open === 'voice' && <VoiceSheet v={v} people={others} to={voiceTo} onClose={close} refresh={refresh} onInvite={() => setOpen('people')}
        onSent={(r, who) => { close(); setToast(r.result === 'grew' ? `Sent to ${who}. One new leaf.` : `Sent to ${who}.`); }} />}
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
  const who = (id: string) => (id === v.me.id ? 'you' : (v.people.find((p) => p.id === id)?.name ?? 'someone who was here'));
  const start = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const open = v.flowers.filter((f) => f.open).length;
  const title =
    `${v.name}, ${v.plant.stage}. ${v.people.reduce((s, p) => s + p.leaves, 0)} leaves, ` +
    `${open} ${open === 1 ? 'flower' : 'flowers'}${v.plant.flowersShown ? '' : ', closed for now'}, ${v.flowers.length - open} in bud.` +
    (v.stories.length ? ` ${v.stories.length} ${v.stories.length === 1 ? 'story' : 'stories'} hanging as fruit.` : '');
  const describe = (t: Touched) => {
    if (t.kind === 'flower') {
      const f = v.flowers.find((x) => x.id === t.id);
      if (!f) return null;
      const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${f.day}T00:00:00Z`));
      const [a, b] = f.with === v.me.id ? [f.with, f.by] : [f.by, f.with];
      return `${start(who(a))} and ${who(b)} ${f.special ? 'met' : 'talked'}, ${day}`;
    }
    if (t.kind === 'gift') {
      const g = v.gestures.find((x) => x.id === t.id);
      return g ? `${start(who(g.from))} ${GIFTS[g.kind].left}` : null;
    }
    if (t.kind === 'thread') return t.id === v.me.id ? 'Your branch' : `${start(who(t.id))}'s branch`;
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
      rewards={earned(v.streak.best)}
      charms={v.stories.map((x) => ({ id: x.id, memberId: x.by }))}
      gifts={v.gestures.map((x) => ({ id: x.id, kind: x.kind }))}
      stage={v.plant.stage}
      mood={v.plant.mood}
      flowersShown={v.plant.flowersShown}
      branches={v.people
        .filter((p) => p.status !== 'left' || p.leaves > 0)
        .map((p) => ({ memberId: p.id, colour: hexOf(p.colour), name: p.name, leaves: p.leaves }))}
      blooms={v.flowers.map((f) => ({
        id: f.id, memberId: f.by, special: f.special, open: f.open,
        colours: f.colours.map((mid) => hexOf(v.people.find((p) => p.id === mid)?.colour ?? '')),
      }))}
    />
  );
}

function Check({ who, save, done }: { who: string; save: (b: object) => Promise<unknown>; done: () => void }) {
  const [step, setStep] = useState<'glad' | 'anyway'>('glad');
  const act = useAction();
  const answer = (b: object, next: () => void) => act.run(async () => { await save(b); next(); });
  return (
    <div className="paper" data-testid="check">
      <h2>{step === 'glad' ? `Glad you talked to ${who}?` : 'Would you have called today anyway?'}</h2>
      <p className="soft">Only for you. Nobody in the plant sees your answer.</p>
      {act.error && <p className="error" role="alert">{act.error}</p>}
      <div className="row">
        {[true, false].map((yes) => (
          <button key={String(yes)} className="btn line" disabled={act.busy}
            onClick={() => step === 'glad' ? answer({ glad: yes }, () => setStep('anyway')) : answer({ wouldHave: yes }, done)}>
            {yes ? 'Yes' : 'No'}
          </button>
        ))}
      </div>
      <button className="link" onClick={done}>Skip</button>
    </div>
  );
}
