create or replace view public.imov_dias_payload
with (security_invoker = on) as
select
  d.data,
  d.salvo_em,
  jsonb_build_object(
    'data', to_char(d.data, 'YYYY-MM-DD'),
    'responsavel', d.responsavel,
    'metaAgendamentos', d.meta_agendamentos,
    'ausencias', d.ausencias,
    'entrada', jsonb_build_object(
      'wpp', d.entrada_wpp,
      'tel', d.entrada_tel,
      'site', d.entrada_site,
      'presencial', d.entrada_presencial
    ),
    'velocidade', jsonb_build_object(
      'assumidos3min', d.assumidos_3min,
      'esperaram5min', d.esperaram_5min,
      'ligacoesPerdidas', d.ligacoes_perdidas,
      'ligacoesRetornadas', d.ligacoes_retornadas
    ),
    'amostras', coalesce((
      select jsonb_agg(a.segundos order by a.ordem)
      from public.imov_dia_amostras a where a.dia = d.data
    ), '[]'::jsonb),
    'temperatura', jsonb_build_object(
      'quentes', d.quentes,
      'mornos', d.mornos,
      'frios', d.frios,
      'quentesAgendados', d.quentes_agendados
    ),
    'funil', jsonb_build_object(
      'qualificados', d.qualificados,
      'horarioOfertado', d.horario_ofertado,
      'agendados', d.agendados,
      'perdidos', d.perdidos
    ),
    'consultas', jsonb_build_object(
      'd1Consultas', d.d1_consultas,
      'd1Confirmadas', d.d1_confirmadas,
      'compareceram', d.compareceram,
      'faltaram', d.faltaram,
      'faltasReagendadas', d.faltas_reagendadas
    ),
    'perdas', coalesce((
      select jsonb_object_agg(p.motivo, p.quantidade)
      from public.imov_dia_perdas p where p.dia = d.data
    ), '{}'::jsonb),
    'pessoas', coalesce((
      select jsonb_object_agg(pp.pessoa, jsonb_build_object('leads', pp.leads, 'agendamentos', pp.agendamentos))
      from public.imov_dia_pessoas pp where pp.dia = d.data
    ), '{}'::jsonb),
    'rituais', coalesce((
      select jsonb_object_agg(r.ritual, r.cumprido)
      from public.imov_dia_rituais r where r.dia = d.data
    ), '{}'::jsonb),
    'pendentes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'nome', pe.nome,
        'temperatura', pe.temperatura,
        'etapa', pe.etapa,
        'proximoPasso', pe.proximo_passo,
        'dono', pe.dono,
        'prazo', pe.prazo
      ) order by pe.ordem)
      from public.imov_dia_pendentes pe where pe.dia = d.data
    ), '[]'::jsonb),
    'leitura', jsonb_build_object(
      'gargalo', d.gargalo,
      'funcionou', d.funcionou,
      'acoes', d.acoes
    ),
    'auditoria', jsonb_build_object(
      'conversas', d.auditoria_conversas,
      'nota', d.auditoria_nota,
      'conferido', d.conferido,
      'parecer', d.parecer
    ),
    'origem', d.origem,
    'salvoEm', to_char(d.salvo_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'salvoPor', d.salvo_por
  ) as payload
from public.imov_dias d;

grant select on public.imov_dias_payload to authenticated;

create or replace function public.imov_dia_json(p_data date)
returns jsonb
language sql
stable
as $$
  select v.payload from public.imov_dias_payload v where v.data = p_data
$$;

grant execute on function public.imov_dia_json(date) to authenticated;

create or replace function imov_priv.numero(p_texto text)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case when coalesce(p_texto, '') ~ '^-?\d+(\.\d+)?$' then p_texto::numeric else 0 end
$$;

grant execute on function imov_priv.numero(text) to authenticated;

