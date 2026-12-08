import { DREIN, DREK, calc } from "./engine";

export const CAMPOS: [string, string][] = DREIN.map(([k, , l]) => [k, l] as [string, string]);
const CREDITO = new Set(['rb', 'recfin']);
const CRUZADAS = new Set(['ir', 'depr', 'resfin', 'recfin', 'despfin']);
export const MAX_PAGINAS = 30;

export async function extraiPaginas(pdfjs: any, dados: Uint8Array, { maxPaginas = MAX_PAGINAS } = {}) {
  const tarefa = pdfjs.getDocument({ data: dados, isEvalSupported: false, verbosity: 0 });
  try {
    const doc = await tarefa.promise;
    const paginas = [];
    for (let n = 1; n <= Math.min(doc.numPages, maxPaginas); n++) {
      const pg = await doc.getPage(n);
      const vp = pg.getViewport({ scale: 1 });
      const tc = await pg.getTextContent();
      const itens = [];
      for (const i of tc.items) {
        if (!i.str || !i.str.trim()) continue;
        const [a, b, c, d, x, y] = pdfjs.Util.transform(vp.transform, i.transform);
        if (Math.abs(b) > 0.01 || Math.abs(c) > 0.01 || a <= 0) continue;
        itens.push({ str: i.str, x, y, w: i.width, h: Math.abs(d) || i.height || 8 });
      }
      paginas.push({ largura: vp.width, itens });
      pg.cleanup();
    }
    return paginas;
  } finally {
    await tarefa.destroy();
  }
}

const RE_DEC = /(?<![\p{L}\d.,])(\()?\s?([-−–])?\s?(?:R\$\s?)?(\d{1,3}(?:\.\d{3})+|\d+),(\d{2})(?![\d%])(?:\s?(\)))?(?:\s?(-)(?!\d))?(?:\s?([DC])(?![\p{L}\d]))?(?!\s?%)/gu;
const RE_INT = /(?<![\p{L}\d.,/:'-])(\()?\s?([-−–])?\s?(\d{1,3}(?:\.\d{3})+|\d{1,3})(?![\d.,/:'%])(?:\s?(\)))?(?:\s?(-)(?!\d))?(?!\s?%)/gu;

export function achaNumeros(texto: string, inteiros = false) {
  const out = [];
  const re = inteiros ? RE_INT : RE_DEC;
  re.lastIndex = 0;
  for (let m; (m = re.exec(texto));) {
    const [s, abre, menos, int, dec, fecha, menosFim, dcRaw] = inteiros ? [m[0], m[1], m[2], m[3], '0', m[4], m[5], null] : m;
    let v = Number(int.replace(/\./g, '') + '.' + dec);
    if (!Number.isFinite(v)) continue;
    const dc = dcRaw || null;
    if (abre || menos || menosFim || dc === 'D') v = -v;
    if (abre && !fecha && !menos && !menosFim) v = -v;
    const ini = m.index + (abre && !fecha ? 1 : 0);
    out.push({ v: v === 0 ? 0 : v, ini, fim: m.index + s.length, dc });
  }
  return out;
}

export const normaliza = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const RE_CODIGO = /^\s*(\d+(?:\.\d+)+|\d+(?=\s*[-–.)]\s))\s*[-–.)]?\s*/;
const RE_LIXO = /^(pagina|pag|folha|livro|numero|cnpj|c n p j|cpf|crc|data|dados|emissao|hora|periodo|empresa|usuario|assinado|assinatura)\b/;

