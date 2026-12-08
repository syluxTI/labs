#!/usr/bin/env node
// ============================================================================
// BRL Labs — monta o .xlsx da auditoria de um cliente
// ============================================================================
// Pega os CSV que você baixou do SQL Editor (scripts/auditoria-cliente.sql) e
// devolve UMA planilha com uma aba por assunto, cabeçalho formatado, filtro em
// cada coluna e as datas como data de verdade (dá para ordenar).
//
// COMO USAR
//   1. Rode o BLOCO 2 de scripts/auditoria-cliente.sql no SQL Editor do
//      Supabase e clique em "Download CSV". Esse é o único arquivo obrigatório
//      — ele já traz identidade, resumo e a linha do tempo inteira.
//   2. (opcional) Rode as consultas do BLOCO 3 que interessarem e baixe o CSV
//      de cada uma.
//   3. node scripts/relatorio-cliente-xlsx.mjs \
//        --bloco2 ~/Downloads/lyana-bloco2.csv \
//        --aba "Diagnóstico=~/Downloads/lyana-31.csv" \
//        --aba "Trilhas=~/Downloads/lyana-33.csv" \
//        --nome "Lyana Azevedo" \
//        -o relatorio-lyana.xlsx
//
// O .xlsx sai via LibreOffice (soffice), que já vem instalado nesta máquina —
// é ele quem escreve o arquivo final, então o resultado abre no Excel sem
// aviso de reparo. Sem soffice, cai no pacote `xlsx` do projeto (mesmos dados,
// sem formatação).
// ============================================================================

import { readFileSync, writeFileSync, existsSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve, basename } from 'node:path';

// ── CSV ─────────────────────────────────────────────────────────────────────
// Parser próprio: o campo `linha` do relatório é JSON, cheio de vírgulas,
// aspas e quebras de linha dentro de aspas. split(',') não serve.
function parseCsv(texto) {
  const linhas = [];
  let campo = '';
  let registro = [];
  let aspas = false;
  const s = texto.replace(/^﻿/, '');

  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (aspas) {
      if (c === '"') {
        if (s[i + 1] === '"') { campo += '"'; i++; }
        else aspas = false;
      } else campo += c;
    } else if (c === '"') {
      aspas = true;
    } else if (c === ',') {
      registro.push(campo); campo = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      registro.push(campo); campo = '';
      if (registro.length > 1 || registro[0] !== '') linhas.push(registro);
      registro = [];
    } else campo += c;
  }
  if (campo !== '' || registro.length) { registro.push(campo); linhas.push(registro); }
  return linhas;
}

// ── FODS (ODS em XML plano) ─────────────────────────────────────────────────
const esc = (t) => String(t ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  // caracteres de controle quebram o XML e aparecem em texto colado pelo cliente
  .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');

// O Postgres exporta o fuso com DOIS dígitos ("+00"), não quatro. Exigir
// "+0000" faria toda data virar texto, e texto não ordena como data no Excel.
const ISO = /^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?)?([+-]\d{2}(:?\d{2})?|Z)?$/;

function tipoDaCelula(valor, coluna) {
  if (valor === '' || valor == null) return { tipo: 'vazio' };
  if (ISO.test(valor.trim())) {
    // O Excel não guarda fuso: normaliza para o horário local do carimbo.
    const iso = valor.trim().replace(' ', 'T').replace(/([+-]\d{2}(:?\d{2})?|Z)$/, '');
    return { tipo: 'data', valor: iso.length === 10 ? iso : iso.slice(0, 19) };
  }
  // Só trata como número o que é número inteiro/decimal puro: id, cnpj e
  // telefone precisam continuar texto (senão o Excel come o zero à esquerda).
  if (/^-?\d{1,9}([.]\d+)?$/.test(valor.trim()) && !/^0\d/.test(valor.trim())
      && !/(id|cnpj|cpf|telefone|phone)/i.test(coluna || '')) {
    return { tipo: 'numero', valor: valor.trim() };
  }
  return { tipo: 'texto', valor };
}

