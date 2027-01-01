// The conversations: morning, evening, Sunday. One question per screen.
// Every answer is saved as it's given, so stopping halfway loses nothing.

import { useEffect, useState, type ReactNode } from 'react';
import { addDays } from '../../shared/time.ts';
import { CHECKS, deepFor, FUTURE, MOODS, QUICK, WEEKLY, type Q } from '../lib/content.ts';
import { day, dayId, dayOfYear, goalFor, habitValue, lineFor, readMinutes, settings, today, weekStart } from '../lib/domain.ts';
import { weeklySummary } from '../lib/stats.ts';
import { field, put, row, useStore, type Row } from '../lib/store.ts';
import { DayTypePicker, MoodPick } from './Today.tsx';
import { Check, flushAll, go, Icon, short, Text, YesNo } from '../ui/kit.tsx';

interface Step { id: string; title: string; hint?: string; body: ReactNode; dark?: boolean }

function Flow({ steps, onDone, last, name, start = 0 }: { steps: Step[]; onDone: () => void; last: string; name: string; start?: number }) {
  const [i, setI] = useState(start);
  const n = Math.min(i, steps.length - 1), s = steps[n]!;
  const move = (to: number) => { flushAll(); (document.activeElement as HTMLElement | null)?.blur(); if (to >= steps.length) onDone(); else setI(Math.max(0, to)); scrollTo(0, 0); };
  return (
    <main className="mx-auto flex min-h-dvh max-w-[560px] flex-col px-6 pt-[calc(10px+env(safe-area-inset-top))] pb-[calc(18px+env(safe-area-inset-bottom))]">
      <header className="flex items-center gap-3">
        <button className="-ml-3 grid h-11 w-11 place-items-center" aria-label={n ? 'Previous question' : 'Close'} onClick={() => (n ? move(n - 1) : go('/today'))}><Icon name={n ? 'left' : 'close'} size={22} /></button>
        <div className="h-[3px] flex-1 overflow-hidden rounded-full bg-well" role="progressbar" aria-label={name} aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={n + 1}><div className="h-full rounded-full bg-gold" style={{ width: `${((n + 1) / steps.length) * 100}%`, transition: 'width .4s' }} /></div>
        {n > 0 ? <button className="-mr-3 min-h-11 px-3 text-soft" onClick={() => { flushAll(); go('/today'); }}>Later</button> : <span className="w-8" />}
      </header>
      <div key={s.id} className="rise flex flex-1 flex-col pt-[7dvh]">
        <h1>{s.title}</h1>
        {s.hint && <p className="mt-2 text-soft">{s.hint}</p>}
        <div className="mt-7 mb-8">{s.body}</div>
      </div>
      <button className="btn main w-full" onClick={() => move(n + 1)}>{n === steps.length - 1 ? last : 'Continue'}</button>
    </main>
  );
}

function Scale({ id, k, label }: { id: string; k: string; label: string }) {
  const v = row(id)?.[k];
  return <div role="radiogroup" aria-label={label} className="grid grid-cols-5 gap-2.5">{Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
    <button key={n} role="radio" aria-checked={v === n} className="chip num serif h-14 rounded-2xl! px-0! text-[20px]!" onClick={() => void put(id, { [k]: n })}>{n}</button>))}</div>;
}

const ask = (q: Q, id: string, prefix: string, extra?: (v: string) => void): ReactNode => {
  const k = prefix + q.id;
  if (q.type === 'scale') return <Scale id={id} k={k} label={q.q} />;
  if (q.type === 'mood') return <MoodPick id={id} k={k} label={q.q} />;
  if (q.type === 'yes') return <YesNo label={q.q} value={row(id)?.[k]} onPick={(v) => { void put(id, { [k]: v }); extra?.(v); }} />;
  return <Text id={id} k={k} label={q.q} rows={4} big />;
};

function Sleep({ id }: { id: string }) {
  const v = field<number>(id, 'm.sleep');
  const set = (n: number) => void put(id, { 'm.sleep': Math.min(16, Math.max(0, n)) });
  return (
    <div className="flex items-center gap-5">
      <button className="btn h-14 w-14 p-0! text-2xl!" aria-label="Half an hour less" onClick={() => set((v ?? 7.5) - 0.5)}>−</button>
      <p className="num serif min-w-28 text-center text-[30px]" aria-live="polite">{v == null ? '–' : `${Math.floor(v)}h${v % 1 ? ' 30' : ''}`}</p>
      <button className="btn h-14 w-14 p-0! text-2xl!" aria-label="Half an hour more" onClick={() => set((v ?? 6.5) + 0.5)}>+</button>
    </div>
  );
}

