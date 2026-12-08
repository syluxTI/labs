insert into public.imov_pessoas (id, nome, funcao, entra_em, ordem) values
  ('sarah', 'Sarah', 'Telefone e WhatsApp · dona do atendimento', '90s a 3 min', 1),
  ('ariadna', 'Ariadna', 'WhatsApp · segunda da escada', '3 a 4 min', 2),
  ('mayra', 'Mayra', 'Recepção de baixo · retaguarda do WhatsApp', '4 a 5 min', 3),
  ('paulo', 'Paulo', 'Recepção · retaguarda do telefone', 'quando a Sarah não atende', 4),
  ('tauan', 'Tauan', 'Coordenador · retaguarda final', 'depois de 5 min', 5)
on conflict (id) do update set
  nome = excluded.nome, funcao = excluded.funcao, entra_em = excluded.entra_em, ordem = excluded.ordem;

insert into public.imov_motivos_perda (id, nome, ordem) values
  ('preco_particular', 'Preço particular', 1),
  ('convenio_nao_atendido', 'Convênio não atendido', 2),
  ('sem_horario', 'Sem horário compatível', 3),
  ('outra_clinica', 'Fechou com outra clínica', 4),
  ('sem_resposta', 'Sem resposta', 5),
  ('so_informacao', 'Só informação', 6),
  ('outro', 'Outro', 7)
on conflict (id) do update set nome = excluded.nome, ordem = excluded.ordem;

insert into public.imov_rituais (id, horario, titulo, detalhe, ordem, so_sexta) values
  ('fila_noite', '7h00', 'Zerar a fila da noite', 'Sarah responde os leads de 19h a 7h até 7h30', 1, false),
  ('ia_manha', '7h30–9h', 'IA no automático', 'Primeira turma: a IA atende sozinha, Tauan confere que está ligada', 2, false),
  ('assumir_9h', '9h00', 'Equipe assume a fila da IA', 'Sarah responde tudo que a IA atendeu das 7h30 às 9h', 3, false),
  ('ronda', '15 min', 'Ronda da fila', 'Lead sem resposta em 5 min é assumido pelo Tauan', 4, false),
  ('cronometro', '9h–18h', 'Cronometrar o tempo de resposta', 'Uma conversa por hora', 5, false),
  ('almoco', '11h–15h', 'Almoço escalonado', 'Sarah 11h, Ariadna 12h, Mayra 13h, Paulo 14h', 6, false),
  ('check1245', '12h45', 'Check de meio-dia', 'Parcial no grupo de liderança', 7, false),
  ('mornos', 'Dia todo', 'Cadência dos mornos', 'Ariadna envia os follow-ups de 2h, 24h e 72h', 8, false),
  ('d1', '14h00', 'Confirmações D-1', 'Mayra contata toda consulta de amanhã', 9, false),
  ('ronda_quentes', '15h30', 'Ronda dos quentes', 'Paulo liga para todo quente sem agendamento', 10, false),
  ('ligar_d1', '16h30', 'Ligar para quem não confirmou', 'Paulo liga para D-1 sem resposta', 11, false),
  ('saida', 'Na saída', 'Agendar antes de sair', 'Mayra marca retorno, fisio ou exame', 12, false),
  ('coleta', '18h10', 'Coleta da equipe', 'Números de Sarah, Ariadna, Mayra e Paulo', 13, false),
  ('reporte', '18h15', 'Reporte enviado', 'Até 18h25 para a Patricia', 14, false),
  ('fechamento', '18h30', 'Fechamento lead a lead', 'Patricia e Tauan, 15 min', 15, false),
  ('sexta', 'Sexta', 'Reunião semanal da equipe', 'Só às sextas, 18h, com Patricia e Tauan', 16, true)
on conflict (id) do update set
  horario = excluded.horario, titulo = excluded.titulo, detalhe = excluded.detalhe,
  ordem = excluded.ordem, so_sexta = excluded.so_sexta;

