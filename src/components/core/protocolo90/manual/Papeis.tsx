import { Cartao, Iniciais } from "@/components/core/cliente/ds";
import {
  AGENDA_DA_COORDENACAO,
  CHECKLIST_AUDITORIA,
  DECIDE_SOZINHO,
  ESCADA,
  LEVA_PARA_GESTAO,
  MATRIZ_RACI,
  PAINEIS_DE_PESSOAS,
  PAPEIS_RACI,
  RESPONDE_PELAS_METAS,
  RESPONSABILIDADES_DA_COORDENACAO,
  texto,
  type Nomes,
  type Raci,
} from "@/lib/core/protocolo90/modelo";
import { cn } from "@/lib/utils";
import { CabecalhoDaAba, Chamada, Eyebrow, Tabela, Td, Th } from "../basicos";

const COR_RACI: Record<Raci, string> = {
  E: "text-core-brand-ink",
  R: "text-core-danger",
  A: "text-foreground",
  I: "text-muted-foreground",
};

function Lista({ itens, nomes }: { itens: string[]; nomes: Nomes }) {
  return (
    <ul className="grid gap-1.5 pl-4 text-[13px] leading-relaxed marker:text-core-brand-ink">
      {itens.map((i) => (
        <li key={i} className="list-disc">{texto(i, nomes)}</li>
      ))}
    </ul>
  );
}

export function Papeis({ nomes }: { nomes: Nomes }) {
  return (
    <div className="space-y-8">
      <CabecalhoDaAba eyebrow="Responsabilidades" titulo="Uma escada de atendimento: cada um sabe quando entra">
        A IA abre toda conversa. Depois, cada pessoa tem um tempo certo para entrar se a anterior não respondeu. Ninguém espera alguém "ver" a mensagem: passou o tempo, o próximo da escada assume. {nomes.coord} coordena tudo e é a retaguarda final.
        {!nomes.temEquipe ? <span className="mt-2 block text-[13px]">Cadastre a equipe em Configurar para ver os nomes de cada degrau aqui.</span> : null}
      </CabecalhoDaAba>

      <Tabela rotulo="Escada de atendimento" minWidth={640}>
        <thead>
          <tr>
            <Th>Quem</Th>
            <Th>Canal</Th>
            <Th>Quando entra</Th>
            <Th>O que faz</Th>
          </tr>
        </thead>
        <tbody>
          {ESCADA.map((e) => (
            <tr key={e.quem}>
              <Td className="font-semibold">{texto(e.quem, nomes)}</Td>
              <Td>{e.canal}</Td>
              <Td mono>{texto(e.quando, nomes)}</Td>
              <Td className="text-muted-foreground">{texto(e.faz, nomes)}</Td>
            </tr>
          ))}
        </tbody>
      </Tabela>

      <div className="grid gap-3 md:grid-cols-2">
        {PAINEIS_DE_PESSOAS.map((p) => {
          const nome = texto(p.quem, nomes);
          return (
            <Cartao key={p.quem} className="space-y-3 p-4">
              <div className="flex items-center gap-3">
                <Iniciais nome={nome} />
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold leading-tight">{nome}</p>
                  <p className="text-xs text-muted-foreground">{texto(p.papel, nomes)}</p>
                </div>
              </div>
              <Lista itens={p.itens} nomes={nomes} />
            </Cartao>
          );
        })}
      </div>

      <Cartao className="space-y-4 border-core-brand p-5">
        <div>
          <Eyebrow>{nomes.coord} · coordenação</Eyebrow>
          <h3 className="mt-1 text-lg font-semibold">O que é responsabilidade de {nomes.coord}</h3>
        </div>
        <div className="grid gap-x-7 gap-y-4 md:grid-cols-2">
          {RESPONSABILIDADES_DA_COORDENACAO.map((g) => (
            <div key={g.titulo} className="space-y-1.5">
              <b className="text-[14px] font-semibold">{g.titulo}</b>
              <Lista itens={g.itens} nomes={nomes} />
            </div>
          ))}
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <Chamada><b className="font-semibold">Decide sozinho:</b> {DECIDE_SOZINHO}</Chamada>
          <Chamada tom="perigo"><b className="font-semibold">Leva para {nomes.gestor}:</b> {LEVA_PARA_GESTAO}</Chamada>
        </div>
        <p className="text-[14px]"><b className="font-semibold">Responde pelas metas:</b> {RESPONDE_PELAS_METAS}</p>
      </Cartao>

      <div className="space-y-3">
        <h3 className="text-lg font-semibold">Agenda de {nomes.coord}</h3>
        <Tabela rotulo="Agenda da coordenação" minWidth={480}>
          <thead>
            <tr>
              <Th>Horário</Th>
              <Th>O que faz</Th>
            </tr>
          </thead>
          <tbody>
            {AGENDA_DA_COORDENACAO.map((a) => (
              <tr key={a.hora}>
                <Td mono className="font-bold">{a.hora}</Td>
                <Td>{texto(a.faz, nomes)}</Td>
              </tr>
            ))}
          </tbody>
        </Tabela>
      </div>

      <div className="space-y-3">
        <div>
          <h3 className="text-lg font-semibold">Matriz de responsabilidade</h3>
          <p className="text-[13px] text-muted-foreground"><b className="font-semibold text-core-brand-ink">E</b> executa · <b className="font-semibold text-core-danger">R</b> responde pelo resultado · <b className="font-semibold">A</b> apoia · <b className="font-semibold">I</b> é informado</p>
        </div>
        <Tabela rotulo="Matriz de responsabilidade" minWidth={720}>
          <thead>
            <tr>
              <Th>Atividade</Th>
              {PAPEIS_RACI.map((p) => (
                <Th key={p.id} alinhar="center">{texto(p.rotulo, nomes)}</Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {MATRIZ_RACI.map((l) => (
              <tr key={l.atividade}>
                <Td>{l.atividade}</Td>
                {l.papeis.map((r, i) => (
                  <Td key={PAPEIS_RACI[i].id} alinhar="center" mono className={cn("font-bold", COR_RACI[r])}>{r}</Td>
                ))}
              </tr>
            ))}
          </tbody>
        </Tabela>
      </div>

      <Cartao className="space-y-3 p-5">
        <h3 className="text-lg font-semibold">Checklist de auditoria da conversa ({nomes.gestor})</h3>
        <ol className="grid gap-x-6 gap-y-1.5 pl-5 text-[13px] leading-relaxed marker:text-core-brand-ink sm:grid-cols-2">
          {CHECKLIST_AUDITORIA.map((item) => (
            <li key={item} className="list-decimal">{texto(item, nomes)}</li>
          ))}
        </ol>
        <p className="text-xs text-muted-foreground">Cada item vale 1 ponto. Meta: 7 de 8 em todas as conversas auditadas a partir do Dia 5.</p>
      </Cartao>
    </div>
  );
}
