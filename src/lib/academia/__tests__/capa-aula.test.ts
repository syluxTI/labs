import { describe, expect, it } from "vitest";
import {
  alvosDoEscopo,
  capaDaAula,
  imagemDaAula,
  resumirAplicacao,
  temCapaPropria,
  type AulaComCapa,
  type ModuloComAulas,
} from "@/lib/academia/capa-aula";

const aula = (id: string, capa?: string | null, thumb?: string | null): AulaComCapa => ({
  id,
  capa_url: capa ?? null,
  thumbnail_url: thumb ?? null,
});

const PANDA = "https://b-vz-123.tv.pandavideo.com.br/abc/thumbnail.jpg";
const ENVIADA = "https://proj.supabase.co/storage/v1/object/public/academia-capas/x.webp";

describe("capaDaAula", () => {
  it("a enviada pela equipe ganha do frame do Panda", () => {
    expect(capaDaAula(aula("a", ENVIADA, PANDA))).toBe(ENVIADA);
  });

  it("sem capa enviada, vale o frame do Panda", () => {
    expect(capaDaAula(aula("a", null, PANDA))).toBe(PANDA);
  });

  // Resposta legítima: `AulaThumb` sabe derivar do `panda_video_url` e, se nem
  // isso, desenha o bloco neutro. Devolver "" aqui viraria <img src=""> e o
  // ícone de imagem quebrada em cima de conteúdo pago.
  it("sem nenhuma das duas, devolve null", () => {
    expect(capaDaAula(aula("a"))).toBeNull();
  });

  it("objeto vazio não quebra", () => {
    expect(capaDaAula({})).toBeNull();
  });
});

describe("temCapaPropria", () => {
  // ESTE É O TESTE QUE PROTEGE A FUNCIONALIDADE INTEIRA.
  //
  // `AddAulaDialog` grava `thumbnail_url` derivada do Panda em toda aula criada,
  // então quase nenhuma linha tem essa coluna nula. Se "tem capa própria"
  // olhasse para `thumbnail_url`, o modo "preservar" preservaria 100% das aulas
  // e a aplicação em lote seria um no-op silencioso — grava em zero linhas e
  // diz que deu certo.
  it("thumbnail do Panda NÃO conta como capa própria", () => {
    expect(temCapaPropria(aula("a", null, PANDA))).toBe(false);
  });

  it("capa enviada conta", () => {
    expect(temCapaPropria(aula("a", ENVIADA, PANDA))).toBe(true);
  });
});

describe("resumirAplicacao", () => {
  const mistura = [
    aula("1", ENVIADA, PANDA),
    aula("2", null, PANDA),
    aula("3", null, PANDA),
    aula("4", ENVIADA, PANDA),
  ];

  it("preservar deixa de fora só as que têm capa enviada", () => {
    expect(resumirAplicacao(mistura, "preservar")).toEqual({
      total: 4,
      comCapaPropria: 2,
      seraoAfetadas: 2,
    });
  });

  it("substituir pega todas", () => {
    expect(resumirAplicacao(mistura, "substituir")).toEqual({
      total: 4,
      comCapaPropria: 2,
      seraoAfetadas: 4,
    });
  });

  // O caso em que a tela precisa desabilitar o botão em vez de escrever nada e
  // dizer "pronto".
  it("todas com capa própria, em preservar, não afeta nenhuma", () => {
    const todas = [aula("1", ENVIADA), aula("2", ENVIADA)];
    expect(resumirAplicacao(todas, "preservar").seraoAfetadas).toBe(0);
  });

  it("lista vazia", () => {
    expect(resumirAplicacao([], "substituir")).toEqual({
      total: 0,
      comCapaPropria: 0,
      seraoAfetadas: 0,
    });
  });
});

