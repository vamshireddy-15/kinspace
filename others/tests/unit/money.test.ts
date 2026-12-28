import { describe, expect, it } from 'vitest';
import {
  computeBalances,
  computeSplitsFromInputs,
  formatPaiseToInr,
  parseInrToPaise,
  parsePaiseString,
  parsePercentToBps,
  serializePaise,
  splitEqual,
  splitExact,
  splitPercentage,
  splitShares,
  suggestSettlements,
  summarizeBillForPeriod,
  validatePayers,
} from '../../shared/financial/money';

describe('Exact integer-paise financial math', () => {
  it('parses, serializes, and formats INR without floating-point drift', () => {
    expect(parseInrToPaise('₹1,250.50')).toBe(125050n);
    expect(parseInrToPaise('99.5')).toBe(9950n);
    expect(parseInrToPaise('0.01')).toBe(1n);
    expect(parsePaiseString(serializePaise(999999999999n))).toBe(999999999999n);
    expect(formatPaiseToInr(125000n)).toBe('₹1,250');
    expect(formatPaiseToInr(125005n)).toBe('₹1,250.05');
    expect(formatPaiseToInr(-4500n)).toBe('-₹45');
    expect(() => parseInrToPaise('-10')).toThrow();
    expect(() => parseInrToPaise('10.123')).toThrow();
    expect(() => parseInrToPaise('1e5')).toThrow();
  });

  it('splits equal amounts deterministically and preserves exact sum', () => {
    const res = splitEqual(10000n, ['c', 'a', 'b']);
    expect(res).toEqual([
      { member_id: 'a', owed_minor: 3334n },
      { member_id: 'b', owed_minor: 3333n },
      { member_id: 'c', owed_minor: 3333n },
    ]);
    expect(res.reduce((acc, r) => acc + r.owed_minor, 0n)).toBe(10000n);
    expect(splitEqual(1n, ['a', 'b', 'c']).map((x) => x.owed_minor)).toEqual([1n, 0n, 0n]);
  });

  it('validates exact splits and multi-payer totals strictly', () => {
    expect(
      splitExact(1000n, [
        { member_id: 'b', owed_minor: 400n },
        { member_id: 'a', owed_minor: 600n },
      ]),
    ).toEqual([
      { member_id: 'a', owed_minor: 600n },
      { member_id: 'b', owed_minor: 400n },
    ]);
    expect(() =>
      splitExact(1000n, [
        { member_id: 'a', owed_minor: 600n },
        { member_id: 'b', owed_minor: 399n },
      ]),
    ).toThrow();
    expect(() =>
      validatePayers(1000n, [
        { member_id: 'a', paid_minor: 700n },
        { member_id: 'a', paid_minor: 300n },
      ]),
    ).toThrow();
  });

  it('handles exact basis-point percentages and weighted shares', () => {
    const pct = splitPercentage(10001n, [
      { member_id: 'a', bps: 5000 },
      { member_id: 'b', bps: 3000 },
      { member_id: 'c', bps: 2000 },
    ]);
    expect(pct.reduce((acc, p) => acc + p.owed_minor, 0n)).toBe(10001n);
    expect(() =>
      splitPercentage(1000n, [
        { member_id: 'a', bps: 5000 },
        { member_id: 'b', bps: 4999 },
      ]),
    ).toThrow();

    const shares = splitShares(10000n, [
      { member_id: 'a', shares: 3 },
      { member_id: 'b', shares: 2 },
      { member_id: 'c', shares: 1 },
    ]);
    expect(shares.reduce((acc, s) => acc + s.owed_minor, 0n)).toBe(10000n);
    expect(shares[0]?.owed_minor).toBe(5000n);
  });

  it('derives zero-sum balances excluding pending settlements and suggests exact transfers', () => {
    const balances = computeBalances({
      expenses: [
        {
          payers: [
            { member_id: 'a', paid_minor: 6000n },
            { member_id: 'b', paid_minor: 3000n },
          ],
          splits: splitEqual(9000n, ['a', 'b', 'c']),
        },
      ],
      settlements: [
        { from_member_id: 'c', to_member_id: 'a', amount_minor: 1000n, status: 'pending' },
        { from_member_id: 'c', to_member_id: 'a', amount_minor: 500n, status: 'confirmed' },
      ],
    });
    expect(balances.get('a')).toBe(2500n);
    expect(balances.get('b')).toBe(0n);
    expect(balances.get('c')).toBe(-2500n);
    expect([...balances.values()].reduce((acc, v) => acc + v, 0n)).toBe(0n);
    expect(suggestSettlements(balances)).toEqual([
      { from_member_id: 'c', to_member_id: 'a', amount_minor: 2500n },
    ]);
  });

  it('parses percentage strings to exact basis points and computes all split modes', () => {
    expect(parsePercentToBps('33.33')).toBe(3333);
    expect(parsePercentToBps('50%')).toBe(5000);
    expect(parsePercentToBps('0.5')).toBe(50);
    expect(() => parsePercentToBps('0')).toThrow();
    expect(() => parsePercentToBps('100.01')).toThrow();
    expect(() => parsePercentToBps('12.345')).toThrow();

    expect(
      computeSplitsFromInputs(10000n, 'exact', [
        { member_id: 'a', value: '7000' },
        { member_id: 'b', value: '3000' },
      ]),
    ).toEqual([
      { member_id: 'a', owed_minor: 7000n, weight_value: null },
      { member_id: 'b', owed_minor: 3000n, weight_value: null },
    ]);

    expect(
      computeSplitsFromInputs(10000n, 'percentage', [
        { member_id: 'a', value: '7500' },
        { member_id: 'b', value: '2500' },
      ]),
    ).toEqual([
      { member_id: 'a', owed_minor: 7500n, weight_value: 7500 },
      { member_id: 'b', owed_minor: 2500n, weight_value: 2500 },
    ]);

    expect(
      computeSplitsFromInputs(9000n, 'shares', [
        { member_id: 'a', value: '2' },
        { member_id: 'b', value: '1' },
      ]),
    ).toEqual([
      { member_id: 'a', owed_minor: 6000n, weight_value: 2 },
      { member_id: 'b', owed_minor: 3000n, weight_value: 1 },
    ]);
  });

  it('computes billing-period paid, outstanding, and overpaid totals without mixing months', () => {
    const payments = [
      { amount_minor: 100000n, billing_period: '2026-12' },
      { amount_minor: 40000n, billing_period: '2026-12' },
      { amount_minor: 240000n, billing_period: '2026-11' },
      { amount_minor: 260000n, billing_period: '2026-10' },
    ];
    expect(summarizeBillForPeriod(240000n, payments, '2027-01')).toEqual({
      billing_period: '2027-01',
      expected_minor: 240000n,
      paid_minor: 0n,
      outstanding_minor: 240000n,
      overpaid_minor: 0n,
      payment_count: 0,
      status: 'unpaid',
    });
    expect(summarizeBillForPeriod(240000n, payments, '2026-12')).toEqual({
      billing_period: '2026-12',
      expected_minor: 240000n,
      paid_minor: 140000n,
      outstanding_minor: 100000n,
      overpaid_minor: 0n,
      payment_count: 2,
      status: 'partial',
    });
    expect(summarizeBillForPeriod(240000n, payments, '2026-11')).toEqual({
      billing_period: '2026-11',
      expected_minor: 240000n,
      paid_minor: 240000n,
      outstanding_minor: 0n,
      overpaid_minor: 0n,
      payment_count: 1,
      status: 'paid',
    });
    expect(summarizeBillForPeriod(240000n, payments, '2026-10')).toEqual({
      billing_period: '2026-10',
      expected_minor: 240000n,
      paid_minor: 260000n,
      outstanding_minor: 0n,
      overpaid_minor: 20000n,
      payment_count: 1,
      status: 'overpaid',
    });
  });
});
