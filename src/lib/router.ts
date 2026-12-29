import { get, writable } from 'svelte/store';

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

export type Route = 'tune' | 'method' | 'missing';

export function routeFromPath(pathname: string, base = BASE): Route {
  const inBase = base === '' || pathname === base || pathname.startsWith(`${base}/`);
  const path = (inBase ? pathname.slice(base.length) : pathname).replace(/\/+$/, '') || '/';
  if (path === '/method') return 'method';
  return path === '/' || path === '/index.html' ? 'tune' : 'missing';
}

const routeFromLocation = (): Route => routeFromPath(window.location.pathname);

export const route = writable<Route>(routeFromLocation());

/**
 * The form's current query string, including the leading "?". Kept outside the
 * form component so the entered server survives a visit to another page.
 */
export const tuneSearch = writable(routeFromLocation() === 'tune' ? window.location.search : '');

export function pathFor(target: 'tune' | 'method', search = ''): string {
  return target === 'method' ? `${BASE}/method` : `${BASE}/${search}`;
}

/** Writes the form's query to the address bar without adding a history entry. */
export function syncTuneUrl(): void {
  if (routeFromLocation() !== 'tune') return;
  const next = `${window.location.pathname}${get(tuneSearch)}${window.location.hash}`;
  const { pathname, search, hash } = window.location;
  if (`${pathname}${search}${hash}` !== next) {
    window.history.replaceState({ route: 'tune' }, '', next);
  }
}

export function navigate(target: 'tune' | 'method'): void {
  if (get(route) !== target) {
    syncTuneUrl();
    window.history.pushState({ route: target }, '', pathFor(target, get(tuneSearch)));
    route.set(target);
  }
  window.scrollTo(0, 0);
}

/** Click handler for in-app links; leaves modified clicks to the browser. */
export function followLink(event: MouseEvent, target: 'tune' | 'method'): void {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }
  event.preventDefault();
  navigate(target);
}

export function startRouter(): () => void {
  const onPopState = () => route.set(routeFromLocation());
  window.addEventListener('popstate', onPopState);
  route.set(routeFromLocation());
  return () => window.removeEventListener('popstate', onPopState);
}
