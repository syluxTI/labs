SET check_function_bodies = false;

DO $$ BEGIN
  CREATE TYPE talentos.complexidade AS ENUM ('simples', 'complexa', 'estrategica');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE talentos.status_vaga AS ENUM (
    'briefing', 'aberta', 'em_avaliacao', 'finalistas_enviados',
    'em_proposta', 'fechada', 'cancelada', 'congelada'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE talentos.tipo_vaga AS ENUM ('cliente_externo', 'interna', 'projeto_volume');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE talentos.origem_comercial AS ENUM (
    'base_brl', 'indicacao_cliente', 'evento', 'inbound', 'outbound'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE talentos.etapa_candidato AS ENUM (
    'entrada', 'triagem', 'avaliacao', 'enviado', 'entrevista_cliente',
    'proposta', 'contratado', 'reprovado', 'desistiu'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE talentos.resultado_triagem AS ENUM ('aprovado', 'reprovado', 'sem_retorno');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE talentos.devolutiva_cliente AS ENUM (
    'aprovado', 'reprovado', 'fora_do_perfil', 'sem_retorno'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE talentos.resultado_proposta AS ENUM ('pendente', 'aceita', 'recusada');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE talentos.tipo_consultora AS ENUM ('interna', 'parceira', 'freelancer');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE talentos.tipo_lista AS ENUM (
    'fonte', 'motivo_reprovacao', 'motivo_recusa', 'motivo_desligamento', 'tipo_de_reclamacao'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE talentos.pilar AS ENUM ('comportamental', 'fit_cultural', 'tecnica');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE talentos.decidido_por AS ENUM ('empresa', 'profissional');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE OR REPLACE FUNCTION talentos.is_staff()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'talentos', 'shared', 'public', 'pg_temp'
AS $$
  SELECT auth.uid() IS NOT NULL AND public.is_internal_staff(auth.uid());
$$;

CREATE OR REPLACE FUNCTION talentos.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'talentos', 'shared', 'public', 'pg_temp'
AS $$
  SELECT auth.uid() IS NOT NULL
     AND (
       public.has_role(auth.uid(), 'admin'::public.app_role)
       OR public.has_role(auth.uid(), 'director'::public.app_role)
     );
$$;

COMMENT ON FUNCTION talentos.is_staff() IS
  'Portao do produto: BRL Talentos e interno, so staff (admin, director, consultant, cs) le ou escreve. Candidato e cliente nao tem porta.';
COMMENT ON FUNCTION talentos.is_admin() IS
  'Admin ou diretoria. Unico papel que apaga linha e que mexe em parametros, familias e listas fechadas.';

CREATE OR REPLACE FUNCTION talentos.touch_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION talentos.prazo_padrao(_c talentos.complexidade)
 RETURNS integer
 LANGUAGE sql IMMUTABLE
AS $$ SELECT CASE _c WHEN 'simples' THEN 15 ELSE 30 END; $$;

CREATE OR REPLACE FUNCTION talentos.meta_time_to_fill(_c talentos.complexidade)
 RETURNS integer
 LANGUAGE sql IMMUTABLE
AS $$
  SELECT CASE _c WHEN 'simples' THEN 30 WHEN 'complexa' THEN 45 ELSE 60 END;
$$;

CREATE OR REPLACE FUNCTION talentos.pontos_complexidade(_c talentos.complexidade)
 RETURNS numeric
 LANGUAGE sql IMMUTABLE
AS $$
  SELECT CASE _c WHEN 'simples' THEN 1.0 WHEN 'complexa' THEN 1.5 ELSE 2.0 END::numeric;
$$;

CREATE OR REPLACE FUNCTION talentos.probabilidade_pipeline(_s talentos.status_vaga)
 RETURNS numeric
 LANGUAGE sql IMMUTABLE
AS $$
  SELECT CASE _s
    WHEN 'briefing' THEN 0.10
    WHEN 'aberta' THEN 0.20
    WHEN 'em_avaliacao' THEN 0.40
    WHEN 'finalistas_enviados' THEN 0.70
    WHEN 'em_proposta' THEN 0.90
    ELSE 0 END::numeric;
$$;

CREATE OR REPLACE FUNCTION talentos.semaforo(_dias integer, _prazo integer)
 RETURNS text
 LANGUAGE sql IMMUTABLE
AS $$
  SELECT CASE
    WHEN _dias IS NULL OR _prazo IS NULL OR _prazo <= 0 THEN NULL
    WHEN _dias > _prazo THEN 'vermelho'
    WHEN _dias >= _prazo * 0.8 THEN 'amarelo'
    ELSE 'verde' END;
$$;

CREATE OR REPLACE FUNCTION talentos.nota_ponderada(
  _comportamental integer, _fit integer, _tecnica integer,
  _peso_comportamental integer, _peso_fit integer, _peso_tecnica integer
) RETURNS numeric
 LANGUAGE sql IMMUTABLE
AS $$
  SELECT CASE
    WHEN _comportamental IS NULL OR _fit IS NULL OR _tecnica IS NULL THEN NULL
    WHEN COALESCE(_peso_comportamental, 0) + COALESCE(_peso_fit, 0) + COALESCE(_peso_tecnica, 0) = 0 THEN NULL
    ELSE ROUND(
      (_comportamental * _peso_comportamental + _fit * _peso_fit + _tecnica * _peso_tecnica)::numeric
      / (_peso_comportamental + _peso_fit + _peso_tecnica), 2)
  END;
$$;

CREATE OR REPLACE FUNCTION talentos.recomendacao(
  _nota numeric, _aprovado boolean, _eliminado boolean
) RETURNS text
 LANGUAGE sql IMMUTABLE
AS $$
  SELECT CASE
    WHEN COALESCE(_eliminado, false) THEN 'eliminado'
    WHEN _nota IS NULL OR _aprovado IS NULL THEN NULL
    WHEN NOT _aprovado THEN 'nao_apresentar'
    WHEN _nota >= 4.2 THEN 'forte'
    WHEN _nota >= 3.5 THEN 'recomendado'
    ELSE 'com_ressalvas' END;
$$;

COMMENT ON FUNCTION talentos.nota_ponderada(integer, integer, integer, integer, integer, integer) IS
  'Nota final do candidato: media das tres notas ponderada pelos pesos da familia de cargo. Divide pela SOMA dos pesos (100 quando a CHECK de familias_cargo vale), o que mantem a escala 1 a 5 mesmo se alguem salvar pesos fora de 100.';
COMMENT ON FUNCTION talentos.recomendacao(numeric, boolean, boolean) IS
  'Faixas do metodo: 4,2 ou mais forte recomendacao; 3,5 a 4,1 recomendado; 3,0 a 3,4 com ressalvas. Abaixo de 3 em qualquer pilar, ou eliminatorio nao atendido, nao apresenta.';

CREATE TABLE IF NOT EXISTS talentos.familias_cargo (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug                text NOT NULL UNIQUE,
  nome                text NOT NULL,
  peso_comportamental integer NOT NULL,
  peso_fit_cultural   integer NOT NULL,
  peso_tecnica        integer NOT NULL,
  ordem               integer NOT NULL DEFAULT 0,
  ativa               boolean NOT NULL DEFAULT true,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT talentos_familias_pesos_faixa CHECK (
    peso_comportamental BETWEEN 0 AND 100
    AND peso_fit_cultural BETWEEN 0 AND 100
    AND peso_tecnica BETWEEN 0 AND 100
  ),
  CONSTRAINT talentos_familias_pesos_somam_100 CHECK (
    peso_comportamental + peso_fit_cultural + peso_tecnica = 100
  )
);

COMMENT ON TABLE talentos.familias_cargo IS
  'Familias de cargo e seus pesos por pilar. Os pesos SO ordenam os aprovados e escrevem o parecer: nunca compensam um pilar fraco com outro forte, porque a nota minima de 3 e checada pilar a pilar antes do peso entrar.';
COMMENT ON CONSTRAINT talentos_familias_pesos_somam_100 ON talentos.familias_cargo IS
  'A soma 100 e o que faz a nota final continuar na escala 1 a 5 e a aderencia (nota / 5) continuar legivel.';

DROP TRIGGER IF EXISTS trg_talentos_familias_touch ON talentos.familias_cargo;
CREATE TRIGGER trg_talentos_familias_touch BEFORE UPDATE ON talentos.familias_cargo
  FOR EACH ROW EXECUTE FUNCTION talentos.touch_updated_at();

CREATE TABLE IF NOT EXISTS talentos.consultoras (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  nome                 text NOT NULL,
  email                text,
  tipo                 talentos.tipo_consultora NOT NULL DEFAULT 'interna',
  ativa                boolean NOT NULL DEFAULT true,
  meta_fechadas        numeric(5,2) NOT NULL DEFAULT 4,
  meta_prospectadas    numeric(5,2) NOT NULL DEFAULT 4,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  created_by           uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

COMMENT ON TABLE talentos.consultoras IS
  'Recrutadoras da carteira. user_id e opcional: parceira e freelancer entram no scorecard sem conta na plataforma.';
COMMENT ON COLUMN talentos.consultoras.user_id IS
  'Conta da plataforma, quando existe. E por aqui que a consultora se reconhece na propria carteira.';

CREATE INDEX IF NOT EXISTS idx_talentos_consultoras_ativas
  ON talentos.consultoras (nome) WHERE ativa;

DROP TRIGGER IF EXISTS trg_talentos_consultoras_touch ON talentos.consultoras;
CREATE TRIGGER trg_talentos_consultoras_touch BEFORE UPDATE ON talentos.consultoras
  FOR EACH ROW EXECUTE FUNCTION talentos.touch_updated_at();

CREATE TABLE IF NOT EXISTS talentos.listas (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo       talentos.tipo_lista NOT NULL,
  valor      text NOT NULL,
  ordem      integer NOT NULL DEFAULT 0,
  ativa      boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT talentos_listas_unica UNIQUE (tipo, valor)
);

COMMENT ON TABLE talentos.listas IS
  'Listas fechadas do metodo: fontes e motivos de reprovacao, recusa e desligamento. Texto livre em motivo torna o indicador por motivo inutilizavel, por isso toda escolha vem daqui.';

CREATE INDEX IF NOT EXISTS idx_talentos_listas_tipo
  ON talentos.listas (tipo, ordem) WHERE ativa;

CREATE TABLE IF NOT EXISTS talentos.parametros (
  chave      text PRIMARY KEY,
  valor      jsonb NOT NULL,
  descricao  text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

COMMENT ON TABLE talentos.parametros IS
  'Metas, reguas e probabilidades do pipeline. Mudanca de regua vale para o trimestre seguinte (governanca do metodo), por isso fica em dado e nao em codigo.';

DROP TRIGGER IF EXISTS trg_talentos_parametros_touch ON talentos.parametros;
CREATE TRIGGER trg_talentos_parametros_touch BEFORE UPDATE ON talentos.parametros
  FOR EACH ROW EXECUTE FUNCTION talentos.touch_updated_at();

CREATE TABLE IF NOT EXISTS talentos.projetos (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome                 text NOT NULL,
  cliente_nome         text NOT NULL,
  company_id           uuid REFERENCES shared.companies(id) ON DELETE SET NULL,
  consultora_id        uuid REFERENCES talentos.consultoras(id) ON DELETE SET NULL,
  posicoes_planejadas  integer NOT NULL DEFAULT 1 CHECK (posicoes_planejadas > 0),
  data_inicio          date,
  data_prevista_fim    date,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  created_by           uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

COMMENT ON TABLE talentos.projetos IS
  'Lote de posicoes de um mesmo cliente. Existe porque em 3 ou mais posicoes a unidade de analise deixa de ser a vaga e passa a ser o projeto (fill rate, marcos, reuso de candidato entre posicoes).';

DROP TRIGGER IF EXISTS trg_talentos_projetos_touch ON talentos.projetos;
CREATE TRIGGER trg_talentos_projetos_touch BEFORE UPDATE ON talentos.projetos
  FOR EACH ROW EXECUTE FUNCTION talentos.touch_updated_at();

CREATE SEQUENCE IF NOT EXISTS talentos.vagas_codigo_seq AS integer START 1;

CREATE TABLE IF NOT EXISTS talentos.vagas (
  id                          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo                      text NOT NULL UNIQUE
                                DEFAULT 'V-' || lpad(nextval('talentos.vagas_codigo_seq')::text, 3, '0'),
  tipo                        talentos.tipo_vaga NOT NULL DEFAULT 'cliente_externo',
  projeto_id                  uuid REFERENCES talentos.projetos(id) ON DELETE SET NULL,
  cliente_nome                text NOT NULL,
  company_id                  uuid REFERENCES shared.companies(id) ON DELETE SET NULL,
  cliente_brl                 boolean NOT NULL DEFAULT false,
  cargo                       text NOT NULL,
  familia_id                  uuid NOT NULL REFERENCES talentos.familias_cargo(id) ON DELETE RESTRICT,
  complexidade                talentos.complexidade NOT NULL DEFAULT 'simples',
  posicoes                    integer NOT NULL DEFAULT 1 CHECK (posicoes > 0),
  consultora_id               uuid REFERENCES talentos.consultoras(id) ON DELETE RESTRICT,
  prospectada_por             uuid REFERENCES talentos.consultoras(id) ON DELETE SET NULL,
  origem_comercial            talentos.origem_comercial,
  status                      talentos.status_vaga NOT NULL DEFAULT 'briefing',
  data_briefing               date,
  relatorio_abertura_em       date,
  data_abertura               date,
  data_primeiro_envio         date,
  data_prevista_fechamento    date,
  data_fechamento             date,
  data_cancelamento           date,
  prazo_acordado_dias         integer CHECK (prazo_acordado_dias IS NULL OR prazo_acordado_dias > 0),
  dias_espera_cliente         integer NOT NULL DEFAULT 0 CHECK (dias_espera_cliente >= 0),
  rodadas                     integer NOT NULL DEFAULT 0 CHECK (rodadas >= 0),
  salario                     numeric(12,2) CHECK (salario IS NULL OR salario >= 0),
  ticket                      numeric(12,2) CHECK (ticket IS NULL OR ticket >= 0),
  garantia_dias               integer CHECK (garantia_dias IS NULL OR garantia_dias IN (30, 60, 90)),
  taxa_abertura               numeric(12,2) CHECK (taxa_abertura IS NULL OR taxa_abertura >= 0),
  taxa_abertura_recebida_em   date,
  taxa_fechamento             numeric(12,2) CHECK (taxa_fechamento IS NULL OR taxa_fechamento >= 0),
  taxa_fechamento_recebida_em date,
  custo_direto                numeric(12,2) NOT NULL DEFAULT 0 CHECK (custo_direto >= 0),
  comissoes                   numeric(12,2) NOT NULL DEFAULT 0 CHECK (comissoes >= 0),
  imposto                     numeric(12,2) NOT NULL DEFAULT 0 CHECK (imposto >= 0),
  preferencia_sensivel        text,
  nota_nao_discriminacao      boolean NOT NULL DEFAULT false,
  competencias                text[] NOT NULL DEFAULT '{}',
  valores_da_empresa          text[] NOT NULL DEFAULT '{}',
  proposta_de_valor           jsonb NOT NULL DEFAULT '{}'::jsonb,
  motivo_cancelamento         text,
  satisfacao_cliente          numeric(3,1) CHECK (satisfacao_cliente IS NULL OR satisfacao_cliente BETWEEN 0 AND 10),
  satisfacao_processo         numeric(2,1) CHECK (satisfacao_processo IS NULL OR satisfacao_processo BETWEEN 1 AND 5),
  nota_recomendacao_cliente   integer CHECK (nota_recomendacao_cliente IS NULL OR nota_recomendacao_cliente BETWEEN 0 AND 10),
  cliente_indicou             boolean NOT NULL DEFAULT false,
  observacoes                 text,
  created_at                  timestamptz NOT NULL DEFAULT now(),
  updated_at                  timestamptz NOT NULL DEFAULT now(),
  created_by                  uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT talentos_vagas_preferencia_tem_nota CHECK (
    preferencia_sensivel IS NULL
    OR btrim(preferencia_sensivel) = ''
    OR nota_nao_discriminacao
  ),
  CONSTRAINT talentos_vagas_aberta_tem_data CHECK (
    status IN ('briefing', 'cancelada') OR data_abertura IS NOT NULL
  ),
  CONSTRAINT talentos_vagas_fechada_tem_data CHECK (
    status <> 'fechada' OR data_fechamento IS NOT NULL
  )
);

COMMENT ON TABLE talentos.vagas IS
  'Uma linha por vaga (ou por posicao, em lote). As datas sao os marcos do funil e tudo o que se le como prazo, SLA, aging e receita sai delas: nenhum desses numeros e digitado.';
COMMENT ON COLUMN talentos.vagas.data_abertura IS
  'Marco em que o prazo acordado comeca a contar. Enquanto a taxa de abertura nao e paga a vaga fica em briefing e NAO entra no prazo.';
COMMENT ON COLUMN talentos.vagas.data_primeiro_envio IS
  'Marco do compromisso contratual: 15 dias em vaga simples, 30 em complexa ou estrategica.';
COMMENT ON COLUMN talentos.vagas.data_fechamento IS
  'Dia em que o contratado comeca. E tambem o mes em que a receita conta.';
COMMENT ON COLUMN talentos.vagas.dias_espera_cliente IS
  'Dias aguardando devolutiva ou pagamento do cliente. Descontados do prazo no SLA liquido, como o contrato preve.';
COMMENT ON COLUMN talentos.vagas.prazo_acordado_dias IS
  'Prazo do contrato desta vaga. Vazio significa o padrao da complexidade (talentos.prazo_padrao).';
COMMENT ON CONSTRAINT talentos_vagas_preferencia_tem_nota ON talentos.vagas IS
  'Preferencia sensivel citada pelo cliente so existe acompanhada da nota de nao discriminacao: a preferencia fica registrada e nao entra no filtro.';

CREATE INDEX IF NOT EXISTS idx_talentos_vagas_status ON talentos.vagas (status, data_abertura DESC);
CREATE INDEX IF NOT EXISTS idx_talentos_vagas_consultora ON talentos.vagas (consultora_id, status);
CREATE INDEX IF NOT EXISTS idx_talentos_vagas_abertura ON talentos.vagas (data_abertura);
CREATE INDEX IF NOT EXISTS idx_talentos_vagas_fechamento ON talentos.vagas (data_fechamento);
CREATE INDEX IF NOT EXISTS idx_talentos_vagas_projeto ON talentos.vagas (projeto_id) WHERE projeto_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_talentos_vagas_touch ON talentos.vagas;
CREATE TRIGGER trg_talentos_vagas_touch BEFORE UPDATE ON talentos.vagas
  FOR EACH ROW EXECUTE FUNCTION talentos.touch_updated_at();

CREATE TABLE IF NOT EXISTS talentos.candidatos (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vaga_id                 uuid NOT NULL REFERENCES talentos.vagas(id) ON DELETE CASCADE,
  nome                    text NOT NULL,
  email                   text,
  telefone                text,
  fonte                   text,
  indicado_por            text,
  etapa                   talentos.etapa_candidato NOT NULL DEFAULT 'entrada',
  data_entrada            date NOT NULL DEFAULT CURRENT_DATE,
  abordado_em             date,
  respondeu_abordagem     boolean,
  data_triagem            date,
  resultado_triagem       talentos.resultado_triagem,
  motivo_triagem          text,
  data_entrevista         date,
  compareceu_entrevista   boolean,
  data_testes             date,
  testes_concluidos_em    date,
  eliminatorio_reprovado  boolean NOT NULL DEFAULT false,
  nota_comportamental     integer CHECK (nota_comportamental IS NULL OR nota_comportamental BETWEEN 1 AND 5),
  nota_fit_cultural       integer CHECK (nota_fit_cultural IS NULL OR nota_fit_cultural BETWEEN 1 AND 5),
  nota_tecnica            integer CHECK (nota_tecnica IS NULL OR nota_tecnica BETWEEN 1 AND 5),
  avaliado_em             date,
  segundo_avaliador       text,
  aprovado_tres_pilares   boolean GENERATED ALWAYS AS (
                            CASE WHEN eliminatorio_reprovado THEN false
                            ELSE nota_comportamental >= 3
                             AND nota_fit_cultural >= 3
                             AND nota_tecnica >= 3 END
                          ) STORED,
  data_envio              date,
  rodada                  integer CHECK (rodada IS NULL OR rodada > 0),
  data_entrevista_cliente date,
  compareceu_cliente      boolean,
  devolutiva_cliente      talentos.devolutiva_cliente,
  data_devolutiva         date,
  motivo_devolutiva       text,
  data_proposta           date,
  resultado_proposta      talentos.resultado_proposta NOT NULL DEFAULT 'pendente',
  data_resposta_proposta  date,
  motivo_recusa           text,
  data_inicio             date,
  pretensao               text,
  disponibilidade         text,
  feedback_dado_em        date,
  nps_candidato           integer CHECK (nps_candidato IS NULL OR nps_candidato BETWEEN 0 AND 10),
  consentimento_lgpd      boolean NOT NULL DEFAULT false,
  no_banco_de_talentos    boolean NOT NULL DEFAULT false,
  reaproveitado_de        uuid REFERENCES talentos.candidatos(id) ON DELETE SET NULL,
  observacoes             text,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  created_by              uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT talentos_candidatos_banco_exige_consentimento CHECK (
    NOT no_banco_de_talentos OR consentimento_lgpd
  ),
  CONSTRAINT talentos_candidatos_envio_exige_notas CHECK (
    data_envio IS NULL
    OR (nota_comportamental IS NOT NULL
        AND nota_fit_cultural IS NOT NULL
        AND nota_tecnica IS NOT NULL)
  )
);

COMMENT ON TABLE talentos.candidatos IS
  'Uma linha por candidato EM CADA vaga: o mesmo profissional avaliado em duas vagas sao duas linhas, ligadas por reaproveitado_de. Guarda dado pessoal, por isso nenhuma policy abre a tabela para quem nao e staff.';
COMMENT ON COLUMN talentos.candidatos.aprovado_tres_pilares IS
  'Calculado: nota 3 ou mais nos TRES pilares e nenhum eliminatorio reprovado. Nulo enquanto falta nota. Nao e media: pilar fraco nao se compensa.';
COMMENT ON CONSTRAINT talentos_candidatos_envio_exige_notas ON talentos.candidatos IS
  'Regra de registro do metodo: todo candidato enviado tem nota nos tres pilares. Sem nota, nao ha envio.';
COMMENT ON CONSTRAINT talentos_candidatos_banco_exige_consentimento ON talentos.candidatos IS
  'LGPD: o curriculo so fica no banco de talentos com consentimento registrado.';

CREATE INDEX IF NOT EXISTS idx_talentos_candidatos_vaga ON talentos.candidatos (vaga_id, etapa);
CREATE INDEX IF NOT EXISTS idx_talentos_candidatos_entrada ON talentos.candidatos (data_entrada);
CREATE INDEX IF NOT EXISTS idx_talentos_candidatos_fonte ON talentos.candidatos (fonte);
CREATE INDEX IF NOT EXISTS idx_talentos_candidatos_banco
  ON talentos.candidatos (nome) WHERE no_banco_de_talentos;

DROP TRIGGER IF EXISTS trg_talentos_candidatos_touch ON talentos.candidatos;
CREATE TRIGGER trg_talentos_candidatos_touch BEFORE UPDATE ON talentos.candidatos
  FOR EACH ROW EXECUTE FUNCTION talentos.touch_updated_at();

CREATE TABLE IF NOT EXISTS talentos.pareceres (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  candidato_id       uuid NOT NULL UNIQUE REFERENCES talentos.candidatos(id) ON DELETE CASCADE,
  rodada             text,
  requisitos         jsonb NOT NULL DEFAULT '[]'::jsonb,
  evidencias         jsonb NOT NULL DEFAULT '{}'::jsonb,
  riscos             text,
  pontos_a_validar   text,
  proximos_passos    text,
  texto              text,
  enviado_em         date,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  created_by         uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

COMMENT ON TABLE talentos.pareceres IS
  'Parecer enviado ao cliente: duas evidencias por pilar, riscos, pontos a validar e proximos passos. As notas moram em candidatos; aqui fica a evidencia que sustenta cada nota.';
COMMENT ON COLUMN talentos.pareceres.evidencias IS
  'Objeto com uma lista de evidencias por pilar: {"comportamental": [...], "fit_cultural": [...], "tecnica": [...]}.';
COMMENT ON COLUMN talentos.pareceres.requisitos IS
  'Lista de requisitos eliminatorios: [{"rotulo": ..., "exigencia": ..., "atende": "Sim" | "Nao" | "N/A"}].';

DROP TRIGGER IF EXISTS trg_talentos_pareceres_touch ON talentos.pareceres;
CREATE TRIGGER trg_talentos_pareceres_touch BEFORE UPDATE ON talentos.pareceres
  FOR EACH ROW EXECUTE FUNCTION talentos.touch_updated_at();

CREATE TABLE IF NOT EXISTS talentos.pos_contratacao (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vaga_id              uuid NOT NULL REFERENCES talentos.vagas(id) ON DELETE CASCADE,
  candidato_id         uuid NOT NULL UNIQUE REFERENCES talentos.candidatos(id) ON DELETE CASCADE,
  data_inicio          date NOT NULL,
  garantia_dias        integer NOT NULL CHECK (garantia_dias IN (30, 60, 90)),
  fim_da_garantia      date GENERATED ALWAYS AS (data_inicio + garantia_dias) STORED,
  ativo                boolean NOT NULL DEFAULT true,
  data_desligamento    date,
  motivo_desligamento  text,
  decidido_por         talentos.decidido_por,
  erro_de_selecao      boolean,
  pilar_que_falhou     talentos.pilar,
  reposicao_acionada   boolean NOT NULL DEFAULT false,
  data_reposicao       date,
  vaga_reposicao_id    uuid REFERENCES talentos.vagas(id) ON DELETE SET NULL,
  satisfacao_cliente   numeric(3,1) CHECK (satisfacao_cliente IS NULL OR satisfacao_cliente BETWEEN 0 AND 10),
  nps_cliente          integer CHECK (nps_cliente IS NULL OR nps_cliente BETWEEN 0 AND 10),
  ativo_6_meses        boolean,
  ativo_12_meses       boolean,
  observacoes          text,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  created_by           uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT talentos_pos_desligado_tem_data CHECK (ativo OR data_desligamento IS NOT NULL)
);

COMMENT ON TABLE talentos.pos_contratacao IS
  'Uma linha por contratado, do primeiro dia ao fim da garantia. E aqui que a qualidade da selecao aparece: sem check-in e sem registro de saida, retencao e acuracia do parecer nao existem.';
COMMENT ON COLUMN talentos.pos_contratacao.erro_de_selecao IS
  'Separa a saida que e erro nosso (e qual pilar falhou) da causa do cliente, que o contrato exclui da garantia.';

CREATE INDEX IF NOT EXISTS idx_talentos_pos_vaga ON talentos.pos_contratacao (vaga_id);
CREATE INDEX IF NOT EXISTS idx_talentos_pos_garantia ON talentos.pos_contratacao (fim_da_garantia);

DROP TRIGGER IF EXISTS trg_talentos_pos_touch ON talentos.pos_contratacao;
CREATE TRIGGER trg_talentos_pos_touch BEFORE UPDATE ON talentos.pos_contratacao
  FOR EACH ROW EXECUTE FUNCTION talentos.touch_updated_at();

CREATE TABLE IF NOT EXISTS talentos.checkins (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pos_contratacao_id   uuid NOT NULL REFERENCES talentos.pos_contratacao(id) ON DELETE CASCADE,
  marco                integer NOT NULL CHECK (marco IN (30, 60, 90)),
  realizado_em         date,
  nota_comportamental  integer CHECK (nota_comportamental IS NULL OR nota_comportamental BETWEEN 1 AND 5),
  nota_fit_cultural    integer CHECK (nota_fit_cultural IS NULL OR nota_fit_cultural BETWEEN 1 AND 5),
  nota_tecnica         integer CHECK (nota_tecnica IS NULL OR nota_tecnica BETWEEN 1 AND 5),
  satisfacao_cliente   numeric(3,1) CHECK (satisfacao_cliente IS NULL OR satisfacao_cliente BETWEEN 0 AND 10),
  risco_de_saida       boolean,
  observacoes          text,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT talentos_checkins_unico UNIQUE (pos_contratacao_id, marco)
);

COMMENT ON TABLE talentos.checkins IS
  'Check-ins de 30, 60 e 90 dias com o gestor, com nota por pilar. A nota de 90 dias e a referencia contra a qual o parecer da consultora e calibrado.';

DROP TRIGGER IF EXISTS trg_talentos_checkins_touch ON talentos.checkins;
CREATE TRIGGER trg_talentos_checkins_touch BEFORE UPDATE ON talentos.checkins
  FOR EACH ROW EXECUTE FUNCTION talentos.touch_updated_at();

CREATE TABLE IF NOT EXISTS talentos.scorecards (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  consultora_id       uuid NOT NULL REFERENCES talentos.consultoras(id) ON DELETE CASCADE,
  mes                 date NOT NULL,
  vagas_fechadas      numeric(6,2) CHECK (vagas_fechadas IS NULL OR vagas_fechadas >= 0),
  sla_liquido         numeric(5,2) CHECK (sla_liquido IS NULL OR sla_liquido BETWEEN 0 AND 100),
  vagas_prospectadas  numeric(6,2) CHECK (vagas_prospectadas IS NULL OR vagas_prospectadas >= 0),
  aprovacao_shortlist numeric(5,2) CHECK (aprovacao_shortlist IS NULL OR aprovacao_shortlist BETWEEN 0 AND 100),
  rodadas_por_vaga    numeric(5,2) CHECK (rodadas_por_vaga IS NULL OR rodadas_por_vaga >= 0),
  garantia_acionada   numeric(5,2) CHECK (garantia_acionada IS NULL OR garantia_acionada BETWEEN 0 AND 100),
  avaliacao_gestor    numeric(3,2) CHECK (avaliacao_gestor IS NULL OR avaliacao_gestor BETWEEN 1 AND 5),
  satisfacao_cliente  numeric(3,1) CHECK (satisfacao_cliente IS NULL OR satisfacao_cliente BETWEEN 0 AND 10),
  feedback_dado       numeric(5,2) CHECK (feedback_dado IS NULL OR feedback_dado BETWEEN 0 AND 100),
  nps_candidato       numeric(5,2) CHECK (nps_candidato IS NULL OR nps_candidato BETWEEN -100 AND 100),
  processo            numeric(5,2) CHECK (processo IS NULL OR processo BETWEEN 0 AND 100),
  observacoes         text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  created_by          uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT talentos_scorecards_unico UNIQUE (consultora_id, mes),
  CONSTRAINT talentos_scorecards_mes_e_dia_1 CHECK (date_part('day', mes) = 1)
);

COMMENT ON TABLE talentos.scorecards IS
  'Scorecard mensal por consultora. So as ENTRADAS sao gravadas: a nota de 0 a 100, o peso aplicavel e a faixa saem de talentos.vw_scorecards, para que mudar uma regua nao exija reescrever o historico. Indicador sem dado fica nulo e sai da conta (o peso aplicavel encolhe).';
COMMENT ON COLUMN talentos.scorecards.mes IS
  'Primeiro dia do mes de referencia. A nota do mes e informativa; a que conta e a media movel de 3 meses.';
COMMENT ON COLUMN talentos.scorecards.vagas_fechadas IS
  'Em PONTOS ponderados por complexidade (simples 1,0; complexa 1,5; estrategica 2,0), contra a meta de 4.';

DROP TRIGGER IF EXISTS trg_talentos_scorecards_touch ON talentos.scorecards;
CREATE TRIGGER trg_talentos_scorecards_touch BEFORE UPDATE ON talentos.scorecards
  FOR EACH ROW EXECUTE FUNCTION talentos.touch_updated_at();

CREATE OR REPLACE FUNCTION talentos.pontos_do_scorecard(_s talentos.scorecards)
 RETURNS jsonb
 LANGUAGE sql IMMUTABLE
AS $$
  SELECT jsonb_strip_nulls(jsonb_build_object(
    'fechadas', CASE WHEN _s.vagas_fechadas IS NULL THEN NULL
                ELSE ROUND(least(100, _s.vagas_fechadas / 4 * 100), 1) END,
    'sla', CASE WHEN _s.sla_liquido IS NULL THEN NULL
           WHEN _s.sla_liquido >= 90 THEN 100
           WHEN _s.sla_liquido >= 75 THEN 70
           WHEN _s.sla_liquido >= 60 THEN 40
           ELSE 0 END,
    'prospectadas', CASE WHEN _s.vagas_prospectadas IS NULL THEN NULL
                    ELSE ROUND(least(100, _s.vagas_prospectadas / 4 * 100), 1) END,
    'shortlist', CASE WHEN _s.aprovacao_shortlist IS NULL THEN NULL
                 WHEN _s.aprovacao_shortlist >= 70 THEN 100
                 WHEN _s.aprovacao_shortlist >= 50 THEN 60
                 ELSE 20 END,
    'rodadas', CASE WHEN _s.rodadas_por_vaga IS NULL THEN NULL
               WHEN _s.rodadas_por_vaga <= 1 THEN 100
               WHEN _s.rodadas_por_vaga <= 2 THEN 60
               ELSE 20 END,
    'garantia', CASE WHEN _s.garantia_acionada IS NULL THEN NULL
                WHEN _s.garantia_acionada = 0 THEN 100
                WHEN _s.garantia_acionada <= 10 THEN 70
                WHEN _s.garantia_acionada <= 20 THEN 30
                ELSE 0 END,
    'gestor', CASE WHEN _s.avaliacao_gestor IS NULL THEN NULL
              ELSE ROUND(least(100, _s.avaliacao_gestor / 5 * 100), 1) END,
    'satisfacao', CASE WHEN _s.satisfacao_cliente IS NULL THEN NULL
                  ELSE ROUND(least(100, _s.satisfacao_cliente * 10), 1) END,
    'feedback_nps', CASE WHEN _s.feedback_dado IS NULL AND _s.nps_candidato IS NULL THEN NULL
                    ELSE ROUND(least(50, COALESCE(_s.feedback_dado, 0) / 100 * 50)
                       + greatest(0, least(50, COALESCE(_s.nps_candidato, 0))), 1) END,
    'processo', ROUND(_s.processo, 1)
  ));
$$;

COMMENT ON FUNCTION talentos.pontos_do_scorecard(talentos.scorecards) IS
  'Converte cada entrada do mes na pontuacao de 0 a 100 da regua do metodo. Entrada nula sai do objeto e, por consequencia, sai do peso aplicavel.';

CREATE OR REPLACE FUNCTION talentos.pesos_do_scorecard()
 RETURNS jsonb
 LANGUAGE sql IMMUTABLE
AS $$
  SELECT jsonb_build_object(
    'fechadas', 15, 'sla', 15, 'prospectadas', 5,
    'shortlist', 10, 'rodadas', 5, 'garantia', 10, 'gestor', 10,
    'satisfacao', 10, 'feedback_nps', 10, 'processo', 10
  );
$$;

COMMENT ON FUNCTION talentos.pesos_do_scorecard() IS
  'Pesos do scorecard: Entrega 35, Qualidade 35, Relacionamento 20, Processo 10. Somam 100 quando ha dado em todos.';

CREATE OR REPLACE FUNCTION talentos.faixa_do_scorecard(_nota numeric)
 RETURNS text
 LANGUAGE sql IMMUTABLE
AS $$
  SELECT CASE
    WHEN _nota IS NULL THEN NULL
    WHEN _nota >= 85 THEN 'referencia'
    WHEN _nota >= 70 THEN 'esperado'
    WHEN _nota >= 55 THEN 'atencao'
    ELSE 'critico' END;
$$;

CREATE OR REPLACE VIEW talentos.vw_vagas WITH ("security_invoker" = 'true') AS
SELECT
  v.*,
  f.nome AS familia_nome,
  f.slug AS familia_slug,
  f.peso_comportamental,
  f.peso_fit_cultural,
  f.peso_tecnica,
  c.nome AS consultora_nome,
  p.nome AS prospectada_por_nome,
  pr.nome AS projeto_nome,
  COALESCE(v.prazo_acordado_dias, talentos.prazo_padrao(v.complexidade)) AS prazo_efetivo,
  CASE
    WHEN v.data_abertura IS NULL THEN NULL
    ELSE GREATEST(0, (COALESCE(v.data_fechamento, v.data_cancelamento, CURRENT_DATE) - v.data_abertura))
  END AS dias_em_aberto,
  (v.data_primeiro_envio - v.data_abertura) AS prazo_ate_finalistas,
  (v.data_fechamento - v.data_abertura) AS time_to_fill,
  CASE
    WHEN v.data_fechamento IS NULL OR v.data_abertura IS NULL THEN NULL
    ELSE (v.data_fechamento - v.data_abertura) - v.dias_espera_cliente
  END AS tempo_brl,
  (v.relatorio_abertura_em - v.data_briefing) AS briefing_ate_relatorio,
  (v.data_abertura - v.data_briefing) AS briefing_ate_abertura,
  CASE
    WHEN v.data_primeiro_envio IS NULL OR v.data_abertura IS NULL THEN NULL
    ELSE (v.data_primeiro_envio - v.data_abertura)
         <= COALESCE(v.prazo_acordado_dias, talentos.prazo_padrao(v.complexidade))
  END AS sla_cumprido,
  CASE
    WHEN v.data_primeiro_envio IS NULL OR v.data_abertura IS NULL THEN NULL
    ELSE ((v.data_primeiro_envio - v.data_abertura) - v.dias_espera_cliente)
         <= COALESCE(v.prazo_acordado_dias, talentos.prazo_padrao(v.complexidade))
  END AS sla_liquido_cumprido,
  CASE
    WHEN v.status NOT IN ('briefing', 'aberta', 'em_avaliacao', 'finalistas_enviados', 'em_proposta')
      THEN NULL
    ELSE talentos.semaforo(
      GREATEST(0, (CURRENT_DATE - v.data_abertura)),
      CASE WHEN v.data_primeiro_envio IS NOT NULL
        THEN talentos.meta_time_to_fill(v.complexidade)
        ELSE COALESCE(v.prazo_acordado_dias, talentos.prazo_padrao(v.complexidade)) END
    )
  END AS semaforo,
  talentos.pontos_complexidade(v.complexidade) AS pontos,
  talentos.probabilidade_pipeline(v.status) AS probabilidade,
  (COALESCE(v.ticket, 0) - v.custo_direto - v.comissoes - v.imposto) AS margem,
  (SELECT count(*) FROM talentos.candidatos k WHERE k.vaga_id = v.id) AS candidatos_total,
  (SELECT count(*) FROM talentos.candidatos k
    WHERE k.vaga_id = v.id AND k.aprovado_tres_pilares) AS aprovados_tres_pilares,
  (SELECT count(*) FROM talentos.candidatos k
    WHERE k.vaga_id = v.id AND k.data_envio IS NOT NULL) AS enviados
FROM talentos.vagas v
JOIN talentos.familias_cargo f ON f.id = v.familia_id
LEFT JOIN talentos.consultoras c ON c.id = v.consultora_id
LEFT JOIN talentos.consultoras p ON p.id = v.prospectada_por
LEFT JOIN talentos.projetos pr ON pr.id = v.projeto_id;

COMMENT ON VIEW talentos.vw_vagas IS
  'Vagas com tudo o que o metodo le como calculo: prazo efetivo, aging, prazo ate finalistas, time-to-fill, tempo da BRL, SLA bruto e liquido, semaforo, pontos de complexidade, probabilidade do pipeline e margem. Nenhum desses campos e digitado em lugar nenhum.';

CREATE OR REPLACE VIEW talentos.vw_candidatos WITH ("security_invoker" = 'true') AS
SELECT
  k.*,
  v.codigo AS vaga_codigo,
  v.cargo AS vaga_cargo,
  v.cliente_nome,
  v.complexidade,
  v.consultora_id,
  c.nome AS consultora_nome,
  f.nome AS familia_nome,
  f.peso_comportamental,
  f.peso_fit_cultural,
  f.peso_tecnica,
  talentos.nota_ponderada(
    k.nota_comportamental, k.nota_fit_cultural, k.nota_tecnica,
    f.peso_comportamental, f.peso_fit_cultural, f.peso_tecnica
  ) AS nota_final,
  talentos.recomendacao(
    talentos.nota_ponderada(
      k.nota_comportamental, k.nota_fit_cultural, k.nota_tecnica,
      f.peso_comportamental, f.peso_fit_cultural, f.peso_tecnica
    ),
    k.aprovado_tres_pilares,
    k.eliminatorio_reprovado
  ) AS recomendacao,
  (k.data_triagem - k.data_entrada) AS dias_ate_triagem,
  (k.data_entrevista - k.data_triagem) AS dias_ate_entrevista,
  (k.data_devolutiva - k.data_envio) AS dias_resposta_cliente,
  (k.data_proposta - k.data_devolutiva) AS dias_ate_proposta,
  (k.data_resposta_proposta - k.data_entrada) AS time_to_hire,
  (k.feedback_dado_em - COALESCE(k.data_devolutiva, k.data_triagem)) AS dias_ate_feedback,
  (p.id IS NOT NULL AND COALESCE(btrim(p.texto), '') <> '') AS parecer_escrito
FROM talentos.candidatos k
JOIN talentos.vagas v ON v.id = k.vaga_id
JOIN talentos.familias_cargo f ON f.id = v.familia_id
LEFT JOIN talentos.consultoras c ON c.id = v.consultora_id
LEFT JOIN talentos.pareceres p ON p.candidato_id = k.id;

COMMENT ON VIEW talentos.vw_candidatos IS
  'Candidatos com a nota final ponderada pela familia da vaga, a recomendacao e os tempos entre marcos. A nota final nao e gravada: trocar o peso de uma familia recalcula o historico, como no metodo.';

CREATE OR REPLACE VIEW talentos.vw_pos_contratacao WITH ("security_invoker" = 'true') AS
SELECT
  pc.*,
  v.codigo AS vaga_codigo,
  v.cargo AS vaga_cargo,
  v.cliente_nome,
  v.complexidade,
  v.consultora_id,
  c.nome AS consultora_nome,
  k.nome AS candidato_nome,
  k.nota_comportamental AS parecer_comportamental,
  k.nota_fit_cultural AS parecer_fit_cultural,
  k.nota_tecnica AS parecer_tecnica,
  ch.nota_comportamental AS gestor_comportamental,
  ch.nota_fit_cultural AS gestor_fit_cultural,
  ch.nota_tecnica AS gestor_tecnica,
  ch.media AS gestor_media_90,
  CASE
    WHEN ch.media IS NULL
      OR k.nota_comportamental IS NULL
      OR k.nota_fit_cultural IS NULL
      OR k.nota_tecnica IS NULL THEN NULL
    ELSE ROUND(abs(
      ((k.nota_comportamental + k.nota_fit_cultural + k.nota_tecnica)::numeric / 3) - ch.media
    ), 2)
  END AS acuracia_do_parecer,
  (pc.fim_da_garantia < CURRENT_DATE) AS garantia_vencida,
  CASE
    WHEN pc.fim_da_garantia >= CURRENT_DATE AND pc.ativo THEN NULL
    ELSE pc.ativo OR (pc.data_desligamento > pc.fim_da_garantia)
  END AS ficou_na_garantia,
  (pc.data_reposicao - pc.data_desligamento) AS dias_de_reposicao,
  (SELECT count(*) FROM talentos.checkins x
    WHERE x.pos_contratacao_id = pc.id AND x.realizado_em IS NOT NULL) AS checkins_feitos,
  (SELECT count(*) FROM unnest(ARRAY[30, 60, 90]) AS m(marco)
    WHERE m.marco <= pc.garantia_dias
      AND pc.data_inicio + m.marco <= CURRENT_DATE) AS checkins_devidos
FROM talentos.pos_contratacao pc
JOIN talentos.vagas v ON v.id = pc.vaga_id
JOIN talentos.candidatos k ON k.id = pc.candidato_id
LEFT JOIN talentos.consultoras c ON c.id = v.consultora_id
LEFT JOIN LATERAL (
  SELECT
    x.nota_comportamental, x.nota_fit_cultural, x.nota_tecnica,
    CASE
      WHEN x.nota_comportamental IS NULL
        OR x.nota_fit_cultural IS NULL
        OR x.nota_tecnica IS NULL THEN NULL
      ELSE ROUND(
        (x.nota_comportamental + x.nota_fit_cultural + x.nota_tecnica)::numeric / 3, 2)
    END AS media
  FROM talentos.checkins x
  WHERE x.pos_contratacao_id = pc.id AND x.marco = 90
  LIMIT 1
) ch ON true;

COMMENT ON VIEW talentos.vw_pos_contratacao IS
  'Contratados com garantia, retencao e a acuracia do parecer: a diferenca, em pontos, entre a media das notas da consultora e a media do gestor aos 90 dias. Diferenca media acima de 0,5 e pauta de calibracao.';

CREATE OR REPLACE VIEW talentos.vw_scorecards WITH ("security_invoker" = 'true') AS
SELECT
  s.*,
  c.nome AS consultora_nome,
  c.tipo AS consultora_tipo,
  pontos.valor AS pontos,
  nota.peso_aplicavel,
  nota.nota_final,
  talentos.faixa_do_scorecard(nota.nota_final) AS faixa
FROM talentos.scorecards s
JOIN talentos.consultoras c ON c.id = s.consultora_id
CROSS JOIN LATERAL (SELECT talentos.pontos_do_scorecard(s) AS valor) pontos
CROSS JOIN LATERAL (
  SELECT
    sum((talentos.pesos_do_scorecard() ->> e.key)::numeric) AS peso_aplicavel,
    CASE WHEN sum((talentos.pesos_do_scorecard() ->> e.key)::numeric) > 0
      THEN ROUND(
        sum(e.value::numeric * (talentos.pesos_do_scorecard() ->> e.key)::numeric)
        / sum((talentos.pesos_do_scorecard() ->> e.key)::numeric), 1)
      ELSE NULL END AS nota_final
  FROM jsonb_each_text(pontos.valor) e
) nota;

COMMENT ON VIEW talentos.vw_scorecards IS
  'Nota final = soma de (pontuacao x peso) dividida pela soma dos pesos COM DADO. Faixas: 85 ou mais referencia; 70 a 84 esperado; 55 a 69 atencao; abaixo de 55 critico.';

CREATE OR REPLACE FUNCTION talentos.scorecard_sugerido(_mes date)
 RETURNS TABLE (
   consultora_id uuid,
   consultora_nome text,
   vagas_fechadas numeric,
   sla_liquido numeric,
   vagas_prospectadas numeric,
   aprovacao_shortlist numeric,
   rodadas_por_vaga numeric,
   garantia_acionada numeric,
   avaliacao_gestor numeric,
   satisfacao_cliente numeric,
   feedback_dado numeric
 )
 LANGUAGE sql
 STABLE SECURITY INVOKER
 SET search_path TO 'talentos', 'public', 'pg_temp'
AS $$
  WITH ref AS (
    SELECT date_trunc('month', _mes)::date AS inicio,
           (date_trunc('month', _mes) + interval '1 month - 1 day')::date AS fim
  )
  SELECT
    c.id,
    c.nome,
    (SELECT COALESCE(sum(talentos.pontos_complexidade(v.complexidade)), 0)
       FROM talentos.vagas v, ref
      WHERE v.consultora_id = c.id AND v.status = 'fechada'
        AND v.data_fechamento BETWEEN ref.inicio AND ref.fim),
    (SELECT CASE WHEN count(*) = 0 THEN NULL
       ELSE ROUND(100.0 * count(*) FILTER (WHERE v.sla_liquido_cumprido) / count(*), 1) END
       FROM talentos.vw_vagas v, ref
      WHERE v.consultora_id = c.id
        AND v.data_primeiro_envio BETWEEN ref.inicio AND ref.fim),
    (SELECT count(*)::numeric
       FROM talentos.vagas v, ref
      WHERE v.prospectada_por = c.id
        AND v.data_abertura BETWEEN ref.inicio AND ref.fim),
    (SELECT CASE WHEN count(*) = 0 THEN NULL
       ELSE ROUND(100.0 * count(*) FILTER (WHERE k.devolutiva_cliente = 'aprovado') / count(*), 1) END
       FROM talentos.candidatos k
       JOIN talentos.vagas v ON v.id = k.vaga_id, ref
      WHERE v.consultora_id = c.id
        AND k.data_envio BETWEEN ref.inicio AND ref.fim),
    (SELECT CASE WHEN count(*) = 0 THEN NULL ELSE ROUND(avg(GREATEST(v.rodadas, 1)), 2) END
       FROM talentos.vagas v, ref
      WHERE v.consultora_id = c.id AND v.status = 'fechada'
        AND v.data_fechamento BETWEEN ref.inicio AND ref.fim),
    (SELECT CASE WHEN count(*) = 0 THEN NULL
       ELSE ROUND(100.0 * count(*) FILTER (WHERE pc.reposicao_acionada) / count(*), 1) END
       FROM talentos.pos_contratacao pc
       JOIN talentos.vagas v ON v.id = pc.vaga_id
      WHERE v.consultora_id = c.id
        AND pc.data_inicio >= (_mes - interval '12 months')::date),
    (SELECT ROUND(avg(p.gestor_media_90), 2)
       FROM talentos.vw_pos_contratacao p
      WHERE p.consultora_id = c.id
        AND p.data_inicio >= (_mes - interval '12 months')::date),
    (SELECT ROUND(avg(v.satisfacao_cliente), 1)
       FROM talentos.vagas v, ref
      WHERE v.consultora_id = c.id
        AND v.data_fechamento BETWEEN ref.inicio AND ref.fim),
    (SELECT CASE WHEN count(*) = 0 THEN NULL
       ELSE ROUND(100.0 * count(*) FILTER (WHERE k.feedback_dado_em IS NOT NULL) / count(*), 1) END
       FROM talentos.candidatos k
       JOIN talentos.vagas v ON v.id = k.vaga_id, ref
      WHERE v.consultora_id = c.id
        AND k.avaliado_em BETWEEN ref.inicio AND ref.fim)
  FROM talentos.consultoras c
  WHERE c.ativa
  ORDER BY c.nome;
$$;

COMMENT ON FUNCTION talentos.scorecard_sugerido(date) IS
  'Le a operacao do mes e devolve, por consultora, as entradas do scorecard que o sistema sabe calcular. A coordenacao confere, completa NPS e processo, e grava em talentos.scorecards. SECURITY INVOKER: respeita a RLS de quem chama.';

CREATE OR REPLACE FUNCTION talentos.painel(_de date, _ate date)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY INVOKER
 SET search_path TO 'talentos', 'public', 'pg_temp'
AS $$
  WITH abertas AS (
    SELECT * FROM talentos.vw_vagas WHERE data_abertura BETWEEN _de AND _ate
  ), fechadas AS (
    SELECT * FROM talentos.vw_vagas WHERE data_fechamento BETWEEN _de AND _ate
  ), enviadas AS (
    SELECT * FROM talentos.vw_vagas WHERE data_primeiro_envio BETWEEN _de AND _ate
  ), cand AS (
    SELECT k.* FROM talentos.vw_candidatos k WHERE k.data_entrada BETWEEN _de AND _ate
  ), avaliados AS (
    SELECT * FROM cand
     WHERE nota_comportamental IS NOT NULL
       AND nota_fit_cultural IS NOT NULL
       AND nota_tecnica IS NOT NULL
  ), garantia AS (
    SELECT * FROM talentos.vw_pos_contratacao
     WHERE data_inicio >= (_ate - interval '12 months')::date
  )
  SELECT jsonb_build_object(
    'periodo', jsonb_build_object('de', _de, 'ate', _ate),
    'vagas', jsonb_build_object(
      'abertas_no_periodo', (SELECT count(*) FROM abertas),
      'fechadas_no_periodo', (SELECT count(*) FROM fechadas),
      'em_andamento', (SELECT count(*) FROM talentos.vw_vagas
                        WHERE status IN ('briefing','aberta','em_avaliacao','finalistas_enviados','em_proposta')),
      'canceladas', (SELECT count(*) FROM talentos.vw_vagas
                      WHERE data_cancelamento BETWEEN _de AND _ate),
      'em_atraso_hoje', (SELECT count(*) FROM talentos.vw_vagas WHERE semaforo = 'vermelho'),
      'em_alerta_hoje', (SELECT count(*) FROM talentos.vw_vagas WHERE semaforo = 'amarelo')
    ),
    'prazo', jsonb_build_object(
      'sla_cumprido', (SELECT CASE WHEN count(*) = 0 THEN NULL
                        ELSE ROUND(100.0 * count(*) FILTER (WHERE sla_cumprido) / count(*), 1) END
                        FROM enviadas),
      'sla_liquido', (SELECT CASE WHEN count(*) = 0 THEN NULL
                       ELSE ROUND(100.0 * count(*) FILTER (WHERE sla_liquido_cumprido) / count(*), 1) END
                       FROM enviadas),
      'mediana_ate_finalistas', (SELECT ROUND(percentile_cont(0.5)
                                   WITHIN GROUP (ORDER BY prazo_ate_finalistas)::numeric, 0)
                                   FROM enviadas WHERE prazo_ate_finalistas IS NOT NULL),
      'p80_ate_finalistas', (SELECT ROUND(percentile_cont(0.8)
                               WITHIN GROUP (ORDER BY prazo_ate_finalistas)::numeric, 0)
                               FROM enviadas WHERE prazo_ate_finalistas IS NOT NULL),
      'mediana_time_to_fill', (SELECT ROUND(percentile_cont(0.5)
                                 WITHIN GROUP (ORDER BY time_to_fill)::numeric, 0)
                                 FROM fechadas WHERE time_to_fill IS NOT NULL),
      'mediana_tempo_brl', (SELECT ROUND(percentile_cont(0.5)
                              WITHIN GROUP (ORDER BY tempo_brl)::numeric, 0)
                              FROM fechadas WHERE tempo_brl IS NOT NULL),
      'por_complexidade', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
                              'complexidade', complexidade,
                              'mediana', mediana,
                              'meta', meta,
                              'sla', sla) ORDER BY complexidade), '[]'::jsonb)
                            FROM (
                              SELECT e.complexidade,
                                ROUND(percentile_cont(0.5)
                                  WITHIN GROUP (ORDER BY e.prazo_ate_finalistas)::numeric, 0) AS mediana,
                                talentos.prazo_padrao(e.complexidade) AS meta,
                                ROUND(100.0 * count(*) FILTER (WHERE e.sla_cumprido) / count(*), 0) AS sla
                              FROM enviadas e
                              WHERE e.prazo_ate_finalistas IS NOT NULL
                              GROUP BY e.complexidade
                            ) t)
    ),
    'funil', (SELECT jsonb_build_array(
        jsonb_build_object('etapa', 'Captados', 'valor', (SELECT count(*) FROM cand)),
        jsonb_build_object('etapa', 'Aprovados na triagem', 'valor',
          (SELECT count(*) FROM cand WHERE resultado_triagem = 'aprovado')),
        jsonb_build_object('etapa', 'Avaliados', 'valor', (SELECT count(*) FROM avaliados)),
        jsonb_build_object('etapa', 'Aprovados nos 3 pilares', 'valor',
          (SELECT count(*) FROM avaliados WHERE aprovado_tres_pilares)),
        jsonb_build_object('etapa', 'Enviados ao cliente', 'valor',
          (SELECT count(*) FROM cand WHERE data_envio IS NOT NULL)),
        jsonb_build_object('etapa', 'Aprovados pelo cliente', 'valor',
          (SELECT count(*) FROM cand WHERE devolutiva_cliente = 'aprovado')),
        jsonb_build_object('etapa', 'Propostas feitas', 'valor',
          (SELECT count(*) FROM cand WHERE data_proposta IS NOT NULL)),
        jsonb_build_object('etapa', 'Propostas aceitas', 'valor',
          (SELECT count(*) FROM cand WHERE resultado_proposta = 'aceita')),
        jsonb_build_object('etapa', 'Iniciaram', 'valor',
          (SELECT count(*) FROM cand WHERE data_inicio IS NOT NULL))
      )),
    'conversao', jsonb_build_object(
      'aprovacao_triagem', (SELECT CASE WHEN count(*) = 0 THEN NULL
                             ELSE ROUND(100.0 * count(*) FILTER (WHERE resultado_triagem = 'aprovado')
                                        / count(*), 1) END FROM cand),
      'aprovacao_tres_pilares', (SELECT CASE WHEN count(*) = 0 THEN NULL
                                  ELSE ROUND(100.0 * count(*) FILTER (WHERE aprovado_tres_pilares)
                                             / count(*), 1) END FROM avaliados),
      'aprovacao_shortlist', (SELECT CASE WHEN count(*) FILTER (WHERE data_envio IS NOT NULL) = 0 THEN NULL
                               ELSE ROUND(100.0 * count(*) FILTER (WHERE devolutiva_cliente = 'aprovado')
                                 / count(*) FILTER (WHERE data_envio IS NOT NULL), 1) END FROM cand),
      'aceite_de_proposta', (SELECT CASE WHEN count(*) FILTER (WHERE data_proposta IS NOT NULL) = 0 THEN NULL
                              ELSE ROUND(100.0 * count(*) FILTER (WHERE resultado_proposta = 'aceita')
                                / count(*) FILTER (WHERE data_proposta IS NOT NULL), 1) END FROM cand),
      'candidatos_por_contratacao', (SELECT CASE
                                       WHEN count(*) FILTER (WHERE data_inicio IS NOT NULL) = 0 THEN NULL
                                       ELSE ROUND(count(*)::numeric
                                         / count(*) FILTER (WHERE data_inicio IS NOT NULL), 1) END
                                       FROM cand),
      'reprovacao_por_pilar', (SELECT jsonb_build_object(
          'avaliados', (SELECT count(*) FROM avaliados),
          'comportamental', (SELECT count(*) FROM avaliados WHERE nota_comportamental < 3),
          'fit_cultural', (SELECT count(*) FROM avaliados WHERE nota_fit_cultural < 3),
          'tecnica', (SELECT count(*) FROM avaliados WHERE nota_tecnica < 3)))
    ),
    'financeiro', jsonb_build_object(
      'receita_fechada', (SELECT COALESCE(sum(ticket), 0) FROM fechadas),
      'ticket_medio', (SELECT ROUND(avg(ticket), 2) FROM fechadas WHERE ticket IS NOT NULL),
      'margem_media', (SELECT ROUND(avg(margem), 2) FROM fechadas),
      'receita_a_receber', (SELECT COALESCE(sum(
          CASE WHEN taxa_abertura_recebida_em IS NULL THEN COALESCE(taxa_abertura, 0) ELSE 0 END
          + CASE WHEN taxa_fechamento_recebida_em IS NULL THEN COALESCE(taxa_fechamento, 0) ELSE 0 END
        ), 0) FROM talentos.vw_vagas
        WHERE status IN ('aberta','em_avaliacao','finalistas_enviados','em_proposta','fechada')),
      'pipeline_ponderado', (SELECT ROUND(COALESCE(sum(probabilidade * COALESCE(ticket, 0)), 0), 2)
                              FROM talentos.vw_vagas
                              WHERE status IN ('briefing','aberta','em_avaliacao','finalistas_enviados','em_proposta')),
      'pipeline_vagas', (SELECT ROUND(COALESCE(sum(probabilidade), 0), 1)
                          FROM talentos.vw_vagas
                          WHERE status IN ('briefing','aberta','em_avaliacao','finalistas_enviados','em_proposta'))
    ),
    'qualidade', jsonb_build_object(
      'retencao_na_garantia', (SELECT CASE WHEN count(*) FILTER (WHERE ficou_na_garantia IS NOT NULL) = 0
                                THEN NULL
                                ELSE ROUND(100.0 * count(*) FILTER (WHERE ficou_na_garantia)
                                  / count(*) FILTER (WHERE ficou_na_garantia IS NOT NULL), 1) END
                                FROM garantia),
      'garantia_acionada', (SELECT CASE WHEN count(*) = 0 THEN NULL
                             ELSE ROUND(100.0 * count(*) FILTER (WHERE reposicao_acionada)
                               / count(*), 1) END FROM garantia),
      'contratacoes', (SELECT count(*) FROM garantia),
      'garantias_concluidas', (SELECT count(*) FROM garantia WHERE garantia_vencida),
      'avaliacao_gestor_90', (SELECT ROUND(avg(gestor_media_90), 2) FROM garantia),
      'acuracia_do_parecer', (SELECT ROUND(avg(acuracia_do_parecer), 2) FROM garantia),
      'satisfacao_cliente', (SELECT ROUND(avg(satisfacao_cliente), 1) FROM fechadas
                              WHERE satisfacao_cliente IS NOT NULL),
      'indice_de_qualidade', (SELECT ROUND(avg(
          ((CASE WHEN ficou_na_garantia THEN 100 ELSE 0 END)
           + COALESCE(gestor_media_90 / 5 * 100, 0)
           + COALESCE(satisfacao_cliente * 10, 0))
          / NULLIF(1 + (gestor_media_90 IS NOT NULL)::int + (satisfacao_cliente IS NOT NULL)::int, 0)
        ), 0) FROM garantia WHERE ficou_na_garantia IS NOT NULL),
      'feedback_dado', (SELECT CASE WHEN count(*) = 0 THEN NULL
                         ELSE ROUND(100.0 * count(*) FILTER (WHERE feedback_dado_em IS NOT NULL)
                           / count(*), 1) END FROM avaliados),
      'checkins_feitos', (SELECT CASE WHEN COALESCE(sum(checkins_devidos), 0) = 0 THEN NULL
                           ELSE ROUND(100.0 * sum(LEAST(checkins_feitos, checkins_devidos))
                             / sum(checkins_devidos), 1) END FROM garantia),
      'cliente_em_3_dias', (SELECT CASE WHEN count(*) FILTER (WHERE data_devolutiva IS NOT NULL) = 0
                             THEN NULL
                             ELSE ROUND(100.0 * count(*) FILTER (WHERE dias_resposta_cliente <= 3)
                               / count(*) FILTER (WHERE data_devolutiva IS NOT NULL), 1) END FROM cand),
      'nps_cliente', (SELECT CASE WHEN count(*) = 0 THEN NULL
                       ELSE ROUND(100.0 * (count(*) FILTER (WHERE nota_recomendacao_cliente >= 9)
                         - count(*) FILTER (WHERE nota_recomendacao_cliente <= 6)) / count(*), 0) END
                       FROM fechadas WHERE nota_recomendacao_cliente IS NOT NULL),
      'nps_candidato', (SELECT CASE WHEN count(*) = 0 THEN NULL
                         ELSE ROUND(100.0 * (count(*) FILTER (WHERE nps_candidato >= 9)
                           - count(*) FILTER (WHERE nps_candidato <= 6)) / count(*), 0) END
                         FROM cand WHERE nps_candidato IS NOT NULL)
    ),
    'meses', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'mes', mes, 'abertas', abertas, 'fechadas', fechadas) ORDER BY mes), '[]'::jsonb)
        FROM (
          SELECT to_char(m.mes, 'YYYY-MM') AS mes,
            (SELECT count(*) FROM talentos.vagas v
              WHERE date_trunc('month', v.data_abertura) = m.mes) AS abertas,
            (SELECT count(*) FROM talentos.vagas v
              WHERE date_trunc('month', v.data_fechamento) = m.mes) AS fechadas
          FROM generate_series(date_trunc('month', _de), date_trunc('month', _ate), interval '1 month') m(mes)
        ) t),
    'fontes', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'fonte', fonte, 'captados', captados, 'contratados', contratados,
          'aprovados', aprovados) ORDER BY captados DESC), '[]'::jsonb)
        FROM (
          SELECT COALESCE(c.fonte, 'Sem fonte') AS fonte,
            count(*) AS captados,
            count(*) FILTER (WHERE c.data_inicio IS NOT NULL) AS contratados,
            count(*) FILTER (WHERE c.aprovado_tres_pilares) AS aprovados
          FROM cand c GROUP BY COALESCE(c.fonte, 'Sem fonte')
        ) t),
    'origens', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'origem', origem, 'vagas', vagas, 'ticket_medio', ticket_medio) ORDER BY vagas DESC), '[]'::jsonb)
        FROM (
          SELECT COALESCE(a.origem_comercial::text, 'nao_informada') AS origem,
            count(*) AS vagas,
            ROUND(avg(a.ticket), 2) AS ticket_medio
          FROM abertas a GROUP BY COALESCE(a.origem_comercial::text, 'nao_informada')
        ) t),
    'equipe', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'consultora_id', consultora_id, 'consultora', consultora,
          'fechadas', fechadas, 'pontos', pontos, 'carteira_pontos', carteira_pontos,
          'sla', sla, 'atrasadas', atrasadas) ORDER BY consultora), '[]'::jsonb)
        FROM (
          SELECT c.id AS consultora_id, c.nome AS consultora,
            (SELECT count(*) FROM fechadas f WHERE f.consultora_id = c.id) AS fechadas,
            (SELECT COALESCE(sum(f.pontos), 0) FROM fechadas f WHERE f.consultora_id = c.id) AS pontos,
            (SELECT COALESCE(sum(v.pontos), 0) FROM talentos.vw_vagas v
              WHERE v.consultora_id = c.id
                AND v.status IN ('briefing','aberta','em_avaliacao','finalistas_enviados','em_proposta')
            ) AS carteira_pontos,
            (SELECT CASE WHEN count(*) = 0 THEN NULL
               ELSE ROUND(100.0 * count(*) FILTER (WHERE e.sla_liquido_cumprido) / count(*), 0) END
               FROM enviadas e WHERE e.consultora_id = c.id) AS sla,
            (SELECT count(*) FROM talentos.vw_vagas v
              WHERE v.consultora_id = c.id AND v.semaforo = 'vermelho') AS atrasadas
          FROM talentos.consultoras c WHERE c.ativa
        ) t),
    'atrasadas', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'id', id, 'codigo', codigo, 'cargo', cargo, 'cliente', cliente_nome,
          'consultora', consultora_nome, 'dias', dias_em_aberto,
          'prazo', prazo, 'status', status) ORDER BY (dias_em_aberto - prazo) DESC), '[]'::jsonb)
        FROM (
          SELECT v.id, v.codigo, v.cargo, v.cliente_nome, v.consultora_nome,
            v.dias_em_aberto, v.status,
            CASE WHEN v.data_primeiro_envio IS NOT NULL
              THEN talentos.meta_time_to_fill(v.complexidade)
              ELSE v.prazo_efetivo END AS prazo
          FROM talentos.vw_vagas v WHERE v.semaforo = 'vermelho'
        ) t)
  );
