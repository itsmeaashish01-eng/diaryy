// First opening, signing in, and the lock.

import { useEffect, useState, type FormEvent } from 'react';
import { DEFAULT_HABITS } from '../lib/content.ts';
import { habits, settings } from '../lib/domain.ts';
import { CLAUDE } from '../lib/claude.ts';
import { unlock } from '../lib/lock.ts';
import { put, setMeta } from '../lib/store.ts';
import { account, api, checkPassword, enablePush, isIOS, isStandalone, login, logout, recover, register } from '../lib/sync.ts';
import { ask, Check, Icon, Problem, useAsync } from '../ui/kit.tsx';

export const Horizon = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 120 70" className={className} aria-hidden fill="none" strokeLinecap="round">
    <path d="M10 56a50 50 0 0 1 100 0" stroke="currentColor" strokeOpacity=".35" strokeWidth="1.500" strokeDasharray=".1 5" />
    <path d="M40 56a20 20 0 0 1 40 0z" fill="#d8b36a" /><path d="M4 56h112" stroke="currentColor" strokeWidth="2" /><path d="M34 63h52" stroke="#86ab90" strokeWidth="2" />
  </svg>
);

type Step = 'hello' | 'create' | 'signin' | 'recover' | 'code' | 'habits' | 'push';

export function Welcome() {
  const [step, setStep] = useState<Step>('hello');
  const [srv, setSrv] = useState<{ signupOpen: boolean; needsCode: boolean } | null>(null);
  const [made, setMade] = useState<{ recovery: string; finish: () => Promise<void> } | null>(null);
  useEffect(() => { api('/auth/state').then(setSrv, () => setSrv(null)); }, []);
  const done = () => { location.hash = '/today'; return setMeta('ready', true); };
  return (
    <main className="mx-auto flex min-h-dvh max-w-[480px] flex-col justify-center px-6 pt-[calc(24px+env(safe-area-inset-top))] pb-[calc(28px+env(safe-area-inset-bottom))]">
      <div key={step} className="rise">
        {step === 'hello' && (
          <>
            <Horizon className="mb-8 w-36" />
            <h1 className="text-[40px]">A year of becoming, one day at a time.</h1>
            <p className="mt-4 text-soft">Two minutes in the morning, two at night. Your journal is encrypted on this device before it’s stored anywhere else.</p>
            <div className="mt-8 grid gap-3">
              {srv?.signupOpen !== false && <button className="btn main" onClick={() => setStep('create')}>{CLAUDE ? 'Begin my journal' : 'Create my account'}</button>}
              <button className={`btn ${srv?.signupOpen === false ? 'main' : ''}`} onClick={() => setStep('signin')}>{CLAUDE ? 'Open my journal' : 'Sign in'}</button>
              {!CLAUDE && <button className="link" onClick={async () => { await setMeta('localOnly', true); setStep('habits'); }}>Use without an account</button>}
            </div>
            <p className="mt-1 text-sm text-soft">{CLAUDE ? 'It’s kept in your private space in Claude, locked with a password only you know. Claude can’t read it.' : 'Without an account, everything stays on this one device, and there are no reminders or syncing. You can add one later.'}</p>
          </>
        )}
        {(step === 'create' || step === 'signin' || step === 'recover') && (
          <AccountForm mode={step} needsCode={!!srv?.needsCode} onMode={setStep} onBack={() => setStep('hello')}
            onMade={(m) => { setMade(m); setStep('code'); }} onIn={() => (CLAUDE ? done() : setStep('push'))} />
        )}
        {step === 'code' && made && <SaveCode made={made} onDone={() => setStep('habits')} />}
        {step === 'habits' && <PickCore onDone={() => (account() && !CLAUDE ? setStep('push') : done())} />}
        {step === 'push' && <AskPush onDone={done} />}
      </div>
    </main>
  );
}

