-- core.diagnostico_pool nasceu sem GRANT nenhum.
--
-- A tabela veio em 20260813140000 com RLS ligada e policy de staff, mas sem os
-- GRANTs de tabela. RLS filtra LINHAS; o GRANT decide se o papel pode tocar na
-- tabela — sem ele o PostgREST devolve permission denied antes de a policy ser
-- consultada. O schema `core` não tem ALTER DEFAULT PRIVILEGES, então cada
-- tabela precisa dos seus: o baseline concede explicitamente para
-- `core.cs_pool` (SELECT/INSERT/DELETE/UPDATE a authenticated e service_role) e
-- a irmã dela ficou sem.
--
-- POR QUE PASSOU DESPERCEBIDO: a RPC de disponibilidade é SECURITY DEFINER e
-- funções nascem com EXECUTE para PUBLIC, então
-- `compute_diagnostico_pool_availability` lê a tabela como o dono e devolve os
-- horários normalmente. A tela do cliente enche de slots. A falha só aparece no
-- passo seguinte, quando `core-book-devolutiva` chama countDiagnosticoHosts()
-- com o client de service_role, o SELECT é negado e o helper faz `throw` — o
-- cliente escolhe um horário e o agendamento estoura no fim.
--
-- Ou seja: o sintoma não é "não aparece horário", é "aparece horário e não
-- deixa marcar", que é o modo mais caro de descobrir isso.
--
-- Mesmos privilégios do core.cs_pool, nem mais nem menos: as duas listas são
-- lidas pelas edge functions (service_role) e administradas pelo staff no
-- painel da Equipe (authenticated, filtrado pela policy is_internal_staff).

GRANT SELECT, INSERT, DELETE, UPDATE ON TABLE core.diagnostico_pool TO authenticated;
GRANT SELECT, INSERT, DELETE, UPDATE ON TABLE core.diagnostico_pool TO service_role;
