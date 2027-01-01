// The full list, and the workshop where habits are changed.

import { useState } from 'react';
import { addDays } from '../../shared/time.ts';
import { CATEGORIES, DEFAULT_HABITS, DIMS, type Habit } from '../lib/content.ts';
import { dayId, habitRing, habits, habitValue, scheduled, today } from '../lib/domain.ts';
import { consistency, liveDays, spanOf } from '../lib/stats.ts';
import { add, allDocs, field, put, remove, restore, rows, useStore } from '../lib/store.ts';
import { CorePicker, coreOk } from './Welcome.tsx';
import { Card, Check, Chips, fmt, Head, Icon, Line, Sheet, Switch, toast } from '../ui/kit.tsx';
import { toggleHabit } from './Today.tsx';

const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function DayPicker({ days, set }: { days: number[]; set: (d: number[]) => void }) {
  return <div className="flex justify-between gap-1" role="group" aria-label="Days of the week">{DAYS.map((l, i) => (
    <button key={i} type="button" aria-pressed={days.includes(i)} aria-label={NAMES[i]} className="chip h-11 w-11 p-0!" onClick={() => set(days.includes(i) ? days.filter((x) => x !== i) : [...days, i].sort())}>{l}</button>))}</div>;
}

export function Habits() {
  useStore();
  const t = today();
  const [d, setD] = useState(t), [edit, setEdit] = useState(false), [open, setOpen] = useState<Habit | 'new' | null>(null), [core, setCore] = useState(false);
  const due = scheduled(d), ring = habitRing(d), paused = habits().filter((h) => h.paused);
  const removed = rowsRemoved();
  return (
    <div>
      <Head title="Habits" right={<button className="link" onClick={() => setEdit(!edit)}>{edit ? 'Done' : 'Edit'}</button>} />
      {!edit && (
        <div className="mb-4 flex items-center justify-between">
          <button className="grid h-11 w-11 place-items-center" aria-label="Previous day" onClick={() => setD(addDays(d, -1))}><Icon name="left" size={20} /></button>
          <p className="text-center">{d === t ? 'Today' : fmt(d, { weekday: 'long', month: 'short', day: 'numeric' })}<span className="num block text-sm text-soft">{ring.done} of {ring.target} core</span></p>
          <button className="grid h-11 w-11 place-items-center disabled:opacity-25" aria-label="Next day" disabled={d >= t} onClick={() => setD(addDays(d, 1))}><Icon name="right" size={20} /></button>
        </div>
      )}
      {edit && <div className="mb-4 grid grid-cols-2 gap-3"><button className="btn" onClick={() => setCore(true)}>Choose core habits</button><button className="btn" onClick={() => setOpen('new')}>Add a habit</button></div>}
      {CATEGORIES.map((c) => {
        const list = (edit ? habits().filter((h) => !h.paused) : due).filter((h) => h.cat === c);
        return list.length > 0 && (
          <Card key={c} title={c}>
            {list.map((h) => (edit
              ? <Line key={h.id} title={h.name} sub={[h.core && 'Core', h.days.length < 7 && h.days.map((x) => NAMES[x]!.slice(0, 3)).join(', ')].filter(Boolean).join(' · ') || undefined} onClick={() => setOpen(h)} />
              : <Check key={h.id} value={habitValue(h.id, d)} onToggle={() => toggleHabit(h.id, d)} sub={h.core ? 'Core' : undefined}>{h.name}</Check>))}
          </Card>
        );
      })}
      {!edit && <p className="px-1 text-sm text-soft">Done part of it? Tap Edit, choose the habit, and mark it as partly done. Partial days count.</p>}
      {paused.length > 0 && <Card title="Paused">{paused.map((h) => <Line key={h.id} title={h.name} sub="History kept"><button className="btn small" onClick={() => void put('habit:' + h.id, { paused: false })}>Resume</button></Line>)}</Card>}
      {edit && removed.length > 0 && <Card title="Removed">{removed.map((id) => <Line key={id} title={nameOf(id)}><button className="btn small" onClick={() => void restore(id)}>Bring back</button></Line>)}</Card>}
      {core && <Sheet title="Core habits" onClose={() => setCore(false)}><p className="text-soft">Five to eight, so a full day stays within reach.</p><CorePicker />{!coreOk() && <p className="text-goldtext">Between five and eight works best.</p>}</Sheet>}
      {open && <Editor habit={open === 'new' ? null : open} date={d} onClose={() => setOpen(null)} />}
    </div>
  );
}