const REGRAS: [string, string | null, RegExp][] = [
  ['total', 'LAIR', /^(lucro|resultado|prejuizo)( lucro| prejuizo)?( liquido| operacional| contabil)? antes (do|dos|da|das|de) (ir|irpj|imposto|impostos|tributos|provis|contribuic|csl)/],
  ['total', 'LAIR', /^lair\b/],
  ['total', 'RL', /^receitas?( operaciona(l|is))?( de vendas| de servicos| de vendas e servicos)? liquidas?\b/],
  ['total', 'LB', /^(lucro|resultado|prejuizo)( lucro| prejuizo)?( operacional)? brutos?\b/],
  ['total', 'LL', /^(lucro|resultado|prejuizo)( lucro| prejuizo)?( liquido)?( do| de| no)? (exercicio|periodo)\b/],
  ['total', 'LL', /^(lucro|resultado|prejuizo)( lucro| prejuizo)? liquidos?\b/],
  ['conta', 'resfin', /^(resultado|receitas? despesas?|despesas? receitas?|receitas? e despesas?|despesas? e receitas?) financeir/],
  ['conta', 'outras', /^resultado (na|da|de|com|nao) /],
  ['agregado', null, /^(lucro|resultado|prejuizo)\b/],
  ['agregado', null, /^despesas? operaciona/],
  ['agregado', null, /^(receitas? e despesas?|despesas? e receitas?|despesas? receitas?|receitas? despesas?|custos? e despesas?|custos? despesas?)\b/],
  ['agregado', null, /^(total|subtotal|ebitda|lajida)\b/],
  ['conta', 'ir', /imposto de renda|\birpj\b|contribuicao social|\bcsll?\b|\bir e cs|(impostos?|tributos|provisao) sobre (o )?lucro|provis(ao|oes) para (o )?(ir|imposto)\b/],
  ['conta', 'depr', /deprecia|amortiza|exaust/],
  ['conta', 'despfin', /despesas? financeir|juros passivos|juros (pagos|incorridos|sobre (emprestimos|financiamentos))|despesas? bancari|tarifas? bancari|encargos financeir|variac(ao|oes) (monetarias?|cambia(l|is)) passiva|descontos concedidos|\biof\b/],
  ['conta', 'recfin', /receitas? financeir|rendimentos? (de |sobre |com )?aplica|juros (ativos|recebidos|auferidos)|descontos obtidos|variac(ao|oes) (monetarias?|cambia(l|is)) ativa|rendimentos financeir/],
  ['conta', 'ded', /^deduc|^(\w+ )?(impostos|tributos|encargos)( e contribuicoes)? (sobre|incidentes sobre|s) (as |a |o |os )?(vendas|servicos|faturamento|receitas?)|^devoluc|^abatimentos?\b|^cancelamentos?\b|^vendas canceladas|^(icms|pis|cofins|iss|issqn|ipi|simples nacional|das|csrf)\b/],
  ['conta', 'cmv', /^custos?\b|^(cmv|csp|cpv|cmsv)\b/],
  ['conta', 'dv', /^despesas? (com |de )?(vendas?|comerciais|comercializacao|marketing|publicidade)\b/],
  ['conta', 'outras', /^outr(as|os) (receitas?|despesas?|resultados?)|nao operaciona|^equivalencia patrimonial|^(ganhos?|perdas?) (na|de|com) (venda|alienacao)/],
  ['conta', 'da', /^despesas? (gerais|administrativ|com pessoal|de pessoal|tributari|com ocupacao|com servicos de terceiros)/],
  ['conta', 'rb', /^receitas?( operaciona(l|is))?( brutas?)?\b|^faturamento\b|^vendas (de|brutas)\b|^prestacao de servicos/],
];

function reconhece(norm) {
  for (const [tipo, chave, re] of REGRAS) if (re.test(norm)) return tipo === 'total' ? { tipo, total: chave } : { tipo, propria: chave };
  return { tipo: 'conta', propria: null };
}

function agrupaLinhas(pg) {
  const itens = [...pg.itens].sort((a, b) => a.y - b.y || a.x - b.x);
  const linhas = [];
  for (const it of itens) {
    const tol = Math.max(1.5, Math.min(it.h, 30) * 0.4);
    let l = null;
    for (let k = linhas.length - 1; k >= 0 && k >= linhas.length - 4; k--) if (Math.abs(linhas[k].y - it.y) <= tol) { l = linhas[k]; break; }
    if (!l) linhas.push(l = { y: it.y, h: it.h, itens: [] });
    l.itens.push(it);
    l.h = Math.max(l.h, it.h);
  }
  return linhas;
}

