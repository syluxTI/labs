import { useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Cartao,
  EstadoVazio,
  Grade,
  MicroMeta,
  Pilula,
  Secao,
  Sobrancelha,
  TituloDaPagina,
} from "@/components/talentos/ds";
import { Campo, GradeDeCampos } from "@/components/talentos/CampoDeFormulario";
import { SkeletonFields, SkeletonRows } from "@/components/shared/Skeletons";
import { useTalentosAcesso } from "@/hooks/talentos/useTalentosAcesso";
import {
  useConsultoras,
  useFamiliasCargo,
  useListas,
  useParametros,
  useSalvarConsultora,
  useSalvarFamilia,
  useSalvarItemDeLista,
  useSalvarParametro,
} from "@/hooks/talentos/useTalentosCadastros";
import { LISTAS_PADRAO, ROTULO_TIPO_DE_CONSULTORA, ROTULO_TIPO_DE_LISTA, type TipoDeLista, type TipoDeConsultora } from "@/data/talentos/listas";
import { formatarNumero } from "@/lib/talentos/formato";
import type {
  TalentosConsultora,
  TalentosFamiliaCargo,
} from "@/integrations/supabase/talentos-types";

const CLASSE_SELECT =
  "h-9 w-full rounded-md border border-[var(--tal-hairline)] bg-white px-3 text-[0.8125rem] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tal-warm)]";