$$;

COMMENT ON FUNCTION talentos.painel(date, date) IS
  'Painel da operacao em uma chamada: vagas, prazo e SLA, funil consolidado, conversao e reprovacao por pilar, financeiro, qualidade e garantia, serie mensal, fontes, origens, equipe e vagas em atraso. Qualidade e garantia leem 12 meses moveis a partir de _ate, como o metodo manda; o resto respeita o periodo. SECURITY INVOKER: so ve o que a RLS de quem chama deixa ver.';

ALTER TABLE talentos.familias_cargo   ENABLE ROW LEVEL SECURITY;
ALTER TABLE talentos.consultoras      ENABLE ROW LEVEL SECURITY;
ALTER TABLE talentos.listas           ENABLE ROW LEVEL SECURITY;
ALTER TABLE talentos.parametros       ENABLE ROW LEVEL SECURITY;
ALTER TABLE talentos.projetos         ENABLE ROW LEVEL SECURITY;
ALTER TABLE talentos.vagas            ENABLE ROW LEVEL SECURITY;
ALTER TABLE talentos.candidatos       ENABLE ROW LEVEL SECURITY;
ALTER TABLE talentos.pareceres        ENABLE ROW LEVEL SECURITY;
ALTER TABLE talentos.pos_contratacao  ENABLE ROW LEVEL SECURITY;
ALTER TABLE talentos.checkins         ENABLE ROW LEVEL SECURITY;
ALTER TABLE talentos.scorecards       ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS talentos_familias_read ON talentos.familias_cargo;
CREATE POLICY talentos_familias_read ON talentos.familias_cargo FOR SELECT TO authenticated
  USING (talentos.is_staff());