function blocos(itens) {
  const out = [];
  for (const it of [...itens].sort((a, b) => a.x - b.x)) {
    const u = out[out.length - 1];
    const gap = u ? it.x - (u.x + u.w) : Infinity;
    if (u && gap < Math.max(2, it.h * 0.9)) {
      const espaco = gap > it.h * 0.15 && !/\s$/.test(u.str) && !/^\s/.test(it.str);
      u.str += (espaco ? ' ' : '') + it.str;
      u.w = Math.max(u.w, it.x + it.w - u.x);
      u.h = Math.max(u.h, it.h);
    } else out.push({ str: it.str, x: it.x, w: it.w, h: it.h });
  }
  return out;
}

function partes(bls, inteiros) {
  const out = [];
  for (const b of bls) {
    const n = b.str.length || 1, xAt = i => b.x + b.w * (i / n);
    let pos = 0;
    const txt = (i, f) => { const s = b.str.slice(i, f); if (s.trim()) out.push({ txt: s.trim(), x0: xAt(i), x1: xAt(f) }); };
    for (const m of achaNumeros(b.str, inteiros)) {
      txt(pos, m.ini);
      out.push({ num: m.v, dc: m.dc, x0: xAt(m.ini), x1: xAt(m.fim) });
      pos = m.fim;
    }
    txt(pos, b.str.length);
  }
  return out;
}

function rotuloDe(ps, largura) {
  const pedacos = [];
  for (const p of ps) {
    if (p.num != null) break;
    const u = pedacos[pedacos.length - 1];
    if (u && p.x0 - u.x1 > largura * 0.18) break;
    pedacos.push(p);
  }
  return { rotulo: pedacos.map(p => p.txt).join(' ').replace(/\s+/g, ' ').trim(), x: pedacos[0]?.x0 ?? null };
}

function montaLinhas(paginas, inteiros) {
  const valores = [], textos = [];
  paginas.forEach((pg, np) => {
    let anterior = null;
    for (const l of agrupaLinhas(pg)) {
      const bls = blocos(l.itens);
      const ps = partes(bls, inteiros);
      const nums = ps.filter(p => p.num != null).map(p => ({ v: p.num, dc: p.dc, x: p.x1 }));
      let { rotulo, x } = rotuloDe(ps, pg.largura || 600);
      if (!nums.length) {
        anterior = { pagina: np, y: l.y, h: l.h, blocos: bls, rotulo, x };
        textos.push(anterior);
        continue;
      }
      if (!rotulo && anterior && anterior.pagina === np && l.y - anterior.y <= Math.max(l.h, anterior.h) * 1.6) ({ rotulo, x } = anterior);
      anterior = null;
      const cod = rotulo.match(RE_CODIGO);
      const semCodigo = cod ? rotulo.slice(cod[0].length).trim() : rotulo;
      const norm = normaliza(semCodigo);
      if (!norm || !/[a-z]/.test(norm) || RE_LIXO.test(norm)) continue;
      valores.push({ pagina: np, y: l.y, h: l.h, x, rotulo: semCodigo, norm, codigo: cod ? cod[1] : null, nums });
    }
  });
  return { valores, textos };
}

function agrupaX(xs, tol) {
  const ord = [...xs].sort((a, b) => a - b), grupos = [];
  for (const x of ord) {
    const g = grupos[grupos.length - 1];
    if (g && x - g[g.length - 1] <= tol) g.push(x); else grupos.push([x]);
  }
  return grupos.map(g => ({ x: g[Math.floor(g.length / 2)], n: g.length, min: g[0], max: g[g.length - 1] }));
}

const RE_ANO = /\b(19|20)\d{2}\b/g;
const ultimoAno = s => { const a = String(s).match(RE_ANO); return a ? a[a.length - 1] : null; };