export function Morning() {
  useStore();
  const [d] = useState(today), id = dayId(d), s = settings(), carried = goalFor(d);
  const intents = FUTURE.slice(0, 7).map(([k, t]) => ({ t, v: row('future')?.[k] as string })).filter((x) => x.v);
  const intent = intents.length && dayOfYear(d) % 2 ? intents[dayOfYear(d) % intents.length] : null;
  const T = (k: string, label: string, ph?: string) => <Text id={id} k={k} label={label} rows={3} big placeholder={ph} />;
  const steps: Step[] = [
    { id: 'kind', title: `Good morning, ${s.name || 'friend'}. What kind of day is it?`, body: <DayTypePicker date={d} /> },
    { id: 'feel', title: 'How are you feeling this morning?', body: <><MoodPick id={id} k="m.feeling" label="Mood this morning" /><h2 className="mt-9 mb-4">How much did you sleep?</h2><Sleep id={id} /></> },
    { id: 'goal', title: 'What is your most important goal today?', hint: carried && !row(id)?.['m.goal'] ? 'You chose this last night. Change it if the morning sees it differently.' : intent ? undefined : 'One thing. If only this happens, the day was worth it.',
      body: <><Text id={id} k="m.goal" label="Most important goal" rows={2} big fallback={carried} />{intent && <p className="mt-5 border-t border-line pt-4 text-[15px] text-soft">{intent.t}: <span className="serif text-ink">{intent.v}</span></p>}</> },
    { id: 'three', title: 'Three things you want to accomplish', hint: 'Small is fine. Fewer is fine.', body: <div className="grid gap-3">{[0, 1, 2].map((i) => <Text key={i} id={id} k="m.three" index={i} label={`Thing ${i + 1}`} placeholder={['First', 'Second', 'Third'][i]} />)}</div> },
    { id: 'forward', title: 'What are you looking forward to?', body: T('m.forward', 'Looking forward to') },
    { id: 'grateful', title: 'What are you grateful for?', body: T('m.grateful', 'Grateful for') },
    { id: 'self', title: 'What is one thing you will do for yourself?', body: T('m.self', 'For myself', 'A walk, a proper lunch, ten quiet minutes') },
    { id: 'other', title: 'And one thing for another person?', body: T('m.other', 'For someone else') },
  ];
  const finish = () => {
    // A goal carried over from last night counts once you've passed it by.
    if (!field(id, 'm.goal') && carried) void put(id, { 'm.goal': carried });
    void put(id, { 'm.done': true });
    setDone(true);
  };
  const [done, setDone] = useState(false);
  if (done) return <Close title="You’re set." text={lineFor(d)[0]} by={lineFor(d)[1]} />;
  return <Flow name="Morning check-in" steps={steps} last="Begin the day" onDone={finish} />;
}

function Close({ title, text, by, children }: { title: string; text?: string; by?: string; children?: ReactNode }) {
  return (
    <main className="grid min-h-dvh bg-[#14223c] px-7 pt-[env(safe-area-inset-top)] pb-[calc(24px+env(safe-area-inset-bottom))] text-cream">
      <div className="rise mx-auto flex w-full max-w-[460px] flex-col justify-center">
        <svg viewBox="0 0 120 50" className="mb-8 w-28" aria-hidden><path d="M40 44a20 20 0 0 1 40 0z" fill="#d8b36a" /><path d="M4 44h112" stroke="#f7f1e5" strokeWidth="1.500" /></svg>
        <h1>{title}</h1>{text && <p className="serif mt-4 text-[21px] leading-snug opacity-90">{text}</p>}{by && <p className="mt-2 text-sm opacity-70">{by}</p>}
        <div className="mt-9 grid gap-3">{children}<button className={`btn ${children ? 'border-white/30! bg-transparent! text-cream!' : 'gold'}`} onClick={() => go('/today')}>{children ? 'That’s enough for tonight' : 'Done'}</button></div>
      </div>
    </main>
  );
}

