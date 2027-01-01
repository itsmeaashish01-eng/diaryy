// The reading timer, and the log of what was read and heard.

import { useEffect, useState, type ReactNode } from 'react';
import { daysLeft, hours, summarize } from '../lib/stats.ts';
import { dayOfYear, END, pods, readMinutes, reads, readTarget, settings, START, today } from '../lib/domain.ts';
import { add, put, remove, restore, rows, useStore, type Row } from '../lib/store.ts';
import { Ring } from '../ui/charts.tsx';
import { Card, Chips, Empty, flushAll, Head, Icon, Line, Sheet, short, Switch, Text, toast } from '../ui/kit.tsx';

// The timer is a start time, not a counter, so it keeps going while the
// phone is locked or the app is closed.
interface Timer { started: number | null; banked: number; date: string }
const KEY = 'bm-timer';
const load = (): Timer | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; } };
const store = (t: Timer | null) => (t ? localStorage.setItem(KEY, JSON.stringify(t)) : localStorage.removeItem(KEY));
const elapsed = (t: Timer | null) => (t ? t.banked + (t.started ? Date.now() - t.started : 0) : 0);

const KINDS: [string, string][] = [['book', 'Book'], ['article', 'Article or guideline'], ['topic', 'Topic']];
const recentTitles = () => [...new Set(rows('read:').sort((a, b) => b.at - a.at).map((r) => r.title).filter(Boolean))].slice(0, 6) as string[];

export function Reading() {
  useStore();
  const d = today();
  const [t, setT] = useState(load), [, tick] = useState(0), [edit, setEdit] = useState<string | null>(null), [pod, setPod] = useState<string | null>(null);
  useEffect(() => { if (!t?.started) return; const i = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(i); }, [t?.started]);
  const set = (x: Timer | null) => { store(x); setT(x); };
  const ms = elapsed(t), logged = readMinutes(d), target = readTarget(d) || settings().readTarget;
  const left = Math.max(0, target * 60 - logged * 60 - Math.floor(ms / 1000));
  const mmss = (x: number) => `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`;
  const finish = () => {
    const minutes = Math.round(ms / 60_000);
    set(null);
    if (minutes < 1) { toast('Less than a minute, so nothing was logged.'); return; }
    // Left running by accident? Log it, but say so.
    const capped = Math.min(minutes, 240);
    setEdit(add('read:', { date: t!.date, minutes: capped, kind: 'book', title: recentTitles()[0] ?? '', learned: '', source: 'timer' }));
    if (capped < minutes) toast('The timer ran for a long while, so I logged four hours. Adjust it if that’s wrong.');
  };
  const list = [...(reads().get(d) ?? [])].sort((a, b) => a.at - b.at), plist = pods().get(d) ?? [];
  const year = summarize({ from: START, to: END }), goalMin = settings().readTarget * 365, pace = settings().readTarget * dayOfYear(d);
  return (
    <div>
      <Head title="Reading" back />
      <section className="card mb-4 flex flex-col items-center py-7">
        <Ring size={210} color="var(--gold)" share={(logged * 60 + ms / 1000) / (target * 60)} label={`${mmss(left)} of reading left today`}>
          <span className="num serif block text-[46px] leading-none">{t ? mmss(Math.floor(ms / 1000)) : mmss(left)}</span>
          <span className="mt-2 block text-sm text-soft">{t ? (left ? `${mmss(left)} to go today` : 'Past your goal') : left ? 'left today' : 'Goal reached'}</span>
        </Ring>
        <div className="mt-6 flex gap-3">
          {!t && <button className="btn main min-w-40" onClick={() => set({ started: Date.now(), banked: 0, date: d })}><Icon name="play" size={19} />Start reading</button>}
          {t && <button className="btn" onClick={() => set(t.started ? { ...t, started: null, banked: ms } : { ...t, started: Date.now() })}><Icon name={t.started ? 'pause' : 'play'} size={19} />{t.started ? 'Pause' : 'Resume'}</button>}
          {t && <button className="btn main" onClick={finish}>Finish</button>}
        </div>
        {!t && <button className="link mt-2" onClick={() => setEdit(add('read:', { date: d, minutes: 15, kind: 'book', title: recentTitles()[0] ?? '', learned: '', source: 'manual' }))}>Add time by hand</button>}
      </section>

      <Card title="Today’s sessions">
        {!list.length && <Empty>No reading logged yet. Several short sessions add up the same as one long one.</Empty>}
        {list.map((r) => <Line key={r.id} title={r.title || 'Untitled'} sub={r.learned || undefined} onClick={() => setEdit(r.id)}><span className="num text-soft">{r.minutes} min</span></Line>)}
      </Card>
      <Card title="Podcasts" right={<button className="btn small" onClick={() => setPod(add('pod:', { date: d, show: '', episode: '', learned: '', completed: true }))}>Log one</button>}>
        {!plist.length && <Empty>Nothing logged today.</Empty>}
        {plist.map((p) => <Line key={p.id} title={p.episode || p.show || 'Untitled'} sub={p.episode ? p.show : undefined} onClick={() => setPod(p.id)}>{p.completed === false && <span className="text-sm text-soft">In progress</span>}</Line>)}
      </Card>
      <Card title="This year">
        <p className="num"><span className="serif text-[29px]">{hours(year.readMin)}</span> <span className="text-soft">of {Math.round(goalMin / 60)} hours</span></p>
        <div className="relative my-3 h-2 rounded-[4px] bg-well"><div className="h-2 rounded-[4px] bg-gold" style={{ width: `${Math.min(100, (year.readMin / goalMin) * 100)}%` }} /></div>
        <p className="text-soft">{year.books.length} {year.books.length === 1 ? 'book' : 'books'} finished, {year.podcasts} {year.podcasts === 1 ? 'podcast' : 'podcasts'} completed. {year.readMin >= pace ? 'Right on pace.' : `${daysLeft()} days still ahead.`}</p>
        <a className="link inline-flex items-center no-underline" href="#/journal/knowledge">Open my knowledge journal</a>
      </Card>
      {edit && <ReadSheet id={edit} onClose={() => setEdit(null)} />}
      {pod && <PodSheet id={pod} onClose={() => setPod(null)} />}
    </div>
  );
}

