'use client';
import { useEffect, useRef, useState } from 'react';
import { api, useAction, useLive } from './client';
import { useWords } from './language';
import { Rich } from './Rich';
import { Sheet, SureButton } from './ui';
import { renewPush } from './usePush';

interface Named { id: string; name: string; sample: boolean }

/** On the device that has the plants: a code to type on the other one. */
export function ShowCodeSheet({ onClose }: { onClose: () => void }) {
  const { t } = useWords();
  const act = useAction();
  const { data: link, refresh } = useLive<{ browsers: number }>('link');
  const [code, setCode] = useState<{ digits: string; until: number; browsers: number } | null>(null);
  const [now, setNow] = useState(Date.now);
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    if (!code) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [code]);

  const show = () => act.run(async () => {
    const { browsers } = await api<{ browsers: number }>('link');
    const made = await api<{ code: string; seconds: number }>('link', {});
    setNow(Date.now());
    setClosed(false);
    setCode({ digits: made.code, until: Date.now() + made.seconds * 1000, browsers });
  });
  const closeOthers = () => act.run(async () => {
    await api('link/close', {});
    await renewPush().catch(() => {}); // Opening a plant does this too.
    setCode(null);
    setClosed(true);
    await refresh();
  });

  const used = !!code && !!link && link.browsers > code.browsers;
  const left = code ? Math.floor((code.until - now) / 60_000) : 0;
  const over = !!code && !used && now >= code.until;
  const groups = code?.digits.match(/.{4}/g) ?? [];
  return (
    <Sheet title={t('Open on another device')} onClose={onClose}>
      {used ? (
        <p className="sample" role="status">{t('Done. Your plants are open on the other device too.')}</p>
      ) : (
        <>
          <p>{t('Your plants can open on your computer or a second phone too, as you.')}</p>
          <ol className="steps">
            <li><Rich>{t('On the other device, open **{site}**.', { site: location.host })}</Rich></li>
            <li><Rich>{t('Tap **Bring my plants here**.')}</Rich></li>
            <li>{t('Type the code from this screen.')}</li>
          </ol>
          {code && !over && (
            <div className="code" role="group" aria-label={t('Your code')}>
              <p className="digits" data-testid="code">{groups.map((g, i) => <span key={i}>{g}</span>)}</p>
              <p className="soft">{left ? t('It works once, for {n} more minutes.', { n: left }) : t('It works once, for less than a minute more.')}</p>
            </div>
          )}
          {over && <p role="status">{t('This code has run out.')}</p>}
          <p>{t('Use it only on your own devices. Whoever types it can open your plants as you.')}</p>
          {(!code || over) && <button className="btn main" disabled={act.busy} onClick={show}>{t(over ? 'Show a new code' : 'Show the code')}</button>}
        </>
      )}
      {act.error && <p className="error" role="alert">{act.error}</p>}
      {closed && <p className="sample" role="status">{t('Closed. Your plants now open only here.')}</p>}
      {!!link && link.browsers > 1 && (
        <section>
          <p>{t('Your plants are open in {n} browsers, counting this one.', { n: link.browsers })}</p>
          <SureButton label={t('Close them everywhere else')} question={t('All your plants stay here. To open them there again, you would need a new code.')}
            yes={t('Close the others')} busy={act.busy} onYes={closeOthers} />
        </section>
      )}
    </Sheet>
  );
}

/** On the device the plants are coming to. What the code opens is shown before anything is joined. */
export function EnterCodeSheet({ onClose, onDone }: { onClose: () => void; onDone: () => Promise<void> }) {
  const { t, tr } = useWords();
  const act = useAction();
  const [code, setCode] = useState('');
  const [found, setFound] = useState<{ plants: Named[]; here: Named[] } | null>(null);
  const [done, setDone] = useState(false);
  const top = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (found) top.current?.focus(); }, [found, done]);

  const title = t(done ? 'Your plants are here' : found ? 'Are these your plants?' : 'Bring my plants here');
  const list = found && <ul className="garland">{found.plants.map((p) => <li key={p.id}><strong className="grow">{p.sample ? tr(p.name) : p.name}</strong></li>)}</ul>;
  return (
    <Sheet title={title} onClose={onClose}>
      {done ? (
        <>
          <p ref={top} tabIndex={-1} role="status">{t('Phone numbers and other contact details stay on the device where you saved them. Add them here again when you want to call.')}</p>
          <button className="btn main" onClick={onClose}>{t('See your plants')}</button>
        </>
      ) : found ? (
        <>
          {list}
          {!!found.here.length && <p><strong>{t('The plants already in this browser will open on that device too. Go on only if it is yours.')}</strong></p>}
          <p ref={top} tabIndex={-1}>{t('On a shared computer, anyone who uses this browser can open them.')}</p>
          {act.error && <p className="error" role="alert">{act.error}</p>}
          <button className="btn main" disabled={act.busy} onClick={() => act.run(async () => { await api('link/use', { code }); setDone(true); await onDone(); })}>{t('Open them here')}</button>
          <button className="btn line" disabled={act.busy} onClick={() => { setFound(null); act.setError(''); }}>{t('Back')}</button>
        </>
      ) : (
        <form className="sheet" onSubmit={(e) => { e.preventDefault(); void act.run(async () => setFound(await api('link/check', { code }))); }}>
          <p><Rich>{t('On the device that has your plants, open Thulir, tap **Open on another device** and show the code.')}</Rich></p>
          <label className="field"><span>{t('The 12 numbers')}</span>
            <input type="text" className="digits" inputMode="numeric" autoComplete="off" required maxLength={24} placeholder="0000 0000 0000" value={code} onChange={(e) => setCode(e.target.value)} /></label>
          {act.error && <p className="error" role="alert">{act.error}</p>}
          <button className="btn main" disabled={act.busy}>{t('Find my plants')}</button>
        </form>
      )}
    </Sheet>
  );
}
