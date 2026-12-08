const PrivacyPolicy = () => {
  return (
    <div className="min-h-screen bg-background text-foreground py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-3xl font-bold mb-8">Politica de Privacidade</h1>
        <p className="text-muted-foreground mb-4">Ultima atualizacao: 5 de marco de 2026</p>

        <section className="space-y-6 text-sm leading-relaxed">
          <div>
            <h2 className="text-xl font-semibold mb-2">1. Informacoes que coletamos</h2>
            <p>
              Coletamos informacoes que voce nos fornece diretamente, como nome, e-mail e dados
              da empresa ao criar uma conta. Tambem coletamos dados de uso do servico, como
              diagnosticos preenchidos e interacoes com a plataforma.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-semibold mb-2">2. Uso das informacoes</h2>
            <p>
              Utilizamos suas informacoes para fornecer, manter e melhorar nossos servicos,
              incluindo diagnosticos empresariais, agendamento de consultorias e comunicacao
              entre consultores e clientes.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-semibold mb-2">3. Integracao com Google Calendar</h2>
            <p>
              Nosso aplicativo utiliza a API do Google Calendar para permitir que consultores
              criem eventos de consultoria com links do Google Meet. Ao conectar sua conta Google,
              solicitamos acesso ao escopo <code className="bg-muted px-1 rounded">calendar.events</code>,
              que permite criar e gerenciar eventos no seu Google Calendar.
            </p>
            <p className="mt-2"><strong>Dados acessados:</strong></p>
            <ul className="list-disc ml-6 mt-1 space-y-1">
              <li>Identificador do calendario principal (e-mail) para direcionar a criacao de eventos;</li>
              <li>Criacao de eventos de consultoria com data, horario, descricao e link do Google Meet.</li>
            </ul>
            <p className="mt-2"><strong>Dados armazenados:</strong></p>
            <ul className="list-disc ml-6 mt-1 space-y-1">
              <li>Token de atualizacao (refresh token) do OAuth 2.0, utilizado exclusivamente para criar eventos em nome do consultor;</li>
              <li>Identificador do calendario (e-mail) para direcionar os eventos ao calendario correto.</li>
            </ul>
            <p className="mt-2"><strong>Dados nao acessados:</strong></p>
            <ul className="list-disc ml-6 mt-1 space-y-1">
              <li>Nao lemos, listamos ou modificamos eventos existentes no seu calendario;</li>
              <li>Nao acessamos contatos, e-mails ou qualquer outro dado da sua conta Google.</li>
            </ul>
            <p className="mt-2">
              Voce pode revogar o acesso a qualquer momento nas configuracoes da plataforma ou
              diretamente na sua{" "}
              <a
                href="https://myaccount.google.com/permissions"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline"
              >
                conta Google
              </a>.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-semibold mb-2">4. Conformidade com a Politica de Dados de Usuario dos Servicos de API do Google</h2>
            <p>
              O uso de informacoes recebidas das APIs do Google pelo BRL Vanguard esta em
              conformidade com a{" "}
              <a
                href="https://developers.google.com/terms/api-services-user-data-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline"
              >
                Politica de Dados de Usuario dos Servicos de API do Google
              </a>
              , incluindo os requisitos de Uso Limitado.
            </p>
            <p className="mt-2">
              <strong>Divulgacao de Uso Limitado:</strong> O BRL Vanguard acessa, utiliza,
              armazena e transfere para qualquer outro aplicativo informacoes recebidas das
              APIs do Google em conformidade com a Politica de Dados de Usuario dos Servicos
              de API do Google, incluindo os requisitos de Uso Limitado. Especificamente:
            </p>
            <ul className="list-disc ml-6 mt-2 space-y-1">
              <li>Utilizamos os dados do Google Calendar exclusivamente para criar eventos de sessoes de consultoria conforme solicitado pelo usuario;</li>
              <li>Nao transferimos dados do Google para terceiros, exceto conforme necessario para fornecer ou melhorar os recursos voltados ao usuario, para cumprir leis aplicaveis ou como parte de uma fusao, aquisicao ou venda de ativos com consentimento previo;</li>
              <li>Nao utilizamos dados do Google para veicular anuncios, incluindo retargeting, publicidade personalizada ou baseada em interesses;</li>
              <li>Nao permitimos que seres humanos leiam dados do Google, exceto com consentimento explicito do usuario, para fins de seguranca, para cumprir leis aplicaveis ou quando os dados forem agregados e anonimizados para operacoes internas.</li>
            </ul>
          </div>

          <div>
            <h2 className="text-xl font-semibold mb-2">5. Compartilhamento de dados</h2>
            <p>
              Nao vendemos, alugamos ou compartilhamos suas informacoes pessoais com terceiros,
              exceto quando necessario para fornecer nossos servicos (como integracoes autorizadas)
              ou quando exigido por lei.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-semibold mb-2">6. Seguranca</h2>
            <p>
              Implementamos medidas de seguranca tecnicas e organizacionais para proteger suas
              informacoes contra acesso nao autorizado, alteracao, divulgacao ou destruicao.
              Tokens de autenticacao sao armazenados de forma criptografada em nossa infraestrutura
              segura (Supabase) com controle de acesso baseado em funcoes (RBAC).
            </p>
          </div>

          <div>
            <h2 className="text-xl font-semibold mb-2">7. Seus direitos</h2>
            <p>
              Voce pode solicitar acesso, correcao ou exclusao dos seus dados pessoais a
              qualquer momento entrando em contato conosco. Conforme a LGPD, voce tem direito
              a portabilidade, anonimizacao e eliminacao dos dados.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-semibold mb-2">8. Contato</h2>
            <p>
              Para duvidas sobre esta politica, entre em contato pelo e-mail:{" "}
              <a href="mailto:ti.brl.edu@gmail.com" className="text-primary underline">
                ti.brl.edu@gmail.com
              </a>
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};

export default PrivacyPolicy;
