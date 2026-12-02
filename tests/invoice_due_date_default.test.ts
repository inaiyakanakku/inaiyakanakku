import { describe, it, expect } from 'vitest';
import { addDaysToIsoDate } from '../src/components/views/CreateInvoiceView';

describe('Default Due Date Calculation (1 Day After Invoice Date)', () => {
  it('adds 1 calendar day cleanly mid-month', () => {
    expect(addDaysToIsoDate('2026-12-02', 1)).toBe('2026-12-03');
  });

  it('rolls month boundaries accurately (including leap and non-leap February)', () => {
    expect(addDaysToIsoDate('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDaysToIsoDate('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDaysToIsoDate('2024-02-29', 1)).toBe('2024-03-01');
  });

  it('rolls year boundaries cleanly on Dec 31', () => {
    expect(addDaysToIsoDate('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('strips ISO timestamps before incrementing by 1 day', () => {
    expect(addDaysToIsoDate('2026-11-30T18:30:00.000Z', 1)).toBe('2026-12-01');
  });
});
