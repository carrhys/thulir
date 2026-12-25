'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, useAction, useLive } from './client';
import { PlantArt } from './PlantArt';
import { Kolam } from './ui';

export function Home() {
  const { data: plants, error } = useLive<{ id: string; name: string; sample: boolean }[]>('plants', 15_000);
  const router = useRouter();
  const act = useAction();
  const sample = () =>
    act.run(async () => {
      const { id } = await api<{ id: string }>('sample-family', { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      router.push(`/p/${id}`);
    });
  return (
    <main className="house split">
      <section className="wall">
        <div className="wall-head">
          <div>
            <h1><span lang="ta">துளிர்</span> Thulir</h1>
            <p>Make time for your people. Watch your shared plant bloom.</p>
          </div>
        </div>
        <div className="stage">
          <PlantArt
            title="A potted plant with two branches, each tied with its owner's thread, and flowers in both colours"
            droop={0} dryness={0} bloom={1} mood="cheerful"
            branches={[
              { memberId: 'a', colour: '#e5316f', name: null, leaves: 9 },
              { memberId: 'b', colour: '#f7a81b', name: null, leaves: 6 },
            ]}
            blooms={[
              { id: '1', memberId: 'a', colours: ['#e5316f', '#f7a81b'], special: false, open: true },
              { id: '2', memberId: 'b', colours: ['#f7a81b', '#e5316f'], special: true, open: true },
              { id: '3', memberId: 'a', colours: ['#e5316f'], special: false, open: false },
            ]}
          />
        </div>
        <div className="skirting" />
      </section>
      <section className="floor">
        <Kolam />
        <div className="stack">
          {error && !plants && <p className="error" role="alert">{error.message}</p>}
          {!!plants?.length && (
            <>
              <h2>Your plants</h2>
              <ul className="plants">
                {plants.map((p) => (
                  <li key={p.id}>
                    <Link href={`/p/${p.id}`}>
                      {p.name}
                      {p.sample && <span className="sample">Sample</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
          {plants && !plants.length && (
            <p>Plant a seed with someone you miss. Each time you talk, on any app, tell the plant and it grows.</p>
          )}
          <Link className="btn main" href="/new">Plant a seed</Link>
          <button className="btn line" onClick={sample} disabled={act.busy}>See a sample family</button>
          {act.error && <p className="error" role="alert">{act.error}</p>}
          <p className="quiet">Thulir never listens to your calls.</p>
        </div>
      </section>
    </main>
  );
}
