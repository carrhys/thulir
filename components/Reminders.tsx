'use client';
import type { PlantView } from '@/lib/service';
import { api, useAction } from './client';
import type { usePush } from './usePush';
import { useWords } from './language';
import { Sheet } from './ui';

type Push = ReturnType<typeof usePush>;
const TRY = [['sad', 'Sad'], ['angry', 'Angry'], ['dramatic', 'Dramatic']] as const;

/** Shown once, until it is answered. */
export function ReminderInvite({ push, onOpen, onSkip }: { push: Push; onOpen: () => void; onSkip: () => void }) {
  const { t } = useWords();
  return (
    <div className="paper" data-testid="invite-push">
      <div className="with-face">
        <img src="/faces/hopeful.png" width="64" height="64" alt="" />
        <div>
          <h2>{t('May I send you messages?')}</h2>
          <p>{t('I’ll remind you of birthdays, and say hello when it’s been quiet. Once a day at most.')}</p>
        </div>
      </div>
      <div className="row">
        <button className="btn main" onClick={onOpen}>{t(push.state === 'install' ? 'Show me how' : 'Set up reminders')}</button>
        <button className="btn line" onClick={onSkip}>{t('No thanks')}</button>
      </div>
    </div>
  );
}

export function RemindersSheet({ v, push, onClose, refresh }: { v: PlantView; push: Push; onClose: () => void; refresh: () => Promise<void> }) {
  const act = useAction();
  const trying = useAction();
  return (
    <Sheet title="Reminders" onClose={onClose}>
      {push.state === 'checking' && <p role="status">Checking this phone</p>}
      {push.state === 'unsupported' && <p>This browser can’t receive notifications. On Android, open Thulir in Chrome. On a computer, use Chrome, Edge, Firefox or Safari.</p>}
      {push.state === 'install' && (
        <>
          <p>iPhones allow notifications only from apps on the home screen. It takes a moment:</p>
          <ol className="steps">
            <li>In Safari, tap Share.</li>
            <li>Choose Add to Home Screen.</li>
            <li>Open Thulir from its new icon and come back to Reminders.</li>
          </ol>
        </>
      )}
      {push.state === 'blocked' && <p>Notifications from Thulir are turned off on this phone. Allow them in your browser’s settings for this site, then open this page again.</p>}
      {push.state === 'off' && (
        <>
          <p>Special days arrive in the morning. Everything else comes between six and nine in the evening, once a day at most.</p>
          <button className="btn main" disabled={act.busy} onClick={() => act.run(push.turnOn)}>Turn on reminders</button>
        </>
      )}
      {push.state === 'on' && (
        <>
          <p className="sample" role="status">Reminders are on for this phone.</p>
          {v.me.drama && <div>
            <h3>See one now</h3>
            <div className="moods">
              {TRY.map(([step, name]) => (
                <button key={step} disabled={trying.busy} onClick={() => trying.run(() => api(`plants/${v.id}/mood`, { step }))}>
                  <img src={`/faces/${step}.png`} width="72" height="72" alt="" />
                  {name}
                </button>
              ))}
            </div>
            {trying.error && <p className="error" role="alert">{trying.error}</p>}
          </div>}
        </>
      )}
      <label className="choice toggle">
        <input type="checkbox" checked={v.me.names} disabled={act.busy}
          onChange={(e) => { const names = e.target.checked; void act.run(async () => { await api(`plants/${v.id}/prefs`, { names }); await refresh(); }); }} />
        <span>Show names on my locked phone<small>Off, a reminder says “A birthday is tomorrow”, and you open Thulir to see whose.</small></span>
      </label>
      {act.error && <p className="error" role="alert">{act.error}</p>}
      {push.state === 'on' && <button className="link" disabled={act.busy} onClick={() => act.run(push.turnOff)}>Turn off all notifications on this phone</button>}
    </Sheet>
  );
}
