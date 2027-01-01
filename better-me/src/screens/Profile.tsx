// Settings, privacy, reminders, and the way out with all your data.

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { DEFAULT_REMINDERS, planDay, type Reminder } from '../../shared/reminders.ts';
import { wallClock, toHHMM } from '../../shared/time.ts';
import { deviceTz, doneReminders, reminders, settings, today, zone, type Settings } from '../lib/domain.ts';
import { CLAUDE } from '../lib/claude.ts';
import { deskReminders, useDesktop } from '../lib/desktop.ts';
import { backup, habitsCsv, journalCsv, remindersIcs, restoreBackup, save } from '../lib/files.ts';
import { enableLock, lockAvailable, lockOn } from '../lib/lock.ts';
import { reminderPayload } from '../lib/reminderPayload.ts';
import { add, getMeta, put, remove, restore, setMeta, useStore } from '../lib/store.ts';
import { account, api, changePassword, deleteAccount, dropPush, enablePush, isIOS, isStandalone, logout, sync, syncState, watchSync } from '../lib/sync.ts';
import { AccountForm, SaveCode } from './Welcome.tsx';
import { DayPicker } from './Habits.tsx';
import { ask, Card, Chips, clock, go, Head, Icon, Line, Problem, Sheet, Switch, toast, useAsync } from '../ui/kit.tsx';

const set = (v: Partial<Settings>) => void put('settings', v as any);

