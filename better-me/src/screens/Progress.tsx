// How it's going, in parts. Deliberately no single overall score.

import { useState } from 'react';
import { addDays } from '../../shared/time.ts';
import { DIMS, MOODS } from '../lib/content.ts';
import { END, mood, sleep, START, today, YEAR } from '../lib/domain.ts';
import { hours, liveDays, observations, pct, rankHabits, shiftSpan, spanOf, summarize, type Period } from '../lib/stats.ts';
import { useStore } from '../lib/store.ts';
import { Bars, Heatmap, Trend } from '../ui/charts.tsx';
import { Card, Chips, Empty, fmt, go, Head, Icon, Line, short } from '../ui/kit.tsx';

export function Progress() {
  useStore();
  const t = today();
  const [p, setP] = useState<Period>('week'), [at, setAt] = useState(t), [all, setAll] = useState(false);
  const span = spanOf(p, at), prev = spanOf(p, shiftSpan(p, at, -1));
  const now = summarize(span), was = summarize(prev), days = liveDays(span), ranked = rankHabits(span, p === 'day' ? 1 : p === 'week' ? 2 : 4);
  const seen = observations(liveDays({ from: addDays(t, -119), to: t }));
  const title = p === 'day' ? fmt(at) : p === 'week' ? `${short(span.from)} to ${short(span.to)}` : p === 'month' ? fmt(at, { month: 'long', year: 'numeric' }) : at.slice(0, 4);
  // Only compare like with like: a half-finished week against a whole one misleads.
  const comparable = was.days > 0 && p !== 'year';
  const per = (n: number, d: number) => (d ? n / d : 0);
  const change = (a: number | null, b: number | null, show: (x: number) => string) => {
    if (!comparable || a == null || b == null) return null;
    return Math.abs(a - b) < 1e-9 ? 'Same as before' : `${show(b)} before`;
  };
  const partial = now.days !== was.days;
  const stats: [string, string, string | null][] = [
    ['Reading', hours(now.readMin), change(now.readMin, was.readMin, hours)], ['Podcasts', String(now.podcasts), change(now.podcasts, was.podcasts, String)],
    ['Exercise', `${now.exercise} ${now.exercise === 1 ? 'day' : 'days'}`, change(now.exercise, was.exercise, String)], ['Goals completed', now.goalsSet ? `${now.goalsDone} of ${now.goalsSet}` : '–', change(now.goalsDone, was.goalsDone, String)],
    ['Self-care', pct(now.selfCare), change(now.selfCare, was.selfCare, pct)], ['Days completed', `${now.complete} of ${now.days}`, change(now.complete, was.complete, String)],
    ['Average sleep', now.sleep == null ? '–' : now.sleep.toFixed(1) + ' h', change(now.sleep, was.sleep, (x) => x.toFixed(1) + ' h')], ['Average mood', now.mood == null ? '–' : MOODS[Math.round(now.mood) - 1]!, was.mood != null && comparable ? `${MOODS[Math.round(was.mood) - 1]} before` : null],
  ];
  return (
    <div>
      <Head title="Progress" />
      <Card title={`${YEAR}, day by day`}><Heatmap from={START} to={END} today={t} onOpen={(d) => go('/day/' + d)} /></Card>
      <div className="mb-2"><Chips wrap label="Period" value={p} onPick={(v) => { setP(v); setAt(t); }} options={[['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['year', 'Year']]} /></div>
      <div className="mb-3 flex items-center"><h2 className="flex-1">{title}</h2>
        <button className="grid h-11 w-11 place-items-center" aria-label={`Previous ${p}`} onClick={() => setAt(shiftSpan(p, at, -1))}><Icon name="left" size={20} /></button>
        <button className="grid h-11 w-11 place-items-center disabled:opacity-25" aria-label={`Next ${p}`} disabled={span.to >= t} onClick={() => setAt(shiftSpan(p, at, 1))}><Icon name="right" size={20} /></button></div>
      {!now.days ? <Card><Empty>Nothing recorded for this {p}.</Empty></Card> : (
        <>
          <Card><dl className="grid grid-cols-2 gap-x-4 gap-y-5">{stats.map(([k, v, c]) => <div key={k}><dt className="text-sm text-soft">{k}</dt><dd className="num serif m-0 text-[25px] leading-tight">{v}</dd>{c && <dd className="num m-0 text-[13px] text-soft">{c}</dd>}</div>)}</dl>
            {comparable && partial && <p className="mt-4 text-sm text-soft">This {p} has {now.days} {now.days === 1 ? 'day' : 'days'} so far; the one before has {was.days}. Per day, you read {Math.round(per(now.readMin, now.days))} minutes now and {Math.round(per(was.readMin, was.days))} then.</p>}</Card>
          <Card title="Five parts of a life"><p className="mb-4 text-soft">How often the habits in each part happened. It describes your days, not your worth.</p><Bars rows={DIMS.map((d) => ({ name: d, share: now.dims[d] }))} /></Card>
          {p !== 'day' && <><Card title="Mood"><Trend name="Mood" points={days.map((d) => ({ date: d, v: mood(d) }))} min={1} max={5} ticks={[1, 3, 5]} show={(v) => MOODS[Math.round(v) - 1]!} /></Card>
            <Card title="Sleep"><Trend name="Sleep" points={days.map((d) => ({ date: d, v: sleep(d) }))} min={0} max={Math.max(10, ...days.map((d) => sleep(d) ?? 0))} ticks={[0, 4, 8]} show={(v) => v + ' h'} /></Card></>}
          <Card title="Habits">
            {!ranked.length ? <Empty>A few more days, and patterns will show here.</Empty> : <>
              {ranked.length >= 4 && p !== 'day' && <p className="mb-4 text-soft">Steadiest: {ranked[0]!.h.name.toLowerCase()}. Hardest to fit in lately: {(ranked.filter((x) => x.h.core).at(-1) ?? ranked.at(-1)!).h.name.toLowerCase()}.</p>}
              <Bars rows={(all ? ranked : ranked.slice(0, 6)).map((x) => ({ name: x.h.name, share: x.c.share, note: `${Math.round(x.c.share * 100)}%` }))} />
              {ranked.length > 6 && <button className="link mt-2" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${ranked.length}`}</button>}</>}
          </Card>
        </>
      )}
      <Card title="Things that go together">
        {!seen.length ? <Empty>After two weeks or so of moods, anything that tends to appear alongside better or harder days will be noted here.</Empty> : <ul className="space-y-3">{seen.map((o) => <li key={o.id}>{o.text} <span className="text-sm text-soft">({o.n} days)</span></li>)}</ul>}
        {seen.length > 0 && <p className="mt-4 text-sm text-soft">These are observations, not causes. A good day may bring the habit, rather than the other way round.</p>}
      </Card>
      <Card title="Look back">
        <Line title="This week’s review" onClick={() => go('/weekly')} />
        {Array.from({ length: 12 }, (_, i) => `${YEAR}-${String(12 - i).padStart(2, '0')}`).filter((m) => m <= t.slice(0, 7)).map((m) => <Line key={m} title={`${fmt(m + '-01', { month: 'long' })} growth report`} onClick={() => go('/month/' + m)} />)}
        <Line title="My year in review" sub={t < END ? 'Filling up as you go. Complete on December 31.' : undefined} onClick={() => go('/year')} />
      </Card>
    </div>
  );
}