DROP POLICY IF EXISTS talentos_familias_write ON talentos.familias_cargo;
CREATE POLICY talentos_familias_write ON talentos.familias_cargo FOR ALL TO authenticated
  USING (talentos.is_admin()) WITH CHECK (talentos.is_admin());

DROP POLICY IF EXISTS talentos_consultoras_read ON talentos.consultoras;
CREATE POLICY talentos_consultoras_read ON talentos.consultoras FOR SELECT TO authenticated
  USING (talentos.is_staff());
DROP POLICY IF EXISTS talentos_consultoras_write ON talentos.consultoras;
CREATE POLICY talentos_consultoras_write ON talentos.consultoras FOR ALL TO authenticated
  USING (talentos.is_admin()) WITH CHECK (talentos.is_admin());

DROP POLICY IF EXISTS talentos_listas_read ON talentos.listas;
CREATE POLICY talentos_listas_read ON talentos.listas FOR SELECT TO authenticated
  USING (talentos.is_staff());
DROP POLICY IF EXISTS talentos_listas_write ON talentos.listas;
CREATE POLICY talentos_listas_write ON talentos.listas FOR ALL TO authenticated
  USING (talentos.is_admin()) WITH CHECK (talentos.is_admin());

DROP POLICY IF EXISTS talentos_parametros_read ON talentos.parametros;
CREATE POLICY talentos_parametros_read ON talentos.parametros FOR SELECT TO authenticated
  USING (talentos.is_staff());
