import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import {
  Cartao,
  Grade,
  MicroMeta,
  Pilula,
  Secao,
  Sobrancelha,
  Tabela,
  TituloDaPagina,
  type ColunaDaTabela,
} from "@/components/talentos/ds";
import { ROTEIROS, type Roteiro } from "@/data/talentos/roteiros";
import {
  PONTOS_DE_CONTATO,
  PRINCIPIOS_DE_MARCA,
  PROPOSTA_DE_VALOR,
} from "@/data/talentos/experiencia";

export default function TalentosRoteiros() {
  const [copiado, setCopiado] = useState<string | null>(null);

  const copiar = async (roteiro: Roteiro) => {
    try {
      await navigator.clipboard.writeText(roteiro.corpo);
      setCopiado(roteiro.id);
      setTimeout(() => setCopiado(null), 2000);
    } catch {
      toast.error("Não foi possível copiar. Selecione o texto e copie manualmente.");
    }
  };

  const colunasDaProposta: ColunaDaTabela<(typeof PROPOSTA_DE_VALOR)[number]>[] = [
    {
      chave: "pergunta",
      titulo: "Pergunta",
      larguraMinima: "240px",
      render: (l) => <span className="font-medium">{l.pergunta}</span>,
    },
    {
      chave: "briefing",
      titulo: "O que levantar no briefing",
      larguraMinima: "280px",
      render: (l) => <span className="text-[var(--tal-ink-2)]">{l.briefing}</span>,
    },
    {
      chave: "onde",
      titulo: "Onde aparece",
      larguraMinima: "200px",
      render: (l) => <span>{l.onde}</span>,
    },
  ];

  const colunasDeContato: ColunaDaTabela<(typeof PONTOS_DE_CONTATO)[number]>[] = [
    {
      chave: "momento",
      titulo: "Momento",
      render: (l) => <span className="font-medium">{l.momento}</span>,
    },
    {
      chave: "canal",
      titulo: "Canal",
      larguraMinima: "200px",
      render: (l) => <span className="text-[var(--tal-ink-2)]">{l.canal}</span>,
    },
    {
      chave: "roteiro",
      titulo: "Roteiro",
      render: (l) => <Pilula>Roteiro {l.roteiro}</Pilula>,
    },
    {
      chave: "prazo",
      titulo: "Prazo",
      larguraMinima: "200px",
      render: (l) => <span>{l.prazo}</span>,
    },
    {
      chave: "indicador",
      titulo: "Indicador que mede",
      larguraMinima: "220px",
      render: (l) => <span className="text-[var(--tal-ink-2)]">{l.indicador}</span>,
    },
  ];

  return (
    <div className="space-y-8">
      <div>
        <Sobrancelha>Employer branding e roteiros</Sobrancelha>
        <TituloDaPagina className="mt-1">
          Duas marcas em cada vaga: a BRL Talentos como recrutadora e a marca empregadora do
          cliente
        </TituloDaPagina>
        <MicroMeta className="mt-1 max-w-[82ch]">
          O candidato julga a BRL pela resposta, pelo respeito e pelo feedback; a marca do cliente é
          traduzida na vaga a partir do briefing. Os roteiros padronizam cada contato para que as
          duas digam a mesma coisa no anúncio, na abordagem, na entrevista, na proposta e na
          devolutiva.
        </MicroMeta>
      </div>

      <Secao titulo="Princípios">
        <Grade colunas={3}>
          {PRINCIPIOS_DE_MARCA.map((principio) => (
            <Cartao key={principio.titulo}>
              <h3 className="text-[0.875rem] font-semibold">{principio.titulo}</h3>
              <p className="mt-1.5 text-[0.8125rem] text-[var(--tal-ink-2)]">{principio.texto}</p>
            </Cartao>
          ))}
        </Grade>
      </Secao>

      <Secao
        titulo="Proposta de valor da vaga em cinco perguntas"
        descricao="Preenchida no briefing e reaproveitada em todos os textos da vaga."
      >
        <Tabela
          rotuloAcessivel="Proposta de valor da vaga em cinco perguntas"
          colunas={colunasDaProposta}
          linhas={PROPOSTA_DE_VALOR}
          chaveDaLinha={(l) => l.pergunta}
        />
      </Secao>

      <Secao
        titulo="Pontos de contato e padrão de experiência"
        descricao="Cada momento tem canal, roteiro, prazo e o indicador que o mede."
      >
        <Tabela
          rotuloAcessivel="Pontos de contato com prazo e indicador"
          colunas={colunasDeContato}
          linhas={PONTOS_DE_CONTATO}
          chaveDaLinha={(l) => l.momento}
        />
      </Secao>

      <Secao
        titulo="Roteiros, por etapa do funil"
        descricao="Colchetes marcam o que muda a cada vaga: [NOME], [CARGO], [EMPRESA], [CONSULTORA]. Copie, preencha e mantenha o tom."
      >
        <div className="space-y-3">
          {ROTEIROS.map((roteiro) => (
            <Cartao key={roteiro.id} as="article">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-[0.9375rem] font-semibold">
                    Roteiro {roteiro.numero}. {roteiro.titulo}
                  </h3>
                  <MicroMeta className="mt-0.5">{roteiro.quando}</MicroMeta>
                </div>
                <button
                  type="button"
                  onClick={() => copiar(roteiro)}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[var(--tal-pill-line)] px-3.5 text-[0.75rem] font-medium hover:bg-black/[0.04]"
                >
                  {copiado === roteiro.id ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiado === roteiro.id ? "Copiado" : "Copiar"}
                </button>
              </div>
              <pre className="mt-3 overflow-auto whitespace-pre-wrap break-words rounded-[var(--tal-radius-inner)] bg-[var(--tal-canvas)] p-3 text-[0.8125rem] leading-relaxed">
                {roteiro.corpo}
              </pre>
            </Cartao>
          ))}
        </div>
      </Secao>
    </div>
  );
}
