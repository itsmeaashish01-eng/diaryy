// Charts, drawn as SVG. One measure per chart and one hue (sage), so nothing
// relies on telling colours apart. Each answers a tap with its value, and
// each has the same numbers in a table underneath.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { addDays, diffDays, weekday } from '../../shared/time.ts';
import { dayState, habitRing } from '../lib/domain.ts';
import { fmt, short } from './kit.tsx';

export function Ring({ share, size = 112, color = 'var(--sage)', children, label }: { share: number; size?: number; color?: string; children?: ReactNode; label: string }) {
  const w = 9, r = (size - w) / 2, c = 2 * Math.PI * r, s = Math.min(1, Math.max(0, share));
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} className="absolute -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--well)" strokeWidth={w} />
        {s > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - s)} style={{ transition: 'stroke-dashoffset .8s cubic-bezier(.2,.7,.2,1)' }} />}
        {s >= 1 && <circle key="g" className="glow" cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--gold)" strokeWidth={w} opacity="0" />}
      </svg>
      <div className="text-center" aria-hidden>{children}</div>
    </div>
  );
}

const Table = ({ head, rows }: { head: string[]; rows: (string | number)[][] }) => (
  <details className="mt-2 text-sm text-soft"><summary className="min-h-11 cursor-pointer content-center">Show as a table</summary>
    <div className="max-h-64 overflow-auto"><table className="num w-full text-left"><thead><tr>{head.map((h) => <th key={h} className="py-1 font-medium">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-line">{r.map((c, j) => <td key={j} className="py-1">{c}</td>)}</tr>)}</tbody></table></div></details>
);

export interface Point { date: string; v: number | null }
export function Trend({ points, min, max, show, name, ticks }: { points: Point[]; min: number; max: number; show: (v: number) => string; name: string; ticks: number[] }) {
  const [pick, setPick] = useState<number | null>(null);
  const W = 340, H = 150, L = 8, R = 46, T = 12, B = 22;
  const have = points.filter((p) => p.v != null);
  if (have.length < 2) return <p className="py-2 text-soft">{name} will draw itself here after a couple of entries.</p>;
  const x = (i: number) => L + (i / Math.max(1, points.length - 1)) * (W - L - R), y = (v: number) => T + (1 - (v - min) / (max - min)) * (H - T - B);
  let d = '', gap = true;
  points.forEach((p, i) => { if (p.v == null) { gap = points.length < 15 || gap; return; } d += `${d && !gap ? 'L' : d ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.v).toFixed(1)}`; gap = false; });
  const near = (e: React.PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect(), px = ((e.clientX - b.left) / b.width) * W;
    let best = -1; points.forEach((p, i) => { if (p.v != null && (best < 0 || Math.abs(x(i) - px) < Math.abs(x(best) - px))) best = i; });
    setPick(best);
  };
  const lastI = points.findLastIndex((p) => p.v != null), i = pick ?? lastI, p = points[i]!;
  return (
    <div>
      <p className="num text-[15px] text-soft" aria-live="polite">{fmt(p.date, { weekday: 'short', month: 'short', day: 'numeric' })}: <span className="text-ink">{show(p.v!)}</span></p>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 w-full max-w-[460px] touch-pan-y" onPointerMove={near} onPointerDown={near} onPointerLeave={() => setPick(null)} role="img" aria-label={`${name}, ${have.length} entries. Table below.`}>
        {ticks.map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--line)" /><text x={W - R + 7} y={y(t) + 4} fontSize="11" fill="var(--soft)">{show(t)}</text></g>)}
        <path d={d} fill="none" stroke="var(--sage)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {pick != null && <line x1={x(i)} x2={x(i)} y1={T} y2={H - B} stroke="var(--soft)" strokeWidth="1" />}
        <circle cx={x(i)} cy={y(p.v!)} r="4.500" fill="var(--sage)" stroke="var(--card)" strokeWidth="2" />
        <text x={L} y={H - 5} fontSize="11" fill="var(--soft)">{short(points[0]!.date)}</text>
        <text x={W - R} y={H - 5} fontSize="11" fill="var(--soft)" textAnchor="end">{short(points.at(-1)!.date)}</text>
      </svg>
      <Table head={['Day', name]} rows={have.map((q) => [short(q.date), show(q.v!)])} />
    </div>
  );
}

export function Bars({ rows }: { rows: { name: string; share: number | null; note?: string }[] }) {
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.name}>
          <div className="mb-1 flex justify-between gap-3 text-[15px]"><span>{r.name}</span><span className="num shrink-0 text-soft">{r.note ?? (r.share == null ? 'Nothing yet' : Math.round(r.share * 100) + '%')}</span></div>
          <div className="h-2 rounded-[4px] bg-well"><div className="h-2 rounded-[4px] bg-sage" style={{ width: `${Math.round((r.share ?? 0) * 100)}%`, transition: 'width .6s' }} /></div>
        </li>
      ))}
    </ul>
  );
}

