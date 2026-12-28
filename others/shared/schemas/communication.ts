import { z } from 'zod';

export const sendMessageSchema = z
  .object({
    body: z.string().trim().min(1).max(1000),
    client_nonce: z.string().trim().min(8).max(80),
    reply_to_id: z.uuid().nullable().optional(),
  })
  .strict();

export const postAnnouncementSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    body: z.string().trim().min(1).max(1500),
    pinned: z.boolean().default(false),
  })
  .strict();

export const createPollSchema = z
  .object({
    question: z.string().trim().min(3).max(200),
    options: z.array(z.string().trim().min(1).max(100)).min(2).max(8),
  })
  .strict();

export const votePollSchema = z.object({ option_id: z.uuid() }).strict();

export const closePollSchema = z
  .object({
    decision_note: z
      .string()
      .trim()
      .max(300)
      .transform((v) => (v.length === 0 ? null : v))
      .nullable()
      .optional(),
  })
  .strict();

export const chatMessageSchema = z.object({
  id: z.uuid(),
  workspace_id: z.uuid(),
  sender_id: z.uuid(),
  sender_name_snapshot: z.string(),
  reply_to_id: z.uuid().nullable(),
  body: z.string(),
  created_at: z.string(),
});

export const announcementSchema = z.object({
  id: z.uuid(),
  author_id: z.uuid(),
  author_name_snapshot: z.string(),
  title: z.string(),
  body: z.string(),
  pinned: z.boolean(),
  created_at: z.string(),
});

export const pollViewSchema = z.object({
  id: z.uuid(),
  created_by: z.uuid(),
  created_by_name: z.string(),
  question: z.string(),
  status: z.enum(['open', 'closed']),
  decision_note: z.string().nullable(),
  closed_at: z.string().nullable(),
  created_at: z.string(),
  total_votes: z.number().int(),
  caller_option_id: z.uuid().nullable(),
  options: z.array(
    z.object({
      id: z.uuid(),
      label: z.string(),
      position: z.number().int(),
      vote_count: z.number().int(),
    }),
  ),
});

export const communicationSnapshotSchema = z.object({
  realtime_version: z.number().int().min(1),
  channel_topic: z.string(),
  messages: z.array(chatMessageSchema),
  has_more: z.boolean(),
  next_cursor: z.string().nullable(),
  unread_count: z.number().int(),
  announcements: z.array(announcementSchema),
  polls: z.array(pollViewSchema),
});

export type ChatMessage = z.infer<typeof chatMessageSchema>;
export type AnnouncementView = z.infer<typeof announcementSchema>;
export type PollView = z.infer<typeof pollViewSchema>;
export type CommunicationSnapshot = z.infer<typeof communicationSnapshotSchema>;
