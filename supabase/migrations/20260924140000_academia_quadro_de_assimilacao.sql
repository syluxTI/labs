-- Academia do Gestor — o QUADRO DE ASSIMILAÇÃO: quem atende cada dor.
-- Pedido da equipe (2026-09-24).
--
-- ATENÇÃO: é uma migration de DADOS. Ao mergear na `main` a integração do
-- Supabase roda isto em PRODUÇÃO automaticamente.
--
-- Fecha a série que começou em 20260924120000 (Rafael/vendas): em vez de
-- destravar uma área por vez conforme o aluno esbarra nela, cadastra o time
-- inteiro de uma vez e corrige o roteamento de `processos`.
--
-- ═══════════════════════════════════════════════════════════════════════════
-- 1. O que muda no ROTEAMENTO: processos deixa de ser especialidade própria
-- ═══════════════════════════════════════════════════════════════════════════
--
-- O mapa `academia.especialidade_da_area` era:
--
--     financeiro → financeiro     marketing  → marketing
--     vendas     → comercial      pessoas    → rh
--     processos  → processos      ← esta linha sai
--
-- e passa a ser `processos → planejamento_estrategico`.
--
-- POR QUÊ: ninguém no time tem "processos" como função — quem atende esse tipo
-- de dor são os consultores de Planejamento Estratégico (Anderson e Márcia).
-- Manter a especialidade `processos` no seletor ao lado de `planejamento_
-- estrategico` era oferecer duas etiquetas para a mesma pessoa, e foi esse o
-- conflito de nomenclatura que o pedido mandou eliminar. O front acompanha:
-- `processos` saiu de `ESPECIALIDADES_ATIVAS` (src/lib/consultant-specialties.ts).
--
-- A CHAVE `area = 'processos'` FICA. Ela é o bucket que
-- `academia.area_do_titulo` devolve ao classificar o bloco do diagnóstico;
-- renomeá-la exigiria mexer na função de classificação e reescrever
-- `academia.meetings.area_dor` das reuniões já marcadas. O que muda é quem a
-- atende — e, no front, o nome que se lê (AREA_LABELS: "Planejamento
-- Estratégico").
--
-- NÃO apago a linha de `shared.specialties`. O slug `processos` é FK de
-- `shared.consultant_specialties`, com ON DELETE CASCADE: um DELETE ali
-- apagaria em silêncio a especialidade de consultores do CORE, que usa a mesma
-- tabela compartilhada. Ela some da escolha, não do catálogo.

DELETE FROM academia.especialidade_da_area
 WHERE area = 'processos' AND specialty = 'processos';

INSERT INTO academia.especialidade_da_area (area, specialty)
VALUES ('processos', 'planejamento_estrategico')
ON CONFLICT (area, specialty) DO NOTHING;

-- Reafirma o resto do mapa — idempotente, e serve de documentação executável
-- de qual especialidade atende cada dor depois desta migration.
INSERT INTO academia.especialidade_da_area (area, specialty) VALUES
  ('financeiro', 'financeiro'),
  ('marketing',  'marketing'),
  ('vendas',     'comercial'),
  ('pessoas',    'rh')
ON CONFLICT (area, specialty) DO NOTHING;

-- ═══════════════════════════════════════════════════════════════════════════
-- 2. O time, e a especialidade de cada um
-- ═══════════════════════════════════════════════════════════════════════════
--
--     Rafael Pereira    → comercial
--     Duéslei Borges    → marketing
--     Anderson Castro   → planejamento_estrategico
--     Ricky             → marketing
--     Sonia Araújo      → financeiro
--     Renata Oliveira   → rh   (rotulado "Gestão de Pessoas")
--     Márcia Rejane     → planejamento_estrategico
--
-- `rh` é o SLUG, e continua sendo: ele é FK em quatro tabelas e na linha
-- `pessoas → rh` acima. O que virou "Gestão de Pessoas" foi o RÓTULO, no
-- front (ESPECIALIDADE_LABELS). Trocar o slug seria uma migração de chave
-- estrangeira para ganhar zero.
--
-- CADA PESSOA TEM SUA PRÓPRIA TRAVA. A busca é por nome (não recebi os ids) e
-- exige EXATAMENTE UM perfil de staff por padrão: quem não casar é PULADO com
-- WARNING, e os demais entram assim mesmo. Uma trava global faria um nome
-- grafado diferente derrubar o cadastro dos outros seis.
--
-- Também insere cada um no pool de professores da Academia (`active = true`),
-- que é a outra metade de `professores_elegiveis()`. A terceira condição —
-- Google Calendar conectado — não tem como ser resolvida por SQL: a flag só
-- vira true no callback OAuth de `google-calendar-auth`, autorizado pela
-- própria pessoa. Quem estiver sem aparece no NOTICE final.

DO $$
DECLARE
  r          record;
  v_user     uuid;
  v_n        int;
  v_nome     text;
  v_cal      boolean;
  v_sem_cal  text[] := '{}';
  v_pulados  text[] := '{}';
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      ('%rafael%pereira%',  'comercial'),
      ('%dueslei%',         'marketing'),
      ('%anderson%castro%', 'planejamento_estrategico'),
      ('%ricky%',           'marketing'),
      ('%sonia%araujo%',    'financeiro'),
      ('%renata%oliveira%', 'rh'),
      ('%marcia%rejane%',   'planejamento_estrategico')
    ) AS t(padrao, especialidade)
  LOOP
    -- `unaccent` não está garantido no banco, então a comparação normaliza os
    -- acentos que estes nomes de fato têm (Duéslei, Araújo, Márcia).
    SELECT count(*) INTO v_n
      FROM public.profiles p
      JOIN public.staff_profiles sp ON sp.id = p.id
     WHERE translate(lower(coalesce(p.full_name, '')),
                     'áàâãäéèêëíìîïóòôõöúùûüçñ',
                     'aaaaaeeeeiiiiooooouuuucn') LIKE r.padrao;

    IF v_n <> 1 THEN
      v_pulados := v_pulados || format('%s (%s perfis)', r.padrao, v_n);
      CONTINUE;
    END IF;

    SELECT p.id, p.full_name INTO v_user, v_nome
      FROM public.profiles p
      JOIN public.staff_profiles sp ON sp.id = p.id
     WHERE translate(lower(coalesce(p.full_name, '')),
                     'áàâãäéèêëíìîïóòôõöúùûüçñ',
                     'aaaaaeeeeiiiiooooouuuucn') LIKE r.padrao;

    -- Aditivo: quem já tiver OUTRAS especialidades as mantém. Este INSERT
    -- nunca remove nada.
    INSERT INTO shared.consultant_specialties (user_id, specialty)
    VALUES (v_user, r.especialidade)
    ON CONFLICT (user_id, specialty) DO NOTHING;

    INSERT INTO academia.cs_pool (user_id, papel, active)
    VALUES (v_user, 'professor', true)
    ON CONFLICT (user_id, papel) DO UPDATE SET active = true;

    SELECT sp.google_calendar_connected INTO v_cal
      FROM public.staff_profiles sp WHERE sp.id = v_user;

    IF NOT coalesce(v_cal, false) THEN
      v_sem_cal := v_sem_cal || v_nome;
    END IF;

    RAISE NOTICE '[quadro] % → %', v_nome, r.especialidade;
  END LOOP;

  IF array_length(v_pulados, 1) IS NOT NULL THEN
    RAISE WARNING
      '[quadro] PULADOS (nome não casou com exatamente um perfil de staff): %. '
      'Cadastre a especialidade destes pela tela (Admin › Usuários › Editar) '
      'ou refaça o padrão com o e-mail exato.',
      array_to_string(v_pulados, '; ');
  END IF;

  IF array_length(v_sem_cal, 1) IS NOT NULL THEN
    RAISE WARNING
      '[quadro] SEM GOOGLE CALENDAR: %. `professores_elegiveis()` exclui quem '
      'não tem agenda conectada, então estes NÃO recebem devolutiva até '
      'conectarem em BRL Hub › Configurações › Perfil.',
      array_to_string(v_sem_cal, '; ');
  END IF;
