import React, { useState } from 'react';
import {
  registerWithEmail,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
} from '../../firebase/auth';

type Mode = 'signin' | 'register' | 'forgot';

export function FirebaseAuthView() {
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();

    if (mode === 'signin') {
      void run(() => signInWithEmail(email, password));
    } else if (mode === 'register') {
      void run(() => registerWithEmail(email, password));
    } else {
      void run(async () => {
        await sendPasswordReset(email);
        setMessage('If an account exists for this email, a password reset email will be sent.');
      });
    }
  };

  return (
    <main className="min-h-screen bg-[#FAF8F5] grid lg:grid-cols-2">
      <section className="bg-[#261E21] text-[#FAF8F5] p-8 lg:p-14 flex flex-col justify-between min-h-[260px]">
        <div>
          <p className="font-editorial text-3xl font-semibold">BeautyParlour</p>
          <p className="text-xs text-[#E8DDD5] mt-2 font-mono">Secure salon workspace access</p>
        </div>
        <div className="max-w-md space-y-3">
          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold">
            Calm, disciplined operations for modern Indian salons.
          </h1>
          <p className="text-sm text-[#EDE4DC]">
            Sign in using your registered account. Access is based on your verified salon membership.
          </p>
        </div>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="flex gap-2 border-b border-[#E6DDD3] pb-3">
            <button type="button" onClick={() => { setMode('signin'); setError(''); setMessage(''); }}
              className={`text-sm px-3 py-2 rounded-md ${mode === 'signin' ? 'bg-[#261E21] text-white' : 'text-[#5F5358]'}`}>
              Sign in
            </button>
            <button type="button" onClick={() => { setMode('register'); setError(''); setMessage(''); }}
              className={`text-sm px-3 py-2 rounded-md ${mode === 'register' ? 'bg-[#261E21] text-white' : 'text-[#5F5358]'}`}>
              Create account
            </button>
            <button type="button" onClick={() => { setMode('forgot'); setError(''); setMessage(''); }}
              className={`text-sm px-3 py-2 rounded-md ${mode === 'forgot' ? 'bg-[#261E21] text-white' : 'text-[#5F5358]'}`}>
              Forgot password
            </button>
          </div>

          <div>
            <h2 className="font-editorial text-3xl font-semibold text-[#1F191C]">
              {mode === 'signin' ? 'Welcome back' : mode === 'register' ? 'Create your account' : 'Reset password'}
            </h2>
            <p className="text-sm text-[#5F5358] mt-2">
              {mode === 'register'
                ? 'Creating an account does not automatically grant salon access. An active membership is required.'
                : mode === 'forgot'
                  ? 'Enter your registered email to request a password reset.'
                  : 'Use your email and password or continue with Google.'}
            </p>
          </div>

          <form onSubmit={submit} className="space-y-4">
            <label className="block text-sm text-[#1F191C]">
              Email address
              <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D8CEC4] bg-white px-3 py-2.5 outline-none focus:border-[#80636D]"
                autoComplete="email" required />
            </label>

            {mode !== 'forgot' && (
              <label className="block text-sm text-[#1F191C]">
                Password
                <input type="password" value={password} onChange={e => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D8CEC4] bg-white px-3 py-2.5 outline-none focus:border-[#80636D]"
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  minLength={6} required />
              </label>
            )}

            {error && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md p-3">{error}</p>}
            {message && <p role="status" className="text-sm text-[#2C5E49] bg-[#ECF4F0] border border-[#CFE3D9] rounded-md p-3">{message}</p>}

            <button disabled={busy} type="submit"
              className="w-full rounded-md bg-[#261E21] text-white py-3 text-sm font-medium disabled:opacity-50">
              {busy ? 'Please wait...' : mode === 'signin' ? 'Sign in' : mode === 'register' ? 'Create account' : 'Send reset email'}
            </button>
          </form>

          {mode !== 'forgot' && (
            <>
              <div className="flex items-center gap-3 text-xs text-[#8A7C80]">
                <span className="h-px bg-[#E6DDD3] flex-1" />
                OR
                <span className="h-px bg-[#E6DDD3] flex-1" />
              </div>
              <button type="button" disabled={busy} onClick={() => void run(signInWithGoogle)}
                className="w-full flex items-center justify-center gap-3 rounded-md border border-[#D8CEC4] bg-white text-[#261E21] py-3 text-sm font-medium disabled:opacity-50">
                <svg aria-hidden="true" viewBox="0 0 48 48" className="h-5 w-5">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/>
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.76 7.18l7.73 6C44.42 37.98 46.98 31.8 46.98 24.55Z"/>
                  <path fill="#FBBC05" d="M10.54 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.12.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.98-6.19Z"/>
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.14 1.45-4.88 2.3-8.18 2.3-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/>
                </svg>
                Continue with Google
              </button>
            </>
          )}

          <p className="text-xs text-[#8A7C80]">
            Demo mode remains separate. Live authentication does not use demo accounts or demo roles.
          </p>
        </div>
      </section>
    </main>
  );
}