function colunasDe(valores, textos) {
  const cols = agrupaX(valores.flatMap(l => l.nums.map(n => n.x)), 10).filter(c => c.n >= 2 || valores.length < 3);
  for (const l of valores) {
    l.valores = cols.map(() => null);
    for (const n of l.nums) {
      let melhor = -1, dist = Infinity;
      cols.forEach((c, i) => { const d = Math.abs(c.x - n.x); if (d < dist) { dist = d; melhor = i; } });
      if (melhor >= 0 && dist <= 30) l.valores[melhor] = n.v;
    }
  }
  const prim = valores[0];
  const cab = prim ? textos.filter(t => t.pagina === prim.pagina && t.y < prim.y).sort((a, b) => b.y - a.y) : [];
  return cols.map(c => {
    let titulo = '';
    for (const t of cab) {
      const b = t.blocos.find(b => Math.abs(b.x + b.w - c.x) <= 30 || (b.x - 5 <= c.x && c.x <= b.x + b.w + 5));
      if (b) { titulo = b.str.trim(); break; }
    }
    return { titulo, ano: ultimoAno(titulo) };
  });
}

function niveis(valores) {
  const comCodigo = valores.filter(l => l.codigo && l.codigo.includes('.')).length;
  if (comCodigo >= valores.length * 0.6) {
    const seg = l => l.codigo ? l.codigo.split('.').length : 1;
    const min = Math.min(...valores.map(seg));
    valores.forEach(l => { l.nivel = seg(l) - min; });
    return true;
  }
  const xs = valores.filter(l => l.x != null).map(l => l.x);
  const grupos = agrupaX(xs, 2);
  if (grupos.length < 2) return false;
  valores.forEach(l => { const i = grupos.findIndex(g => l.x != null && l.x >= g.min - 0.01 && l.x <= g.max + 0.01); l.nivel = Math.max(0, i); });
  return true;
}

function arvorePorNivel(linhas) {
  const pilha = [];
  for (const l of linhas) {
    while (pilha.length && pilha[pilha.length - 1].nivel >= l.nivel) pilha.pop();
    l.pai = pilha.length ? pilha[pilha.length - 1].id : null;
    pilha.push(l);
  }
}

function arvorePorSoma(linhas, inteiros) {
  for (let i = linhas.length - 1; i >= 0; i--) {
    const L = linhas[i];
    if (L.tipo === 'total' || !L.valores.some(v => v != null)) continue;
    const filhos = [];
    for (let j = i + 1; j < linhas.length && filhos.length < 40; j++) {
      const F = linhas[j];
      if (F.pai != null) continue;
      if (F.tipo !== 'conta') break;
      if (L.tipo === 'conta' && L.propria && F.propria && F.propria !== L.propria && !CRUZADAS.has(F.propria)) break;
      filhos.push(F);
      const tol = inteiros ? Math.max(1, filhos.length * 0.51) : 0.011 * filhos.length;
      const confere = L.valores.every((v, c) => v == null || Math.abs(filhos.reduce((a, f) => a + (f.valores[c] ?? 0), 0) - v) <= tol);
      if (confere) { filhos.forEach(f => { f.pai = L.id; }); break; }
    }
  }
}

const temCentavos = paginas => paginas.reduce((n, pg) => n + pg.itens.reduce((a, i) => a + achaNumeros(i.str).length, 0), 0);

