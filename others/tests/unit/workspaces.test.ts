import { describe, expect, it } from 'vitest';
import {
  createWorkspaceSchema,
  formatJoinCode,
  normalizeJoinCode,
  safeJoinPath,
  updateMemberRoleSchema,
} from '../../shared/schemas/workspaces';
import { parseJoinInput } from '../../../frontend/features/workspaces/api';

describe('Workspace schemas and helpers', () => {
  it('validates workspace creation strictly', () => {
    expect(
      createWorkspaceSchema.safeParse({
        name: '  Flat 4B  ',
        type: 'household',
        description: '  ',
        timezone: 'Asia/Kolkata',
      }),
    ).toEqual({
      success: true,
      data: {
        name: 'Flat 4B',
        type: 'household',
        description: null,
        timezone: 'Asia/Kolkata',
      },
    });
    expect(createWorkspaceSchema.safeParse({ name: 'A', type: 'household' }).success).toBe(false);
    expect(createWorkspaceSchema.safeParse({ name: 'Trip', type: 'iou' }).success).toBe(false);
    expect(
      createWorkspaceSchema.safeParse({ name: 'Flat', type: 'household', id: 'spoofed' }).success,
    ).toBe(false);
  });

  it('normalizes and formats 8-character Crockford-style join codes', () => {
    expect(normalizeJoinCode('7k3m-9z2p')).toBe('7K3M9Z2P');
    expect(normalizeJoinCode('7K3M 9Z2P')).toBe('7K3M9Z2P');
    expect(formatJoinCode('7K3M9Z2P')).toBe('7K3M-9Z2P');
    // Ambiguous characters (0, 1, I, L, O, U) and wrong length rejected
    expect(normalizeJoinCode('01ILOU23')).toBeNull();
    expect(normalizeJoinCode('7K3M')).toBeNull();
  });

  it('prevents open redirects on post-login join continuation', () => {
    const valid = '/join/' + 'a'.repeat(43);
    expect(safeJoinPath(valid)).toBe(valid);
    expect(safeJoinPath('https://evil.example/join/' + 'a'.repeat(43))).toBeNull();
    expect(safeJoinPath('//evil.example/join/' + 'a'.repeat(43))).toBeNull();
    expect(safeJoinPath('/join/short')).toBeNull();
    expect(safeJoinPath('/workspaces/123')).toBeNull();
  });

  it('parses full invite links and raw join codes cleanly', () => {
    const token = 'AbC_-1234567890123456789012345678901234';
    expect(parseJoinInput(`https://kinspace.example/join/${token}`)).toEqual({ token });
    expect(parseJoinInput(`/join/${token}`)).toEqual({ token });
    expect(parseJoinInput('7K3M-9Z2P')).toEqual({ code: '7K3M-9Z2P' });
  });

  it('prevents escalating to owner via updateMemberRoleSchema', () => {
    expect(updateMemberRoleSchema.safeParse({ role: 'admin' }).success).toBe(true);
    expect(updateMemberRoleSchema.safeParse({ role: 'member' }).success).toBe(true);
    expect(updateMemberRoleSchema.safeParse({ role: 'owner' }).success).toBe(false);
  });
});
