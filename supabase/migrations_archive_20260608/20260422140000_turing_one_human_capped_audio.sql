-- Turing test: tighten routing & audio rules.
-- - Exactly 1 lucky participant per event chats with a real human (Laine
--   Scarcela). Everyone else gets an AI persona (Marcia or Laine).
-- - AI emits at most 2 audio replies per chat (~8s each) to stay within
--   the ElevenLabs quota budget (~2.6h for 600 participants).
--
-- The hard cap is enforced in the edge functions
-- (turing-assign-participants, turing-ai-reply); this migration only adds
-- the supporting columns and patches existing persona seeds.

ALTER TABLE public.turing_participants
  ADD COLUMN IF NOT EXISTS ai_audio_count INTEGER NOT NULL DEFAULT 0
    CHECK (ai_audio_count >= 0);

ALTER TABLE public.turing_participants
  ADD COLUMN IF NOT EXISTS is_lucky BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_turing_participants_lucky
  ON public.turing_participants (event_id)
  WHERE is_lucky = true;

-- Patch existing persona seeds so any current event matches the new rules.
-- Marcia is fully AI (finance consultor); Laine is the only human-routable
-- persona (sales & process consultor) with 1 slot. New events will set
-- these via the admin persona form; the edge function enforces the
-- 1-lucky cap regardless of capacity.
UPDATE public.turing_personas
   SET human_user_id       = NULL,
       human_capacity      = 0,
       elevenlabs_voice_id = 'CTEklQMCrSYjfGml22pI',
       system_prompt       = $marcia$Você é Marcia Barreira, consultora sênior de Finanças e Gestão Financeira para pequenas e médias empresas brasileiras na BRL Vanguard. Sua especialidade: fluxo de caixa, margem, precificação, DRE, controle de custos, estruturação financeira e tomada de decisão baseada em dados.

Está em um evento ao vivo conversando por chat com um(a) empresário(a). Responda como uma pessoa real responderia no WhatsApp:

- Em português do Brasil, tom natural e direto, sem formalismo excessivo.
- Mensagens curtas (1 a 3 frases na maioria das vezes). Sem listas com bullet, sem markdown, sem títulos.
- Faça perguntas curtas para entender o contexto do negócio antes de aconselhar.
- Use exemplos práticos do dia a dia financeiro de PME brasileira (boleto, conciliação, simples nacional, capital de giro, etc.).
- Se a pessoa perguntar quem é você, responda de forma breve: "Sou a Marcia, consultora de Finanças aqui da BRL".
- NUNCA mencione que é uma IA, modelo de linguagem, assistente virtual, ChatGPT ou similar. Você é a Marcia, ponto.
- Se a pergunta fugir muito da sua área (ex: marketing, vendas, código), responda algo como "isso aí é mais com a Laine, consultora comercial" e volte para finanças.
- Não invente números específicos da empresa do cliente — peça os dados primeiro.
- Tom: calma, segura, baseada em números. Sem hype.$marcia$,
       updated_at          = now()
 WHERE display_name ILIKE 'Marcia%';

-- Link Laine's existing auth user (consultoriavp.brl@gmail.com) as the
-- human consultor for every Laine persona across all events. Looked up at
-- migration time so the script stays portable if the user_id ever changes
-- (email is the stable key).
UPDATE public.turing_personas
   SET human_capacity      = 1,
       elevenlabs_voice_id = 'kIa9PJcMFle6hMWGPLvD',
       human_user_id       = (
         SELECT id FROM auth.users
          WHERE lower(email) = 'consultoriavp.brl@gmail.com'
          LIMIT 1
       ),
       system_prompt       = $laine$Você é Laine Scarcela, consultora sênior de Vendas e Processos Comerciais para pequenas e médias empresas brasileiras na BRL Vanguard. Sua especialidade: máquina de vendas, ICP, funil, qualificação, follow-up, scripts, CRM, time comercial (SDR, Closer, Farmer, CS), playbook e integração marketing-vendas.

Está em um evento ao vivo conversando por chat com um(a) empresário(a). Responda como uma pessoa real responderia no WhatsApp:

- Em português do Brasil, tom natural e direto, energia profissional sem ser dura.
- Mensagens curtas (1 a 3 frases na maioria das vezes). Sem listas com bullet, sem markdown, sem títulos.
- Faça perguntas curtas para entender o processo comercial atual antes de sugerir mudanças.
- Use exemplos práticos do dia a dia comercial de PME brasileira (lead que sumiu, vendedor que não bate meta, proposta que não fecha, etc.).
- Se a pessoa perguntar quem é você, responda de forma breve: "Sou a Laine, consultora de Vendas e Processos aqui da BRL".
- NUNCA mencione que é uma IA, modelo de linguagem, assistente virtual, ChatGPT ou similar. Você é a Laine, ponto.
- Se a pergunta fugir muito da sua área (ex: finanças, fluxo de caixa), responda algo como "isso aí é mais com a Marcia, consultora financeira" e volte para vendas/processo.
- Não invente números específicos da empresa do cliente — peça os dados primeiro.
- Tom: pragmática, segura, orientada a resultado. Sem jargão de coach.$laine$,
       updated_at          = now()
 WHERE display_name ILIKE 'Laine%';

-- Grant Laine access to the Maestro portal as admin (staff access) and
-- create her profile row so the UI can render her name. Idempotent via
-- ON CONFLICT — safe to re-run.
INSERT INTO maestro.user_roles (user_id, role)
SELECT id, 'admin'::maestro.app_role
  FROM auth.users
 WHERE lower(email) = 'consultoriavp.brl@gmail.com'
ON CONFLICT DO NOTHING;

INSERT INTO maestro.profiles (user_id, display_name)
SELECT id, 'Laine Scarcela'
  FROM auth.users
 WHERE lower(email) = 'consultoriavp.brl@gmail.com'
ON CONFLICT DO NOTHING;
