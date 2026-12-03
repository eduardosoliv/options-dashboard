// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import RiskSplitSection, { severity } from './RiskSplitSection.jsx';

afterEach(cleanup);

/**
 * @param {number} assignedCount
 * @param {number} pctDeployed
 * @returns {import('./riskSplit.js').Scenario}
 */
const s = (assignedCount, pctDeployed) => ({
  drawdown: 15,
  assignedCount,
  totalCount: 10,
  capital: 0,
  loss: 0,
  pctDeployed,
});

describe('severity', () => {
  it('uses the dashboard card bands', () => {
    expect(severity(s(0, 0))).toBe('safe');
    expect(severity(s(1, 24.9))).toBe('mixed');
    expect(severity(s(1, 25))).toBe('warn');
    expect(severity(s(1, 50))).toBe('danger');
    expect(severity(s(1, 80))).toBe('critical');
  });
});

describe('RiskSplitSection', () => {
  const put = {
    status: 'IN PLAY',
    type: 'Short Put',
    price: 100,
    contracts: 1,
    riskLevel: 9000,
  };

  it('renders both buckets and when long-dated puts step in', () => {
    const { container } = render(
      <RiskSplitSection
        asOf="2026-12-01"
        trades={[
          { ...put, expires: 'Feb 19, 27', strike: 90 },
          { ...put, expires: 'Jan 21, 28', strike: 80 },
        ]}
      />,
    );
    const text = container.textContent;
    expect(text).toContain('Expiring ≤ 270 DTE');
    expect(text).toContain('Expiring > 270 DTE');
    expect(text.match(/Drawdown/g)).toHaveLength(6);
    expect(text).toContain('Moving into ≤ 270 DTE: Apr 2027 $8,000');
  });

  it('omits the step-in line when nothing is long-dated', () => {
    const { container } = render(
      <RiskSplitSection
        asOf="2026-12-01"
        trades={[{ ...put, expires: 'Feb 19, 27', strike: 90 }]}
      />,
    );
    expect(container.textContent).not.toContain('Moving into');
  });
});