function celula(valor, coluna, estilo) {
  const t = tipoDaCelula(valor, coluna);
  const st = estilo ? ` table:style-name="${estilo}"` : '';
  if (t.tipo === 'vazio') return `<table:table-cell${st}/>`;
  if (t.tipo === 'data') {
    return `<table:table-cell${st || ' table:style-name="ceData"'} office:value-type="date" office:date-value="${t.valor}"><text:p>${esc(valor)}</text:p></table:table-cell>`;
  }
  if (t.tipo === 'numero') {
    return `<table:table-cell${st} office:value-type="float" office:value="${t.valor}"><text:p>${esc(valor)}</text:p></table:table-cell>`;
  }
  // Texto longo (JSON, transcrição) vira várias linhas dentro da célula.
  const paragrafos = String(t.valor).split('\n').map((p) => `<text:p>${esc(p)}</text:p>`).join('');
  return `<table:table-cell${st} office:value-type="string">${paragrafos}</table:table-cell>`;
}

function larguraDaColuna(nome, amostras) {
  const maior = Math.max(String(nome).length, ...amostras.map((v) => Math.min(String(v ?? '').length, 120)));
  const cm = Math.min(Math.max(maior * 0.22, 2.2), 18);
  return cm.toFixed(2) + 'cm';
}

function aba(nome, cabecalho, linhas, opcoes = {}) {
  const cols = cabecalho.map((h, i) => {
    const amostras = linhas.slice(0, 200).map((l) => l[i]);
    return `<style:style style:name="co-${esc(nome)}-${i}" style:family="table-column"><style:table-column-properties style:column-width="${larguraDaColuna(h, amostras)}"/></style:style>`;
  });

  const corpo = [
    `<table:table table:name="${esc(nome)}" table:style-name="ta1">`,
    ...cabecalho.map((_, i) => `<table:table-column table:style-name="co-${esc(nome)}-${i}" table:default-cell-style-name="ceTexto"/>`),
    '<table:table-header-rows>',
    `<table:table-row>${cabecalho.map((h) => `<table:table-cell table:style-name="ceCabecalho" office:value-type="string"><text:p>${esc(h)}</text:p></table:table-cell>`).join('')}</table:table-row>`,
    '</table:table-header-rows>',
    ...linhas.map((l) => `<table:table-row>${cabecalho.map((h, i) => celula(l[i], h)).join('')}</table:table-row>`),
    ...(opcoes.total ? [opcoes.total] : []),
    '</table:table>',
  ].join('');

  return { cols: cols.join(''), corpo, filtro: opcoes.semFiltro ? null : { nome, colunas: cabecalho.length, linhas: linhas.length } };
}

