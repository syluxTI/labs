const TermsOfService = () => {
  return (
    <div className="min-h-screen bg-background text-foreground py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-3xl font-bold mb-8">Termos de Uso</h1>
        <p className="text-muted-foreground mb-4">Ultima atualizacao: 5 de marco de 2026</p>

        <section className="space-y-6 text-sm leading-relaxed">
          <div>
            <h2 className="text-xl font-semibold mb-2">1. Aceitacao dos Termos</h2>
            <p>
              Ao acessar ou utilizar a plataforma BRL Vanguard ("Plataforma"), operada pela BRL Labs,
              voce concorda com estes Termos de Uso. Caso nao concorde, nao utilize a Plataforma.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-semibold mb-2">2. Descricao do Servico</h2>
            <p>
              O BRL Vanguard e uma plataforma SaaS de diagnostico de maturidade empresarial que oferece
              avaliacao em 5 pilares estrategicos, geracao de relatorios com inteligencia artificial,
              planejamento de acoes e consultoria especializada. O servico e destinado a empresas e seus
              representantes devidamente cadastrados.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-semibold mb-2">3. Cadastro e Conta</h2>
            <p>
              Para utilizar a Plataforma, voce deve criar uma conta fornecendo informacoes verdadeiras
              e completas. Voce e responsavel por manter a confidencialidade das suas credenciais de
              acesso e por todas as atividades realizadas com sua conta.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-semibold mb-2">4. Uso Adequado</h2>
            <p>Voce concorda em utilizar a Plataforma apenas para fins legitimos e de acordo com estes Termos. E proibido:</p>
            <ul className="list-disc ml-6 mt-2 space-y-1">
              <li>Utilizar a Plataforma para atividades ilegais ou nao autorizadas;</li>
              <li>Tentar acessar dados de outros usuarios sem autorizacao;</li>
              <li>Interferir no funcionamento da Plataforma ou de seus sistemas;</li>
              <li>Reproduzir, distribuir ou modificar o conteudo da Plataforma sem autorizacao.</li>
            </ul>
          </div>

          <div>
            <h2 className="text-xl font-semibold mb-2">5. Integracoes com Terceiros</h2>
            <p>
              A Plataforma pode oferecer integracoes com servicos de terceiros, como o Google Calendar,
              para facilitar o agendamento de sessoes de consultoria. Ao autorizar essas integracoes,
              voce concorda com os termos de uso e politicas de privacidade dos respectivos servicos.
              A BRL Labs acessa apenas os dados estritamente necessarios para o funcionamento da integracao
              e nao armazena informacoes alem do necessario.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-semibold mb-2">6. Propriedade Intelectual</h2>
            <p>
              Todo o conteudo da Plataforma, incluindo a metodologia de diagnostico, textos, graficos,
              logotipos, icones e software, e de propriedade da BRL Labs ou de seus licenciadores e esta
              protegido por leis de propriedade intelectual.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-semibold mb-2">7. Privacidade e Dados</h2>
            <p>
              O tratamento dos seus dados pessoais e regido pela nossa{" "}
              <a href="/privacy" className="text-primary underline">Politica de Privacidade</a>.
              Ao utilizar a Plataforma, voce concorda com a coleta e uso de dados conforme descrito
              na referida politica.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-semibold mb-2">8. Limitacao de Responsabilidade</h2>
            <p>
              A BRL Labs nao se responsabiliza por danos indiretos, incidentais ou consequenciais
              decorrentes do uso da Plataforma. O servico e fornecido "como esta" e "conforme disponivel",
              sem garantias de qualquer tipo, expressas ou implicitas.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-semibold mb-2">9. Modificacoes dos Termos</h2>
            <p>
              A BRL Labs reserva-se o direito de modificar estes Termos a qualquer momento. As alteracoes
              serao comunicadas pela Plataforma e entrarao em vigor na data de publicacao. O uso continuado
              da Plataforma apos as alteracoes implica aceitacao dos novos Termos.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-semibold mb-2">10. Contato</h2>
            <p>
              Para duvidas sobre estes Termos de Uso, entre em contato pelo e-mail:{" "}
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

export default TermsOfService;
