import { useState } from 'react';
import type { FormEvent } from 'react';

import { UserCircle, LogOut } from 'lucide-react';

import { api } from '../services/api';
import type { Session } from '../types/match';

interface Props {
  session: Session | null;
  onSession: (session: Session | null) => void;
}

export default function AuthPanel({
  session,
  onSession
}: Props) {

  const [signup, setSignup] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {

    event.preventDefault();

    setBusy(true);
    setError('');

    try {

      const result = await api<Session>(
        signup ? '/auth/signup' : '/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({
            email,
            password,
            ...(signup && { name })
          })
        }
      );

      onSession(result);
      setPassword('');

    } catch (err) {

      setError(
        err instanceof Error
          ? err.message
          : 'Authentication failed'
      );

    } finally {
      setBusy(false);
    }
  }

  if (session) {
    return (
      <section className="rounded-2xl border
        border-slate-800 bg-surface p-4">

        <div className="flex items-center gap-3">

          <UserCircle
            size={36}
            className="shrink-0 text-accent"
          />

          <div className="min-w-0 flex-1">

            <p className="truncate font-bold">
              {session.user.name}
            </p>

            <p className="text-xs text-muted">
              {session.user.role === 'admin'
                ? 'Match administrator'
                : 'Match fan'}
            </p>

          </div>

          <button
            onClick={() => onSession(null)}
            className="rounded-lg bg-panel p-3
              hover:text-red-400"
            aria-label="Sign out">

            <LogOut size={18} />

          </button>

        </div>

      </section>
    );
  }

  const inputClass =
    'w-full rounded-xl border border-slate-700 ' +
    'bg-background px-4 py-3 text-sm ' +
    'focus:border-accent focus:outline-none';

  return (
    <section className="rounded-2xl border
      border-slate-800 bg-surface p-5">

      <h2 className="text-lg font-bold">
        {signup ? 'Join the action' : 'Welcome back'}
      </h2>

      <p className="mb-5 mt-1 text-sm text-muted">
        Sign in to predict overs and join the fan chat.
      </p>

      <form onSubmit={submit} className="space-y-3">

        {signup && (

          <label className="block text-xs text-muted">
            Name

            <input
              value={name}
              onChange={event => setName(event.target.value)}
              className={inputClass}
              required
              maxLength={50}
              placeholder="Your name"
              autoComplete="name"
            />

          </label>

        )}

        <label className="block text-xs text-muted">

          Email

          <input
            type="email"
            value={email}
            onChange={event => setEmail(event.target.value)}
            className={inputClass}
            required
            placeholder="you@example.com"
            autoComplete="email"
          />

        </label>

        <label className="block text-xs text-muted">

          Password

          <input
            type="password"
            value={password}
            onChange={event => setPassword(event.target.value)}
            className={inputClass}
            required
            minLength={8}
            placeholder="Minimum 8 characters"
            autoComplete={
              signup ? 'new-password' : 'current-password'
            }
          />

        </label>

        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}

        <button
          disabled={busy}
          className="w-full rounded-xl bg-accent
            py-3 font-bold text-background">

          {busy
            ? 'Please wait...'
            : signup
              ? 'Create account'
              : 'Sign in'}

        </button>

      </form>

      <button
        onClick={() => {
          setSignup(!signup);
          setError('');
          setPassword('');
        }}
        className="mt-4 text-sm text-accent">

        {signup
          ? 'Already registered? Sign in'
          : 'New fan? Create an account'}

      </button>

    </section>
  );
}