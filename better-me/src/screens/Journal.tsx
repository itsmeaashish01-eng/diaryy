// Everything written down: days, knowledge, and letters to come.

import { useState } from 'react';
import { ALL_EVENING, DAY_TYPES, MOODS } from '../lib/content.ts';
import { day, dayId, dayType, habitRing, readMinutes, today } from '../lib/domain.ts';
import { hours, knowledgeEntries } from '../lib/stats.ts';
import { add, field, put, rows, useStore } from '../lib/store.ts';
import { Card, Chips, Empty, flushAll, fmt, go, Head, Icon, Line, Sheet, short, Text } from '../ui/kit.tsx';
import { Foot, PodSheet, ReadSheet } from './Reading.tsx';

const MORNING: [string, string][] = [['m.goal', 'Most important goal'], ['m.forward', 'Looking forward to'], ['m.grateful', 'Grateful for'], ['m.self', 'For myself'], ['m.other', 'For someone else']];
const words = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const entryText = (d: Record<string, any>) => [...MORNING.map(([k]) => d[k]), ...(d['m.three'] ?? []), ...ALL_EVENING.map((q) => d['e.' + q.id]), d.free].map(words).filter(Boolean);

const Search = ({ q, set, label }: { q: string; set: (v: string) => void; label: string }) => (
  <div className="relative mb-4"><span className="pointer-events-none absolute top-3 left-3 text-soft"><Icon name="search" /></span><input type="search" className="field pl-11!" placeholder={label} aria-label={label} value={q} onChange={(e) => set(e.target.value)} /></div>
);
/** Every word must appear somewhere, in any order. */
const matches = (q: string, text: string) => { const t = text.toLowerCase(); return q.toLowerCase().split(/\s+/).every((w) => t.includes(w)); };

export function Journal({ tab = 'days' }: { tab?: string }) {
  useStore();
  return (
    <div>
      <Head title="Journal" />
      <div className="mb-5"><Chips wrap label="Section" value={tab} onPick={(v) => go(v === 'days' ? '/journal' : v === 'future' ? '/future' : '/journal/' + v)} options={[['days', 'Days'], ['knowledge', 'Knowledge'], ['future', 'My future self']]} /></div>
      {tab === 'knowledge' ? <KnowledgeList /> : <Days />}
    </div>
  );
}

function Days() {
  const [q, setQ] = useState(''), [n, setN] = useState(30);
  const t = today();
  const list = rows('day:').map((d) => ({ d, date: d.id.slice(4), text: entryText(d) })).filter((x) => x.text.length && (!q || matches(q, x.text.join(' ') + ' ' + fmt(x.date)))).sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <Card title="Write freely"><Text id={dayId(t)} k="free" label="Write freely" rows={4} placeholder="Whatever is on your mind. Please leave patients out of it." /></Card>
      <Search q={q} set={setQ} label="Search my journal" />
      {!list.length && <Empty>{q ? 'Nothing matches that.' : 'Your days will gather here after your first check-in.'}</Empty>}
      {list.slice(0, n).map(({ d, date, text }) => (
        <button key={date} className="card mb-3 block w-full text-left" onClick={() => go('/day/' + date)}>
          <span className="flex justify-between text-sm text-soft"><span>{fmt(date)}</span><span>{d['e.feeling'] ? MOODS[d['e.feeling'] - 1] : ''}</span></span>
          <span className="serif mt-1 line-clamp-3 block text-[19px] leading-snug">{words(d['e.best']) || words(d.free) || text[0]}</span>
        </button>
      ))}
      {list.length > n && <button className="btn w-full" onClick={() => setN(n + 30)}>Show earlier days</button>}
    </>
  );
}

const NOTE_KINDS = ['Medical concept', 'Something I learned', 'Milestone', 'Idea'];
function KnowledgeList() {
  const [q, setQ] = useState(''), [kind, setKind] = useState('All'), [open, setOpen] = useState<string | null>(null), [n, setN] = useState(40);
  const all = knowledgeEntries(), kinds = ['All', ...new Set(all.map((k) => k.kind))];
  const list = all.filter((k) => (kind === 'All' || k.kind === kind) && (!q || matches(q, [k.title, k.text, k.kind, fmt(k.date)].join(' '))));
  return (
    <>
      <button className="btn main mb-4 w-full" onClick={() => setOpen(add('note:', { date: today(), kind: 'Medical concept', title: '', text: '' }))}><Icon name="plus" size={20} />Add something I learned</button>
      <Search q={q} set={setQ} label="Search what I’ve learned" />
      {kinds.length > 2 && <div className="mb-4"><Chips label="Kind" value={kind} onPick={setKind} options={kinds.map((k) => [k, k])} /></div>}
      {!list.length && <Empty>{all.length ? 'Nothing matches that.' : 'Notes from your reading, podcasts and reflections collect here, ready to search.'}</Empty>}
      {list.slice(0, n).map((k) => (
        <button key={k.id} className="card mb-3 block w-full text-left" onClick={() => (k.id.startsWith('day:') ? go('/day/' + k.date) : setOpen(k.id))}>
          <span className="flex justify-between text-sm text-soft"><span>{k.kind}</span><span>{short(k.date)}</span></span>
          {k.title && <span className="serif block text-[19px] leading-snug">{k.title}</span>}{k.text && <span className="mt-1 block whitespace-pre-line">{k.text}</span>}
        </button>
      ))}
      {list.length > n && <button className="btn w-full" onClick={() => setN(n + 40)}>Show more</button>}
      {open?.startsWith('note:') && <NoteSheet id={open} onClose={() => setOpen(null)} />}
      {open?.startsWith('read:') && <ReadSheet id={open} onClose={() => setOpen(null)} />}
      {open?.startsWith('pod:') && <PodSheet id={open} onClose={() => setOpen(null)} />}
    </>
  );
}