export function Profile() {
  useStore();
  const s = settings(), acc = account(), sy = useSyncExternalStore(watchSync, syncState);
  const [sheet, setSheet] = useState<'name' | 'signin' | 'password' | 'delete' | 'note' | null>(null);
  const [canLock, setCanLock] = useState(false), file = useRef<HTMLInputElement>(null);
  const { busy, error, run } = useAsync();
  useEffect(() => { if (!CLAUDE) void lockAvailable().then(setCanLock); }, []);
  const desk = useDesktop();
  const at = getMeta<number>('syncedAt'), day = today();
  const status = !acc ? 'On this device only' : sy.status === 'syncing' ? 'Syncing…' : sy.status === 'offline' ? 'Offline. Changes are saved here and will sync later.' : sy.status === 'signin' ? 'Signed out' : sy.status === 'error' ? 'Couldn’t sync. Will try again.' : at ? `Synced at ${new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Not synced yet';
  const pdf = () => run(async () => { await save(`better-me-journal-${day}.pdf`, 'application/pdf', await (await import('../lib/pdf.ts')).journalPdf()); });
  return (
    <div>
      <Head title="Profile" />
      <Card>
        <Line title={s.name || 'Your name'} sub={CLAUDE ? 'Your private journal in Claude' : acc?.email ?? 'No account on this device'} onClick={() => setSheet('name')} />
        <Line title="My future self" sub="Who you’re becoming, and the sealed letter" onClick={() => go('/future')} />
        <Line title="Planner" onClick={() => go('/planner')} />
      </Card>
      {(!acc || sy.status === 'signin') && <Card title={acc ? 'Sign in again' : 'Add an account'}><p className="mb-3 text-soft">{acc ? 'Your journal is still here. Signing in resumes syncing.' : 'This turns on reminders, backup and your Mac. Everything already here comes along, encrypted first.'}</p><button className="btn main w-full" onClick={() => setSheet('signin')}>{acc ? 'Sign in' : 'Create or sign in'}</button></Card>}
      {(desk.place === 'available' || desk.place === 'installed') && <Card title="On this computer"><p className="mb-3 text-soft">As an app, Better Me has its own window and icon, and can send your reminders.</p><button className="btn main w-full" onClick={() => void desk.install().then((r) => { if (r === 'failed' || r === 'unavailable') toast('That didn’t work. Use “Install as app” in this page’s menu.'); else if (r === 'installed') toast('Installing. Find Better Me among your apps.'); }, () => toast('That didn’t work. Use “Install as app” in this page’s menu.'))}>{desk.place === 'installed' ? 'Open the app' : 'Install as an app'}</button></Card>}
      <Card title="Reminders"><Line title="Times and quiet hours" sub={`${reminders().filter((r) => r.enabled).length} on`} onClick={() => go('/reminders')} /></Card>
      <Card title="Appearance"><Chips wrap label="Appearance" value={s.theme} onPick={(theme) => set({ theme })} options={[['system', 'Match device'], ['light', 'Light'], ['dark', 'Dark']]} /></Card>
      <Card title="My day">
        <Line title="Reading goal" sub="On a regular day"><Step value={s.readTarget} step={5} min={5} max={240} unit="min" onSet={(readTarget) => set({ readTarget })} /></Line>
        <Line title="Overnight shift" sub="How much later reminders move"><Step value={s.nightShift} step={1} min={4} max={14} unit="h" onSet={(nightShift) => set({ nightShift })} /></Line>
        <Line title="A new day begins at" sub="Before this, it’s still yesterday"><input type="time" className="field w-40! shrink-0" aria-label="A new day begins at" value={s.dayStart} onChange={(e) => e.target.value && e.target.value <= '08:00' && set({ dayStart: e.target.value })} /></Line>
      </Card>
      <Card title="Privacy">
        <p className="mb-2 text-soft">Your journal is encrypted on this device with a key only you hold. {CLAUDE ? 'Only the encrypted copy is kept in your Claude account, so Claude can’t read what you write. There is no advertising or tracking.' : 'The server can see reminder times and which are done, and nothing you’ve written. There is no AI service, advertising or tracking in this app.'}</p>
        {(canLock || lockOn()) && <Line title={isIOS() ? 'Unlock with Face ID or Touch ID' : 'Unlock with Touch ID'} sub="Asked after two minutes away"><Switch label="Biometric lock" on={lockOn()} set={(v) => run(async () => { if (v) await enableLock(s.name).catch((e) => { throw new Error(e.name === 'NotAllowedError' ? 'The lock wasn’t set up.' : e.message); }); else await setMeta('lock', undefined); })} /></Line>}
        {acc && <Line title="Change password" onClick={() => setSheet('password')} />}
        {acc && !CLAUDE && <Line title="Sign out other devices" onClick={() => void api('/auth/logout-others', {}).then(() => toast('Every other device is signed out.'), (e) => toast(e.message))} />}
      </Card>
      <Card title="My data">
        <Line title="Sync" sub={status}>{acc && <button className="btn small" onClick={() => void sync()}>Sync now</button>}</Line>
        <Line title="Journal as PDF" onClick={pdf} />
        <Line title="Journal as CSV" onClick={() => void run(() => save(`better-me-journal-${day}.csv`, 'text/csv', journalCsv()))} />
        <Line title="Habits as CSV" onClick={() => void run(() => save(`better-me-habits-${day}.csv`, 'text/csv', habitsCsv()))} />
        <Line title="Full backup (JSON)" sub="Readable by anyone who has the file, sealed letter included" onClick={() => void run(() => save(`better-me-backup-${day}.json`, 'application/json', backup()))} />
        <Line title="Restore from a backup" sub="Merges in. Newer entries are kept." onClick={() => file.current!.click()} />
        <input ref={file} type="file" accept="application/json,.json" className="hidden" aria-label="Backup file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void run(async () => { const n = await restoreBackup(await f.text()); toast(`Restored ${n} records.`); }); }} />
        {busy && <p className="text-soft">One moment…</p>}<Problem>{error}</Problem>
      </Card>
      {acc && !CLAUDE && <Card title="A daily note from Claude"><p className="mb-3 text-soft">A scheduled Claude task can leave a few words on your Today screen each morning. It can only write that note. It can’t read anything here.</p><button className="btn" onClick={() => setSheet('note')}>Set it up</button></Card>}
      <div className="flex justify-between px-1">{acc && <button className="link" onClick={async () => { if (!(await ask('Sign out and remove the journal from this device? The synced copy stays safe.', 'Sign out'))) return; await sync(); if (syncState().status === 'idle' || (await ask('Some changes haven’t synced. Sign out and lose them?', 'Sign out anyway'))) void logout(); }}>Sign out</button>}{acc && <button className="link text-soft!" onClick={() => setSheet('delete')}>Delete account</button>}</div>

      {sheet === 'name' && <Sheet title="Your name" onClose={() => setSheet(null)}><input className="field" aria-label="Your name" defaultValue={s.name} onChange={(e) => set({ name: e.target.value.trim() })} /><p className="mt-3 text-sm text-soft">Used in greetings, and in the title of the morning and evening reminders.</p></Sheet>}
      {sheet === 'signin' && <AccountSheet onClose={() => setSheet(null)} />}
      {sheet === 'password' && <PasswordSheet onClose={() => setSheet(null)} />}
      {sheet === 'delete' && <DeleteSheet onClose={() => setSheet(null)} />}
      {sheet === 'note' && <NoteTokenSheet onClose={() => setSheet(null)} />}
    </div>
  );
}

const Step = ({ value, step, min, max, unit, onSet }: { value: number; step: number; min: number; max: number; unit: string; onSet: (n: number) => void }) => (
  <span className="flex items-center"><button className="h-11 w-11 text-xl" aria-label={`Less ${unit}`} onClick={() => onSet(Math.max(min, value - step))}>−</button><span className="num min-w-14 text-center">{value} {unit}</span><button className="h-11 w-11 text-xl" aria-label={`More ${unit}`} onClick={() => onSet(Math.min(max, value + step))}>+</button></span>
);

function AccountSheet({ onClose }: { onClose: () => void }) {
  const [srv, setSrv] = useState({ signupOpen: false, needsCode: false }), [mode, setMode] = useState<'create' | 'signin' | 'recover'>('signin'), [made, setMade] = useState<any>(null);
  useEffect(() => { api('/auth/state').then((x) => { setSrv(x); if (x.signupOpen) setMode('create'); }, () => {}); }, []);
  const done = () => { onClose(); toast('You’re signed in.'); };
  return <Sheet title="Account" onClose={onClose}>{made ? <SaveCode made={made} onDone={done} /> : <AccountForm key={mode} mode={mode} needsCode={srv.needsCode} onMode={setMode} onMade={setMade} onIn={done} />}</Sheet>;
}
function PasswordSheet({ onClose }: { onClose: () => void }) {
  const { busy, error, run, setError } = useAsync(); const [a, setA] = useState(''), [b, setB] = useState('');
  return <Sheet title="Change password" onClose={onClose}><form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (b.length < 10) { setError('Use at least ten characters.'); return; } void run(async () => { await changePassword(a, b); onClose(); toast(CLAUDE ? 'Password changed.' : 'Password changed. Other devices need to sign in again.'); }); }}>
    <label>Current password<input type="password" className="field mt-1" autoComplete="current-password" required value={a} onChange={(e) => setA(e.target.value)} /></label><label>New password<input type="password" className="field mt-1" autoComplete="new-password" required value={b} onChange={(e) => setB(e.target.value)} /></label>
    <Problem>{error}</Problem><p className="text-sm text-soft">Your recovery code stays the same.</p><button className="btn main" disabled={busy}>{busy ? 'One moment…' : 'Change password'}</button></form></Sheet>;
}
function DeleteSheet({ onClose }: { onClose: () => void }) {
  const { busy, error, run } = useAsync(); const [pw, setPw] = useState('');
  return <Sheet title="Delete account" onClose={onClose}><p className="mb-4">This erases your journal from the server and from this device. It can’t be undone. Save a full backup first if you might want it.</p><form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void run(() => deleteAccount(pw)); }}><label>Password<input type="password" className="field mt-1" autoComplete="current-password" required value={pw} onChange={(e) => setPw(e.target.value)} /></label><Problem>{error}</Problem><button className="btn" disabled={busy}>Delete everything</button></form></Sheet>;
}
function NoteTokenSheet({ onClose }: { onClose: () => void }) {
  const { busy, error, run } = useAsync(); const [t, setT] = useState('');
  return <Sheet title="Daily note" onClose={onClose}>
    <p className="text-soft">Create a key, then save it where your Claude environment keeps credentials, for this app’s address. Don’t paste it into a chat.</p>
    {t ? <><p className="my-4 rounded-2xl bg-well p-4 font-mono text-[15px] break-all select-all">{t}</p><p className="text-sm text-soft">Shown once. Creating a new key cancels this one.</p><button className="btn mt-4 w-full" onClick={() => void navigator.clipboard.writeText(t).then(() => toast('Copied.'))}>Copy key</button></>
      : <div className="mt-5 grid gap-2"><button className="btn main" disabled={busy} onClick={() => run(async () => setT((await api('/note/token', {})).token))}>Create a key</button><button className="btn" disabled={busy} onClick={() => run(async () => { await api('/note/token', { off: true }); toast('Any existing key no longer works.'); onClose(); })}>Turn off</button></div>}
    <Problem>{error}</Problem></Sheet>;
}

// ---- reminders

export function ReminderSettings() {
  useStore();
  const s = settings(), list = reminders(), acc = account(), on = !!getMeta('push') && 'Notification' in window && Notification.permission === 'granted';
  const desk = useDesktop();
  const [open, setOpen] = useState<string | null>(null), { busy, error, run } = useAsync();
  const d = today(), plan = planDay(reminderPayload(), d), done = new Set(doneReminders(d));
  return (
    <div>
      <Head title="Reminders" back />
      {desk.place === 'app' && <Card title="On this computer">
        <Line title="Notifications" sub="While Better Me is running. Anything you finish first is skipped."><Switch label="Notifications on this computer" on={desk.on} set={(v) => run(() => deskReminders(v))} /></Line>
        <p className="mt-2 text-sm text-soft">If you close the window, the sunrise in your menu bar keeps reminders coming. If you quit the app, they stop.</p>
        <Problem>{error}</Problem>
      </Card>}
      {CLAUDE && <Card title="Alerts on your phone">
        <p className="mb-3 text-soft">A page inside Claude can’t send notifications. Your phone’s calendar can. This saves the reminders below as one calendar file that repeats through 2027. Open it and choose Add All, ideally into a new calendar.</p>
        <button className="btn main w-full" disabled={busy} onClick={() => run(() => save('better-me-reminders.ics', 'text/calendar', remindersIcs()))}>Save for my calendar</button>
        <p className="mt-3 text-sm text-soft">If you change a time here, save and add the file again. Calendar alerts don’t know what you’ve already finished.</p>
        <Problem>{error}</Problem>
      </Card>}
      {!CLAUDE && <Card>
        <Line title="Notifications on this device" sub={on ? 'On' : isIOS() && !isStandalone() ? 'Add the app to your Home Screen first' : acc ? 'Off' : 'Needs an account'}><Switch label="Notifications on this device" on={on} set={(v) => run(v ? enablePush : dropPush)} /></Line>
        {on && <div className="mt-3 grid gap-2"><button className="btn" disabled={busy} onClick={() => run(async () => { const r = await api('/push/test', {}); if (!r.ok) throw new Error('The push service refused it: ' + (r.errors[0] ?? 'no device is registered') + '. Turn notifications off and on again.'); toast('Sent. It should appear in a moment.'); })}>Send a test now</button>
          <button className="btn" disabled={busy} onClick={() => run(async () => { await api('/push/test', { delay: true }); toast('Coming in about a minute. Lock your phone to see it arrive.'); })}>Test the scheduler, in a minute</button></div>}
        <Problem>{error}</Problem>
      </Card>}
      <Card title="Each day">
        {list.map((r) => <div key={r.id} className="flex items-center gap-3 border-b border-line last:border-0"><button className="min-h-16 flex-1 py-2 text-left" onClick={() => setOpen(r.id)}><span className="num">{clock(r.time)}{r.days && r.days.length < 7 ? <span className="text-soft"> · {r.days.map((x) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][x]).join(', ')}</span> : null}</span><span className="block text-sm text-soft">{r.body || r.title}</span></button><Switch label={`${clock(r.time)} reminder`} on={r.enabled} set={(enabled) => void put('reminder:' + r.id, { enabled })} /></div>)}
        <button className="btn mt-3 w-full" onClick={() => setOpen(add('reminder:', { time: '15:00', title: 'A reminder', body: '', enabled: true }).slice(9))}><Icon name="plus" size={19} />Add a reminder</button>
      </Card>
      {(!CLAUDE || desk.place === 'app') && <><Card title="Today’s plan">{plan.length ? plan.map((p) => <Line key={p.key} title={p.body}><span className="num shrink-0 text-soft">{done.has(p.id) ? 'Already done' : clock(toHHMM(wallClock(p.at, zone()).min))}</span></Line>) : <p className="text-soft">Nothing will be sent today.</p>}<p className="mt-3 text-sm text-soft">Adjusted for the kind of day you’ve chosen. Anything you finish first is skipped.</p></Card>
      <Card title="Quiet hours">
        <Line title="Keep quiet overnight" sub="Moves with an overnight shift"><Switch label="Quiet hours" on={s.quietOn} set={(quietOn) => set({ quietOn })} /></Line>
        {s.quietOn && <div className="mt-2 grid grid-cols-2 gap-3"><label>From<input type="time" className="field mt-1" value={s.quietFrom} onChange={(e) => e.target.value && set({ quietFrom: e.target.value })} /></label><label>Until<input type="time" className="field mt-1" value={s.quietTo} onChange={(e) => e.target.value && set({ quietTo: e.target.value })} /></label></div>}
        <Line title="At most, each day"><Step value={s.maxPerDay} step={1} min={1} max={15} unit="" onSet={(maxPerDay) => set({ maxPerDay })} /></Line>
      </Card>
      <Card title="Time zone"><Line title="Follow this device" sub={`${zone().replace(/_/g, ' ')}. Clock changes are handled for you.`}><Switch label="Follow this device’s time zone" on={s.tzAuto} set={(tzAuto) => set({ tzAuto, tz: deviceTz() })} /></Line>
        {!s.tzAuto && <select className="field mt-2" aria-label="Time zone" value={s.tz} onChange={(e) => set({ tz: e.target.value })}>{Intl.supportedValuesOf('timeZone').map((z) => <option key={z}>{z}</option>)}</select>}</Card></>}
      {open && list.some((r) => r.id === open) && <ReminderEditor r={list.find((r) => r.id === open)!} onClose={() => setOpen(null)} />}
    </div>
  );
}

function ReminderEditor({ r, onClose }: { r: Reminder; onClose: () => void }) {
  const id = 'reminder:' + r.id, std = DEFAULT_REMINDERS.find((d) => d.id === r.id);
  const [body, setBody] = useState(r.body);
  const close = () => { if (body !== r.body) void put(id, { body: body.trim() }); onClose(); };
  return <Sheet title="Reminder" onClose={close}><div className="grid gap-5">
    <label>Time<input type="time" className="field mt-1" value={r.time} onChange={(e) => e.target.value && void put(id, { time: e.target.value })} /></label>
    <label>Message<input className="field mt-1" value={body} maxLength={160} onChange={(e) => setBody(e.target.value)} /></label>
    {!CLAUDE && <p className="-mt-3 text-sm text-soft">The server needs this message to send it, so it isn’t encrypted like your journal. It also shows on your lock screen.</p>}
    <div><p className="mb-2">Days</p><DayPicker days={r.days ?? [0, 1, 2, 3, 4, 5, 6]} set={(days) => days.length && void put(id, { days })} /></div>
    <button className="btn main" onClick={close}>Done</button>
    {std ? <button className="link" onClick={() => { setBody(std.body); void put(id, { time: std.time, body: std.body, days: std.days ?? [0, 1, 2, 3, 4, 5, 6], enabled: true }); }}>Return to the original</button> : <button className="link text-soft!" onClick={() => { void remove(id); onClose(); toast('Deleted.', () => void restore(id)); }}>Delete</button>}
  </div></Sheet>;
}
