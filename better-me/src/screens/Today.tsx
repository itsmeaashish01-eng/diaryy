// Home. One question at a time of day, and what's left, not what's missing.

import { useEffect, useState } from 'react';
import { addDays, toMin, weekday } from '../../shared/time.ts';
import { BAD_DAY, BAD_DAY_MESSAGE, DAY_TYPES, FUTURE, greetingFor, MOODS, type DayType } from '../lib/content.ts';
import { coreFor, day, dayId, dayOfYear, dayType, eventsOn, goalFor, habitRing, habitValue, HOLIDAYS, lineFor, mood, nowMin, overnight, readMinutes, readTarget, reminders, scheduled, settings, streaks, targetFor, today, weekStart, YEAR } from '../lib/domain.ts';
import { getMeta, put, row, setMeta, useStore } from '../lib/store.ts';
import { account, api } from '../lib/sync.ts';
import { Ring } from '../ui/charts.tsx';
import { Card, Check, Chips, clock, fmt, go, Icon, Sheet, Switch, toast } from '../ui/kit.tsx';

export const toggleHabit = (id: string, date: string) => {
  const v = habitValue(id, date), next = v >= 1 ? 0 : 1;
  void put(dayId(date), { ['h:' + id]: next });
  return next;
};

/** The day as an arc: morning on the left, evening on the right, the sun where you are now. */
function Arc({ am, pm }: { am: boolean; pm: boolean }) {
  const at = (m: number) => { const a = Math.PI * (1 - Math.min(1, Math.max(0, m))); return [160 + 138 * Math.cos(a), 92 - 74 * Math.sin(a)] as const; };
  const list = reminders(), start = toMin(list.find((r) => r.id === 'morning')!.time), end = toMin(list.find((r) => r.id === 'evening')!.time);
  const now = nowMin(), up = now >= start && now <= end, [x, y] = at((now - start) / Math.max(1, end - start));
  const dot = (done: boolean, [a, b]: readonly [number, number]) => <circle cx={a} cy={b} r="5" fill={done ? '#86ab90' : '#1a2a48'} stroke={done ? '#86ab90' : '#f7f1e5'} strokeOpacity={done ? 1 : .6} strokeWidth="1.500" />;
  return (
    <svg viewBox="0 0 320 104" className="w-full" aria-hidden>
      <path d="M22 92A138 74 0 0 1 298 92" fill="none" stroke="#f7f1e5" strokeOpacity=".38" strokeWidth="1.500" strokeDasharray=".1 6" strokeLinecap="round" />
      <path d="M0 92h320" stroke="#f7f1e5" strokeOpacity=".28" />
      {up ? <><circle cx={x} cy={y} r="19" fill="#d8b36a" opacity=".16" /><circle cx={x} cy={y} r="10" fill="#d8b36a" /></> : <path transform="translate(150 34)" d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z" fill="#f7f1e5" opacity=".85" />}
      {dot(am, at(0))}{dot(pm, at(1))}
    </svg>
  );
}

export function DayTypePicker({ date }: { date: string }) {
  const t = dayType(date);
  return (
    <div>
      <Chips wrap label="Kind of day" value={t} onPick={(v) => void put(dayId(date), { type: v })} options={Object.entries(DAY_TYPES).map(([k, v]) => [k as DayType, v.name])} />
      <p className="mt-3 text-soft">{DAY_TYPES[t].note}</p>
      <div className="mt-2 flex min-h-12 items-center gap-3"><span className="flex-1">Overnight shift<span className="block text-sm text-soft">Moves this day’s reminders {settings().nightShift} hours later</span></span>
        <Switch label="Overnight shift" on={overnight(date)} set={(v) => void put(dayId(date), { overnight: v })} /></div>
    </div>
  );
}

export function MoodPick({ id, k, label }: { id: string; k: string; label: string }) {
  const v = row(id)?.[k];
  return (
    <div role="radiogroup" aria-label={label} className="flex justify-between gap-1">
      {MOODS.map((m, i) => (
        <button key={m} type="button" role="radio" aria-checked={v === i + 1} onClick={() => void put(id, { [k]: i + 1 })} className="flex min-h-16 flex-1 flex-col items-center gap-1.5 text-[13px]">
          <svg width="38" height="38" viewBox="0 0 38 38" aria-hidden>
            <circle cx="19" cy="19" r="17.500" fill={v === i + 1 ? 'var(--gold)' : 'var(--well)'} style={{ transition: 'fill .2s' }} />
            <g stroke={v === i + 1 ? '#14223c' : 'var(--soft)'} strokeWidth="1.800" strokeLinecap="round" fill="none"><path d={`M12 ${23 - (i - 2) * 0.7}Q19 ${23 + (i - 2) * 3} 26 ${23 - (i - 2) * 0.7}`} /><path d="M14 15v.8M24 15v.8" strokeWidth="2.600" /></g>
          </svg>
          <span className={v === i + 1 ? 'font-semibold' : 'text-soft'}>{m}</span>
        </button>
      ))}
    </div>
  );
}

export function Today({ reminder, date: rdate }: { reminder: string | null; date: string | null }) {
  useStore();
  const [all, setAll] = useState(false), [kind, setKind] = useState(false);
  const d = today(), r = day(d), id = dayId(d), s = settings(), min = nowMin();
  const goal = goalFor(d), ring = habitRing(d), st = streaks(), ev = eventsOn(d), type = dayType(d);
  const mins = readMinutes(d), target = readTarget(d);
  const core = coreFor(d), left = core.filter((h) => habitValue(h.id, d) < 1), others = scheduled(d).filter((h) => !h.core);
  const enough = targetFor(d), amDone = !!r['m.done'], pmDone = !!r['e.done'];
  const askMorning = !amDone && !pmDone && (overnight(d) || min < 17 * 60);
  const sunday = weekday(d) === 0 && min >= 15 * 60 && !row('week:' + weekStart(d))?.done;
  const lastMonth = addDays(d.slice(0, 7) + '-01', -1).slice(0, 7), monthDue = Number(d.slice(8)) <= 7 && lastMonth >= '2027-01' && !row('month:' + lastMonth)?.seen;

  return (
    <div>
      <header className="mb-4 flex items-start justify-between">
        <div><p className="text-[15px] text-soft">{fmt(d)}{HOLIDAYS[d] ? ` · ${HOLIDAYS[d]}` : ''}</p><h1 className="mt-0.5">{greetingFor(min)}, {s.name || 'friend'}.</h1></div>
        <a href="#/planner" aria-label="Planner" className="-mr-2 grid h-11 w-11 place-items-center text-ink md:hidden"><Icon name="calendar" /></a>
      </header>

      <section className="mb-4 overflow-hidden rounded-[26px] bg-navy px-5 pt-4 pb-5 text-cream">
        {r.bad ? (
          <div className="py-3"><h2>{BAD_DAY_MESSAGE}</h2></div>
        ) : (
          <><Arc am={amDone} pm={pmDone} />
            <div className="mt-4">
              {goal ? (<><p className="text-sm opacity-75">Today’s main goal</p><p className="serif mt-0.5 text-[24px] leading-snug break-words">{goal}</p>
                {amDone && <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="How the goal is going">{([['yes', 'Done'], ['partly', 'Partly']] as const).map(([v, t]) => (
                  <button key={v} role="radio" aria-checked={r.goalDone === v} onClick={() => void put(id, { goalDone: r.goalDone === v ? '' : v })} className={`min-h-11 rounded-full border px-4 text-[15px] ${r.goalDone === v ? 'border-transparent bg-[#86ab90] text-[#0b1424]' : 'border-white/30'}`}>{t}</button>))}</div>}</>)
                : <p className="serif text-[24px] leading-snug">{pmDone ? 'The day is written down. Rest well.' : 'What will make today meaningful?'}</p>}
            </div></>
        )}
        <div className="mt-5 grid gap-2">
          {askMorning && !r.bad && <button className="btn gold" onClick={() => go('/morning')}>Set today’s intention</button>}
          <button className={`btn ${askMorning && !r.bad ? 'border-white/30! bg-transparent! text-cream!' : 'gold'}`} onClick={() => go('/evening')}>{pmDone ? 'Return to my reflection' : 'Reflect on my day'}</button>
        </div>
      </section>

      {r.bad ? (
        <Card title="Just these, if you can">
          {BAD_DAY.map(([k, t]) => <Check key={k} value={r['b:' + k] ? 1 : 0} onToggle={() => void put(id, { ['b:' + k]: !r['b:' + k] })}>{t}</Check>)}
          <button className="link" onClick={() => void put(id, { bad: false })}>Return to my usual day</button>
        </Card>
      ) : (
        <>
          <section className="card mb-4 grid grid-cols-2 gap-3">
            <button className="grid justify-items-center gap-2" onClick={() => go('/habits')}>
              <Ring share={ring.share} label={`${ring.done} of ${ring.target} core habits`}><span className="num serif text-[27px]">{ring.done % 1 ? Math.floor(ring.done) + '½' : ring.done}</span><span className="block text-[13px] text-soft">of {ring.target}</span></Ring><span>Habits</span></button>
            <button className="grid justify-items-center gap-2" onClick={() => go('/read')}>
              <Ring color="var(--gold)" share={target ? mins / target : mins ? 1 : 0} label={`${mins} of ${target} minutes read`}><span className="num serif text-[27px]">{mins}</span><span className="block text-[13px] text-soft">{target ? `of ${target} min` : 'min, optional'}</span></Ring><span>Reading</span></button>
          </section>

          <Card title={left.length ? 'Still open today' : 'That’s everything'} right={<button className="link py-0! text-[15px]!" onClick={() => setKind(true)}>{DAY_TYPES[type].name}</button>}>
            {ring.done >= enough && left.length > 0 && <p className="mb-1 text-soft">You’ve done enough for {type === 'work' ? 'today' : 'this kind of day'}. The rest is optional.</p>}
            {ring.done < enough && enough < core.length && <p className="mb-1 text-soft">{r.rest ? 'A rest day. ' : ''}{enough === 1 ? 'One of these' : `Any ${enough} of these`} makes a full day.</p>}
            {core.map((h) => h).sort((a, b) => Number(habitValue(a.id, d) >= 1) - Number(habitValue(b.id, d) >= 1)).map((h) => (
              <Check key={h.id} value={habitValue(h.id, d)} onToggle={() => toggleHabit(h.id, d)} sub={h.id === 'read' && mins > 0 && mins < s.readTarget ? `${s.readTarget - mins} minutes to go` : undefined}>{h.name}</Check>))}
            {(r['m.three'] as string[] | undefined)?.map((t, i) => t?.trim() && <Check key={i} value={(r.threeDone as boolean[] | undefined)?.[i] ? 1 : 0} onToggle={() => { const l = [...((r.threeDone as boolean[]) ?? [false, false, false])]; l[i] = !l[i]; void put(id, { threeDone: l.map(Boolean) }); }}>{t}</Check>)}
            {others.length > 0 && <button className="link" onClick={() => setAll(!all)} aria-expanded={all}>{all ? 'Show fewer' : `${others.length} more habits`}</button>}
            {all && others.map((h) => <Check key={h.id} value={habitValue(h.id, d)} onToggle={() => toggleHabit(h.id, d)}>{h.name}</Check>)}
          </Card>
        </>
      )}

      {(sunday || monthDue || d >= '2027-12-31') && (
        <Card>
          {sunday && <><h2>Your week is ready to look back on</h2><button className="btn main mt-3 w-full" onClick={() => go('/weekly')}>Start the Sunday review</button></>}
          {monthDue && <div className={sunday ? 'mt-4' : ''}><h2>{fmt(lastMonth + '-01', { month: 'long' })} is complete</h2><button className="btn mt-3 w-full" onClick={() => go('/month/' + lastMonth)}>Read my growth report</button></div>}
          {d >= '2027-12-31' && <><h2>You made it through {YEAR}</h2><button className="btn main mt-3 w-full" onClick={() => go('/year')}>Open my year in review</button></>}
        </Card>
      )}

      <Card title="How are you feeling?"><MoodPick id={id} k={r['e.feeling'] != null ? 'e.feeling' : 'mood'} label="Mood right now" />{r.mood == null && r['e.feeling'] == null && mood(d) != null && <p className="mt-2 text-sm text-soft">This morning: {MOODS[mood(d)! - 1]}</p>}</Card>

      {ev.length > 0 && <Card title="On the planner">{ev.map((e) => <button key={e.id} className="flex min-h-12 w-full items-center gap-4 text-left" onClick={() => go('/planner/' + d)}><span className="num w-20 shrink-0 text-soft">{e.time ? clock(e.time) : 'All day'}</span><span>{e.title}</span></button>)}</Card>}

      <section className="card mb-4 grid grid-cols-3 text-center">
        {[[st.completed, `days completed in ${YEAR}`], [st.current, 'current streak'], [st.longest, 'longest streak']].map(([n, t]) => <div key={t}><p className="num serif text-[29px] leading-none">{n}</p><p className="mx-auto mt-1.5 max-w-[11ch] text-[13px] leading-tight text-soft">{t}</p></div>)}
      </section>

      <DailyLine date={d} />

      <div className="mt-2 flex flex-wrap justify-center gap-x-6">
        {!r.bad && <button className="link text-soft!" onClick={() => { void put(id, { bad: true }); scrollTo({ top: 0, behavior: 'smooth' }); }}>Today was difficult</button>}
        {!r.bad && <button className="link text-soft!" onClick={() => { void put(id, { rest: !r.rest }); toast(r.rest ? 'Back to your usual day.' : 'A rest day. Your streak will wait for you.'); }}>{r.rest ? 'End rest day' : 'Take a rest day'}</button>}
      </div>

      {kind && <Sheet title="What kind of day is it?" onClose={() => setKind(false)}><DayTypePicker date={d} /></Sheet>}
      {reminder && <ReminderSheet id={reminder} date={rdate ?? d} />}
    </div>
  );
}

function DailyLine({ date }: { date: string }) {
  const [text, by] = lineFor(date);
  const note = getMeta<any>('note');
  useEffect(() => {
    if (!account() || note?.date === date) return;
    api('/note?date=' + date).then((r) => r.note && setMeta('note', r.note), () => {});
  }, [date]); // eslint-disable-line
  const n = note?.date === date ? note : null;
  // Every few days, an intention of your own instead of someone else's line.
  const own = dayOfYear(date) % 3 === 0 ? FUTURE.slice(0, 7).map(([k, t]) => [t, row('future')?.[k]]).filter((x) => x[1]) : [];
  const mine = own.length ? own[Math.floor(dayOfYear(date) / 3) % own.length]! : null;
  return (
    <figure className="mx-auto my-7 max-w-[34ch] text-center">
      <blockquote className="serif text-[21px] leading-snug">{n ? n.text : mine ? mine[1] : text}</blockquote>
      <figcaption className="mt-2 text-sm text-soft">{n ? n.author : mine ? `You wrote this: ${String(mine[0]).toLowerCase().replace(/^who i/, 'who I')}` : by}</figcaption>
      {n?.reflect && <p className="mt-3 text-[15px] text-soft">{n.reflect}</p>}
    </figure>
  );
}

const WHERE: Record<string, [string, string]> = {
  morning: ['Set today’s intention', '/morning'], evening: ['Start my reflection', '/evening'], reading: ['Start reading', '/read'],
  podcast: ['Log a podcast', '/read'], weekly: ['Start the review', '/weekly'], goal: ['See my goal', '/today'], noon: ['Yes, I’m looking after myself', '/today'], night: ['All done', '/today'],
};

/** Where a tapped notification lands. iPhone notifications have no buttons, so the choices are here. */
function ReminderSheet({ id, date }: { id: string; date: string }) {
  const r = reminders().find((x) => x.id === id), [label, to] = WHERE[id] ?? ['Open my planner', '/planner/' + date];
  const close = () => go('/today');
  const [time, setTime] = useState('');
  const snooze = (b: object, word: string) => api('/push/snooze', { key: `${id}@${date}`, ...b }).then(() => { toast(word); close(); }, (e) => toast(e.message));
  const act = () => {
    if (id === 'noon') void put(dayId(date), { 'h:meal': 1 });
    if (id === 'night') void put(dayId(date), { 'h:brushpm': 1, 'h:floss': 1 });
    go(to);
  };
  return (
    <Sheet title={r ? r.body : 'Coming up'} onClose={close}>
      <div className="grid gap-2">
        <button className="btn main" onClick={act}>{label}</button>
        <p className="mt-3 text-soft">Or remind me again</p>
        <div className="flex flex-wrap gap-2">{[15, 30, 60, 120].map((m) => <button key={m} className="chip" onClick={() => snooze({ minutes: m }, `I’ll remind you in ${m < 60 ? m + ' minutes' : m / 60 + (m > 60 ? ' hours' : ' hour')}.`)}>{m < 60 ? `${m} min` : `${m / 60} h`}</button>)}</div>
        <div className="flex gap-2"><input type="time" className="field flex-1" aria-label="Remind me at" value={time} onChange={(e) => setTime(e.target.value)} /><button className="btn" disabled={!time} onClick={() => snooze({ time }, `I’ll remind you at ${clock(time)}.`)}>At this time</button></div>
        <button className="link text-soft!" onClick={() => { void put(dayId(date), { ['skip:' + id]: true }); toast('Skipped for today.'); close(); }}>Skip it today</button>
      </div>
    </Sheet>
  );
}