DROP POLICY IF EXISTS talentos_parametros_write ON talentos.parametros;
CREATE POLICY talentos_parametros_write ON talentos.parametros FOR ALL TO authenticated
  USING (talentos.is_admin()) WITH CHECK (talentos.is_admin());

DROP POLICY IF EXISTS talentos_projetos_read ON talentos.projetos;
CREATE POLICY talentos_projetos_read ON talentos.projetos FOR SELECT TO authenticated
  USING (talentos.is_staff());
DROP POLICY IF EXISTS talentos_projetos_escreve ON talentos.projetos;
CREATE POLICY talentos_projetos_escreve ON talentos.projetos FOR INSERT TO authenticated
  WITH CHECK (talentos.is_staff());
DROP POLICY IF EXISTS talentos_projetos_atualiza ON talentos.projetos;
CREATE POLICY talentos_projetos_atualiza ON talentos.projetos FOR UPDATE TO authenticated
  USING (talentos.is_staff()) WITH CHECK (talentos.is_staff());
DROP POLICY IF EXISTS talentos_projetos_apaga ON talentos.projetos;
CREATE POLICY talentos_projetos_apaga ON talentos.projetos FOR DELETE TO authenticated
  USING (talentos.is_admin());

DROP POLICY IF EXISTS talentos_vagas_read ON talentos.vagas;
CREATE POLICY talentos_vagas_read ON talentos.vagas FOR SELECT TO authenticated
  USING (talentos.is_staff());