export function NoteSheet({ id, onClose }: { id: string; onClose: () => void }) {
  useStore();
  const close = () => { flushAll(); onClose(); };
  return (
    <Sheet title="Note" onClose={close}><div className="grid gap-5">
      <Chips wrap label="Kind of note" value={field<string>(id, 'kind')} onPick={(kind) => void put(id, { kind })} options={NOTE_KINDS.map((k) => [k, k])} />
      <Text id={id} k="title" label="Title" placeholder="Title" voice={false} /><Text id={id} k="text" label="In your own words" placeholder="In your own words. General knowledge only, no patient details." rows={5} />
      <Foot id={id} onClose={close} />
    </div></Sheet>
  );
}

export function JournalDay({ date }: { date: string }) {
  useStore();
  const [edit, setEdit] = useState(false);
  const d = day(date), id = dayId(date), ring = habitRing(date), mins = readMinutes(date), three = ((d['m.three'] as string[]) ?? []).filter((x) => x?.trim());
  const qa = (k: string, label: string) => (edit || words(d[k])) && <div key={k} className="mb-5"><p className="mb-1 text-sm text-soft">{label}</p>{edit ? <Text id={id} k={k} label={label} rows={2} /> : <p className="serif text-[19px] leading-relaxed whitespace-pre-line">{d[k]}</p>}</div>;
  const yes = ALL_EVENING.filter((q) => q.type === 'yes' && q.id !== 'goal' && d['e.' + q.id]);
  const evening = ALL_EVENING.filter((q) => q.type === 'text');
  const any = MORNING.some(([k]) => words(d[k])), anyE = evening.some((q) => words(d['e.' + q.id])) || d['e.rating'];
  return (
    <article>
      <Head title={fmt(date, { month: 'long', day: 'numeric' })} back right={<button className="link" onClick={() => { flushAll(); setEdit(!edit); }}>{edit ? 'Done' : 'Edit'}</button>} />
      <p className="-mt-3 mb-5 text-soft">{[fmt(date, { weekday: 'long' }), DAY_TYPES[dayType(date)].name, ring.done > ring.target ? `${ring.done} habits` : `${ring.done} of ${ring.target} habits`, mins && hours(mins) + ' read', d['m.sleep'] != null && `${d['m.sleep']} h sleep`].filter(Boolean).join(' · ')}</p>
      {(any || edit) && <Card title="Morning">{MORNING.slice(0, 1).map(([k, l]) => qa(k, l))}{!edit && three.length > 0 && <div className="mb-5"><p className="mb-1 text-sm text-soft">Three things</p>{three.map((t, i) => <Line key={i} title={t}>{(d.threeDone as boolean[])?.[i] && <span className="text-sagetext"><Icon name="check" size={18} /></span>}</Line>)}</div>}{MORNING.slice(1).map(([k, l]) => qa(k, l))}</Card>}
      {(anyE || edit) && <Card title="Evening">{d['e.rating'] && <p className="mb-5 text-soft">The day felt like {d['e.rating']} out of 10{d['e.feeling'] ? `, and you felt ${MOODS[d['e.feeling'] - 1]!.toLowerCase()}` : ''}.</p>}{evening.map((q) => qa('e.' + q.id, q.q))}
        {yes.map((q) => <Line key={q.id} title={q.q}><span className="text-soft">{{ yes: 'Yes', partly: 'Partly', no: 'Not today' }[d['e.' + q.id] as string]}</span></Line>)}</Card>}
      {(words(d.free) || edit) && <Card title="Written freely">{qa('free', 'Anything else')}</Card>}
      {!any && !anyE && !words(d.free) && !edit && <><Empty>Nothing written for this day. That’s fine.</Empty><button className="btn" onClick={() => setEdit(true)}>Add something now</button></>}
    </article>
  );
}