export function interpretaDre(paginas: any[]): any {
  const semTexto = !paginas.some(p => p.itens.length);
  const inteiros = !semTexto && temCentavos(paginas) < 3;
  const { valores, textos } = montaLinhas(paginas, inteiros);
  const colunas = colunasDe(valores, textos);

  const linhas = valores.map((l, id) => ({ id, ...l, ...reconhece(l.norm), pai: null, filhos: [] }));
  if (linhas.length && niveis(linhas)) arvorePorNivel(linhas); else arvorePorSoma(linhas, inteiros);
  linhas.forEach(l => { if (l.pai != null) linhas[l.pai].filhos.push(l.id); });

  for (const l of linhas) {
    const pai = l.pai != null ? linhas[l.pai] : null;
    l.prof = pai ? pai.prof + 1 : 0;
    if (l.tipo !== 'conta') { l.categoria = null; continue; }
    const herdada = pai && pai.tipo === 'conta' ? pai.categoria : null;
    l.categoria = l.propria && (CRUZADAS.has(l.propria) || !herdada) ? l.propria : herdada ?? l.propria;
  }

  let neg = 0, pos = 0;
  const dc = linhas.some(l => l.nums.some(n => n.dc));
  for (const l of linhas) {
    if (l.tipo !== 'conta' || !l.categoria || CREDITO.has(l.categoria) || l.categoria === 'resfin' || l.categoria === 'outras') continue;
    for (const v of l.valores) if (v < 0) neg++; else if (v > 0) pos++;
  }
  const convencao = !dc && pos > neg ? 'natureza' : 'sinal';

  const txt = textos.map(t => t.rotulo || t.blocos.map(b => b.str).join(' '));
  const tudo = normaliza([...txt, ...linhas.map(l => l.rotulo)].join(' \n '));
  const bruto = textos.map(t => t.blocos.map(b => b.str).join('  ')).join('\n');
  const empresa = (txt.map(s => s.match(/^\s*(?:empresa|raz[aã]o social|entidade|nome empresarial)\s*:?\s*(.+)$/i)).find(Boolean)?.[1] || '').trim().slice(0, 120);
  const cnpj = bruto.match(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/)?.[0] || '';
  const per = bruto.match(/(\d{2}\/\d{2}\/\d{4})\s*(?:a|à|até|ate|-|–)\s*(\d{2}\/\d{2}\/\d{4})/i);
  const fim = per?.[2] || bruto.match(/(?:em|até|ate|findo em|encerrado em)\s+(\d{2}\/\d{2}\/\d{4})/i)?.[1] || '';
  const ano = fim ? fim.slice(-4) : (tudo.match(/exercicio( social)?( de)? ((19|20)\d{2})\b/)?.[3] || ultimoAno(tudo) || null);
  const periodo = per ? `${per[1]} a ${per[2]}` : fim ? `até ${fim}` : '';
  const unidade = /\bem (r )?mil(hares)?\b|\br mil\b|\bem r 1 000\b|\bvalores em milhares\b|\bem milhares de reais\b/.test(tudo) ? 'mil' : 'reais';

  colunas.forEach(c => { if (!c.ano && (colunas.length === 1 || /atual|acumulad|exercicio/i.test(normaliza(c.titulo)))) c.ano = ano; });

  return {
    linhas: linhas.map(l => ({
      id: l.id, rotulo: l.rotulo, prof: l.prof, tipo: l.tipo, total: l.total || null, valores: l.valores,
      pai: l.pai, filhos: l.filhos, sugestao: l.tipo === 'conta' ? l.categoria : null, natureza: natureza(l),
    })),
    colunas, empresa, cnpj, periodo, ano, unidade, convencao, inteiros, semTexto,
  };
}

function natureza(l) {
  const n = l.norm;
  if (l.tipo !== 'conta') return /prejuizo/.test(n) && !/lucro/.test(n) ? -1 : 1;
  if (/^\s*\(\s*-\s*\)|^\s*[-−–]\s/.test(l.rotulo) || /^deduc|^custo|despesa|^perda|imposto|tributo|contribuic|deprecia|amortiza|juros (passivos|pagos)/.test(n)) return -1;
  if (/receita|ganho|recupera|revers|rendimento|juros (ativos|recebidos)|descontos obtidos|^venda|faturamento|prestacao/.test(n)) return 1;
  if (!l.categoria || l.categoria === 'resfin') return 1;
  return CREDITO.has(l.categoria) ? 1 : -1;
}