const rowsRemoved = () => allDocs().filter((d) => d.id.startsWith('habit:') && d.f._del?.[0]).map((d) => d.id);
const nameOf = (id: string) => field<string>(id, 'name') ?? DEFAULT_HABITS.find((h) => 'habit:' + h.id === id)?.name ?? 'Habit';

function Editor({ habit, date, onClose }: { habit: Habit | null; date: string; onClose: () => void }) {
  const [h, set] = useState(() => habit ?? ({ name: '', cat: CATEGORIES[5], dim: 'Character', core: false, paused: false, days: [0, 1, 2, 3, 4, 5, 6] } as unknown as Habit));
  const coreCount = habits().filter((x) => x.core && !x.paused && x.id !== habit?.id).length;
  const save = () => {
    const v = { name: h.name.trim(), cat: h.cat, dim: h.dim, core: h.core, days: h.days };
    if (!v.name) { toast('Give the habit a name first.'); return; }
    if (!v.days.length) { toast('Choose at least one day.'); return; }
    if (habit) void put('habit:' + habit.id, v); else add('habit:', { ...v, paused: false, order: 900 + rows('habit:').length });
    onClose();
  };
  const c = habit && consistency(habit.id, liveDays(spanOf('month', date)));
  return (
    <Sheet title={habit ? 'Edit habit' : 'New habit'} onClose={onClose}>
      <div className="grid gap-5">
        <label>Name<input className="field mt-1" value={h.name} onChange={(e) => set({ ...h, name: e.target.value })} /></label>
        <div><p className="mb-2">Which days</p><DayPicker days={h.days} set={(days) => set({ ...h, days })} /></div>
        <div className="flex items-center gap-3"><span className="flex-1">Core habit{!h.core && coreCount >= 8 && <span className="block text-sm text-soft">You already have eight. Let one go first.</span>}</span><Switch label="Core habit" on={h.core} set={(v) => (v && coreCount >= 8 ? null : set({ ...h, core: v }))} /></div>
        <label>Category<select className="field mt-1" value={h.cat} onChange={(e) => set({ ...h, cat: e.target.value as Habit['cat'] })}>{CATEGORIES.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label>Dimension<select className="field mt-1" value={h.dim} onChange={(e) => set({ ...h, dim: e.target.value as Habit['dim'] })}>{DIMS.map((x) => <option key={x}>{x}</option>)}</select></label>
        {habit && (<div><p className="mb-2">{date === today() ? 'Today' : fmt(date)}</p>
          <Chips wrap label="Completion" value={String(habitValue(habit.id, date)) as '0' | '0.5' | '1'} onPick={(v) => void put(dayId(date), { ['h:' + habit.id]: Number(v) })} options={[['1', 'Done'], ['0.5', 'Partly'], ['0', 'Open']]} />
          {c && <p className="mt-2 text-sm text-soft">This month: {c.done % 1 ? c.done.toFixed(1) : c.done} of {c.due} days</p>}</div>)}
        <button className="btn main" onClick={save}>Save</button>
        {habit && <div className="flex justify-between"><button className="link" onClick={() => { void put('habit:' + habit.id, { paused: true }); onClose(); toast('Paused. Its history is kept.', () => void put('habit:' + habit.id, { paused: false })); }}>Pause</button>
          <button className="link text-soft!" onClick={() => { void remove('habit:' + habit.id); onClose(); toast('Removed. Its history is kept.', () => void restore('habit:' + habit.id)); }}>Remove</button></div>}
      </div>
    </Sheet>
  );
}
