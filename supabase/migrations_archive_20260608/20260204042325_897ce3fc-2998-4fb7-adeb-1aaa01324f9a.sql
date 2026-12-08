-- Create chat_messages table for persisting messages
CREATE TABLE public.chat_messages (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL,
  sender_type text NOT NULL CHECK (sender_type IN ('client', 'staff')),
  content text NOT NULL,
  is_read boolean DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Add chat_recipient_user_id to companies (who receives client chat messages)
ALTER TABLE public.companies 
ADD COLUMN chat_recipient_user_id uuid;

-- Enable RLS
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

-- Clients can view messages for their company
CREATE POLICY "Clients can view own company messages"
ON public.chat_messages
FOR SELECT
USING (
  company_id IN (
    SELECT company_id FROM profiles WHERE id = auth.uid()
  )
);

-- Clients can insert messages for their company
CREATE POLICY "Clients can send messages for own company"
ON public.chat_messages
FOR INSERT
WITH CHECK (
  company_id IN (
    SELECT company_id FROM profiles WHERE id = auth.uid()
  )
  AND sender_type = 'client'
  AND sender_id = auth.uid()
);

-- Staff can manage all messages
CREATE POLICY "Staff can manage messages"
ON public.chat_messages
FOR ALL
USING (is_internal_staff(auth.uid()));

-- Create index for efficient queries
CREATE INDEX idx_chat_messages_company_id ON public.chat_messages(company_id);
CREATE INDEX idx_chat_messages_created_at ON public.chat_messages(created_at DESC);
CREATE INDEX idx_chat_messages_recipient ON public.chat_messages(company_id, sender_type, is_read);