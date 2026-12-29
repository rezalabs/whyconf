import { get } from 'svelte/store';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { navigate, pathFor, route, routeFromPath, tuneSearch } from './router';

describe('routes', () => {
  it('matches pages inside the base path only', () => {
    expect(routeFromPath('/app/', '/app')).toBe('tune');
    expect(routeFromPath('/app/method/', '/app')).toBe('method');
    expect(routeFromPath('/app/nope', '/app')).toBe('missing');
    expect(routeFromPath('/application', '/app')).toBe('missing');
  });
});

describe('navigation', () => {
  beforeEach(() => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    window.history.replaceState({}, '', '/');
    route.set('tune');
  });

  it('keeps the entered server when visiting another page', () => {
    tuneSearch.set('?ram=8');
    navigate('method');
    expect(window.location.pathname).toBe('/method');
    navigate('tune');
    expect(get(route)).toBe('tune');
    expect(window.location.search).toBe('?ram=8');
  });

  it('does not clear the address when the current page is chosen again', () => {
    window.history.replaceState({}, '', '/?ram=8');
    navigate('tune');
    expect(window.location.search).toBe('?ram=8');
  });

  it('keeps the setup on the Method URL and on the Configure link', () => {
    tuneSearch.set('?ram=8');
    expect(pathFor('method', '?ram=8')).toBe('/method?ram=8');
    expect(pathFor('tune', '?ram=8')).toBe('/?ram=8');
    navigate('method');
    expect(window.location.pathname).toBe('/method');
    expect(window.location.search).toBe('?ram=8');
  });

  it('reads the setup from a reloaded Method URL', async () => {
    window.history.replaceState({}, '', '/method?ram=8&version=18');
    vi.resetModules();
    const fresh = await import('./router');
    expect(get(fresh.tuneSearch)).toBe('?ram=8&version=18');
    expect(fresh.pathFor('tune', get(fresh.tuneSearch))).toBe('/?ram=8&version=18');
  });
});
