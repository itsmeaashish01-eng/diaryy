// The small pieces every screen is made from.

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { CLAUDE, capability } from '../lib/claude.ts';
import { patientHint } from '../lib/domain.ts';
import { field, put, useStore } from '../lib/store.ts';

// ---- where we are

export const go = (to: string) => { location.hash = to; };
export const back = () => { if (history.length > 1) history.back(); else go('/today'); };
export function useRoute() {
  const read = () => location.hash.replace(/^#/, '') || '/today';
  const [r, set] = useState(read);
  useEffect(() => { const f = () => set(read()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const [path, q] = r.split('?');
  return { path: path!.split('/').filter(Boolean), query: new URLSearchParams(q) };
}

// ---- dates in words

const at = (d: string) => new Date(d + 'T12:00:00Z');
export const fmt = (d: string, o: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric' }) => at(d).toLocaleDateString('en-US', { timeZone: 'UTC', ...o });
export const short = (d: string) => fmt(d, { month: 'short', day: 'numeric' });
export const monthName = (m: string) => fmt(m + '-01', { month: 'long', year: 'numeric' });
export const clock = (hhmm: string) => new Date(`2027-01-01T${hhmm}:00Z`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });

// ---- icons: one weight, drawn for this app

const PATHS = {
  sun: 'M3 17h18M6.5 17a5.5 5.5 0 0 1 11 0M12 5.5V8M5.2 9.2l1.6 1.6M18.8 9.2l-1.6 1.6M8 20.5h8',
  check: 'M4.5 12.5l5 5 10-11', book: 'M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zm0 0v13',
  chart: 'M4 20h16M7 16v-4M12 16V7M17 16v-6', person: 'M12 12a3.8 3.8 0 1 0 0-7.6 3.8 3.8 0 0 0 0 7.6zM4.8 20c.8-3.6 3.7-5.4 7.2-5.4s6.4 1.8 7.2 5.4',
  calendar: 'M5 6.5h14a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7.500a1 1 0 0 1 1-1zM4 10.500h16M8 4v4M16 4v4',
  left: 'M14.500 5.500L8 12l6.500 6.500', right: 'M9.500 5.500L16 12l-6.500 6.500', close: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14',
  mic: 'M12 14.500a3 3 0 0 0 3-3v-5a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3zM6 11.500a6 6 0 0 0 12 0M12 17.500V21', play: 'M8 5.500v13l10.500-6.500z', pause: 'M8.500 6v12M15.500 6v12',
  moon: 'M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z', search: 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM15.500 15.500L20 20', lock: 'M6.500 11h11v9h-11zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
} as const;
export const Icon = ({ name, size = 24, w = 1.6 }: { name: keyof typeof PATHS; size?: number; w?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={PATHS[name]} /></svg>
);

// ---- text that saves itself

const flushers = new Set<() => void>();
export const flushAll = () => flushers.forEach((f) => f());
if (typeof window !== 'undefined') { addEventListener('pagehide', flushAll); document.addEventListener('visibilitychange', flushAll); }

interface TextProps { id: string; k: string; label: string; placeholder?: string; rows?: number; big?: boolean; voice?: boolean; index?: number; autoFocus?: boolean; onSaved?: (v: string) => void; fallback?: string }

/** Bound to one field of one record. Saves half a second after typing stops, on blur, and when the app is put away. */
export function Text({ id, k, label, placeholder, rows = 1, big, voice = true, index, autoFocus, onSaved, fallback = '' }: TextProps) {
  useStore();
  const raw = field<any>(id, k);
  const stored = String((index == null ? raw : raw?.[index]) ?? fallback);
  const [v, setV] = useState(stored);
  const el = useRef<HTMLTextAreaElement>(null);
  const live = useRef({ v, stored, timer: 0 as any, dirty: false });
  live.current.v = v; live.current.stored = stored;

  const save = useCallback(() => {
    clearTimeout(live.current.timer);
    if (!live.current.dirty) return;
    live.current.dirty = false;
    const text = live.current.v;
    if (index == null) void put(id, { [k]: text });
    else {
      const list = [...((field<any[]>(id, k) as any[]) ?? [])];
      while (list.length <= index) list.push('');
      list[index] = text;
      void put(id, { [k]: list });
    }
    onSaved?.(text);
  }, [id, k, index]); // eslint-disable-line

  useEffect(() => { flushers.add(save); return () => { save(); flushers.delete(save); }; }, [save]);
  useEffect(() => { if (!live.current.dirty) setV(stored); }, [stored]); // arrived from another device
  useEffect(() => { const t = el.current; if (t) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; } }, [v]);
  useEffect(() => { if (autoFocus) el.current?.focus({ preventScroll: true }); }, [autoFocus]);

  const edit = (t: string) => { live.current.dirty = true; live.current.v = t; setV(t); clearTimeout(live.current.timer); live.current.timer = setTimeout(save, 500); };
  const mic = useDictation((t) => edit((live.current.v ? live.current.v.replace(/\s+$/, '') + ' ' : '') + t));
  return (
    <div>
      <div className="relative">
        <textarea ref={el} rows={rows} className={`field ${big ? 'big' : ''} ${voice && mic.ok ? 'pr-12' : ''}`} aria-label={label} placeholder={placeholder} value={v}
          onChange={(e) => edit(e.target.value)} onBlur={save} />
        {voice && mic.ok && (
          <button type="button" onClick={mic.toggle} aria-label={mic.on ? 'Stop dictation' : `Dictate: ${label}`} aria-pressed={mic.on}
            className={`absolute right-0.5 bottom-0.5 grid h-11 w-11 place-items-center rounded-full ${mic.on ? 'text-goldtext' : 'text-soft'}`}><Icon name="mic" size={21} /></button>
        )}
      </div>
      {mic.on && <p className="mt-1 text-sm text-goldtext" role="status">Listening…</p>}
      {mic.error && <p className="mt-1 text-sm text-soft">{mic.error}</p>}
      {patientHint(v) && <p className="mt-1.5 text-sm text-goldtext" role="status">This may identify a patient. Please leave out names, dates of birth and record numbers.</p>}
    </div>
  );
}

let claudeMic: any = null;
if (CLAUDE) void capability('dictation').then((d) => { claudeMic = d; });

/** Claude's own dictation, where its page offers one. Phones have the keyboard's microphone. */
function useClaudeDictation(onText: (t: string) => void) {
  const [on, setOn] = useState(false), [error, setError] = useState('');
  const cb = useRef(onText), off = useRef<(() => void)[]>([]);
  cb.current = onText;
  const end = () => { off.current.forEach((f) => f?.()); off.current = []; setOn(false); };
  useEffect(() => () => { if (off.current.length) { off.current.forEach((f) => f?.()); void claudeMic?.stop?.(); } }, []);
  const toggle = () => {
    if (on) { void Promise.resolve(claudeMic.stop()).finally(end); return; }
    setError('');
    const started = claudeMic.start(); // first, straight from the tap
    off.current = [claudeMic.onFinal((e: any) => cb.current(String(e.text).trim())), claudeMic.onState((e: any) => { if (e.state === 'idle' && e.reason) end(); })];
    setOn(true);
    Promise.resolve(started).catch(() => { end(); setError('Dictation isn’t available here. The microphone on your keyboard works everywhere.'); });
  };
  return { ok: !!claudeMic, on, toggle, error };
}
const useDictation = CLAUDE ? useClaudeDictation : useBrowserDictation;

function useBrowserDictation(onText: (t: string) => void) {
  const SR = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
  const [on, setOn] = useState(false), [error, setError] = useState('');
  const rec = useRef<any>(null), cb = useRef(onText);
  cb.current = onText;
  useEffect(() => () => rec.current?.abort(), []);
  const toggle = () => {
    if (on) { rec.current?.stop(); return; }
    setError('');
    const r = (rec.current = new SR());
    r.lang = navigator.language || 'en-US'; r.continuous = true; r.interimResults = false;
    r.onresult = (e: any) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) cb.current(e.results[i][0].transcript.trim()); };
    r.onerror = (e: any) => { if (e.error !== 'aborted' && e.error !== 'no-speech') setError('Dictation isn’t available here. The microphone on your keyboard works everywhere.'); };
    r.onend = () => setOn(false);
    try { r.start(); setOn(true); } catch { setError('Dictation isn’t available here. The microphone on your keyboard works everywhere.'); }
  };
  return { ok: !!SR, on, toggle, error };
}

// ---- choices

export function Chips<T extends string>({ value, options, onPick, label, wrap }: { value?: T; options: [T, string][]; onPick: (v: T) => void; label: string; wrap?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className={wrap ? 'flex flex-wrap gap-2' : 'scroll-x -mx-5 flex gap-2 px-5'}>
      {options.map(([v, t]) => <button key={v} type="button" role="radio" aria-checked={value === v} className="chip shrink-0" onClick={() => onPick(v)}>{t}</button>)}
    </div>
  );
}
export const YesNo = ({ value, onPick, label, none }: { value?: string; onPick: (v: string) => void; label: string; none?: string }) => (
  <Chips wrap label={label} value={value} onPick={onPick} options={[['yes', 'Yes'], ['partly', 'Partly'], ['no', 'Not today'], ...(none ? [['none', none] as [string, string]] : [])]} />
);

export function Check({ value, onToggle, children, sub }: { value: number; onToggle: () => void; children: ReactNode; sub?: ReactNode }) {
  return (
    <button type="button" role="checkbox" aria-checked={value >= 1 ? true : value > 0 ? 'mixed' : false} onClick={onToggle}
      className="flex min-h-[50px] w-full items-center gap-3.5 bg-transparent py-2 text-left">
      <span className="tick" aria-hidden><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="var(--card)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8.500l3.400 3.400L13 4.800" /></svg></span>
      <span className={`flex-1 ${value >= 1 ? 'text-soft' : ''}`}>{children}{sub && <span className="block text-sm text-soft">{sub}</span>}</span>
    </button>
  );
}
export const Switch = ({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) => <button type="button" role="switch" aria-checked={on} aria-label={label} className="switch" onClick={() => set(!on)} />;
export const Line = ({ title, sub, children, onClick }: { title: ReactNode; sub?: ReactNode; children?: ReactNode; onClick?: () => void }) => {
  const inner = <><span className="min-w-0 flex-1">{title}{sub && <span className="block text-sm text-soft">{sub}</span>}</span>{children}{onClick && !children && <span className="text-soft"><Icon name="right" size={18} /></span>}</>;
  const c = 'flex min-h-[54px] w-full items-center gap-3 border-b border-line py-2.5 text-left last:border-0';
  return onClick ? <button type="button" className={c} onClick={onClick}>{inner}</button> : <div className={c}>{inner}</div>;
};

// ---- structure

export const Head = ({ title, back: b, right }: { title: string; back?: boolean; right?: ReactNode }) => (
  <header className="mb-5 flex min-h-11 items-center gap-1">
    {b && <button className="-ml-3 grid h-11 w-11 place-items-center" aria-label="Back" onClick={back}><Icon name="left" /></button>}
    <h1 className="flex-1">{title}</h1>{right}
  </header>
);
export const Card = ({ title, children, right, className = '' }: { title?: string; children: ReactNode; right?: ReactNode; className?: string }) => (
  <section className={`card mb-4 ${className}`}>{title && <div className="mb-2 flex items-center justify-between gap-3"><h2>{title}</h2>{right}</div>}{children}</section>
);
export const Empty = ({ children }: { children: ReactNode }) => <p className="py-2 text-soft">{children}</p>;

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = ''; }; }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current.close(); }}
      className="sheet fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[88dvh] w-full max-w-[560px] overflow-y-auto rounded-t-[26px] border-0 bg-bg p-0 text-ink backdrop:bg-black/45 md:bottom-auto md:top-[8dvh] md:rounded-[26px]">
      <div className="px-5 pt-4 pb-[calc(24px+env(safe-area-inset-bottom))]">
        <div className="mb-3 flex items-center"><h2 id={id} className="flex-1">{title}</h2>
          <button className="-mr-2 grid h-11 w-11 place-items-center text-soft" aria-label="Close" onClick={() => ref.current!.close()}><Icon name="close" size={22} /></button></div>
        {children}
      </div>
    </dialog>
  );
}

