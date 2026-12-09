// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readView, useViewHash } from './viewHash.js';

const VIEWS = ['overview', 'pnl', 'inplay'];

beforeEach(() => window.history.replaceState(null, '', '/?x=1'));
afterEach(cleanup);

describe('readView', () => {
  it('reads a known view from the hash', () => {
    window.history.replaceState(null, '', '#inplay');
    expect(readView('overview', VIEWS)).toBe('inplay');
  });

  it('falls back on a missing or unknown hash', () => {
    expect(readView('overview', VIEWS)).toBe('overview');
    window.history.replaceState(null, '', '#nope');
    expect(readView('overview', VIEWS)).toBe('overview');
  });
});

describe('useViewHash', () => {
  it('starts on the view in the hash, as after a reload', () => {
    window.history.replaceState(null, '', '#pnl');
    const { result } = renderHook(() => useViewHash('overview', VIEWS));
    expect(result.current[0]).toBe('pnl');
  });

  it('writes the view to the hash without adding history entries', () => {
    const { result } = renderHook(() => useViewHash('overview', VIEWS));
    const before = window.history.length;
    act(() => result.current[1]('inplay'));
    expect(result.current[0]).toBe('inplay');
    expect(window.location.hash).toBe('#inplay');
    expect(window.location.search).toBe('?x=1');
    expect(window.history.length).toBe(before);
  });

  it('clears the hash when switching back to the fallback view', () => {
    window.history.replaceState(null, '', '#inplay');
    const { result } = renderHook(() => useViewHash('overview', VIEWS));
    act(() => result.current[1]('overview'));
    expect(window.location.hash).toBe('');
    expect(window.location.search).toBe('?x=1');
  });

  it('follows hash changes made outside the hook', () => {
    const { result } = renderHook(() => useViewHash('overview', VIEWS));
    act(() => {
      window.history.replaceState(null, '', '#pnl');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(result.current[0]).toBe('pnl');
  });
});
