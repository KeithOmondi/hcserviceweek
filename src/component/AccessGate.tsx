// src/component/AccessGate.tsx
//
// Nothing in the app opens until today's access code has been entered (when the server asks for one: the code can
// be switched off there, and then the app opens straight away). The Registrar's office gives the code to the
// stations; it changes every day. A correct code gives this device a pass until midnight.

import React, { useEffect, useState } from 'react';
import { FiKey, FiLock } from 'react-icons/fi';
import api, { LOCKED_EVENT, savePass } from '../api/api';
import { AccessContext } from './accessContext';

type State = 'checking' | 'locked' | 'open';

const reason = (e: unknown) => {
  const err = e as { response?: { status?: number; data?: { message?: string; error?: string } } };
  if (!err.response) return 'The server could not be reached. Check the connection and try again.';
  return err.response.data?.message || err.response.data?.error || 'That code did not work. Try again.';
};

export const AccessGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Always ask the server first: it says whether a code is needed at all
  const [state, setState] = useState<State>('checking');
  const [codeRequired, setCodeRequired] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Once the app has been open, asking again keeps the page underneath, so nothing typed is lost
  const [wasOpen, setWasOpen] = useState(false);

  // A pass kept from earlier today: check it is still good
  useEffect(() => {
    if (state !== 'checking') return;
    let live = true;
    (async () => {
      try {
        const { data } = await api.get('/service-week/access/check');
        if (live) { setCodeRequired(data?.data?.code_required !== false); setState('open'); setWasOpen(true); }
      } catch {
        if (live) setState('locked');
      }
    })();
    return () => { live = false; };
  }, [state]);

  // The server refused the pass (new day, or a new code): ask again
  useEffect(() => {
    const lock = (e: Event) => {
      const left = (e as CustomEvent).detail === 'left';
      if (left) setWasOpen(false);
      setNotice(left ? null : "Today's code has changed. Enter the new code, then save again: what you typed is still here.");
      // After leaving, ask the server again (with no code needed, the app simply opens)
      setState(left ? 'checking' : 'locked');
    };
    window.addEventListener(LOCKED_EVENT, lock);
    return () => window.removeEventListener(LOCKED_EVENT, lock);
  }, []);

  const enter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const { data } = await api.post('/service-week/access', { code });
      savePass({ pass: data.data.pass, expires_at: data.data.expires_at });
      setCode('');
      setNotice(null);
      setState('open');
      setWasOpen(true);
    } catch (err) {
      setError(reason(err));
    } finally {
      setBusy(false);
    }
  };

  if (state === 'open') return <AccessContext.Provider value={{ codeRequired }}>{children}</AccessContext.Provider>;

  const overlay = wasOpen && state === 'locked';
  const box = (
    <div className={overlay ? 'fixed inset-0 z-[100] flex items-center justify-center bg-[#163328]/80 px-4 backdrop-blur-sm' : 'flex min-h-screen items-center justify-center bg-[#163328] px-4'}>
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-center gap-3">
          <img src="/JOB_LOGO.jpg" alt="" className="h-11 w-11 rounded-lg object-contain" />
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#9C7A1E]">ORHC · The Judiciary</p>
            <h1 className="font-serif text-xl font-bold text-[#163328]">Service Week Returns</h1>
          </div>
        </div>

        {state === 'checking' ? (
          <p className="mt-6 text-sm text-stone-500">Checking…</p>
        ) : (
          <form onSubmit={enter} className="mt-6 space-y-3">
            {notice && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{notice}</p>}
            <label htmlFor="sw-code" className="block text-sm font-semibold text-stone-700">Today's access code</label>
            <div className="relative">
              <FiKey className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                id="sw-code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="XXXX-XXXX"
                autoComplete="one-time-code"
                autoCapitalize="characters"
                spellCheck={false}
                autoFocus
                className="w-full rounded-lg border border-stone-300 py-2.5 pl-9 pr-3 font-mono text-lg tracking-[0.2em] outline-none focus:border-transparent focus:ring-2 focus:ring-[#C48B28]"
              />
            </div>
            {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
            <button
              type="submit"
              disabled={busy || !code.trim()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#163328] py-2.5 text-sm font-semibold text-white hover:bg-[#0f241c] disabled:opacity-50"
            >
              <FiLock className="h-4 w-4" /> {busy ? 'Checking…' : 'Open Service Week'}
            </button>
            <p className="text-xs text-stone-500">
              Get the code from the Registrar's office. It changes every day; this device stays open until midnight.
            </p>
          </form>
        )}
      </div>
    </div>
  );

  return overlay ? <>{children}{box}</> : box;
};

