import { m, useReducedMotion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Check,
  CheckSquare,
  Camera,
  CloudOff,
  Download,
  ExternalLink,
  LockKeyhole,
  MapPin,
  Plus,
  Route,
  ThumbsUp,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  formatPaiseToInr,
  parseInrToPaise,
  parsePaiseString,
  serializePaise,
} from '../../../others/shared/financial/money';
import {
  travelCategories,
  type TravelCategory,
  type TravelSnapshot,
} from '../../../others/shared/schemas/travel';
import { Button } from '@/components/ui/button';
import { Card, CardHeading } from '@/components/ui/card';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { Feedback } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { formatEditableInr } from '@/features/money/ExpenseSplitFields';
import { springSnappy } from '@/lib/motion';
import {
  getOfflineItinerary,
  removeOfflineItinerary,
  saveOfflineItinerary,
  type OfflineItinerarySnapshot,
} from '@/lib/offline-itinerary';
import { WorkspaceApiError } from '../workspaces/api';
import {
  addChecklistItem,
  addItineraryDay,
  addItineraryItem,
  addPersonalExpense,
  addTripPlace,
  deletePersonalExpense,
  getTravelSnapshot,
  reorderItineraryItem,
  saveTripDetails,
  setPlaceStatus,
  toggleChecklistItem,
  togglePlaceVote,
  updateItineraryItem,
} from './api';
import './travel.css';
import { TripGallery } from './TripGallery';

type TravelSubTab = 'board' | 'itinerary' | 'checklists' | 'budget' | 'photos';

const lifecycleLabels: Record<string, string> = {
  planning: 'Planning',
  upcoming: 'Upcoming',
  in_progress: 'In progress',
  completed: 'Completed',
  archived: 'Archived',
};

const placeCategoryLabels: Record<string, string> = {
  stay: 'Stay',
  food: 'Food',
  sight: 'Sight',
  activity: 'Activity',
  transport: 'Transport',
  other: 'Other',
};

function safeExternalUrl(url: string | null): string | null {
  if (!url) return null;
  return /^https?:\/\//i.test(url) ? url : null;
}