DROP POLICY IF EXISTS talentos_vagas_escreve ON talentos.vagas;
CREATE POLICY talentos_vagas_escreve ON talentos.vagas FOR INSERT TO authenticated
  WITH CHECK (talentos.is_staff());
DROP POLICY IF EXISTS talentos_vagas_atualiza ON talentos.vagas;
CREATE POLICY talentos_vagas_atualiza ON talentos.vagas FOR UPDATE TO authenticated
  USING (talentos.is_staff()) WITH CHECK (talentos.is_staff());
DROP POLICY IF EXISTS talentos_vagas_apaga ON talentos.vagas;
CREATE POLICY talentos_vagas_apaga ON talentos.vagas FOR DELETE TO authenticated
  USING (talentos.is_admin());

DROP POLICY IF EXISTS talentos_candidatos_read ON talentos.candidatos;
CREATE POLICY talentos_candidatos_read ON talentos.candidatos FOR SELECT TO authenticated
  USING (talentos.is_staff());
DROP POLICY IF EXISTS talentos_candidatos_escreve ON talentos.candidatos;
CREATE POLICY talentos_candidatos_escreve ON talentos.candidatos FOR INSERT TO authenticated
  WITH CHECK (talentos.is_staff());
DROP POLICY IF EXISTS talentos_candidatos_atualiza ON talentos.candidatos;
CREATE POLICY talentos_candidatos_atualiza ON talentos.candidatos FOR UPDATE TO authenticated
  USING (talentos.is_staff()) WITH CHECK (talentos.is_staff());
