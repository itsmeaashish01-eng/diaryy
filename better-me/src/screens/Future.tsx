// My future self: intentions in the open, and one letter that stays shut.

import { useState } from 'react';
import { FUTURE } from '../lib/content.ts';
import { END, today } from '../lib/domain.ts';
import { daysLeft } from '../lib/stats.ts';
import { put, row, useStore } from '../lib/store.ts';
import { Card, Chips, flushAll, go, Head, Icon, Text } from '../ui/kit.tsx';

export function Future() {
  useStore();
  const f = row('future') ?? { id: 'future' }, sealed = !!f.sealed && today() < END;
  const [sure, setSure] = useState(false);
  return (
    <div>
      <Head title="Journal" />
      <div className="mb-5"><Chips wrap label="Section" value="future" onPick={(v) => go(v === 'days' ? '/journal' : '/journal/' + v)} options={[['days', 'Days'], ['knowledge', 'Knowledge'], ['future', 'My future self']]} /></div>
      <p className="mb-5 text-soft">Write these once, and change them whenever you do. From time to time one will come back to you in the morning.</p>
      {FUTURE.map(([k, t]) => <section key={k} className="mb-6"><h3 className="mb-2">{t}</h3><Text id="future" k={k} label={t} rows={3} /></section>)}
      <Card title="A letter to myself">
        {sealed ? (
          <div className="py-4 text-center"><span className="inline-block text-goldtext"><Icon name="lock" size={34} /></span>
            <p className="serif mt-2 text-[21px]">Sealed until December 31, 2027</p><p className="mt-1 text-soft">{daysLeft()} days from now.</p></div>
        ) : f.sealed ? (
          <><p className="mb-3 text-soft">You wrote this to yourself. It’s time.</p><p className="serif text-[20px] leading-relaxed whitespace-pre-line">{f.letter}</p></>
        ) : (
          <><p className="mb-3 text-soft">Private, and not to be opened until the year ends. Once sealed, you won’t be able to read or change it here until then.</p>
            <Text id="future" k="letter" label="Letter to myself" rows={9} big placeholder="Dear me," />
            {sure ? <div className="mt-4 rounded-2xl bg-well p-4"><p>Seal it until December 31?</p><div className="mt-3 flex gap-2"><button className="btn main small" onClick={() => { flushAll(); void put('future', { sealed: true, sealedOn: today() }); }}>Seal the letter</button><button className="btn small" onClick={() => setSure(false)}>Keep writing</button></div></div>
              : <button className="btn mt-4 w-full" onClick={() => { flushAll(); setSure(true); }} disabled={!String(f.letter ?? '').trim()}>Seal it</button>}</>
        )}
      </Card>
    </div>
  );
}
