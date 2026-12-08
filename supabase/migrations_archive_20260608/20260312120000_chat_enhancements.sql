-- Chat enhancements: attachments, audio, and participant management
-- This migration adds file/audio attachment support to chat messages,
-- creates the chat-attachments storage bucket, and adds the chat_participants
-- table for consultant join/leave tracking.

---------------------------------------------------------------------
-- 1. Attachment columns on chat_messages
---------------------------------------------------------------------
ALTER TABLE public.chat_messages ALTER COLUMN content DROP NOT NULL;

ALTER TABLE public.chat_messages
  ADD COLUMN IF NOT EXISTS attachment_path TEXT,
  ADD COLUMN IF NOT EXISTS attachment_name TEXT,
  ADD COLUMN IF NOT EXISTS attachment_type TEXT,
  ADD COLUMN IF NOT EXISTS attachment_size BIGINT;

ALTER TABLE public.chat_messages
  DROP CONSTRAINT IF EXISTS chat_messages_content_or_attachment;

ALTER TABLE public.chat_messages
  ADD CONSTRAINT chat_messages_content_or_attachment
  CHECK (content IS NOT NULL OR attachment_path IS NOT NULL);

---------------------------------------------------------------------
-- 2. chat-attachments storage bucket (private, 50 MB limit)
---------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'chat-attachments',
  'chat-attachments',
  false,
  52428800, -- 50 MB
  ARRAY[
    -- Documents
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain',
    'text/csv',
    'application/zip',
    -- Images
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    -- Audio
    'audio/webm',
    'audio/mp4',
    'audio/ogg',
    'audio/mpeg'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage RLS policies
CREATE POLICY "Authenticated users can upload chat attachments"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'chat-attachments');

CREATE POLICY "Clients can view own company chat attachments"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'chat-attachments'
  AND (
    is_internal_staff(auth.uid())
    OR (storage.foldername(name))[1] IN (
      SELECT p.company_id::text FROM profiles p WHERE p.id = auth.uid()
    )
  )
);

CREATE POLICY "Authenticated users can update chat attachments"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'chat-attachments')
WITH CHECK (bucket_id = 'chat-attachments');

CREATE POLICY "Staff can delete chat attachments"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'chat-attachments'
  AND is_internal_staff(auth.uid())
);

---------------------------------------------------------------------
-- 3. chat_participants table
---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.chat_participants (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  added_by UUID,
  role TEXT NOT NULL DEFAULT 'consultant' CHECK (role IN ('consultant')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  left_at TIMESTAMPTZ,
  UNIQUE(company_id, user_id, joined_at)
);

ALTER TABLE public.chat_participants ENABLE ROW LEVEL SECURITY;

-- Active participant unique index (only one active record per user+company)
CREATE UNIQUE INDEX IF NOT EXISTS idx_chat_participants_active
  ON public.chat_participants (company_id, user_id) WHERE left_at IS NULL;

-- Fast lookup for user's active participations
CREATE INDEX IF NOT EXISTS idx_chat_participants_user_active
  ON public.chat_participants (user_id) WHERE left_at IS NULL;

-- RLS policies
CREATE POLICY "Staff can manage chat participants"
ON public.chat_participants FOR ALL TO authenticated
USING (is_internal_staff(auth.uid()));

CREATE POLICY "Consultants can view own participations"
ON public.chat_participants FOR SELECT TO authenticated
USING (user_id = auth.uid());

---------------------------------------------------------------------
-- 4. Update chat_messages RLS: staff participants can send/view
---------------------------------------------------------------------
DROP POLICY IF EXISTS "Chat participants can view company messages" ON public.chat_messages;
CREATE POLICY "Chat participants can view company messages"
ON public.chat_messages FOR SELECT TO authenticated
USING (
  company_id IN (
    SELECT cp.company_id FROM chat_participants cp
    WHERE cp.user_id = auth.uid() AND cp.left_at IS NULL
  )
);

DROP POLICY IF EXISTS "Chat participants can send messages" ON public.chat_messages;
CREATE POLICY "Chat participants can send messages"
ON public.chat_messages FOR INSERT TO authenticated
WITH CHECK (
  sender_id = auth.uid()
  AND sender_type = 'staff'
  AND company_id IN (
    SELECT cp.company_id FROM chat_participants cp
    WHERE cp.user_id = auth.uid() AND cp.left_at IS NULL
  )
);
