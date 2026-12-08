import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  formatDuration,
  idDoPlayer,
  normalizarAulasAlpa,
  normalizarConteudosAlpa,
  normalizarPastasPanda,
  normalizarVideosPanda,
  parsePandaUrl,
  unwrap,
} from "./course-video-catalog.ts";

// Rode com: deno test supabase/functions/_shared/course-video-catalog.test.ts
//
// O alvo destes testes é o modo de falha que dói: normalização que devolve
// lista vazia em SILÊNCIO quando a API muda de forma. Na tela de escolher
// vídeo isso não parece um bug — parece "não tem vídeo nenhum lá".

const UUID = "6f1a2b3c-4d5e-6f70-8a9b-0c1d2e3f4a5b";

Deno.test("unwrap aguenta as três formas já vistas do AlpaClass", () => {
  assertEquals(unwrap({ data: { contents: [1, 2] } }, "contents"), [1, 2]);
  assertEquals(unwrap({ data: [1, 2] }, "contents"), [1, 2]);
  assertEquals(unwrap([1, 2], "contents"), [1, 2]);
  assertEquals(unwrap({ contents: [1, 2] }, "contents"), [1, 2]);
});

Deno.test("unwrap devolve vazio, e não explode, no que não reconhece", () => {
  assertEquals(unwrap(null, "contents"), []);
  assertEquals(unwrap({ data: { outra_chave: [1] } }, "contents"), []);
  assertEquals(unwrap("texto", "contents"), []);
});

Deno.test("parsePandaUrl aceita embed, player e UUID cru", () => {
  assertEquals(parsePandaUrl(`https://player-vz-abc-123.tv.pandavideo.com.br/embed/?v=${UUID}`), {
    videoId: UUID,
    workspace: "vz-abc-123",
  });
  assertEquals(parsePandaUrl(UUID), { videoId: UUID, workspace: "vz-7b5690ca-b56" });
  assertEquals(parsePandaUrl(`https://b-vz-xyz.tv.pandavideo.com.br/${UUID}/hls/playlist.m3u8`), {
    videoId: UUID,
    workspace: "vz-xyz",
  });
});

Deno.test("parsePandaUrl devolve null no que não tem id", () => {
  assertEquals(parsePandaUrl(null), null);
  assertEquals(parsePandaUrl(""), null);
  assertEquals(parsePandaUrl("https://youtube.com/watch"), null);
});

Deno.test("formatDuration", () => {
  assertEquals(formatDuration(75), "1:15");
  assertEquals(formatDuration(3725), "1:02:05");
  assertEquals(formatDuration(0), null);
  assertEquals(formatDuration(null), null);
  assertEquals(formatDuration("120"), null);
});

Deno.test("normalizarPastasPanda", () => {
  const g = normalizarPastasPanda({ folders: [{ id: "f1", name: "Boas-vindas", videos_count: 3 }] });
  assertEquals(g, [{ id: "f1", title: "Boas-vindas", count: 3 }]);
});

// O Panda já devolveu id numérico em algumas rotas; String() cobre os dois.
Deno.test("normalizarPastasPanda aceita id numérico e pasta sem nome", () => {
  const g = normalizarPastasPanda([{ id: 42 }]);
  assertEquals(g, [{ id: "42", title: "(sem nome)", count: null }]);
});

Deno.test("normalizarVideosPanda monta o item completo", () => {
  const [v] = normalizarVideosPanda({
    videos: [{ id: UUID, title: "Palavra do CEO", description: " Boas-vindas ", length: 214 }],
  });
  assertEquals(v.video_id, UUID);
  assertEquals(v.title, "Palavra do CEO");
  assertEquals(v.description, "Boas-vindas");
  assertEquals(v.duration, "3:34");
  assertEquals(v.origem, "panda");
  assertEquals(v.embed_url, `https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=${UUID}`);
});

// Vídeo com capa personalizada tem URL própria; a construída devolveria o
// frame automático, que não é o que o admin subiu.
Deno.test("a thumb da API vence a construída", () => {
  const [comCapa] = normalizarVideosPanda({
    videos: [{ id: UUID, title: "T", thumbnail: "https://cdn/capa.jpg" }],
  });
  assertEquals(comCapa.thumbnail_url, "https://cdn/capa.jpg");

  const [semCapa] = normalizarVideosPanda({ videos: [{ id: UUID, title: "T" }] });
  assertEquals(
    semCapa.thumbnail_url,
    `https://b-vz-7b5690ca-b56.tv.pandavideo.com.br/${UUID}/thumbnail.jpg`,
  );
});

