import { useEffect, useId, useState } from "react";
import { ChevronDown, ChevronUp, Loader2, Plus, Settings2, Trash2 } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DIAS_DA_SEMANA, HORARIOS_SUGERIDOS, type Config, type Ritual } from "@/lib/core/protocolo90/modelo";

const JANELAS = ["90 s a 3 min", "3 a 4 min", "4 a 5 min", "retaguarda do telefone"];
const TODO_DIA = "todos";

export function EditorDeEquipe({ equipe, onChange }: { equipe: string[]; onChange: (equipe: string[]) => void }) {
  const [novoNome, setNovoNome] = useState("");

  function adicionar() {
    const nome = novoNome.trim();
    if (!nome || equipe.includes(nome) || equipe.length >= 12) return;
    onChange([...equipe, nome]);
    setNovoNome("");
  }

  function mover(i: number, delta: number) {
    const j = i + delta;
    if (j < 0 || j >= equipe.length) return;
    const nova = [...equipe];
    [nova[i], nova[j]] = [nova[j], nova[i]];
    onChange(nova);
  }

  return (
    <div className="space-y-2">
      {equipe.length > 0 ? (
        <ol className="space-y-1.5" aria-label="Equipe na ordem da escada">
          {equipe.map((nome, i) => (
            <li key={nome} className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2">
              <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-core-brand-soft text-[11px] font-bold text-core-brand-ink">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{nome}</span>
              <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">{i < JANELAS.length ? JANELAS[i] : "apoio"}</span>
              <button type="button" aria-label={`Subir ${nome}`} onClick={() => mover(i, -1)} disabled={i === 0} className="rounded-md p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"><ChevronUp className="h-4 w-4" /></button>
              <button type="button" aria-label={`Descer ${nome}`} onClick={() => mover(i, 1)} disabled={i === equipe.length - 1} className="rounded-md p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"><ChevronDown className="h-4 w-4" /></button>
              <button type="button" aria-label={`Remover ${nome}`} onClick={() => onChange(equipe.filter((n) => n !== nome))} className="rounded-md p-1 text-muted-foreground hover:text-core-danger"><Trash2 className="h-4 w-4" /></button>
            </li>
          ))}
        </ol>
      ) : null}
      <div className="flex gap-2">
        <Input aria-label="Nome de quem atende" placeholder="Nome de quem atende" value={novoNome} maxLength={60} onChange={(e) => setNovoNome(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); adicionar(); } }} />
        <Button type="button" variant="outline" onClick={adicionar} disabled={!novoNome.trim()}><Plus className="h-4 w-4" />Adicionar</Button>
      </div>
    </div>
  );
}

export function EditorDeMeta({ meta, onChange }: { meta: number; onChange: (meta: number) => void }) {
  return (
    <Input aria-label="Meta de agendamentos por dia" type="number" inputMode="numeric" min={0} max={10000} value={meta || ""} placeholder="0" onChange={(e) => onChange(Math.max(0, Math.min(10000, parseInt(e.target.value || "0", 10) || 0)))} className="max-w-[10rem] text-lg font-semibold" />
  );
}

