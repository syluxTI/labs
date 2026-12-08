export interface Roteiro {
  id: string;
  numero: number;
  titulo: string;
  quando: string;
  corpo: string;
}

export const ROTEIROS: Roteiro[] = [
  {
    id: "briefing",
    numero: 1,
    titulo: "Reunião de briefing",
    quando: "30 minutos · etapa 1 · com o cliente",
    corpo: `1. Contexto (5 min): o que mudou na empresa para abrir a vaga? É vaga nova ou reposição? Se reposição, o que aconteceu com quem saiu?
2. O cargo (7 min): as três entregas dos primeiros 90 dias; a quem reporta; com quem trabalha; ferramentas e sistemas.
3. Requisitos (3 min): o que é eliminatório (registro, formação, experiência mínima, deslocamento, horário) e o que é só desejável.
4. Comportamento e cultura (8 min): como é quem dá certo aqui? Como se decide? Qual é o ritmo? O que você não tolera? Por que as pessoas saíram antes?
5. Condições (4 min): fixo, variável, benefícios, CLT ou PJ, horário, local, home office, sábados.
6. Processo BRL (3 min): 3 pilares, 2 a 3 finalistas em 15 ou 30 dias, garantia de reposição, investimento e pagamento em duas parcelas, e o que precisamos do cliente: devolutiva em até 3 dias.
7. Fechamento: próximos passos e data da resposta. Preferência sensível citada pelo cliente: registrar como preferência e dizer que não entra no filtro.

Saída: relatório de abertura em até 2 dias úteis, com a ficha de proposta de valor preenchida.`,
  },
  {
    id: "anuncio",
    numero: 2,
    titulo: "Anúncio de vaga",
    quando:
      "etapa 3 · título sem siglas, salário sempre que autorizado, até 250 palavras, sem referência a gênero, idade, filhos, religião ou aparência",
    corpo: `[CARGO] · [EMPRESA ou segmento e cidade] · [CLT ou PJ] · [presencial, híbrido ou home office]

A [EMPRESA] [o que faz em uma frase; tamanho; momento, por exemplo: dobra de tamanho a cada ano e quer tirar os sócios da operação de venda].

O desafio: [a entrega principal em uma frase, por exemplo: transformar os leads do tráfego pago em agendamentos e vendas].

O que você vai fazer
- [entrega 1]
- [entrega 2]
- [entrega 3]

O que precisa ter
- [requisito eliminatório 1]
- [requisito eliminatório 2]
- Diferencial: [desejável]

O que a empresa oferece
- [fixo de R$ X mais comissão, ou faixa autorizada]
- [benefícios]
- [horário, local e modelo de trabalho]
- [crescimento: treinamento, plano de carreira, expansão prevista]

Como funciona a seleção: conduzida pela BRL Talentos em três etapas (triagem, entrevista e testes, entrevista com a empresa), com devolutiva para todos os candidatos. Prazo previsto: [X] dias.

Candidate-se por [link ou WhatsApp]. Vaga aberta a todas as pessoas: selecionamos por competência, comportamento e fit cultural.`,
  },
  {
    id: "abordagem",
    numero: 3,
    titulo: "Abordagem ativa no LinkedIn e no WhatsApp",
    quando: "etapa 3 · resposta ao candidato em 24 horas",
    corpo: `Mensagem 1 (até 3 linhas)
Oi, [NOME]. Sou [CONSULTORA], da BRL Talentos. Estou selecionando [CARGO] para [EMPRESA ou segmento, cidade] e [gancho do perfil: vi que você liderou o comercial da X]. [Fixo de R$ X mais comissão, CLT, presencial em Águas Claras.] Faz sentido conversarmos 15 minutos esta semana?

Follow-up 1 (2 dias depois)
Oi, [NOME], passando para deixar a vaga visível: [uma frase do desafio]. Se não for o momento, me diz e não insisto.

Follow-up 2 (5 dias depois, encerramento)
Vou seguir com o processo, [NOME]. Se mudar de ideia ou conhecer alguém com esse perfil, meu contato fica aqui. Obrigada!

Se perguntar quanto paga
A faixa é de R$ [X] a R$ [Y], conforme experiência; detalho na conversa.

Se disser que não tem interesse
Entendo e agradeço. Conhece alguém com esse perfil? Posso manter seu contato no nosso banco para vagas futuras?`,
  },
  {
    id: "triagem",
    numero: 4,
    titulo: "Triagem por WhatsApp ou ligação",
    quando: "5 a 10 minutos · etapa 3 · registrar resultado e motivo no mesmo dia",
    corpo: `Abertura
Oi, [NOME], aqui é [CONSULTORA], da BRL Talentos, sobre a vaga de [CARGO]. Tem 5 minutos agora?

Perguntas eliminatórias
1. Quando você poderia começar? Tem aviso prévio a cumprir?
2. A vaga é [presencial em LOCAL, das H às H, com sábados alternados]. Funciona para você?
3. Qual é a sua pretensão? A faixa da vaga é [R$ X a Y].
4. [Registro ou formação exigida]: você tem?
5. [Experiência mínima]: me dá um exemplo rápido do que você fez?
6. Você está em outros processos agora? Em que etapa?

Como funciona
Avaliamos em três pilares: comportamental, fit cultural e técnica. As etapas são entrevista comigo, testes com a psicóloga e entrevista com a empresa; o prazo é de [15 ou 30] dias e você recebe devolutiva em todas as etapas.

Consentimento
Posso guardar seus dados para esta vaga e, se você autorizar, para vagas futuras? [registrar sim ou não]

Encerramento
Próximo passo: [entrevista em DATA e HORA por LINK]. Qualquer mudança, me avise por aqui.`,
  },
  {
    id: "entrevista",
    numero: 5,
    titulo: "Entrevista com a consultora",
    quando:
      "45 a 60 minutos · etapa 4 · duas evidências por pilar, nota de 1 a 5, registradas no mesmo dia",
    corpo: `Abertura (5 min): quem é a BRL Talentos, como funciona a avaliação, a proposta de valor da vaga em três frases e o tempo combinado.

Trajetória (5 min): me conte sua trajetória em três minutos, começando pelo emprego atual.

Comportamental (20 min): duas perguntas STAR por competência do briefing.
- Orientação a resultado: conte uma meta que você não ia bater e o que fez. Qual resultado em número você mais se orgulha e como chegou nele?
- Comunicação: uma situação em que precisou convencer alguém que discordava de você.
- Organização e disciplina: como você organiza a semana? Um prazo que ficou apertado e como terminou.
- Proatividade e autonomia: algo que você mudou no trabalho sem ninguém pedir.
- Resiliência: uma recusa ou um erro recente e o que você fez no dia seguinte.
- Relacionamento: um conflito com colega ou cliente e como resolveu.
- Liderança: como você desenvolveu alguém do time? Como conduziu um desligamento?
- Aprofundar sempre: o que exatamente você fez? Qual foi o resultado em número? O que faria diferente?

Fit cultural (10 min): uma pergunta situacional por valor real da empresa: aqui [as decisões são rápidas e o dono está perto da operação]; conte uma situação em que você viveu algo parecido. Motivadores: por que sair de onde está? O que busca? O que te faria sair de novo em seis meses? Checagem das condições: sábados, home office, horário, deslocamento.

Técnica (10 min): caso curto por família de cargo. Comercial: role-play de 5 minutos com objeção de preço. Administrativo e financeiro: como você faria [rotina da vaga], mais um exercício prático. Técnica e especialista: perguntas de domínio e conferência do registro. Liderança: seus primeiros 90 dias nesta vaga.

Fechamento (5 min): dúvidas do candidato, próximos passos com datas, devolutiva garantida em até 2 dias úteis após cada etapa, consentimento para o banco de talentos.

Perguntas proibidas: estado civil, filhos ou planos de ter, religião, idade, saúde, orientação, opinião política.`,
  },
  {
    id: "testes",
    numero: 6,
    titulo: "Convite aos testes",
    quando: "etapa 4 · 48 horas para responder",
    corpo: `[NOME], obrigada pela conversa. O próximo passo são os testes comportamentais aplicados pela psicóloga [NOME]: levam cerca de [40] minutos e não têm resposta certa ou errada. Link: [LINK]. Pode responder até [DATA]. Qualquer dúvida, me chame por aqui.`,
  },
  {
    id: "envio",
    numero: 7,
    titulo: "Envio de finalistas ao cliente",
    quando: "etapa 5 · 1º envio dentro do prazo acordado · devolutiva em até 3 dias",
    corpo: `Envio
[CLIENTE], segue a [1ª] rodada de finalistas para [CARGO]: [NOME 1], [NOME 2] e [NOME 3]. Os três passaram nos três pilares; os pareceres estão anexos, com nota por pilar, evidências e os pontos para você validar na entrevista. Sugiro entrevistas em [DATA] ou [DATA]; os candidatos estão disponíveis em [HORÁRIOS]. Peço sua devolutiva em até 3 dias, porque bons candidatos recebem outras propostas nesse prazo. Se algo no perfil precisar de ajuste, me diga e recalibramos.

Follow-up no dia 3
[CLIENTE], conseguiu olhar os pareceres? Se preferir, agendo as entrevistas por você.

Follow-up no dia 5
Para não perder os finalistas, preciso de um retorno até [DATA]. Posso marcar 15 minutos para alinharmos?

Se o cliente reprova todos
O que faltou em cada um? Qual deles chegou mais perto e por quê? Mudou algo na vaga desde o briefing? [registrar o motivo de cada devolutiva, ajustar o briefing e abrir a nova rodada]`,
  },
  {
    id: "preparacao",
    numero: 8,
    titulo: "Preparação do candidato para a entrevista com o cliente",
    quando: "etapa 5 · confirmação na véspera reduz o no-show",
    corpo: `Convite
[NOME], boa notícia: a [EMPRESA] quer te entrevistar. Será [DATA, HORA, LOCAL ou LINK], com [NOME DO ENTREVISTADOR, cargo]. Três pontos que eles valorizam: [1], [2], [3]. Leve [documentos ou portfólio]. Me conta como foi assim que terminar?

Confirmação na véspera
[NOME], confirma a entrevista de amanhã às [HORA] em [LOCAL]? Se precisar remarcar, me avise hoje.

Depois da entrevista
Como foi? Quer seguir? Alguma dúvida que eu possa levar ao cliente?`,
  },
  {
    id: "proposta",
    numero: 9,
    titulo: "Proposta",
    quando:
      "etapa 6 · antes, alinhar valor e data com o cliente e pretensão, outras propostas e aviso prévio com o candidato",
    corpo: `Apresentação (ligação)
[NOME], a [EMPRESA] quer você para [CARGO]. A proposta é [fixo], [variável], [benefícios], [CLT ou PJ], início em [DATA]. Antes de responder, quero ouvir o que você achou.

Se o salário ficou abaixo
O que faria você aceitar? Levo ao cliente hoje, sem prometer o resultado.

Se houver contraproposta do empregador atual
O que mudou lá? Os motivos que fizeram você buscar outra vaga seguem valendo?

Se houver outra oferta
Compare desafio, liderança e crescimento, não só o fixo. Posso te ajudar a montar essa comparação.

Aceite
Confirmo por aqui: [CARGO], [valor], início em [DATA]. Documentos: [LISTA]. Vou te acompanhar toda semana até o primeiro dia.

Recusa: registrar o motivo da lista fechada no mesmo dia. Aceite: contato semanal até o início (meta de aceitou e não iniciou: até 5%).`,
  },
  {
    id: "devolutivas",
    numero: 10,
    titulo: "Devolutivas",
    quando:
      "até 2 dias úteis da decisão · um motivo objetivo ligado a um pilar, sem rótulo pessoal nem dado sensível, sem comparar com outro candidato pelo nome",
    corpo: `Reprovado na triagem (mensagem)
[NOME], obrigada por se candidatar a [CARGO]. Desta vez seguimos com perfis mais próximos de [requisito objetivo: experiência em X, disponibilidade Y]. Com sua autorização, mantenho seu currículo no nosso banco para vagas futuras. Posso? Sucesso!

Reprovado na avaliação (ligação de 5 minutos ou mensagem)
[NOME], obrigada pela conversa e pelos testes. Para esta vaga, a empresa precisa de [um ponto objetivo ligado ao pilar: mais experiência com venda consultiva por telefone]. Um ponto forte que registrei: [evidência]. Quero te considerar para [tipo de vaga] quando surgir, se você topar ficar no banco.

Não escolhido entre os finalistas
[NOME], você foi até a última etapa e a empresa escolheu outro perfil por [motivo objetivo: experiência prévia no segmento]. Seu parecer foi forte em [pilar]; já estou de olho em [outra vaga] para você.

Depois da devolutiva: registrar a data do feedback e pedir o NPS.`,
  },
  {
    id: "nps",
    numero: 11,
    titulo: "NPS e indicação",
    quando: "candidato após a devolutiva ou a contratação · cliente no fechamento e aos 90 dias",
    corpo: `Candidato
De 0 a 10, quanto você recomendaria o processo da BRL Talentos a um amigo? Uma frase do porquê ajuda muito.

Cliente
De 0 a 10, quanto você recomendaria a BRL Talentos a outro empresário? O que faríamos melhor?

Indicação (cliente promotor)
Conhece outro empresário que precisa contratar bem? Posso falar com ele em seu nome?`,
  },
  {
    id: "checkins",
    numero: 12,
    titulo: "Check-ins de 30, 60 e 90 dias",
    quando: "garantia · registrar na pós-contratação no mesmo dia",
    corpo: `Com o gestor (15 minutos)
1. Como foram as entregas dos primeiros [30] dias?
2. De 1 a 5, como avalia comportamento, fit cultural e técnica? Um exemplo de cada.
3. Há algum risco de saída, de um lado ou de outro?
4. O que a BRL pode fazer agora?
5. De 0 a 10, sua satisfação com a contratação.
Aos 90 dias: NPS e pedido de indicação.

Com o contratado (aos 30 dias, 10 minutos)
Como está? O que foi diferente do combinado? Algum risco? O que precisa de ajuda?`,
  },
];
