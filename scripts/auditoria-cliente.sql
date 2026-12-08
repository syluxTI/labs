-- ============================================================================
-- BRL Labs — tudo o que UMA pessoa fez na plataforma
-- ============================================================================
-- Alvo desta cópia: LYANA AZEVEDO. Troque o nome no BLOCO 1 e no BLOCO 2 para
-- auditar outra pessoa.
--
-- É 100% SOMENTE LEITURA. Não há DELETE, UPDATE nem DDL permanente: as funções
-- do BLOCO 2 nascem em `pg_temp`, o schema temporário da sua sessão, e somem
-- sozinhas quando você fecha a aba. Nada é criado no banco.
--
-- ── O PROBLEMA QUE ELE RESOLVE ──────────────────────────────────────────────
-- A plataforma tem 12 schemas (shared, public, vanguard, academia, core,
-- maestro, match, atlas, salus, leads, automations, storage) e centenas de
-- tabelas. "O que a Lyana fez" está espalhado por dezenas delas, e algumas nem
-- citam o id dela — `vanguard.diagnostic_answers`, por exemplo, só tem
-- `session_id`. Uma lista de tabelas escrita à mão envelhece na primeira
-- migration.
--
-- Então o BLOCO 2 não tem lista: ele LÊ O CATÁLOGO do Postgres e monta a
-- varredura sozinho, em dois passos:
--   1. acha toda tabela que cite o uuid, o e-mail ou o telefone dela, ou o id
--      de uma empresa dela;
--   2. desce pelas chaves estrangeiras a partir do que achou (da sessão de
--      diagnóstico dela para as respostas, da reunião para os relatórios...).
-- Tabela nova criada amanhã entra na varredura sem ninguém editar este arquivo.
--
-- ── COMO RODAR ──────────────────────────────────────────────────────────────
-- Supabase Dashboard › SQL Editor: cole UM BLOCO POR VEZ e rode. O BLOCO 2
-- precisa ir inteiro de uma vez (as funções e o SELECT final na mesma execução)
-- — as funções morrem com a sessão. Se der "function pg_temp.brl_acoes does not
-- exist", é isso: rode o bloco inteiro de novo.
--
-- psql (roda o arquivo todo e devolve os blocos em sequência):
--   psql "$DATABASE_URL" -f scripts/auditoria-cliente.sql
--
-- ── PARA GERAR O .XLSX ──────────────────────────────────────────────────────
-- Rode o BLOCO 2, clique em "Download CSV" e passe o arquivo para:
--   node scripts/relatorio-cliente-xlsx.mjs --bloco2 <arquivo.csv> --nome "<Cliente>"
-- Sai uma planilha com Leia-me, Resumo e Linha do tempo. Consultas do BLOCO 3
-- viram abas extras com --aba "Nome=arquivo.csv".
--
-- ── ORDEM DE LEITURA ────────────────────────────────────────────────────────
--   BLOCO 1  Quem é ela        → confirme a identidade ANTES de tudo.
--   BLOCO 2  A varredura       → resumo + linha do tempo completa.
--   BLOCO 3  Leitura humana    → o conteúdo, com o texto das perguntas, os
--                                títulos das aulas, as reuniões. Cada consulta
--                                é independente das outras.
--   BLOCO 4  O que não aparece → os limites, leia antes de afirmar "ela não fez".
-- ============================================================================


-- ════════════════════════════════════════════════════════════════════════════
-- BLOCO 1 — QUEM É ELA
-- ════════════════════════════════════════════════════════════════════════════
-- Rode primeiro e confira. Se voltar mais de uma pessoa, escolha o uuid certo e
-- passe em `p_user_ids` no BLOCO 2 — auditar a pessoa errada é o único estrago
-- que este script consegue fazer.
with alvo as (
  select p.id, p.full_name, p.email, p.phone, p.created_at, p.last_client_seen_at, p.is_active
    from shared.profiles p
   where lower(p.full_name) like '%lyana%'
     and lower(p.full_name) like '%azevedo%'
   -- ou, se souber o e-mail:  where lower(p.email) = 'fulana@email.com'
)
select
  a.id                                   as user_id,
  a.full_name                            as nome,
  a.email,
  a.phone                                as telefone,
  a.is_active                            as perfil_ativo,
  a.created_at                           as cadastrada_em,
  a.last_client_seen_at                  as ultimo_acesso_portal,
  u.last_sign_in_at                      as ultimo_login,
  u.email_confirmed_at                   as email_confirmado_em,
  c.id                                   as company_id,
  c.name                                 as empresa,
  c.journey_status                       as etapa_da_jornada,
  c.is_active                            as empresa_ativa,
  c.health_score,
  -- Papéis e produtos liberados: dizem ONDE faz sentido procurar ação dela.
  -- `shared.user_roles` hoje é só uma view de compatibilidade filtrada em
  -- product='vanguard'; a tabela real é a v2, com um papel POR PRODUTO.
  (select string_agg(distinct r.product || ':' || r.role, ', ')
     from shared.user_roles_v2 r where r.user_id = a.id)                  as papeis,
  (select string_agg(distinct e.product || ' (' || e.status || ')', ', ')
     from shared.company_entitlements e where e.company_id = c.id)        as produtos_da_empresa
from alvo a
-- A pertença mora só em shared.users_companies: a coluna profiles.company_id
-- foi removida na migration 20260730160000 (entitlements, fase 3).
left join shared.users_companies uc on uc.user_id = a.id
left join shared.companies c        on c.id = uc.company_id
left join auth.users u              on u.id = a.id
order by a.created_at;