END $$;

-- ═══════════════════════════════════════════════════════════════════════════
-- 3. Conferência — a cobertura de TODAS as áreas
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Roda aqui mesmo, no deploy: é o único momento em que dá para ver que uma área
-- ficou descoberta ANTES de um aluno esbarrar nela e ficar sem horário.

DO $$
DECLARE
  r     record;
  v_vaz text[] := '{}';
BEGIN
  FOR r IN
    SELECT ea.area,
           (SELECT count(*) FROM academia.professores_da_area(ea.area)) AS n
      FROM (SELECT DISTINCT area FROM academia.especialidade_da_area) ea
     ORDER BY ea.area
  LOOP
    RAISE NOTICE '[quadro] área % — % professor(es) elegível(is)', r.area, r.n;
    IF r.n = 0 THEN v_vaz := v_vaz || r.area; END IF;
  END LOOP;

  IF array_length(v_vaz, 1) IS NOT NULL THEN
    RAISE WARNING
      '[quadro] ÁREAS SEM NINGUÉM: %. Aluno com essa dor não recebe horário '
      'nenhum — a regra é estrita, não cai para outra área.',
      array_to_string(v_vaz, '; ');
  END IF;
END $$;

-- ───────────────────────────────────────────────────────────────────────────
-- Depois de aplicar, no SQL Editor:
-- ───────────────────────────────────────────────────────────────────────────
--
--   select ea.area,
--          (select count(*) from academia.professores_da_area(ea.area)) as professores,
--          (select full_name from public.profiles
--            where id = academia.professor_da_vez(ea.area))             as proximo
--     from (select distinct area from academia.especialidade_da_area) ea
--    order by ea.area;
--
--   -- Quem ficou com o quê:
--   select p.full_name, string_agg(cs.specialty, ', ' order by cs.specialty) as especialidades,
--          cp.active as pool_ativo, sp.google_calendar_connected as calendar_ok
--     from shared.consultant_specialties cs
--     join public.profiles p        on p.id = cs.user_id
--     left join academia.cs_pool cp on cp.user_id = p.id and cp.papel = 'professor'
--     left join public.staff_profiles sp on sp.id = p.id
--    group by p.full_name, cp.active, sp.google_calendar_connected
--    order by p.full_name;