DROP POLICY IF EXISTS talentos_candidatos_apaga ON talentos.candidatos;
CREATE POLICY talentos_candidatos_apaga ON talentos.candidatos FOR DELETE TO authenticated
  USING (talentos.is_admin());

DROP POLICY IF EXISTS talentos_pareceres_read ON talentos.pareceres;
CREATE POLICY talentos_pareceres_read ON talentos.pareceres FOR SELECT TO authenticated
  USING (talentos.is_staff());
DROP POLICY IF EXISTS talentos_pareceres_escreve ON talentos.pareceres;
CREATE POLICY talentos_pareceres_escreve ON talentos.pareceres FOR INSERT TO authenticated
  WITH CHECK (talentos.is_staff());
DROP POLICY IF EXISTS talentos_pareceres_atualiza ON talentos.pareceres;
CREATE POLICY talentos_pareceres_atualiza ON talentos.pareceres FOR UPDATE TO authenticated
  USING (talentos.is_staff()) WITH CHECK (talentos.is_staff());
DROP POLICY IF EXISTS talentos_pareceres_apaga ON talentos.pareceres;
CREATE POLICY talentos_pareceres_apaga ON talentos.pareceres FOR DELETE TO authenticated
  USING (talentos.is_admin());

DROP POLICY IF EXISTS talentos_pos_read ON talentos.pos_contratacao;
CREATE POLICY talentos_pos_read ON talentos.pos_contratacao FOR SELECT TO authenticated
  USING (talentos.is_staff());