-- ════════════════════════════════════════════════════════════════════════════
-- BLOCO 2 — A VARREDURA (rode o bloco INTEIRO de uma vez)
-- ════════════════════════════════════════════════════════════════════════════
-- Devolve uma tabela só, com três seções na coluna `secao`:
--   0 · Quem     — a identidade que o script resolveu (confira contra o BLOCO 1)
--   1 · Resumo   — uma linha por tabela: quantas linhas, de quando até quando
--   2 · Acao     — a linha do tempo, uma linha por registro, conteúdo em `linha`
--
-- A coluna `vinculo` diz POR QUE cada registro entrou:
--   "pessoa · user_id"        → o uuid dela está na linha. É ação dela.
--   "empresa · company_id"    → é da empresa dela. Pode ter sido o CS quem
--                               escreveu (tarefa, nota, mensagem da equipe).
--   "e-mail · representante_email" / "telefone · phone" → casou por contato.
--   "via vanguard.diagnostic_sessions.session_id" → veio pendurado num
--                               registro dela, descendo a chave estrangeira.
-- Para ver SÓ o que partiu das mãos dela, filtre `vinculo like 'pessoa%'`.

create or replace function pg_temp.brl_norm(t text) returns text
language sql immutable as $$
  select lower(translate(coalesce(t, ''),
    'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
    'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN'))
$$;

create or replace function pg_temp.brl_digitos(t text) returns text
language sql immutable as $$
  select nullif(regexp_replace(coalesce(t, ''), '\D', '', 'g'), '')
$$;