export function EditorDeRituais({ rituais, onChange }: { rituais: Ritual[]; onChange: (rituais: Ritual[]) => void }) {
  const listaDeHorarios = useId();

  function atualizar(i: number, mudanca: Partial<Ritual>) {
    onChange(rituais.map((r, k) => (k === i ? { ...r, ...mudanca } : r)));
  }
  function novo() {
    if (rituais.length >= 20) return;
    onChange([...rituais, { id: `r_${Date.now().toString(36)}`, hora: "", nome: "", detalhe: "", dia: null }]);
  }
  return (
    <div className="space-y-2">
      <datalist id={listaDeHorarios}>
        {HORARIOS_SUGERIDOS.map((h) => (
          <option key={h} value={h} />
        ))}
      </datalist>
      {rituais.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-4 text-center text-[13px] text-muted-foreground">
          Nenhum ritual ainda. Crie os da sua rotina: hora, nome e o que significa cumprido.
        </p>
      ) : (
        <ul className="space-y-2" aria-label="Rituais do dia">
          {rituais.map((r, i) => (
            <li key={r.id} className="grid gap-2 rounded-xl border border-border bg-card p-2 sm:grid-cols-[7.5rem_minmax(0,1fr)_9rem_auto]">
              <Input
                aria-label="Horário do ritual"
                placeholder="Hora"
                list={listaDeHorarios}
                value={r.hora}
                maxLength={16}
                onChange={(e) => atualizar(i, { hora: e.target.value })}
                className="h-9 self-start"
              />
              <div className="space-y-1">
                <Input aria-label="Nome do ritual" placeholder="Nome do ritual" value={r.nome} maxLength={60} onChange={(e) => atualizar(i, { nome: e.target.value })} className="h-9" />
                <Input aria-label="Detalhe do ritual" placeholder="O que significa cumprido" value={r.detalhe} maxLength={120} onChange={(e) => atualizar(i, { detalhe: e.target.value })} className="h-8 text-xs" />
              </div>
              <Select
                value={r.dia == null ? TODO_DIA : String(r.dia)}
                onValueChange={(v) => atualizar(i, { dia: v === TODO_DIA ? null : Number(v) })}
              >
                <SelectTrigger aria-label={`Dia do ritual ${r.nome || i + 1}`} className="h-9 self-start">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODO_DIA}>Todo dia</SelectItem>
                  {DIAS_DA_SEMANA.map((d) => (
                    <SelectItem key={d.id} value={String(d.id)}>{d.rotulo}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <button type="button" aria-label={`Remover ritual ${r.nome || i + 1}`} onClick={() => onChange(rituais.filter((_, k) => k !== i))} className="self-start rounded-md p-2 text-muted-foreground hover:text-core-danger"><Trash2 className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={novo} disabled={rituais.length >= 20}><Plus className="h-4 w-4" />Novo ritual</Button>
        <p className="text-xs text-muted-foreground">A hora aceita a lista sugerida ou qualquer texto. O dia limita o ritual a um dia da semana.</p>
      </div>
    </div>
  );
}

export interface ConfigEditada {
  equipe: string[];
  coordenador: string;
  gestor: string;
  meta: number;
  rituais: Ritual[];
}

export function normalizarConfigEditada(config: Config, editada: ConfigEditada): Config {
  return {
    ...config,
    equipe: editada.equipe.map((n) => n.trim()).filter(Boolean),
    coordenador: editada.coordenador.trim().slice(0, 60),
    gestor: editada.gestor.trim().slice(0, 60),
    meta_dia: Math.max(0, Math.min(10000, Math.round(editada.meta) || 0)),
    rituais: editada.rituais
      .map((r) => ({
        id: r.id,
        nome: r.nome.trim(),
        hora: r.hora.trim(),
        detalhe: r.detalhe.trim(),
        dia: Number.isInteger(r.dia) && r.dia >= 0 && r.dia <= 6 ? r.dia : null,
      }))
      .filter((r) => r.nome),
  };
}

const ITEM = "configurar";

export function ConfigurarProtocolo({
  aberto,
  onAbertoChange,
  config,
  salvando,
  onSalvar,
}: {
  aberto: boolean;
  onAbertoChange: (aberto: boolean) => void;
  config: Config;
  salvando: boolean;
  onSalvar: (config: Config) => void;
}) {
  const [equipe, setEquipe] = useState<string[]>(config.equipe);
  const [coordenador, setCoordenador] = useState(config.coordenador);
  const [gestor, setGestor] = useState(config.gestor);
  const [meta, setMeta] = useState<number>(config.meta_dia);
  const [rituais, setRituais] = useState<Ritual[]>(config.rituais);

  useEffect(() => {
    setEquipe(config.equipe);
    setCoordenador(config.coordenador);
    setGestor(config.gestor);
    setMeta(config.meta_dia);
    setRituais(config.rituais);
  }, [config]);

  function restaurar() {
    setEquipe(config.equipe);
    setCoordenador(config.coordenador);
    setGestor(config.gestor);
    setMeta(config.meta_dia);
    setRituais(config.rituais);
  }

  const editada: ConfigEditada = { equipe, coordenador, gestor, meta, rituais };
  const salva: ConfigEditada = { equipe: config.equipe, coordenador: config.coordenador, gestor: config.gestor, meta: config.meta_dia, rituais: config.rituais };
  const mudou = JSON.stringify(normalizarConfigEditada(config, editada)) !== JSON.stringify(normalizarConfigEditada(config, salva));
  const resumo = [
    config.equipe.length ? `${config.equipe.length} na escada` : "sem equipe",
    config.coordenador.trim() ? `coordena: ${config.coordenador.trim()}` : "sem coordenação",
    config.gestor.trim() ? `confere: ${config.gestor.trim()}` : "sem gestão",
    config.meta_dia ? `meta ${config.meta_dia}/dia` : "sem meta",
    `${config.rituais.length} ${config.rituais.length === 1 ? "ritual" : "rituais"}`,
  ].join(" · ");

  return (
    <Accordion type="single" collapsible value={aberto ? ITEM : ""} onValueChange={(v) => onAbertoChange(v === ITEM)} className="rounded-2xl border border-core-brand/50 bg-card shadow-core-sm">
      <AccordionItem value={ITEM} className="border-b-0">
        <AccordionTrigger className="px-4 py-3.5 hover:no-underline sm:px-5">
          <span className="flex min-w-0 items-center gap-3 text-left">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-core-brand-soft text-core-brand-ink" aria-hidden>
              <Settings2 className="h-4 w-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold leading-tight">Configurar o protocolo</span>
              <span className="block truncate text-xs font-normal text-muted-foreground">{resumo}</span>
            </span>
          </span>
        </AccordionTrigger>
        <AccordionContent className="space-y-6 px-4 pb-5 sm:px-5">
          <p className="text-[13px] text-muted-foreground">Os nomes daqui preenchem o manual, a escada, os scripts e o Reporte Diário.</p>
          <section className="space-y-2" aria-label="Equipe">
            <div>
              <p className="text-sm font-semibold">Equipe que atende, na ordem da escada</p>
              <p className="text-xs text-muted-foreground">O 1º assume dos 90 s aos 3 min; o 2º entra aos 3 min; o 3º aos 4 min. O 4º é a retaguarda do telefone.</p>
            </div>
            <EditorDeEquipe equipe={equipe} onChange={setEquipe} />
          </section>

          <section className="grid gap-3 sm:grid-cols-2" aria-label="Lideranças">
            <div className="space-y-1">
              <p className="text-sm font-semibold">Quem coordena e lança o dia</p>
              <p className="text-xs text-muted-foreground">Retaguarda final depois de 5 min. Preenche o Reporte Diário às 18h15.</p>
              <Input aria-label="Nome de quem coordena" placeholder="Nome" value={coordenador} maxLength={60} onChange={(e) => setCoordenador(e.target.value)} />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold">Quem confere</p>
              <p className="text-xs text-muted-foreground">Gestão: dona do resultado, conduz o fechamento das 18h30 e a auditoria.</p>
              <Input aria-label="Nome de quem confere" placeholder="Nome" value={gestor} maxLength={60} onChange={(e) => setGestor(e.target.value)} />
            </div>
          </section>

          <section className="space-y-2" aria-label="Meta do dia">
            <div>
              <p className="text-sm font-semibold">Meta de agendamentos por dia</p>
              <p className="text-xs text-muted-foreground">Vem preenchida em cada dia novo do Reporte. Depois do Dia 7, ajuste com os números reais.</p>
            </div>
            <EditorDeMeta meta={meta} onChange={setMeta} />
          </section>

          <section className="space-y-2" aria-label="Rituais">
            <div>
              <p className="text-sm font-semibold">Rituais do dia</p>
              <p className="text-xs text-muted-foreground">O que a equipe marca como cumprido no Reporte Diário. Edite horários e nomes para a sua rotina.</p>
            </div>
            <EditorDeRituais rituais={rituais} onChange={setRituais} />
          </section>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
            {mudou ? <span className="mr-auto text-xs text-muted-foreground">Alterações ainda não salvas.</span> : null}
            <Button type="button" variant="ghost" onClick={restaurar} disabled={!mudou || salvando}>Desfazer</Button>
            <Button type="button" onClick={() => onSalvar(normalizarConfigEditada(config, editada))} disabled={salvando || !mudou} className="bg-core-brand text-primary-foreground hover:bg-core-brand/90">
              {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Salvar configuração
            </Button>
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