function montarFods(abas) {
  const estilosCol = abas.map((a) => a.cols).join('');
  const tabelas = abas.map((a) => a.corpo).join('');
  const filtros = abas
    .map((a) => a.filtro)
    .filter(Boolean)
    // O nome importa: só com `__Anonymous_Sheet_DB__<n>` o LibreOffice exporta
    // isto como autoFilter de verdade no xlsx. Com nome próprio, some.
    .map((f, i) => `<table:database-range table:name="__Anonymous_Sheet_DB__${i}" table:display-filter-buttons="true" table:target-range-address="'${esc(f.nome)}'.A1:'${esc(f.nome)}'.${colLetra(f.colunas - 1)}${f.linhas + 1}"/>`)
    .join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<office:document
  xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0"
  xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
  xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"
  xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
  xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"
  xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"
  xmlns:number="urn:oasis:names:tc:opendocument:xmlns:datastyle:1.0"
  xmlns:of="urn:oasis:names:tc:opendocument:xmlns:of:1.2"
  office:version="1.3"
  office:mimetype="application/vnd.oasis.opendocument.spreadsheet">
<office:font-face-decls>
  <style:font-face style:name="Arial" svg:font-family="Arial" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0"/>
</office:font-face-decls>
<office:styles>
  <style:default-style style:family="table-cell">
    <style:text-properties style:font-name="Arial" fo:font-size="10pt"/>
  </style:default-style>
  <number:date-style style:name="nDataHora">
    <number:year number:style="long"/><number:text>-</number:text>
    <number:month number:style="long"/><number:text>-</number:text>
    <number:day number:style="long"/><number:text> </number:text>
    <number:hours number:style="long"/><number:text>:</number:text>
    <number:minutes number:style="long"/>
  </number:date-style>
</office:styles>
<office:automatic-styles>
  <style:style style:name="ta1" style:family="table"><style:table-properties table:display="true"/></style:style>
  <style:style style:name="ceCabecalho" style:family="table-cell">
    <style:table-cell-properties fo:background-color="#1f3864" fo:padding="0.1cm" style:vertical-align="middle"/>
    <style:text-properties style:font-name="Arial" fo:font-weight="bold" fo:color="#ffffff" fo:font-size="10pt"/>
  </style:style>
  <style:style style:name="ceTexto" style:family="table-cell">
    <style:table-cell-properties style:vertical-align="top" fo:wrap-option="wrap"/>
    <style:text-properties style:font-name="Arial" fo:font-size="10pt"/>
  </style:style>
  <style:style style:name="ceData" style:family="table-cell" style:data-style-name="nDataHora">
    <style:table-cell-properties style:vertical-align="top"/>
    <style:text-properties style:font-name="Arial" fo:font-size="10pt"/>
  </style:style>
  <style:style style:name="ceTitulo" style:family="table-cell">
    <style:text-properties style:font-name="Arial" fo:font-weight="bold" fo:font-size="13pt"/>
  </style:style>
  <style:style style:name="ceNegrito" style:family="table-cell">
    <style:text-properties style:font-name="Arial" fo:font-weight="bold"/>
  </style:style>
  ${estilosCol}
</office:automatic-styles>
<office:body><office:spreadsheet>
${tabelas}
${filtros ? `<table:database-ranges>${filtros}</table:database-ranges>` : ''}
</office:spreadsheet></office:body>
</office:document>`;
}

function colLetra(i) {
  let s = '';
  for (let n = i; n >= 0; n = Math.floor(n / 26) - 1) s = String.fromCharCode(65 + (n % 26)) + s;
  return s;
}

// ── Argumentos ──────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const opt = (nome, curto) => {
  const i = args.findIndex((a) => a === `--${nome}` || (curto && a === `-${curto}`));
  return i >= 0 ? args[i + 1] : null;
};
const todos = (nome) => args.reduce((acc, a, i) => (a === `--${nome}` ? [...acc, args[i + 1]] : acc), []);

const arqBloco2 = opt('bloco2');
const nomeCliente = opt('nome') || 'cliente';
const saida = opt('saida', 'o') || `relatorio-${nomeCliente.toLowerCase().replace(/\s+/g, '-')}.xlsx`;
const abasExtras = todos('aba');

if (!arqBloco2 || !existsSync(arqBloco2)) {
  console.error(`
Falta o CSV do BLOCO 2.

  node scripts/relatorio-cliente-xlsx.mjs --bloco2 <arquivo.csv> [--nome "Lyana Azevedo"]
       [--aba "Diagnóstico=arquivo.csv"] [--aba "Trilhas=outro.csv"] [-o saida.xlsx]

Baixe o CSV rodando o BLOCO 2 de scripts/auditoria-cliente.sql no SQL Editor
do Supabase e clicando em "Download CSV".
`);
  process.exit(1);
}

// ── Monta as abas ───────────────────────────────────────────────────────────
const dados = parseCsv(readFileSync(resolve(arqBloco2), 'utf8'));
if (dados.length < 2) { console.error('CSV do BLOCO 2 veio vazio.'); process.exit(1); }

const cab = dados[0].map((h) => h.trim());
const iSecao = cab.indexOf('secao');
if (iSecao < 0) {
  console.error(`CSV não parece ser o do BLOCO 2 (não achei a coluna "secao"). Colunas: ${cab.join(', ')}`);
  process.exit(1);
}
const corpo = dados.slice(1);
const daSecao = (p) => corpo.filter((l) => (l[iSecao] || '').startsWith(p));

const semSecao = (linhas) => linhas.map((l) => l.filter((_, i) => i !== iSecao));
const cabSemSecao = cab.filter((_, i) => i !== iSecao);

const identidade = daSecao('0');
const resumo = daSecao('1');
const acoes = daSecao('2');

const abas = [];

// Leia-me
const iLinha = cab.indexOf('linha');
const jsonIdentidade = identidade[0] ? identidade[0][iLinha] : '';
let ident = {};
try { ident = JSON.parse(jsonIdentidade); } catch { /* segue sem */ }

const leiaMe = [
  ['Relatório de atividade — BRL Labs', ''],
  ['', ''],
  ['Cliente', nomeCliente],
  ['Nomes encontrados no banco', (ident.nomes || []).join(' · ')],
  ['E-mails', (ident.emails || []).join(' · ')],
  ['Telefones', (ident.telefones || []).join(' · ')],
  ['user_id', (ident.user_ids || []).join(' · ')],
  ['company_id', (ident.company_ids || []).join(' · ')],
  ['Identidade encontrada em', (ident.achado_em || []).join(' · ')],
  ['Avisos da varredura', (ident.avisos || []).join(' · ') || '(nenhum)'],
  ['', ''],
  ['Origem dos dados', 'scripts/auditoria-cliente.sql, BLOCO 2 — varredura dos 12 schemas'],
  ['Arquivo de origem', basename(arqBloco2)],
  ['Registros na linha do tempo', String(acoes.length)],
  ['Filtros', 'As abas de dados já vêm com filtro em cada coluna (seta no cabeçalho).'],
  ['Congelar cabeçalho', 'Excel: Exibir › Congelar Painéis › Congelar Linha Superior.'],
  ['', ''],
  ['COMO LER A COLUNA "vinculo"', ''],
  ['pessoa · <coluna>', 'O uuid dela está na linha. É ação dela.'],
  ['empresa · <coluna>', 'É da empresa dela — pode ter sido o CS quem escreveu.'],
  ['e-mail / telefone · <coluna>', 'Casou pelo contato, sem uuid (contrato, convite, lead).'],
  ['via <tabela>.<coluna>', 'Veio pendurado num registro dela, descendo a chave estrangeira.'],
  ['', ''],
  ['O QUE O BANCO NÃO GUARDA', ''],
  ['Navegação', 'Abrir página ou ler mensagem sem marcar não vira registro.'],
  ['Versões antigas', 'Resposta corrigida substitui a anterior.'],
  ['Dados apagados', 'Um reset de diagnóstico/trilha remove o histórico.'],
  ['Fora do banco', 'Google Agenda, gravações no Drive, WhatsApp e e-mails.'],
];
abas.push(aba('Leia-me', ['Campo', 'Valor'], leiaMe, { semFiltro: true }));

// Resumo — com total somado por fórmula
if (resumo.length) {
  const linhasResumo = semSecao(resumo);
  const iLinhaCol = cabSemSecao.indexOf('linha');
  // extrai "linhas" do json para uma coluna própria, que dá para somar
  const cabResumo = [...cabSemSecao.slice(0, iLinhaCol), 'registros', 'periodo'];
  const corpoResumo = linhasResumo.map((l) => {
    let j = {};
    try { j = JSON.parse(l[iLinhaCol]); } catch { /* segue */ }
    const periodo = j.primeira && j.ultima
      ? `${String(j.primeira).slice(0, 10)} → ${String(j.ultima).slice(0, 10)}`
      : '(sem data)';
    return [...l.slice(0, iLinhaCol), String(j.linhas ?? ''), periodo];
  });
  const colTotal = colLetra(cabResumo.length - 2);
  const total = `<table:table-row>`
    + `<table:table-cell table:style-name="ceNegrito" office:value-type="string"><text:p>TOTAL</text:p></table:table-cell>`
    + Array(cabResumo.length - 3).fill('<table:table-cell/>').join('')
    // Sem office:value: um valor em cache seria preservado como está (e ficaria
    // 0 para sempre). Sem ele, o LibreOffice é obrigado a calcular na conversão.
    + `<table:table-cell table:style-name="ceNegrito" table:formula="of:=SUM([.${colTotal}2:.${colTotal}${corpoResumo.length + 1}])"/>`
    + `<table:table-cell/></table:table-row>`;
  abas.push(aba('Resumo', cabResumo, corpoResumo, { total }));
}

// Linha do tempo
if (acoes.length) {
  abas.push(aba('Linha do tempo', cabSemSecao, semSecao(acoes)));
}

// Abas extras (consultas do BLOCO 3)
const nomesExtras = [];
for (const par of abasExtras) {
  const eq = par.indexOf('=');
  const nome = (eq > 0 ? par.slice(0, eq) : basename(par)).slice(0, 31);
  const arq = eq > 0 ? par.slice(eq + 1) : par;
  if (!existsSync(arq)) { console.error(`aviso: aba "${nome}" ignorada, arquivo não encontrado: ${arq}`); continue; }
  const d = parseCsv(readFileSync(resolve(arq), 'utf8'));
  if (d.length < 2) { console.error(`aviso: aba "${nome}" ignorada, CSV vazio`); continue; }
  abas.push(aba(nome, d[0].map((h) => h.trim()), d.slice(1)));
  nomesExtras.push(nome);
}

// ── Escreve ─────────────────────────────────────────────────────────────────
const tmp = mkdtempSync(join(tmpdir(), 'brl-xlsx-'));
const fods = join(tmp, 'relatorio.fods');
writeFileSync(fods, montarFods(abas), 'utf8');

let ok = false;
try {
  execFileSync('soffice', ['--headless', '--convert-to', 'xlsx', '--outdir', tmp, fods],
    { stdio: 'pipe', timeout: 120000 });
  const gerado = join(tmp, 'relatorio.xlsx');
  if (existsSync(gerado)) { renameSync(gerado, resolve(saida)); ok = true; }
} catch (e) {
  console.error(`aviso: LibreOffice não converteu (${e.message.split('\n')[0]}). Usando o pacote xlsx, sem formatação.`);
}

if (!ok) {
  const { utils, writeFile } = await import('xlsx');
  const wb = utils.book_new();
  // refaz a partir dos mesmos dados, em texto puro
  const puras = [['Leia-me', ['Campo', 'Valor'], leiaMe]];
  if (resumo.length) puras.push(['Resumo', cabSemSecao, semSecao(resumo)]);
  if (acoes.length) puras.push(['Linha do tempo', cabSemSecao, semSecao(acoes)]);
  for (const [nome, c, l] of puras) {
    utils.book_append_sheet(wb, utils.aoa_to_sheet([c, ...l]), nome.slice(0, 31));
  }
  writeFile(wb, resolve(saida));
}

rmSync(tmp, { recursive: true, force: true });
console.log(`✓ ${saida}`);
// conta o que ENTROU, não o que foi pedido: aba com arquivo faltando é ignorada
console.log(`  ${abas.length} aba(s): ${['Leia-me', 'Resumo', 'Linha do tempo'].slice(0, abas.length - nomesExtras.length).join(', ')}${nomesExtras.length ? ' + ' + nomesExtras.join(', ') : ''}`);
console.log(`  ${acoes.length} registro(s) na linha do tempo`);