-- Corta texto gigante (transcrição de reunião, relatório de IA, base64) para o
-- resultado caber na tela, e joga fora coluna nula — o que sobra é o que ela
-- de fato preencheu.
create or replace function pg_temp.brl_encurtar(j jsonb, n int) returns jsonb
language sql immutable as $$
  select case
    when j is null or jsonb_typeof(j) <> 'object' then j
    else coalesce((
      select jsonb_object_agg(e.k, case
        when jsonb_typeof(e.v) = 'string' and length(e.v #>> '{}') > n
          then to_jsonb(left(e.v #>> '{}', n) || '…[+' || (length(e.v #>> '{}') - n) || ' car.]')
        when jsonb_typeof(e.v) in ('object', 'array') and length(e.v::text) > n * 4
          then to_jsonb(left(e.v::text, n * 4) || '…[+' || (length(e.v::text) - n * 4) || ' car.]')
        else e.v end)
      from jsonb_each(j) e(k, v)
      where e.v <> 'null'::jsonb
    ), '{}'::jsonb)
  end
$$;

create or replace function pg_temp.brl_tem_col(p_rel text, p_col text) returns boolean
language sql stable as $$
  select exists (
    select 1 from pg_attribute a
     where a.attrelid = to_regclass(p_rel) and a.attname = p_col
       and a.attnum > 0 and not a.attisdropped)
$$;

create or replace function pg_temp.brl_1a_col(p_rel text, variadic p_cols text[]) returns text
language sql stable as $$
  select c from unnest(p_cols) c where pg_temp.brl_tem_col(p_rel, c) limit 1
$$;

create or replace function pg_temp.brl_produto(p_sch text) returns text
language sql immutable as $$
  select case p_sch
    when 'vanguard'    then 'Vanguard'
    when 'academia'    then 'Academia'
    when 'maestro'     then 'Maestro'
    when 'match'       then 'Match'
    when 'core'        then 'BRL Core'
    when 'atlas'       then 'Atlas'
    when 'salus'       then 'Salus'
    when 'shared'      then 'Plataforma'
    when 'public'      then 'Vanguard / Plataforma'
    when 'auth'        then 'Acesso'
    when 'storage'     then 'Arquivos'
    when 'leads'       then 'Lead'
    when 'automations' then 'Contrato / Onboarding'
    when 'quarantine'  then 'Arquivo morto'
    else p_sch end
$$;

-- ── Identidade ──────────────────────────────────────────────────────────────
-- Cada produto tem sua própria tabela de pessoas (shared.profiles,
-- maestro.profiles, match.profiles, auth.users...). Esta função varre todas as
-- que existirem, descobrindo as colunas de nome/e-mail/telefone na hora, e
-- devolve o conjunto de chaves pelas quais vale a pena procurar por ela.
create or replace function pg_temp.brl_alvo(
  p_nome        text,
  p_email       text default null,
  p_user_ids    uuid[] default null,
  p_company_ids uuid[] default null
) returns table (
  user_ids uuid[], emails text[], phones text[], company_ids uuid[], nomes text[], fontes text[]
) language plpgsql stable as $fn$
declare
  v_likes  text[];
  v_users  uuid[]  := coalesce(p_user_ids, '{}');
  v_emails text[]  := case when p_email is null then '{}'::text[] else array[lower(trim(p_email))] end;
  v_phones text[]  := '{}';
  v_comps  uuid[]  := coalesce(p_company_ids, '{}');
  v_nomes  text[]  := '{}';
  v_fontes text[]  := '{}';
  r        record;
  v_id text; v_mail text; v_nome text; v_fone text; v_meta text;
  v_cond text; v_novos uuid[]; v_txt text[];
begin
  -- "Lyana Azevedo" vira ['%lyana%', '%azevedo%'] e a linha precisa casar com
  -- TODOS: acha "Lyana Maria Azevedo" e "Lyana Azevedo Silva", mas não a
  -- primeira "Lyana" qualquer.
  v_likes := array(
    select '%' || pg_temp.brl_norm(t) || '%'
      from unnest(regexp_split_to_array(coalesce(p_nome, ''), '\s+')) t
     where length(trim(t)) > 1);

  for r in select unnest(array[
      'shared.profiles', 'public.profiles', 'auth.users',
      'maestro.profiles', 'match.profiles', 'core.leader_contacts',
      'public.staff_profiles'
    ]) as rel
  loop
    continue when to_regclass(r.rel) is null;

    v_id   := pg_temp.brl_1a_col(r.rel, 'id', 'user_id', 'profile_id');
    v_mail := pg_temp.brl_1a_col(r.rel, 'email', 'e_mail', 'contact_email');
    v_nome := pg_temp.brl_1a_col(r.rel, 'full_name', 'name', 'nome', 'nome_completo', 'display_name');
    v_fone := pg_temp.brl_1a_col(r.rel, 'phone', 'telefone', 'whatsapp', 'celular');
    v_meta := pg_temp.brl_1a_col(r.rel, 'raw_user_meta_data');
    continue when v_id is null;

    v_cond := format('t.%I = any($1)', v_id);
    if v_mail is not null then
      v_cond := v_cond || format(' or lower(t.%I) = any($2)', v_mail);
    end if;
    if array_length(v_likes, 1) is not null then
      if v_nome is not null then
        v_cond := v_cond || format(' or pg_temp.brl_norm(t.%I) like all ($3)', v_nome);
      end if;
      if v_meta is not null then
        v_cond := v_cond || format(
          ' or pg_temp.brl_norm(coalesce(t.%I->>''full_name'', t.%I->>''name'', '''')) like all ($3)',
          v_meta, v_meta);
      end if;
    end if;

    begin
      execute format('select coalesce(array_agg(distinct t.%I), ''{}'') from %s t where %s',
                     v_id, r.rel, v_cond)
         into v_novos using v_users, v_emails, v_likes;
    exception when insufficient_privilege then
      continue;
    end;

    continue when array_length(v_novos, 1) is null;

    v_users  := array(select distinct u from unnest(v_users || v_novos) u);
    v_fontes := v_fontes || format('%s (%s)', r.rel, array_length(v_novos, 1));

    -- E-mail, telefone e nome viram chave de busca para as tabelas que guardam
    -- a pessoa sem uuid: contrato assinado, convite, inscrição em evento.
    if v_mail is not null then
      execute format('select coalesce(array_agg(distinct lower(t.%I)), ''{}'') from %s t where t.%I = any($1) and t.%I is not null',
                     v_mail, r.rel, v_id, v_mail) into v_txt using v_novos;
      v_emails := array(select distinct e from unnest(v_emails || v_txt) e);
    end if;
    if v_fone is not null then
      execute format('select coalesce(array_agg(distinct pg_temp.brl_digitos(t.%I)), ''{}'') from %s t where t.%I = any($1) and pg_temp.brl_digitos(t.%I) is not null',
                     v_fone, r.rel, v_id, v_fone) into v_txt using v_novos;
      v_phones := array(select distinct f from unnest(v_phones || v_txt) f);
    end if;
    if v_nome is not null then
      execute format('select coalesce(array_agg(distinct t.%I), ''{}'') from %s t where t.%I = any($1) and t.%I is not null',
                     v_nome, r.rel, v_id, v_nome) into v_txt using v_novos;
      v_nomes := array(select distinct n from unnest(v_nomes || v_txt) n);
    end if;
  end loop;

  -- As empresas dela: pertença formal, a coluna legada em profiles e o
  -- roteamento do chat.
  if to_regclass('shared.users_companies') is not null then
    execute 'select coalesce(array_agg(distinct uc.company_id), ''{}'') from shared.users_companies uc where uc.user_id = any($1)'
      into v_novos using v_users;
    v_comps := array(select distinct c from unnest(v_comps || v_novos) c);
  end if;
  if pg_temp.brl_tem_col('shared.profiles', 'company_id') then
    execute 'select coalesce(array_agg(distinct p.company_id), ''{}'') from shared.profiles p where p.id = any($1) and p.company_id is not null'
      into v_novos using v_users;
    v_comps := array(select distinct c from unnest(v_comps || v_novos) c);
  end if;
  if pg_temp.brl_tem_col('shared.companies', 'chat_recipient_user_id') then
    execute 'select coalesce(array_agg(distinct c.id), ''{}'') from shared.companies c where c.chat_recipient_user_id = any($1)'
      into v_novos using v_users;
    v_comps := array(select distinct c from unnest(v_comps || v_novos) c);
  end if;

  user_ids := v_users; emails := v_emails; phones := v_phones;
  company_ids := v_comps; nomes := v_nomes; fontes := v_fontes;
  return next;
end
$fn$;

-- ── A varredura ─────────────────────────────────────────────────────────────
create or replace function pg_temp.brl_acoes(
  p_nome        text    default 'Lyana Azevedo',
  p_email       text    default null,
  p_user_ids    uuid[]  default null,   -- fure o reconhecimento por nome passando o uuid
  p_company_ids uuid[]  default null,
  p_max_texto   int     default 400,    -- corte dos textos longos em `linha`
  p_niveis      int     default 6,      -- até onde descer nas chaves estrangeiras
  p_limite      int     default 5000,   -- teto por tabela
  p_schemas     text[]  default array['public','shared','vanguard','academia','core','maestro',
                                      'match','atlas','salus','leads','automations','auth','storage']
  -- acrescente 'quarantine' em p_schemas para varrer também o arquivo morto
  -- (backups de migrações antigas).
) returns table (
  secao text, quando timestamptz, produto text, origem text, vinculo text, linha jsonb
) language plpgsql as $fn$
declare
  -- COMO UMA COLUNA VIRA "pessoa" OU "empresa":
  -- primeiro pela CHAVE ESTRANGEIRA — se a coluna referencia auth.users,
  -- shared.profiles ou shared.companies, não importa como ela se chama. As
  -- listas abaixo são o complemento, para a coluna que guarda o uuid sem FK
  -- declarada. Só de nome, escapariam 33 colunas de pessoa (`granted_by`,
  -- `host_user_id`, `respondent_user_id`, `viewer_user_id`...) e 9 de empresa.
  c_pessoa constant text[] := array[
    'user_id','usuario_id','created_by','updated_by','author_id','owner_id','owner',
    'aluno_id','student_id','participant_id','participante_id','sender_id','remetente_id',
    'uploaded_by','reviewed_by','respondent_id','profile_id','perfil_id','member_id',
    'actor_id','assigned_to','responsavel_id','leader_id','lider_id','invited_by',
    'convidado_por','approved_by','aprovado_por','deleted_by','client_user_id',
    'chat_recipient_user_id','host_id','consultant_id','cs_id','contact_user_id',
    'signed_by','completed_by','answered_by','requested_by','solicitado_por','attendee_id',
    'apresentador_id','scheduled_by','nps_unlocked_by','reversed_by'];
  c_empresa constant text[] := array['company_id','empresa_id','organization_id','org_id','client_id'];
  c_fone    constant text[] := array['phone','telefone','whatsapp','celular','phone_number','telefone_contato'];
  -- Qual coluna é o MOMENTO da ação. O que aconteceu ganha do que foi apenas
  -- registrado: `completed_at` antes de `created_at`, `created_at` antes de
  -- `updated_at`.
  c_tempo   constant text[] := array[
    'completed_at','concluido_em','submitted_at','enviado_em','answered_at','respondido_em',
    'signed_at','assinado_em','sent_at','occurred_at','event_at','happened_at','downloaded_at',
    'paid_at','pago_em','started_at','iniciado_em','scheduled_at','scheduled_for','session_date',
    'data_hora','data_inicio','data','calculated_at','last_sign_in_at',
    -- `created_at` no meio: para tabela de ação (só cresce), a inserção É o
    -- momento. O que vem depois só entra quando não existe created_at.
    'created_at','criado_em','inserted_at',
    'granted_at','enrolled_at','joined_at','added_at','accepted_at','accepted_terms_at',
    'confirmed_at','approved_at','rejected_at','reviewed_at','uploaded_at','viewed_at',
    'opened_at','read_at','received_at','assigned_at','attendance_marked_at',
    'evidence_submitted_at','evidence_reviewed_at','ata_approved_at','ata_generated_at',
    'analyzed_at','computed_at','applied_at','opted_out_at','edited_at','starts_at','event_date',
    'cancelled_at','closed_at','removed_at','deleted_at',
    'extracted_at','last_updated_at','updated_at','atualizado_em','last_seen_at'];

  -- Toda tabela que representa UMA PESSOA. Uma coluna que aponte para
  -- qualquer uma delas é uma coluna de pessoa.
  c_tab_pessoa constant text[] := array[
    'auth.users', 'shared.profiles', 'public.profiles', 'maestro.profiles', 'match.profiles'];

  a record; r record; col record; fk record;
  v_preds text[]; v_labels text[];
  v_pk text; v_pkexpr text; v_vinc text; v_ts text;
  v_n bigint; v_novos bigint; v_avisos text[] := '{}'; v_i int;
begin
  select * into a from pg_temp.brl_alvo(p_nome, p_email, p_user_ids, p_company_ids);

  if array_length(a.user_ids, 1) is null and array_length(a.company_ids, 1) is null then
    raise exception
      'Auditoria BRL Labs: ninguém encontrado para "%" (e-mail: %). Confira a grafia no BLOCO 1, ou passe p_email / p_user_ids.',
      p_nome, coalesce(p_email, '(não informado)');
  end if;

  create temp table if not exists brl_hit (
    sch text, tbl text, pk_col text, pk_val text, vinculo text, nivel int
  ) on commit drop;
  truncate brl_hit;
  create index if not exists brl_hit_idx on brl_hit (sch, tbl, pk_val);

  -- ── 1) Passo direto ───────────────────────────────────────────────────────
  for r in
    select n.nspname as sch, c.relname as tbl, c.oid
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where c.relkind in ('r', 'p')
       and n.nspname = any (p_schemas)
       and c.relname not like 'pg\_%'
     order by 1, 2
  loop
    v_preds := '{}'; v_labels := '{}';

    for col in
      select att.attname as nome, att.atttypid as tipo,
             (select pn.nspname || '.' || pc.relname
                from pg_constraint con
                join pg_class pc     on pc.oid = con.confrelid
                join pg_namespace pn on pn.oid = pc.relnamespace
               where con.contype = 'f' and con.conrelid = r.oid
                 and array_length(con.conkey, 1) = 1 and con.conkey[1] = att.attnum
               limit 1) as fk_alvo
        from pg_attribute att
       where att.attrelid = r.oid and att.attnum > 0 and not att.attisdropped
    loop
      if col.tipo = 'uuid'::regtype then
        if col.nome = any (c_pessoa) or col.fk_alvo = any (c_tab_pessoa) then
          v_preds  := v_preds  || format('t.%I = any($1)', col.nome);
          v_labels := v_labels || ('pessoa · ' || col.nome);
        elsif col.nome = any (c_empresa) or col.fk_alvo = 'shared.companies' then
          v_preds  := v_preds  || format('t.%I = any($2)', col.nome);
          v_labels := v_labels || ('empresa · ' || col.nome);
        -- Em tabela de pessoa, a chave primária É a pessoa.
        elsif col.nome = 'id' and (r.tbl = 'profiles' or r.tbl like '%\_profiles' or r.tbl = 'users') then
          v_preds  := v_preds  || format('t.%I = any($1)', col.nome);
          v_labels := v_labels || ('pessoa · ' || r.tbl || '.id');
        elsif col.nome = 'id' and r.tbl = 'companies' then
          v_preds  := v_preds  || format('t.%I = any($2)', col.nome);
          v_labels := v_labels || 'empresa · companies.id'::text;
        end if;
      elsif col.tipo in ('text'::regtype, 'varchar'::regtype) then
        if col.nome like '%email%' and array_length(a.emails, 1) is not null then
          v_preds  := v_preds  || format('lower(t.%I) = any($3)', col.nome);
          v_labels := v_labels || ('e-mail · ' || col.nome);
        elsif col.nome = any (c_fone) and array_length(a.phones, 1) is not null then
          -- Telefone é gravado em meia dúzia de formatos (+55, com traço, sem
          -- DDI): compara só os dígitos, e pelos 9 últimos quando houver.
          v_preds  := v_preds  || format(
            '(pg_temp.brl_digitos(t.%I) = any($4) or (length(pg_temp.brl_digitos(t.%I)) >= 9 and right(pg_temp.brl_digitos(t.%I), 9) = any(array(select right(f, 9) from unnest($4) f where length(f) >= 9))))',
            col.nome, col.nome, col.nome);
          v_labels := v_labels || ('telefone · ' || col.nome);
        end if;
      end if;
    end loop;

    continue when array_length(v_preds, 1) is null;

    -- Chave primária de uma coluna só; sem ela, ctid serve — é estável dentro
    -- da transação, que é tudo de que precisamos.
    select att.attname into v_pk
      from pg_index i
      join pg_attribute att on att.attrelid = i.indrelid and att.attnum = i.indkey[0]
     where i.indrelid = r.oid and i.indisprimary and i.indnatts = 1;
    v_pk := coalesce(v_pk, 'ctid');
    v_pkexpr := case when v_pk = 'ctid' then 't.ctid' else format('t.%I', v_pk) end;

    -- Um rótulo por LINHA, dizendo qual condição casou.
    v_vinc := 'array_to_string(array_remove(array[';
    for v_i in 1 .. array_length(v_preds, 1) loop
      v_vinc := v_vinc || format('case when %s then %L end', v_preds[v_i], v_labels[v_i]);
      if v_i < array_length(v_preds, 1) then v_vinc := v_vinc || ', '; end if;
    end loop;
    v_vinc := v_vinc || '], null), '' + '')';

    begin
      execute format(
        'insert into brl_hit (sch, tbl, pk_col, pk_val, vinculo, nivel)
         select %L, %L, %L, %s::text, %s, 0 from %I.%I t where (%s) limit %s',
        r.sch, r.tbl, v_pk, v_pkexpr, v_vinc, r.sch, r.tbl,
        array_to_string(v_preds, ' or '), p_limite)
      using a.user_ids, a.company_ids, a.emails, a.phones;
      get diagnostics v_n = row_count;
      if v_n >= p_limite then
        v_avisos := v_avisos || format('%s.%s: corte em %s linhas — aumente p_limite', r.sch, r.tbl, p_limite);
      end if;
    exception when insufficient_privilege or undefined_table then
      v_avisos := v_avisos || format('%s.%s: sem permissão de leitura', r.sch, r.tbl);
    end;
  end loop;

  -- ── 2) Casos especiais: a pessoa não está numa coluna ─────────────────────
  -- Histórico de login: o ator mora dentro de um jsonb.
  if to_regclass('auth.audit_log_entries') is not null then
    begin
      insert into brl_hit (sch, tbl, pk_col, pk_val, vinculo, nivel)
      select 'auth', 'audit_log_entries', 'id', t.id::text, 'pessoa · payload.actor_id', 0
        from auth.audit_log_entries t
       where t.payload ->> 'actor_id' = any (array(select u::text from unnest(a.user_ids) u))
          or lower(t.payload ->> 'actor_username') = any (a.emails)
       limit p_limite;
    exception when others then
      v_avisos := v_avisos || 'auth.audit_log_entries: sem acesso — histórico de login fica de fora';
    end;
  end if;

  -- Arquivos: o dono some quando o upload passa por edge function (service
  -- role), mas o caminho começa com o id da empresa.
  if to_regclass('storage.objects') is not null and array_length(a.company_ids, 1) is not null then
    begin
      insert into brl_hit (sch, tbl, pk_col, pk_val, vinculo, nivel)
      select 'storage', 'objects', 'id', t.id::text, 'empresa · pasta do arquivo', 0
        from storage.objects t
       where split_part(t.name, '/', 1) = any (array(select c::text from unnest(a.company_ids) c))
         and not exists (select 1 from brl_hit h
                          where h.sch = 'storage' and h.tbl = 'objects' and h.pk_val = t.id::text)
       limit p_limite;
    exception when others then
      v_avisos := v_avisos || 'storage.objects: sem acesso — uploads ficam de fora';
    end;
  end if;

  -- ── 3) Fecho por chave estrangeira ────────────────────────────────────────
  -- Desce de pai para filho, repetidamente. É o que traz
  -- `vanguard.diagnostic_answers` (que só tem session_id) a partir da sessão
  -- dela, e os anexos a partir das mensagens.
  for v_i in 1 .. p_niveis loop
    v_novos := 0;
    for fk in
      select cn.nspname as c_sch, cc.relname as c_tbl, ca.attname as c_col,
             pn.nspname as p_sch, pc.relname as p_tbl, pa.attname as p_col
        from pg_constraint con
        join pg_class cc     on cc.oid = con.conrelid
        join pg_namespace cn on cn.oid = cc.relnamespace
        join pg_class pc     on pc.oid = con.confrelid
        join pg_namespace pn on pn.oid = pc.relnamespace
        join pg_attribute ca on ca.attrelid = con.conrelid  and ca.attnum = con.conkey[1]
        join pg_attribute pa on pa.attrelid = con.confrelid and pa.attnum = con.confkey[1]
       where con.contype = 'f'
         and array_length(con.conkey, 1) = 1
         and cn.nspname = any (p_schemas)
         and exists (select 1 from brl_hit h
                      where h.sch = pn.nspname and h.tbl = pc.relname and h.pk_col = pa.attname)
    loop
      select att.attname into v_pk
        from pg_index i
        join pg_attribute att on att.attrelid = i.indrelid and att.attnum = i.indkey[0]
        join pg_class c2      on c2.oid = i.indrelid
        join pg_namespace n2  on n2.oid = c2.relnamespace
       where n2.nspname = fk.c_sch and c2.relname = fk.c_tbl
         and i.indisprimary and i.indnatts = 1;
      v_pk := coalesce(v_pk, 'ctid');
      v_pkexpr := case when v_pk = 'ctid' then 't.ctid' else format('t.%I', v_pk) end;

      begin
        execute format(
          'insert into brl_hit (sch, tbl, pk_col, pk_val, vinculo, nivel)
           select %L, %L, %L, %s::text, %L, %s
             from %I.%I t
             join brl_hit h on h.sch = %L and h.tbl = %L and h.pk_col = %L and h.pk_val = t.%I::text
            where not exists (select 1 from brl_hit h2
                               where h2.sch = %L and h2.tbl = %L and h2.pk_val = %s::text)
            limit %s',
          fk.c_sch, fk.c_tbl, v_pk, v_pkexpr,
          format('via %s.%s.%s', fk.p_sch, fk.p_tbl, fk.c_col), v_i,
          fk.c_sch, fk.c_tbl,
          fk.p_sch, fk.p_tbl, fk.p_col, fk.c_col,
          fk.c_sch, fk.c_tbl, v_pkexpr, p_limite);
        get diagnostics v_n = row_count;
        v_novos := v_novos + v_n;
      exception when insufficient_privilege or undefined_table then
        null;
      end;
    end loop;
    exit when v_novos = 0;
  end loop;

  -- ── 4) Saída ──────────────────────────────────────────────────────────────
  return query
    select '0 · Quem'::text, null::timestamptz, 'Identidade'::text, 'alvo'::text,
           format('%s usuário(s), %s empresa(s)',
                  coalesce(array_length(a.user_ids, 1), 0),
                  coalesce(array_length(a.company_ids, 1), 0)),
           jsonb_build_object(
             'nomes', to_jsonb(a.nomes), 'user_ids', to_jsonb(a.user_ids),
             'emails', to_jsonb(a.emails), 'telefones', to_jsonb(a.phones),
             'company_ids', to_jsonb(a.company_ids), 'achado_em', to_jsonb(a.fontes),
             'avisos', to_jsonb(v_avisos));

  create temp table if not exists brl_out (
    secao text, quando timestamptz, produto text, origem text, vinculo text, linha jsonb
  ) on commit drop;
  truncate brl_out;

  for r in select distinct h.sch, h.tbl, h.pk_col from brl_hit h loop
    select c into v_ts
      from unnest(c_tempo) with ordinality as u(c, ord)
     where exists (
       select 1 from pg_attribute att
        where att.attrelid = format('%I.%I', r.sch, r.tbl)::regclass
          and att.attname = u.c and att.attnum > 0 and not att.attisdropped
          and att.atttypid in ('timestamptz'::regtype, 'timestamp'::regtype, 'date'::regtype))
     order by u.ord limit 1;

    -- Nenhuma conhecida: pega a primeira coluna de data da tabela, pulando as
    -- que apontam para o FUTURO (validade, vencimento) — essas não são o
    -- momento em que algo aconteceu.
    if v_ts is null then
      select att.attname into v_ts
        from pg_attribute att
       where att.attrelid = format('%I.%I', r.sch, r.tbl)::regclass
         and att.attnum > 0 and not att.attisdropped
         and att.atttypid in ('timestamptz'::regtype, 'timestamp'::regtype, 'date'::regtype)
         and att.attname !~ '(expires|ends_at|_until|due_|valid_|birth|vigencia|next_)'
       order by att.attnum limit 1;
    end if;

    v_pkexpr := case when r.pk_col = 'ctid' then 't.ctid' else format('t.%I', r.pk_col) end;

    execute format(
      'insert into brl_out (secao, quando, produto, origem, vinculo, linha)
       select %L, %s::timestamptz, %L, %L, h.vinculo, pg_temp.brl_encurtar(to_jsonb(t), %s)
         from %I.%I t
         join brl_hit h on h.sch = %L and h.tbl = %L and h.pk_val = %s::text',
      '2 · Acao', case when v_ts is null then 'null' else format('t.%I', v_ts) end,
      pg_temp.brl_produto(r.sch), r.sch || '.' || r.tbl, p_max_texto,
      r.sch, r.tbl, r.sch, r.tbl, v_pkexpr);
  end loop;

  return query
    select '1 · Resumo'::text, max(o.quando), o.produto, o.origem,
           string_agg(distinct o.vinculo, ' | '),
           jsonb_build_object('linhas', count(*), 'primeira', min(o.quando), 'ultima', max(o.quando))
      from brl_out o
     group by o.produto, o.origem;

  return query select o.* from brl_out o;
end
$fn$;

-- ── A consulta ──────────────────────────────────────────────────────────────
select secao, quando, produto, origem, vinculo, linha
  from pg_temp.brl_acoes('Lyana Azevedo')
 order by secao,
          quando desc nulls last,
          origem;

-- Variações úteis (troque a consulta acima por uma destas):
--
--   -- só o que partiu das mãos dela, sem o que a equipe escreveu sobre ela:
--   select * from pg_temp.brl_acoes('Lyana Azevedo')
--    where secao = '2 · Acao' and vinculo like 'pessoa%' order by quando desc;
--
--   -- pelo uuid, quando há homônimo ou o nome está grafado diferente:
--   select * from pg_temp.brl_acoes(null, p_user_ids := array['<uuid>'::uuid]) order by quando desc;
--
--   -- num período:
--   select * from pg_temp.brl_acoes('Lyana Azevedo')
--    where quando >= '2026-01-01' and quando < '2026-10-01' order by quando;
--
--   -- texto inteiro, sem corte (cuidado: transcrição de reunião é enorme):
--   select * from pg_temp.brl_acoes('Lyana Azevedo', p_max_texto := 100000);


-- ════════════════════════════════════════════════════════════════════════════
-- BLOCO 3 — LEITURA HUMANA
-- ════════════════════════════════════════════════════════════════════════════
-- O BLOCO 2 devolve a linha crua. Aqui as ações vêm com o texto da pergunta, o
-- título da aula, o nome da reunião — o que se manda para alguém ler. Cada
-- consulta roda sozinha; todas usam o mesmo CTE de identidade.
--
-- Se uma delas acusar "relation does not exist", a tabela mudou de schema:
-- confira em `supabase/migrations/` e ajuste o prefixo.

-- ── 3.1 · Insight 360°: cada resposta do diagnóstico ────────────────────────
with alvo as (
  select p.id as user_id, uc.company_id
    from shared.profiles p
    join shared.users_companies uc on uc.user_id = p.id
   where lower(p.full_name) like '%lyana%' and lower(p.full_name) like '%azevedo%'
)
select
  s.id                as sessao,
  dt.name             as diagnostico,
  b.name              as bloco,
  q.text              as pergunta,
  a.value             as resposta,
  a.raw_score         as nota_bruta,
  a.adjusted_score    as nota_ajustada,   -- >=4 sem evidência cai para 3
  a.evidence_url      as evidencia,
  a.evidence_verified as evidencia_ok,
  a.notes             as observacao,
  a.answered_at       as respondida_em,
  s.status            as status_da_sessao,
  s.completed_at      as sessao_concluida_em
from vanguard.diagnostic_answers a
join vanguard.diagnostic_sessions s  on s.id = a.session_id
join alvo al                         on al.company_id = s.company_id
join vanguard.diagnostic_questions q on q.id = a.question_id
join vanguard.diagnostic_blocks b    on b.id = q.block_id
join vanguard.diagnostic_templates dt on dt.id = b.diagnostic_id
order by s.created_at, b.order_index, q.order_index;

-- ── 3.2 · Insight 360°: a nota por bloco e o resultado da sessão ────────────
with alvo as (
  select uc.company_id
    from shared.profiles p
    join shared.users_companies uc on uc.user_id = p.id
   where lower(p.full_name) like '%lyana%' and lower(p.full_name) like '%azevedo%'
)
select s.id as sessao, s.status, s.started_at, s.completed_at,
       s.overall_score as nota_geral, s.maturity_level as estagio,
       b.name as bloco, bs.raw_score as bruta, bs.weighted_score as ponderada,
       bs.maturity_level as estagio_do_bloco, bs.calculated_at
from vanguard.diagnostic_sessions s
join alvo al on al.company_id = s.company_id
left join vanguard.diagnostic_block_scores bs on bs.session_id = s.id
left join vanguard.diagnostic_blocks b        on b.id = bs.block_id
order by s.created_at desc, b.order_index;

-- ── 3.3 · Trilhas: aulas assistidas, concluídas, curtidas, avaliadas ────────
with alvo as (
  select p.id as user_id from shared.profiles p
   where lower(p.full_name) like '%lyana%' and lower(p.full_name) like '%azevedo%'
)
select * from (
  select c.completed_at as quando, 'Aula concluída' as acao, m.title as modulo, au.title as aula,
         ('tentativas: ' || c.attempts_used) as detalhe
    from vanguard.trilha_aula_completions c
    join alvo al on al.user_id = c.user_id
    join vanguard.trilha_aulas au on au.id = c.aula_id
    join vanguard.trilha_modulos m on m.id = au.module_id
  union all
  select vp.last_updated_at, 'Vídeo assistido', m.title, au.title,
         concat_ws(' · ', round(vp.percent_watched)::text || '% assistido',
                   case when vp.reached_100 then 'chegou ao fim'
                        when vp.reached_50  then 'passou da metade' end)
    from vanguard.trilha_aula_video_progress vp
    join alvo al on al.user_id = vp.user_id
    join vanguard.trilha_aulas au on au.id = vp.aula_id
    join vanguard.trilha_modulos m on m.id = au.module_id
  union all
  select l.created_at, 'Curtiu a aula', m.title, au.title, ''
    from vanguard.trilha_aula_likes l
    join alvo al on al.user_id = l.user_id
    join vanguard.trilha_aulas au on au.id = l.aula_id
    join vanguard.trilha_modulos m on m.id = au.module_id
  union all
  select rt.created_at, 'Avaliou a aula', m.title, au.title, rt.rating::text || '/5'
    from vanguard.trilha_aula_ratings rt
    join alvo al on al.user_id = rt.user_id
    join vanguard.trilha_aulas au on au.id = rt.aula_id
    join vanguard.trilha_modulos m on m.id = au.module_id
  union all
  select cm.created_at, 'Comentou na aula', m.title, au.title, cm.content
    from vanguard.trilha_aula_comments cm
    join alvo al on al.user_id = cm.user_id
    join vanguard.trilha_aulas au on au.id = cm.aula_id
    join vanguard.trilha_modulos m on m.id = au.module_id
  union all
  select tr.created_at, 'Respondeu exercício', m.title, au.title,
         q.text || ' → ' || tr.value::text
    from vanguard.trilhas_responses tr
    join alvo al on al.user_id = tr.user_id
    join vanguard.trilhas_questions q on q.id = tr.question_id
    join vanguard.trilha_aulas au on au.id = q.aula_id
    join vanguard.trilha_modulos m on m.id = au.module_id
) x
order by quando desc;

-- ── 3.4 · Reuniões: devolutiva e KRs ────────────────────────────────────────
with alvo as (
  select uc.company_id
    from shared.profiles p
    join shared.users_companies uc on uc.user_id = p.id
   where lower(p.full_name) like '%lyana%' and lower(p.full_name) like '%azevedo%'
)
select cs.session_date, cs.start_time, cs.end_time,
       cs.session_type as tipo, cs.kr_number as kr, cs.status,
       co.full_name    as consultor,
       cs.meeting_url  as link,
       cs.notes        as anotacoes,
       (cs.ata is not null)                as tem_ata,
       (cs.transcript_text is not null)    as tem_transcricao,
       length(cs.transcript_text)          as tamanho_transcricao,
       cs.ai_report_status                 as relatorio_ia,
       cs.reports_published_at             as relatorios_publicados_em,
       cs.planning_progress                as progresso_do_planejamento,
       cs.nps_unlocked, cs.nps_unlocked_at
from public.consulting_sessions cs
join alvo al on al.company_id = cs.company_id
left join shared.profiles co on co.id = cs.consultant_id
order by cs.session_date desc, cs.start_time desc;

-- ── 3.5 · Chat com a equipe ─────────────────────────────────────────────────
with alvo as (
  select p.id as user_id, uc.company_id
    from shared.profiles p
    join shared.users_companies uc on uc.user_id = p.id
   where lower(p.full_name) like '%lyana%' and lower(p.full_name) like '%azevedo%'
)
select m.created_at,
       case when m.sender_id = al.user_id then '→ ela enviou' else '← recebeu' end as direcao,
       m.sender_type as papel_de_quem_enviou,
       s.full_name   as quem_enviou,
       m.content     as mensagem,
       m.attachment_name as anexo,
       m.is_read, m.read_at
from public.chat_messages m
join alvo al on al.company_id = m.company_id
left join shared.profiles s on s.id = m.sender_id
order by m.created_at desc;

-- ── 3.6 · NPS, monitorias, boas-vindas e auditoria de marca ─────────────────
with alvo as (
  select p.id as user_id, uc.company_id
    from shared.profiles p
    join shared.users_companies uc on uc.user_id = p.id
   where lower(p.full_name) like '%lyana%' and lower(p.full_name) like '%azevedo%'
)
select * from (
  select n.created_at as quando, 'NPS respondido' as acao,
         n.survey_type as sobre,
         concat_ws(' · ', 'indicação: ' || n.program_indication,
                          nullif('consultoria: ' || n.consultoria, 'consultoria: '),
                          n.feedback, n.feedback_extra) as detalhe
    from vanguard.nps_surveys n join alvo al on al.user_id = n.user_id or al.company_id = n.company_id
  union all
  select mp.created_at, 'Presença em monitoria', mo.tema,
         concat_ws(' · ', mo.data::text, mo.horario::text)
    from vanguard.monitoria_presencas mp
    join alvo al on al.user_id = mp.user_id
    join vanguard.monitorias mo on mo.id = mp.monitoria_id
  union all
  select o.completed_at, 'Boas-vindas concluídas', 'onboarding',
         concat_ws(', ',
           case when o.boas_vindas_completed      then 'boas-vindas' end,
           case when o.sobre_programa_completed   then 'sobre o programa' end,
           case when o.palavras_ceo_completed     then 'palavras do CEO' end,
           case when o.modo_trabalho_completed    then 'modo de trabalho' end)
    from vanguard.user_onboarding o join alvo al on al.user_id = o.user_id
  union all
  select ba.updated_at, 'Auditoria de marca', coalesce(ba.instagram_username, ba.website_url, 'marca'),
         concat_ws(' · ', 'nota: ' || ba.overall_score, ba.overall_classification, 'IA: ' || ba.ai_status)
    from vanguard.brand_audit_sessions ba
    join alvo al on al.user_id = ba.user_id or al.company_id = ba.company_id
  union all
  select h.created_at, 'Health score', h.source_event,
         concat_ws(' · ', 'delta: ' || h.delta, h.reason,
                   case when h.reversed_at is not null then 'REVERTIDO' end)
    from vanguard.health_score_events h join alvo al on al.company_id = h.company_id
) x
order by quando desc;

-- ── 3.7 · Linha do tempo que a própria plataforma registra ──────────────────
with alvo as (
  select p.id as user_id, uc.company_id
    from shared.profiles p
    join shared.users_companies uc on uc.user_id = p.id
   where lower(p.full_name) like '%lyana%' and lower(p.full_name) like '%azevedo%'
)
select e.created_at, e.event_type as tipo, e.title, e.description,
       e.actor_type as quem, ator.full_name as ator, e.metadata
from public.company_timeline_events e
join alvo al on al.company_id = e.company_id
left join shared.profiles ator on ator.id = e.actor_id
order by e.created_at desc;

-- ── 3.8 · Arquivos que ela enviou ───────────────────────────────────────────
-- A pasta raiz do caminho é o id da empresa. `owner_id` só vem preenchido
-- quando o upload saiu do navegador dela; pela edge function (service role)
-- vem nulo — por isso a busca é pela pasta.
with alvo as (
  select p.id as user_id, uc.company_id
    from shared.profiles p
    join shared.users_companies uc on uc.user_id = p.id
   where lower(p.full_name) like '%lyana%' and lower(p.full_name) like '%azevedo%'
)
select o.bucket_id as bucket, o.name as caminho,
       o.created_at as enviado_em, o.updated_at,
       (o.metadata ->> 'size')::bigint as bytes,
       o.metadata ->> 'mimetype' as tipo,
       case when o.owner_id = al.user_id::text then 'ela (navegador)'
            when o.owner_id is null then 'edge function / service role'
            else 'outra pessoa' end as enviado_por
from storage.objects o
join alvo al on split_part(o.name, '/', 1) = al.company_id::text
order by o.created_at desc;

-- ── 3.9 · Acessos: login, troca de senha, e-mail ────────────────────────────
-- Retenção curta: o GoTrue limpa `audit_log_entries` periodicamente, então isso
-- é "o que deu para guardar", não a história toda.
with alvo as (
  select p.id as user_id from shared.profiles p
   where lower(p.full_name) like '%lyana%' and lower(p.full_name) like '%azevedo%'
)
select l.created_at, l.payload ->> 'action' as acao,
       l.payload ->> 'actor_username' as usuario, l.ip_address, l.payload
from auth.audit_log_entries l
join alvo al on l.payload ->> 'actor_id' = al.user_id::text
order by l.created_at desc;


-- ════════════════════════════════════════════════════════════════════════════
-- BLOCO 4 — O QUE ESTE SQL NÃO ALCANÇA
-- ════════════════════════════════════════════════════════════════════════════
-- Leia antes de concluir "ela não fez". O banco guarda o RESULTADO das ações,
-- não a navegação:
--
--   • Leitura sem rastro. Abrir uma página, assistir a um vídeo sem progresso
--     salvo, ler uma mensagem sem marcar — nada disso vira linha. O que existe
--     de mais próximo é `shared.profiles.last_client_seen_at` e o histórico do
--     BLOCO 3.9.
--   • Sobrescrita. Uma resposta corrigida substitui a anterior: você vê a
--     última versão, não as anteriores. `vanguard.report_diffs` e
--     `vanguard.trilhas_responses_archive` são as exceções que guardam o antes.
--   • O que foi apagado. Um reset de diagnóstico ou de trilha (ver
--     `scripts/reset-vanguard.sql`) some com o registro. Sinal disso: uma
--     empresa com `journey_status` avançado e nenhuma resposta.
--   • Fora do banco: eventos no Google Agenda, gravações no Drive, conversas no
--     WhatsApp e e-mails enviados pelo Resend não passam por aqui.
--   • `auth.audit_log_entries` e `storage.objects` exigem privilégio de leitura
--     nos schemas `auth`/`storage`. No SQL Editor do Dashboard isso existe; por
--     uma conexão de aplicação, provavelmente não — o BLOCO 2 avisa no campo
--     `avisos` da seção "0 · Quem" quando não conseguiu ler.
-- ============================================================================
