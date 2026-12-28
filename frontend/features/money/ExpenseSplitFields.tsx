import { useMemo } from 'react';
import {
  computeSplitsFromInputs,
  formatPaiseToInr,
  parseInrToPaise,
  parsePercentToBps,
  serializePaise,
} from '../../../others/shared/financial/money';
import type { SplitMethod } from '../../../others/shared/schemas/money';
import type { WorkspaceMember } from '../../../others/shared/schemas/workspaces';
import { Field, Input, Select } from '@/components/ui/field';

function memberLabel(members: readonly WorkspaceMember[], id: string): string {
  return members.find((m) => m.id === id)?.display_name_snapshot ?? 'Member';
}

export function formatEditableInr(paise: bigint): string {
  const rupees = paise / 100n;
  const rem = paise % 100n;
  return rem === 0n ? rupees.toString(10) : `${rupees}.${rem.toString(10).padStart(2, '0')}`;
}

export function buildSplitInputsPayload(
  splitMethod: SplitMethod,
  selectedIds: readonly string[],
  splitValues: Readonly<Record<string, string>>,
): { member_id: string; value?: string }[] {
  if (selectedIds.length === 0) {
    throw new Error('Select at least one participant to split with.');
  }
  return selectedIds.map((id) => {
    if (splitMethod === 'exact') {
      const minor = parseInrToPaise(splitValues[id] || '0');
      return { member_id: id, value: serializePaise(minor) };
    }
    if (splitMethod === 'percentage') {
      const bps = parsePercentToBps(splitValues[id] || '');
      return { member_id: id, value: String(bps) };
    }
    if (splitMethod === 'shares') {
      const raw = (splitValues[id] || '1').trim();
      if (!/^\d+$/.test(raw) || Number.parseInt(raw, 10) <= 0) {
        throw new Error('Share weights must be positive whole numbers.');
      }
      return { member_id: id, value: raw };
    }
    return { member_id: id };
  });
}

/**
 * Reusable payer selector, split method picker, participant checkboxes (Member/Guest),
 * per-participant custom inputs, and live exact integer-paise preview.
 * Shared across Expenses, Recurring bill payments, Grocery conversions, and Maintenance conversions.
 */
export function ExpenseSplitFields({
  members,
  amountInput,
  payerId,
  onPayerChange,
  splitMethod,
  onSplitMethodChange,
  selectedIds,
  onSelectedIdsChange,
  splitValues,
  onSplitValuesChange,
  showPayer = true,
}: {
  members: readonly WorkspaceMember[];
  amountInput: string;
  payerId: string;
  onPayerChange: (id: string) => void;
  splitMethod: SplitMethod;
  onSplitMethodChange: (method: SplitMethod) => void;
  selectedIds: readonly string[];
  onSelectedIdsChange: (ids: string[]) => void;
  splitValues: Readonly<Record<string, string>>;
  onSplitValuesChange: (next: Record<string, string>) => void;
  showPayer?: boolean;
}) {
  const preview = useMemo<{ ok: true; text: string } | { ok: false; error: string } | null>(() => {
    if (!amountInput.trim()) return null;
    try {
      const total = parseInrToPaise(amountInput);
      if (total <= 0n || selectedIds.length === 0) return null;
      const inputs = buildSplitInputsPayload(splitMethod, selectedIds, splitValues);
      const computed = computeSplitsFromInputs(total, splitMethod, inputs);
      return {
        ok: true,
        text: computed
          .map((a) => `${memberLabel(members, a.member_id)}: ${formatPaiseToInr(a.owed_minor)}`)
          .join(' · '),
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Check split values.',
      };
    }
  }, [amountInput, members, selectedIds, splitMethod, splitValues]);

  return (
    <>
      {showPayer && (
        <Field label="Paid by">
          {(attrs) => (
            <Select {...attrs} value={payerId} onChange={(e) => onPayerChange(e.target.value)}>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.display_name_snapshot ?? 'Member'}
                  {m.participant_kind === 'guest' ? ' (Guest)' : ''}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
      <Field label="Split method">
        {(attrs) => (
          <Select
            {...attrs}
            value={splitMethod}
            onChange={(e) => onSplitMethodChange(e.target.value as SplitMethod)}
          >
            <option value="equal">Equal</option>
            <option value="exact">Exact INR</option>
            <option value="percentage">Percentage (%)</option>
            <option value="shares">Weighted shares</option>
          </Select>
        )}
      </Field>
      <div className="money-split-list" role="group" aria-label="Split participants">
        {members.map((m) => {
          const checked = selectedIds.includes(m.id);
          return (
            <div key={m.id} className="money-split-row">
              <label className="inline-flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    onSelectedIdsChange(
                      selectedIds.includes(m.id)
                        ? selectedIds.filter((x) => x !== m.id)
                        : [...selectedIds, m.id],
                    )
                  }
                />
                <span>{m.display_name_snapshot ?? 'Member'}</span>
                <span
                  className={`ws-role-pill ${m.participant_kind === 'guest' ? 'ws-status-archived' : ''}`}
                >
                  {m.participant_kind === 'guest' ? 'Guest' : 'Member'}
                </span>
              </label>
              {checked && splitMethod !== 'equal' && (
                <Input
                  className="money-split-value"
                  aria-label={`${m.display_name_snapshot ?? 'Member'} ${splitMethod} value`}
                  inputMode="decimal"
                  placeholder={
                    splitMethod === 'exact' ? '₹' : splitMethod === 'percentage' ? '%' : 'Shares'
                  }
                  value={splitValues[m.id] ?? ''}
                  onChange={(e) => onSplitValuesChange({ ...splitValues, [m.id]: e.target.value })}
                />
              )}
            </div>
          );
        })}
      </div>
      {preview?.ok && (
        <div className="money-preview-box">
          <strong>Exact preview</strong>
          <span className="tabular-nums">{preview.text}</span>
        </div>
      )}
      {preview && !preview.ok && splitMethod !== 'equal' && (
        <p className="ws-inline-error" role="status">
          {preview.error}
        </p>
      )}
    </>
  );
}