export const level = (share: number) => (share <= 0 ? 0 : share < 0.5 ? 1 : share < 0.75 ? 2 : share < 1 ? 3 : 4);
const FILL = ['var(--well)', 'var(--h1)', 'var(--h2)', 'var(--h3)', 'var(--h4)'];

export function Heatmap({ from, to, today, onOpen }: { from: string; to: string; today: string; onOpen: (d: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [pick, setPick] = useState(today < from ? from : today > to ? to : today);
  const S = 15, G = 3, start = addDays(from, -weekday(from)), weeks = Math.ceil((diffDays(start, to) + 1) / 7);
  const col = (d: string) => Math.floor(diffDays(start, d) / 7);
  useEffect(() => { const b = box.current; if (b) b.scrollLeft = col(pick) * (S + G) - b.clientWidth / 2; }, []); // eslint-disable-line
  const ring = habitRing(pick), st = dayState(pick);
  const words = pick > today ? 'Still to come' : st === 'rest' ? 'A day for resting' : `${ring.done} of ${ring.target} core habits`;
  return (
    <div>
      <div ref={box} className="scroll-x -mx-[18px] px-[18px]">
        <svg width={weeks * (S + G) + 4} height={7 * (S + G) + 20} role="img" aria-label="Habits for each day of the year"
          onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); const d = addDays(start, Math.floor((e.clientX - b.left) / (S + G)) * 7 + Math.min(6, Math.max(0, Math.floor((e.clientY - b.top - 18) / (S + G))))); if (d >= from && d <= to) setPick(d); }}>
          {Array.from({ length: 12 }, (_, m) => `${from.slice(0, 4)}-${String(m + 1).padStart(2, '0')}-01`).map((d) => <text key={d} x={(col(d) + (weekday(d) ? 1 : 0)) * (S + G)} y="11" fontSize="11" fill="var(--soft)">{fmt(d, { month: 'short' })}</text>)}
          {Array.from({ length: diffDays(from, to) + 1 }, (_, i) => addDays(from, i)).map((d) => {
            const rest = d <= today && dayState(d) === 'rest', l = d > today ? 0 : level(habitRing(d).share);
            const X = col(d) * (S + G) + 1, Y = weekday(d) * (S + G) + 18;
            return <g key={d}><rect x={X} y={Y} width={S} height={S} rx="4" fill={FILL[l]} opacity={d > today ? 0.45 : 1} stroke={d === pick ? 'var(--ink)' : 'none'} strokeWidth="1.500" />
              {rest && <circle cx={X + S / 2} cy={Y + S / 2} r="2.200" fill="var(--gold)" />}</g>;
          })}
        </svg>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-soft">
        <span className="flex items-center gap-1">Less {FILL.map((f) => <i key={f} className="inline-block h-3 w-3 rounded-[3px]" style={{ background: f }} />)} More</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-[5px] w-[5px] rounded-full bg-gold" /> Rest</span>
      </div>
      <button className="mt-1 flex min-h-12 w-full items-center text-left" onClick={() => onOpen(pick)} disabled={pick > today}>
        <span className="flex-1">{fmt(pick, { weekday: 'short', month: 'long', day: 'numeric' })}<span className="block text-sm text-soft">{words}</span></span>{pick <= today && <span className="text-sagetext">Open</span>}
      </button>
    </div>
  );
}
