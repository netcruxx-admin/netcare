/**
 * The last public config this browser saw for each hospital subdomain — name,
 * logo, tagline, colours, modules, landing HTML — so a returning visitor's
 * screens paint already branded instead of in the platform's defaults while
 * GET /hospitals/current is still in flight. The live answer always replaces
 * it once it lands (see hooks/useActiveHospital.ts).
 *
 * Only ever the *public* config: the same object the API hands to anyone who
 * loads the hospital's login page, so keeping it in localStorage reveals
 * nothing a visitor could not already see.
 *
 * Shaped for `useSyncExternalStore`: `get` returns the same object until `set`
 * changes it, and `subscribe` hears about changes — including from other tabs.
 */
import type { HospitalPublicConfig } from '@/store/api';
import { HOSPITAL_CONFIG_CACHE_PREFIX } from './constants';

const memo = new Map<string, HospitalPublicConfig | null>();
const raw = new Map<string, string | null>();
const listeners = new Set<() => void>();

function read(subdomain: string): HospitalPublicConfig | null {
  if (memo.has(subdomain)) return memo.get(subdomain) ?? null;
  let value: HospitalPublicConfig | null = null;
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(HOSPITAL_CONFIG_CACHE_PREFIX + subdomain);
    value = stored ? (JSON.parse(stored) as HospitalPublicConfig) : null;
  } catch {
    // Private mode, blocked storage or a corrupt entry: behave as uncached.
    value = null;
  }
  memo.set(subdomain, value);
  raw.set(subdomain, stored);
  return value;
}

export const hospitalConfigCache = {
  get(subdomain: string | null): HospitalPublicConfig | null {
    if (typeof window === 'undefined' || !subdomain) return null;
    return read(subdomain);
  },

  set(subdomain: string | null, config: HospitalPublicConfig) {
    if (typeof window === 'undefined' || !subdomain) return;
    const next = JSON.stringify(config);
    read(subdomain);
    // Unchanged → no write and no notification, so a refetch returning the
    // same config does not re-render every subscriber.
    if (raw.get(subdomain) === next) return;
    try {
      localStorage.setItem(HOSPITAL_CONFIG_CACHE_PREFIX + subdomain, next);
    } catch {
      // Quota or blocked storage: the in-memory copy still serves this tab.
    }
    memo.set(subdomain, config);
    raw.set(subdomain, next);
    listeners.forEach((l) => l());
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    const onStorage = (e: StorageEvent) => {
      if (!e.key?.startsWith(HOSPITAL_CONFIG_CACHE_PREFIX)) return;
      const subdomain = e.key.slice(HOSPITAL_CONFIG_CACHE_PREFIX.length);
      memo.delete(subdomain);
      raw.delete(subdomain);
      listener();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener('storage', onStorage);
    };
  },
};
