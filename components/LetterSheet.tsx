'use client';
import { useEffect, useState } from 'react';
import { LANGUAGES } from '@/lib/languages';
import type { PlantView } from '@/lib/service';
import { api, useAction } from './client';
import { Hearers, listNames } from './StorySheets';
import { useWords } from './language';
import { Icon, Sheet } from './ui';

type Person = PlantView['people'][number];
const MOST = 900_000;

/** Draws the photo afresh: small enough to send, the right way up, and without the place it was taken. */
async function shrink(file: Blob): Promise<Blob> {
  const unread = 'This photo could not be opened. Choose another one.';
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => { throw new Error(unread); });
    const canvas = document.createElement('canvas');
    for (const [side, quality] of [[2000, 0.85], [1800, 0.75], [1500, 0.68], [1200, 0.6]] as const) {
      const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const pen = canvas.getContext('2d')!;
      pen.fillStyle = '#fff';
      pen.fillRect(0, 0, canvas.width, canvas.height);
      pen.drawImage(img, 0, 0, canvas.width, canvas.height);
      const small = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', quality));
      if (small && small.size <= MOST) return small;
    }
    throw new Error(unread);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function LetterSheet({ v, people, onClose, onDone, refresh }: {
  v: PlantView; people: Person[]; onClose: () => void; onDone: (message: string) => void; refresh: () => Promise<void>;
}) {
  const act = useAction();
  const { t, tr, lang } = useWords();
  const [hearers, setHearers] = useState<string[]>(people.length === 1 ? [people[0]!.id] : []);
  const [chosen, setChosen] = useState(false);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [language, setLanguage] = useState('ta-IN');
  const [writer, setWriter] = useState('');
  const [draft, setDraft] = useState<{ words: string; sample: boolean; cut: boolean } | null>(null);
  const names = listNames(people.filter((p) => hearers.includes(p.id)).map((p) => p.name!), lang);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) void act.run(async () => { const blob = await shrink(file); setPhoto({ blob, url: URL.createObjectURL(blob) }); });
  };
  const form = () => {
    const f = new FormData();
    f.set('photo', photo!.blob, 'page.jpg');
    f.set('language', language);
    return f;
  };
  const read = () => act.run(async () => setDraft(await api<{ words: string; sample: boolean; cut: boolean }>(`plants/${v.id}/page`, form())));
  const save = () =>
    act.run(async () => {
      const f = form();
      f.set('words', draft!.words);
      f.set('writer', writer);
      f.set('hearers', JSON.stringify(hearers));
      await api(`plants/${v.id}/letters`, f);
      await refresh();
      onDone(t('The letter is on your branch. Only {names} can open it.', { names }));
    });

  if (!chosen && people.length > 1)
    return (
      <Sheet title={t('Who can open this letter?')} onClose={onClose}>
        <Hearers people={people} value={hearers} onChange={setHearers} />
        <p className="soft">{t('Nobody else in {plant} will know it is there.', { plant: v.sample ? tr(v.name) : v.name })}</p>
        <button className="btn main" disabled={!hearers.length} onClick={() => setChosen(true)}>{hearers.length ? t('Share with {name}', { name: names }) : t('Choose someone')}</button>
      </Sheet>
    );
  if (draft && photo)
    return (
      <Sheet title={t('Is this what it says?')} onClose={onClose} unsent>
        <form className="sheet" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          {draft.sample && <p className="sample">{t('Sample mode. These are example words, not the ones on your page. Type what it says.')}</p>}
          {draft.cut && <p className="sample">{t('Only the beginning fits. You can share the rest as a second letter.')}</p>}
          <a className="page" href={photo.url} target="_blank" rel="noreferrer"><img src={photo.url} alt={t('The page you photographed')} /></a>
          <label className="field"><span>{t('The words')}</span>
            <textarea required maxLength={3000} rows={10} value={draft.words} onChange={(e) => setDraft({ ...draft, words: e.target.value })} /></label>
          <p className="soft">{t('Old handwriting is hard to read. Check names, dates and amounts against the page before you share it.')}</p>
          {act.error && <p className="error" role="alert">{act.error}</p>}
          <button className="btn main" disabled={act.busy}>{act.busy ? t('Hanging it on your branch') : t('Share with {name}', { name: names })}</button>
          <button type="button" className="link" onClick={() => { act.setError(''); setDraft(null); setPhoto(null); }}>{t('Take the photo again')}</button>
        </form>
      </Sheet>
    );
  return (
    <Sheet title={t('Share an old letter')} onClose={onClose} unsent={!!photo}>
      {!photo && <p>{t('A letter from a drawer, a recipe card, a note in the back of a book. Thulir reads the handwriting, and {names} can hear it read aloud.', { names })}</p>}
      {photo && <a className="page" href={photo.url} target="_blank" rel="noreferrer"><img src={photo.url} alt={t('The page you photographed')} /></a>}
      <label className={photo ? 'btn line' : 'btn main'}>
        <input className="vh" type="file" accept="image/*" onChange={pick} disabled={act.busy} />
        <Icon name="camera" />{t(photo ? 'Choose another photo' : act.busy ? 'Opening the photo' : 'Photograph the page')}
      </label>
      {photo && (
        <>
          <label className="field"><span>{t('What language is it in?')}</span>
            <select value={language} onChange={(e) => setLanguage(e.target.value)}>
              {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.own === l.name ? l.name : `${l.own} (${l.name})`}</option>)}
            </select></label>
          <label className="field"><span>{t('Whose handwriting is it?')}</span>
            <input type="text" maxLength={30} value={writer} onChange={(e) => setWriter(e.target.value)} />
            <small className="soft">{t('Such as Thatha. Leave it empty if you are not sure.')}</small></label>
          <button className="btn main" disabled={act.busy} onClick={read}>{t(act.busy ? 'Reading the writing' : 'Read the writing')}</button>
        </>
      )}
      {act.error && <p className="error" role="alert">{act.error}</p>}
      {act.error && photo && <button className="btn line" onClick={() => { act.setError(''); setDraft({ words: '', sample: false, cut: false }); }}>{t('Type the words')}</button>}
      {!photo && <p className="soft">{t('One page at a time, flat and in good light.')}</p>}
      <p className="soft">
        {t('Sarvam reads the photo and translates the words. It may keep them and use them to improve its AI. Leave out pages with bank details, or anything the family would not want shared. Thulir keeps the letter until you remove it.')}
      </p>
    </Sheet>
  );
}