DROP POLICY IF EXISTS talentos_pos_escreve ON talentos.pos_contratacao;
CREATE POLICY talentos_pos_escreve ON talentos.pos_contratacao FOR INSERT TO authenticated
  WITH CHECK (talentos.is_staff());
DROP POLICY IF EXISTS talentos_pos_atualiza ON talentos.pos_contratacao;
CREATE POLICY talentos_pos_atualiza ON talentos.pos_contratacao FOR UPDATE TO authenticated
  USING (talentos.is_staff()) WITH CHECK (talentos.is_staff());
DROP POLICY IF EXISTS talentos_pos_apaga ON talentos.pos_contratacao;
CREATE POLICY talentos_pos_apaga ON talentos.pos_contratacao FOR DELETE TO authenticated
  USING (talentos.is_admin());

DROP POLICY IF EXISTS talentos_checkins_read ON talentos.checkins;
CREATE POLICY talentos_checkins_read ON talentos.checkins FOR SELECT TO authenticated
  USING (talentos.is_staff());
DROP POLICY IF EXISTS talentos_checkins_escreve ON talentos.checkins;
CREATE POLICY talentos_checkins_escreve ON talentos.checkins FOR INSERT TO authenticated
  WITH CHECK (talentos.is_staff());
DROP POLICY IF EXISTS talentos_checkins_atualiza ON talentos.checkins;
CREATE POLICY talentos_checkins_atualiza ON talentos.checkins FOR UPDATE TO authenticated
  USING (talentos.is_staff()) WITH CHECK (talentos.is_staff());