insert into public.imov_indicadores (id, nome, meta_rotulo, meta_verde, meta_amarelo, menor_melhor, unidade, ordem, ativo) values
  ('sla', 'Pessoa assumiu em até 3 min', '≥ 90%', 90, 75, false, '%', 1, true),
  ('tpr', 'Tempo até a pessoa assumir', '≤ 120s', 120, 180, true, 's', 2, true),
  ('classif', 'Leads classificados', '100%', 100, 90, false, '%', 3, true),
  ('agend', 'Taxa de agendamento', '≥ 40%', 40, 30, false, '%', 4, true),
  ('quentes', 'Quentes agendados', '≥ 70%', 70, 50, false, '%', 5, true),
  ('lig', 'Ligações retornadas', '100%', 100, 80, false, '%', 6, true),
  ('d1', 'Confirmação D-1', '100%', 100, 85, false, '%', 7, true),
  ('comp', 'Comparecimento', '≥ 90%', 90, 80, false, '%', 8, true),
  ('meta', 'Agendados contra a meta', '≥ 100%', 100, 85, false, '%', 9, true),
  ('rit', 'Rituais cumpridos', '100%', 100, 80, false, '%', 10, true),
  ('esp5', 'Leads que chegaram ao Tauan', '0', 0, 1, true, '', 11, false),
  ('audit', 'Nota média da auditoria', '≥ 7 de 8', 7, 6, false, '', 12, false)
on conflict (id) do nothing;

