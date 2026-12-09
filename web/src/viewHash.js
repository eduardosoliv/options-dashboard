// The dashboard's active tab, kept in the URL hash (e.g. #inplay) so it
// survives a reload and App's remount-on-new-data.

import { useCallback, useEffect, useState } from 'react';

/**
 * The view named by the current URL hash, or `fallback` when it's missing or unknown.
 * @param {string} fallback
 * @param {readonly string[]} views
 * @returns {string}
 */
export function readView(fallback, views) {
  const id = decodeURIComponent(window.location.hash.slice(1));
  return views.includes(id) ? id : fallback;
}

/**
 * Like `useState`, but the value lives in the URL hash. Switching views replaces
 * the history entry rather than adding one.
 * @param {string} fallback
 * @param {readonly string[]} views
 * @returns {[string, (view: string) => void]}
 */
export function useViewHash(fallback, views) {
  const [view, setViewState] = useState(() => readView(fallback, views));

  useEffect(() => {
    const onHashChange = () => setViewState(readView(fallback, views));
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [fallback, views]);

  const setView = useCallback(
    /** @param {string} next */
    (next) => {
      const { pathname, search } = window.location;
      window.history.replaceState(
        null,
        '',
        next === fallback ? `${pathname}${search}` : `${pathname}${search}#${next}`,
      );
      setViewState(next);
    },
    [fallback],
  );

  return [view, setView];
}
