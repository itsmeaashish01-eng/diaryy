// The 2027 calendar: what kind of day each one is, and what's on it.

import { useState } from 'react';
import { addMonths, monthEnd, range, weekday } from '../../shared/time.ts';
import { DAY_TYPES, MONTH_THEMES, type DayType } from '../lib/content.ts';
import { dayId, dayState, dayType, END, eventsOn, HOLIDAYS, occursOn, overnight, START, today, YEAR } from '../lib/domain.ts';
import { icsFile, save } from '../lib/files.ts';
import { add, field, put, rows, useStore, type Row } from '../lib/store.ts';
import { DayTypePicker } from './Today.tsx';
import { Foot } from './Reading.tsx';
import { Card, Chips, clock, Empty, flushAll, fmt, go, Head, Icon, Sheet, Switch, Text, toast } from '../ui/kit.tsx';

const MARK: Partial<Record<DayType, string>> = { oncall: 'bg-gold text-[#14223c]', postcall: 'bg-well text-goldtext', vacation: 'bg-sage text-white dark:text-[#0b1424]', recovery: 'bg-well text-sagetext' };
const months = Array.from({ length: 12 }, (_, i) => `${YEAR}-${String(i + 1).padStart(2, '0')}`);

export function Planner({ view }: { view?: string }) {
  useStore();
  const t = today();
  if (view === 'year') return <Year />;
  const date = view && /^\d{4}-\d\d-\d\d$/.test(view) ? view : t < START ? START : t > END ? END : t;
  return <Month key={date.slice(0, 7)} initial={date} />;
}

const Tabs = ({ v }: { v: 'month' | 'year' }) => <div className="mb-4"><Chips wrap label="View" value={v} onPick={(x) => go(x === 'year' ? '/planner/year' : '/planner')} options={[['month', 'Month'], ['year', `All of ${YEAR}`]]} /></div>;

