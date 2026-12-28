import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  BarChart3,
  Megaphone,
  MessageSquare,
  Pin,
  Plus,
  RefreshCw,
  Reply,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type {
  ChatMessage,
  CommunicationSnapshot,
} from '../../../others/shared/schemas/communication';
import { Button } from '@/components/ui/button';
import { Card, CardHeading } from '@/components/ui/card';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { Feedback } from '@/components/ui/feedback';
import { Field, Input, Textarea } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { supabase } from '@/features/auth/client';
import { WorkspaceApiError } from '@/features/workspaces/api';
import {
  closePoll,
  createPoll,
  deleteAnnouncement,
  getCommunicationSnapshot,
  markChatRead,
  postAnnouncement,
  sendMessage,
  votePoll,
} from './api';
import './communication.css';

type ConnState = 'connecting' | 'live' | 'reconnecting' | 'offline';
type CommSubTab = 'chat' | 'announcements' | 'polls';

function formatTime(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    day: 'numeric',
    month: 'short',
  }).format(new Date(iso));
}

function mergeUniqueMessages(existing: readonly ChatMessage[], incoming: readonly ChatMessage[]) {
  const map = new Map<string, ChatMessage>();
  for (const m of existing) map.set(m.id, m);
  for (const m of incoming) map.set(m.id, m);
  return [...map.values()].sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export function ChatPanel({
  token,
  workspaceId,
  userId,
  isAdmin,
  isArchived,
  onUnreadChange,
}: {
  token: string;
  workspaceId: string;
  userId: string;
  isAdmin: boolean;
  isArchived: boolean;
  onUnreadChange?: (count: number) => void;
}) {
  const { notify } = useToast();
  const [subTab, setSubTab] = useState<CommSubTab>('chat');
  const [snap, setSnap] = useState<CommunicationSnapshot | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [conn, setConn] = useState<ConnState>('connecting');
  const [loadingOlder, setLoadingOlder] = useState(false);

  // Composer
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [sendBusy, setSendBusy] = useState(false);
  const [nonce, setNonce] = useState(() => crypto.randomUUID());

  // Announcement dialog
  const [annOpen, setAnnOpen] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPinned, setAnnPinned] = useState(false);

  // Poll dialog
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQ, setPollQ] = useState('');
  const [pollOpts, setPollOpts] = useState('Yes\nNo');

  const channelRef = useRef<RealtimeChannel | null>(null);
  const streamEndRef = useRef<HTMLDivElement | null>(null);

  const loadSnapshot = useCallback(
    async (markRead = false) => {
      try {
        const res = await getCommunicationSnapshot(token, workspaceId);
        setError(null);
        setSnap(res);
        setMessages((cur) => mergeUniqueMessages(cur, res.messages));
        onUnreadChange?.(res.unread_count);
        if (markRead && res.unread_count > 0) {
          void markChatRead(token, workspaceId)
            .then(() => onUnreadChange?.(0))
            .catch(() => undefined);
        }
      } catch (err) {
        setError(
          err instanceof WorkspaceApiError ? err.message : 'Could not load workspace messages.',
        );
      }
    },
    [token, workspaceId, onUnreadChange],
  );

  useEffect(() => {
    setMessages([]);
    void loadSnapshot(true);
  }, [loadSnapshot]);

  // Subscribe strictly to private, versioned invalidation-only channel.
  // NO message bodies or private data ever travel over Realtime broadcast.
  const channelTopic = snap?.channel_topic ?? null;
  useEffect(() => {
    if (!supabase || !channelTopic) {
      setConn('offline');
      return;
    }
    const client = supabase;
    setConn('connecting');
    const channel = client.channel(channelTopic, {
      config: { private: true, broadcast: { self: false } },
    });
    channelRef.current = channel;

    channel
      .on('broadcast', { event: 'refresh' }, () => {
        // Deduplicated authorized refetch via Hono API (fresh RLS check every time)
        void loadSnapshot(subTab === 'chat');
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') setConn('live');
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setConn('reconnecting');
        else if (status === 'CLOSED') setConn('offline');
      });

    return () => {
      channelRef.current = null;
      void client.removeChannel(channel);
    };
  }, [channelTopic, loadSnapshot, subTab]);

  // Scroll latest messages into view gently when new messages arrive on chat tab
  useEffect(() => {
    if (subTab === 'chat' && messages.length > 0) {
      streamEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, subTab]);

  function notifyPeers(kind: 'message' | 'announcement' | 'poll') {
    // Invalidation-only ping: zero user content broadcast
    void channelRef.current?.send({
      type: 'broadcast',
      event: 'refresh',
      payload: { kind, at: new Date().toISOString() },
    });
  }

  async function handleLoadOlder() {
    if (!snap?.next_cursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const older = await getCommunicationSnapshot(token, workspaceId, snap.next_cursor);
      setMessages((cur) => mergeUniqueMessages(older.messages, cur));
      setSnap((cur) =>
        cur ? { ...cur, has_more: older.has_more, next_cursor: older.next_cursor } : older,
      );
    } catch {
      notify({ kind: 'error', title: 'Could not load earlier messages' });
    } finally {
      setLoadingOlder(false);
    }
  }

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body || sendBusy) return;
    setSendBusy(true);
    try {
      const created = await sendMessage(token, workspaceId, {
        body,
        client_nonce: nonce,
        reply_to_id: replyTo?.id ?? null,
      });
      setMessages((cur) => mergeUniqueMessages(cur, [created]));
      setDraft('');
      setReplyTo(null);
      setNonce(crypto.randomUUID());
      notifyPeers('message');
    } catch (err) {
      notify({
        kind: 'error',
        title: err instanceof Error ? err.message : 'Message failed to send',
      });
    } finally {
      setSendBusy(false);
    }
  }

  async function handlePostAnnouncement(e: FormEvent) {
    e.preventDefault();
    try {
      await postAnnouncement(token, workspaceId, {
        title: annTitle.trim(),
        body: annBody.trim(),
        pinned: annPinned,
      });
      setAnnOpen(false);
      setAnnTitle('');
      setAnnBody('');
      setAnnPinned(false);
      notify({ kind: 'success', title: 'Announcement posted' });
      notifyPeers('announcement');
      await loadSnapshot(false);
    } catch (err) {
      notify({
        kind: 'error',
        title: err instanceof Error ? err.message : 'Could not post announcement',
      });
    }
  }

  async function handleCreatePoll(e: FormEvent) {
    e.preventDefault();
    const options = pollOpts
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (options.length < 2) {
      notify({ kind: 'error', title: 'Enter at least 2 poll options (one per line).' });
      return;
    }
    try {
      await createPoll(token, workspaceId, { question: pollQ.trim(), options });
      setPollOpen(false);
      setPollQ('');
      setPollOpts('Yes\nNo');
      notify({ kind: 'success', title: 'Poll created' });
      notifyPeers('poll');
      await loadSnapshot(false);
    } catch (err) {
      notify({
        kind: 'error',
        title: err instanceof Error ? err.message : 'Could not create poll',
      });
    }
  }

  const msgById = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);

  if (error) {
    return (
      <Feedback
        kind="error"
        title="Chat unavailable"
        description={error}
        action={
          <Button variant="outline" onClick={() => void loadSnapshot(false)}>
            Retry
          </Button>
        }
      />
    );
  }
  if (!snap) {
    return <div className="ws-skeleton-card" style={{ height: 260 }} aria-busy="true" />;
  }

  const openPollCount = snap.polls.filter((p) => p.status === 'open').length;

  return (
    <div className="comm-stack">
      <div className="money-head-row">
        <div className="travel-subtabs" role="tablist" aria-label="Communication sections">
          {(
            [
              { key: 'chat' as const, label: 'Group chat', icon: MessageSquare },
              {
                key: 'announcements' as const,
                label: `Announcements (${snap.announcements.length})`,
                icon: Megaphone,
              },
              { key: 'polls' as const, label: `Polls (${openPollCount} open)`, icon: BarChart3 },
            ] as const
          ).map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={subTab === key}
              onClick={() => setSubTab(key)}
              className={subTab === key ? 'ws-segmented-btn is-active' : 'ws-segmented-btn'}
            >
              <span className="ws-segmented-label">
                <Icon size={15} aria-hidden="true" />
                {label}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`comm-conn-pill ${
              conn === 'live' ? 'is-live' : conn === 'reconnecting' ? 'is-reconnecting' : ''
            }`}
            aria-live="polite"
          >
            <span className="comm-conn-dot" aria-hidden="true" />
            {conn === 'live'
              ? 'Live'
              : conn === 'reconnecting'
                ? 'Reconnecting'
                : conn === 'connecting'
                  ? 'Connecting'
                  : 'Manual refresh'}
          </span>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Refresh messages"
            onClick={() => void loadSnapshot(subTab === 'chat')}
          >
            <RefreshCw size={15} aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* GROUP CHAT */}
      {subTab === 'chat' && (
        <Card className="comm-stream-card">
          {snap.has_more && (
            <div className="text-center">
              <Button variant="ghost" loading={loadingOlder} onClick={() => void handleLoadOlder()}>
                Load earlier messages
              </Button>
            </div>
          )}

          <div className="comm-messages" role="log" aria-label="Workspace messages">
            {messages.length === 0 ? (
              <Feedback
                kind="empty"
                title="No messages yet"
                description="Kick off the conversation with your roommates or travel crew. Messages stay private to active members."
              />
            ) : (
              messages.map((msg) => {
                const mine = msg.sender_id === userId;
                const target = msg.reply_to_id ? msgById.get(msg.reply_to_id) : null;
                return (
                  <div key={msg.id} className={`comm-bubble-wrap ${mine ? 'is-mine' : ''}`}>
                    <div className="comm-bubble-meta">
                      <strong>{mine ? 'You' : msg.sender_name_snapshot}</strong>
                      <span className="tabular-nums">{formatTime(msg.created_at)}</span>
                    </div>
                    <div className="comm-bubble">
                      {target && (
                        <span className="comm-reply-quote">
                          <strong>{target.sender_name_snapshot}:</strong> {target.body.slice(0, 80)}
                        </span>
                      )}
                      {msg.body}
                    </div>
                    {!isArchived && (
                      <button
                        type="button"
                        className="comm-reply-action"
                        onClick={() => setReplyTo(msg)}
                      >
                        <Reply size={12} aria-hidden="true" /> Reply
                      </button>
                    )}
                  </div>
                );
              })
            )}
            <div ref={streamEndRef} />
          </div>

          {!isArchived && (
            <>
              {replyTo && (
                <div className="comm-reply-banner">
                  <span>
                    Replying to <strong>{replyTo.sender_name_snapshot}</strong>:{' '}
                    {replyTo.body.slice(0, 60)}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Cancel reply"
                    onClick={() => setReplyTo(null)}
                  >
                    <X size={15} aria-hidden="true" />
                  </Button>
                </div>
              )}
              <form className="comm-composer" onSubmit={(e) => void handleSend(e)}>
                <Input
                  aria-label="Write a message"
                  value={draft}
                  maxLength={1000}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a message…"
                  disabled={sendBusy}
                />
                <Button type="submit" loading={sendBusy} disabled={!draft.trim()}>
                  <Send size={16} aria-hidden="true" /> Send
                </Button>
              </form>
            </>
          )}
        </Card>
      )}

      {/* ANNOUNCEMENTS */}
      {subTab === 'announcements' && (
        <Card>
          <div className="money-head-row">
            <CardHeading>Announcements</CardHeading>
            {isAdmin && !isArchived && (
              <Dialog open={annOpen} onOpenChange={setAnnOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline">
                    <Plus size={16} aria-hidden="true" /> Post announcement
                  </Button>
                </DialogTrigger>
                <DialogContent
                  title="Post workspace announcement"
                  description="Only workspace owners and admins can publish announcements."
                >
                  <form className="ws-form" onSubmit={(e) => void handlePostAnnouncement(e)}>
                    <Field label="Title">
                      {(attrs) => (
                        <Input
                          {...attrs}
                          value={annTitle}
                          onChange={(e) => setAnnTitle(e.target.value)}
                          placeholder="e.g., Wi-Fi password updated"
                        />
                      )}
                    </Field>
                    <Field label="Details">
                      {(attrs) => (
                        <Textarea
                          {...attrs}
                          rows={3}
                          value={annBody}
                          onChange={(e) => setAnnBody(e.target.value)}
                        />
                      )}
                    </Field>
                    <label className="inline-flex items-center gap-2 font-medium text-sm">
                      <input
                        type="checkbox"
                        checked={annPinned}
                        onChange={(e) => setAnnPinned(e.target.checked)}
                      />
                      Pin to top
                    </label>
                    <div className="ws-dialog-actions">
                      <Button variant="ghost" onClick={() => setAnnOpen(false)}>
                        Cancel
                      </Button>
                      <Button type="submit">Publish</Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            )}
          </div>
          {snap.announcements.length === 0 ? (
            <p className="kit-caption">
              {isAdmin
                ? 'No announcements posted yet.'
                : 'No announcements yet. Owners and admins post important updates here.'}
            </p>
          ) : (
            <div className="comm-stack">
              {snap.announcements.map((a) => (
                <article key={a.id} className={`comm-ann-card ${a.pinned ? 'is-pinned' : ''}`}>
                  <div className="money-row-top">
                    <div>
                      <p className="money-title">
                        {a.pinned && <Pin size={14} className="inline mr-1" aria-hidden="true" />}
                        {a.title}
                      </p>
                      <p className="money-meta tabular-nums">
                        {a.author_name_snapshot} · {formatTime(a.created_at)}
                      </p>
                    </div>
                    {isAdmin && !isArchived && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete announcement ${a.title}`}
                        onClick={() =>
                          void deleteAnnouncement(token, workspaceId, a.id).then(() => {
                            notifyPeers('announcement');
                            return loadSnapshot(false);
                          })
                        }
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                  <p className="text-sm leading-relaxed">{a.body}</p>
                </article>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* POLLS */}
      {subTab === 'polls' && (
        <Card>
          <div className="money-head-row">
            <CardHeading>Group polls</CardHeading>
            {!isArchived && (
              <Dialog open={pollOpen} onOpenChange={setPollOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline">
                    <Plus size={16} aria-hidden="true" /> Create poll
                  </Button>
                </DialogTrigger>
                <DialogContent
                  title="Create a group poll"
                  description="Each active member gets one vote (changeable while open)."
                >
                  <form className="ws-form" onSubmit={(e) => void handleCreatePoll(e)}>
                    <Field label="Question">
                      {(attrs) => (
                        <Input
                          {...attrs}
                          value={pollQ}
                          onChange={(e) => setPollQ(e.target.value)}
                          placeholder="e.g., What time should we leave?"
                        />
                      )}
                    </Field>
                    <Field label="Options (one per line, 2–8)">
                      {(attrs) => (
                        <Textarea
                          {...attrs}
                          rows={4}
                          value={pollOpts}
                          onChange={(e) => setPollOpts(e.target.value)}
                        />
                      )}
                    </Field>
                    <div className="ws-dialog-actions">
                      <Button variant="ghost" onClick={() => setPollOpen(false)}>
                        Cancel
                      </Button>
                      <Button type="submit">Post poll</Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            )}
          </div>
          {snap.polls.length === 0 ? (
            <p className="kit-caption">
              No polls yet. Start a quick vote for dinner, rules, or plans.
            </p>
          ) : (
            <div className="comm-stack">
              {snap.polls.map((poll) => {
                const canClose =
                  poll.status === 'open' && !isArchived && (poll.created_by === userId || isAdmin);
                return (
                  <article key={poll.id} className="comm-ann-card">
                    <div className="money-row-top">
                      <div>
                        <p className="money-title">{poll.question}</p>
                        <p className="money-meta tabular-nums">
                          {poll.created_by_name} · {poll.total_votes}{' '}
                          {poll.total_votes === 1 ? 'vote' : 'votes'} ·{' '}
                          <span className="ws-role-pill">
                            {poll.status === 'open' ? 'Open' : 'Closed'}
                          </span>
                        </p>
                      </div>
                      {canClose && (
                        <Button
                          variant="outline"
                          onClick={() =>
                            void closePoll(token, workspaceId, poll.id).then(() => {
                              notify({ kind: 'success', title: 'Poll closed' });
                              notifyPeers('poll');
                              return loadSnapshot(false);
                            })
                          }
                        >
                          Close poll
                        </Button>
                      )}
                    </div>
                    <div className="grid gap-2 mt-2">
                      {poll.options.map((opt) => {
                        const pct =
                          poll.total_votes > 0
                            ? Math.round((opt.vote_count / poll.total_votes) * 100)
                            : 0;
                        const selected = poll.caller_option_id === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={poll.status !== 'open' || isArchived}
                            aria-pressed={selected}
                            className={`comm-poll-option ${selected ? 'is-selected' : ''}`}
                            onClick={() =>
                              void votePoll(token, workspaceId, poll.id, opt.id).then(() => {
                                notifyPeers('poll');
                                return loadSnapshot(false);
                              })
                            }
                          >
                            <span
                              className="comm-poll-bar"
                              style={{ width: `${pct}%` }}
                              aria-hidden="true"
                            />
                            <span>{opt.label}</span>
                            <span className="tabular-nums text-xs">
                              {opt.vote_count} ({pct}%)
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    {poll.decision_note && (
                      <p className="kit-caption mt-2">Decision: {poll.decision_note}</p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
