// src/api/api.ts
//
// The one API client. Every request carries today's pass (from the daily access code, see AccessGate); when the
// server refuses it (a new day, or the Registrar's office made a new code), the app is told to ask for the code again.

import axios from 'axios';

const PASS_KEY = 'sw_pass';
export const LOCKED_EVENT = 'sw-locked';

interface StoredPass { pass: string; expires_at: string }

export const readPass = (): StoredPass | null => {
  try {
    const p = JSON.parse(localStorage.getItem(PASS_KEY) ?? 'null') as StoredPass | null;
    if (p?.pass && new Date(p.expires_at).getTime() > Date.now()) return p;
  } catch { /* nothing usable stored */ }
  localStorage.removeItem(PASS_KEY);
  return null;
};
export const savePass = (p: StoredPass) => localStorage.setItem(PASS_KEY, JSON.stringify(p));
export const clearPass = () => localStorage.removeItem(PASS_KEY);
/** Close the app on this device: today's code is needed again */
export const leaveApp = () => {
  clearPass();
  window.dispatchEvent(new CustomEvent(LOCKED_EVENT, { detail: 'left' }));
};

export const publicApiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '',
  timeout: 60000,
  headers: { 'Content-Type': 'application/json' },
});

publicApiClient.interceptors.request.use((config) => {
  const p = readPass();
  if (p) config.headers.set('X-Service-Week-Access', p.pass);
  return config;
});

publicApiClient.interceptors.response.use(
  (res) => res,
  (error) => {
    const url: string = error?.config?.url ?? '';
    if (error?.response?.status === 401 && !url.endsWith('/service-week/access')) {
      clearPass();
      window.dispatchEvent(new Event(LOCKED_EVENT));
    }
    return Promise.reject(error);
  },
);

export default publicApiClient;