const API_ID = "74f243cc-0491-4e1c-84a9-75e8c9248366";
const PLAYER_ID = "8c42af25-4f48-46ac-8923-0cdfa60eceef";

Deno.test("o id do player vence o id da API: é ele que o embed e o link de compartilhar usam", () => {
  const [v] = normalizarVideosPanda({
    videos: [{
      id: API_ID,
      video_external_id: PLAYER_ID,
      video_player: `https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=${PLAYER_ID}`,
      title: "M1-A1",
    }],
  });
  assertEquals(v.video_id, PLAYER_ID);
  assertEquals(v.api_id, API_ID);
  assertEquals(v.embed_url, `https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=${PLAYER_ID}`);
  assertEquals(
    v.thumbnail_url,
    `https://b-vz-7b5690ca-b56.tv.pandavideo.com.br/${PLAYER_ID}/thumbnail.jpg`,
  );
});

Deno.test("sem video_player, video_external_id ainda vence o id da API", () => {
  const [v] = normalizarVideosPanda({
    videos: [{ id: API_ID, video_external_id: PLAYER_ID, title: "T" }],
  });
  assertEquals(v.video_id, PLAYER_ID);
  assertEquals(v.embed_url, `https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=${PLAYER_ID}`);
});

Deno.test("o workspace do video_player vale mais que o default", () => {
  const [v] = normalizarVideosPanda({
    videos: [{
      id: API_ID,
      video_player: `https://player-vz-outro-1a2.tv.pandavideo.com.br/embed/?v=${PLAYER_ID}`,
      title: "T",
    }],
  });
  assertEquals(v.workspace, "vz-outro-1a2");
  assertEquals(v.video_id, PLAYER_ID);
});

Deno.test("idDoPlayer resolve player, external e id, nessa ordem", () => {
  assertEquals(
    idDoPlayer({ id: API_ID, video_external_id: "x", video_player: `https://player-vz-a.tv.pandavideo.com.br/embed/?v=${PLAYER_ID}` }),
    PLAYER_ID,
  );
  assertEquals(idDoPlayer({ id: API_ID, video_external_id: PLAYER_ID }), PLAYER_ID);
  assertEquals(idDoPlayer({ id: API_ID }), API_ID);
  assertEquals(idDoPlayer(null), null);
});

Deno.test("normalizarVideosPanda descarta entrada sem id", () => {
  assertEquals(normalizarVideosPanda({ videos: [{ title: "sem id" }, { id: "", title: "x" }] }), []);
});

Deno.test("descrição vazia vira null, não string vazia", () => {
  const [v] = normalizarVideosPanda({ videos: [{ id: UUID, title: "T", description: "   " }] });
  assertEquals(v.description, null);
});

Deno.test("normalizarConteudosAlpa carrega o status", () => {
  assertEquals(
    normalizarConteudosAlpa({ data: { contents: [{ id: 7, name: "Academia", status: "draft" }] } }),
    [{ id: "7", title: "Academia", count: null, status: "draft" }],
  );
});

Deno.test("normalizarAulasAlpa achata módulos em vídeos e guarda o contexto", () => {
  const videos = normalizarAulasAlpa({
    data: {
      modules: [
        {
          name: "Módulo 1",
          lessons: [
            {
              name: "Apresentação",
              summary: "Como funciona",
              video: { pandavideo_url: `https://player-vz-abc.tv.pandavideo.com.br/embed/?v=${UUID}` },
            },
          ],
        },
      ],
    },
  });
  assertEquals(videos.length, 1);
  assertEquals(videos[0].title, "Apresentação");
  assertEquals(videos[0].description, "Como funciona");
  assertEquals(videos[0].contexto, "Módulo 1");
  assertEquals(videos[0].workspace, "vz-abc");
  assertEquals(videos[0].origem, "alpaclass");
});

// Aula ao vivo / só HTML não vira passo nem videoaula. Listá-la só para a
// escolha falhar depois seria pior do que não mostrar.
Deno.test("normalizarAulasAlpa descarta aula sem vídeo do Panda", () => {
  const videos = normalizarAulasAlpa({
    modules: [
      {
        name: "M",
        lessons: [
          { name: "Ao vivo", html_content: "<p>oi</p>" },
          { name: "Sem url", video: {} },
          { name: "Outro player", video: { url: "https://youtube.com/watch?x=1" } },
        ],
      },
    ],
  });
  assertEquals(videos, []);
});

Deno.test("normalizarAulasAlpa aceita módulo sem lessons", () => {
  assertEquals(normalizarAulasAlpa({ modules: [{ name: "M" }] }), []);
});
