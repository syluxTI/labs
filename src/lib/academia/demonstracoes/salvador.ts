export interface EstadoDeSalvamento {
  texto: string;
  ruim: boolean;
}

interface Receita<T> {
  dados: () => T;
  gravar: (dados: T) => Promise<unknown>;
  aoEstado: (e: EstadoDeSalvamento) => void;
}

const TEXTOS: Record<string, string> = {
  pendente: "Alterações pendentes…",
  salvando: "Salvando…",
  erro: "Sem conexão: tentando de novo",
};

const dorme = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function criaSalvador<T>({ dados, gravar, aoEstado }: Receita<T>) {
  let dirty = false,
    saving = false,
    parado = false,
    salvoEm: string | null = null;
  let tm: ReturnType<typeof setTimeout> | null = null;

  const marca = (e: string) =>
    aoEstado({
      texto: e === "salvo" ? (salvoEm ? `Salvo às ${salvoEm}` : "Tudo salvo") : TEXTOS[e],
      ruim: e === "erro",
    });

  function agenda() {
    if (parado) return;
    dirty = true;
    marca("pendente");
    if (tm) clearTimeout(tm);
    tm = setTimeout(salvar, 800);
  }

  async function salvar() {
    if (tm) clearTimeout(tm);
    if (!dirty || saving || parado) return;
    saving = true;
    dirty = false;
    marca("salvando");
    let espera = 0;
    try {
      await gravar(dados());
      salvoEm = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    } catch {
      dirty = true;
      espera = 5000;
    } finally {
      saving = false;
    }
    if (parado) return;
    if (dirty) {
      marca(espera ? "erro" : "pendente");
      tm = setTimeout(salvar, espera || 300);
    } else marca("salvo");
  }

  async function salvaAgora() {
    for (let t = 0; t < 80 && saving; t++) await dorme(150);
    for (let i = 0; i < 4 && dirty && !parado; i++) {
      await salvar();
      if (dirty) await dorme(600);
    }
    if (dirty || saving) {
      throw new Error("Não foi possível salvar as últimas alterações. Verifique a conexão e tente de novo.");
    }
  }

  return {
    agenda,
    salvar,
    salvaAgora,
    get pendente() {
      return dirty || saving;
    },
    descarta() {
      dirty = false;
      parado = true;
      if (tm) clearTimeout(tm);
    },
  };
}
