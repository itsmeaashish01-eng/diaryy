// The monthly growth report and the year in review.

import { useEffect, type ReactNode } from 'react';
import { monthEnd, range } from '../../shared/time.ts';
import { DIMS, MOODS } from '../lib/content.ts';
import { END, mood, today, YEAR } from '../lib/domain.ts';
import { save } from '../lib/files.ts';
import { hours, monthlyReport, pct, yearReview } from '../lib/stats.ts';
import { put, row, useStore } from '../lib/store.ts';
import { Bars, Trend } from '../ui/charts.tsx';
import { Card, Empty, Head, monthName, Problem, short, Text, useAsync } from '../ui/kit.tsx';

function PdfButton({ make, file, label }: { make: () => Promise<Blob>; file: string; label: string }) {
  const { busy, error, run } = useAsync();
  return <><button className="btn main w-full" disabled={busy} onClick={() => run(async () => { await save(file, 'application/pdf', await make()); })}>{busy ? 'Making your PDF…' : label}</button><Problem>{error}</Problem></>;
}
const Quote = ({ date, label, children }: { date: string; label?: string; children: ReactNode }) => <blockquote className="mb-5 last:mb-0"><p className="serif text-[19px] leading-relaxed whitespace-pre-line">{children}</p><footer className="mt-1 text-sm text-soft">{[label, date.length === 7 ? monthName(date) : short(date)].filter(Boolean).join(' · ')}</footer></blockquote>;
const Themes = ({ t }: { t: { word: string; count: number }[] }) => (t.length ? <p className="serif text-[21px] leading-relaxed">{t.map((x) => x.word).join(', ')}</p> : <Empty>Not enough written yet for themes to appear.</Empty>);

export function MonthReport({ month }: { month: string }) {
  useStore();
  useEffect(() => { if (today() > monthEnd(month + '-01')) void put('month:' + month, { seen: true }); }, [month]);
  const r = monthlyReport(month), days = range(month + '-01', monthEnd(month + '-01')).filter((d) => d <= today());
  if (!r.now.days) return <><Head title={monthName(month)} back /><Empty>Nothing was recorded this month.</Empty></>;
  return (
    <div>
      <Head title={monthName(month)} back />
      <Card title="What you did">{r.achievements.length ? <ul className="list-none space-y-1.5 p-0">{r.achievements.map((a) => <li key={a}>{a}</li>)}</ul> : <Empty>A quiet month on the page.</Empty>}</Card>
      <Card title="Five parts"><Bars rows={DIMS.map((d) => ({ name: d, share: r.now.dims[d], note: r.before.days && r.before.dims[d] != null ? `${pct(r.now.dims[d])}, was ${pct(r.before.dims[d])}` : undefined }))} /></Card>
      <Card title="Mood"><Trend name="Mood" points={days.map((d) => ({ date: d, v: mood(d) }))} min={1} max={5} ticks={[1, 3, 5]} show={(v) => MOODS[Math.round(v) - 1]!} /></Card>
      {r.best.length > 0 && <Card title="Steadiest habits"><Bars rows={r.best.map((x) => ({ name: x.h.name, share: x.c.share }))} /></Card>}
      {r.hardest.length > 0 && <Card title="Hardest to fit in"><Bars rows={r.hardest.map((x) => ({ name: x.h.name, share: x.c.share }))} /></Card>}
      {r.reflections.length > 0 && <Card title="In your words">{r.reflections.map((x, i) => <Quote key={i} date={x.date} label={x.label}>{x.text}</Quote>)}</Card>}
      <Card title="What kept coming up"><Themes t={r.themes} /></Card>
      {r.observations.length > 0 && <Card title="Things that go together"><ul className="space-y-2">{r.observations.map((o) => <li key={o.id}>{o.text}</li>)}</ul><p className="mt-3 text-sm text-soft">Observations, not causes.</p></Card>}
      <Card title="For next month"><ul className="space-y-3">{r.suggestions.map((x) => <li key={x}>{x}</li>)}</ul></Card>
      <PdfButton label="Save as PDF" file={`better-me-${month}.pdf`} make={() => import('../lib/pdf.ts').then((m) => m.monthPdf(month))} />
    </div>
  );
}

export function YearReview() {
  useStore();
  const y = yearReview(), f = row('future') ?? ({} as any), over = today() >= END;
  return (
    <div>
      <section className="-mx-5 -mt-[calc(18px+env(safe-area-inset-top))] mb-6 bg-navy px-6 pt-[calc(64px+env(safe-area-inset-top))] pb-9 text-cream md:mx-0 md:mt-0 md:rounded-[26px]">
        <h1 className="text-[42px]">My year in review</h1><p className="mt-2 opacity-80">{YEAR}{over ? '' : `, so far. ${y.sum.days} ${y.sum.days === 1 ? 'day' : 'days'} in.`}</p>
        <dl className="mt-8 grid grid-cols-2 gap-y-6">{[['Reading', hours(y.sum.readMin)], ['Books', y.books.length], ['Podcasts', y.podcasts.length], ['Things learned', y.knowledgeCount], ['Days completed', y.sum.complete], ['Reflections', y.sum.reflections]].map(([k, v]) => <div key={k}><dd className="num serif m-0 text-[34px] leading-none">{v}</dd><dt className="mt-1 text-sm opacity-75">{k}</dt></div>)}</dl>
      </section>
      {y.books.length > 0 && <Card title="Books finished"><ul className="space-y-1">{y.books.map((b) => <li key={b} className="serif text-[19px]">{b}</li>)}</ul></Card>}
      {y.knowledge.length > 0 && <Card title="What you learned">{y.knowledge.map((k) => <Quote key={k.id} date={k.date} label={k.title}>{k.text || k.title}</Quote>)}</Card>}
      <Card title="Milestones">{y.milestones.length ? y.milestones.map((m) => <Quote key={m.id} date={m.date}>{m.title || m.text}</Quote>) : <Empty>Add a note of the kind “Milestone” in your knowledge journal and it will be kept here.</Empty>}</Card>
      {y.memories.length > 0 && <Card title="Best memories">{y.memories.map((m) => <Quote key={m.date} date={m.date}>{m.text}</Quote>)}</Card>}
      {y.challenges.length > 0 && <Card title="What you came through">{y.challenges.map((m) => <Quote key={m.date} date={m.date}>{m.text}</Quote>)}</Card>}
      {y.goalStory.length > 0 && <Card title="How your goals changed">{y.goalStory.map((m) => <Quote key={m.when} date={m.when}>{m.text}</Quote>)}</Card>}
      {y.entries.length > 0 && <Card title="From the journal">{y.entries.map((m, i) => <Quote key={i} date={m.date}>{m.text}</Quote>)}</Card>}
      <Card title="What kept coming up"><Themes t={y.themes} /></Card>
      {over && f.letter && <Card title="The letter you wrote"><p className="serif text-[20px] leading-relaxed whitespace-pre-line">{f.letter}</p></Card>}
      <Card title="A letter to my future self"><p className="mb-3 text-soft">What does the person opening this in a year need to hear?</p><Text id="year" k="letter" label="Letter to my future self" rows={7} big /></Card>
      <PdfButton label="Save my year as a PDF" file={`my-year-in-review-${YEAR}.pdf`} make={() => import('../lib/pdf.ts').then((m) => m.yearPdf())} />
    </div>
  );
}
