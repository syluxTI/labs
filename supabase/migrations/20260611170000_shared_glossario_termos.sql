-- shared.glossario_termos: glossário de termos técnicos/jargões por produto.
-- Exibido na UI do cliente via componentes GlossaryTerm/GlossaryText (um "?"
-- no canto superior-esquerdo da palavra abre um cartão com o significado).
-- Nasce no Vanguard, mas a tabela é filtrada por `produto` para reuso futuro
-- em Maestro/Core. Leitura: quem tem acesso ao produto (ou staff). CRUD: staff.

create table if not exists "shared"."glossario_termos" (
  "id"          uuid primary key default gen_random_uuid(),
  "produto"     public.product_name not null,
  "termo"       text not null,
  "definicao"   text not null,
  "categoria"   text,
  "created_at"  timestamptz not null default now(),
  "updated_at"  timestamptz not null default now(),
  unique ("produto", "termo")
);

alter table "shared"."glossario_termos" owner to "postgres";
comment on table "shared"."glossario_termos" is
  'Glossário de termos por produto exibido ao cliente (GlossaryTerm/GlossaryText).';

alter table "shared"."glossario_termos" enable row level security;

-- updated_at automático reaproveitando a função pública existente.
create trigger "set_updated_at_glossario_termos"
  before update on "shared"."glossario_termos"
  for each row execute function "public"."update_updated_at_column"();

-- Leitura: cliente com acesso ao produto OU staff interno.
create policy "glossario_termos: leitura por acesso ao produto"
  on "shared"."glossario_termos" for select to "authenticated"
  using (
    "public"."is_internal_staff"("auth"."uid"())
    or "shared"."has_product_access"("auth"."uid"(), "produto")
  );

-- CRUD: somente staff interno.
create policy "glossario_termos: staff insert"
  on "shared"."glossario_termos" for insert to "authenticated"
  with check ( "public"."is_internal_staff"("auth"."uid"()) );

create policy "glossario_termos: staff update"
  on "shared"."glossario_termos" for update to "authenticated"
  using ( "public"."is_internal_staff"("auth"."uid"()) )
  with check ( "public"."is_internal_staff"("auth"."uid"()) );

create policy "glossario_termos: staff delete"
  on "shared"."glossario_termos" for delete to "authenticated"
  using ( "public"."is_internal_staff"("auth"."uid"()) );

create index "glossario_termos_produto_idx"
  on "shared"."glossario_termos" ("produto");

grant all on table "shared"."glossario_termos" to "authenticated";
grant all on table "shared"."glossario_termos" to "service_role";

