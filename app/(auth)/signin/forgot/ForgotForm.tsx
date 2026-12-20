'use client';
import Link from 'next/link';
import { useActionState, useState } from 'react';
import { requestReset } from '@/app/actions/auth';
import { AuthBrand } from '../SignInForm';

export function ForgotForm() {
  const [id, setId] = useState('');
  const [state, action, pending] = useActionState(requestReset, undefined);
  return (
    <form action={action} className="card auth-card" noValidate>
      <AuthBrand title="Zetheta Daily Muster" />
      <h2>Forgot password</h2>
      {state?.ok ? (
        <p className="note" role="status">{state.ok}</p>
      ) : (
        <>
          <p className="muted">Enter the email ID or employee code you sign in with.</p>
          <label className="fl">Email ID or employee code
            <input name="email" value={id} onChange={(e) => setId(e.target.value)} type="text" autoComplete="username" autoCapitalize="none" required placeholder="name@zetheta.com or ZET-012" />
          </label>
          {state?.error && <p className="err" role="alert">{state.error}</p>}
          <button className="btn primary xl" disabled={pending}>{pending ? 'Please wait…' : 'Reset my password'}</button>
        </>
      )}
      <p className="auth-switch"><Link className="link" href="/signin">← Back to sign in</Link></p>
    </form>
  );
}
