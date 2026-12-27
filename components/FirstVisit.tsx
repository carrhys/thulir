'use client';
import { useWords } from './language';
import { LanguagePicker } from './LanguagePicker';
import { Icon } from './ui';

/** For someone who has just joined, often a parent: what the three buttons are for. The plant says hello above it. */
export function FirstVisit({ onDone, onGuide }: { onDone: () => void; onGuide: () => void }) {
  const { t } = useWords();
  return (
    <div className="paper first" data-testid="welcome">
      <LanguagePicker />
      <h2>{t('Your plant is growing')}</h2>
      <ul className="keys">
        {([['sound', 'Listen', 'Voice notes, stories and letters sent to you'], ['mic', 'Talk', 'Send your own voice, or tell a story'], ['call', 'Call', 'Opens your phone or WhatsApp to call']] as const).map(([icon, name, what]) => (
          <li key={name} data-key={icon}><span className="key"><Icon name={icon} size={26} /></span><span><strong>{t(name)}</strong>{t(what)}</span></li>
        ))}
      </ul>
      <button className="btn main" onClick={onDone}>{t('Got it')}</button>
      <button className="link" onClick={onGuide}>{t('How to use Thulir')}</button>
    </div>
  );
}

/** For someone who has just planted: nothing else matters until the seed is sent. */
export function SendSeed({ name, onSend }: { name: string; onSend: () => void }) {
  const { t } = useWords();
  return (
    <div className="paper" data-testid="send-seed">
      <h2>{t('Now send {name} the seed', { name })}</h2>
      <p>{t('It is a link you can send on WhatsApp. Add your voice, so {name} knows it is from you.', { name })}</p>
      <button className="btn main" onClick={onSend}>{t('Send {name} the seed', { name })}</button>
    </div>
  );
}