const useRow = (prefix: string, id: string) => { useStore(); return rows(prefix).find((r) => r.id === id) ?? ({ id } as Row); };

export function ReadSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const r = useRow('read:', id);
  const close = () => { flushAll(); onClose(); };
  return (
    <Sheet title="Reading session" onClose={close}>
      <div className="grid gap-5">
        <Chips wrap label="Kind" value={r.kind} onPick={(kind) => void put(id, { kind })} options={KINDS} />
        <div>
          <Text id={id} k="title" label="Title or topic" placeholder="Title or topic" voice={false} />
          {!r.title && recentTitles().length > 0 && <div className="mt-2 flex flex-wrap gap-2">{recentTitles().map((x) => <button key={x} className="chip max-w-full truncate" onClick={() => void put(id, { title: x })}>{x}</button>)}</div>}
        </div>
        <div className="flex items-center gap-3"><span className="flex-1">Minutes</span>
          <button className="btn h-12 w-12 p-0!" aria-label="Five minutes less" onClick={() => void put(id, { minutes: Math.max(1, (r.minutes || 0) - 5) })}>−</button>
          <input className="field num w-20! text-center" inputMode="numeric" aria-label="Minutes" value={r.minutes ?? ''} onChange={(e) => void put(id, { minutes: Math.min(960, Number(e.target.value.replace(/\D/g, '')) || 0) })} />
          <button className="btn h-12 w-12 p-0!" aria-label="Five minutes more" onClick={() => void put(id, { minutes: (r.minutes || 0) + 5 })}>+</button></div>
        <div><p className="mb-1.5">What did you learn?</p><Text id={id} k="learned" label="What did you learn?" rows={3} /></div>
        {r.kind === 'book' && <div className="flex items-center"><span className="flex-1">I finished this book</span><Switch label="Finished this book" on={!!r.finished} set={(finished) => void put(id, { finished })} /></div>}
        <Foot id={id} onClose={close} />
      </div>
    </Sheet>
  );
}
export function PodSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const r = useRow('pod:', id);
  const close = () => { flushAll(); onClose(); };
  return (
    <Sheet title="Podcast" onClose={close}>
      <div className="grid gap-5">
        <Text id={id} k="show" label="Podcast name" placeholder="Podcast" voice={false} />
        <Text id={id} k="episode" label="Episode" placeholder="Episode" voice={false} />
        <div><p className="mb-1.5">What did you learn?</p><Text id={id} k="learned" label="What did you learn?" rows={3} /></div>
        <div className="flex items-center"><span className="flex-1">Finished listening</span><Switch label="Finished listening" on={r.completed !== false} set={(completed) => void put(id, { completed })} /></div>
        <Foot id={id} onClose={close} />
      </div>
    </Sheet>
  );
}
export const Foot = ({ id, onClose, extra }: { id: string; onClose: () => void; extra?: ReactNode }) => (
  <><button className="btn main" onClick={onClose}>Done</button><div className="flex justify-between">{extra ?? <span />}<button className="link text-soft!" onClick={() => { onClose(); void remove(id); toast('Deleted.', () => void restore(id)); }}>Delete</button></div></>
);
export const dated = (d: string) => (d === today() ? 'Today' : short(d));
