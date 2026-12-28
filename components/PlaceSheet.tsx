'use client';
import { PLACES, type Place } from '@/lib/places';
import type { PlantView } from '@/lib/service';
import { api, useAction } from './client';
import { useWords } from './language';
import { Sheet } from './ui';

export function PlaceSheet({ v, onClose, refresh }: { v: PlantView; onClose: () => void; refresh: () => Promise<void> }) {
  const act = useAction();
  const { t } = useWords();
  return (
    <Sheet title={t('Where the plant sits')} onClose={onClose}>
      <fieldset>
        <legend className="vh">{t('Choose a place')}</legend>
        <div className="places">
          {(Object.keys(PLACES) as Place[]).map((k) => (
            <label key={k} className="place">
              <input type="radio" name="place" checked={v.me.place === k} disabled={act.busy}
                onChange={() => void act.run(async () => { await api(`plants/${v.id}/prefs`, { place: k }); await refresh(); })} />
              <img src={`/places/${k}.jpg`} width="104" height="104" alt="" />
              <span><strong>{t(PLACES[k].name)}</strong><small>{t(PLACES[k].about)}</small></span>
            </label>
          ))}
        </div>
      </fieldset>
      {act.error && <p className="error" role="alert">{act.error}</p>}
      <p className="soft">{t('It changes only what you see. The others keep the plant where they like it, and nothing it has grown is lost.')}</p>
    </Sheet>
  );
}