// ---- a word at the bottom of the screen, with a way to undo

type ToastMsg = { text: string; undo?: () => void; key: number };
let showToast: (t: ToastMsg) => void = () => {};
export const toast = (text: string, undo?: () => void) => showToast({ text, undo, key: Date.now() });
export function Toasts() {
  const [t, set] = useState<ToastMsg | null>(null);
  showToast = set;
  useEffect(() => { if (!t) return; const x = setTimeout(() => set(null), t.undo ? 7000 : 3600); return () => clearTimeout(x); }, [t]);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(92px+env(safe-area-inset-bottom))] z-50 flex justify-center px-5">
      {t && <div key={t.key} className="rise pointer-events-auto flex min-h-12 max-w-[520px] items-center gap-4 rounded-full bg-ink px-5 py-2 text-[15px] text-bg">
        {t.text}{t.undo && <button className="min-h-11 font-semibold underline underline-offset-4" onClick={() => { t.undo!(); set(null); }}>Undo</button>}</div>}
    </div>
  );
}

// A question with two answers. Browsers' own confirm() is blocked inside Claude.
type Asked = { text: string; yes: string; answer: (v: boolean) => void };
let showAsk: (a: Asked | null) => void = () => {};
export const ask = (text: string, yes: string) => new Promise<boolean>((answer) => showAsk({ text, yes, answer }));
export function Asks() {
  const [a, set] = useState<Asked | null>(null);
  showAsk = set;
  const end = (v: boolean) => { a!.answer(v); set(null); };
  return a && <Sheet title="Are you sure?" onClose={() => end(false)}><p className="mb-5">{a.text}</p><div className="grid gap-2"><button className="btn main" onClick={() => end(true)}>{a.yes}</button><button className="btn" onClick={() => end(false)}>Cancel</button></div></Sheet>;
}

export function useAsync() {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const run = async (f: () => Promise<unknown>) => { setBusy(true); setError(''); try { await f(); return true; } catch (e) { setError(e instanceof Error ? e.message : String(e)); return false; } finally { setBusy(false); } };
  return { busy, error, run, setError };
}
export const Problem = ({ children }: { children?: ReactNode }) => (children ? <p role="alert" className="my-3 rounded-2xl bg-well px-4 py-3 text-[15px]">{children}</p> : null);