export function sugereAlvos(m: any, id: any = {}) {
  const a0 = String(id.ano0 ?? '').trim(), a1 = String(id.ano1 ?? '').trim();
  const alvos = m.colunas.map(() => null);
  m.colunas.forEach((c, i) => { if (c.ano && c.ano === a1) alvos[i] = 1; else if (c.ano && c.ano === a0) alvos[i] = 0; });
  if (alvos.some(a => a != null)) return alvos;
  if (m.colunas.length === 1) {
    const c = m.colunas[0];
    return [c.ano && /^\d{4}$/.test(a1) && Number(c.ano) === Number(a1) - 1 ? 0 : 1];
  }
  const anos = m.colunas.map(c => Number(c.ano) || 0), maior = Math.max(...anos);
  if (maior) {
    alvos[anos.indexOf(maior)] = 1;
    const ant = anos.indexOf(maior - 1);
    if (ant >= 0) alvos[ant] = 0;
    return alvos;
  }
  const atual = m.colunas.findIndex(c => /atual/i.test(c.titulo));
  alvos[atual >= 0 ? atual : 0] = 1;
  return alvos;
}

const NOMES_TOTAIS = { RL: 'Receita líquida', LB: 'Lucro bruto', LAIR: 'Resultado antes do IR e CSLL', LL: 'Lucro líquido' };
const arred = (v, d = 2) => { const p = 10 ** d, r = Math.round(v * p) / p; return r === 0 ? 0 : r; };
export const texto = v => arred(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

export function apuraDre(m: any, { destinos = {}, coluna = 0, escala = 1000 }: any = {}): any {
  const val = l => l.valores[coluna];
  const s = l => {
    const v = val(l);
    if (v == null) return 0;
    if (m.convencao !== 'natureza') return v;
    if (l.filhos.length) {
      const f = l.filhos.reduce((a, id) => a + s(m.linhas[id]), 0);
      if (Math.min(Math.abs(f - v), Math.abs(f + v)) <= 0.011 * l.filhos.length + (m.inteiros ? 1 : 0)) return Math.abs(f - v) <= Math.abs(f + v) ? v : -v;
    }
    return v * l.natureza;
  };
  const soma = Object.fromEntries(DREK.map(k => [k, 0]));
  const fontes = Object.fromEntries(DREK.map(k => [k, []]));
  const naoLancadas = [];

  for (const l of m.linhas) {
    if (l.tipo !== 'conta') continue;
    const contrib = s(l) - l.filhos.reduce((a, id) => a + s(m.linhas[id]), 0);
    if (Math.abs(contrib) < 0.005) continue;
    let d = destinos[l.id];
    if (d === 'resfin') d = contrib >= 0 ? 'recfin' : 'despfin';
    if (!d || !(d in soma)) { naoLancadas.push({ id: l.id, rotulo: l.rotulo, valor: contrib }); continue; }
    soma[d] += contrib;
    fontes[d].push({ id: l.id, rotulo: l.rotulo, valor: contrib });
  }
  const reais = Object.fromEntries(DREK.map(k => [k, CREDITO.has(k) ? soma[k] : -soma[k]]));

  const tot: any = {};
  for (const l of m.linhas) if (l.tipo === 'total' && !(l.total in tot) && val(l) != null) tot[l.total] = m.convencao === 'natureza' ? val(l) * l.natureza : val(l);

  const derivados: any = {};
  const deriva = (k, v) => { if (Math.abs(v) >= 0.005) { reais[k] = v; derivados[k] = true; } };
  if (!fontes.ded.length && tot.RL != null && fontes.rb.length) deriva('ded', reais.rb - tot.RL);
  if (!fontes.cmv.length && tot.LB != null) deriva('cmv', (tot.RL ?? reais.rb - reais.ded) - tot.LB);
  if (!fontes.ir.length && tot.LAIR != null && tot.LL != null) deriva('ir', tot.LAIR - tot.LL);

  const r = calc(reais);
  const tol = m.inteiros ? 2 : 0.05;
  const conferencias = Object.entries(NOMES_TOTAIS).filter(([k]) => tot[k] != null)
    .map(([k, nome]) => ({ k, nome, pdf: tot[k], apurado: r[k], ok: Math.abs(r[k] - tot[k]) <= tol }));

  const valores = Object.fromEntries(DREK.map(k => [k, arred(reais[k] / escala)]));
  return {
    valores, textos: Object.fromEntries(DREK.map(k => [k, texto(valores[k])])),
    reais, fontes, derivados, conferencias, naoLancadas, temValores: m.linhas.some(l => val(l) != null),
  };
}
