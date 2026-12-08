export const HTML = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Calculadora de Precificação para Clínicas Médicas</title>
<style>
  :root{
    --brand:#2B2B2B;
    --brand-dark:#161616;
    --brand-light:#fff6d6;
    --accent:#FFCD01;
    --ink:#2B2B2B;
    --muted:#6b6b6b;
    --line:#e4e4e4;
    --bg:#f5f5f4;
    --card:#ffffff;
    --danger:#c0392b;
    --ok:#2B2B2B;
    --radius:14px;
    --shadow:0 2px 18px rgba(0,0,0,.08);
  }
  *{box-sizing:border-box}
  body{
    margin:0;font-family:"Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif;
    background:var(--bg);color:var(--ink);line-height:1.5;-webkit-font-smoothing:antialiased;
  }
  header.top{
    background:linear-gradient(135deg,var(--brand-dark),var(--brand));color:#fff;
    padding:28px 20px;text-align:center;border-bottom:4px solid var(--accent);
  }
  header.top h1{margin:6px 0 4px;font-size:26px;font-weight:800}
  header.top p{margin:0;opacity:.92;font-size:15px;max-width:680px;margin:0 auto}
  .wrap{max-width:1080px;margin:0 auto;padding:22px 16px 60px}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:18px}
  @media(max-width:820px){.grid{grid-template-columns:1fr}}
  .card{
    background:var(--card);border:1px solid var(--line);border-radius:var(--radius);
    padding:20px;box-shadow:var(--shadow);margin-bottom:18px;
  }
  .card h2{
    margin:0 0 4px;font-size:17px;display:flex;align-items:center;gap:9px;
  }
  .card h2 .n{
    background:var(--accent);color:var(--brand-dark);width:26px;height:26px;border-radius:50%;
    display:inline-flex;align-items:center;justify-content:center;font-size:14px;font-weight:800;flex:none;
  }
  .card .hint{color:var(--muted);font-size:13px;margin:0 0 14px}
  .field{margin-bottom:12px}
  .field label{display:block;font-size:13.5px;font-weight:600;margin-bottom:4px}
  .field small{display:block;color:var(--muted);font-weight:400;font-size:12px;margin-top:2px}
  .inputbox{position:relative;display:flex;align-items:center}
  .inputbox .pre{position:absolute;left:11px;color:var(--muted);font-size:14px;pointer-events:none}
  .inputbox .suf{position:absolute;right:11px;color:var(--muted);font-size:14px;pointer-events:none}
  input[type=number],input[type=text]{
    width:100%;padding:10px 12px;border:1.5px solid var(--line);border-radius:9px;
    font-size:15px;background:#fbfdfd;transition:border .15s;color:var(--ink);
  }
  input.cur{padding-left:34px}
  input.pct{padding-right:30px}
  input:focus{outline:none;border-color:var(--brand);background:#fff}
  .row2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .subtotal{
    margin-top:6px;padding-top:10px;border-top:1px dashed var(--line);
    display:flex;justify-content:space-between;font-size:14px;font-weight:600;color:var(--brand-dark)
  }
  .results{position:sticky;top:14px}
  .result-head{
    background:linear-gradient(135deg,var(--brand),var(--brand-dark));color:#fff;
    border-radius:var(--radius) var(--radius) 0 0;padding:18px 20px;
  }
  .result-head h2{margin:0;color:#fff;font-size:16px}
  .result-head .n{background:rgba(255,255,255,.2)}
  .result-body{
    background:var(--card);border:1px solid var(--line);border-top:none;
    border-radius:0 0 var(--radius) var(--radius);padding:6px 20px 20px;box-shadow:var(--shadow)
  }
  .price-hero{text-align:center;padding:16px 12px 14px;margin:8px 0 14px;background:var(--brand-light);border:1px solid #f0e3a8;border-radius:12px}
  .price-hero .lbl{font-size:13px;color:var(--brand-dark);text-transform:uppercase;letter-spacing:.6px;font-weight:800}
  .price-hero .val{font-size:42px;font-weight:800;color:var(--brand-dark);line-height:1.1;margin:4px 0}
  .price-hero .sub{font-size:13px;color:var(--muted)}
  .metric{display:flex;justify-content:space-between;align-items:baseline;padding:9px 0;border-bottom:1px dashed var(--line);font-size:14px}
  .metric:last-child{border-bottom:none}
  .metric .k{color:var(--muted)}
  .metric .v{font-weight:700;font-size:15px}
  .metric .v.big{color:var(--brand-dark)}
  .twocol{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:14px 0}
  .mini{
    background:var(--brand-light);border-radius:10px;padding:12px;text-align:center
  }
  .mini .t{font-size:12px;color:var(--brand-dark);font-weight:700;text-transform:uppercase;letter-spacing:.4px}
  .mini .b{font-size:22px;font-weight:800;color:var(--brand-dark);margin-top:3px}
  .mini .c{font-size:11.5px;color:var(--muted);margin-top:2px}
  .alert{
    background:#fff7e6;border:1px solid #ffe2a8;border-radius:10px;padding:11px 13px;
    font-size:13px;color:#8a6300;margin-top:12px;display:none
  }
  .alert.show{display:block}
  table{width:100%;border-collapse:collapse;font-size:14px}
  th,td{padding:9px 8px;text-align:left;border-bottom:1px solid var(--line)}
  th{font-size:12px;text-transform:uppercase;letter-spacing:.4px;color:var(--muted);font-weight:700}
  td input{padding:7px 9px;font-size:14px}
  td.price{font-weight:800;color:var(--brand-dark);font-size:16px;white-space:nowrap}
  .btn{
    border:none;border-radius:9px;padding:10px 16px;font-size:14px;font-weight:700;cursor:pointer;
    background:var(--brand);color:#fff;transition:filter .15s
  }
  .btn:hover{filter:brightness(1.07)}
  .btn.ghost{background:#fff;color:var(--brand);border:1.5px solid var(--brand)}
  .btn.sm{padding:6px 11px;font-size:13px}
  .toolbar{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}
  .del{color:var(--danger);cursor:pointer;font-weight:700;background:none;border:none;font-size:18px;line-height:1}
  .footnote{font-size:12.5px;color:var(--muted);margin-top:8px}
  .badge{display:inline-block;background:var(--brand-light);color:var(--brand-dark);font-size:11px;font-weight:700;padding:2px 8px;border-radius:20px;margin-left:6px}
  footer{text-align:center;color:var(--muted);font-size:12.5px;padding:24px 16px 40px}
  .explain{background:#f0f6f5;border-left:3px solid var(--brand);padding:12px 14px;border-radius:0 8px 8px 0;font-size:13px;color:var(--muted);margin-top:10px}
  .explain b{color:var(--ink)}
  @media print{
    body{background:#fff}
    .no-print{display:none!important}
    .card,.result-body{box-shadow:none;border-color:#ccc}
    header.top{background:var(--brand)!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  }
</style>
</head>
<body>

<header class="top">
  <h1>Calculadora de Precificação para Clínicas Médicas</h1>
  <p>Descubra o preço mínimo e o preço ideal das suas consultas e procedimentos com base na arquitetura real de receita da sua clínica. Preencha os campos — o cálculo é automático.</p>
</header>

<div class="wrap">

  <div class="grid">
    <div>

      <div class="card">
        <h2><span class="n">1</span> Capacidade da sua agenda</h2>
        <p class="hint">Quantos atendimentos sua estrutura consegue realizar por mês.</p>
        <div class="row2">
          <div class="field">
            <label>Dias de atendimento / mês
              <input type="number" id="dias" value="20" min="1">
              <small>Ex.: 5 dias/semana ≈ 20</small>
            </label>
          </div>
          <div class="field">
            <label>Horas de atendimento / dia
              <input type="number" id="horas" value="6" min="1" step="0.5">
              <small>Horas realmente clínicas</small>
            </label>
          </div>
        </div>
        <div class="row2">
          <div class="field">
            <label>Duração média da consulta (min)
              <input type="number" id="dur" value="40" min="5" step="5">
            </label>
          </div>
          <div class="field">
            <label>Taxa de ocupação da agenda
              <div class="inputbox"><input class="pct" type="number" id="ocup" value="70" min="1" max="100"><span class="suf">%</span></div>
              <small>Quanto da agenda realmente enche</small>
            </label>
          </div>
        </div>
        <div class="subtotal"><span>Atendimentos realistas / mês</span><span id="atendMes">—</span></div>
        <div class="subtotal"><span>Horas faturáveis / mês</span><span id="horasMes">—</span></div>
      </div>

      <div class="card">
        <h2><span class="n">2</span> Custos fixos mensais</h2>
        <p class="hint">O que você paga todo mês, atenda muito ou pouco. Deixe 0 no que não se aplica.</p>
        <div class="row2">
          <div class="field"><label>Aluguel + condomínio<div class="inputbox"><span class="pre">R$</span><input class="cur fixo" type="number" id="f_aluguel" value="4000"></div></label></div>
          <div class="field"><label>Salários da equipe<div class="inputbox"><span class="pre">R$</span><input class="cur fixo" type="number" id="f_equipe" value="3500"></div><small>Secretária, técnico, enfermagem</small></label></div>
        </div>
        <div class="row2">
          <div class="field"><label>Contador<div class="inputbox"><span class="pre">R$</span><input class="cur fixo" type="number" id="f_contador" value="600"></div></label></div>
          <div class="field"><label>Software / prontuário<div class="inputbox"><span class="pre">R$</span><input class="cur fixo" type="number" id="f_software" value="300"></div></label></div>
        </div>
        <div class="row2">
          <div class="field"><label>Marketing<div class="inputbox"><span class="pre">R$</span><input class="cur fixo" type="number" id="f_mkt" value="1500"></div></label></div>
          <div class="field"><label>Contas (luz, água, internet, tel.)<div class="inputbox"><span class="pre">R$</span><input class="cur fixo" type="number" id="f_contas" value="800"></div></label></div>
        </div>
        <div class="row2">
          <div class="field"><label>Limpeza / materiais escritório<div class="inputbox"><span class="pre">R$</span><input class="cur fixo" type="number" id="f_limpeza" value="500"></div></label></div>
          <div class="field"><label>Outros fixos<div class="inputbox"><span class="pre">R$</span><input class="cur fixo" type="number" id="f_outros" value="0"></div></label></div>
        </div>
        <div class="subtotal"><span>Total de custos fixos</span><span id="totFixos">—</span></div>
      </div>

      <div class="card">
        <h2><span class="n">3</span> Seu pró-labore (salário do médico)</h2>
        <p class="hint">Quanto VOCÊ quer receber por mês pelo seu trabalho. Não confunda com o lucro da clínica — isso é o seu salário.</p>
        <div class="field">
          <label>Pró-labore desejado / mês
            <div class="inputbox"><span class="pre">R$</span><input class="cur" type="number" id="prolabore" value="18000"></div>
          </label>
        </div>
      </div>

      <div class="card">
        <h2><span class="n">4</span> Custos variáveis e margem</h2>
        <p class="hint">Percentuais que incidem sobre o valor da consulta + material por atendimento.</p>
        <div class="row2">
          <div class="field"><label>Impostos sobre faturamento<div class="inputbox"><input class="pct" type="number" id="v_imposto" value="8"><span class="suf">%</span></div><small>Simples Nacional costuma ficar entre 6% e 15%</small></label></div>
          <div class="field"><label>Taxa de cartão / maquininha<div class="inputbox"><input class="pct" type="number" id="v_cartao" value="3"><span class="suf">%</span></div></label></div>
        </div>
        <div class="row2">
          <div class="field"><label>Material/insumo por atendimento<div class="inputbox"><span class="pre">R$</span><input class="cur" type="number" id="v_material" value="8"></div><small>Luva, gaze, descartáveis…</small></label></div>
          <div class="field"><label>Margem de lucro desejada<div class="inputbox"><input class="pct" type="number" id="v_margem" value="20"><span class="suf">%</span></div><small>Reserva, reinvestimento, imprevistos</small></label></div>
        </div>
        <div class="explain">
          <b>Como entra a margem:</b> impostos, taxa de cartão e margem são aplicados <i>sobre o preço final</i> (e não sobre o custo), usando markup divisor. Isso evita o erro clássico de "passar imposto por dentro" e acabar com margem menor do que o esperado.
        </div>
      </div>

    </div>

    <div>
      <div class="results">
        <div class="result-head"><h2><span class="n" style="background:rgba(255,255,255,.22)">✓</span> Seu resultado</h2></div>
        <div class="result-body">

          <div class="price-hero">
            <div class="lbl">Preço recomendado da consulta padrão</div>
            <div class="val" id="precoRec">R$ —</div>
            <div class="sub">consulta de <span id="durEcho">40</span> min · já com impostos, cartão e <span id="margemEcho">20</span>% de margem</div>
          </div>

          <div class="metric"><span class="k">Preço mínimo (sem margem) <span class="badge">não cobre menos que isso</span></span><span class="v" id="precoMin">R$ —</span></div>
          <div class="metric"><span class="k">Custo total por atendimento</span><span class="v" id="custoUnit">R$ —</span></div>

          <div class="twocol">
            <div class="mini">
              <div class="t">Modelo A · Custo + Margem</div>
              <div class="b" id="modeloA">R$ —</div>
              <div class="c">preço da consulta padrão</div>
            </div>
            <div class="mini">
              <div class="t">Modelo B · Valor-hora</div>
              <div class="b" id="modeloB">R$ —</div>
              <div class="c"><span id="valorHora">R$ —</span> / hora clínica</div>
            </div>
          </div>

          <div class="metric"><span class="k">Faturamento necessário / mês</span><span class="v big" id="fatMin">R$ —</span></div>
          <div class="metric"><span class="k">Faturamento com a margem / mês</span><span class="v big" id="fatRec">R$ —</span></div>
          <div class="metric"><span class="k">Ponto de equilíbrio</span><span class="v" id="breakeven">—</span></div>

          <div class="alert" id="alertOcup">⚠️ Sua agenda está com ocupação baixa. Se encher mais a agenda, o preço por consulta cai bastante — repare como o número muda ao subir a taxa de ocupação.</div>

          <div class="toolbar no-print">
            <button class="btn" onclick="window.print()">🖨️ Salvar como PDF / Imprimir</button>
            <a class="btn ghost" href="?file=xlsx" download style="text-decoration:none;display:inline-block">⬇️ Baixar versão Excel</a>
            <button class="btn ghost" onclick="resetAll()">↺ Restaurar exemplo</button>
          </div>
        </div>
      </div>
    </div>
  </div>

  <div class="card">
    <h2><span class="n">5</span> Precifique outros procedimentos <span class="badge">pelo valor-hora</span></h2>
    <p class="hint">Cada procedimento tem duração e material diferentes. Aqui a calculadora usa o seu <b>valor-hora</b> para sugerir o preço de cada um automaticamente.</p>
    <table id="procTable">
      <thead>
        <tr>
          <th style="width:38%">Procedimento</th>
          <th style="width:20%">Duração (min)</th>
          <th style="width:22%">Material (R$)</th>
          <th style="width:20%">Preço sugerido</th>
          <th class="no-print"></th>
        </tr>
      </thead>
      <tbody id="procBody"></tbody>
    </table>
    <div class="toolbar no-print">
      <button class="btn sm ghost" onclick="addProc('',30,0)">+ Adicionar procedimento</button>
    </div>
    <p class="footnote">O preço sugerido = (valor-hora × duração) + material, com impostos, cartão e margem por cima. Ajuste conforme valor percebido, concorrência e seu posicionamento.</p>
  </div>

  <div class="card">
    <h2>Como ler este resultado</h2>
    <div class="explain" style="border-color:var(--accent)">
      <b>Preço mínimo</b> é o piso: cobrar abaixo disso significa pagar para trabalhar. <b>Preço recomendado</b> já inclui sua margem de lucro — é a sua meta saudável. O <b>Modelo A (custo + margem)</b> e o <b>Modelo B (valor-hora)</b> partem dos mesmos custos por caminhos diferentes; quando batem, é sinal de consistência. Use o valor-hora para precificar qualquer procedimento novo em segundos.
    </div>
    <p class="footnote" style="margin-top:14px">Esta é uma ferramenta de apoio à decisão. Os números dependem da qualidade dos dados que você inserir e não substituem a análise de um contador.</p>
  </div>

</div>

<footer>
  Ferramenta gratuita de precificação para médicos · feito para você cobrar o quanto vale.
</footer>

<script>
const $ = id => document.getElementById(id);
const BRL = v => isFinite(v) ? v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}) : 'R$ —';

const fixosIds = ['f_aluguel','f_equipe','f_contador','f_software','f_mkt','f_contas','f_limpeza','f_outros'];
const allInputs = ['dias','horas','dur','ocup','prolabore','v_imposto','v_cartao','v_material','v_margem'].concat(fixosIds);

function num(id){ const v = parseFloat($(id).value); return isFinite(v)?v:0; }

function calc(){
  const dias=num('dias'), horas=num('horas'), dur=num('dur'), ocup=num('ocup')/100;
  const maxAtend = dur>0 ? (dias*horas*60)/dur : 0;
  const atendMes = maxAtend*ocup;
  const horasMes = dias*horas*ocup;

  const totFixos = fixosIds.reduce((s,id)=>s+num(id),0);
  const prolabore = num('prolabore');
  const imp = num('v_imposto')/100, cartao = num('v_cartao')/100, margem = num('v_margem')/100;
  const material = num('v_material');

  const baseMensal = totFixos + prolabore;

  const custoFixoUnit = atendMes>0 ? baseMensal/atendMes : 0;
  const custoUnit = custoFixoUnit + material;

  const cargaPct = imp + cartao + margem;
  const div = (1 - cargaPct) > 0 ? (1 - cargaPct) : 0.0001;
  const divSemMargem = (1 - imp - cartao) > 0 ? (1 - imp - cartao) : 0.0001;

  const precoRec = custoUnit / div;
  const precoMin = custoUnit / divSemMargem;

  const valorHoraBase = horasMes>0 ? baseMensal/horasMes : 0;
  const custoTempo = valorHoraBase*(dur/60) + material;
  const modeloB = custoTempo / div;
  const valorHoraVenda = horasMes>0 ? (precoRec*atendMes)/horasMes : 0;

  const fatMin = precoMin*atendMes;
  const fatRec = precoRec*atendMes;

  const contrib = precoRec*(1-imp-cartao) - material;
  const breakeven = contrib>0 ? Math.ceil(baseMensal/contrib) : 0;

  $('atendMes').textContent = atendMes>0 ? Math.round(atendMes)+' atend.' : '—';
  $('horasMes').textContent = horasMes>0 ? Math.round(horasMes)+' h' : '—';
  $('totFixos').textContent = BRL(totFixos);

  $('precoRec').textContent = BRL(precoRec);
  $('precoMin').textContent = BRL(precoMin);
  $('custoUnit').textContent = BRL(custoUnit);
  $('modeloA').textContent = BRL(precoRec);
  $('modeloB').textContent = BRL(modeloB);
  $('valorHora').textContent = BRL(valorHoraVenda)+'';
  $('fatMin').textContent = BRL(fatMin);
  $('fatRec').textContent = BRL(fatRec);
  $('breakeven').textContent = breakeven>0 ? breakeven+' atend./mês' : '—';
  $('durEcho').textContent = Math.round(dur);
  $('margemEcho').textContent = Math.round(num('v_margem'));

  $('alertOcup').classList.toggle('show', ocup>0 && ocup<0.5);

  window._valorHoraBase = valorHoraBase; window._div = div;
  renderProcPrices();
}

const procBody = $('procBody');
function addProc(nome,dur,mat){
  const tr = document.createElement('tr');
  tr.innerHTML = '<td><input type="text" class="p-nome" value="'+nome+'" placeholder="Ex.: Infiltração"></td>'+
    '<td><input type="number" class="p-dur" value="'+dur+'" min="1" step="5"></td>'+
    '<td><input type="number" class="p-mat" value="'+mat+'" min="0"></td>'+
    '<td class="price p-price">R$ —</td>'+
    '<td class="no-print"><button class="del" title="Remover">×</button></td>';
  procBody.appendChild(tr);
  tr.querySelectorAll('input').forEach(i=>i.addEventListener('input',renderProcPrices));
  tr.querySelector('.del').addEventListener('click',()=>{tr.remove();});
}
function renderProcPrices(){
  const vhBase = window._valorHoraBase||0, div = window._div||1;
  Array.prototype.slice.call(procBody.querySelectorAll('tr')).forEach(function(tr){
    const dur = parseFloat(tr.querySelector('.p-dur').value)||0;
    const mat = parseFloat(tr.querySelector('.p-mat').value)||0;
    const custo = vhBase*(dur/60)+mat;
    const preco = custo/div;
    tr.querySelector('.p-price').textContent = preco>0 ? BRL(preco) : 'R$ —';
  });
}

const defaults = {dias:20,horas:6,dur:40,ocup:70,prolabore:18000,v_imposto:8,v_cartao:3,v_material:8,v_margem:20,
  f_aluguel:4000,f_equipe:3500,f_contador:600,f_software:300,f_mkt:1500,f_contas:800,f_limpeza:500,f_outros:0};
function resetAll(){
  for(const k in defaults){ $(k).value = defaults[k]; }
  procBody.innerHTML='';
  ['Retorno (15 min)|15|0','Procedimento estético|30|45','Pequena cirurgia|60|120'].forEach(function(s){
    const parts=s.split('|'); addProc(parts[0],+parts[1],+parts[2]);
  });
  calc();
}

allInputs.forEach(id=>$(id).addEventListener('input',calc));
resetAll();
</script>
</body>
</html>
`;