export function TravelPanel({
  token,
  workspaceId,
  workspaceName,
  userId,
  isAdmin,
  isArchived,
  onOpenExpenses,
  onOpenBalances,
}: {
  token: string;
  workspaceId: string;
  workspaceName?: string | undefined;
  userId?: string | undefined;
  isAdmin: boolean;
  isArchived: boolean;
  onOpenExpenses?: () => void;
  onOpenBalances?: () => void;
}) {
  const { notify } = useToast();
  const reduced = useReducedMotion();
  const [subTab, setSubTab] = useState<TravelSubTab>('board');
  const [data, setData] = useState<TravelSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offlineCopy, setOfflineCopy] = useState<OfflineItinerarySnapshot | null>(() =>
    userId ? getOfflineItinerary(userId, workspaceId) : null,
  );
  const [usingOfflineFallback, setUsingOfflineFallback] = useState(false);

  // Trip details dialog
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [origin, setOrigin] = useState('');
  const [destinationsText, setDestinationsText] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [lifecycle, setLifecycle] = useState<'planning' | 'upcoming' | 'in_progress' | 'completed'>(
    'planning',
  );
  const [budgetText, setBudgetText] = useState('');
  const [catBudgets, setCatBudgets] = useState<Partial<Record<TravelCategory, string>>>({});

  // Place dialog
  const [placeOpen, setPlaceOpen] = useState(false);
  const [placeTitle, setPlaceTitle] = useState('');
  const [placeCity, setPlaceCity] = useState('');
  const [placeCategory, setPlaceCategory] = useState<
    'stay' | 'food' | 'sight' | 'activity' | 'transport' | 'other'
  >('sight');
  const [placeLink, setPlaceLink] = useState('');
  const [placeEst, setPlaceEst] = useState('');
  const [placeNote, setPlaceNote] = useState('');

  // Itinerary dialogs
  const [dayOpen, setDayOpen] = useState(false);
  const [dayNum, setDayNum] = useState('1');
  const [dayDate, setDayDate] = useState('');
  const [dayCity, setDayCity] = useState('');
  const [dayTitle, setDayTitle] = useState('');

  const [itemDayId, setItemDayId] = useState<string | null>(null);
  const [itemTitle, setItemTitle] = useState('');
  const [itemStart, setItemStart] = useState('');
  const [itemEnd, setItemEnd] = useState('');
  const [itemPlaceId, setItemPlaceId] = useState('');
  const [itemNote, setItemNote] = useState('');

  // Checklists
  const [checkTitle, setCheckTitle] = useState('');
  const [checkScope, setCheckScope] = useState<'group' | 'personal'>('group');
  const [checkCat, setCheckCat] = useState('Packing');

  // Personal expenses (owner-only)
  const [pTitle, setPTitle] = useState('');
  const [pCat, setPCat] = useState<TravelCategory>('Misc');
  const [pAmount, setPAmount] = useState('');
  const [pNote, setPNote] = useState('');

  const buildOfflineSnapshot = useCallback(
    (snapshot: TravelSnapshot): OfflineItinerarySnapshot | null => {
      if (!userId) return null;
      return {
        user_id: userId,
        workspace_id: workspaceId,
        workspace_name: workspaceName ?? 'Trip workspace',
        saved_at: new Date().toISOString(),
        origin: snapshot.details?.origin ?? null,
        destinations: [...(snapshot.details?.destinations ?? [])],
        start_date: snapshot.details?.start_date ?? null,
        end_date: snapshot.details?.end_date ?? null,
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
    },
    [userId, workspaceId, workspaceName],
  );

  const load = useCallback(async () => {
    setError(null);
    setUsingOfflineFallback(false);
    try {
      const fresh = await getTravelSnapshot(token, workspaceId);
      setData(fresh);
      if (userId) {
        const existing = getOfflineItinerary(userId, workspaceId);
        if (existing) {
          const updated = buildOfflineSnapshot(fresh);
          if (updated) {
            saveOfflineItinerary(updated);
            setOfflineCopy(updated);
          }
        }
      }
    } catch (err) {
      // Never serve an offline copy if the server explicitly revoked/denied access.
      if (
        userId &&
        err instanceof WorkspaceApiError &&
        (err.status === 401 || err.status === 403 || err.status === 404)
      ) {
        removeOfflineItinerary(userId, workspaceId);
        setOfflineCopy(null);
        setError(err.message);
        return;
      }
      if (userId) {
        const cached = getOfflineItinerary(userId, workspaceId);
        if (cached) {
          setOfflineCopy(cached);
          setUsingOfflineFallback(true);
          return;
        }
      }
      setError(err instanceof WorkspaceApiError ? err.message : 'Could not load trip planner.');
    }
  }, [token, workspaceId, userId, buildOfflineSnapshot]);

  useEffect(() => {
    setOfflineCopy(userId ? getOfflineItinerary(userId, workspaceId) : null);
    setUsingOfflineFallback(false);
    void load();
  }, [load, userId, workspaceId]);

  useEffect(() => {
    if (!usingOfflineFallback) return;
    const handleOnline = () => {
      void load();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [usingOfflineFallback, load]);

  function handleSaveOffline() {
    if (!data || !userId) return;
    const snap = buildOfflineSnapshot(data);
    if (!snap) return;
    saveOfflineItinerary(snap);
    const verified = getOfflineItinerary(userId, workspaceId);
    setOfflineCopy(verified);
    notify(
      verified
        ? { kind: 'success', title: 'Itinerary saved for read-only offline viewing' }
        : { kind: 'error', title: 'Could not save offline copy on this device' },
    );
  }

  function handleRemoveOffline() {
    if (!userId) return;
    removeOfflineItinerary(userId, workspaceId);
    setOfflineCopy(null);
    if (usingOfflineFallback) {
      setUsingOfflineFallback(false);
      setError('You are offline and removed the saved itinerary copy.');
    }
    notify({ kind: 'success', title: 'Offline itinerary removed' });
  }

  function openEditDetails() {
    const d = data?.details;
    setOrigin(d?.origin ?? '');
    setDestinationsText((d?.destinations ?? []).join(', '));
    setStartDate(d?.start_date ?? '');
    setEndDate(d?.end_date ?? '');
    setLifecycle(
      d?.lifecycle && d.lifecycle !== 'archived'
        ? d.lifecycle
        : ('planning' as 'planning' | 'upcoming' | 'in_progress' | 'completed'),
    );
    setBudgetText(d ? formatEditableInr(parsePaiseString(d.budget_minor)) : '');
    const cb: Partial<Record<TravelCategory, string>> = {};
    if (d?.category_budgets) {
      for (const cat of travelCategories) {
        const raw = d.category_budgets[cat];
        if (raw) cb[cat] = formatEditableInr(parsePaiseString(raw));
      }
    }
    setCatBudgets(cb);
    setDetailsOpen(true);
  }

  async function handleSaveDetails(e: FormEvent) {
    e.preventDefault();
    try {
      const budgetMinor = budgetText.trim() ? parseInrToPaise(budgetText) : 0n;
      const parsedCats: Partial<Record<TravelCategory, string>> = {};
      for (const cat of travelCategories) {
        const val = catBudgets[cat]?.trim();
        if (val) parsedCats[cat] = serializePaise(parseInrToPaise(val));
      }
      await saveTripDetails(token, workspaceId, {
        origin: origin.trim() || null,
        destinations: destinationsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        start_date: startDate || null,
        end_date: endDate || null,
        lifecycle,
        budget_minor: serializePaise(budgetMinor),
        category_budgets: parsedCats,
      });
      setDetailsOpen(false);
      notify({ kind: 'success', title: 'Trip details saved' });
      await load();
    } catch (err) {
      notify({ kind: 'error', title: err instanceof Error ? err.message : 'Could not save trip' });
    }
  }

  async function handleAddPlace(e: FormEvent) {
    e.preventDefault();
    try {
      const est = placeEst.trim() ? serializePaise(parseInrToPaise(placeEst)) : null;
      await addTripPlace(token, workspaceId, {
        title: placeTitle.trim(),
        city: placeCity.trim() || null,
        category: placeCategory,
        link_url: placeLink.trim() || null,
        note: placeNote.trim() || null,
        estimated_minor: est,
      });
      setPlaceOpen(false);
      setPlaceTitle('');
      setPlaceCity('');
      setPlaceLink('');
      setPlaceEst('');
      setPlaceNote('');
      notify({ kind: 'success', title: 'Place added to board' });
      await load();
    } catch (err) {
      notify({ kind: 'error', title: err instanceof Error ? err.message : 'Could not add place' });
    }
  }

  async function handleAddDay(e: FormEvent) {
    e.preventDefault();
    try {
      await addItineraryDay(token, workspaceId, {
        day_number: Math.min(90, Math.max(1, Number.parseInt(dayNum, 10) || 1)),
        day_date: dayDate || null,
        city: dayCity.trim() || null,
        title: dayTitle.trim(),
      });
      setDayOpen(false);
      setDayTitle('');
      setDayCity('');
      setDayDate('');
      notify({ kind: 'success', title: 'Itinerary day added' });
      await load();
    } catch (err) {
      notify({ kind: 'error', title: err instanceof Error ? err.message : 'Could not add day' });
    }
  }

  async function handleAddItem(e: FormEvent) {
    e.preventDefault();
    if (!itemDayId) return;
    try {
      await addItineraryItem(token, workspaceId, {
        day_id: itemDayId,
        place_id: itemPlaceId || null,
        title: itemTitle.trim(),
        start_time: itemStart || null,
        end_time: itemEnd || null,
        note: itemNote.trim() || null,
        link_url: null,
      });
      setItemDayId(null);
      setItemTitle('');
      setItemStart('');
      setItemEnd('');
      setItemPlaceId('');
      setItemNote('');
      notify({ kind: 'success', title: 'Activity scheduled' });
      await load();
    } catch (err) {
      notify({
        kind: 'error',
        title: err instanceof Error ? err.message : 'Could not add activity',
      });
    }
  }

  async function handleAddChecklist(e: FormEvent) {
    e.preventDefault();
    if (!checkTitle.trim()) return;
    try {
      await addChecklistItem(token, workspaceId, {
        title: checkTitle.trim(),
        scope: checkScope,
        category: checkCat.trim() || 'Packing',
      });
      setCheckTitle('');
      await load();
    } catch (err) {
      notify({ kind: 'error', title: err instanceof Error ? err.message : 'Could not add item' });
    }
  }

  async function handleAddPersonal(e: FormEvent) {
    e.preventDefault();
    try {
      const minor = parseInrToPaise(pAmount);
      if (minor <= 0n) throw new Error('Amount must be greater than zero.');
      await addPersonalExpense(token, workspaceId, {
        title: pTitle.trim(),
        category: pCat,
        amount_minor: serializePaise(minor),
        note: pNote.trim() || null,
      });
      setPTitle('');
      setPAmount('');
      setPNote('');
      notify({ kind: 'success', title: 'Private expense saved' });
      await load();
    } catch (err) {
      notify({ kind: 'error', title: err instanceof Error ? err.message : 'Could not save' });
    }
  }

  if (usingOfflineFallback && offlineCopy) {
    const savedRoute = [offlineCopy.origin, ...offlineCopy.destinations].filter(Boolean);
    return (
      <Card>
        <div className="money-head-row">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="ws-role-pill ws-role-admin" role="status">
                <CloudOff size={13} aria-hidden="true" /> Offline copy · Read-only
              </span>
              <span className="money-meta tabular-nums">
                Saved {new Date(offlineCopy.saved_at).toLocaleString('en-IN')}
              </span>
            </div>
            <CardHeading>{offlineCopy.workspace_name} itinerary</CardHeading>
            {savedRoute.length > 0 && <p className="kit-caption">{savedRoute.join(' → ')}</p>}
            {offlineCopy.start_date && (
              <p className="money-meta tabular-nums">
                {offlineCopy.start_date}
                {offlineCopy.end_date ? ` → ${offlineCopy.end_date}` : ''}
              </p>
            )}
          </div>
          <div className="money-actions">
            <Button variant="outline" onClick={() => void load()}>
              Retry connection
            </Button>
            <Button variant="ghost" onClick={handleRemoveOffline}>
              Remove offline copy
            </Button>
          </div>
        </div>
        <p className="kit-caption">
          Showing only route, days, and stops saved on this device. Budgets, expenses, chat,
          personal lists, and IOUs are never stored offline.
        </p>
        {offlineCopy.days.length === 0 ? (
          <Feedback
            kind="empty"
            title="No itinerary days saved"
            description="Reconnect to add stops and refresh your offline copy."
          />
        ) : (
          <div className="travel-stack">
            {offlineCopy.days.map((day) => {
              const dayItems = offlineCopy.items.filter((i) => i.day_id === day.id);
              return (
                <section key={day.id} className="travel-day-card">
                  <p className="money-title">
                    Day {day.day_number}: {day.title}
                  </p>
                  <div className="money-meta tabular-nums">
                    {day.day_date && <span>{day.day_date}</span>}
                    {day.city && <span className="ws-role-pill">{day.city}</span>}
                  </div>
                  {dayItems.length === 0 ? (
                    <p className="kit-caption">No activities scheduled.</p>
                  ) : (
                    <ol className="travel-timeline">
                      {dayItems.map((it) => (
                        <li key={it.id} className="travel-timeline-item">
                          <span
                            className={`travel-timeline-dot ${
                              it.status === 'completed'
                                ? 'is-done'
                                : it.status === 'skipped'
                                  ? 'is-skipped'
                                  : ''
                            }`}
                            aria-hidden="true"
                          />
                          <div>
                            <p
                              className={`money-title ${it.status === 'skipped' ? 'line-through opacity-70' : ''}`}
                            >
                              {it.title}
                            </p>
                            <div className="money-meta tabular-nums">
                              {(it.start_time || it.end_time) && (
                                <span className="ws-role-pill">
                                  {it.start_time ?? '—'}
                                  {it.end_time ? `–${it.end_time}` : ''}
                                </span>
                              )}
                              <span className="ws-role-pill">{it.status}</span>
                            </div>
                            {it.note && <p className="kit-caption mt-1">{it.note}</p>}
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </Card>
    );
  }

  if (error) {
    return (
      <Feedback
        kind="error"
        title="Trip planner unavailable"
        description={error}
        action={
          <Button variant="outline" onClick={() => void load()}>
            Retry
          </Button>
        }
      />
    );
  }
  if (!data) {
    return <div className="ws-skeleton-card" style={{ height: 220 }} aria-busy="true" />;
  }

  const d = data.details;
  const routeStops = [d?.origin, ...(d?.destinations ?? [])].filter(Boolean) as string[];
  const budgetMinor = parsePaiseString(data.summary.budget_minor);
  const sharedActualMinor = parsePaiseString(data.summary.shared_actual_minor);
  const personalTotalMinor = parsePaiseString(data.summary.personal_total_minor);
  const plannedPlacesMinor = parsePaiseString(data.summary.planned_places_minor);
  const budgetPct =
    budgetMinor > 0n ? Math.min(100, Number((sharedActualMinor * 100n) / budgetMinor)) : 0;
  const overBudget = budgetMinor > 0n && sharedActualMinor > budgetMinor;

  const groupChecks = data.checklists.filter((c) => c.scope === 'group');
  const personalChecks = data.checklists.filter((c) => c.scope === 'personal');

  const subTabs: { key: TravelSubTab; label: string; icon: typeof MapPin }[] = [
    { key: 'board', label: 'Places & votes', icon: MapPin },
    { key: 'itinerary', label: 'Itinerary', icon: CalendarDays },
    { key: 'checklists', label: 'Checklists', icon: CheckSquare },
    { key: 'budget', label: 'Budget & private', icon: Wallet },
    { key: 'photos', label: 'Photos', icon: Camera },
  ];

  return (
    <div className="travel-stack">
      {/* Editorial Route & Lifecycle Banner */}
      <div className="travel-route-banner">
        <div className="travel-route-top">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="ws-role-pill ws-role-owner">
                <Route size={13} aria-hidden="true" /> {lifecycleLabels[d?.lifecycle ?? 'planning']}
              </span>
              {d?.start_date && (
                <span className="ws-role-pill tabular-nums">
                  {d.start_date}
                  {d.end_date ? ` → ${d.end_date}` : ''}
                </span>
              )}
            </div>
            <p className="travel-route-path">
              {routeStops.length > 0 ? (
                routeStops.map((stop, idx) => (
                  <span key={`${stop}-${idx}`} className="inline-flex items-center gap-2">
                    {idx > 0 && <span className="travel-route-connector" aria-hidden="true" />}
                    <span>{stop}</span>
                  </span>
                ))
              ) : (
                <span>Set origin, destinations & dates</span>
              )}
            </p>
            <div className="travel-meta-row tabular-nums mt-1">
              <span>
                Budget:{' '}
                <strong>{budgetMinor > 0n ? formatPaiseToInr(budgetMinor) : 'Not set'}</strong>
              </span>
              <span>
                · Shared actual: <strong>{formatPaiseToInr(sharedActualMinor)}</strong>
              </span>
              <span>· {data.places.length} ideas</span>
              <span>· {data.days.length} days</span>
            </div>
          </div>
          {isAdmin && !isArchived && (
            <Button variant="outline" onClick={openEditDetails}>
              Edit trip plan
            </Button>
          )}
        </div>
        {budgetMinor > 0n && (
          <div
            className="travel-meter-track"
            role="progressbar"
            aria-valuenow={budgetPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Shared budget used"
          >
            <div
              className={`travel-meter-fill ${overBudget ? 'is-over' : ''}`}
              style={{ width: `${budgetPct}%` }}
            />
          </div>
        )}
      </div>

      {/* Sub-navigation pills */}
      <div className="travel-subtabs" role="tablist" aria-label="Trip sections">
        {subTabs.map(({ key, label, icon: Icon }) => {
          const active = subTab === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(key)}
              className={active ? 'ws-segmented-btn is-active' : 'ws-segmented-btn'}
            >
              {active && (
                <m.span
                  layoutId="travel-subtab-pill"
                  className="ws-segmented-pill"
                  transition={reduced ? { duration: 0 } : springSnappy}
                  aria-hidden="true"
                />
              )}
              <span className="ws-segmented-label">
                <Icon size={15} aria-hidden="true" />
                {label}
              </span>
            </button>
          );
        })}
      </div>

      {subTab === 'photos' && (
        <TripGallery key={`${workspaceId}:${token}`} token={token} workspaceId={workspaceId} />
      )}

      {/* PLACES & VOTING BOARD */}
      {subTab === 'board' && (
        <Card>
          <div className="money-head-row">
            <CardHeading>Destination board</CardHeading>
            {!isArchived && (
              <Dialog open={placeOpen} onOpenChange={setPlaceOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline">
                    <Plus size={16} aria-hidden="true" /> Suggest place
                  </Button>
                </DialogTrigger>
                <DialogContent
                  title="Suggest a place or stay"
                  description="Friends can vote on suggestions. Trip organizers decide which stops become selected."
                >
                  <form
                    className="ws-form money-dialog-scroll"
                    onSubmit={(e) => void handleAddPlace(e)}
                  >
                    <Field label="Place name">
                      {(attrs) => (
                        <Input
                          {...attrs}
                          value={placeTitle}
                          onChange={(e) => setPlaceTitle(e.target.value)}
                          placeholder="e.g., Promenade Beach"
                        />
                      )}
                    </Field>
                    <div className="ws-form-row">
                      <Field label="City">
                        {(attrs) => (
                          <Input
                            {...attrs}
                            value={placeCity}
                            onChange={(e) => setPlaceCity(e.target.value)}
                            placeholder="Pondicherry"
                          />
                        )}
                      </Field>
                      <Field label="Category">
                        {(attrs) => (
                          <Select
                            {...attrs}
                            value={placeCategory}
                            onChange={(e) =>
                              setPlaceCategory(
                                e.target.value as
                                  'stay' | 'food' | 'sight' | 'activity' | 'transport' | 'other',
                              )
                            }
                          >
                            {Object.entries(placeCategoryLabels).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </Select>
                        )}
                      </Field>
                    </div>
                    <div className="ws-form-row">
                      <Field label="Estimated INR (optional)">
                        {(attrs) => (
                          <Input
                            {...attrs}
                            inputMode="decimal"
                            value={placeEst}
                            onChange={(e) => setPlaceEst(e.target.value)}
                            placeholder="1200"
                          />
                        )}
                      </Field>
                      <Field label="Link (https://)">
                        {(attrs) => (
                          <Input
                            {...attrs}
                            type="url"
                            value={placeLink}
                            onChange={(e) => setPlaceLink(e.target.value)}
                            placeholder="https://..."
                          />
                        )}
                      </Field>
                    </div>
                    <Field label="Notes (optional)">
                      {(attrs) => (
                        <Textarea
                          {...attrs}
                          rows={2}
                          value={placeNote}
                          onChange={(e) => setPlaceNote(e.target.value)}
                        />
                      )}
                    </Field>
                    <div className="ws-dialog-actions">
                      <Button variant="ghost" onClick={() => setPlaceOpen(false)}>
                        Cancel
                      </Button>
                      <Button type="submit">Add suggestion</Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            )}
          </div>

          {data.places.length === 0 ? (
            <Feedback
              kind="empty"
              title="No destination ideas yet"
              description="Add stays, cafes, beaches, or transit spots with links and estimates so the group can vote."
            />
          ) : (
            <div className="travel-places-grid">
              {data.places.map((pl) => {
                const href = safeExternalUrl(pl.link_url);
                return (
                  <article
                    key={pl.id}
                    className={`travel-place-card ${pl.status === 'selected' ? 'travel-place-selected' : ''}`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 mb-2">
                        <span className="ws-role-pill">{placeCategoryLabels[pl.category]}</span>
                        {pl.city && <span className="ws-role-pill">{pl.city}</span>}
                        {pl.status === 'selected' && (
                          <span className="ws-role-pill ws-role-owner">Selected</span>
                        )}
                        {pl.status === 'shortlisted' && (
                          <span className="ws-role-pill ws-role-admin">Shortlisted</span>
                        )}
                      </div>
                      <h3 className="money-title">{pl.title}</h3>
                      {pl.note && <p className="kit-caption mt-1">{pl.note}</p>}
                      <div className="money-meta tabular-nums mt-2">
                        {pl.estimated_minor !== null && (
                          <span>Est. {formatPaiseToInr(parsePaiseString(pl.estimated_minor))}</span>
                        )}
                        {href && (
                          <a
                            href={href}
                            target="_blank"
                            rel="noreferrer noopener"
                            className="travel-link-anchor"
                          >
                            Link <ExternalLink size={13} aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--color-border)]">
                      <button
                        type="button"
                        disabled={isArchived}
                        onClick={() =>
                          void togglePlaceVote(token, workspaceId, pl.id).then(() => load())
                        }
                        aria-pressed={pl.caller_voted}
                        className={`travel-vote-btn tabular-nums ${pl.caller_voted ? 'is-voted' : ''}`}
                      >
                        <ThumbsUp size={14} aria-hidden="true" />
                        <span>{pl.vote_count}</span>
                      </button>

                      {isAdmin && !isArchived && (
                        <Select
                          aria-label={`Decision status for ${pl.title}`}
                          value={pl.status}
                          onChange={(e) =>
                            void setPlaceStatus(
                              token,
                              workspaceId,
                              pl.id,
                              e.target.value as
                                'suggested' | 'shortlisted' | 'selected' | 'archived',
                            ).then(() => load())
                          }
                          className="w-32 min-h-[44px]"
                        >
                          <option value="suggested">Suggested</option>
                          <option value="shortlisted">Shortlisted</option>
                          <option value="selected">Selected</option>
                          <option value="archived">Archived</option>
                        </Select>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* DAY-BY-DAY ITINERARY */}
      {subTab === 'itinerary' && (
        <Card>
          <div className="money-head-row">
            <div>
              <CardHeading>Day-by-day itinerary</CardHeading>
              {userId && (
                <p className="kit-caption">
                  Optional offline copy saves route, days, and stops read-only on this device. Never
                  saves budgets, expenses, chat, personal items, or IOUs.
                </p>
              )}
            </div>
            <div className="money-actions">
              {userId &&
                (offlineCopy ? (
                  <Button variant="outline" onClick={handleRemoveOffline}>
                    <CloudOff size={15} aria-hidden="true" />
                    Saved offline · Remove
                  </Button>
                ) : (
                  <Button variant="outline" onClick={handleSaveOffline}>
                    <Download size={15} aria-hidden="true" /> Save offline
                  </Button>
                ))}
              {!isArchived && (
                <Dialog open={dayOpen} onOpenChange={setDayOpen}>
                  <DialogTrigger asChild>
                    <Button
                      variant="outline"
                      onClick={() => setDayNum(String((data.days.at(-1)?.day_number ?? 0) + 1))}
                    >
                      <Plus size={16} aria-hidden="true" /> Add day
                    </Button>
                  </DialogTrigger>
                  <DialogContent
                    title="Add itinerary day"
                    description="Organize your trip chronologically across one or more cities."
                  >
                    <form className="ws-form" onSubmit={(e) => void handleAddDay(e)}>
                      <div className="ws-form-row">
                        <Field label="Day number">
                          {(attrs) => (
                            <Input
                              {...attrs}
                              type="number"
                              min={1}
                              max={90}
                              value={dayNum}
                              onChange={(e) => setDayNum(e.target.value)}
                            />
                          )}
                        </Field>
                        <Field label="Date (optional)">
                          {(attrs) => (
                            <Input
                              {...attrs}
                              type="date"
                              value={dayDate}
                              onChange={(e) => setDayDate(e.target.value)}
                            />
                          )}
                        </Field>
                      </div>
                      <Field label="Title">
                        {(attrs) => (
                          <Input
                            {...attrs}
                            value={dayTitle}
                            onChange={(e) => setDayTitle(e.target.value)}
                            placeholder="e.g., Arrival & White Town"
                          />
                        )}
                      </Field>
                      <Field label="City (optional)">
                        {(attrs) => (
                          <Input
                            {...attrs}
                            value={dayCity}
                            onChange={(e) => setDayCity(e.target.value)}
                            placeholder="Pondicherry"
                          />
                        )}
                      </Field>
                      <div className="ws-dialog-actions">
                        <Button variant="ghost" onClick={() => setDayOpen(false)}>
                          Cancel
                        </Button>
                        <Button type="submit">Save day</Button>
                      </div>
                    </form>
                  </DialogContent>
                </Dialog>
              )}
            </div>
          </div>
          {userId && offlineCopy && (
            <p className="money-meta tabular-nums mb-2">
              <CloudOff size={13} className="inline mr-1" aria-hidden="true" />
              Last saved on this device: {new Date(offlineCopy.saved_at).toLocaleString('en-IN')}
            </p>
          )}

          {data.days.length === 0 ? (
            <Feedback
              kind="empty"
              title="No itinerary days yet"
              description="Add Day 1 to start scheduling stops, timings, and ordering."
            />
          ) : (
            <div className="travel-stack">
              {data.days.map((day) => {
                const dayItems = data.items.filter((i) => i.day_id === day.id);
                return (
                  <section key={day.id} className="travel-day-card">
                    <div className="money-head-row">
                      <div>
                        <p className="money-title">
                          Day {day.day_number}: {day.title}
                        </p>
                        <div className="money-meta tabular-nums">
                          {day.day_date && <span>{day.day_date}</span>}
                          {day.city && <span className="ws-role-pill">{day.city}</span>}
                        </div>
                      </div>
                      {!isArchived && (
                        <Button
                          variant="outline"
                          onClick={() => {
                            setItemDayId(day.id);
                            setItemTitle('');
                            setItemStart('');
                            setItemEnd('');
                            setItemPlaceId('');
                            setItemNote('');
                          }}
                        >
                          <Plus size={15} aria-hidden="true" /> Add stop
                        </Button>
                      )}
                    </div>

                    {dayItems.length === 0 ? (
                      <p className="kit-caption">No activities added to this day yet.</p>
                    ) : (
                      <ol className="travel-timeline">
                        {dayItems.map((it, idx) => (
                          <li key={it.id} className="travel-timeline-item">
                            <span
                              className={`travel-timeline-dot ${
                                it.status === 'completed'
                                  ? 'is-done'
                                  : it.status === 'skipped'
                                    ? 'is-skipped'
                                    : ''
                              }`}
                              aria-hidden="true"
                            />
                            <div>
                              <p
                                className={`money-title ${it.status === 'skipped' ? 'line-through opacity-70' : ''}`}
                              >
                                {it.title}
                              </p>
                              <div className="money-meta tabular-nums">
                                {(it.start_time || it.end_time) && (
                                  <span className="ws-role-pill">
                                    {it.start_time ?? '—'}
                                    {it.end_time ? `–${it.end_time}` : ''}
                                  </span>
                                )}
                                <span className="ws-role-pill">{it.status}</span>
                              </div>
                              {it.note && <p className="kit-caption mt-1">{it.note}</p>}
                            </div>
                            {!isArchived && (
                              <div className="money-actions">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`Move ${it.title} up`}
                                  disabled={idx === 0}
                                  onClick={() =>
                                    void reorderItineraryItem(token, workspaceId, it.id, 'up').then(
                                      () => load(),
                                    )
                                  }
                                >
                                  <ArrowUp size={16} aria-hidden="true" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`Move ${it.title} down`}
                                  disabled={idx === dayItems.length - 1}
                                  onClick={() =>
                                    void reorderItineraryItem(
                                      token,
                                      workspaceId,
                                      it.id,
                                      'down',
                                    ).then(() => load())
                                  }
                                >
                                  <ArrowDown size={16} aria-hidden="true" />
                                </Button>
                                <Button
                                  variant="outline"
                                  onClick={() =>
                                    void updateItineraryItem(token, workspaceId, it.id, {
                                      title: it.title,
                                      start_time: it.start_time,
                                      end_time: it.end_time,
                                      note: it.note,
                                      status: it.status === 'completed' ? 'planned' : 'completed',
                                    }).then(() => load())
                                  }
                                >
                                  <Check size={14} aria-hidden="true" />
                                  {it.status === 'completed' ? 'Undo' : 'Done'}
                                </Button>
                              </div>
                            )}
                          </li>
                        ))}
                      </ol>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* PACKING & PREPARATION CHECKLISTS */}
      {subTab === 'checklists' && (
        <div className="travel-stack">
          {!isArchived && (
            <Card>
              <form
                className="flex flex-wrap items-end gap-2"
                onSubmit={(e) => void handleAddChecklist(e)}
              >
                <div className="flex-1 min-w-[180px]">
                  <Field label="Add checklist item">
                    {(attrs) => (
                      <Input
                        {...attrs}
                        value={checkTitle}
                        onChange={(e) => setCheckTitle(e.target.value)}
                        placeholder="e.g., Sunscreen or train tickets"
                      />
                    )}
                  </Field>
                </div>
                <div className="w-36">
                  <Field label="Visibility">
                    {(attrs) => (
                      <Select
                        {...attrs}
                        value={checkScope}
                        onChange={(e) => setCheckScope(e.target.value as 'group' | 'personal')}
                      >
                        <option value="group">Group</option>
                        <option value="personal">Personal only</option>
                      </Select>
                    )}
                  </Field>
                </div>
                <div className="w-36">
                  <Field label="Category">
                    {(attrs) => (
                      <Input
                        {...attrs}
                        value={checkCat}
                        onChange={(e) => setCheckCat(e.target.value)}
                        placeholder="Packing"
                      />
                    )}
                  </Field>
                </div>
                <Button type="submit">Add item</Button>
              </form>
            </Card>
          )}

          <div className="travel-checklist-grid">
            <Card>
              <CardHeading>Group checklist ({groupChecks.length})</CardHeading>
              {groupChecks.length === 0 ? (
                <p className="kit-caption">Shared packing and prep items appear here.</p>
              ) : (
                <ul className="money-list">
                  {groupChecks.map((item) => (
                    <li key={item.id} className="money-row money-row-top">
                      <label className="inline-flex items-center gap-2 font-medium">
                        <input
                          type="checkbox"
                          checked={item.done}
                          disabled={isArchived}
                          onChange={() =>
                            void toggleChecklistItem(token, workspaceId, item.id, !item.done).then(
                              () => load(),
                            )
                          }
                        />
                        <span className={item.done ? 'line-through opacity-70' : ''}>
                          {item.title}
                        </span>
                      </label>
                      <span className="ws-role-pill">{item.category}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="travel-private-card">
              <CardHeading>
                <LockKeyhole size={16} className="inline mr-1.5" aria-hidden="true" />
                My personal list ({personalChecks.length})
              </CardHeading>
              <p className="kit-caption mb-2">
                Only your account can see these items — hidden from trip owners and admins.
              </p>
              {personalChecks.length === 0 ? (
                <p className="kit-caption">No personal packing items yet.</p>
              ) : (
                <ul className="money-list">
                  {personalChecks.map((item) => (
                    <li key={item.id} className="money-row money-row-top">
                      <label className="inline-flex items-center gap-2 font-medium">
                        <input
                          type="checkbox"
                          checked={item.done}
                          disabled={isArchived}
                          onChange={() =>
                            void toggleChecklistItem(token, workspaceId, item.id, !item.done).then(
                              () => load(),
                            )
                          }
                        />
                        <span className={item.done ? 'line-through opacity-70' : ''}>
                          {item.title}
                        </span>
                      </label>
                      <span className="ws-role-pill">{item.category}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* BUDGET VS ACTUAL, SUMMARY & OWNER-ONLY PERSONAL EXPENSES */}
      {subTab === 'budget' && (
        <div className="travel-stack">
          <Card>
            <div className="money-head-row">
              <CardHeading>Trip budget vs actual spending</CardHeading>
              <div className="money-actions">
                {onOpenExpenses && (
                  <Button variant="outline" onClick={onOpenExpenses}>
                    Shared expenses
                  </Button>
                )}
                {onOpenBalances && (
                  <Button variant="outline" onClick={onOpenBalances}>
                    Balances & settle
                  </Button>
                )}
              </div>
            </div>
            <p className="kit-caption">
              Actual spending sums effective shared expenses only (reimbursements/settlements are
              excluded to avoid double-counting). Personal expenses stay strictly private below.
            </p>
            <div className="travel-budget-grid tabular-nums">
              <div className="travel-stat-tile">
                <span className="travel-stat-label">Trip budget</span>
                <span className="travel-stat-value">
                  {budgetMinor > 0n ? formatPaiseToInr(budgetMinor) : '—'}
                </span>
              </div>
              <div className="travel-stat-tile">
                <span className="travel-stat-label">Shared actual</span>
                <span className={`travel-stat-value ${overBudget ? 'money-negative' : ''}`}>
                  {formatPaiseToInr(sharedActualMinor)}
                </span>
              </div>
              <div className="travel-stat-tile">
                <span className="travel-stat-label">Selected stops est.</span>
                <span className="travel-stat-value">{formatPaiseToInr(plannedPlacesMinor)}</span>
              </div>
              <div className="travel-stat-tile">
                <span className="travel-stat-label">Remaining</span>
                <span
                  className={`travel-stat-value ${
                    budgetMinor > 0n && budgetMinor < sharedActualMinor
                      ? 'money-negative'
                      : 'money-positive'
                  }`}
                >
                  {budgetMinor > 0n ? formatPaiseToInr(budgetMinor - sharedActualMinor) : '—'}
                </span>
              </div>
            </div>

            <div className="travel-stack mt-2">
              {travelCategories.map((cat) => {
                const catBudgetRaw = d?.category_budgets[cat];
                const catBudget = catBudgetRaw ? parsePaiseString(catBudgetRaw) : 0n;
                const catActualRaw = data.summary.shared_by_category[cat];
                const catActual = catActualRaw ? parsePaiseString(catActualRaw) : 0n;
                if (catBudget === 0n && catActual === 0n) return null;
                const pct =
                  catBudget > 0n ? Math.min(100, Number((catActual * 100n) / catBudget)) : 100;
                return (
                  <div key={cat} className="grid gap-1">
                    <div className="flex justify-between text-sm font-medium tabular-nums">
                      <span>{cat}</span>
                      <span>
                        {formatPaiseToInr(catActual)}
                        {catBudget > 0n ? ` / ${formatPaiseToInr(catBudget)}` : ''}
                      </span>
                    </div>
                    {catBudget > 0n && (
                      <div className="travel-meter-track">
                        <div
                          className={`travel-meter-fill ${catActual > catBudget ? 'is-over' : ''}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>

          <Card className="travel-private-card">
            <div className="money-head-row">
              <CardHeading>
                <LockKeyhole size={17} className="inline mr-1.5" aria-hidden="true" />
                My personal travel expenses
              </CardHeading>
              <span className="ws-role-pill ws-role-owner tabular-nums">
                Private total: {formatPaiseToInr(personalTotalMinor)}
              </span>
            </div>
            <p className="kit-caption">
              Strictly owner-only in PostgreSQL RLS. Neither the trip owner, workspace admins, nor
              other members can read, modify, or see these in shared balances or summaries.
            </p>

            {!isArchived && (
              <form
                className="flex flex-wrap items-end gap-2 mt-2"
                onSubmit={(e) => void handleAddPersonal(e)}
              >
                <div className="flex-1 min-w-[160px]">
                  <Field label="Item">
                    {(attrs) => (
                      <Input
                        {...attrs}
                        value={pTitle}
                        onChange={(e) => setPTitle(e.target.value)}
                        placeholder="e.g., Souvenir or coffee"
                      />
                    )}
                  </Field>
                </div>
                <div className="w-36">
                  <Field label="Category">
                    {(attrs) => (
                      <Select
                        {...attrs}
                        value={pCat}
                        onChange={(e) => setPCat(e.target.value as TravelCategory)}
                      >
                        {travelCategories.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                </div>
                <div className="w-32">
                  <Field label="INR (₹)">
                    {(attrs) => (
                      <Input
                        {...attrs}
                        inputMode="decimal"
                        value={pAmount}
                        onChange={(e) => setPAmount(e.target.value)}
                        placeholder="350"
                      />
                    )}
                  </Field>
                </div>
                <div className="flex-1 min-w-[140px]">
                  <Field label="Note (optional)">
                    {(attrs) => (
                      <Input
                        {...attrs}
                        value={pNote}
                        onChange={(e) => setPNote(e.target.value)}
                        placeholder="Private memo"
                      />
                    )}
                  </Field>
                </div>
                <Button type="submit">Add private</Button>
              </form>
            )}

            {data.personal_expenses.length === 0 ? (
              <p className="kit-caption mt-2">No personal travel expenses recorded.</p>
            ) : (
              <ul className="money-list mt-2">
                {data.personal_expenses.map((pe) => (
                  <li key={pe.id} className="money-row money-row-top">
                    <div>
                      <p className="money-title">{pe.title}</p>
                      <div className="money-meta tabular-nums">
                        <span className="ws-role-pill">{pe.category}</span>
                        <span>{pe.spent_on}</span>
                        {pe.note && <span>· {pe.note}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="money-amount tabular-nums">
                        {formatPaiseToInr(parsePaiseString(pe.amount_minor))}
                      </span>
                      {!isArchived && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete private expense ${pe.title}`}
                          onClick={() =>
                            void deletePersonalExpense(token, workspaceId, pe.id).then(() => load())
                          }
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {/* Edit trip details dialog */}
      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent
          title="Edit trip plan & budget"
          description="Set destinations, travel dates, lifecycle status, and INR spending targets."
        >
          <form className="ws-form money-dialog-scroll" onSubmit={(e) => void handleSaveDetails(e)}>
            <Field label="Starting city (origin)">
              {(attrs) => (
                <Input
                  {...attrs}
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  placeholder="Chennai"
                />
              )}
            </Field>
            <Field label="Destinations (comma-separated)">
              {(attrs) => (
                <Input
                  {...attrs}
                  value={destinationsText}
                  onChange={(e) => setDestinationsText(e.target.value)}
                  placeholder="Pondicherry, Auroville"
                />
              )}
            </Field>
            <div className="ws-form-row">
              <Field label="Start date">
                {(attrs) => (
                  <Input
                    {...attrs}
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                )}
              </Field>
              <Field label="End date">
                {(attrs) => (
                  <Input
                    {...attrs}
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                )}
              </Field>
            </div>
            <div className="ws-form-row">
              <Field label="Stage">
                {(attrs) => (
                  <Select
                    {...attrs}
                    value={lifecycle}
                    onChange={(e) =>
                      setLifecycle(
                        e.target.value as 'planning' | 'upcoming' | 'in_progress' | 'completed',
                      )
                    }
                  >
                    <option value="planning">Planning</option>
                    <option value="upcoming">Upcoming</option>
                    <option value="in_progress">In progress</option>
                    <option value="completed">Completed</option>
                  </Select>
                )}
              </Field>
              <Field label="Overall budget (INR ₹)">
                {(attrs) => (
                  <Input
                    {...attrs}
                    inputMode="decimal"
                    value={budgetText}
                    onChange={(e) => setBudgetText(e.target.value)}
                    placeholder="20000"
                  />
                )}
              </Field>
            </div>
            <div className="ws-form-row">
              {travelCategories.map((cat) => (
                <Field key={cat} label={`${cat} budget (₹)`}>
                  {(attrs) => (
                    <Input
                      {...attrs}
                      inputMode="decimal"
                      value={catBudgets[cat] ?? ''}
                      onChange={(e) =>
                        setCatBudgets((prev) => ({ ...prev, [cat]: e.target.value }))
                      }
                      placeholder="Optional"
                    />
                  )}
                </Field>
              ))}
            </div>
            <div className="ws-dialog-actions">
              <Button variant="ghost" onClick={() => setDetailsOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save trip</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add itinerary activity dialog */}
      <Dialog open={!!itemDayId} onOpenChange={(o) => !o && setItemDayId(null)}>
        <DialogContent
          title="Add itinerary stop"
          description="Schedule an activity or link an existing place idea."
        >
          <form className="ws-form" onSubmit={(e) => void handleAddItem(e)}>
            <Field label="Activity title">
              {(attrs) => (
                <Input
                  {...attrs}
                  value={itemTitle}
                  onChange={(e) => setItemTitle(e.target.value)}
                  placeholder="e.g., Sunrise at Rock Beach"
                />
              )}
            </Field>
            <div className="ws-form-row">
              <Field label="Start time">
                {(attrs) => (
                  <Input
                    {...attrs}
                    type="time"
                    value={itemStart}
                    onChange={(e) => setItemStart(e.target.value)}
                  />
                )}
              </Field>
              <Field label="End time">
                {(attrs) => (
                  <Input
                    {...attrs}
                    type="time"
                    value={itemEnd}
                    onChange={(e) => setItemEnd(e.target.value)}
                  />
                )}
              </Field>
            </div>
            {data.places.length > 0 && (
              <Field label="Link destination (optional)">
                {(attrs) => (
                  <Select
                    {...attrs}
                    value={itemPlaceId}
                    onChange={(e) => setItemPlaceId(e.target.value)}
                  >
                    <option value="">None</option>
                    {data.places.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            )}
            <Field label="Note (optional)">
              {(attrs) => (
                <Textarea
                  {...attrs}
                  rows={2}
                  value={itemNote}
                  onChange={(e) => setItemNote(e.target.value)}
                />
              )}
            </Field>
            <div className="ws-dialog-actions">
              <Button variant="ghost" onClick={() => setItemDayId(null)}>
                Cancel
              </Button>
              <Button type="submit">Add stop</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
