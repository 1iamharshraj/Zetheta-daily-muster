'use client';
import Link from 'next/link';
import { useActionState } from 'react';
import { resetWithToken } from '@/app/actions/auth';
import { AuthBrand } from '../SignInForm';

export function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetWithToken, undefined);
  return (
    <form action={action} className="card auth-card" noValidate>
      <AuthBrand title="Zetheta Daily Muster" />
      <h2>Choose a new password</h2>
      <input type="hidden" name="t" value={token} />
      <label className="fl">New password
        <input name="password" type="password" autoComplete="new-password" placeholder="At least 8 characters" required />
      </label>
      {state?.error && <p className="err" role="alert">{state.error}</p>}
      <button className="btn primary xl" disabled={pending}>{pending ? 'Saving…' : 'Save password'}</button>
      <p className="auth-switch"><Link className="link" href="/signin/forgot">Need a new link?</Link> · <Link className="link" href="/signin">Sign in</Link></p>
    </form>
  );
}
