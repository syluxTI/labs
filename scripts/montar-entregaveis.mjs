import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const RAIZ = path.resolve(import.meta.dirname, "..");
const FONTE = path.join(RAIZ, "pages");
const DESTINO = path.join(RAIZ, "public", "academia", "entregaveis");
const ARQUIVOS = path.join(DESTINO, "arquivos");

const PAGINAS = [
  {
    slug: "plano-estrategico",
    arquivo: "PLANO ESTRATégico.html",
    titulo: "Plano Estratégico",
    modo: "relacional",
    preencher: {
      "#f_empresa_resp": { valor: "nome", travar: true },
      "#f_empresa_nome": { valor: "empresa" },
    },
    trocas: [],
  },
  {
    slug: "plano-de-negocios",
    arquivo: "PLANO DE NEGÓCIOS.html",
    titulo: "Plano de Negócios",
    fragmento: true,
    preencher: {},
    trocas: [],
  },
  {
    slug: "calendario-editorial",
    arquivo: "Calendário Editorial — Academia Empresarial (2).html",
    titulo: "Calendário Editorial",
    preencher: {},
    trocas: [
      {
        de: "As marcações ficam salvas neste navegador.",
        para: "As marcações ficam salvas na sua conta da BRL Labs.",
      },
    ],
  },
  {
    slug: "organograma",
    arquivo: "ORGONOGRAMA.html",
    titulo: "Organograma",
    modo: "relacional",
    preencher: {},
    trocas: [
      {
        re: /areas:\[[\s\S]*?\n {2}\],\n {2}equipe:\[[^\]]*\],/,
        para: "areas:[],\n  equipe:[],",
        rotulo: "zerar areas e equipe sugeridas",
      },
      {
        de: "publicacao:'Uso interno (mural, pasta compartilhada restrita)'",
        para: "publicacao:''",
      },
      {
        re: /,\n\s*\{id:'ext',[^}]*\}\];/,
        para: "];",
        rotulo: "remover o no Apoio externo",
      },
      {
        de: "Os dados ficam salvos apenas neste navegador, neste computador.",
        para: "Seu preenchimento fica salvo na sua conta da BRL Labs.",
      },
    ],
  },
];

const ANEXOS = [
  { de: "CALENDÁRIO PDF.pdf", para: "calendario-editorial.pdf" },
  { de: "Modelo_Playbook_Comercial.docx", para: "modelo-playbook-comercial.docx" },
  {
    de: "Planilha_Indicadores_Comerciais_Visual (1).xlsx",
    para: "planilha-indicadores-comerciais.xlsx",
  },
];

function escaparHtml(texto) {
  return texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function aplicarTrocas(html, pagina) {
  let saida = html;
  for (const troca of pagina.trocas) {
    const rotulo = troca.rotulo ?? troca.de;
    if (troca.re) {
      if (!troca.re.test(saida)) {
        throw new Error(`[${pagina.slug}] troca nao encontrada: ${rotulo}`);
      }
      saida = saida.replace(troca.re, troca.para);
    } else {
      if (!saida.includes(troca.de)) {
        throw new Error(`[${pagina.slug}] troca nao encontrada: ${rotulo}`);
      }
      saida = saida.split(troca.de).join(troca.para);
    }
  }
  return saida;
}

function adiarScripts(html, pagina) {
  let total = 0;
  const saida = html.replace(/<script(?![^>]*\bsrc=)([^>]*)>/gi, (todo, atributos) => {
    if (/\btype\s*=/i.test(atributos)) return todo;
    total += 1;
    return `<script type="text/brl-adiado"${atributos}>`;
  });
  if (total === 0) throw new Error(`[${pagina.slug}] nenhum script inline encontrado`);
  return { html: saida, total };
}

function cabecaDaPonte(pagina) {
  const receita = JSON.stringify(pagina.preencher ?? {});
  const linhas = [];
  if (pagina.modo) {
    linhas.push(`<script>window.BRL_MODO=${JSON.stringify(pagina.modo)};</script>`);
  }
  linhas.push(`<script>window.BRL_PREENCHER=${receita};</script>`);
  linhas.push(`<script src="./ponte.js"></script>`);
  if (pagina.modo === "relacional") {
    linhas.push(`<link rel="stylesheet" href="./tema-academia.css">`);
  }
  return linhas.join("\n");
}

function montarDocumento(html, pagina) {
  const ponte = cabecaDaPonte(pagina);

  if (pagina.fragmento) {
    return [
      "<!doctype html>",
      '<html lang="pt-BR">',
      "<head>",
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      `<title>${escaparHtml(pagina.titulo)} · Academia Empresarial</title>`,
      ponte,
      "</head>",
      "<body>",
      html,
      "</body>",
      "</html>",
    ].join("\n");
  }

  if (!/<\/head>/i.test(html)) {
    throw new Error(`[${pagina.slug}] documento sem </head>`);
  }
  return html.replace(/<\/head>/i, `${ponte}\n</head>`);
}

async function main() {
  await mkdir(ARQUIVOS, { recursive: true });
  const relatorio = [];

  for (const pagina of PAGINAS) {
    const bruto = await readFile(path.join(FONTE, pagina.arquivo), "utf8");
    const trocado = aplicarTrocas(bruto, pagina);
    const { html: adiado, total } = adiarScripts(trocado, pagina);
    const documento = montarDocumento(adiado, pagina);
    const alvo = path.join(DESTINO, `${pagina.slug}.html`);
    await writeFile(alvo, documento, "utf8");
    relatorio.push({
      pagina: pagina.slug,
      scriptsAdiados: total,
      kb: Math.round(Buffer.byteLength(documento) / 1024),
      hash: createHash("sha1").update(documento).digest("hex").slice(0, 8),
    });
  }

  for (const anexo of ANEXOS) {
    await copyFile(path.join(FONTE, anexo.de), path.join(ARQUIVOS, anexo.para));
  }

  console.table(relatorio);
  console.log(`anexos copiados: ${ANEXOS.map((a) => a.para).join(", ")}`);
}

main().catch((erro) => {
  console.error(erro.message);
  process.exit(1);
});