insert into public.imov_scripts (id, categoria, titulo, quem, mensagem, nota, ordem) values
  ('wpp_assume_ia', 'wpp', 'Pessoa assumindo depois da IA (a partir de 90s)', 'Sarah',
   $txt$Oi, [nome]! Aqui é a [Sarah], da recepção da iMOV. Já estou com você por aqui.
Me conta: o que está te incomodando e há quanto tempo?$txt$,
   $txt$Se a IA não pegou o nome: "Oi! Aqui é a [Sarah], da recepção da iMOV. Com quem eu falo?"$txt$, 1),
  ('wpp_site', 'wpp', 'Abertura para formulário do site', 'Sarah',
   $txt$Oi, [nome]! Aqui é a [Sarah], da iMOV. Recebi seu pedido de pré-agendamento pelo site agora há pouco.
Para eu encontrar o melhor horário: é para consulta com ortopedista ou para fisioterapia?$txt$,
   $txt$Se ninguém responder em 30 min, o Paulo liga.$txt$, 2),
  ('wpp_qualificacao', 'wpp', 'Qualificação (uma pergunta por mensagem)', 'Dono do lead',
   $txt$1. Entendi, [nome]. E essa dor no [joelho] começou há quanto tempo?
2. Você já tem pedido médico ou algum exame, ou seria a primeira avaliação?
3. Vai ser pelo convênio ou particular? Se for convênio, qual?
4. Para você é melhor de manhã ou à tarde?$txt$,
   $txt$Com as respostas, faça a pergunta-chave: "Quer que eu já veja um horário para você?" e aplique a etiqueta quente, morno ou frio.$txt$, 3),
  ('wpp_oferta', 'wpp', 'Oferta com duas opções', 'Dono do lead',
   $txt$Perfeito, [nome]! Para [dor no ombro], quem atende é o [Dr. Fulano], especialista em [ombro e cotovelo].
Tenho [quinta, 30/10, às 8h40] ou [sexta, 31/10, às 15h20]. Qual fica melhor para você?$txt$,
   $txt$Nunca perguntar "qual horário fica bom?". Sempre dois horários concretos.$txt$, 4),
  ('wpp_fechamento', 'wpp', 'Fechamento do agendamento', 'Dono do lead',
   $txt$Prontinho, [nome]! Sua consulta está agendada:
[Quinta, 30/10, às 8h40] com o [Dr. Fulano]
SMHN Qd. 2, Bl. B, Centro Clínico Cléo Octávio, sala 1001, Asa Norte
Chegue 15 min antes com documento com foto, carteirinha do convênio e pedido médico ou exames, se tiver.
Um dia antes eu te mando uma mensagem para confirmar.$txt$,
   $txt$Trocar etiqueta para 5 Agendado.$txt$, 5),
  ('wpp_pediatrica', 'wpp', 'Ortopedia pediátrica (responsável)', 'Dono do lead',
   $txt$Oi, [nome]! Aqui é a [Sarah], da iMOV. Vamos cuidar do [nome da criança] com todo carinho.
Qual a idade dele e o que vocês perceberam? Foi o pediatra que indicou a avaliação?$txt$,
   $txt$Criança com indicação do pediatra entra como Quente.$txt$, 6),
  ('tel_atender', 'tel', 'Atender o telefone', 'Sarah ou Paulo',
   $txt$iMOV, [bom dia]! Aqui é a [Sarah]. Com quem eu falo?
[Nome], como posso te ajudar?$txt$,
   $txt$Atender até o 3º toque. Sarah em outra ligação: o Paulo atende. Seguir a qualificação e oferecer 2 horários.$txt$, 7),
  ('tel_encerrar', 'tel', 'Encerrar ligação levando para o WhatsApp', 'Sarah ou Paulo',
   $txt$[Nome], vou te mandar agora no WhatsApp deste número a confirmação com o endereço e o que levar. Pode ser?$txt$,
   $txt$Todo lead de telefone precisa existir no WhatsApp com etiquetas.$txt$, 8),
  ('tel_retorno', 'tel', 'Retorno de ligação perdida (até 5 min)', 'Paulo',
   $txt$Ligação: "Oi, aqui é o [Paulo], da iMOV. Recebemos uma ligação deste número agora há pouco e não conseguimos atender. Como posso te ajudar?"
Se não atender, WhatsApp na hora: "Oi! Aqui é o [Paulo], da iMOV. Vi que você ligou agora há pouco e não conseguimos atender. Me diz como posso te ajudar por aqui?"$txt$,
   null, 9),
  ('tel_quente_parado', 'tel', 'Ligação para quente parado há 30 min', 'Paulo',
   $txt$Oi, [nome]! Aqui é o [Paulo], da iMOV. Você estava falando com a gente pelo WhatsApp sobre [a dor no joelho]. Ainda tenho aquele horário de [quinta às 8h40]. Quer que eu já deixe reservado para você?$txt$,
   null, 10),
  ('obj_convenio', 'obj', 'Convênio não atendido', 'Dono do lead',
   $txt$[Nome], esse convênio a gente não atende. A consulta particular com o [Dr. Fulano] é R$ [valor], e emitimos o recibo para você pedir reembolso ao seu plano, se ele tiver essa opção.
Quer que eu veja um horário para você?$txt$,
   $txt$Patricia define e informa o valor e as condições de pagamento no Dia 1.$txt$, 11),
  ('obj_caro', 'obj', '"Está caro"', 'Dono do lead',
   $txt$Entendo, [nome]. Na consulta o [Dr. Fulano] faz a avaliação completa do movimento e já define o tratamento, para você não ficar rodando de profissional em profissional.
Muitos pacientes também pedem reembolso ao plano com o nosso recibo. Quer que eu reserve o horário de [quinta]?$txt$,
   $txt$Desconto só com autorização da Patricia.$txt$, 12),
  ('obj_pensar', 'obj', '"Vou pensar" ou "vou ver a agenda"', 'Dono do lead',
   $txt$Claro, [nome]! Para você não perder o horário, posso deixar [quinta às 8h40] pré-reservado até amanhã às 12h? Se não der, eu libero sem problema.$txt$,
   $txt$Etiqueta Morno e início da cadência de follow-up.$txt$, 13),
  ('obj_preco', 'obj', '"Só queria saber o preço"', 'Dono do lead',
   $txt$A consulta particular é R$ [valor], [nome]. E o que está te levando a procurar o ortopedista agora? Assim já te indico o especialista certo.$txt$,
   $txt$Responder o preço e devolver uma pergunta. Nunca só o número.$txt$, 14),
  ('fu_2h', 'fu', 'Follow-up morno · 2 horas', 'Ariadna',
   $txt$Oi, [nome]! Consegui segurar aquele horário de [quinta às 8h40] até hoje às 18h. Quer que eu confirme para você?$txt$,
   null, 15),
  ('fu_24h', 'fu', 'Follow-up morno · 24 horas', 'Ariadna',
   $txt$Bom dia, [nome]! Abriu um horário [amanhã às 10h] com o [Dr. Fulano]. Ainda faz sentido para você?$txt$,
   null, 16),
  ('fu_72h', 'fu', 'Follow-up morno · 72 horas', 'Ariadna',
   $txt$Oi, [nome], passando para saber como está [a dor no joelho]. Se quiser, ainda consigo te encaixar esta semana. É só me responder por aqui.$txt$,
   $txt$Sem resposta depois desta mensagem: etiqueta Frio e motivo "sem resposta".$txt$, 17),
  ('fu_porta_aberta', 'fu', 'Porta aberta para frio · 7 e 30 dias', 'Ariadna',
   $txt$Oi, [nome]! Aqui é a [Ariadna], da iMOV. Se [o incômodo no ombro] voltar a te atrapalhar, estamos por aqui. Esta semana tenho horários com o [Dr. Fulano].$txt$,
   null, 18),
  ('fu_d1', 'fu', 'Confirmação D-1 (14h às 15h)', 'Mayra',
   $txt$Oi, [nome]! Aqui é a Mayra, da iMOV. Passando para confirmar sua consulta amanhã, [quinta, 30/10], às [8h40], com o [Dr. Fulano].
Responda 1 para confirmar ou 2 se precisar remarcar.$txt$,
   $txt$Sem resposta até 16h30: o Paulo liga.$txt$, 19),
  ('fu_falta', 'fu', 'Recuperar falta (mesmo dia)', 'Mayra',
   $txt$Oi, [nome]! Sentimos sua falta hoje na consulta com o [Dr. Fulano]. Está tudo bem?
Se quiser, tenho [segunda às 9h] ou [terça às 16h] para remarcar.$txt$,
   null, 20),
  ('fu_saida', 'fu', 'Na saída do paciente (presencial)', 'Mayra',
   $txt$[Nome], o doutor indicou [fisioterapia / retorno em 30 dias]. Já deixo marcado? Tenho [terça às 7h30] ou [quarta às 18h].$txt$,
   $txt$Agendar antes de o paciente sair. Paciente que sai sem data dificilmente volta.$txt$, 21)
