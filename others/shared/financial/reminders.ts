import { formatPaiseToInr } from './money';

export type DueBucket = 'overdue' | 'due_today' | 'upcoming' | 'settled' | 'open';

export function classifyDueStatus(params: {
  dueOn: string | null | undefined;
  outstandingMinor: bigint;
  todayIso: string;
}): DueBucket {
  if (params.outstandingMinor <= 0n) return 'settled';
  if (!params.dueOn) return 'open';
  if (params.dueOn < params.todayIso) return 'overdue';
  if (params.dueOn === params.todayIso) return 'due_today';
  return 'upcoming';
}

export function dueBucketLabel(bucket: DueBucket): string {
  switch (bucket) {
    case 'overdue':
      return 'Overdue';
    case 'due_today':
      return 'Due today';
    case 'upcoming':
      return 'Upcoming';
    case 'settled':
      return 'Settled';
    case 'open':
      return 'Open';
  }
}

/** Generate a polite, user-initiated reminder message (never sent automatically). */
export function buildReminderMessage(params: {
  participantName: string;
  workspaceName: string;
  amountMinor: bigint;
  dueOn?: string | null;
  status?: DueBucket;
  isGuest?: boolean;
}): string {
  const name = params.participantName.trim() || 'there';
  const amount = formatPaiseToInr(params.amountMinor);
  const dueClause = params.dueOn
    ? params.status === 'overdue'
      ? ` (it was due on ${params.dueOn})`
      : params.status === 'due_today'
        ? ` (due today, ${params.dueOn})`
        : ` (due by ${params.dueOn})`
    : '';
  const tail = params.isGuest
    ? 'Whenever you transfer it, let me know so I can record it in Kinspace.'
    : 'Once you transfer it, please mark it paid in Kinspace so we can confirm it together.';
  return `Hi ${name}, gentle reminder about your share of ${amount} for ${params.workspaceName}${dueClause}. ${tail}`;
}

/** Pure WhatsApp click-to-chat URL with no phone number collected and zero paid APIs. */
export function buildWhatsAppShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
