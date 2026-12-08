create or replace function imov_priv.motivos_ordem()
returns text[]
language sql
stable
set search_path = ''
as $$
  select array_agg(m.id order by m.ordem) from public.imov_motivos_perda m
$$;

grant execute on function imov_priv.motivos_ordem() to authenticated;

create or replace function imov_priv.rituais_legado()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'fila_noite', 'huddle', 'ronda', 'cronometro', 'almoco', 'check1245', 'mornos', 'd1',
    'ronda_quentes', 'ligar_d1', 'saida', 'coleta', 'reporte', 'fechamento', 'sexta'
  ]
$$;

grant execute on function imov_priv.rituais_legado() to authenticated;

create or replace function public.imov_converter_legado(p_dia jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_motivos text[] := imov_priv.motivos_ordem();
  v_rit_legado text[] := imov_priv.rituais_legado();
  v_perdas jsonb := '{}'::jsonb;
  v_pessoas jsonb := '{}'::jsonb;
  v_rituais jsonb := '{}'::jsonb;
  v_pendentes jsonb := '[]'::jsonb;
  v_item jsonb;
  v_i int;
  v_chave text;
begin
  if jsonb_typeof(p_dia -> 'perdas') = 'array' then
    for v_i in 1 .. least(array_length(v_motivos, 1), jsonb_array_length(p_dia -> 'perdas')) loop
      if imov_priv.numero((p_dia -> 'perdas' -> (v_i - 1)) #>> '{}') > 0 then
        v_perdas := v_perdas || jsonb_build_object(
          v_motivos[v_i],
          floor(imov_priv.numero((p_dia -> 'perdas' -> (v_i - 1)) #>> '{}'))
        );
      end if;
    end loop;
  end if;

  if jsonb_typeof(p_dia -> 'pess') = 'object' then
    for v_chave, v_item in select key, value from jsonb_each(p_dia -> 'pess') loop
      if exists (select 1 from public.imov_pessoas pe where pe.id = v_chave) then
        v_pessoas := v_pessoas || jsonb_build_object(v_chave, jsonb_build_object(
          'leads', floor(imov_priv.numero(v_item ->> 'leads')),
          'agendamentos', floor(imov_priv.numero(v_item ->> 'ag'))
        ));
      end if;
    end loop;
  end if;

  if jsonb_typeof(p_dia -> 'ritos') = 'object' then
    for v_chave, v_item in select key, value from jsonb_each(p_dia -> 'ritos') loop
      if jsonb_typeof(v_item) = 'boolean' and exists (select 1 from public.imov_rituais r where r.id = v_chave) then
        v_rituais := v_rituais || jsonb_build_object(v_chave, v_item);
      end if;
    end loop;
  elsif jsonb_typeof(p_dia -> 'rit') = 'array' then
    for v_i in 1 .. least(array_length(v_rit_legado, 1), jsonb_array_length(p_dia -> 'rit')) loop
      if exists (select 1 from public.imov_rituais r where r.id = v_rit_legado[v_i]) then
        v_rituais := v_rituais || jsonb_build_object(
          v_rit_legado[v_i],
          coalesce((p_dia -> 'rit' -> (v_i - 1)) #>> '{}' in ('true', '1'), false)
        );
      end if;
    end loop;
  end if;

  if jsonb_typeof(p_dia -> 'pendentes') = 'array' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'nome', t.valor ->> 'nome',
      'temperatura', case when t.valor ->> 'temp' = 'Morno' then 'Morno' else 'Quente' end,
      'etapa', coalesce(t.valor ->> 'etapa', ''),
      'proximoPasso', coalesce(t.valor ->> 'prox', ''),
      'dono', coalesce(t.valor ->> 'dono', ''),
      'prazo', coalesce(t.valor ->> 'prazo', '')
    ) order by t.ordem), '[]'::jsonb)
    into v_pendentes
    from jsonb_array_elements(p_dia -> 'pendentes') with ordinality as t(valor, ordem)
    where jsonb_typeof(t.valor) = 'object' and btrim(coalesce(t.valor ->> 'nome', '')) <> '';
  end if;

  return jsonb_build_object(
    'data', p_dia ->> 'data',
    'responsavel', coalesce(nullif(btrim(coalesce(p_dia ->> 'resp', '')), ''), 'Tauan'),
    'metaAgendamentos', floor(imov_priv.numero(p_dia ->> 'meta')),
    'ausencias', coalesce(p_dia ->> 'escA', ''),
    'entrada', jsonb_build_object(
      'wpp', floor(imov_priv.numero(p_dia ->> 'in_wpp')),
      'tel', floor(imov_priv.numero(p_dia ->> 'in_tel')),
      'site', floor(imov_priv.numero(p_dia ->> 'in_site')),
      'presencial', floor(imov_priv.numero(p_dia ->> 'in_out'))
    ),
    'velocidade', jsonb_build_object(
      'assumidos3min', floor(imov_priv.numero(p_dia ->> 'sla_ok')),
      'esperaram5min', floor(imov_priv.numero(p_dia ->> 'esp5')),
      'ligacoesPerdidas', floor(imov_priv.numero(p_dia ->> 'lig_p')),
      'ligacoesRetornadas', floor(imov_priv.numero(p_dia ->> 'lig_r'))
    ),
    'amostras', case when jsonb_typeof(p_dia -> 'amostras') = 'array' then p_dia -> 'amostras' else '[]'::jsonb end,
    'temperatura', jsonb_build_object(
      'quentes', floor(imov_priv.numero(p_dia ->> 't_q')),
      'mornos', floor(imov_priv.numero(p_dia ->> 't_m')),
      'frios', floor(imov_priv.numero(p_dia ->> 't_f')),
      'quentesAgendados', floor(imov_priv.numero(p_dia ->> 't_qa'))
    ),
    'funil', jsonb_build_object(
      'qualificados', floor(imov_priv.numero(p_dia ->> 'f_qual')),
      'horarioOfertado', floor(imov_priv.numero(p_dia ->> 'f_ofer')),
      'agendados', floor(imov_priv.numero(p_dia ->> 'f_ag')),
      'perdidos', floor(imov_priv.numero(p_dia ->> 'f_perd'))
    ),
    'consultas', jsonb_build_object(
      'd1Consultas', floor(imov_priv.numero(p_dia ->> 'd1_tot')),
      'd1Confirmadas', floor(imov_priv.numero(p_dia ->> 'd1_conf')),
      'compareceram', floor(imov_priv.numero(p_dia ->> 'f_comp')),
      'faltaram', floor(imov_priv.numero(p_dia ->> 'f_falt')),
      'faltasReagendadas', floor(imov_priv.numero(p_dia ->> 'f_reag'))
    ),
    'perdas', v_perdas,
    'pessoas', v_pessoas,
    'rituais', v_rituais,
    'pendentes', v_pendentes,
    'leitura', jsonb_build_object(
      'gargalo', coalesce(p_dia ->> 'gargalo', ''),
      'funcionou', coalesce(p_dia ->> 'funcionou', ''),
      'acoes', coalesce(p_dia ->> 'acoes', '')
    ),
    'auditoria', jsonb_build_object(
      'conversas', floor(imov_priv.numero(p_dia ->> 'aud_qtd')),
      'nota', imov_priv.numero(p_dia ->> 'aud_nota'),
      'conferido', case when coalesce(p_dia ->> 'conferido', '') in ('ok', 'div') then p_dia ->> 'conferido' else '' end,
      'parecer', coalesce(p_dia ->> 'parecer', '')
    ),
    'origem', 'legado'
  );
end $$;

revoke execute on function public.imov_converter_legado(jsonb) from public, anon;
grant execute on function public.imov_converter_legado(jsonb) to authenticated;

create or replace function public.imov_importar_legado(p_dias jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_lista jsonb;
begin
  if jsonb_typeof(p_dias) = 'object' then
    select coalesce(jsonb_agg(value), '[]'::jsonb) into v_lista from jsonb_each(p_dias);
  elsif jsonb_typeof(p_dias) = 'array' then
    v_lista := p_dias;
  else
    raise exception 'lista_invalida' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(public.imov_converter_legado(value)), '[]'::jsonb) into v_lista
  from jsonb_array_elements(v_lista)
  where jsonb_typeof(value) = 'object' and coalesce(value ->> 'data', '') ~ '^\d{4}-\d{2}-\d{2}$';

  return public.imov_importar_dias(v_lista);
end $$;

revoke execute on function public.imov_importar_legado(jsonb) from public, anon;
grant execute on function public.imov_importar_legado(jsonb) to authenticated;;
