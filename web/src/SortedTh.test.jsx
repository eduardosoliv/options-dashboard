// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import SortedTh from './SortedTh.jsx';

afterEach(cleanup);

/** @param {import('react').ReactNode} cell */
const inRow = (cell) => (
  <table>
    <thead>
      <tr>{cell}</tr>
    </thead>
  </table>
);

describe('SortedTh', () => {
  it('defaults to ascending, left-aligned', () => {
    const { getByRole } = render(inRow(<SortedTh label="Expires" />));
    const th = getByRole('columnheader');
    expect(th.textContent?.trim()).toBe('Expires');
    expect(th.getAttribute('aria-sort')).toBe('ascending');
    expect(th.className).toContain('text-left');
    expect(th.className).toContain('text-amber-400');
  });

  it('supports descending, right-aligned', () => {
    const { getByRole } = render(inRow(<SortedTh label="Loss" dir="desc" right />));
    const th = getByRole('columnheader');
    expect(th.getAttribute('aria-sort')).toBe('descending');
    expect(th.className).toContain('text-right');
  });
});