export function AccountForm({ mode, needsCode, onMode, onBack, onMade, onIn }: {
  mode: 'create' | 'signin' | 'recover'; needsCode: boolean; onMode: (m: 'create' | 'signin' | 'recover') => void; onBack?: () => void;
  onMade: (m: { recovery: string; finish: () => Promise<void> }) => void; onIn: () => void;
}) {
  const { busy, error, run, setError } = useAsync();
  const [email, setEmail] = useState(CLAUDE ? 'claude' : account()?.email ?? ''), [pw, setPw] = useState(''), [code, setCode] = useState(''), [name, setName] = useState(settings().name);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (mode !== 'signin' && pw.length < 10) { setError('Use at least ten characters. A short sentence is easy to remember and hard to guess.'); return; }
    void run(async () => {
      if (mode === 'create') { const m = await register(email, pw, code.trim()); await put('settings', { name: name.trim() }); onMade(m); }
      else { if (mode === 'signin') await login(email, pw); else await recover(email, code, pw); onIn(); }
    });
  };
  return (
    <form onSubmit={submit}>
      <h1>{mode === 'create' ? (CLAUDE ? 'Choose a password' : 'Create your account') : mode === 'signin' ? 'Welcome back' : 'Use your recovery code'}</h1>
      {mode === 'create' && <p className="mt-3 text-soft">Your password is also the key to your journal. It never leaves this device, so nobody can reset it for you. You’ll get a recovery code next.</p>}
      <div className="mt-6 grid gap-4">
        {mode === 'create' && <label>First name<input className="field mt-1" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" /></label>}
        {!CLAUDE && <label>Email<input className="field mt-1" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" autoCapitalize="none" /></label>}
        {mode === 'recover' && <label>Recovery code<input className="field mt-1" required value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="characters" autoComplete="off" /></label>}
        <label>{mode === 'recover' ? 'New password' : 'Password'}<input className="field mt-1" type="password" required value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} /></label>
        {mode === 'create' && needsCode && <label>Sign-up code<input className="field mt-1" required value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" /></label>}
      </div>
      <Problem>{error}</Problem>
      <button className="btn main mt-5 w-full" disabled={busy}>{busy ? 'One moment…' : mode === 'create' ? (CLAUDE ? 'Continue' : 'Create account') : mode === 'signin' ? (CLAUDE ? 'Open' : 'Sign in') : 'Set new password'}</button>
      <div className="mt-2 flex justify-between">
        {onBack ? <button type="button" className="link" onClick={onBack}>Back</button> : <span />}
        {mode === 'signin' && <button type="button" className="link" onClick={() => onMode('recover')}>Forgot password</button>}
        {mode === 'recover' && <button type="button" className="link" onClick={() => onMode('signin')}>{CLAUDE ? 'Use my password' : 'Sign in instead'}</button>}
      </div>
    </form>
  );
}

export function SaveCode({ made, onDone }: { made: { recovery: string; finish: () => Promise<void> }; onDone: () => void }) {
  const [kept, setKept] = useState(false), [copied, setCopied] = useState(false);
  const { busy, error, run } = useAsync();
  return (
    <div>
      <h1>Keep this somewhere safe</h1>
      <p className="mt-3 text-soft">If you ever forget your password, this code is the only way back into your journal. Save it in your password manager, or on paper. It won’t be shown again.</p>
      <p data-testid="recovery" className="num my-6 rounded-2xl bg-well px-5 py-5 text-center font-mono text-[21px] leading-loose tracking-wide select-all">{made.recovery}</p>
      <button className="btn w-full" onClick={() => navigator.clipboard.writeText(made.recovery).then(() => setCopied(true), () => {})}>{copied ? 'Copied' : 'Copy code'}</button>
      <div className="my-3"><Check value={kept ? 1 : 0} onToggle={() => setKept(!kept)}>I’ve saved my recovery code</Check></div>
      <Problem>{error}</Problem>
      <button className="btn main w-full" disabled={!kept || busy} onClick={() => run(async () => { await made.finish(); onDone(); })}>Continue</button>
    </div>
  );
}

export function CorePicker() {
  const list = habits().filter((h) => !h.paused), n = list.filter((h) => h.core).length;
  return (
    <>
      <p className={`sticky top-0 z-10 bg-bg py-3 ${n < 5 || n > 8 ? 'text-goldtext' : 'text-sagetext'}`} role="status">{n} chosen{n < 5 ? `. Add ${5 - n} more.` : n > 8 ? `. Let go of ${n - 8}.` : '. That’s a good number.'}</p>
      {[...new Set(list.map((h) => h.cat))].map((c) => (
        <section key={c} className="mb-4"><h3 className="mt-3">{c}</h3>
          {list.filter((h) => h.cat === c).map((h) => <Check key={h.id} value={h.core ? 1 : 0} onToggle={() => void put('habit:' + h.id, { core: !h.core })}>{h.name}</Check>)}
        </section>
      ))}
    </>
  );
}
export const coreOk = () => { const n = habits().filter((h) => h.core && !h.paused).length; return n >= 5 && n <= 8; };

function PickCore({ onDone }: { onDone: () => void }) {
  return (
    <div>
      <h1>What matters most, most days?</h1>
      <p className="mt-3 text-soft">Choose five to eight core habits. These make up your day. The other {DEFAULT_HABITS.length - 6} or so stay close by, without asking for anything.</p>
      <CorePicker />
      <button className="btn main sticky bottom-4 w-full" disabled={!coreOk()} onClick={onDone}>Continue</button>
    </div>
  );
}

function AskPush({ onDone }: { onDone: () => void }) {
  const { busy, error, run } = useAsync();
  const needsInstall = isIOS() && !isStandalone();
  return (
    <div>
      <h1>{needsInstall ? 'Add it to your Home Screen' : 'A gentle nudge, morning and night?'}</h1>
      {needsInstall ? (
        <><p className="mt-3 text-soft">On iPhone, reminders only work once the app is on your Home Screen.</p>
          <ol className="my-5 list-decimal space-y-2 pl-6"><li>Tap the Share button in Safari.</li><li>Choose “Add to Home Screen”, then Add.</li><li>Open Better Me from the new icon and sign in there.</li></ol></>
      ) : <p className="mt-3 text-soft">Reminders are generic on purpose. Nothing you write ever appears in one. You can change every time, or switch them off, in Profile.</p>}
      <Problem>{error}</Problem>
      <div className="mt-6 grid gap-2">
        {!needsInstall && <button className="btn main" disabled={busy} onClick={async () => { if (await run(enablePush)) onDone(); }}>{busy ? 'One moment…' : 'Turn on reminders'}</button>}
        <button className="btn ghost" onClick={onDone}>{needsInstall ? 'Continue in the browser' : 'Not now'}</button>
      </div>
    </div>
  );
}

export function LockScreen({ onOpen }: { onOpen: () => void }) {
  const { busy, error, run } = useAsync();
  const [pw, setPw] = useState(''), [asking, setAsking] = useState(false);
  const face = () => run(async () => { await unlock().catch(() => { throw new Error('Couldn’t confirm it’s you. Try again, or use your password.'); }); onOpen(); });
  useEffect(() => { void face(); }, []); // eslint-disable-line
  return (
    <main className="mx-auto flex min-h-dvh max-w-[420px] flex-col items-center justify-center px-6 text-center">
      <span className="text-soft"><Icon name="lock" size={34} /></span>
      <h1 className="mt-4">Better Me is locked</h1>
      <Problem>{error}</Problem>
      <button className="btn main mt-6 w-full" disabled={busy} onClick={face}>Unlock</button>
      {account() && !asking && <button className="link mt-2" onClick={() => setAsking(true)}>Use password</button>}
      {asking && (
        <form className="mt-4 w-full" onSubmit={(e) => { e.preventDefault(); void run(async () => { if (!(await checkPassword(pw))) throw new Error('That password isn’t right.'); onOpen(); }); }}>
          <input className="field" type="password" aria-label="Password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
          <button className="btn mt-3 w-full" disabled={busy}>Open</button>
        </form>
      )}
      {asking && <button className="link" onClick={async () => { if (await ask('Sign out and remove the journal from this device? Anything not yet synced will be lost.', 'Sign out')) void logout().then(onOpen); }}>Sign out of this device</button>}
    </main>
  );
}