function paraNumero(valor: string): number | null {
  if (valor.trim() === "") return null;
  const n = Number(valor.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function BlocoDeConsultoras({ podeEditar }: { podeEditar: boolean }) {
  const { data: consultoras, isLoading } = useConsultoras(false);
  const salvar = useSalvarConsultora();
  const [nova, setNova] = useState<Partial<TalentosConsultora>>({
    nome: "",
    tipo: "interna",
    meta_fechadas: 4,
    meta_prospectadas: 4,
  });

  if (isLoading) {
    return (
      <Cartao>
        <SkeletonRows rows={4} rowClassName="h-12" label="Carregando consultoras" />
      </Cartao>
    );
  }

  return (
    <div className="space-y-3">
      <Cartao>
        {(consultoras ?? []).length === 0 ? (
          <MicroMeta>
            Nenhuma consultora cadastrada. Parceiras e freelancers entram aqui mesmo sem conta na
            plataforma.
          </MicroMeta>
        ) : (
          <div className="space-y-2">
            {(consultoras ?? []).map((consultora) => (
              <div
                key={consultora.id}
                className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--tal-hairline)] pb-2 last:border-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-[0.8125rem] font-medium">{consultora.nome}</p>
                  <MicroMeta>
                    {ROTULO_TIPO_DE_CONSULTORA[consultora.tipo as TipoDeConsultora]}
                    {consultora.email ? ` · ${consultora.email}` : ""} · metas{" "}
                    {formatarNumero(consultora.meta_fechadas, 0)} fechadas /{" "}
                    {formatarNumero(consultora.meta_prospectadas, 0)} prospectadas
                  </MicroMeta>
                </div>
                <div className="flex items-center gap-2">
                  <Pilula tom={consultora.ativa ? "bom" : "neutro"}>
                    {consultora.ativa ? "ativa" : "inativa"}
                  </Pilula>
                  {podeEditar && (
                    <Switch
                      aria-label={`Ativar ${consultora.nome}`}
                      checked={consultora.ativa}
                      onCheckedChange={(v) =>
                        salvar.mutate({ id: consultora.id, ativa: v })
                      }
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Cartao>

      {podeEditar && (
        <Cartao>
          <Sobrancelha>Nova consultora</Sobrancelha>
          <GradeDeCampos colunas={3} className="mt-3">
            <Campo id="nova-nome" rotulo="Nome" obrigatorio>
              <Input
                id="nova-nome"
                value={nova.nome ?? ""}
                onChange={(e) => setNova((n) => ({ ...n, nome: e.target.value }))}
              />
            </Campo>
            <Campo id="nova-email" rotulo="E-mail">
              <Input
                id="nova-email"
                type="email"
                value={nova.email ?? ""}
                onChange={(e) => setNova((n) => ({ ...n, email: e.target.value || null }))}
              />
            </Campo>
            <Campo id="nova-tipo" rotulo="Tipo">
              <select
                id="nova-tipo"
                className={CLASSE_SELECT}
                value={nova.tipo ?? "interna"}
                onChange={(e) =>
                  setNova((n) => ({ ...n, tipo: e.target.value as TipoDeConsultora }))
                }
              >
                {Object.entries(ROTULO_TIPO_DE_CONSULTORA).map(([id, rotulo]) => (
                  <option key={id} value={id}>
                    {rotulo}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo id="nova-meta-fechadas" rotulo="Meta de vagas fechadas">
              <Input
                id="nova-meta-fechadas"
                type="number"
                min={0}
                step={0.5}
                value={nova.meta_fechadas ?? 4}
                onChange={(e) =>
                  setNova((n) => ({ ...n, meta_fechadas: paraNumero(e.target.value) ?? 4 }))
                }
              />
            </Campo>
            <Campo id="nova-meta-prospectadas" rotulo="Meta de prospecção">
              <Input
                id="nova-meta-prospectadas"
                type="number"
                min={0}
                step={0.5}
                value={nova.meta_prospectadas ?? 4}
                onChange={(e) =>
                  setNova((n) => ({ ...n, meta_prospectadas: paraNumero(e.target.value) ?? 4 }))
                }
              />
            </Campo>
          </GradeDeCampos>
          <div className="mt-3">
            <Button
              size="sm"
              disabled={!nova.nome?.trim() || salvar.isPending}
              onClick={async () => {
                await salvar.mutateAsync(nova);
                setNova({ nome: "", tipo: "interna", meta_fechadas: 4, meta_prospectadas: 4 });
              }}
            >
              {salvar.isPending ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="mr-1.5 h-3.5 w-3.5" />
              )}
              Adicionar consultora
            </Button>
          </div>
        </Cartao>
      )}
    </div>
  );
}

function BlocoDeFamilias({ podeEditar }: { podeEditar: boolean }) {
  const { data: familias, isLoading } = useFamiliasCargo(false);
  const salvar = useSalvarFamilia();
  const [rascunhos, setRascunhos] = useState<Record<string, Partial<TalentosFamiliaCargo>>>({});

  if (isLoading) {
    return (
      <Cartao>
        <SkeletonRows rows={5} rowClassName="h-12" label="Carregando famílias de cargo" />
      </Cartao>
    );
  }

  return (
    <Cartao>
      <div className="space-y-3">
        {(familias ?? []).map((familia) => {
          const rascunho = { ...familia, ...(rascunhos[familia.id] ?? {}) };
          const soma =
            rascunho.peso_comportamental + rascunho.peso_fit_cultural + rascunho.peso_tecnica;
          const alterado = Boolean(rascunhos[familia.id]);
          return (
            <div
              key={familia.id}
              className="border-b border-[var(--tal-hairline)] pb-3 last:border-0 last:pb-0"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[0.8125rem] font-medium">{familia.nome}</p>
                <Pilula tom={soma === 100 ? "bom" : "alerta"}>soma {soma}</Pilula>
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-4">
                {(
                  [
                    ["peso_comportamental", "Comportamental"],
                    ["peso_fit_cultural", "Fit cultural"],
                    ["peso_tecnica", "Técnica"],
                  ] as const
                ).map(([chave, rotulo]) => (
                  <Campo key={chave} id={`${familia.id}-${chave}`} rotulo={rotulo}>
                    <Input
                      id={`${familia.id}-${chave}`}
                      type="number"
                      min={0}
                      max={100}
                      disabled={!podeEditar}
                      value={rascunho[chave]}
                      onChange={(e) =>
                        setRascunhos((r) => ({
                          ...r,
                          [familia.id]: {
                            ...r[familia.id],
                            [chave]: paraNumero(e.target.value) ?? 0,
                          },
                        }))
                      }
                    />
                  </Campo>
                ))}
                {podeEditar && (
                  <div className="flex items-end">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!alterado || soma !== 100 || salvar.isPending}
                      onClick={async () => {
                        await salvar.mutateAsync({ id: familia.id, ...rascunhos[familia.id] });
                        setRascunhos((r) => {
                          const copia = { ...r };
                          delete copia[familia.id];
                          return copia;
                        });
                      }}
                    >
                      Salvar
                    </Button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <MicroMeta className="mt-3">
        Os três pesos precisam somar 100: é isso que mantém a nota final na escala de 1 a 5 e a
        aderência legível. Mudar um peso recalcula o histórico, porque a nota final nunca é
        gravada.
      </MicroMeta>
    </Cartao>
  );
}

function BlocoDeListas({ podeEditar }: { podeEditar: boolean }) {
  const { data: listas, isLoading } = useListas();
  const salvar = useSalvarItemDeLista();
  const [novos, setNovos] = useState<Record<string, string>>({});

  if (isLoading) {
    return (
      <Cartao>
        <SkeletonRows rows={5} rowClassName="h-10" label="Carregando listas fechadas" />
      </Cartao>
    );
  }

  const tipos = Object.keys(ROTULO_TIPO_DE_LISTA) as TipoDeLista[];

  return (
    <Grade colunas={2}>
      {tipos.map((tipo) => {
        const itens = (listas ?? []).filter((l) => l.tipo === tipo);
        return (
          <Cartao key={tipo}>
            <Sobrancelha>{ROTULO_TIPO_DE_LISTA[tipo]}</Sobrancelha>
            {itens.length === 0 ? (
              <MicroMeta className="mt-2">
                Vazia. O padrão do método é: {LISTAS_PADRAO[tipo].join(", ")}.
              </MicroMeta>
            ) : (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {itens.map((item) => (
                  <Pilula key={item.id}>{item.valor}</Pilula>
                ))}
              </div>
            )}
            {podeEditar && (
              <div className="mt-3 flex gap-2">
                <Input
                  value={novos[tipo] ?? ""}
                  onChange={(e) => setNovos((n) => ({ ...n, [tipo]: e.target.value }))}
                  placeholder="Novo item"
                  aria-label={`Novo item em ${ROTULO_TIPO_DE_LISTA[tipo]}`}
                  className="h-9 text-[0.8125rem]"
                />
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!novos[tipo]?.trim() || salvar.isPending}
                  onClick={async () => {
                    await salvar.mutateAsync({
                      tipo,
                      valor: novos[tipo].trim(),
                      ordem: itens.length + 1,
                    });
                    setNovos((n) => ({ ...n, [tipo]: "" }));
                  }}
                >
                  Adicionar
                </Button>
              </div>
            )}
          </Cartao>
        );
      })}
    </Grade>
  );
}

function BlocoDeParametros({ podeEditar }: { podeEditar: boolean }) {
  const { data: parametros, isLoading } = useParametros();
  const salvar = useSalvarParametro();
  const [rascunhos, setRascunhos] = useState<Record<string, string>>({});

  if (isLoading) {
    return (
      <Cartao>
        <SkeletonFields fields={5} label="Carregando parâmetros" />
      </Cartao>
    );
  }

  const chaves = Object.keys(parametros ?? {}).sort();

  if (chaves.length === 0) {
    return (
      <EstadoVazio
        titulo="Nenhum parâmetro registrado"
        descricao="A migração do produto já traz metas, probabilidades do pipeline e pesos do scorecard."
      />
    );
  }

  return (
    <Cartao>
      <div className="space-y-3">
        {chaves.map((chave) => {
          const parametro = (parametros ?? {})[chave];
          const comoTexto = JSON.stringify(parametro.valor);
          const rascunho = rascunhos[chave] ?? comoTexto;
          let valido = true;
          try {
            JSON.parse(rascunho);
          } catch {
            valido = false;
          }
          return (
            <div
              key={chave}
              className="border-b border-[var(--tal-hairline)] pb-3 last:border-0 last:pb-0"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="tal-tabular text-[0.8125rem] font-medium">{chave}</p>
                {!valido && <Pilula tom="alerta">JSON inválido</Pilula>}
              </div>
              {parametro.descricao && <MicroMeta className="mt-0.5">{parametro.descricao}</MicroMeta>}
              <div className="mt-2 flex gap-2">
                <Input
                  value={rascunho}
                  disabled={!podeEditar}
                  aria-label={`Valor de ${chave}`}
                  onChange={(e) => setRascunhos((r) => ({ ...r, [chave]: e.target.value }))}
                  className="h-9 font-mono text-[0.75rem]"
                />
                {podeEditar && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={rascunho === comoTexto || !valido || salvar.isPending}
                    onClick={async () => {
                      await salvar.mutateAsync({ chave, valor: JSON.parse(rascunho) });
                      setRascunhos((r) => {
                        const copia = { ...r };
                        delete copia[chave];
                        return copia;
                      });
                    }}
                  >
                    Salvar
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <MicroMeta className="mt-3">
        Mudança de régua só vale para o trimestre seguinte: é por isso que metas e pesos moram em
        dado, não em código.
      </MicroMeta>
    </Cartao>
  );
}

export default function TalentosParametros() {
  const { podeConfigurar } = useTalentosAcesso();

  return (
    <div className="space-y-8">
      <div>
        <Sobrancelha>Cadastros e réguas</Sobrancelha>
        <TituloDaPagina className="mt-1">Parâmetros</TituloDaPagina>
        <MicroMeta className="mt-1 max-w-[80ch]">
          Listas fechadas, pesos dos três pilares, metas e probabilidades do pipeline. Toda escolha
          de motivo e de fonte sai daqui: texto livre em motivo torna o indicador por motivo
          inutilizável.
        </MicroMeta>
        {!podeConfigurar && (
          <Pilula tom="quente" className="mt-2">
            Somente leitura: alterar cadastros é de admin ou diretoria
          </Pilula>
        )}
      </div>

      <Secao
        titulo="Consultoras"
        descricao="A carteira, o scorecard e a comissão se apoiam neste cadastro."
      >
        <BlocoDeConsultoras podeEditar={podeConfigurar} />
      </Secao>

      <Secao
        titulo="Famílias de cargo e pesos dos pilares"
        descricao="Os pesos só ordenam os aprovados e escrevem o parecer; a nota mínima de 3 é checada pilar a pilar antes do peso entrar."
      >
        <BlocoDeFamilias podeEditar={podeConfigurar} />
      </Secao>

      <Secao
        titulo="Listas fechadas"
        descricao="Fontes e motivos de reprovação, recusa e desligamento."
      >
        <BlocoDeListas podeEditar={podeConfigurar} />
      </Secao>

      <Secao
        titulo="Metas e réguas"
        descricao="Valores em JSON, lidos pelos painéis e pelo scorecard."
      >
        <BlocoDeParametros podeEditar={podeConfigurar} />
      </Secao>
    </div>
  );
}