export function Evening() {
  useStore();
  const [d] = useState(today), id = dayId(d), r = day(d), s = settings();
  const [stage, setStage] = useState<'quick' | 'pause' | 'deep' | 'end'>('quick');
  const three = ((r['m.three'] as string[]) ?? []).map((t, i) => [t, i] as const).filter(([t]) => t?.trim());
  const goal = goalFor(d);

  // Fixed when the deep part opens: a question mustn't vanish as it's answered.
  const [deep, setDeep] = useState<Q[]>([]);
  const openDeep = () => {
    const known: Record<string, boolean> = { read: habitValue('read', d) === 1, podcast: habitValue('podcast', d) === 1, brush: !!habitValue('brusham', d) && !!habitValue('brushpm', d) };
    setDeep([...CHECKS.filter((q) => !known[q.id]), ...deepFor(dayOfYear(d))]);
    setStage('deep');
  };
  const quick: Step[] = QUICK.map((q) => {
    if (q.id !== 'goal') return { id: q.id, title: q.id === 'rating' ? `Hey ${s.name || 'friend'}, how was your day overall?` : q.q, hint: q.id === 'rating' ? 'One to ten. A rating of the day, never of you.' : q.hint, body: ask(q, id, 'e.') };
    return {
      id: 'goal', title: goal ? 'This is what you set out to do' : q.q, body: (
        <div>
          {goal && <p className="serif mb-4 text-[22px] leading-snug text-sagetext">{goal}</p>}
          <YesNo label="Did you accomplish your main goal?" value={r.goalDone} none={goal ? undefined : 'I didn’t set one'} onPick={(v) => void put(id, { goalDone: v })} />
          {r.goalDone === 'no' && <p className="mt-4 text-soft">That happens. It can wait for tomorrow, or be let go.</p>}
          {three.length > 0 && <div className="mt-7"><p className="text-soft">And the smaller three</p>{three.map(([t, i]) => <Check key={i} value={(r.threeDone as boolean[])?.[i] ? 1 : 0} onToggle={() => { const l = [0, 1, 2].map((j) => !!(r.threeDone as boolean[])?.[j]); l[i] = !l[i]; void put(id, { threeDone: l }); }}>{t}</Check>)}</div>}
        </div>),
    };
  });

  if (stage === 'quick') return <Flow key="q" name="Evening reflection" steps={quick} last="Finish" onDone={() => { void put(id, { 'e.done': true, 'e.at': Date.now() }); setStage('pause'); }} />;
  if (stage === 'pause') return <Close title="Thank you for showing up." text="The day is written down. You can stop here, or stay a few minutes longer."><button className="btn gold" onClick={openDeep}>Go a little deeper</button></Close>;
  if (stage === 'end') return <Close title="Goodnight." text="Nothing more is needed from you today." />;
  const also: Record<string, (v: string) => void> = {
    read: (v) => { if (v === 'yes') void put(id, { 'h:read': 1 }); }, podcast: (v) => { if (v === 'yes') void put(id, { 'h:podcast': 1 }); },
  };
  return <Flow key="d" name="Deeper reflection" last="Finish" onDone={() => setStage('end')} steps={deep.map((q) => ({
    id: q.id, title: q.id === 'read' ? `Did you read for ${s.readTarget} minutes?` : q.q, hint: q.id === 'read' && readMinutes(d) ? `You’ve logged ${readMinutes(d)} so far.` : q.hint, body: ask(q, id, 'e.', also[q.id]),
  }))} />;
}

export function Weekly({ start }: { start?: string }) {
  useStore();
  const [w] = useState(() => start ?? weekStart(today())), id = 'week:' + w, r = row(id) ?? ({} as Row);
  const [open, setOpen] = useState(!r.done);
  useEffect(() => { if (open) return; scrollTo(0, 0); }, [open]);
  const q = (k: string) => WEEKLY.find((x) => x.id === k)!;
  const one = (k: string): Step => ({ id: k, title: q(k).q, hint: q(k).hint, body: <Text id={id} k={k} label={q(k).q} rows={4} big /> });
  const group = (gid: string, title: string, ks: string[]): Step => ({ id: gid, title, body: <div className="grid gap-5">{ks.map((k) => <label key={k} className="block"><span className="mb-1.5 block text-soft">{q(k).q}</span><Text id={id} k={k} label={q(k).q} rows={2} /></label>)}</div> });
  if (open) return <Flow name="Sunday review" last="See my week" onDone={() => { void put(id, { done: true }); setOpen(false); }} steps={[
    ...['wins', 'struggle', 'helped', 'wasted', 'physician', 'human', 'loved'].map(one),
    group('ssc', 'Stop, start, continue', ['stop', 'start', 'continue']), group('pri', 'Three priorities for next week', ['p1', 'p2', 'p3']),
  ]} />;
  return (
    <main className="mx-auto min-h-dvh max-w-[560px] px-6 pt-[calc(24px+env(safe-area-inset-top))] pb-[calc(28px+env(safe-area-inset-bottom))]">
      <p className="text-soft">{short(w)} to {short(addDays(w, 6))}</p><h1 className="mb-5">Your week</h1>
      <div className="serif space-y-4 text-[20px] leading-relaxed">{weeklySummary(w).map((t) => <p key={t}>{t}</p>)}</div>
      <p className="mt-6 text-sm text-soft">Written on this device from your own entries.</p>
      <div className="mt-6 grid gap-2"><button className="btn main" onClick={() => go('/today')}>Done</button><button className="btn ghost" onClick={() => setOpen(true)}>Edit my answers</button></div>
    </main>
  );
}
export const moodWord = (n: number) => MOODS[Math.round(n) - 1] ?? '';