-- Seed inicial — termos do Vanguard (definições em linguagem simples).
insert into "shared"."glossario_termos" ("produto", "termo", "definicao", "categoria") values
  ('vanguard', 'KR', 'Resultado-Chave: um número que mostra se você está chegando onde queria.', 'gestao'),
  ('vanguard', 'OKR', 'Jeito de definir aonde você quer chegar (objetivo) e como saber se chegou (os números).', 'gestao'),
  ('vanguard', 'Pilar', 'Uma das 5 grandes áreas da empresa que o método olha: Vendas, Pessoas, Processos, Financeiro e Marketing.', 'conceitos'),
  ('vanguard', 'Insight 360º', 'Um raio-x completo da empresa, olhando todas as 5 áreas de uma vez.', 'conceitos'),
  ('vanguard', 'Maturidade', 'O quanto uma área da empresa já está organizada e bem feita.', 'conceitos'),
  ('vanguard', 'Sobrevivência', 'A fase mais inicial: tudo meio bagunçado, resolvendo no susto.', 'conceitos'),
  ('vanguard', 'Intuição', 'Fase em que as coisas funcionam "no feeling", sem regra escrita.', 'conceitos'),
  ('vanguard', 'Estruturação', 'Fase em que já existem regras e processos escritos e seguidos.', 'conceitos'),
  ('vanguard', 'Escala', 'Fase em que a empresa cresce de forma organizada e que se repete sozinha.', 'conceitos'),
  ('vanguard', 'Score', 'Uma nota que mostra o quão bem você está em cada área.', 'conceitos'),
  ('vanguard', 'Likert', 'Escala de resposta de 1 a 5 (de "discordo total" até "concordo total").', 'conceitos'),
  ('vanguard', 'Pareto', 'A regra do 80/20: poucas coisas (20%) causam a maior parte do resultado (80%).', 'conceitos'),
  ('vanguard', 'Gargalo', 'O ponto que mais trava ou atrasa — como a parte mais estreita de um funil.', 'conceitos'),
  ('vanguard', 'Índice de Prioridade', 'Conta que mostra qual área resolver primeiro (a mais urgente e importante).', 'conceitos'),
  ('vanguard', 'Evidência', 'Uma prova de verdade (documento, número) de que algo realmente acontece.', 'conceitos'),
  ('vanguard', 'Devolutiva', 'A reunião em que o consultor te mostra o resultado do diagnóstico.', 'metodologia'),
  ('vanguard', 'Onboarding', 'A fase de chegada: você conhece a plataforma e conta sobre sua empresa.', 'metodologia'),
  ('vanguard', 'Consultoria', 'Encontro com um consultor para te ajudar e tirar dúvidas.', 'metodologia'),
  ('vanguard', 'Monitoria', 'Encontro em grupo, toda semana, sobre um assunto importante.', 'metodologia'),
  ('vanguard', 'NPS', 'Pergunta de 0 a 10 que mede o quanto seus clientes te recomendariam.', 'metricas'),
  ('vanguard', 'Plano de Ação', 'A lista organizada do que fazer, quando e quem faz.', 'execucao'),
  ('vanguard', '5W2H', 'Roteiro de um plano: o quê, por quê, quando, quem, onde, como e quanto custa.', 'execucao'),
  ('vanguard', 'Cronograma', 'Calendário visual mostrando o que acontece em cada momento.', 'execucao'),
  ('vanguard', 'Onda', 'Um ciclo de 90 dias para colocar o plano em prática.', 'execucao'),
  ('vanguard', 'Faturamento', 'Todo o dinheiro que entra na empresa com as vendas.', 'metricas'),
  ('vanguard', 'Margem', 'Quanto sobra de lucro depois de pagar os custos.', 'metricas'),
  ('vanguard', 'Ticket Médio', 'O valor médio de cada venda.', 'metricas'),
  ('vanguard', 'Taxa de Conversão', 'De cada 100 interessados, quantos viram clientes de verdade.', 'metricas'),
  ('vanguard', 'Funil de Vendas', 'O caminho do cliente: de curioso até comprar.', 'vendas'),
  ('vanguard', 'Lead', 'Uma pessoa interessada que deixou o contato.', 'vendas'),
  ('vanguard', 'CAC', 'Quanto você gasta, em média, para conquistar um cliente novo.', 'metricas'),
  ('vanguard', 'LTV', 'Quanto um cliente gasta com você somando todo o tempo que ele fica.', 'metricas'),
  ('vanguard', 'CRM', 'Programa que organiza seus contatos e vendas.', 'vendas'),
  ('vanguard', 'Cross-sell', 'Vender um produto a mais, que combina com o que o cliente já leva.', 'vendas'),
  ('vanguard', 'Upsell', 'Vender uma versão melhor ou mais cara do que o cliente ia levar.', 'vendas'),
  ('vanguard', 'Recorrência', 'Vendas que se repetem sozinhas todo mês (tipo assinatura).', 'vendas'),
  ('vanguard', 'Proposta de Valor', 'O motivo pelo qual o cliente escolhe você e não o concorrente.', 'vendas'),
  ('vanguard', 'Playbook', 'Manual com o passo a passo de como fazer as coisas direito.', 'processos'),
  ('vanguard', 'Trilha', 'Um caminho de aprendizado com vários módulos e aulas.', 'aprendizado'),
  ('vanguard', 'Módulo', 'Um conjunto de aulas sobre o mesmo tema.', 'aprendizado'),
  ('vanguard', 'Compliance', 'Seguir as leis e as regras certinho.', 'compliance'),
  ('vanguard', 'LGPD', 'Lei que protege os dados pessoais das pessoas no Brasil.', 'compliance'),
  ('vanguard', 'Governança', 'Quem decide o quê e como as decisões são aprovadas na empresa.', 'gestao'),
  ('vanguard', 'RACI', 'Tabela que diz quem faz, quem aprova, quem opina e quem é avisado.', 'gestao'),
  ('vanguard', 'Líder de Pilar', 'A pessoa responsável por cuidar de uma área específica.', 'gestao')
on conflict ("produto", "termo") do nothing;