DROP POLICY IF EXISTS talentos_checkins_apaga ON talentos.checkins;
CREATE POLICY talentos_checkins_apaga ON talentos.checkins FOR DELETE TO authenticated
  USING (talentos.is_admin());

DROP POLICY IF EXISTS talentos_scorecards_read ON talentos.scorecards;
CREATE POLICY talentos_scorecards_read ON talentos.scorecards FOR SELECT TO authenticated
  USING (talentos.is_staff());
DROP POLICY IF EXISTS talentos_scorecards_escreve ON talentos.scorecards;
CREATE POLICY talentos_scorecards_escreve ON talentos.scorecards FOR INSERT TO authenticated
  WITH CHECK (talentos.is_admin());
DROP POLICY IF EXISTS talentos_scorecards_atualiza ON talentos.scorecards;
CREATE POLICY talentos_scorecards_atualiza ON talentos.scorecards FOR UPDATE TO authenticated
  USING (talentos.is_admin()) WITH CHECK (talentos.is_admin());
DROP POLICY IF EXISTS talentos_scorecards_apaga ON talentos.scorecards;
CREATE POLICY talentos_scorecards_apaga ON talentos.scorecards FOR DELETE TO authenticated
  USING (talentos.is_admin());

INSERT INTO talentos.familias_cargo
  (slug, nome, peso_comportamental, peso_fit_cultural, peso_tecnica, ordem)
VALUES
  ('operacional_administrativo', 'Operacional e administrativo', 35, 35, 30, 1),
  ('comercial', 'Comercial', 40, 30, 30, 2),
  ('tecnica_especialista', 'Técnica e especialista', 25, 25, 50, 3),
  ('lideranca_gestao', 'Liderança e gestão', 40, 35, 25, 4),
  ('estrategica', 'Estratégica', 35, 45, 20, 5)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO talentos.listas (tipo, valor, ordem) VALUES
  ('fonte', 'Banco próprio', 1),
  ('fonte', 'LinkedIn', 2),
  ('fonte', 'Portal de vagas', 3),
  ('fonte', 'Indicação', 4),
  ('fonte', 'Tráfego pago', 5),
  ('fonte', 'Hunting', 6),
  ('fonte', 'Instagram', 7),
  ('fonte', 'Grupos de WhatsApp', 8),
  ('motivo_reprovacao', 'Perfil técnico abaixo', 1),
  ('motivo_reprovacao', 'Perfil comportamental', 2),
  ('motivo_reprovacao', 'Fit cultural', 3),
  ('motivo_reprovacao', 'Salário acima da faixa', 4),
  ('motivo_reprovacao', 'Localização ou modelo de trabalho', 5),
  ('motivo_reprovacao', 'Disponibilidade', 6),
  ('motivo_reprovacao', 'Desistiu', 7),
  ('motivo_reprovacao', 'Aceitou outra proposta', 8),
  ('motivo_reprovacao', 'Sem retorno', 9),
  ('motivo_recusa', 'Salário', 1),
  ('motivo_recusa', 'Contraproposta', 2),
  ('motivo_recusa', 'Outra oferta', 3),
  ('motivo_recusa', 'Modelo de trabalho', 4),
  ('motivo_recusa', 'Localização', 5),
  ('motivo_recusa', 'Desistiu', 6),
  ('motivo_desligamento', 'Pediu demissão', 1),
  ('motivo_desligamento', 'Desempenho', 2),
  ('motivo_desligamento', 'Comportamento', 3),
  ('motivo_desligamento', 'Vaga mudou', 4),
  ('motivo_desligamento', 'Cliente reestruturou', 5),
  ('tipo_de_reclamacao', 'Prazo', 1),
  ('tipo_de_reclamacao', 'Perfil', 2),
  ('tipo_de_reclamacao', 'Comunicação', 3),
  ('tipo_de_reclamacao', 'Cobrança', 4)
ON CONFLICT (tipo, valor) DO NOTHING;

INSERT INTO talentos.parametros (chave, valor, descricao) VALUES
  ('metas.vagas_fechadas_por_consultora', '4'::jsonb,
   'Vagas fechadas por consultora por mês, conforme o plano de comissionamento.'),
  ('metas.vagas_prospectadas_por_consultora', '4'::jsonb,
   'Vagas prospectadas por consultora por mês.'),
  ('metas.carteira_ativa_em_pontos', '{"minimo": 6, "maximo": 10}'::jsonb,
   'Carteira ativa saudável em pontos ponderados. Acima do máximo o atraso é de capacidade, não de desempenho.'),
  ('metas.cenarios_do_plano', '[8, 15, 25]'::jsonb,
   'Cenários de vagas fechadas por mês do plano de negócio.'),
  ('metas.prazo_ate_finalistas', '{"simples": 15, "complexa": 30, "estrategica": 30}'::jsonb,
   'Compromisso contratual de dias até o primeiro envio, por complexidade.'),
  ('metas.time_to_fill', '{"simples": 30, "complexa": 45, "estrategica": 60}'::jsonb,
   'Mediana alvo de dias entre a abertura e o início do contratado.'),
  ('metas.ticket_minimo', '4000'::jsonb,
   'Piso do ticket da vaga, em reais.'),
  ('pipeline.probabilidades',
   '{"briefing": 0.1, "aberta": 0.2, "em_avaliacao": 0.4, "finalistas_enviados": 0.7, "em_proposta": 0.9}'::jsonb,
   'Probabilidade de fechar em 30 dias por status. Passam a vir do histórico próprio depois de 3 meses.'),
  ('scorecard.pesos',
   '{"fechadas": 15, "sla": 15, "prospectadas": 5, "shortlist": 10, "rodadas": 5, "garantia": 10, "gestor": 10, "satisfacao": 10, "feedback_nps": 10, "processo": 10}'::jsonb,
   'Pesos do scorecard mensal. Mudança de régua só vale para o trimestre seguinte.'),
  ('scorecard.faixas',
   '{"referencia": 85, "esperado": 70, "atencao": 55}'::jsonb,
   'Pisos das faixas da nota de 0 a 100.')
ON CONFLICT (chave) DO NOTHING;
