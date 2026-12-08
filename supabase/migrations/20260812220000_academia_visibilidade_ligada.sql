-- Academia do Gestor — liga o switch global de visibilidade.
--
-- A linha nasceu DESLIGADA na 20260812140003, com o comentário "ligar quando a
-- UI estiver pronta". Ela está: trilha, boas-vindas, diagnóstico, avaliações e
-- materiais rodando ponta a ponta.
--
-- O sintoma de deixar desligada é enganoso, e apareceu na prática: liberar a
-- Academia para um cliente na aba "Liberar acesso" funcionava (entitlement
-- ativo, matrícula ativa, `has_access` true) e MESMO ASSIM o card não aparecia
-- em /produtos. Em `SelectProduct.tsx` o card só renderiza com
-- `showAcademia = isStaff || vis("academia")` — com o switch desligado, o
-- cliente liberado não via nem o card bloqueado. Quem liberou não tinha como
-- descobrir o porquê pela tela.
--
-- Ligar NÃO expõe o produto a quem não foi liberado: a disponibilidade continua
-- sendo `vis("academia") && (isStaff || hasProduct("academia"))`. O entitlement
-- segue mandando. O switch é o corta-fogo global, não o controle de acesso.
--
-- Note que os demais produtos (maestro, core, atlas, salus, match) NÃO têm
-- linha nesta tabela e caem no default `true` de `useProductVisibility`. Depois
-- desta migração a Academia se comporta como eles; o corta-fogo continua
-- disponível em Hub → Configurações, agora como ação deliberada em vez de
-- estado inicial.
UPDATE shared.product_visibility
   SET is_enabled = true,
       updated_at = now()
 WHERE product_name = 'academia'
   AND is_enabled = false;

-- Idempotente também para um ambiente onde a linha nunca foi criada.
INSERT INTO shared.product_visibility (product_name, is_enabled)
VALUES ('academia', true)
ON CONFLICT (product_name) DO NOTHING;