describe("alvosDoEscopo", () => {
  const modulos: ModuloComAulas<AulaComCapa>[] = [
    { id: "m1", disciplina_id: "d1", aulas: [aula("a1"), aula("a2")] },
    { id: "m2", disciplina_id: "d1", aulas: [aula("a3")] },
    { id: "m3", disciplina_id: "d2", aulas: [aula("a4"), aula("a5")] },
  ];

  it("aula: só ela, e sem filtro de módulo", () => {
    const r = alvosDoEscopo({ tipo: "aula", id: "a3" }, modulos);
    expect(r.aulas.map((a) => a.id)).toEqual(["a3"]);
    expect(r.moduloIds).toEqual([]);
  });

  it("módulo: as aulas dele", () => {
    const r = alvosDoEscopo({ tipo: "modulo", id: "m1" }, modulos);
    expect(r.aulas.map((a) => a.id)).toEqual(["a1", "a2"]);
    expect(r.moduloIds).toEqual(["m1"]);
  });

  // A travessia de dois níveis é onde é fácil errar: disciplina não tem aulas,
  // tem módulos que têm aulas. Esquecer um módulo aqui grava em menos aulas do
  // que a tela prometeu, sem erro nenhum.
  it("disciplina: atravessa os módulos dela, e só os dela", () => {
    const r = alvosDoEscopo({ tipo: "disciplina", id: "d1" }, modulos);
    expect(r.aulas.map((a) => a.id)).toEqual(["a1", "a2", "a3"]);
    expect(r.moduloIds).toEqual(["m1", "m2"]);
  });

  it("escopo que não existe devolve vazio, não quebra", () => {
    expect(alvosDoEscopo({ tipo: "modulo", id: "nada" }, modulos).aulas).toEqual([]);
    expect(alvosDoEscopo({ tipo: "aula", id: "nada" }, modulos).aulas).toEqual([]);
    expect(alvosDoEscopo({ tipo: "disciplina", id: "nada" }, modulos).moduloIds).toEqual([]);
  });

  it("módulo sem aulas devolve lista vazia mas mantém o id do módulo", () => {
    const vazio: ModuloComAulas<AulaComCapa>[] = [{ id: "m9", disciplina_id: "d9", aulas: [] }];
    const r = alvosDoEscopo({ tipo: "disciplina", id: "d9" }, vazio);
    expect(r.aulas).toEqual([]);
    expect(r.moduloIds).toEqual(["m9"]);
  });
});

describe("imagemDaAula", () => {
  const VIDEO = "https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=abc-123";

  it("a capa enviada ganha de tudo", () => {
    expect(imagemDaAula({ capa_url: ENVIADA, thumbnail_url: PANDA, panda_video_url: VIDEO }))
      .toBe(ENVIADA);
  });

  it("sem capa enviada, vale o frame gravado na linha", () => {
    expect(imagemDaAula({ thumbnail_url: PANDA, panda_video_url: VIDEO })).toBe(PANDA);
  });

  // O TERCEIRO NÍVEL, que é a razão desta função existir separada de
  // `capaDaAula`: sem nada gravado, a miniatura ainda sai do id do vídeo.
  it("sem nada gravado, deriva do vídeo", () => {
    const r = imagemDaAula({ panda_video_url: VIDEO });
    expect(r).toContain("abc-123");
    expect(r).toContain("thumbnail.jpg");
  });

  it("sem vídeo reconhecível, devolve null", () => {
    expect(imagemDaAula({})).toBeNull();
    expect(imagemDaAula({ panda_video_url: "não é url" })).toBeNull();
  });

  // A regressão que isto tranca: lista e player resolvendo a imagem por
  // caminhos diferentes. Os dois passam por aqui agora.
  it("concorda com capaDaAula sempre que há algo gravado", () => {
    for (const aula of [
      { id: "1", capa_url: ENVIADA, thumbnail_url: PANDA },
      { id: "2", capa_url: null, thumbnail_url: PANDA },
    ]) {
      expect(imagemDaAula({ ...aula, panda_video_url: VIDEO })).toBe(capaDaAula(aula));
    }
  });
});
