import { describe, expect, it } from 'vitest';
import { computeBalances, splitEqual } from '../../shared/financial/money';
import {
  buildReminderMessage,
  buildWhatsAppShareUrl,
  classifyDueStatus,
} from '../../shared/financial/reminders';

describe('Guest settlements and payment reminders', () => {
  it('includes recorded_manual guest settlements in balances while excluding pending bilateral', () => {
    const balances = computeBalances({
      expenses: [
        {
          payers: [{ member_id: 'member-a', paid_minor: 9000n }],
          splits: splitEqual(9000n, ['member-a', 'member-b', 'guest-c']),
        },
      ],
      settlements: [
        {
          from_member_id: 'member-b',
          to_member_id: 'member-a',
          amount_minor: 3000n,
          status: 'pending',
        },
        {
          from_member_id: 'guest-c',
          to_member_id: 'member-a',
          amount_minor: 1000n,
          status: 'recorded_manual',
        },
      ],
    });
    expect(balances.get('member-a')).toBe(5000n);
    expect(balances.get('member-b')).toBe(-3000n);
    expect(balances.get('guest-c')).toBe(-2000n);
    expect([...balances.values()].reduce((a, b) => a + b, 0n)).toBe(0n);
  });

  it('classifies due statuses accurately across ISO dates', () => {
    expect(
      classifyDueStatus({ dueOn: '2026-12-20', outstandingMinor: 500n, todayIso: '2026-12-27' }),
    ).toBe('overdue');
    expect(
      classifyDueStatus({ dueOn: '2026-12-27', outstandingMinor: 500n, todayIso: '2026-12-27' }),
    ).toBe('due_today');
    expect(
      classifyDueStatus({ dueOn: '2026-12-30', outstandingMinor: 500n, todayIso: '2026-12-27' }),
    ).toBe('upcoming');
    expect(
      classifyDueStatus({ dueOn: '2026-12-20', outstandingMinor: 0n, todayIso: '2026-12-27' }),
    ).toBe('settled');
    expect(classifyDueStatus({ dueOn: null, outstandingMinor: 500n, todayIso: '2026-12-27' })).toBe(
      'open',
    );
  });

  it('builds personalized reminder text and safe WhatsApp click-to-chat URL', () => {
    const msg = buildReminderMessage({
      participantName: 'Rahul',
      workspaceName: 'Goa Weekend',
      amountMinor: 125050n,
      dueOn: '2026-12-25',
      status: 'overdue',
      isGuest: true,
    });
    expect(msg).toContain('Rahul');
    expect(msg).toContain('₹1,250.50');
    expect(msg).toContain('Goa Weekend');
    expect(msg).toContain('2026-12-25');
    expect(msg).toContain('record it in Kinspace');

    const wa = buildWhatsAppShareUrl(msg);
    expect(wa.startsWith('https://wa.me/?text=')).toBe(true);
    expect(decodeURIComponent(wa.replace('https://wa.me/?text=', ''))).toBe(msg);
  });
});
