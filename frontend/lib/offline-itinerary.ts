/**
 * Strictly opt-in, user-scoped, read-only offline trip itinerary storage.
 * SECURITY INVARIANT: Never persists auth tokens, personal expenses, private IOUs,
 * shared expense balances, chat messages, or member contact details.
 */

export const OFFLINE_PREFIX = 'kinspace.offlineItinerary.v1:';

export type OfflineItineraryDay = {
  id: string;
  day_number: number;
  day_date: string | null;
  city: string | null;
  title: string;
};

export type OfflineItineraryItem = {
  id: string;
  day_id: string;
  title: string;
  start_time: string | null;
  end_time: string | null;
  note: string | null;
  status: 'planned' | 'completed' | 'skipped';
};

export type OfflineItinerarySnapshot = {
  user_id: string;
  workspace_id: string;
  workspace_name: string;
  saved_at: string;
  origin: string | null;
  destinations: string[];
  start_date: string | null;
  end_date: string | null;
  days: OfflineItineraryDay[];
  items: OfflineItineraryItem[];
};

function keyFor(userId: string, workspaceId: string): string {
  return `${OFFLINE_PREFIX}${userId}:${workspaceId}`;
}

export function saveOfflineItinerary(snapshot: OfflineItinerarySnapshot): void {
  try {
    // Explicitly allowlist non-sensitive itinerary fields so extra keys are never persisted.
    const sanitized: OfflineItinerarySnapshot = {
      user_id: snapshot.user_id,
      workspace_id: snapshot.workspace_id,
      workspace_name: snapshot.workspace_name,
      saved_at: snapshot.saved_at,
      origin: snapshot.origin,
      destinations: Array.isArray(snapshot.destinations) ? [...snapshot.destinations] : [],
      start_date: snapshot.start_date,
      end_date: snapshot.end_date,
      days: snapshot.days.map((day) => ({
        id: day.id,
        day_number: day.day_number,
        day_date: day.day_date,
        city: day.city,
        title: day.title,
      })),
      items: snapshot.items.map((item) => ({
        id: item.id,
        day_id: item.day_id,
        title: item.title,
        start_time: item.start_time,
        end_time: item.end_time,
        note: item.note,
        status: item.status,
      })),
    };
    localStorage.setItem(
      keyFor(sanitized.user_id, sanitized.workspace_id),
      JSON.stringify(sanitized),
    );
  } catch {
    // Ignore storage quota errors gracefully; caller checks read-back state.
  }
}

export function getOfflineItinerary(
  userId: string,
  workspaceId: string,
): OfflineItinerarySnapshot | null {
  if (!userId || !workspaceId) return null;
  try {
    const raw = localStorage.getItem(keyFor(userId, workspaceId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OfflineItinerarySnapshot>;
    // Enforce strict user-scope isolation on read.
    if (parsed.user_id !== userId || parsed.workspace_id !== workspaceId) return null;
    if (!Array.isArray(parsed.days) || !Array.isArray(parsed.items)) return null;
    return parsed as OfflineItinerarySnapshot;
  } catch {
    return null;
  }
}

export function removeOfflineItinerary(userId: string, workspaceId: string): void {
  try {
    localStorage.removeItem(keyFor(userId, workspaceId));
  } catch {
    // Ignore storage access errors.
  }
}

/** Clear all offline itinerary snapshots across all users (called on logout / account switch). */
export function clearAllOfflineItineraries(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(OFFLINE_PREFIX)) keys.push(k);
    }
    for (const k of keys) localStorage.removeItem(k);
  } catch {
    // Ignore storage access errors.
  }
}