function Month({ initial }: { initial: string }) {
  const [sel, setSel] = useState(initial), [paint, setPaint] = useState<DayType | 'overnight' | null>(null), [open, setOpen] = useState<string | null>(null), [painting, setPainting] = useState(false);
  const m = sel.slice(0, 7), i = Number(m.slice(5)) - 1, t = today(), from = m + '-01', days = range(from, monthEnd(from));
  const tap = (d: string) => {
    setSel(d);
    if (!painting || !paint) return;
    if (paint === 'overnight') void put(dayId(d), { overnight: !overnight(d) }); else void put(dayId(d), { type: paint });
  };
  const ev = eventsOn(sel);
  return (
    <div>
      <Head title="Planner" back right={<button className="grid h-11 w-11 place-items-center" aria-label="Add to planner" onClick={() => setOpen(newEvent(sel))}><Icon name="plus" /></button>} />
      <Tabs v="month" />
      <div className="mb-2 flex items-center">
        <h2 className="flex-1">{fmt(from, { month: 'long', year: 'numeric' })}</h2>
        <button className="grid h-11 w-11 place-items-center disabled:opacity-25" aria-label="Previous month" disabled={m <= '2027-01'} onClick={() => setSel(addMonths(from, -1))}><Icon name="left" size={20} /></button>
        <button className="grid h-11 w-11 place-items-center disabled:opacity-25" aria-label="Next month" disabled={m >= '2027-12'} onClick={() => setSel(addMonths(from, 1))}><Icon name="right" size={20} /></button>
      </div>
      <div className="grid grid-cols-7 text-center text-[13px] text-soft" aria-hidden>{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((x, j) => <span key={j} className="pb-1">{x}</span>)}</div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((d, j) => {
          const k = dayType(d), e = eventsOn(d).length, done = d <= t && dayState(d) === 'complete';
          return (
            <button key={d} style={j === 0 ? { gridColumnStart: weekday(d) + 1 } : undefined} onClick={() => tap(d)} aria-pressed={d === sel} aria-label={`${fmt(d)}, ${DAY_TYPES[k].name}${overnight(d) ? ', overnight' : ''}${e ? `, ${e} planned` : ''}`}
              className={`flex h-[62px] flex-col items-center rounded-xl border pt-1.5 ${d === sel ? 'border-ink' : 'border-transparent'} ${k === 'weekend' ? 'bg-card' : ''}`}>
              <span className={`num grid h-[25px] w-[25px] place-items-center rounded-full text-[15px] ${d === t ? 'bg-ink font-semibold text-bg' : HOLIDAYS[d] ? 'text-goldtext' : done ? 'text-sagetext' : ''}`}>{Number(d.slice(8))}</span>
              {MARK[k] ? <span className={`mt-0.5 rounded-md px-1 text-[10.500px] leading-[15px] font-medium ${MARK[k]}`}>{DAY_TYPES[k].mark}{overnight(d) ? ' ☾' : ''}</span> : overnight(d) ? <span className="text-[11px] leading-[15px]">☾</span> : <span className="h-[15px]" />}
              <span className="mt-0.5 flex gap-0.5">{Array.from({ length: Math.min(3, e) }, (_, x) => <i key={x} className="h-[4px] w-[4px] rounded-full bg-sage" />)}</span>
            </button>
          );
        })}
      </div>

      <div className="my-4">
        {painting ? (
          <div className="rounded-2xl bg-well p-4"><p className="mb-3">{paint ? 'Now tap the days it applies to.' : 'Pick one, then tap the days it applies to.'}</p>
            <Chips wrap label="Mark days as" value={paint ?? undefined} onPick={setPaint} options={[...Object.entries(DAY_TYPES).map(([k, v]) => [k, v.name] as [DayType, string]), ['overnight', 'Overnight ☾']]} />
            <button className="btn small mt-4" onClick={() => { setPainting(false); setPaint(null); }}>Done</button></div>
        ) : <button className="btn w-full" onClick={() => setPainting(true)}>Fill in my call schedule</button>}
      </div>

      {!painting && (
        <Card title={fmt(sel)}>
          {HOLIDAYS[sel] && <p className="mb-2 text-goldtext">{HOLIDAYS[sel]}</p>}
          <DayTypePicker date={sel} />
          <div className="mt-3 border-t border-line pt-2">
            {!ev.length && <Empty>Nothing planned.</Empty>}
            {ev.map((e) => <button key={e.id} className="flex min-h-12 w-full items-center gap-3 text-left" onClick={() => setOpen(e.id)}><span className="num w-20 shrink-0 text-soft">{e.time ? clock(e.time) : 'All day'}</span><span className="flex-1">{e.title || 'Untitled'}</span><Icon name="right" size={17} /></button>)}
            <button className="btn mt-2 w-full" onClick={() => setOpen(newEvent(sel))}>Add to this day</button>
          </div>
          {sel > t && <div className="mt-4"><p className="mb-1.5 text-soft">Main goal for this day</p><Text id={dayId(sel)} k="m.goal" label="Main goal for this day" /></div>}
        </Card>
      )}
      <Card title={`${fmt(from, { month: 'long' })}: ${MONTH_THEMES[i]![0]}`}><p className="mb-3 text-soft">{MONTH_THEMES[i]![1]}</p><Text id={'focus:' + m} k="text" label="My focus this month" placeholder="My focus this month" rows={2} /></Card>
      {open && <EventSheet id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

const newEvent = (date: string) => add('event:', { date, title: '', time: '', repeat: '', notes: '', remind: false });

function EventSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const e = rows('event:').find((x) => x.id === id) ?? ({ id } as Row);
  const close = () => { flushAll(); if (!String(field(id, 'title') ?? '').trim() && !field(id, 'notes')) void put(id, { _del: true }); onClose(); };
  return (
    <Sheet title="Plan" onClose={close}><div className="grid gap-5">
      <Text id={id} k="title" label="What" placeholder="What is it?" voice={false} autoFocus={!e.title} />
      <div className="grid grid-cols-2 gap-3"><label>Date<input type="date" className="field mt-1" min={START} max={END} value={e.date ?? ''} onChange={(x) => x.target.value && void put(id, { date: x.target.value })} /></label>
        <label>Time<input type="time" className="field mt-1" value={e.time ?? ''} onChange={(x) => void put(id, { time: x.target.value, ...(x.target.value ? {} : { remind: false }) })} /></label></div>
      <div className="grid grid-cols-2 gap-3"><label>Repeats<select className="field mt-1" value={e.repeat ?? ''} onChange={(x) => void put(id, { repeat: x.target.value })}><option value="">Never</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select></label>
        <label>{e.repeat ? 'Until' : 'Ends on'}<input type="date" className="field mt-1" min={e.date} max={END} value={(e.repeat ? e.until : e.end) ?? ''} onChange={(x) => void put(id, { [e.repeat ? 'until' : 'end']: x.target.value })} /></label></div>
      <div className="flex items-center gap-3"><span className="flex-1">Remind me 15 minutes before<span className="block text-sm text-soft">{e.time ? 'The notification won’t show the title' : 'Set a time first'}</span></span><Switch label="Remind me 15 minutes before" on={!!e.remind} set={(v) => e.time && void put(id, { remind: v })} /></div>
      <Text id={id} k="notes" label="Notes" placeholder="Notes" rows={2} />
      <Foot id={id} onClose={close} />
    </div></Sheet>
  );
}

function Year() {
  const t = today(), evs = rows('event:');
  const has = new Set(range(START, END).filter((d) => evs.some((e) => occursOn(e, d))));
  return (
    <div>
      <Head title="Planner" back /><Tabs v="year" />
      <div className="grid grid-cols-2 gap-x-5 gap-y-6 md:grid-cols-3">
        {months.map((m, i) => (
          <button key={m} className="flex flex-col items-stretch justify-start text-left" onClick={() => go(`/planner/${m}-01`)} aria-label={`Open ${fmt(m + '-01', { month: 'long' })}`}>
            <span className="serif block text-[19px]">{fmt(m + '-01', { month: 'long' })}</span><span className="mb-1.5 block truncate text-[13px] text-soft">{field<string>('focus:' + m, 'text') || MONTH_THEMES[i]![0]}</span>
            <span className="num grid grid-cols-7 gap-y-0.5 text-center text-[11px]" aria-hidden>
              {range(m + '-01', monthEnd(m + '-01')).map((d, j) => { const k = dayType(d); return <span key={d} style={j === 0 ? { gridColumnStart: weekday(d) + 1 } : undefined} className={`grid h-5 place-items-center rounded-[5px] ${d === t ? 'bg-ink text-bg' : MARK[k] ?? (k === 'weekend' ? 'text-soft' : '')} ${has.has(d) ? 'underline underline-offset-2' : ''}`}>{Number(d.slice(8))}</span>; })}
            </span>
          </button>
        ))}
      </div>
      <p className="mt-6 flex flex-wrap gap-x-4 gap-y-2 text-sm text-soft">{(['oncall', 'postcall', 'vacation', 'recovery'] as DayType[]).map((k) => <span key={k} className="flex items-center gap-1.5"><i className={`h-3.5 w-3.5 rounded-[4px] border border-line ${MARK[k]!.split(' ')[0]}`} />{DAY_TYPES[k].name}</span>)}<span>Underlined: something planned</span></p>
      <button className="btn mt-6 w-full" onClick={() => void save(`better-me-${YEAR}.ics`, 'text/calendar', icsFile()).then((ok) => ok && toast('Open the file to add it to Apple Calendar.'))}>Export to Apple Calendar</button>
    </div>
  );
}
