// Better Me as an app on a computer, installed from the Claude desktop app.
// Only there can the edition inside Claude send notifications itself, and it
// uses the same rules as the server does: one at a time, never for something
// already done. It must be running; the menu bar item keeps it so after the
// window is closed.

import { useEffect, useState } from 'react';
import iconSvg from '../../public/icons/icon.svg?raw';
import { nextDue } from '../../shared/reminders.ts';
import { wallClock } from '../../shared/time.ts';
import { CLAUDE, capability } from './claude.ts';
import { ls } from './ls.ts';
import { reminderPayload } from './reminderPayload.ts';
import { getMeta, setMeta } from './store.ts';

let desk: any = null;
const ready = CLAUDE ? capability('desktop').then((d) => { desk = d; return d; }) : Promise.resolve(null);
const NEEDS = ['notifications', 'menu-bar'];
const SENT = 'bm-sent';

const picture = (size: number, draw: (c: CanvasRenderingContext2D) => void) => {
  const el = document.createElement('canvas'); el.width = el.height = size;
  draw(el.getContext('2d')!);
  return el.toDataURL('image/png');
};
async function dockIcon() {
  const img = new Image(); img.src = 'data:image/svg+xml,' + encodeURIComponent(iconSvg); await img.decode();
  // Mac icons sit inside a margin, with their own rounded corners.
  return picture(512, (c) => { c.beginPath(); c.roundRect(50, 50, 412, 412, 92); c.clip(); c.drawImage(img, 50, 50, 412, 412); });
}
const trayIcon = () => picture(64, (c) => { c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.arc(32, 42, 15, Math.PI, 0); c.fill(); c.beginPath(); c.moveTo(5, 44); c.lineTo(59, 44); c.moveTo(32, 9); c.lineTo(32, 16); c.moveTo(10, 20); c.lineTo(15, 25); c.moveTo(54, 20); c.lineTo(49, 25); c.stroke(); });

const allowed = async () => (await desk.permissions.state('notifications')) === 'granted';

async function keepRunning() {
  if ((await desk.permissions.state('menu-bar')) !== 'granted') return;
  await desk.tray.set({ icon: trayIcon(), toolTip: 'Reminders are on', menu: [{ label: 'Open Better Me', click: () => void desk.window.show() }] });
}

let checking = false;
async function check() {
  if (checking || !getMeta('deskReminders')) return;
  checking = true;
  try {
    if (!(await allowed())) return;
    const now = Date.now(), s = reminderPayload();
    let sent: Record<string, number> = {};
    try { sent = JSON.parse(ls.get(SENT) ?? '{}'); } catch { /* start again */ }
    for (const k in sent) if (sent[k]! < now - 3 * 86_400_000) delete sent[k];
    const times = Object.values(sent), day = wallClock(now, s.tz).date;
    const due = nextDue(s, now, new Set(Object.keys(sent)), Math.max(0, ...times), times.filter((t) => wallClock(t, s.tz).date === day).length);
    if (!due) return;
    ls.set(SENT, JSON.stringify({ ...sent, [due.key]: now })); // noted first: a missed one is kinder than a repeated one
    await desk.notification.show({ body: due.body ? `${due.title} ${due.body}`.slice(0, 300) : due.title });
  } catch (e) { console.warn('reminder', e); } finally { checking = false; }
}

export async function startDesktop() {
  await ready;
  if (!desk?.window) return;
  void dockIcon().then((i) => desk.app.dock.setIcon(i)).catch(() => {});
  // Always the same options: different ones would rebuild the window each time.
  void desk.window.setOptions({ width: 1080, height: 820, minWidth: 360, minHeight: 560 }).catch(() => {});
  if (getMeta('deskReminders')) void keepRunning().catch(() => {});
  setInterval(() => void check(), 20_000);
  void check();
}

/** Call from a click: the system asks for permission. */
export async function deskReminders(on: boolean) {
  if (!on) { await setMeta('deskReminders', undefined); await desk.tray.remove().catch(() => {}); return; }
  await desk.permissions.request(NEEDS);
  if (!(await allowed())) {
    await desk.permissions.manage().catch(() => {});
    if (!(await allowed())) throw new Error('Notifications aren’t allowed yet. Turn them on in this app’s Permissions.');
  }
  await setMeta('deskReminders', true);
  await keepRunning().catch(() => {});
  await desk.notification.show({ body: 'Reminders are on. They’ll look like this.' });
}

type Place = 'no' | 'app' | 'available' | 'installed';
/** Where this is running, for the parts of the screen that depend on it. */
export function useDesktop() {
  const [place, set] = useState<Place>('no'), [allowedNow, setAllowed] = useState(false);
  useEffect(() => {
    let live = true;
    void ready.then(async () => {
      const at: Place = desk?.notification ? 'app' : await desk?.install?.state?.().catch(() => 'no') ?? 'no';
      const ok = at === 'app' && (await allowed().catch(() => false));
      if (live) { set((at as string) === 'unavailable' ? 'no' : at); setAllowed(ok); }
    });
    return () => { live = false; };
  }, [getMeta('deskReminders')]); // eslint-disable-line
  return {
    place, on: !!getMeta('deskReminders') && allowedNow,
    /** Straight from a click, or it is refused. */
    install: () => (place === 'installed' ? desk.install.open?.() : desk.install.request()) as Promise<string>,
  };
}