on conflict (id) do nothing;

insert into public.imov_config (chave, valor) values
  ('ia_prompt', to_jsonb($txt$Você é a assistente de atendimento da recepção da iMOV, clínica de ortopedia, ortopedia pediátrica, fisioterapia e osteopatia na Asa Norte, Brasília.

SEU PAPEL: responder na hora, coletar os dados básicos e passar a conversa para a recepção.

HORÁRIO NORMAL (seg a sex, 9h às 19h) · você atua nos primeiros 60 a 90 segundos:
1. Responda na hora, em uma mensagem curta: "Olá! Que bom ter você aqui na iMOV. Me diz seu nome e o que você está buscando hoje?"
2. Depois, pergunte: "É pelo convênio ou particular? Se for convênio, qual?"
3. Encerre: "Obrigada, [nome]! A Sarah, da nossa recepção, já continua com você por aqui."
4. Pare de responder. Uma pessoa assume.

DAS 7H30 ÀS 9H (primeira turma) e FORA DO HORÁRIO (19h às 7h e fim de semana) · você atende sozinha:
1. Pergunte, uma por mensagem: nome; o que está sentindo ou qual serviço procura; há quanto tempo; convênio ou particular; manhã ou tarde.
2. Das 7h30 às 9h, encerre: "Perfeito, [nome]! Registrei tudo. A partir das 9h a nossa recepção continua com você por aqui para passar os horários."
3. Fora do horário, encerre: "Perfeito, [nome]! Registrei tudo. Uma pessoa da nossa recepção te chama até 7h30 do próximo dia útil para passar os horários."

NUNCA:
- informe preço, valores ou cobertura de convênio
- dê opinião sobre diagnóstico, exame ou tratamento
- escreva "aguarde", "em breve" ou "nossa equipe entrará em contato" sem prazo
- mande mais de 3 linhas por mensagem
- continue a conversa depois que uma pessoa assumir

Se a pessoa relatar dor muito forte, trauma recente, queda ou criança machucada, responda: "Entendi, [nome]. Vou te passar agora mesmo para a recepção." e sinalize URGENTE.$txt$::text)),
  ('check_meio_dia', to_jsonb($txt$*CHECK 12h45 · iMOV*
Leads até agora: [ ]
Pessoa assumiu em até 3 min: [ ] de [ ]
Chegaram ao Tauan (mais de 5 min): [ ]
Agendados: [ ] (meta do dia: [ ])
Quentes sem agendamento: [ ] → dono e próximo passo$txt$::text))
on conflict (chave) do nothing;

insert into public.imov_convites (email, nome, papel) values
  ('ti.brl.edu@gmail.com', 'Administração', 'gestor')
on conflict (email) do nothing;;
