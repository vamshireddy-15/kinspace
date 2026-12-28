import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  OFFLINE_PREFIX,
  clearAllOfflineItineraries,
  getOfflineItinerary,
  removeOfflineItinerary,
  saveOfflineItinerary,
  type OfflineItinerarySnapshot,
} from '../../../frontend/lib/offline-itinerary';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    key(index: number) {
      return [...store.keys()][index] ?? null;
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

function sampleSnapshot(
  userId: string,
  workspaceId: string,
  overrides: Partial<OfflineItinerarySnapshot> = {},
): OfflineItinerarySnapshot {
  return {
    user_id: userId,
    workspace_id: workspaceId,
    workspace_name: 'Pondicherry Weekend',
    saved_at: '2026-12-28T10:00:00.000Z',
    origin: 'Chennai',
    destinations: ['Pondicherry', 'Auroville'],
    start_date: '2027-01-15',
    end_date: '2027-01-17',
    days: [
      {
        id: 'day-1',
        day_number: 1,
        day_date: '2027-01-15',
        city: 'Pondicherry',
        title: 'White Town walk',
      },
    ],
    items: [
      {
        id: 'item-1',
        day_id: 'day-1',
        title: 'Promenade sunrise',
        start_time: '06:00',
        end_time: '07:30',
        note: 'Meet near Gandhi statue',
        status: 'planned',
      },
    ],
    ...overrides,
  };
}

describe('offline itinerary storage', () => {
  const memoryStorage = createMemoryStorage();

  beforeEach(() => {
    memoryStorage.clear();
    vi.stubGlobal('localStorage', memoryStorage);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('isolates cached itineraries per authenticated user', () => {
    saveOfflineItinerary(sampleSnapshot('user-a', 'ws-1'));

    expect(getOfflineItinerary('user-a', 'ws-1')?.workspace_name).toBe('Pondicherry Weekend');
    expect(getOfflineItinerary('user-b', 'ws-1')).toBeNull();
  });

  it('rejects tampered snapshots whose embedded user or workspace id does not match', () => {
    const key = `${OFFLINE_PREFIX}user-b:ws-1`;
    localStorage.setItem(key, JSON.stringify(sampleSnapshot('user-a', 'ws-1')));

    expect(getOfflineItinerary('user-b', 'ws-1')).toBeNull();
  });

  it('strips unexpected sensitive fields before saving', () => {
    const noisy = {
      ...sampleSnapshot('user-a', 'ws-1'),
      access_token: 'secret-jwt',
      budget_minor: '500000',
      personal_expenses: [{ title: 'Private souvenir', amount_minor: '9000' }],
      ious: [{ title: 'Private loan' }],
      messages: [{ body: 'Group chat text' }],
    } as OfflineItinerarySnapshot;

    saveOfflineItinerary(noisy);

    const raw = localStorage.getItem(`${OFFLINE_PREFIX}user-a:ws-1`);
    expect(raw).not.toBeNull();
    expect(raw).not.toContain('secret-jwt');
    expect(raw).not.toContain('budget_minor');
    expect(raw).not.toContain('personal_expenses');
    expect(raw).not.toContain('Private souvenir');
    expect(raw).not.toContain('ious');
    expect(raw).not.toContain('Group chat text');
  });

  it('removes a single workspace copy without touching others', () => {
    saveOfflineItinerary(sampleSnapshot('user-a', 'ws-1'));
    saveOfflineItinerary(sampleSnapshot('user-a', 'ws-2', { workspace_name: 'Goa Trip' }));

    removeOfflineItinerary('user-a', 'ws-1');

    expect(getOfflineItinerary('user-a', 'ws-1')).toBeNull();
    expect(getOfflineItinerary('user-a', 'ws-2')?.workspace_name).toBe('Goa Trip');
  });

  it('clears all offline itineraries across users while preserving unrelated keys', () => {
    localStorage.setItem('kinspace.theme', 'dark');
    saveOfflineItinerary(sampleSnapshot('user-a', 'ws-1'));
    saveOfflineItinerary(sampleSnapshot('user-b', 'ws-2'));

    clearAllOfflineItineraries();

    expect(getOfflineItinerary('user-a', 'ws-1')).toBeNull();
    expect(getOfflineItinerary('user-b', 'ws-2')).toBeNull();
    expect(localStorage.getItem('kinspace.theme')).toBe('dark');
  });
});
