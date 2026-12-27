'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { hexOf } from '@/lib/colours';
import type { Kind } from '@/lib/plant';
import type { PlantView } from '@/lib/service';
import { api, skipped, useAction, useLive } from './client';
import { PlantStage } from './PlantStage';
import type { Splash, Touched } from './plant3d/scene';
import { CallSheet, FlowersSheet, LogSheet, PeopleSheet, VoiceNote, VoiceSheet } from './sheets';
import { NoteSheet, readAloud } from './NoteSheet';
import { Icon } from './ui';

/** The plant is only ever cheerful, hopeful or sleepy. It never blames anyone. */
function plantWords(v: PlantView): string {
  const p = v.plant;
  if (p.stage === 'dry') return 'Resting deeply. Your flowers are safe, and one conversation wakes me.';
  if (p.stage === 'faded') return 'Still dozing. One conversation wakes me.';
  if (p.stage === 'asleep') return 'Fast asleep. One conversation wakes me.';
  if (!p.flowersShown && v.flowers.length > 1) return 'Awake again! Talk on another day and the flowers will open too.';
  if (p.nudge) return v.circle === 'pair' ? `A good day to say hello to ${other(v)?.name ?? 'someone'}?` : 'A good day to say hello to someone here?';
  const last = v.flowers.at(-1);
  if (!last) return 'Freshly planted. Your first conversation brings the first bud.';
  if (!last.open) return 'There is a new bud. It will open soon.';
  return 'Happy in the morning light.';
}
const other = (v: PlantView) => v.people.find((p) => p.id !== v.me.id && p.status !== 'left');

type Open = null | 'call' | 'log' | 'people' | 'flowers' | 'note' | 'voice';

