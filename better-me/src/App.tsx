// The frame: tabs, routes, lock, theme. Screens live in screens/.

import { lazy, Suspense, useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { startDesktop } from './lib/desktop.ts';
import { settings } from './lib/domain.ts';
import { lockOn, markActive, shouldLock } from './lib/lock.ts';
import { getMeta, storageFailing, useStore } from './lib/store.ts';
import { account, localOnly, startSync, syncState, watchSync } from './lib/sync.ts';
import { Asks, go, Icon, Toasts, useRoute } from './ui/kit.tsx';
import { Habits } from './screens/Habits.tsx';
import { Evening, Morning, Weekly } from './screens/Flows.tsx';
import { Journal, JournalDay } from './screens/Journal.tsx';
import { LockScreen, Welcome } from './screens/Welcome.tsx';
import { Planner } from './screens/Planner.tsx';
import { Reading } from './screens/Reading.tsx';
import { Today } from './screens/Today.tsx';
import { Profile, ReminderSettings } from './screens/Profile.tsx';
import { Progress } from './screens/Progress.tsx';
import { Future } from './screens/Future.tsx';

const MonthReport = lazy(() => import('./screens/Reports.tsx').then((m) => ({ default: m.MonthReport })));
const YearReview = lazy(() => import('./screens/Reports.tsx').then((m) => ({ default: m.YearReview })));

const TABS = [['today', 'Today', 'sun'], ['habits', 'Habits', 'check'], ['journal', 'Journal', 'book'], ['progress', 'Progress', 'chart'], ['profile', 'Profile', 'person']] as const;
const PARENT: Record<string, string> = { planner: 'today', read: 'today', future: 'journal', month: 'progress', year: 'progress', reminders: 'profile', day: 'journal' };

function useTheme() {
  const t = settings().theme;
  useLayoutEffect(() => {
    const m = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = t === 'dark' || (t === 'system' && m.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      document.querySelectorAll('meta[name=theme-color]').forEach((e) => e.setAttribute('content', dark ? '#0b1424' : '#f5efe3'));
    };
    apply(); m.addEventListener('change', apply);
    return () => m.removeEventListener('change', apply);
  }, [t]);
}

export function App() {
  useStore();
  useTheme();
  const [locked, setLocked] = useState(shouldLock);
  const [, beat] = useState(0);
  const ready = getMeta('ready') && (account() || localOnly());

  useEffect(() => { if (ready) { startSync(); void startDesktop(); } }, [!!ready]); // eslint-disable-line
  useEffect(() => {
    // Keeps the greeting, the sun and the date honest while the app stays open.
    const t = setInterval(() => beat((n) => n + 1), 30_000);
    const vis = () => { if (document.hidden) { if (lockOn() && !locked) markActive(); } else { beat((n) => n + 1); if (shouldLock()) setLocked(true); } };
    document.addEventListener('visibilitychange', vis);
    const alive = setInterval(() => { if (!document.hidden && lockOn() && !locked) markActive(); }, 20_000);
    return () => { clearInterval(t); clearInterval(alive); document.removeEventListener('visibilitychange', vis); };
  }, [locked]);

  if (locked && lockOn()) return <><LockScreen onOpen={() => setLocked(false)} /><Asks /><Toasts /></>;
  if (!ready) return <><Welcome /><Asks /><Toasts /></>;
  return <><Shell /><Asks /><Toasts /></>;
}

function Shell() {
  const { path, query } = useRoute();
  const [a = 'today', b] = path;
  useLayoutEffect(() => { scrollTo(0, 0); }, [a, b]);
  if (a === 'morning') return <Morning />;
  if (a === 'evening') return <Evening />;
  if (a === 'weekly') return <Weekly start={b} />;
  const tab = PARENT[a] ?? a;
  const screen = (() => {
    switch (a) {
      case 'habits': return <Habits />;
      case 'journal': return <Journal tab={b} />;
      case 'day': return <JournalDay date={b!} />;
      case 'future': return <Future />;
      case 'read': return <Reading />;
      case 'planner': return <Planner view={b} />;
      case 'progress': return <Progress />;
      case 'month': return <MonthReport month={b!} />;
      case 'year': return <YearReview />;
      case 'profile': return <Profile />;
      case 'reminders': return <ReminderSettings />;
      default: return <Today reminder={query.get('r')} date={query.get('d')} />;
    }
  })();
  return (
    <div className="md:flex md:justify-center">
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:h-dvh md:w-52 md:shrink-0 md:border-t-0 md:border-r md:pt-10 md:pr-4">
        <p className="serif mb-6 hidden px-3 text-xl md:block">Better Me</p>
        <ul className="mx-auto flex max-w-[560px] md:flex-col md:gap-1">
          {TABS.map(([id, name, icon]) => (
            <li key={id} className="flex-1 md:flex-none">
              <a href={`#/${id}`} aria-current={tab === id ? 'page' : undefined}
                className={`flex h-[58px] flex-col items-center justify-center gap-0.5 text-[11.500px] no-underline md:h-12 md:flex-row md:justify-start md:gap-3 md:rounded-2xl md:px-3 md:text-base ${tab === id ? 'font-semibold text-ink md:bg-well' : 'text-soft'}`}>
                <Icon name={icon} w={tab === id ? 2 : 1.500} />{name}
              </a>
            </li>
          ))}
          <li className="hidden md:block"><a href="#/planner" className={`flex h-12 items-center gap-3 rounded-2xl px-3 no-underline ${a === 'planner' ? 'bg-well font-semibold text-ink' : 'text-soft'}`}><Icon name="calendar" w={1.500} />Planner</a></li>
        </ul>
      </nav>
      <main key={a + (b ?? '')} className="fade mx-auto w-full max-w-[600px] px-5 pt-[calc(18px+env(safe-area-inset-top))] pb-[calc(100px+env(safe-area-inset-bottom))] md:mx-0 md:max-w-[680px] md:px-10 md:pt-10">
        <Trouble />
        <Suspense fallback={<p className="text-soft">Opening…</p>}>{screen}</Suspense>
      </main>
    </div>
  );
}

/** Only speaks when something needs you. Being offline is normal, and doesn't. */
function Trouble() {
  const s = useSyncExternalStore(watchSync, syncState);
  if (storageFailing()) return <p role="alert" className="mb-4 rounded-2xl bg-well px-4 py-3 text-[15px]">This device couldn’t save your last change. Free up some storage, then make a small edit to try again.</p>;
  if (s.status === 'signin') return <p role="status" className="mb-4 rounded-2xl bg-well px-4 py-3 text-[15px]">{s.message} <button className="font-semibold underline" onClick={() => go('/profile')}>Sign in</button></p>;
  return null;
}