create or replace function imov_priv.inteiro(p_valor jsonb, p_chave text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select greatest(0, floor(imov_priv.numero(p_valor ->> p_chave))::integer)
$$;

grant execute on function imov_priv.inteiro(jsonb, text) to authenticated;

create or replace function imov_priv.texto(p_valor jsonb, p_chave text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(coalesce(p_valor ->> p_chave, ''))
$$;

grant execute on function imov_priv.texto(jsonb, text) to authenticated;

create or replace function public.imov_gravar_dia(p_dia jsonb, p_acao text default 'salvar')
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_data date;
  v_entrada jsonb := coalesce(p_dia -> 'entrada', '{}'::jsonb);
  v_vel jsonb := coalesce(p_dia -> 'velocidade', '{}'::jsonb);
  v_temp jsonb := coalesce(p_dia -> 'temperatura', '{}'::jsonb);
  v_funil jsonb := coalesce(p_dia -> 'funil', '{}'::jsonb);
  v_cons jsonb := coalesce(p_dia -> 'consultas', '{}'::jsonb);
  v_leit jsonb := coalesce(p_dia -> 'leitura', '{}'::jsonb);
  v_aud jsonb := coalesce(p_dia -> 'auditoria', '{}'::jsonb);
  v_origem text := coalesce(nullif(p_dia ->> 'origem', ''), 'app');
  v_payload jsonb;
begin
  if p_acao not in ('salvar', 'importar') then
    raise exception 'acao_invalida' using errcode = '22023';
  end if;

  if coalesce(p_dia ->> 'data', '') !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'data_invalida' using errcode = '22007';
  end if;
  v_data := (p_dia ->> 'data')::date;

  if v_data > (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'data_futura' using errcode = '22007';
  end if;

  if v_origem not in ('app', 'navegador', 'importado', 'legado') then
    v_origem := 'app';
  end if;

  if p_acao = 'importar' and exists (select 1 from public.imov_dias d where d.data = v_data) then
    return public.imov_dia_json(v_data);
  end if;

  insert into public.imov_dias (
    data, responsavel, meta_agendamentos, ausencias,
    entrada_wpp, entrada_tel, entrada_site, entrada_presencial,
    assumidos_3min, esperaram_5min, ligacoes_perdidas, ligacoes_retornadas,
    quentes, mornos, frios, quentes_agendados,
    qualificados, horario_ofertado, agendados, perdidos,
    d1_consultas, d1_confirmadas, compareceram, faltaram, faltas_reagendadas,
    gargalo, funcionou, acoes,
    auditoria_conversas, auditoria_nota, conferido, parecer,
    origem, salvo_em, salvo_por
  ) values (
    v_data,
    left(coalesce(nullif(imov_priv.texto(p_dia, 'responsavel'), ''), 'Tauan'), 60),
    imov_priv.inteiro(p_dia, 'metaAgendamentos'),
    left(imov_priv.texto(p_dia, 'ausencias'), 400),
    imov_priv.inteiro(v_entrada, 'wpp'),
    imov_priv.inteiro(v_entrada, 'tel'),
    imov_priv.inteiro(v_entrada, 'site'),
    imov_priv.inteiro(v_entrada, 'presencial'),
    imov_priv.inteiro(v_vel, 'assumidos3min'),
    imov_priv.inteiro(v_vel, 'esperaram5min'),
    imov_priv.inteiro(v_vel, 'ligacoesPerdidas'),
    imov_priv.inteiro(v_vel, 'ligacoesRetornadas'),
    imov_priv.inteiro(v_temp, 'quentes'),
    imov_priv.inteiro(v_temp, 'mornos'),
    imov_priv.inteiro(v_temp, 'frios'),
    imov_priv.inteiro(v_temp, 'quentesAgendados'),
    imov_priv.inteiro(v_funil, 'qualificados'),
    imov_priv.inteiro(v_funil, 'horarioOfertado'),
    imov_priv.inteiro(v_funil, 'agendados'),
    imov_priv.inteiro(v_funil, 'perdidos'),
    imov_priv.inteiro(v_cons, 'd1Consultas'),
    imov_priv.inteiro(v_cons, 'd1Confirmadas'),
    imov_priv.inteiro(v_cons, 'compareceram'),
    imov_priv.inteiro(v_cons, 'faltaram'),
    imov_priv.inteiro(v_cons, 'faltasReagendadas'),
    left(imov_priv.texto(v_leit, 'gargalo'), 2000),
    left(imov_priv.texto(v_leit, 'funcionou'), 2000),
    left(imov_priv.texto(v_leit, 'acoes'), 2000),
    imov_priv.inteiro(v_aud, 'conversas'),
    least(8, greatest(0, round(imov_priv.numero(v_aud ->> 'nota'), 1))),
    case when imov_priv.texto(v_aud, 'conferido') in ('ok', 'div') then imov_priv.texto(v_aud, 'conferido') else '' end,
    left(imov_priv.texto(v_aud, 'parecer'), 2000),
    v_origem,
    now(),
    (select auth.uid())
  )
  on conflict (data) do update set
    responsavel = excluded.responsavel,
    meta_agendamentos = excluded.meta_agendamentos,
    ausencias = excluded.ausencias,
    entrada_wpp = excluded.entrada_wpp,
    entrada_tel = excluded.entrada_tel,
    entrada_site = excluded.entrada_site,
    entrada_presencial = excluded.entrada_presencial,
    assumidos_3min = excluded.assumidos_3min,
    esperaram_5min = excluded.esperaram_5min,
    ligacoes_perdidas = excluded.ligacoes_perdidas,
    ligacoes_retornadas = excluded.ligacoes_retornadas,
    quentes = excluded.quentes,
    mornos = excluded.mornos,
    frios = excluded.frios,
    quentes_agendados = excluded.quentes_agendados,
    qualificados = excluded.qualificados,
    horario_ofertado = excluded.horario_ofertado,
    agendados = excluded.agendados,
    perdidos = excluded.perdidos,
    d1_consultas = excluded.d1_consultas,
    d1_confirmadas = excluded.d1_confirmadas,
    compareceram = excluded.compareceram,
    faltaram = excluded.faltaram,
    faltas_reagendadas = excluded.faltas_reagendadas,
    gargalo = excluded.gargalo,
    funcionou = excluded.funcionou,
    acoes = excluded.acoes,
    auditoria_conversas = excluded.auditoria_conversas,
    auditoria_nota = excluded.auditoria_nota,
    conferido = excluded.conferido,
    parecer = excluded.parecer,
    origem = excluded.origem,
    salvo_em = now(),
    salvo_por = excluded.salvo_por
  where p_acao = 'salvar';

  if not exists (select 1 from public.imov_dias d where d.data = v_data) then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;

  delete from public.imov_dia_amostras where dia = v_data;
  insert into public.imov_dia_amostras (dia, ordem, segundos)
  select v_data, t.ordem::smallint, greatest(0, floor(imov_priv.numero(t.valor #>> '{}'))::integer)
  from jsonb_array_elements(coalesce(p_dia -> 'amostras', '[]'::jsonb)) with ordinality as t(valor, ordem)
  where t.ordem <= 10 and jsonb_typeof(t.valor) = 'number';

  delete from public.imov_dia_perdas where dia = v_data;
  insert into public.imov_dia_perdas (dia, motivo, quantidade)
  select v_data, m.id, greatest(0, floor(imov_priv.numero(t.valor #>> '{}'))::integer)
  from jsonb_each(coalesce(p_dia -> 'perdas', '{}'::jsonb)) as t(chave, valor)
  join public.imov_motivos_perda m on m.id = t.chave
  where jsonb_typeof(t.valor) = 'number' and imov_priv.numero(t.valor #>> '{}') > 0;

  delete from public.imov_dia_pessoas where dia = v_data;
  insert into public.imov_dia_pessoas (dia, pessoa, leads, agendamentos)
  select v_data, pe.id, imov_priv.inteiro(t.valor, 'leads'), imov_priv.inteiro(t.valor, 'agendamentos')
  from jsonb_each(coalesce(p_dia -> 'pessoas', '{}'::jsonb)) as t(chave, valor)
  join public.imov_pessoas pe on pe.id = t.chave
  where jsonb_typeof(t.valor) = 'object';

  delete from public.imov_dia_rituais where dia = v_data;
  insert into public.imov_dia_rituais (dia, ritual, cumprido)
  select v_data, r.id, (t.valor #>> '{}')::boolean
  from jsonb_each(coalesce(p_dia -> 'rituais', '{}'::jsonb)) as t(chave, valor)
  join public.imov_rituais r on r.id = t.chave
  where jsonb_typeof(t.valor) = 'boolean';

  delete from public.imov_dia_pendentes where dia = v_data;
  insert into public.imov_dia_pendentes (dia, ordem, nome, temperatura, etapa, proximo_passo, dono, prazo)
  select
    v_data,
    t.ordem::smallint,
    left(imov_priv.texto(t.valor, 'nome'), 120),
    case when imov_priv.texto(t.valor, 'temperatura') = 'Morno' then 'Morno' else 'Quente' end,
    left(imov_priv.texto(t.valor, 'etapa'), 60),
    left(imov_priv.texto(t.valor, 'proximoPasso'), 300),
    left(imov_priv.texto(t.valor, 'dono'), 60),
    left(imov_priv.texto(t.valor, 'prazo'), 60)
  from jsonb_array_elements(coalesce(p_dia -> 'pendentes', '[]'::jsonb)) with ordinality as t(valor, ordem)
  where jsonb_typeof(t.valor) = 'object'
    and btrim(coalesce(t.valor ->> 'nome', '')) <> ''
    and t.ordem <= 100;

  v_payload := public.imov_dia_json(v_data);

  insert into public.imov_dias_historico (data, acao, payload, registrado_por)
  values (v_data, p_acao, v_payload, (select auth.uid()));

  return v_payload;
end $$;

revoke execute on function public.imov_gravar_dia(jsonb, text) from public, anon;
grant execute on function public.imov_gravar_dia(jsonb, text) to authenticated;

create or replace function public.imov_apagar_dia(p_data date)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_payload jsonb;
begin
  v_payload := public.imov_dia_json(p_data);
  if v_payload is null then
    return false;
  end if;

  insert into public.imov_dias_historico (data, acao, payload, registrado_por)
  values (p_data, 'apagar', v_payload, (select auth.uid()));

  delete from public.imov_dias where data = p_data;

  if exists (select 1 from public.imov_dias d where d.data = p_data) then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;

  return true;
end $$;

revoke execute on function public.imov_apagar_dia(date) from public, anon;
grant execute on function public.imov_apagar_dia(date) to authenticated;

create or replace function public.imov_importar_dias(p_dias jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_item jsonb;
  v_data date;
  v_inseridos int := 0;
  v_ignorados int := 0;
  v_recebidos text[] := '{}';
begin
  if jsonb_typeof(p_dias) <> 'array' then
    raise exception 'lista_invalida' using errcode = '22023';
  end if;

  for v_item in select value from jsonb_array_elements(p_dias) limit 400 loop
    if jsonb_typeof(v_item) <> 'object' or coalesce(v_item ->> 'data', '') !~ '^\d{4}-\d{2}-\d{2}$' then
      continue;
    end if;
    v_data := (v_item ->> 'data')::date;
    v_recebidos := v_recebidos || to_char(v_data, 'YYYY-MM-DD');

    if exists (select 1 from public.imov_dias d where d.data = v_data) then
      v_ignorados := v_ignorados + 1;
      continue;
    end if;

    perform public.imov_gravar_dia(
      v_item || jsonb_build_object('origem', coalesce(nullif(v_item ->> 'origem', ''), 'importado')),
      'importar'
    );
    v_inseridos := v_inseridos + 1;
  end loop;

  return jsonb_build_object('inseridos', v_inseridos, 'ignorados', v_ignorados, 'recebidos', to_jsonb(v_recebidos));
end $$;

revoke execute on function public.imov_importar_dias(jsonb) from public, anon;
grant execute on function public.imov_importar_dias(jsonb) to authenticated;;