export function PlantScreen({ id }: { id: string }) {
  const { data: v, error, refresh } = useLive<PlantView>(`plants/${id}`);
  const [open, setOpen] = useState<Open>(null);
  const [toast, setToast] = useState('');
  const [called, setCalled] = useState<string | null>(null);
  const [voiceTo, setVoiceTo] = useState<string | null>(null);
  // A voice note stays in view while it plays, though it stops being new.
  const [playing, setPlaying] = useState<string[]>([]);
  const [, redraw] = useState(0);
  const act = useAction();
  const [splash, setSplash] = useState<{ kind: Splash; n: number } | null>(null);
  const play = (kind: Splash) => setSplash((s) => ({ kind, n: (s?.n ?? 0) + 1 }));

  // Growth from the other phone gets the same moment as growth from this one.
  const seen = useRef<{ leaves: number; colours: number; flowers: number } | null>(null);
  useEffect(() => {
    if (!v) return;
    const now = {
      leaves: v.people.reduce((n, p) => n + p.leaves, 0),
      flowers: v.flowers.length,
      colours: v.flowers.reduce((n, f) => n + f.colours.length, 0),
    };
    const was = seen.current;
    seen.current = now;
    if (!was) return;
    if (now.flowers > was.flowers) play('bud');
    else if (now.colours > was.colours) play('flower');
    else if (now.leaves > was.leaves) play('leaf');
  }, [v]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  if (!v)
    return (
      <main className="house"><div className="floor" style={{ paddingTop: 40 }}><div className="stack">
        {error ? (
          <>
            <h1>{error.status === 404 ? 'This plant is not on this phone' : 'The plant could not load'}</h1>
            <p>{error.status === 404 ? 'A plant opens only on the phone that accepted its seed. Ask for a new link to use this one.' : error.message}</p>
            <Link className="btn main" href="/">Go to Thulir</Link>
          </>
        ) : <p role="status">Opening your plant</p>}
      </div></div></main>
    );

  const name = (mid: string | null) => v.people.find((p) => p.id === mid)?.name ?? 'someone who was here';
  const others = v.people.filter((p) => p.id !== v.me.id && p.status !== 'left');
  const only = v.circle === 'pair' ? others[0] : undefined;
  const close = () => setOpen(null);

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
  const request = v.requests[0];
  const confirm = v.toConfirm.find((e) => !skipped.has(e.id));
  const check = v.unchecked.find((e) => !skipped.has(`check:${e.id}`));
  const invitee = others.find((p) => p.status === 'invited');
  const used = v.notes.filter((n) => n.mine && n.status === 'used');
  const shared = v.notes.filter((n) => !n.mine);
  const waiting = v.notes.find((n) => n.mine && (n.status === 'follow_up' || n.status === 'suggested'));

  return (
    <main className="house split" data-stage={v.plant.stage}>
      <section className="wall" data-testid="wall">
        <div className="wall-head">
          <div>
            <h1>{v.name}</h1>
            <p role="status" data-testid="words">{plantWords(v)}</p>
          </div>
          <button className="round" onClick={() => setOpen('people')} aria-label="People and settings"><Icon name="people" /></button>
        </div>
        <LivePlant v={v} splash={splash} />
      </section>

      <section className="floor">
        <div className="stack">
          {v.sample && <p className="sample">This is a sample family. You are real; Amma, Appa and Meena are not.</p>}
          {error && <p className="error" role="alert">Not up to date. {error.message}</p>}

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

          {newVoices.map((x) => (
            <div className="paper" key={x.id} data-testid="voice">
              <h2>{name(x.from)} sent you a voice note</h2>
              <VoiceNote v={v} note={x} refresh={refresh} onPlay={() => setPlaying((p) => (p.includes(x.id) ? p : [...p, x.id]))} />
              <button className="btn line small" onClick={() => sendVoice(x.from)}>Reply with your voice</button>
            </div>
          ))}

          {called && (
            <div className="paper" data-testid="called">
              <h2>Did you get through to {name(called)}?</h2>
              <div className="row">
                <button className="btn main" disabled={act.busy} onClick={() => log('conversation', called)}>We talked</button>
                <button className="btn line" disabled={act.busy} onClick={() => log('attempt', called)}>No answer</button>
              </div>
              <button className="link" onClick={() => setCalled(null)}>Not yet</button>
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

          {!called && !confirm && check && (
            <Check key={check.id} who={name(check.about)} save={(b) => api(`plants/${id}/events/${check.id}/check`, b)}
              done={() => { skipped.add(`check:${check.id}`); redraw((n) => n + 1); }} />
          )}

          {v.branchReady && <p className="paper">Your branch is ready for a new leaf. Only you can see this.</p>}

          {used[0] && (
            <div className="paper" data-testid="next">
              <h3>For next time</h3>
              <p className="ask">{used[0].question}</p>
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

          <button className="btn main" onClick={() => setOpen('call')} disabled={!others.length}>{only ? `Call or message ${only.name}` : 'Call or message someone'}</button>
          <button className="btn line" onClick={() => sendVoice(null)} disabled={!others.length}>Send a voice note</button>
          <button className="btn line" onClick={() => setOpen('log')} disabled={!others.length}>We were in touch</button>
          <button className="btn line" onClick={() => setOpen('note')} disabled={!others.length}>{waiting ? 'Finish your note' : 'Leave yourself a note'}</button>
          {invitee && !request && (
            <button className="btn line" onClick={() => setOpen('people')}>Send {invitee.name} the seed</button>
          )}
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
      </section>

      {open === 'call' && <CallSheet people={others} onClose={close} onCalled={(mid) => { setCalled(mid); close(); }} onVoice={sendVoice} />}
      {open === 'voice' && <VoiceSheet v={v} people={others} to={voiceTo} onClose={close} refresh={refresh} onInvite={() => setOpen('people')}
        onSent={(r, who) => { close(); setToast(r.result === 'grew' ? `Sent to ${who}. One new leaf.` : `Sent to ${who}.`); }} />}
      {open === 'log' && <LogSheet people={others} busy={act.busy} error={act.error} onClose={close} onLog={log} />}
      {open === 'people' && <PeopleSheet v={v} onClose={close} refresh={refresh} />}
      {open === 'flowers' && <FlowersSheet v={v} onClose={close} />}
      {open === 'note' && <NoteSheet v={v} people={others} start={waiting ?? null} onClose={close} refresh={refresh} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </main>
  );
}

function LivePlant({ v, splash }: { v: PlantView; splash: { kind: Splash; n: number } | null }) {
  const who = (id: string) => (id === v.me.id ? 'you' : (v.people.find((p) => p.id === id)?.name ?? 'someone who was here'));
  const start = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const open = v.flowers.filter((f) => f.open).length;
  const title =
    `${v.name}, ${v.plant.stage}. ${v.people.reduce((s, p) => s + p.leaves, 0)} leaves, ` +
    `${open} ${open === 1 ? 'flower' : 'flowers'}${v.plant.flowersShown ? '' : ', closed for now'}, ${v.flowers.length - open} in bud.`;
  const describe = (t: Touched) => {
    if (t.kind === 'flower') {
      const f = v.flowers.find((x) => x.id === t.id);
      if (!f) return null;
      const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${f.day}T00:00:00Z`));
      const [a, b] = f.with === v.me.id ? [f.with, f.by] : [f.by, f.with];
      return `${start(who(a))} and ${who(b)} ${f.special ? 'met' : 'talked'}, ${day}`;
    }
    if (t.kind === 'thread') return t.id === v.me.id ? 'Your branch' : `${start(who(t.id))}'s branch`;
    return null;
  };
  return (
    <PlantStage
      title={title}
      describe={describe}
      splash={splash}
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
