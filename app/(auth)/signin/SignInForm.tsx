'use client';
import { useActionState, useState } from 'react';
import { signIn, register } from '@/app/actions/auth';
import { Icon } from '@/components/Icon';

export function AuthBrand({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="auth-top">
      <div className="auth-brand">
        <img className="logo lg" src="/logo.svg" alt="Zetheta" />
        <span><b>{title}</b>{sub && <small>{sub}</small>}</span>
      </div>
    </div>
  );
}

/** Help shown beside the form on wide screens and below it on phones. */
export function AuthHelp({ first }: { first: boolean }) {
  return (
    <aside className="auth-help" aria-label="Help">
      <h3>{first ? 'Setting up your account' : 'Signing in'}</h3>
      {first ? (
        <dl>
          <dt>Email ID</dt><dd>Your @zetheta.com email, or the Gmail ID you gave HR.</dd>
          <dt>Employee code</dt><dd>Only if HR gave you one (like ZET-012). It links you to your record when HR hasn’t added your email yet. No code? Leave it blank.</dd>
          <dt>Password</dt><dd>At least 8 characters. You’ll get your employee code as soon as the account is made.</dd>
        </dl>
      ) : (
        <dl>
          <dt>Employee or HR?</dt><dd>Everyone clocks in as Employee. HR team members choose HR to open the HR desk; they also enter a 6-digit code from an authenticator app.</dd>
          <dt>Email ID or employee code</dt><dd>Either works: name@zetheta.com, your Gmail ID, or ZET-012.</dd>
          <dt>Never signed in?</dt><dd>Choose “Create your password” below the form.</dd>
          <dt>Forgot your password?</dt><dd>Use “Forgot password?” next to the password box.</dd>
        </dl>
      )}
      <p className="muted">Sessions last 12 hours. Only you and HR can see your records.</p>
    </aside>
  );
}

export function SignInForm({ notice }: { notice?: string }) {
  const [role, setRole] = useState<'employee' | 'hr'>('employee');
  const [first, setFirst] = useState(false);
  const [show, setShow] = useState(false);
  // Controlled so a failed attempt doesn't wipe what was typed (React resets forms after an action).
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [sState, sAction, sPending] = useActionState(signIn, undefined);
  const [rState, rAction, rPending] = useActionState(register, undefined);
  const err = first ? rState?.error : sState?.error;
  const pending = sPending || rPending;
  return (
    <div className="auth-split">
    <form action={first ? rAction : sAction} className="card auth-card" noValidate>
      <AuthBrand title="Zetheta Daily Muster" />
      <h2>{first ? 'Create your account' : 'Sign in'}</h2>
      {notice && <p className="note">{notice}</p>}
      <div className="modes" role="radiogroup" aria-label="Sign in as">
        {(['employee', 'hr'] as const).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={role === k} className={'mode ' + (role === k ? 'on' : '')} onClick={() => setRole(k)}>
            {k === 'hr' ? 'HR' : 'Employee'}
          </button>
        ))}
      </div>
      <input type="hidden" name="role" value={role} />
      <label className="fl">{first ? 'Email ID' : 'Email ID or employee code'}
        <input name="email" value={email} onChange={(e) => setEmail(e.target.value)} type={first ? 'email' : 'text'} autoComplete={first ? 'email' : 'username'} autoCapitalize="none" required
          placeholder={first ? 'name@zetheta.com or name@gmail.com' : 'name@zetheta.com or ZET-012'} />
      </label>
      {first && (
        <label className="fl">Full name
          <input name="name" value={name} onChange={(e) => setName(e.target.value)} type="text" autoComplete="name" maxLength={60} placeholder="As in your documents, e.g. Krish Shah" />
        </label>
      )}
      {first && (
        <label className="fl"><span>Employee code <span className="opt">· only if HR gave you one</span></span>
          <input name="code" value={code} onChange={(e) => setCode(e.target.value)} type="text" maxLength={10} placeholder="Leave blank if you don’t have one" autoComplete="off" />
        </label>
      )}
      <label className="fl"><span className="lblrow">Password{!first && <a className="link sm" href="/signin/forgot">Forgot password?</a>}</span>
        <span className="pw">
          <input name="password" type={show ? 'text' : 'password'} autoComplete={first ? 'new-password' : 'current-password'} placeholder={first ? 'At least 8 characters' : ''} required />
          <button type="button" className="eye" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} title={show ? 'Hide password' : 'Show password'}>
            <Icon n={show ? 'eyeoff' : 'eye'} />
          </button>
        </span>
      </label>
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn primary xl" disabled={pending}>{pending ? 'Please wait…' : first ? 'Create account' : role === 'hr' ? 'Continue' : 'Sign in'}</button>
      <p className="auth-switch">
        {first ? 'Already have an account? ' : 'First time here? '}
        <button type="button" className="link" onClick={() => setFirst(!first)}>{first ? 'Sign in' : 'Create your password'}</button>
      </p>
    </form>
    <AuthHelp first={first} />
    </div>
  );
}
