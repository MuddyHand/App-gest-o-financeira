{
const L = globalThis.Logica, I = globalThis.Icones, $ = id => document.getElementById(id), main = $('main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eurF = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const eur = c => eurF.format(c / 100);
const campoEur = c => (c / 100).toFixed(2).replace('.', ',');
const dataF = (s, o) => new Intl.DateTimeFormat('pt-PT', { timeZone: 'UTC', ...o }).format(new Date(L.diaNum(s) * 864e5));
const nomeMes = ym => dataF(ym + '-01', { month: 'long' }) + ' de ' + ym.slice(0, 4);
const dataCurta = s => dataF(s, { day: 'numeric', month: 'long', year: 'numeric' });
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const novoId = () => 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

let seguranca = null, armazem = null, docs = {}, movs = [], cats = [], limite = 0, dic = [], imports = [], pronto = false, problema = '', mes = null;
const filtro = { q: '', c: '', s: '', sde: '', d: '', t: '', b: '', p: 'mes', de: '', ate: '' };

// ---------- Dados ----------
let ids = new Map();
// O outro lado de uma transferência entre contas próprias
let catVisa = 'visa';
const parDe = m => { const x = m?.par && ids.get(m.par); return x && x.par === m.id ? x : null; };
// Pagamento do cartão desmembrado: as compras guardam o id do pagamento em pm
const comprasDe = m => m.c === L.CARTAO ? movs.filter(x => x.pm === m.id) : [], porDesmembrar = m => comprasDe(m).find(x => x.rs), pagamentoDe = m => (m.pm && ids.get(m.pm)) || null;
const limpos = o => Object.entries(o || {}).filter(([, v]) => v);
function receber(d) {
  docs = d; pronto = true;
  movs = Object.entries(d).filter(([k]) => /^m\d{4}-\d\d$/.test(k)).flatMap(([, v]) => limpos(v.movs).map(([id, m]) => ({ ...m, id })))
    .sort((a, b) => a.d === b.d ? (a.id < b.id ? 1 : -1) : a.d < b.d ? 1 : -1);
  ids = new Map(movs.map(m => [m.id, m]));
  const c = d.cats?.c || {};
  const base = L.CATEGORIAS.map(x => ({ ...x, ob: globalThis.Planos.OBRIGATORIAS.has(x.id) ? 1 : 0, gr: globalThis.Planos.GRUPO_DE[x.id] || '', ...c[x.id] })).filter(x => !x.x);
  limite = c._total?.l || 0;
  const extra = Object.entries(c).filter(([id, v]) => v?.nome && v.t && !v.x && !L.CATEGORIAS.some(x => x.id === id)).map(([id, v]) => ({ id, ...v }));
  // Se já criou uma categoria para o Visa, a da app não aparece, a não ser que já tenha movimentos
  const dele = extra.find(x => x.t === 'd' && L.eVisa(x.nome)), usada = movs.some(m => m.c === 'visa'); catVisa = dele && !usada ? dele.id : 'visa';
  cats = [...(catVisa === 'visa' ? base : base.filter(x => x.id !== 'visa')), ...extra];
  subs = limpos(d.subs?.z).map(([id, v]) => ({ id, ...v })).sort((a, b) => a.n.localeCompare(b.n, 'pt')); porSub = new Map(subs.map(x => [x.id, x]));
  dic = limpos(d.dic?.r).map(([id, e]) => ({ ...e, id })).sort((a, b) => (a.n || a.o).localeCompare(b.n || b.o, 'pt'));
  imports = limpos(d.imports?.i).map(([id, v]) => ({ id, ...v })).sort((a, b) => a.em < b.em ? 1 : -1);
  if (!mes) { const hoje = L.iso(new Date()).slice(0, 7); const com = movs.find(m => m.d.slice(0, 7) <= hoje); mes = com ? com.d.slice(0, 7) : hoje; }
  desenhar();
}
const real = d => { if (armazem?.modo !== 'exemplo') receber(d); };
async function iniciar() {
  armazem = null; docs = {}; movs = []; mes = null; pronto = false; problema = '';
  try { armazem = await globalThis.Armazem.abrir(real); }
  catch { problema = 'Não consegui ler o ficheiro de dados deste computador. Não alterei nada. Fecha a app, abre a pasta dos dados e põe lá uma cópia de segurança com o nome dados.cofre.'; }
  seguranca = null; if (globalThis.disco && !problema) globalThis.disco.estado().then(async e => { seguranca = { hello: e.hello, pode: e.hello || await globalThis.disco.helloVer() }; if (ecra() === 'categorias') desenhar(); }).catch(() => {});
  desenhar();
}
const eliminadas = () => new Set(limpos(docs.cats?.c).filter(([, v]) => v.x).map(([id]) => id));
/* Subcategorias: opcionais, cada uma dentro de uma categoria. O movimento guarda o id em sc; se a categoria mudar, deixa de valer. */
let subs = [], porSub = new Map();
const subsDe = c => subs.filter(x => x.c === c), subDe = m => { const x = porSub.get(m.sc); return x && x.c === m.c ? x : null; }, nomeCompleto = m => nomeCat(m.c) + (subDe(m) ? ` › ${subDe(m).n}` : '');
/* O campo Subcategoria de um formulário, a seguir ao da categoria. guardar(mud, c) devolve o id e cria-a se for nova. */
function campoSub(p) {
  const e = x => $(`${p}-${x}`), ver = () => { e('subn').hidden = e('sub').hidden || e('sc').value !== '+'; };
  return { por(c, sel = '') { e('sub').hidden = !cats.some(x => x.id === c); e('sc').innerHTML = op('', 'Nenhuma', sel) + subsDe(c).map(x => op(x.id, x.n, sel)).join('') + op('+', 'Nova subcategoria…'); e('sn').value = ''; e('sc').onchange = () => { ver(); if (e('sc').value === '+') e('sn').focus(); }; ver(); },
    esconder() { e('sub').hidden = e('subn').hidden = true; },
    falta: () => { if (e('sub').hidden || e('sc').value !== '+' || e('sn').value.trim()) return ''; e('sn').focus(); return 'Escreve o nome da subcategoria.'; },
    guardar(mud, c) {
      if (e('sub').hidden || e('sc').value !== '+') return e('sub').hidden ? '' : e('sc').value;
      const n = e('sn').value.trim(), ja = [...subsDe(c), ...mud.filter(x => x[0] === 'subs' && x[3]?.c === c).map(x => ({ id: x[2], n: x[3].n }))].find(x => L.norm(x.n) === L.norm(n)); if (ja) return ja.id; const id = novoId(); mud.push(['subs', 'z', id, { n, c }]); return id;
    } };
}
const nomeCat = id => (cats.find(c => c.id === id) || L.ESPECIAIS.find(c => c.id === id))?.nome || 'Por categorizar';
const campos = ({ id, ...m }) => ({ d: m.d, od: m.od || m.d, t: m.t, v: m.v, c: m.c, n: m.n, o: m.o || '', b: m.b || '', ct: m.ct || '', par: m.par || '', pm: m.pm || '', c0: m.c0 || '', rs: m.rs || 0, sc: m.sc && (porSub.get(m.sc)?.c ?? m.c) === m.c ? m.sc : '', a: m.a || 0, g: m.g || '' });

/* mudancas: [documento, campo, id, valor|null]. Devolve as mudanças que desfazem. */
async function gravar(mudancas) {
  if (!armazem || !pronto) throw new Error('sem ligação');
  const p = {}, volta = [];
  for (const [doc, campo, id, val] of mudancas) {
    // Ao anular, os campos que não existiam antes voltam a não existir
    const antes = docs[doc]?.[campo]?.[id] ?? null, limpo = (a, n) => ({ ...Object.fromEntries(Object.entries(n).map(([k, v]) => [k, v && typeof v === 'object' && a[k] ? limpo(a[k], v) : null])), ...Object.fromEntries(Object.entries(a).filter(([k]) => !(n[k] && typeof n[k] === 'object'))) });
    volta.unshift([doc, campo, id, antes && val ? limpo(antes, val) : antes]);
    ((p[doc] ??= {})[campo] ??= {})[id] = val;
  }
  await armazem.escrever(p);
  return volta;
}
const mudaMov = (antes, depois) => {
  const r = [];
  if (antes && (!depois || antes.d.slice(0, 7) !== depois.d.slice(0, 7))) r.push(['m' + antes.d.slice(0, 7), 'movs', antes.id, null]);
  if (depois) r.push(['m' + depois.d.slice(0, 7), 'movs', depois.id, campos(depois)]);
  return r;
};
let desfazer = null, relogioAviso;
function avisar(txt, volta, rel) {
  desfazer = volta; $('verrel').hidden = !rel; $('aviso').firstElementChild.textContent = txt; $('anular').hidden = !volta; $('aviso').hidden = false;
  clearTimeout(relogioAviso); relogioAviso = setTimeout(() => $('aviso').hidden = true, rel ? 60000 : volta ? 15000 : 9000);
}
async function aplicar(mudancas, txt) {
  try { const volta = await gravar(mudancas); if (txt) avisar(txt, volta); return true; }
  catch (e) { avisar(/ENOSPC/.test(e?.message) ? 'Não guardei: o disco está cheio.' : 'Não consegui guardar no disco. Tenta outra vez.'); return false; }
}
$('anular').onclick = async () => { const v = desfazer; $('aviso').hidden = true; if (v) await aplicar(v) && avisar('Anulado.'); };
$('fecharaviso').onclick = () => $('aviso').hidden = true;

// ---------- Extratos ----------
let pdfjsP;
const carregarPdfjs = () => pdfjsP ??= new Promise((ok, nao) => {
  const s = document.createElement('script'); s.src = 'vendor/pdf.min.js';
  s.onload = () => ok(globalThis.pdfjsLib); s.onerror = () => { pdfjsP = null; s.remove(); nao(new Error('leitor')); }; document.head.append(s);
});
let aImportar = false, ultimoRel = null;
// Devolve {r, erro}. Com erro, r pode vir sem linhas mas com o relatório
async function lerFicheiro(f, pago) {
  let pdf = true;
  try {
    const X = globalThis.Folhas, b = new Uint8Array(await f.arrayBuffer()); pdf = X.ePdf(b) || !/\.(xls[xm]?|csv|txt)$/i.test(f.name);
    const r = pdf ? await globalThis.Extratos.ler(b, await carregarPdfjs(), pago) : await X.ler(b);
    return { r, erro: r.linhas.length ? '' : r.temTexto ? `Não encontrei movimentos em ${f.name}.` : `${f.name} não tem texto que a app consiga ler. Deve ser uma imagem, mesmo que o teu programa de PDF deixe selecionar as palavras. No site do banco, descarrega os movimentos em Excel ou CSV, ou o extrato em PDF, em vez de imprimir a página.` };
  } catch (e) {
    return { erro: e?.name === 'PasswordException' ? `${f.name} está protegido com palavra-passe. Guarda uma cópia sem ela e tenta de novo.` : e?.message === 'leitor' ? 'Não consegui carregar o leitor de PDF.' : e?.name === 'Grande' ? `${f.name} é demasiado grande para um extrato.` : `${f.name} não parece ser um ${pdf ? 'PDF' : 'ficheiro de Excel'} válido.` };
  }
}
async function importar(ficheiros) {
  const fs = [...ficheiros]; if (!fs.length || aImportar) return;
  if (!armazem || !pronto) return avisar(problema || 'Os teus dados ainda estão a abrir.');
  aImportar = true; ultimoRel = null; const res = [], erros = [], volta = []; let novosMes = ''; const idsNovos = new Set();
  try {
    for (const f of fs) {
      avisar(`A ler ${f.name}…`);
      const { r, erro } = await lerFicheiro(f);
      if (!r?.linhas.length) { if (r) ultimoRel = r.relatorio; erros.push(erro); continue; }
      if (r.cartao) { erros.push(`${f.name} é um extrato do cartão. Abre em Movimentos o pagamento do cartão que saiu da conta e carrega em "Desmembrar com o extrato do cartão".`); continue; }
      let linhas = r.linhas, revisto = false;
      const conta = await contaDoExtrato(f.name, r); if (!conta) { erros.push(`${f.name} não foi introduzido.`); continue; }
      const bk = r.banco || bancoDe(conta), nova = !contasEmUso().includes(conta) && conta !== bk;
      if (!r.fiavel || r.banco === 'Outro banco') { linhas = await rever(f.name, r); revisto = true; if (!linhas) { erros.push(`${f.name} não foi introduzido.`); continue; } }
      const x = L.cruzar(linhas, movs, conta), g = novoId(), adivinha = L.criarAdivinho(dic, eliminadas(), catVisa);
      const novos = x.novas.map((l, i) => { const s = adivinha(l.n, l.t); return { id: g + i.toString(36).padStart(3, '0'), d: l.d, od: l.d, t: l.t, v: l.v, n: s.n || l.n || 'Sem descrição', o: l.n, b: conta, c: s.c, sc: s.sc, a: s.e ? 2 : 1, g }; });
      novos.forEach(m => idsNovos.add(m.id));
      const ligados = x.ligadas.map(({ linha, mov }) => ({ ...mov, od: linha.d, o: linha.n, b: conta }));
      const todos = [...novos, ...ligados], mudados = new Set(todos.map(m => m.id));
      const porId = new Map([...movs, ...todos].map(m => [m.id, m])); let pares = 0;
      for (const [a, b] of L.acharPares([...porId.values()])) for (const [x, y] of [[a, b], [b, a]]) { porId.set(x, { ...porId.get(x), c: L.PROPRIAS, par: y }); mudados.add(x); pares += 0.5; }
      const mud = [...mudados].flatMap(id => mudaMov(null, porId.get(id)));
      mud.push(['imports', 'i', g, { f: f.name.slice(0, 120), b: conta, q: novos.length, em: new Date().toISOString(), s: revisto ? null : r.saldo?.v ?? null, sd: r.saldo?.d ?? '', bk, nc: r.num || '', lg: ligados.map(m => m.id).join(','), ...(r.cab ? { cb: r.cab } : {}) }]);
      if (nova) mud.push(['contas', 'k', novoId(), { n: conta, bk }]);
      volta.unshift(...await gravar(mud));
      const ult = linhas.reduce((a, l) => l.d > a ? l.d : a, ''); if (ult.slice(0, 7) > novosMes) novosMes = ult.slice(0, 7);
      res.push({ b: conta, novos: novos.length, rep: x.repetidas.length, lig: ligados.length, pares, sem: novos.filter(m => porId.get(m.id).c === L.SEM).length });
    }
    if (novosMes) { mes = novosMes; filtro.p = 'mes'; filtro.c = filtro.t = filtro.b = ''; desenhar(); }
    const s = k => res.reduce((a, r) => a + r[k], 0), partes = [];
    if (res.length) {
      partes.push(`${plural(s('novos'), 'movimento introduzido', 'movimentos introduzidos')} (${[...new Set(res.map(r => r.b))].join(', ')}).`);
      if (s('rep')) partes.push(`${plural(s('rep'), 'já existia', 'já existiam')}.`);
      if (s('pares')) partes.push(`${plural(s('pares'), 'transferência ligada', 'transferências ligadas')} entre as tuas contas.`);
      if (s('lig')) partes.push(`${plural(s('lig'), 'foi associado a um que escreveste', 'foram associados a movimentos que escreveste')} à mão.`);
    }
    const txt = [...partes, ...erros].join(' '), mostrar = () => avisar(txt, volta.length ? volta : null, !!ultimoRel);
    if (!perguntar(m => idsNovos.has(m.id), txt, mostrar)) mostrar();
  } catch { avisar('Não consegui guardar os movimentos. Tenta outra vez: os que já entraram não se repetem.', volta.length ? volta : null); }
  finally { aImportar = false; $('ficheiros').value = ''; }
}
// A conta que respondeste para outro Excel com as mesmas colunas, se foi sempre a mesma
const contaLembrada = cab => { const v = new Set(imports.filter(i => cab && i.cb === cab).map(i => i.b)); return v.size === 1 ? [...v][0] : ''; };
function pedirConta(nome, r, banco, doBanco, lembrada) {
  return new Promise(fim => {
    $('aviso').hidden = true; let conta = ''; const todas = contas().filter(x => x !== 'Dinheiro'), v = [...new Set([...doBanco, ...todas])];
    // Propõe a conta só quando é provável; se o extrato parece de outra, a escolha fica em aberto
    const sug = lembrada || (!r.outra && !r.num && doBanco.length === 1 ? doBanco[0] : r.sugestao && !doBanco.length && !r.outra ? L.mesmaConta(r.sugestao, v) : '');
    const porque = !r.banco ? 'O ficheiro não diz de que banco é.' : r.banco === 'Outro banco' ? 'Não reconheci o banco.' : r.outra ? `Banco: ${r.banco}. Parece ser de uma poupança ou de um depósito a prazo.` : r.num ? `Banco: ${r.banco}. A app ainda não conhece o número desta conta.` : doBanco.length > 1 ? `Tens mais do que uma conta do ${r.banco}.` : `É o primeiro extrato do ${r.banco} desde que criaste ${doBanco[0]}.`;
    mais.formulario({
      titulo: 'De que conta é este extrato?', botao: 'Continuar',
      campos: `<p>${esc(nome)}: ${plural(r.linhas.length, 'movimento', 'movimentos')}, de ${esc(dataCurta(r.linhas.reduce((a, l) => l.d < a ? l.d : a, '9')))} a ${esc(dataCurta(r.linhas.reduce((a, l) => l.d > a ? l.d : a, '')))}.</p><p class="nota">${esc(porque)}${r.num ? ' A app lembra-se da resposta nos próximos extratos desta conta.' : ''}</p><label>Conta<select id="k-ct">${op('', 'Escolhe a conta', sug)}${v.map(x => op(x, x, sug)).join('')}${op('+', 'Nova conta…')}</select></label><label id="k-nova" hidden>Nome da conta<input id="k-cn" autocomplete="off" maxlength="40" placeholder="${esc(banco || 'Banco')} Poupança"></label>`,
      guardar: async () => { const x = $('k-ct').value, n = x === '+' ? $('k-cn').value.trim() : x; if (!n || n === '+') return x ? 'Escreve o nome da conta.' : 'Escolhe a conta.'; conta = L.mesmaConta(n, v); },
    });
    $('k-ct').onchange = () => { $('k-nova').hidden = $('k-ct').value !== '+'; if ($('k-ct').value === '+') $('k-cn').focus(); };
    $('dmais').addEventListener('close', () => fim(conta), { once: true });
  });
}
function rever(nome, r) {
  return new Promise(fim => {
    $('aviso').hidden = true; ultimoRel = r.relatorio;
    $('rev').innerHTML = `<p>${esc(nome)}, ${esc(r.banco)}: ${plural(r.linhas.length, 'movimento lido', 'movimentos lidos')}. Não entraram sozinhos porque:</p>
      <ul>${[...r.avisos, ...(r.banco === 'Outro banco' ? ['Não reconheci o banco.'] : [])].map(a => `<li>${esc(a)}</li>`).join('')}</ul>
      <div class="scroll"><table><thead><tr><th>Incluir</th><th>Data</th><th>Descrição</th><th>Tipo</th><th class="n">Valor</th></tr></thead><tbody>${r.linhas.map((l, i) =>
      `<tr class="${l.duvida ? 'duv' : ''}"><td><input type="checkbox" id="r-i${i}" checked aria-label="Incluir ${esc(l.n)}"></td><td>${esc(l.d.split('-').reverse().slice(0, 2).join('/'))}</td><td>${esc(l.n || 'Sem descrição')}</td>
      <td><select id="r-t${i}" aria-label="Tipo de ${esc(l.n)}"><option value="d">Despesa</option><option value="r"${l.t === 'r' ? ' selected' : ''}>Receita</option></select></td><td class="n">${eur(l.v)}</td></tr>`).join('')}</tbody></table></div>`;
    let aceite = null;
    $('frev').onsubmit = () => { aceite = r.linhas.map((l, i) => $('r-i' + i).checked && { ...l, t: $('r-t' + i).value }).filter(Boolean); };
    $('drev').onclose = () => fim(aceite?.length ? aceite : null);
    $('drev').showModal();
  });
}
const verRel = () => { $('rel').value = ultimoRel(); $('copiar').textContent = 'Copiar'; $('drel').showModal(); };
$('verrel').onclick = $('verrel2').onclick = verRel;
$('copiar').onclick = async () => { try { await navigator.clipboard.writeText($('rel').value); $('copiar').textContent = 'Copiado'; } catch { $('rel').select(); } };
$('ficheiros').onchange = e => importar(e.target.files);
let arrasto = 0; const temFich = e => e.dataTransfer?.types.includes('Files');
addEventListener('dragenter', e => { if (temFich(e)) { arrasto++; $('largar').hidden = false; } });
addEventListener('dragleave', e => { if (temFich(e) && --arrasto <= 0) { arrasto = 0; $('largar').hidden = true; } });
addEventListener('dragover', e => { if (temFich(e)) e.preventDefault(); });
addEventListener('drop', e => { if (!temFich(e)) return; e.preventDefault(); arrasto = 0; $('largar').hidden = true; importar(e.dataTransfer.files); });

// ---------- Ecrãs ----------
const opcoes = (t, sel, semVazia) => [...(semVazia ? [] : [L.ESPECIAIS[0]]), ...cats.filter(c => c.t === t && (!c.o || c.id === sel)), L.ESPECIAIS[1]].map(c => `<option value="${esc(c.id)}"${c.id === sel ? ' selected' : ''}>${esc(c.nome)}</option>`).join('');
const doMes = ym => movs.filter(m => m.d.startsWith(ym));
const navMes = () => `<div class="mes"><button type="button" data-mes="-1" aria-label="Mês anterior">‹</button><b>${esc(nomeMes(mes))}</b><button type="button" data-mes="1" aria-label="Mês seguinte">›</button></div>`;
// ---------- Período e filtros, iguais no Resumo e nos Movimentos ----------
function periodo() {
  const ano = mes.slice(0, 4);
  if (filtro.p === 'ano') return { de: ano + '-01-01', ate: ano + '-12-31', nome: 'em ' + ano };
  if (filtro.p === 'int') return { de: filtro.de, ate: filtro.ate, nome: `de ${dataCurta(filtro.de)} a ${dataCurta(filtro.ate)}` };
  if (filtro.p === 'tudo') return { de: movs.at(-1)?.d || mes + '-01', ate: movs[0]?.d || mes + '-28', nome: 'desde sempre' };
  return { de: mes + '-01', ate: mes + '-31', nome: 'em ' + nomeMes(mes) };
}
// A subcategoria só filtra dentro da categoria em que foi escolhida. '-' são os movimentos sem nenhuma
const filtroSub = () => filtro.s && filtro.sde === filtro.c && (filtro.s === '-' ? subsDe(filtro.c).length > 0 : porSub.get(filtro.s)?.c === filtro.c) ? filtro.s : '';
const passaSub = (m, s) => !s || (s === '-' ? !subDe(m) : subDe(m)?.id === s), passaBase = m => (!filtro.c || m.c === filtro.c) && (!filtro.t || m.t === filtro.t) && (!filtro.b || L.conta(m) === filtro.b), passa = m => passaBase(m) && passaSub(m, filtroSub());
const noPeriodo = (p = periodo(), v = movs, f = passa) => v.filter(m => m.d >= p.de && m.d <= p.ate && f(m));
const regra = () => docs.cats?.c?._total?.ra || '';
// Movimentos com o mês em que contam. Entre duas datas, ou desde sempre, valem as datas verdadeiras
let contadosDe = null, contados = null, contadosR = '';
const base = () => { const r = filtro.p === 'mes' || filtro.p === 'ano' ? regra() : ''; if (contadosDe !== movs || contadosR !== r) { contadosDe = movs; contadosR = r; contados = globalThis.Planos.contar(movs, r); } return contados; };
const somar = ms => L.totais(ms, L.neutra(filtro.c));
const op = (v, txt, sel) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(txt)}</option>`;
const contasUsadas = () => [...new Set([...movs.map(L.conta), filtro.b])].filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt'));
function barraFiltros() {
  const ano = mes.slice(0, 4), a0 = Math.min(+ano, +(movs.at(-1)?.d.slice(0, 4) || ano)), a1 = Math.max(+ano, +(movs[0]?.d.slice(0, 4) || ano), new Date().getFullYear());
  const anos = Array.from({ length: a1 - a0 + 1 }, (_, i) => String(a1 - i)), setas = filtro.p === 'mes' || filtro.p === 'ano', s = filtro.p === 'ano' ? 12 : 1, oq = s > 1 ? 'Ano' : 'Mês';
  return `<div class="filtrar"><select id="fp" aria-label="Período">${op('mes', 'Um mês', filtro.p)}${op('ano', 'Um ano', filtro.p)}${op('int', 'Entre duas datas', filtro.p)}${op('tudo', 'Tudo', filtro.p)}</select>
    ${setas ? `<span class="passo"><button type="button" data-mes="${-s}" aria-label="${oq} anterior">‹</button>${s === 1 ? `<select id="fm" aria-label="Mês">${Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map(m => op(m, dataF(`2026-${m}-01`, { month: 'long' }), mes.slice(5))).join('')}</select>` : ''}<select id="fa" aria-label="Ano">${anos.map(x => op(x, x, ano)).join('')}</select><button type="button" data-mes="${s}" aria-label="${oq} seguinte">›</button></span>` : ''}
    ${filtro.p === 'int' ? `<span class="passo"><label>De <input type="date" id="fde" value="${filtro.de}"></label><label>a <input type="date" id="fate" value="${filtro.ate}"></label></span>` : ''}
    <select id="ft" aria-label="Entradas ou saídas">${op('', 'Entradas e saídas', filtro.t)}${op('r', 'Só entradas', filtro.t)}${op('d', 'Só saídas', filtro.t)}</select>
    <select id="fc" aria-label="Categoria">${op('', 'Todas as categorias', filtro.c)}${op(L.SEM, nomeCat(L.SEM), filtro.c)}${op(L.PROPRIAS, nomeCat(L.PROPRIAS), filtro.c)}${filtro.c === L.CARTAO || movs.some(m => m.c === L.CARTAO) ? op(L.CARTAO, nomeCat(L.CARTAO), filtro.c) : ''}${[['d', 'Despesas'], ['r', 'Receitas']].filter(([t]) => !filtro.t || t === filtro.t).map(([t, n]) => `<optgroup label="${n}">${cats.filter(c => c.t === t).map(c => op(c.id, c.nome, filtro.c)).join('')}</optgroup>`).join('')}</select>
    ${subsDe(filtro.c).length ? `<select id="fs" aria-label="Subcategoria">${op('', 'Todas as subcategorias', filtroSub())}${subsDe(filtro.c).map(x => op(x.id, x.n, filtroSub())).join('')}${op('-', 'Sem subcategoria', filtroSub())}</select>` : ''}
    <select id="fb" aria-label="Conta">${op('', 'Todas as contas', filtro.b)}${contasUsadas().map(x => op(x, x, filtro.b)).join('')}</select>
    ${filtro.c || filtro.t || filtro.b || filtro.q ? '<button type="button" class="link" data-limpar>Limpar filtros</button>' : ''}</div>`;
}
function mudarFiltro(id, v) {
  if (id === 'fp') { if (v === 'int' && !filtro.de) { const p = periodo(), f = new Date(+mes.slice(0, 4), +mes.slice(5), 0); filtro.de = L.somaMes(mes, -2) + '-01'; filtro.ate = filtro.p === 'mes' ? L.iso(f) : p.ate; } filtro.p = v; }
  else if (id === 'fm') mes = mes.slice(0, 5) + v; else if (id === 'fa') mes = v + mes.slice(4);
  else if (id === 'ft') { filtro.t = v; const c = cats.find(x => x.id === filtro.c); if (c && v && c.t !== v) filtro.c = ''; } else if (id === 'fc') filtro.c = v; else if (id === 'fb') filtro.b = v; else if (id === 'fs') { filtro.s = v; filtro.sde = filtro.c; }
  else if (id === 'fde' || id === 'fate') { if (!L.valida(v)) return; filtro[id.slice(1)] = v; if (filtro.de > filtro.ate) filtro[id === 'fde' ? 'ate' : 'de'] = v; }
  else return; mostrar = 200; desenhar();
}

function grafico(p) {
  // Um mês sozinho não mostra evolução: aparecem os seis meses até ele
  const de = filtro.p === 'mes' ? L.somaMes(mes, -5) + '-01' : p.de, ms = L.intervalos(de, p.ate), dados = base().filter(m => m.d >= de && m.d <= p.ate && passa(m));
  const ts = ms.map(m => somar(dados.filter(x => x.d.startsWith(m)))), max = Math.max(1, ...ts.flatMap(t => [t.rec, t.des])), anual = ms[0].length === 4, nome = m => anual ? m : nomeMes(m);
  const ser = [['r', 'Receitas', 'rec'], ['d', 'Despesas', 'des']].filter(([t]) => !filtro.t || t === filtro.t);
  // Escala com números redondos
  const bruto = max / 4, pot = 10 ** Math.floor(Math.log10(bruto)), passo = [1, 2, 5, 10].map(x => x * pot).find(x => x >= bruto), topo = Math.ceil(max / passo) * passo;
  const marcas = Array.from({ length: Math.round(topo / passo) + 1 }, (_, i) => topo - i * passo), curto = v => v >= 1e6 ? (v / 1e5).toLocaleString('pt-PT', { maximumFractionDigits: 1, useGrouping: 'always' }) + ' mil' : (v / 100).toLocaleString('pt-PT', { maximumFractionDigits: 2, useGrouping: 'always' });
  return `<div class="cab"><p class="nota">${ser.length > 1 ? 'Entradas e saídas' : ser[0][0] === 'r' ? 'Entradas' : 'Saídas'}${anual ? ' por ano' : ' por mês'}, em euros</p>${ser.length > 1 ? '<div class="leg"><span><i></i>Entradas</span><span><i class="des"></i>Saídas</span></div>' : ''}</div>
    <div class="graf-e"><div class="marcas" aria-hidden="true">${marcas.map(v => `<span>${curto(v)}</span>`).join('')}</div>
    <div class="graf">${ms.map((m, i) => `<button type="button" class="col" data-ir="${m}" aria-pressed="${filtro.p === 'mes' && m === mes}" aria-label="${esc(nome(m))}: ${ser.map(([, n, k]) => `${n.toLowerCase()} ${eur(ts[i][k])}`).join(', ')}">${ser.map(([t, , k]) => `<i class="${t === 'd' ? 'des' : ''}" style="height:${ts[i][k] / topo * 100}%"></i>`).join('')}<span class="dica">${esc(nome(m))}${ser.map(([, n, k]) => `<br>${n} ${eur(ts[i][k])}`).join('')}</span></button>`).join('')}</div>
    <div class="eixo" aria-hidden="true">${ms.map((m, i) => `<span>${anual ? m : ms.length > 12 && i % 3 ? '' : esc(dataF(m + '-01', { month: 'short' }).replace('.', '')) + (ms.length > 6 && filtro.p !== 'ano' && (i === 0 || m.endsWith('-01')) ? ' ' + m.slice(2, 4) : '')}</span>`).join('')}</div></div>
    <details><summary>Ver em tabela</summary><div class="scroll"><table><thead><tr><th>${anual ? 'Ano' : 'Mês'}</th>${ser.map(x => `<th class="n">${x[1]}</th>`).join('')}</tr></thead><tbody>${ms.map((m, i) => `<tr><td>${esc(nome(m))}</td>${ser.map(x => `<td class="n">${eur(ts[i][x[2]])}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
}
// Anel do orçamento: gasto do período contra o limite (mensal vezes os meses do período)
function orcamento(p) {
  const umaCat = cats.find(c => c.id === filtro.c && c.t === 'd'), porMes = umaCat ? umaCat.l || 0 : limite;
  const gasto = L.totais(movs.filter(m => m.d >= p.de && m.d <= p.ate && (!umaCat || m.c === umaCat.id))).des;
  const meses = (+p.ate.slice(0, 4) - +p.de.slice(0, 4)) * 12 + +p.ate.slice(5, 7) - +p.de.slice(5, 7) + 1, lim = porMes * meses, parte = lim ? Math.min(1, gasto / lim) : 0, C = 2 * Math.PI * 42, passou = gasto > lim;
  return `<h2>Orçamento${umaCat ? `: ${esc(umaCat.nome)}` : ''}</h2>
    <div class="anel"><svg viewBox="0 0 100 100" role="img" aria-label="Gasto ${eur(gasto)}${lim ? ` de um limite de ${eur(lim)}` : ', sem limite definido'}"><circle cx="50" cy="50" r="42" fill="none" stroke="var(--campo)" stroke-width="13"/>${parte > 0 ? `<circle cx="50" cy="50" r="42" fill="none" stroke="var(${passou ? '--mau' : '--des'})" stroke-width="13" stroke-linecap="${parte < 1 ? 'round' : 'butt'}" stroke-dasharray="${parte * C} ${C}" transform="rotate(-90 50 50)"/>` : ''}</svg><p><b>${eur(gasto)}</b>gasto</p></div>
    ${lim ? `<div class="limites"><div><b>${eur(lim)}</b><span>${meses > 1 ? `Limite para ${meses} meses` : 'Limite mensal'}</span></div><div><b class="${passou ? 'mau' : ''}">${eur(Math.abs(lim - gasto))}</b><span>${passou ? 'Acima do limite' : 'Por gastar'}</span></div></div>` : ''}
    <button type="button" class="${lim ? 'link' : ''}" ${umaCat ? `data-editcat="${esc(umaCat.id)}"` : 'data-limite'}>${lim ? 'Mudar o limite' : 'Definir limite mensal'}</button>`;
}
function calendario() {
  const [a, m] = mes.split('-').map(Number), n = new Date(a, m, 0).getDate(), antes = (new Date(a, m - 1, 1).getDay() + 6) % 7, dias = {};
  for (const x of doMes(mes)) if (passa(x)) ((dias[x.d] ??= {})[x.t] = (dias[x.d][x.t] || 0) + x.v);
  return `<div class="cab"><h2>Calendário</h2><div class="leg"><span><i></i>Entradas</span><span><i class="des"></i>Saídas</span></div></div>${navMes()}
    <div class="cal">${['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map(d => `<span>${d}</span>`).join('')}${'<b></b>'.repeat(antes)}${Array.from({ length: n }, (_, i) => {
    const d = `${mes}-${String(i + 1).padStart(2, '0')}`, x = dias[d], txt = x ? [x.r && `entradas ${eur(x.r)}`, x.d && `saídas ${eur(x.d)}`].filter(Boolean).join(', ') : 'sem movimentos';
    return `<button type="button" data-diacal="${d}"${x ? '' : ' disabled'} title="${txt}" aria-label="${i + 1}: ${txt}" aria-pressed="${filtro.p === 'int' && filtro.de === d && filtro.ate === d}">${i + 1}${x?.r ? '<i></i>' : ''}${x?.d ? '<i class="des"></i>' : ''}</button>`;
  }).join('')}</div>`;
}
// Linha do que se foi juntando (ou gastando) ao longo do período
let linhaDados = null;
function prepararLinha(p, ms) {
  const sin = filtro.t ? m => m.v : m => m.t === 'r' ? m.v : -m.v, pts = L.acumulado(ms.filter(m => !L.neutra(m.c) || filtro.c === m.c), sin);
  const fimMes = filtro.p === 'mes' ? L.iso(new Date(+mes.slice(0, 4), +mes.slice(5), 0)) : p.ate;
  linhaDados = pts.length > 1 ? { pts, de: L.diaNum(p.de), ate: L.diaNum(fimMes) } : null;
  return linhaDados ? `<section class="cartao"><h2>${filtro.t === 'd' ? 'Saídas acumuladas, dia a dia' : filtro.t === 'r' ? 'Entradas acumuladas, dia a dia' : 'Entradas menos saídas, dia a dia'}</h2><div class="linha"><svg id="svg" role="img" aria-label="Valor acumulado no fim do período: ${eur(pts.at(-1).v)}"></svg><span class="dica" id="dica" hidden></span></div></section>` : '';
}
function desenharLinha() {
  const svg = $('svg'); if (!svg || !linhaDados) return;
  const { pts, de, ate } = linhaDados, W = svg.clientWidth, H = 220, e = 76, d = 12, c = 12, b = 26, vs = pts.map(p => p.v), lo = Math.min(0, ...vs), hi = Math.max(0, ...vs);
  const bruto = (hi - lo || 1) / 4, pot = 10 ** Math.floor(Math.log10(bruto)), passo = [1, 2, 5, 10].map(x => x * pot).find(x => x >= bruto), y0 = Math.floor(lo / passo) * passo, y1 = Math.ceil(hi / passo) * passo || passo;
  const x = n => e + (n - de) / Math.max(1, ate - de) * (W - e - d), y = v => c + (y1 - v) / (y1 - y0) * (H - c - b); let s = '';
  for (let v = y0; v <= y1 + passo / 2; v += passo) s += `<line x1="${e}" x2="${W - d}" y1="${y(v)}" y2="${y(v)}" stroke="var(${Math.abs(v) < passo / 2 ? '--sub' : '--linha'})"/><text x="${e - 8}" y="${y(v) + 4}" text-anchor="end">${esc(Math.round(v / 100).toLocaleString('pt-PT', { useGrouping: 'always' }))} €</text>`;
  const data = n => new Date(n * 864e5).toISOString().slice(0, 10), curta = n => dataF(data(n), ate - de > 400 ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' });
  s += `<text x="${e}" y="${H - 6}">${esc(curta(de))}</text><text x="${W - d}" y="${H - 6}" text-anchor="end">${esc(curta(ate))}</text>`;
  let cam = `M${x(de)} ${y(0)}`; for (const p of pts) cam += `H${x(L.diaNum(p.d))}V${y(p.v)}`;
  const u = pts.at(-1), cor = filtro.t === 'd' ? '--des' : filtro.t === 'r' ? '--rec' : '--saldo';
  s += `<path d="${cam}" fill="none" stroke="var(${cor})" stroke-width="2" stroke-linejoin="round"/><line id="mira" y1="${c}" y2="${H - b}" stroke="var(--sub)" visibility="hidden"/><circle id="ponto" r="5" cx="${x(L.diaNum(u.d))}" cy="${y(u.v)}" fill="var(${cor})" stroke="var(--bg)" stroke-width="2"/>`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = s;
  const por = p => { $('ponto').setAttribute('cx', x(L.diaNum(p.d))); $('ponto').setAttribute('cy', y(p.v)); };
  svg.onpointermove = ev => {
    const px = ev.clientX - svg.getBoundingClientRect().left, p = pts.reduce((a, q) => Math.abs(x(L.diaNum(q.d)) - px) < Math.abs(x(L.diaNum(a.d)) - px) ? q : a), cx = x(L.diaNum(p.d)), m = $('mira');
    por(p); m.setAttribute('x1', cx); m.setAttribute('x2', cx); m.setAttribute('visibility', 'visible');
    const t = $('dica'); t.hidden = false; t.textContent = `${dataCurta(p.d)}: ${eur(p.v)}`; t.style.left = Math.max(0, Math.min(W - t.offsetWidth, cx - t.offsetWidth / 2)) + 'px';
  };
  svg.onpointerleave = () => { por(u); $('mira').setAttribute('visibility', 'hidden'); $('dica').hidden = true; };
}
const obsLinha = new ResizeObserver(desenharLinha);

// Diz sempre quando as receitas que se veem não são as do próprio mês
function notaMes() {
  if (!regra() || filtro.t === 'd') return ''; const mudar = ' <button type="button" class="link" data-adiar>Mudar</button></p>', quais = regra() === '*' ? 'As receitas' : 'Parte das receitas';
  if (filtro.p === 'mes') { const a = L.somaMes(mes, -1); return `<p class="nota">${regra() === '*' ? `As receitas são as que entraram em ${esc(nomeMes(a))}.` : `Parte das receitas entrou em ${esc(nomeMes(a))}.`}${mudar}`; }
  return `<p class="nota">${filtro.p === 'ano' ? `${quais} de dezembro de ${+mes.slice(0, 4) - 1} ${quais[0] === 'A' ? 'contam' : 'conta'} em ${mes.slice(0, 4)}, e de dezembro de ${mes.slice(0, 4)} no ano seguinte.` : 'Neste período, as receitas contam na data em que entraram.'}${mudar}`;
}
// A categoria escolhida, dividida pelas subcategorias. Carregar numa filtra por ela
function cartaoSubs(ms) {
  const c = cats.find(x => x.id === filtro.c), v = subsDe(c.id), fs = filtroSub(), editar = (t, k = 'link') => `<button type="button" class="${k}" data-editcat="${esc(c.id)}">${t}</button>`;
  if (!v.length) return `<section class="cartao" id="porsub"><p class="nota">Para analisares ${esc(c.nome)} mais a fundo, podes dividi-la em subcategorias. ${editar('Criar subcategorias')}</p></section>`;
  const soma = s => { const x = ms.filter(m => passaSub(m, s)); return { s, q: x.length, t: x.reduce((a, m) => a + m.v, 0) }; }, r = [...v.map(x => ({ ...soma(x.id), n: x.n })), { ...soma('-'), n: 'Sem subcategoria' }].filter(x => x.s !== '-' || x.q).sort((a, b) => (a.s === '-') - (b.s === '-') || b.t - a.t), tot = r.reduce((a, x) => a + x.t, 0);
  return `<section class="cartao" id="porsub"><div class="cab"><h2>${esc(c.nome)} por subcategoria</h2>${editar('Editar')}</div><div class="subs">${r.map(x => { const pc = tot ? x.t / tot * 100 : 0; return `<button type="button" data-fsub="${esc(x.s)}" aria-pressed="${x.s === fs}"><b>${esc(x.n)}</b><span class="val">${eur(x.t)}</span><span class="barra${c.t === 'r' ? ' rec' : ''}"><i style="width:${pc}%"></i></span><small>${plural(x.q, 'movimento', 'movimentos')}${tot ? ` · ${Math.round(pc)} %` : ''}</small></button>`; }).join('')}</div></section>`;
}
function resumo() {
  const p = periodo(), ms = noPeriodo(p, base()), t = somar(ms), vazio = !movs.length, umMes = filtro.p === 'mes';
  const sem = ms.filter(m => m.c === L.SEM).length, total = filtro.t === 'd' ? t.des : filtro.t === 'r' ? t.rec : t.rec - t.des;
  if (vazio) return `<div class="larg corpo"><section class="cartao inicio"><div><h1>Junta os teus extratos e vê para onde vai o dinheiro</h1><p class="nota">Os movimentos entram sozinhos. Quando a app não reconhece um, pergunta-te o que é e fica a saber para a próxima. Os ficheiros são lidos neste computador e não saem daqui.</p>
    <button type="button" class="forte" data-importar>Inserir extratos</button><div class="acoes"><button type="button" class="link" data-novo>Escrever um movimento à mão</button>${armazem?.modo !== 'exemplo' ? '<button type="button" class="link" data-exemplo>Experimentar com dados de exemplo</button>' : ''}<button type="button" class="link" data-novaconta>Criar contas e indicar o saldo inicial</button></div>${mais.saldos()}</div>
    <div class="desenho" aria-hidden="true">${['super', 'casa', 'transp', 'rest', 'saude', 'compras', 'lazer', 'sal', 'educ'].map(I.categoria).join('')}</div></section></div>`;
  const fs = filtroSub(), titulo = filtro.c ? `${nomeCat(filtro.c)}${fs ? ` › ${fs === '-' ? 'Sem subcategoria' : porSub.get(fs).n}` : ''} ${p.nome}` : filtro.t === 'd' ? `Saídas ${p.nome}` : filtro.t === 'r' ? `Entradas ${p.nome}` : `${total > 0 ? 'Sobrou' : total < 0 ? 'Gastaste a mais' : 'Saldo'} ${p.nome}`;
  const saldoMesmo = !filtro.t && !filtro.c, soEnt = filtro.t === 'r' || cats.find(c => c.id === filtro.c)?.t === 'r';
  const contar = {}; for (const m of ms) contar[m.c] = (contar[m.c] || 0) + 1;
  const todas = [...cats, L.ESPECIAIS[0]], tops = todas.map(c => [c, (soEnt ? t.catsR : t.cats)[c.id] || 0]).filter(x => x[1]).sort((x, y) => y[1] - x[1]).slice(0, 6);
  const lado = [...todas, ...L.ESPECIAIS.slice(1).filter(x => x.id === filtro.c)].map(c => [c, t.cats[c.id] || 0, t.catsR[c.id] || 0]).filter(([c, d, e]) => d || e || (umMes && c.l && !c.o && !filtro.c && filtro.t !== 'r')).sort((x, y) => Math.max(y[1], y[2]) - Math.max(x[1], x[2]));
  const sub = (c, d) => umMes && c.l ? d > c.l ? `<small class="mau">${eur(d - c.l)} acima do limite</small>` : `<small>Restam ${eur(c.l - d)} de ${eur(c.l)}</small>` : `<small>${plural(contar[c.id] || 0, 'movimento', 'movimentos')}</small>`;
  return `<div class="larg corpo">${avisoExemplo()}
    ${barraFiltros()}
    ${mais.avisos()}
    <section class="cartao heroi"><div><h1>${esc(titulo)}</h1><p class="total${saldoMesmo && total ? total > 0 ? ' mais' : ' menos' : ''}">${total < 0 && saldoMesmo ? '−' : ''}${eur(Math.abs(total))}</p>
      <div class="numeros">${filtro.t !== 'd' ? `<span>${filtro.c === L.PROPRIAS ? 'Entradas' : 'Receitas'}<b>${eur(t.rec)}</b></span>` : ''}${filtro.t !== 'r' ? `<span>${filtro.c === L.PROPRIAS ? 'Saídas' : 'Despesas'}<b>${eur(t.des)}</b></span>` : ''}${filtro.c !== L.PROPRIAS && L.entreContas(ms) ? `<span>Entre contas próprias<b>${eur(L.entreContas(ms))}</b></span>` : ''}</div>${notaMes()}</div>
      <div class="importar"><button type="button" class="forte" data-importar>Inserir extratos</button><p>CGD, Banco Montepio e Millennium bcp em PDF, e ActivoBank em Excel. Podes escolher vários de uma vez. Os ficheiros são lidos neste computador e não saem daqui.</p><button type="button" class="link" data-novo>Escrever um movimento à mão</button></div></section>
    ${sem ? `<div class="chamada"><span>${plural(sem, 'movimento que a app não reconhece', 'movimentos que a app não reconhece')}.</span><button type="button" class="forte" data-perguntar>Responder</button></div>` : ''}
    <section class="cartao painel"><div>${grafico(p)}</div>
      <div>${orcamento(p)}</div></section>
    ${cats.some(c => c.id === filtro.c) ? cartaoSubs(noPeriodo(p, base(), passaBase)) : `<section><h2>${soEnt ? 'De onde veio o dinheiro' : 'Categorias com maior despesa'}</h2>${tops.length ? `<div class="topcats">${tops.map(([c, v]) => `<button type="button" data-cat="${esc(c.id)}">${I.categoria(c.id)}<span>${esc(c.nome)}</span><b>${eur(v)}</b></button>`).join('')}</div>` : '<p class="nota">Nada com estes filtros.</p>'}</section>`}
    ${prepararLinha(p, ms)}
    <section class="cartao"><div class="cab"><h2>Últimos movimentos</h2><a href="#movimentos">Ver todos</a></div><div>${ms.slice(0, 6).map(m => linhaMov(m, true)).join('') || '<p class="nota">Sem movimentos com estes filtros.</p>'}</div></section></div>
  <aside>${mais.saldos()}<section><h2>Categorias</h2><div class="linhas">${lado.map(([c, d, e]) => `<button type="button" data-cat="${esc(c.id)}">${I.categoria(c.id)}<b>${esc(c.nome)}</b><span class="val">${e > d ? '+' : ''}${eur(Math.max(d, e))}</span>${sub(c, d)}</button>`).join('')}<button type="button" data-novacat><span class="ico vazia">${I.mais}</span><span class="nova">Nova categoria</span></button></div></section>
    <section>${calendario()}</section>
</aside>`;
}
const avisoExemplo = () => armazem?.modo === 'exemplo' ? '<div class="faixa-exemplo"><span>Dados inventados. Nada do que fizeres aqui fica guardado.</span><button type="button" class="link" data-sair>Sair do exemplo</button></div>' : '';
// Cada lado de uma transferência diz de que conta saiu e em que conta entrou
const resumoCartao = m => { const r = porDesmembrar(m); return `desmembrado em ${plural(comprasDe(m).length - (r ? 1 : 0), 'movimento', 'movimentos')}${r ? `, faltam ${eur(r.v)}` : ''}`; };
function detalhe(m) {
  if (m.c === L.CARTAO) return [nomeCat(m.c), L.conta(m), resumoCartao(m)];
  if (m.c !== L.PROPRIAS) return [nomeCompleto(m), L.conta(m), m.rs ? 'por desmembrar' : m.pm && m.od !== m.d && `compra de ${dataF(m.od, { day: 'numeric', month: 'short' })}`];
  const eu = L.conta(m), x = L.conta(parDe(m) || {}), sai = m.t === 'd'; if (!eu) return [nomeCat(m.c)];
  return [`${sai ? 'Saiu de' : 'Entrou em'} ${eu}${x ? `${sai ? ' para' : ', vindo de'} ${x}` : ', falta indicar a outra conta'}`];
}
const linhaMov = (m, comData) => `<div class="mov"><button type="button" data-mov="${esc(m.id)}">${I.categoria(m.c)}<span class="d">${esc(m.n)}</span><span class="val">${m.t === 'r' ? '+' : '−'}${eur(m.v)}</span><small>${[comData && dataF(m.dr || m.d, { day: 'numeric', month: 'short' }), ...detalhe(m)].filter(Boolean).map(esc).join(' · ')}</small></button>
  ${!comData && m.c === L.SEM ? `<select id="s-${esc(m.id)}" data-escolher="${esc(m.id)}" aria-label="Categoria de ${esc(m.n)}">${opcoes(m.t, m.c)}</select>` : ''}</div>`;
function movimentos() {
  return `<div class="larg corpo">${avisoExemplo()}<div class="cab"><h1>Movimentos</h1><div class="acoes">${movs.length ? `<button type="button" data-selecionar aria-pressed="${!!sel}">${sel ? 'Sair da seleção' : 'Selecionar'}</button>` : ''}<button type="button" data-novo>Novo movimento</button><button type="button" class="forte" data-importar>Inserir extratos</button></div></div>${barraFiltros()}${!sel && !filtro.q.trim() && subsDe(filtro.c).length ? cartaoSubs(noPeriodo(periodo(), movs, passaBase)) : ''}<section class="cartao" style="gap:0">
    <div id="lista">${lista()}</div></section></div>`;
}
let mostrar = 200;
function filtrados() {
  const q = L.norm(filtro.q.trim());
  return (q ? movs.filter(passa) : noPeriodo()).filter(m => (!q || L.norm(`${m.n} ${m.o} ${L.conta(m)} ${nomeCompleto(m)} ${campoEur(m.v)}`).includes(q)));
}
// Seleção para apagar em bloco: null, ou os ids escolhidos. Só ficam escolhidos movimentos que passam nos filtros.
let sel = null;
function barraSel(v) {
  const n = sel.size, todos = n === v.length;
  return `<span role="status">${n ? plural(n, 'movimento escolhido', 'movimentos escolhidos') : 'Carrega nos movimentos que queres escolher'}</span><div class="acoes"><button type="button" class="link" data-seltodos>${todos ? 'Não escolher nenhum' : `Escolher ${v.length === 1 ? 'o que está' : `os ${v.length} que estão`} nestes filtros`}</button><button type="button" data-catsel${n ? '' : ' disabled'}>Mudar categoria</button><button type="button" class="apagar" data-apagarsel${n ? '' : ' disabled'}>Apagar</button></div>`;
}
const linhaSel = m => `<div class="mov"><button type="button" role="checkbox" aria-checked="${sel.has(m.id)}" data-sel="${esc(m.id)}"><span class="ico caixa">${I.svg('M5 12.5l4.5 4.5L19 7.5')}</span><span class="d">${esc(m.n)}</span><span class="val">${m.t === 'r' ? '+' : '−'}${eur(m.v)}</span><small>${detalhe(m).filter(Boolean).map(esc).join(' · ')}</small></button></div>`;
// Apagar um lado de uma transferência apaga também o outro, para os saldos não ficarem desacertados
// Com o pagamento do cartão saem também as compras em que foi desmembrado
const comPares = ms => [...new Set(ms.flatMap(m => [m, parDe(m), ...comprasDe(m)]))].filter(Boolean);
function apagarSel() {
  // Uma compra do cartão só sai com o pagamento inteiro: sozinha, deixava o total errado
  const escolhidos = movs.filter(m => sel?.has(m.id)), ms = comPares(escolhidos.filter(m => !pagamentoDe(m) || sel.has(m.pm))), presas = escolhidos.filter(m => !ms.includes(m)).length;
  if (!ms.length) return escolhidos.length ? avisar('As compras do cartão não se apagam uma a uma. Abre o pagamento do cartão para anular o desmembramento.') : undefined;
  const t = L.totais(ms), ec = L.entreContas(ms), ds = ms.map(m => m.d).sort(), txt = plural(ms.length, 'movimento', 'movimentos');
  mais.formulario({
    titulo: `Apagar ${txt}?`, botao: 'Apagar',
    campos: `<p>${ds[0] === ds.at(-1) ? `De ${esc(dataCurta(ds[0]))}` : `De ${esc(dataCurta(ds[0]))} a ${esc(dataCurta(ds.at(-1)))}`}: receitas ${eur(t.rec)}, despesas ${eur(t.des)}${ec ? `, entre contas próprias ${eur(ec)}` : ''}.</p>${ms.some(m => parDe(m) && !sel.has(m.id)) ? '<p>Inclui o outro lado das transferências entre contas.</p>' : ''}${ms.some(m => m.pm && !sel.has(m.id)) ? '<p>Inclui as compras dos pagamentos do cartão escolhidos.</p>' : ''}${presas ? `<p>${plural(presas, 'compra do cartão fica', 'compras do cartão ficam')}, porque só saem com o pagamento.</p>` : ''}<p class="nota">Saem dos totais e dos gráficos. Se voltares a inserir o mesmo extrato, entram outra vez. O saldo por conta pode não mudar, porque vem do extrato.</p>`,
    guardar: async () => { sel = null; if (await aplicar(ms.flatMap(m => mudaMov(m, null)), `${txt} ${ms.length === 1 ? 'apagado' : 'apagados'}.`)) return ''; sel = new Set(ms.map(m => m.id)); desenhar(); return 'Não consegui apagar. Tenta outra vez.'; },
  });
}
// Categoria e subcategoria para vários movimentos de uma vez
function categorizarSel() {
  const todos = movs.filter(m => sel?.has(m.id)), ms = todos.filter(m => !L.neutra(m.c)), fora = todos.length - ms.length, tp = ms[0]?.t;
  if (!ms.length) return avisar('As transferências entre contas e os pagamentos do cartão já desmembrados não têm categoria.');
  if (ms.some(m => m.t !== tp)) return avisar('Escolhe só despesas ou só receitas: as categorias são diferentes.');
  const c0 = ms.every(m => m.c === ms[0].c) ? ms[0].c : '', s0 = ms.every(m => subDe(m)?.id === subDe(ms[0])?.id) ? subDe(ms[0])?.id : '', s = campoSub('k');
  mais.formulario({
    titulo: `Mudar a categoria de ${plural(ms.length, 'movimento', 'movimentos')}`,
    campos: `<label>Categoria<select id="k-c">${op('', 'Escolhe uma categoria', c0)}${cats.filter(c => c.t === tp && (!c.o || c.id === c0)).map(c => op(c.id, c.nome, c0)).join('')}</select></label><label id="k-sub" hidden>Subcategoria (opcional)<select id="k-sc"></select></label><label id="k-subn" hidden>Nome da subcategoria<input id="k-sn" autocomplete="off" maxlength="40"></label>${fora ? `<p class="nota">${plural(fora, 'movimento fica como está', 'movimentos ficam como estão')}, por ser transferência entre contas ou pagamento do cartão já desmembrado.</p>` : ''}`,
    guardar: async () => {
      const c = $('k-c').value, f = s.falta(), mud = []; if (!c) return 'Escolhe uma categoria.'; if (f) return f; const sc = s.guardar(mud, c), antes = sel;
      mud.push(...ms.flatMap(m => mudaMov(m, { ...m, c, sc, a: 0 }))); sel = null; if (await aplicar(mud, `${plural(ms.length, 'movimento mudado', 'movimentos mudados')}.`)) return ''; sel = antes; desenhar(); return 'Não consegui guardar. Tenta outra vez.';
    },
  });
  s.por(c0, s0); $('k-c').onchange = () => s.por($('k-c').value);
}
function lista() {
  const q = filtro.q.trim(), v = filtrados(); if (sel) { const ids = new Set(v.map(m => m.id)); sel = new Set([...sel].filter(id => ids.has(id))); }
  if (!v.length) return `<p class="nota">${movs.length ? 'Nenhum movimento encontrado.' : 'Ainda não há movimentos. Insere um extrato para começar.'}</p>`;
  const t = somar(v); let dia = '';
  return (sel ? `<div class="barrasel" id="barrasel">${barraSel(v)}</div>` : '') + `<p class="nota">${plural(v.length, 'movimento', 'movimentos')}: ${[!L.neutra(filtro.c) && `receitas ${eur(t.rec)}, despesas ${eur(t.des)}`, L.entreContas(v) && `entre contas próprias ${eur(L.entreContas(v))}`, v.some(m => m.c === L.CARTAO) && `pagamentos do cartão já desmembrados ${eur(v.reduce((a, m) => a + (m.c === L.CARTAO ? m.v : 0), 0))}`].filter(Boolean).join(', ')}${regra() && filtro.p === 'mes' && !q && t.rec ? `. Esta lista mostra as datas verdadeiras: no Resumo, ${regra() === '*' ? 'estas receitas contam' : 'parte destas receitas conta'} em ${esc(nomeMes(L.somaMes(mes, 1)))}.` : ''}</p>` + v.slice(0, mostrar).map(m => (m.d !== dia ? `<p class="dia">${esc(dataF(dia = m.d, { weekday: 'long', day: 'numeric', month: 'long', ...(q ? { year: 'numeric' } : {}) }))}</p>` : '') + (sel ? linhaSel(m) : linhaMov(m))).join('') + (v.length > mostrar ? '<button type="button" class="link" data-mais>Mostrar mais</button>' : '');
}
function categorias() {
  const t = globalThis.Planos.contar(movs, regra()).filter(m => m.d.startsWith(mes)), soma = id => t.filter(m => m.c === id).reduce((a, m) => a + m.v, 0);
  const bloco = (tp, nome) => `<section class="cartao"><h2>${nome}</h2><div>${cats.filter(c => c.t === tp).map(c => `<div class="mov"><button type="button" data-editcat="${esc(c.id)}">${I.categoria(c.id)}<span class="d">${esc(c.nome)}</span><span class="val">${eur(soma(c.id))}</span><small>${c.o ? 'Escondida' : tp === 'd' ? [c.ob ? 'Obrigatória' : '', esc(mais.grupos().find(g => g.id === c.gr)?.nome || ''), c.l ? 'Limite de ' + eur(c.l) + ' por mês' : ''].filter(Boolean).join(' · ') || 'Sem limite' : ''}${!c.o && subsDe(c.id).length ? `${tp === 'd' ? ' · ' : ''}${esc(subsDe(c.id).map(x => x.n).join(', '))}` : ''}</small></button></div>`).join('')}</div></section>`;
  return `<div class="larg corpo">${avisoExemplo()}<div class="cab"><div><h1>Categorias</h1><p class="nota">Clica numa categoria para mudar o nome, as subcategorias, o grupo, o limite mensal ou se é obrigatória.</p></div><div class="acoes"><button type="button" class="link" data-limite>${limite ? `Limite total: ${eur(limite)} por mês` : 'Definir limite total'}</button><button type="button" class="forte" data-novacat>Nova categoria</button></div></div>${navMes()}<div class="pares">${bloco('d', 'Despesas')}${bloco('r', 'Receitas')}</div>
    ${mais.cartaoContas()}<section class="cartao" id="receitas"><h2>Mês das receitas</h2>${mais.notaReceitas()}</section>
    ${mais.cartaoGrupos()}
    <section class="cartao"><h2>Extratos inseridos</h2>${imports.length ? `<div>${imports.map(i => `<div class="mov simples"><div style="padding:10px 0"><span class="d">${esc(i.f)}</span><br><small>${esc(i.b)} · ${plural(i.q, 'movimento', 'movimentos')}</small></div><div class="acoes" style="grid-column:auto"><button type="button" class="link" data-mudarconta="${esc(i.id)}">Mudar de conta</button><button type="button" class="link" data-retirar="${esc(i.id)}">Retirar</button></div></div>`).join('')}</div>` : '<p class="nota">Ainda não inseriste nenhum.</p>'}</section>
    <section class="cartao"><h2>Os teus dados</h2><p class="nota">${armazem?.modo === 'exemplo' ? 'Dados de exemplo. Nada fica guardado.' : 'Guardados só neste computador, cifrados com a tua palavra-passe. A app não usa a internet. Faz uma cópia de segurança de vez em quando: se o disco avariar, não há outra. A cópia também vai cifrada, mas o ficheiro para Excel não: qualquer pessoa o consegue abrir.'}</p>
    <div class="acoes"><button type="button" data-exportar="csv">Exportar para Excel (CSV)</button><button type="button" data-exportar="json">Fazer cópia de segurança</button><button type="button" data-repor>Repor uma cópia</button>${globalThis.disco ? '<button type="button" data-pasta>Abrir a pasta dos dados</button>' : ''}</div></section>${blocoSeguranca()}</div>`;
}
const blocoSeguranca = () => !globalThis.disco || armazem?.modo === 'exemplo' ? '' : `<section class="cartao" id="seguranca"><h2>Segurança</h2><p class="nota">A app bloqueia sozinha ao fim de 5 minutos sem a usares, e quando o Windows bloqueia ou adormece.</p>
    <div class="acoes"><button type="button" data-bloquear>Bloquear agora</button><button type="button" data-senha>Mudar palavra-passe ou código</button>${seguranca?.hello ? '<button type="button" data-hello="0">Desativar impressão digital</button>' : seguranca?.pode ? '<button type="button" data-hello="1">Ativar impressão digital</button>' : ''}</div>
    ${!seguranca ? '' : `<p class="nota">${seguranca.pode ? 'A impressão digital usa o Windows Hello. Atenção: o Windows aceita também o PIN ou o rosto, por isso quem souber o teu PIN do Windows consegue entrar na app.' : 'Para entrares com impressão digital, configura primeiro o Windows Hello nas Definições do Windows e volta a abrir a app.'}</p>`}</section>`;
function biblioteca() {
  return `<div class="larg corpo">${avisoExemplo()}<div class="cab"><div><h1>Biblioteca</h1><p class="nota">O texto que vem do banco e a descrição e categoria que escolheste para ele. A app usa-as sozinha nos próximos extratos.</p></div><button type="button" class="forte" data-novadic>Nova associação</button></div>
    <section class="cartao"><h2>${plural(dic.length, 'associação', 'associações')}</h2>
    ${dic.length ? `<div class="filtros"><input id="qd" type="search" placeholder="Procurar" aria-label="Procurar na biblioteca" value="${esc(filtro.d)}"></div><div id="listadic">${listaDic()}</div>` : '<p class="nota">Ainda está vazia. Quando um extrato trouxer um movimento desconhecido, a app pergunta-te o que é e guarda aqui a resposta.</p>'}</section></div>`;
}
function listaDic() {
  const q = L.norm(filtro.d.trim()), v = dic.filter(e => !q || L.norm(`${e.n} ${e.o} ${e.k} ${nomeCompleto(e)}`).includes(q));
  return v.map(e => `<div class="mov"><button type="button" data-dic="${esc(e.id)}">${I.categoria(e.c)}<span class="d">${esc(e.n || e.o)}</span><span class="val">${esc(nomeCompleto(e))}</span><small>${!e.s && !e.x && L.transferencia(e.k) ? 'Transferência, pergunta sempre · ' : ''}${e.x ? 'Contém: ' : ''}${esc(e.k)} · ${e.t === 'r' ? 'Receita' : 'Despesa'}</small></button></div>`).join('') || '<p class="nota">Nada encontrado.</p>';
}
const mais = globalThis.criarMais({
  get regra() { return regra(); }, bancos: L.CONTAS.filter(x => x !== 'Dinheiro'), bancoDe: b => bancoDe(b), contas: () => contas(), contasEmUso: () => contasEmUso(), mudouNome: (a, b) => { if (filtro.b === a) { filtro.b = b; desenhar(); } },
  get docs() { return docs; }, get movs() { return movs; }, get cats() { return cats; }, get subs() { return subs; }, subDe, get imports() { return imports; }, get mes() { return mes; },
  esc, eur, campoEur, plural, nomeMes, dataF, dataCurta, op, avisar, aplicar, novoId, nomeCat, navMes, avisoExemplo, desenhar: () => desenhar(), irPara: h => irPara(h),
});
const ecras = { resumo, movimentos, categorias, biblioteca, ...mais.ecras }, ecra = () => ecras[location.hash.slice(1)] ? location.hash.slice(1) : 'resumo';
function desenhar() {
  const e = ecra(); document.body.dataset.ecra = e === 'resumo' && movs.length ? 'resumo' : '';
  if (document.activeElement !== $('procura')) $('procura').value = filtro.q;
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + e ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (!pronto && !movs.length) { main.innerHTML = `<div class="larg vazio"><p>${esc(problema || 'A abrir os teus dados…')}</p>${problema && globalThis.disco ? '<p style="margin-top:16px"><button type="button" data-pasta>Abrir a pasta dos dados</button></p>' : ''}</div>`; return; }
  obsLinha.disconnect();
  const foco = document.activeElement, fid = foco?.id, sel = fid === 'qd' ? foco.selectionStart : null;
  main.innerHTML = ecras[e]();
  mais.depois();
  if ($('svg')) obsLinha.observe($('svg'));
  if (fid && main.contains($(fid))) { $(fid).focus(); if (sel != null) $(fid).setSelectionRange(sel, sel); }
}
addEventListener('hashchange', () => { mostrar = 200; sel = null; desenhar(); scrollTo(0, 0); });
const irPara = h => { if (ecra() === h) desenhar(); else location.hash = h; };

// ---------- Ações ----------
main.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (mais.clique(d)) return;
  if (d.sel && sel) { if (!sel.delete(d.sel)) sel.add(d.sel); b.setAttribute('aria-checked', sel.has(d.sel)); $('barrasel').innerHTML = barraSel(filtrados()); return; }
  if ('selecionar' in d) { sel = sel ? null : new Set(); desenhar(); main.querySelector('[data-selecionar]')?.focus(); return; }
  if ('seltodos' in d) { const v = filtrados(); sel = new Set(sel.size === v.length ? [] : v.map(m => m.id)); $('lista').innerHTML = lista(); main.querySelector('[data-seltodos]')?.focus(); return; }
  if ('apagarsel' in d) return apagarSel();
  if ('catsel' in d) return categorizarSel();
  if (d.fsub) { filtro.s = filtroSub() === d.fsub ? '' : d.fsub; filtro.sde = filtro.c; mostrar = 200; desenhar(); main.querySelector(`[data-fsub="${d.fsub}"]`)?.focus(); return; }
  if ('importar' in d) $('ficheiros').click();
  else if ('novo' in d) abrirMov();
  else if (d.mov) abrirMov(movs.find(m => m.id === d.mov));
  else if (d.mes) { mes = L.somaMes(mes, +d.mes); mostrar = 200; desenhar(); main.querySelector(`[data-mes="${d.mes}"]`)?.focus(); }
  else if ('limpar' in d) { filtro.c = filtro.s = filtro.t = filtro.b = filtro.q = ''; desenhar(); $('fp').focus(); }
  else if (d.ir) { if (d.ir.length === 4) { mes = d.ir + mes.slice(4); filtro.p = 'ano'; } else { mes = d.ir; filtro.p = 'mes'; } desenhar(); main.querySelector(`[data-ir="${d.ir}"]`)?.focus(); }
  else if (d.cat) { filtro.s = ''; filtro.c = d.cat; filtro.q = ''; irPara('movimentos'); }
  else if ('mais' in d) { mostrar += 200; $('lista').innerHTML = lista(); }
  else if (d.editcat) abrirCat(cats.find(c => c.id === d.editcat));
  else if ('novacat' in d) abrirCat();
  else if ('perguntar' in d) { const ids = new Set(noPeriodo(periodo(), base()).map(m => m.id)); perguntar(m => ids.has(m.id), '', null); }
  else if (d.dic) abrirDic(dic.find(x => x.id === d.dic));
  else if ('novadic' in d) abrirDic();
  else if ('limite' in d) { $('l-v').value = limite ? campoEur(limite) : ''; $('l-erro').textContent = ''; $('dlim').showModal(); }
  else if (d.diacal) { Object.assign(filtro, { p: 'int', de: d.diacal, ate: d.diacal, q: '' }); irPara('movimentos'); }
  else if (d.retirar) {
    const i = imports.find(x => x.id === d.retirar), doExtrato = movs.filter(m => m.g === i.id), fora = [...new Set(doExtrato.flatMap(m => [m, ...comprasDe(m)]))];
    // O outro lado, se veio de outro extrato, fica à espera de conta; se foi a app que o criou, sai também
    const sai = new Set(fora.map(m => m.id)), outros = fora.map(parDe).filter(x => x && !sai.has(x.id));
    aplicar([...fora.flatMap(m => mudaMov(m, null)), ...outros.flatMap(x => mudaMov(x, x.b ? { ...x, par: '' } : null)), ['imports', 'i', i.id, null]], `Extrato retirado, com ${plural(fora.length, 'movimento', 'movimentos')}.`);
  }
  else if ('exemplo' in d) { mes = null; armazem = globalThis.Armazem.abrirExemplo(globalThis.dadosExemplo(new Date()), receber); desenhar(); }
  else if ('sair' in d) { Object.assign(filtro, { q: '', c: '', d: '', t: '', b: '', p: 'mes', de: '', ate: '' }); iniciar(); }
  else if ('pasta' in d) globalThis.disco.abrirPasta();
  else if ('bloquear' in d) globalThis.disco.bloquear();
  else if ('senha' in d) globalThis.Entrada.mudar(() => { if (seguranca) seguranca.hello = false; desenhar(); avisar('Palavra-passe e código mudados.'); });
  else if (d.hello) {
    b.disabled = true; const liga = d.hello === '1', r = await (liga ? globalThis.disco.helloAtivar() : globalThis.disco.helloDesativar()).catch(() => ({ erro: 'falhou' }));
    if (r.ok) seguranca.hello = liga; desenhar();
    avisar(r.ok ? liga ? 'Impressão digital ativada. A palavra-passe continua a servir.' : 'Impressão digital desativada.' : r.erro === 'cancelado' ? 'Pedido cancelado. Nada mudou.' : 'O Windows Hello não deixou ativar a impressão digital. Nada mudou: continuas a entrar com a palavra-passe.');
  }
  else if ('repor' in d) $('copia').click();
  else if (d.exportar) exportar(d.exportar);
});
// A procura do topo mostra logo os movimentos encontrados, em todas as datas
$('procura').oninput = e => { filtro.q = e.target.value; mostrar = 200; if (ecra() !== 'movimentos') { if (filtro.q.trim()) location.hash = 'movimentos'; } else if ($('lista')) $('lista').innerHTML = lista(); }; // sem lista, o ecrã ainda está a mudar e desenha-se já com a procura
main.addEventListener('input', e => { if (e.target.id === 'qd') { filtro.d = e.target.value; $('listadic').innerHTML = listaDic(); } });
main.addEventListener('change', e => {
  if (/^f[a-z]+$/.test(e.target.id)) return mudarFiltro(e.target.id, e.target.value);
  if (mais.mudar(e.target)) return;
  const id = e.target.dataset.escolher; if (id) { const m = movs.find(x => x.id === id); if (e.target.value === L.PROPRIAS) { e.target.value = m.c; return m.pm ? avisar(SO_COMPRA) : abrirMov(m, true); } guardarMov(m, { ...m, c: e.target.value, a: 0 }); }
});
/* Guarda uma associação na biblioteca e aplica-a aos movimentos com o mesmo texto que não foram mudados à mão.
   Junta tudo a mud e devolve quantos outros movimentos mudaram. */
function associar(mud, e, fora, soSem) {
  const id = e.id || dic.find(x => x.t === e.t && x.k === e.k)?.id || novoId(), ent = { t: e.t, k: e.k, o: e.o, n: e.n, c: e.c, sc: e.sc || '', x: e.x || 0, s: 1 };
  mud.push(['dic', 'r', id, ent]);
  const g = L.criarAdivinho([...dic.filter(x => x.id !== id), { ...ent, id }]); let n = 0;
  for (const m of movs) if (m.id !== fora && !m.par && m.a && (!soSem || m.c === L.SEM) && m.o && m.t === e.t && (m.c !== e.c || (e.n && m.n !== e.n) || (e.sc && m.sc !== e.sc)) && g(m.o, m.t).e === id) {
    n++; mud.push(...mudaMov(m, { ...m, c: e.c, sc: e.sc || (m.c === e.c ? m.sc : ''), n: e.n || m.n, a: 2 }));
  }
  return n;
}
function lembrarTexto(mud, m) {
  if (m.c === L.SEM || !L.chave(m.o)) return 0; const ja = dic.find(x => x.t === m.t && x.k === L.chave(m.o));
  return associar(mud, { ...ja, t: m.t, k: L.chave(m.o), o: m.o, n: m.n, c: m.c, sc: m.sc }, m.id);
}
function guardarMov(antes, depois, lembrar, mais = []) {
  const mud = [...mudaMov(antes, depois), ...mais], n = lembrar ? lembrarTexto(mud, depois) : 0;
  return aplicar(mud, antes ? n ? `Guardado, e aplicado também a ${plural(n, 'movimento igual', 'movimentos iguais')}.` : 'Guardado.' : 'Movimento adicionado.');
}

// ---------- Perguntas sobre movimentos desconhecidos ----------
let fila = [], respostas = 0, total = 0, aoAcabar = null;
function perguntar(quais, resumo, fim) {
  const grupos = new Map();
  for (const m of movs) if (m.c === L.SEM && quais(m)) { const k = L.chave(m.o) && !L.transferencia(m.o) ? m.t + L.chave(m.o) : m.id; grupos.set(k, [...(grupos.get(k) || []), m.id]); }
  fila = [...grupos.values()]; if (!fila.length) return false;
  respostas = 0; total = fila.length; aoAcabar = fim; $('aviso').hidden = true; $('p-res').textContent = resumo; mostrarPergunta(); $('dperg').showModal(); $('p-n').focus(); return true;
}
function mostrarPergunta() {
  // Uma resposta anterior pode já ter resolvido este grupo
  while (fila.length && !fila[0].some(id => movs.find(m => m.id === id)?.c === L.SEM)) fila.shift();
  if (!fila.length) return $('dperg').close();
  const ms = movs.filter(m => fila[0].includes(m.id)), m = ms[0], texto = !!L.chave(m.o);
  $('dperg-t').textContent = total > 1 ? `Que movimento é este? (${total - fila.length + 1} de ${total})` : 'Que movimento é este?';
  $('p-o').textContent = m.o || m.n; $('p-v').textContent = (m.t === 'r' ? '+' : '−') + eur(m.v);
  $('p-det').textContent = [L.conta(m), m.pm ? `compra de ${dataCurta(m.od)}` : dataCurta(m.d), ms.length > 1 ? `e mais ${ms.length - 1} com o mesmo texto` : ''].filter(Boolean).join(', ');
  $('p-n').value = m.o ? m.n : ''; $('p-c').innerHTML = `<option value="">Escolhe uma categoria</option>${opcoes(m.t, '', true)}<option value="+">Criar nova categoria…</option>`;
  ladoOutro.limpar(); ladoOutro.por('', 'Indico depois'); $('q-ct-nome').textContent = m.t === 'd' ? 'Conta onde entrou o dinheiro' : 'Conta de onde saiu o dinheiro'; verOutra();
  subP.por(''); $('p-nova').hidden = true; $('p-nc').value = ''; $('p-lemb').hidden = !texto; $('p-l').checked = texto && !L.transferencia(m.o);
  const ult = texto && movs.find(x => x.id !== m.id && x.t === m.t && x.c !== L.SEM && L.chave(x.o) === L.chave(m.o));
  $('p-ult').textContent = ult ? `Outro movimento com este texto, de ${dataCurta(ult.d)}: ${ult.n}, ${nomeCompleto(ult)}.` : ''; $('p-erro').textContent = '';
  if ($('dperg').open) { $('p-n').focus(); $('p-n').select(); }
}
// Numa transferência entre contas próprias, pergunta logo qual é a outra conta
const emPergunta = () => movs.filter(m => fila[0]?.includes(m.id)), ladoOutro = campoConta('q', () => { const ms = emPergunta(), m = ms[0]; return m && ms.length === 1 && $('p-c').value === L.PROPRIAS ? { t: m.t === 'd' ? 'r' : 'd', v: m.v, d: m.d } : null; });
const subP = campoSub('p'), subF = campoSub('f'), subD = campoSub('d');
const verOutra = () => { $('q-conta').hidden = $('p-c').value !== L.PROPRIAS; ladoOutro.ver(); };
$('p-c').onchange = () => { verOutra(); subP.por($('p-c').value); $('p-nova').hidden = $('p-c').value !== '+'; if ($('p-c').value === '+') $('p-nc').focus(); };
$('p-saltar').onclick = () => { fila.shift(); mostrarPergunta(); };
$('dperg').onclose = () => { const f = aoAcabar; aoAcabar = null; fila = []; if (respostas) avisar(`${plural(respostas, 'resposta guardada', 'respostas guardadas')}. Podes mudá-las na Biblioteca ou no próprio movimento.`); else f?.(); };
let aGuardar = false;
$('fperg').onsubmit = async e => {
  e.preventDefault(); if (aGuardar) return;
  const ms = movs.filter(m => fila[0].includes(m.id)), m = ms[0], mud = []; let c = $('p-c').value; const n = $('p-n').value.trim() || m.n;
  if (!c) { $('p-c').focus(); return $('p-erro').textContent = 'Escolhe uma categoria, ou salta este movimento.'; }
  if (c === L.PROPRIAS) { const f = ms.some(x => x.pm) ? SO_COMPRA : ladoOutro.falta() || (ms.some(x => L.conta(x) === ladoOutro.nome()) ? 'Escolhe uma conta diferente da do extrato.' : ''); if (f) return $('p-erro').textContent = f; }
  { const f = subP.falta(); if (f) return $('p-erro').textContent = f; }
  if (c === '+') {
    const nome = $('p-nc').value.trim(); if (!nome) { $('p-nc').focus(); return $('p-erro').textContent = 'Dá um nome à nova categoria.'; }
    const ja = cats.find(x => x.t === m.t && !x.o && L.norm(x.nome) === L.norm(nome)); c = ja?.id || novoId();
    if (!ja) mud.push(['cats', 'c', c, { nome, t: m.t, l: 0, o: 0 }]);
  }
  const lembrar = L.chave(m.o) && $('p-l').checked, sc = subP.guardar(mud, c);
  if (lembrar) associar(mud, { t: m.t, k: L.chave(m.o), o: m.o, n, c, sc }, '', true); else for (const x of ms) mud.push(...mudaMov(x, { ...x, n, c, sc, a: 0 }));
  if (c === L.PROPRIAS && ladoOutro.nome()) for (const x of ms) {
    const y = ladoOutro.achado(); ligar(mud, { antes: x, depois: { ...x, n } }, y ? { antes: y, depois: y } : { antes: null, depois: novoLado(x.t === 'd' ? 'r' : 'd', { v: x.v, d: x.d, ct: ladoOutro.nome(), n }) });
  }
  aGuardar = true; const ok = await aplicar(mud); aGuardar = false;
  if (!ok) return $('p-erro').textContent = 'Não consegui guardar. Tenta outra vez.';
  respostas++; fila.shift(); mostrarPergunta();
};

// ---------- Biblioteca ----------
let dicEd = null;
const catsDic = sel => $('d-c').innerHTML = `<option value="">Escolhe uma categoria</option>${opcoes($('d-r').checked ? 'r' : 'd', sel, true)}`;
function abrirDic(e) {
  if (!armazem) return avisar(problema || 'Os teus dados ainda estão a abrir.');
  dicEd = e || null; $('ddic-t').textContent = e ? 'Editar associação' : 'Nova associação'; $('d-k').value = e?.k || ''; $('d-n').value = e?.n || ''; $('d-tipo').hidden = !!e;
  $(e?.t === 'r' ? 'd-r' : 'd-d').checked = true; catsDic(e?.c); subD.por(e?.c, e?.sc); $('d-apagar').hidden = !e; $('d-erro').textContent = ''; $('ddic').showModal();
}
$('d-d').onchange = $('d-r').onchange = () => { catsDic(); subD.por(''); }; $('d-c').onchange = () => subD.por($('d-c').value);
$('fdic').onsubmit = async ev => {
  ev.preventDefault(); const erro = t => $('d-erro').textContent = t, t = $('d-r').checked ? 'r' : 'd', c = $('d-c').value, igual = dicEd && $('d-k').value.trim() === dicEd.k, k = igual ? dicEd.k : L.chave($('d-k').value);
  if (!/[A-Z0-9]/.test(k)) { $('d-k').focus(); return erro('Escreve o texto que aparece no extrato.'); }
  if (!c) { $('d-c').focus(); return erro('Escolhe uma categoria.'); }
  if (dic.some(x => x.id !== dicEd?.id && x.t === t && x.k === k)) return erro('Já existe uma associação com este texto.');
  const f = subD.falta(); if (f) return erro(f);
  const mud = [], sc = subD.guardar(mud, c), n = associar(mud, { id: dicEd?.id, t, k, o: dicEd?.o || $('d-k').value.trim(), n: $('d-n').value.trim(), c, sc, x: igual ? dicEd.x : 1 });
  if (await aplicar(mud, `Associação guardada${n ? ` e aplicada a ${plural(n, 'movimento', 'movimentos')}` : ''}.`)) $('ddic').close();
};
$('d-apagar').onclick = async () => { if (await aplicar([['dic', 'r', dicEd.id, null]], 'Associação apagada. Os movimentos ficam como estão.')) $('ddic').close(); };

// Contas que a app já conhece: as de sempre, as dos extratos e as que o utilizador criou. b é o nome da conta; o banco sabe-se à parte
const registo = () => limpos(docs.contas?.k).map(([, v]) => v);
const contasEmUso = () => [...new Set([...registo().map(x => x.n), ...imports.map(i => i.b), ...limpos(docs.saldos?.s).map(([, v]) => v.b), ...movs.filter(m => !m.pm).map(L.conta)])].filter(Boolean);
const contas = () => { const uso = contasEmUso(); const com = new Set(imports.map(i => bancoDe(i.b))); return [...new Set([...L.CONTAS.filter(x => !com.has(x)), ...uso])]; };
function bancoDe(nome) { const r = registo().find(x => x.n === nome); return r ? r.bk || '' : imports.find(i => i.b === nome && i.bk)?.bk || (x => x !== 'Dinheiro' && L.CONTAS.includes(x) ? x : '')(L.mesmaConta(nome, L.CONTAS)); }
/* A que conta pertence um extrato. Não pergunta quando o número da conta já é conhecido, ou quando só há uma conta desse banco e
   nada indica que seja outra. null se o utilizador cancelar. */
async function contaDoExtrato(nome, r) {
  const conhecido = new Set(imports.filter(i => L.mesmoNumero(i.nc, r.num)).map(i => i.b)); if (conhecido.size === 1) return [...conhecido][0];
  const banco = r.banco && r.banco !== 'Outro banco' ? r.banco : r.sugestao || '', doBanco = banco ? contasEmUso().filter(x => bancoDe(x) === banco) : [], lembrada = contaLembrada(r.cab);
  // Número novo numa conta que já tem extratos: pode ser outra conta do mesmo banco, por isso pergunta
  const outroNumero = b => r.num && imports.some(i => i.b === b);
  if (r.folha && !r.banco) { if (lembrada && contasEmUso().filter(x => bancoDe(x) === bancoDe(lembrada)).length < 2 && !outroNumero(lembrada) && !r.outra) return lembrada; }
  else if (banco && !r.outra && doBanco.length < 2 && (!doBanco[0] || L.mesmaConta(banco, doBanco) !== banco || doBanco[0] === banco || imports.some(i => i.b === doBanco[0])) && !(doBanco[0] && outroNumero(doBanco[0]))) return doBanco[0] || banco;
  return pedirConta(nome, r, banco, doBanco, lembrada);
}
/* Um campo de conta: lista, nome de uma conta nova e, nas transferências, o movimento do extrato que pode ser esse lado.
   procurar() devolve {t, v, d} do lado a procurar, ou null. */
function campoConta(p, procurar) {
  const ct = $(p + '-ct'), cn = $(p + '-cn'), cs = $(p + '-cs'); let achados = [];
  const nome = () => { if (ct.value !== '+') return ct.value; const x = cn.value.trim(); return contas().find(y => L.norm(y) === L.norm(x)) || x; };
  const ver = () => {
    $(p + '-nova').hidden = ct.value !== '+'; const x = !ct.disabled && procurar(), antes = cs.value, chave = achados.map(m => m.id).join();
    achados = x ? L.candidatos(movs, { ...x, conta: nome() }, emEdicao?.id) : [];
    $(p + '-cand').hidden = !achados.length; if (chave === achados.map(m => m.id).join() && antes) return;
    cs.innerHTML = (achados.length > 1 ? op('', 'Escolhe qual é', '') : '') + achados.map(m => op(m.id, `${dataCurta(m.d)}, ${m.n}`)).join('') + op('-', 'Nenhum destes');
  };
  ct.onchange = () => { ver(); if (ct.value === '+') cn.focus(); }; cn.oninput = ver;
  return { ver, nome, limpar: () => { achados = []; cs.innerHTML = ''; },
    por: (v, vazio, fixa) => { cn.value = ''; ct.disabled = !!fixa; ct.innerHTML = op('', vazio, v || '') + contas().map(x => op(x, x, v)).join('') + op('+', 'Outra conta…'); },
    falta: () => { if (ct.value === '+' && !cn.value.trim()) { cn.focus(); return 'Escreve o nome da conta.'; } if (!$(p + '-cand').hidden && !cs.value) { cs.focus(); return 'Há mais do que um movimento possível. Escolhe qual é.'; } return ''; },
    achado: () => achados.find(m => m.id === cs.value) };
}
/* Junta a mud os dois lados de uma transferência. Cada lado: {antes, depois}; antes é null quando é novo. */
const TRANSF = 'Transferência entre contas', novoLado = (t, x) => ({ id: novoId(), od: x.d, d: x.d, t, v: x.v, n: TRANSF, o: '', b: '', g: '', ...x });
const ligar = (mud, a, b) => { for (const [x, y] of [[a, b], [b, a]]) mud.push(...mudaMov(x.antes, { ...x.depois, c: L.PROPRIAS, a: 0, par: y.depois.id })); };

// ---------- Pagamento do cartão: desmembrar nas compras do extrato do cartão ----------
const SO_COMPRA = 'Uma compra do cartão não pode ser uma transferência entre contas.', VISA = 'Cartão Visa';
let aDesmembrar = null;
$('f-desm').onclick = async () => {
  const m = emEdicao; if (m.c !== L.CARTAO) { aDesmembrar = m.id; return $('visa').click(); }
  // Ao anular, o pagamento volta à categoria que tinha e as compras saem
  if (await aplicar([...mudaMov(m, { ...m, c: m.c0 || L.SEM, c0: '', a: 0 }), ...comprasDe(m).flatMap(x => mudaMov(x, null))], 'Desmembramento anulado. O pagamento voltou a contar por inteiro.')) $('dmov').close();
};
$('visa').onchange = async e => {
  const f = e.target.files[0], m = ids.get(aDesmembrar); e.target.value = ''; if (!f || !m) return;
  const { r, erro } = await lerFicheiro(f, { d: m.d }); if (!r?.linhas.length) { ultimoRel = r?.relatorio || null; $('dmov').close(); return avisar(erro, null, !!ultimoRel); }
  $('dmov').close(); ultimoRel = r.relatorio; desmembrar(m, f.name, r);
};
function desmembrar(m, nome, r) {
  const ls = L.prepararCartao(r.linhas, m.v, movs.filter(x => x.pm && !x.rs)), fora = /^\d+ linhas? fic/, falta = r.avisos.filter(a => fora.test(a));
  const f = mais.formulario({
    titulo: 'Desmembrar o pagamento do cartão', botao: 'Desmembrar', largo: true,
    campos: `<p>${esc(nome)}: ${plural(ls.length, 'movimento lido', 'movimentos lidos')}.${falta.length ? ` ${esc(falta.join(' '))}` : ''} Tira o visto ao que não faz parte deste pagamento.</p>
      <div class="scroll"><table><thead><tr><th>Incluir</th><th>Data</th><th>Descrição</th><th class="n">Valor</th></tr></thead><tbody>${ls.map((l, i) => `<tr><td><input type="checkbox" data-linha="${i}"${l.fica ? ' checked' : ''} aria-label="Incluir ${esc(l.n)}"></td><td>${esc(l.d.split('-').reverse().slice(0, 2).join('/'))}</td><td>${esc(l.n || 'Sem descrição')}${l.rep ? '<br><small>Já está noutro pagamento</small>' : ''}</td><td class="n">${l.t === 'r' ? '+' : '−'}${eur(l.v)}</td></tr>`).join('')}</tbody></table></div>
      <div class="numeros"><span>Saiu da conta<b>${eur(m.v)}</b></span><span>Total do cartão<b id="k-soma"></b></span><span>Diferença<b id="k-dif"></b></span></div><p class="nota" id="k-nota"></p><button type="button" class="link" id="k-rel">Ver relatório sem dados pessoais</button>`,
    guardar: async () => {
      if (L.somaCartao(ls) !== m.v) return 'O total do cartão ainda não é igual ao que saiu da conta. Não alterei nada.';
      const g = novoId(), adivinha = L.criarAdivinho(dic, eliminadas(), catVisa);
      const novos = ls.filter(l => l.fica).map((l, i) => { const s = adivinha(l.n, l.t), c = s.c === L.PROPRIAS || s.c === catVisa ? L.SEM : s.c; return { id: g + i.toString(36).padStart(3, '0'), d: m.d, od: l.d, t: l.t, v: l.v, n: s.n || l.n || 'Sem descrição', o: l.n, b: '', ct: VISA, pm: m.id, c, sc: s.sc, a: s.e ? 2 : 1, g: '' }; });
      const txt = `Pagamento desmembrado em ${plural(novos.length, 'movimento', 'movimentos')}.`, ok = await aplicar([...mudaMov(m, { ...m, c: L.CARTAO, c0: m.c, a: 0 }), ...novos.flatMap(x => mudaMov(null, x))], txt);
      if (!ok) return 'Não consegui guardar. Tenta outra vez.'; const volta = desfazer, q = new Set(novos.map(x => x.id));
      setTimeout(() => perguntar(x => q.has(x.id), txt, () => avisar(txt, volta))); return '';
    },
  });
  const ver = () => {
    f.querySelectorAll('[data-linha]').forEach(x => { ls[x.dataset.linha].fica = x.checked; }); const s = L.somaCartao(ls), dif = m.v - s;
    $('k-soma').textContent = eur(s); $('k-dif').textContent = eur(dif); $('k-dif').className = dif ? 'mau' : ''; f.querySelector('.forte').disabled = !!dif;
    $('k-nota').textContent = dif ? 'Só dá para desmembrar quando a diferença for zero. Confirma se é o extrato do mês certo.' : `Bate certo. As compras contam no dia do pagamento, ${dataCurta(m.d)}, e a data de cada uma fica só como informação.`;
  };
  f.addEventListener('change', ver); $('k-rel').onclick = verRel; ver();
}

/* Desmembrar à mão: compras escritas pelo utilizador. O que faltar para o total fica num movimento "por desmembrar" (rs) na categoria
   Cartão Visa, para as despesas somarem sempre o que saiu da conta. Serve também para completar ou corrigir um desmembramento. */
$('f-mao').onclick = () => { const m = emEdicao; $('dmov').close(); desmembrarMao(m); };
function desmembrarMao(m) {
  const antes = comprasDe(m).sort((a, b) => a.id < b.id ? -1 : 1), resto = antes.find(x => x.rs), linhas = new Map(); let n = 0;
  const f = mais.formulario({
    titulo: m.c === L.CARTAO ? 'Compras deste pagamento' : 'Desmembrar o pagamento à mão', largo: true,
    campos: `<p>${esc(m.n)}, ${esc(dataCurta(m.d))}. Escreve as compras que fazem parte deste pagamento.</p><div class="scroll" id="k-compras"></div><button type="button" class="link" id="k-mais">Adicionar compra</button>
      <div class="numeros"><span>Saiu da conta<b>${eur(m.v)}</b></span><span>Total das compras<b id="k-soma"></b></span><span>Por desmembrar<b id="k-dif"></b></span></div><p class="nota" id="k-nota"></p>`,
    guardar: async () => {
      const mud = [], g = novoId(), ficam = new Set(); let soma = 0, i = 0;
      for (const [k, l] of linhas) {
        const nome = $(k + '-n').value.trim(), vt = $(k + '-v').value.trim(); if (!nome && !vt && !l.x) continue;
        const v = valorCompra(vt), od = $(k + '-d').value || m.d, falta = l.sub.falta();
        if (!v) { $(k + '-v').focus(); return `Escreve o valor${nome ? ` de ${nome}` : ' da compra'}, por exemplo 12,50.`; } if (!L.valida(od)) { $(k + '-d').focus(); return 'Escolhe uma data válida, ou deixa em branco.'; } if (falta) return falta;
        const t = v < 0 ? 'r' : 'd', escolhida = $(k + '-c').value, c = escolhida, sc = l.sub.guardar(mud, c); soma += v;
        const x = { ...(l.x || { id: g + (i++).toString(36).padStart(3, '0'), o: '', b: '', ct: VISA, pm: m.id, g: '' }), d: m.d, od, t, v: Math.abs(v), n: nome || (c === L.SEM ? 'Sem descrição' : nomeCat(c)), c, sc, a: l.x && l.x.c === c && l.x.n === nome ? l.x.a : 0 };
        ficam.add(x.id); mud.push(...mudaMov(l.x || null, x));
      }
      if (!ficam.size) return 'Escreve pelo menos uma compra.'; if (soma > m.v) return 'As compras somam mais do que saiu da conta. Não alterei nada.';
      for (const x of antes) if (!x.rs && !ficam.has(x.id)) mud.push(...mudaMov(x, null));
      const falta = m.v - soma, cVisa = cats.some(c => c.id === catVisa) ? catVisa : L.SEM;
      if (falta || resto) mud.push(...mudaMov(resto || null, falta ? { ...(resto || { id: g + 'zzz', od: m.d, o: '', b: '', ct: VISA, pm: m.id, g: '', rs: 1, n: 'Cartão Visa por desmembrar', c: cVisa }), d: m.d, t: 'd', v: falta } : null));
      if (m.c !== L.CARTAO) mud.push(...mudaMov(m, { ...m, c: L.CARTAO, c0: m.c, a: 0 }));
      return await aplicar(mud, `Pagamento desmembrado em ${plural(ficam.size, 'compra', 'compras')}.${falta ? ` Faltam ${eur(falta)}, que ficam em ${nomeCat(resto?.c || cVisa)}.` : ''}`) ? '' : 'Não consegui guardar. Tenta outra vez.';
    },
  });
  const ver = () => {
    const s = [...linhas.keys()].reduce((a, k) => a + (valorCompra($(k + '-v').value) || 0), 0), dif = m.v - s;
    f.querySelector('.erro').textContent = ''; $('k-soma').textContent = eur(s); $('k-dif').textContent = eur(dif); $('k-dif').className = dif < 0 ? 'mau' : ''; f.querySelector('.forte').disabled = dif < 0;
    $('k-nota').textContent = dif < 0 ? `As compras passam o que saiu da conta em ${eur(-dif)}. Corrige um valor para guardares.` : dif ? 'Podes guardar já. O que falta fica em Cartão Visa, para completares depois.' : 'Bate certo com o que saiu da conta.';
  };
  const juntar = x => {
    const k = `k${n++}`, l = { x, sub: campoSub(k), t: x?.t || 'd' }, e = document.createElement('div'); linhas.set(k, l); e.className = 'compra'; let tocada = !!x;
    e.innerHTML = `<label class="largo">Descrição<input id="${k}-n" autocomplete="off" maxlength="120" value="${esc(x?.n || '')}"></label><label>Valor em euros<input id="${k}-v" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${x ? (x.t === 'r' ? '-' : '') + campoEur(x.v) : ''}"></label>
      <label>Categoria<select id="${k}-c"></select></label><label id="${k}-sub" hidden>Subcategoria (opcional)<select id="${k}-sc"></select></label><label id="${k}-subn" hidden>Nome da subcategoria<input id="${k}-sn" autocomplete="off" maxlength="40"></label><label>Data da compra (opcional)<input id="${k}-d" type="date" value="${x && x.od !== x.d ? esc(x.od) : ''}"></label><button type="button" class="link">Retirar</button>`;
    $('k-compras').append(e);
    const c = $(k + '-c'), por = (v, sc) => { c.innerHTML = opcoes(l.t, v).replace(/<option value="proprias".*?<\/option>/, ''); l.sub.por(c.value, sc); }; por(x?.c || L.SEM, x?.sc);
    c.onchange = () => { tocada = true; l.sub.por(c.value); };
    // Um valor negativo é um reembolso, com as categorias de receitas
    const tipo = () => { const t = valorCompra($(k + '-v').value) < 0 ? 'r' : 'd'; if (t !== l.t) { l.t = t; tocada = false; por(L.SEM); } };
    const sugerir = () => { const nome = $(k + '-n').value.trim(); if (tocada || !nome) return; const s = L.criarAdivinho(dic, eliminadas(), catVisa)(nome, l.t); if (s.c !== L.PROPRIAS && s.c !== c.value) por(s.c, s.sc); };
    $(k + '-n').onchange = sugerir; $(k + '-v').oninput = ver; $(k + '-v').onchange = () => { tipo(); sugerir(); };
    e.lastChild.onclick = () => { linhas.delete(k); e.remove(); ver(); $('k-mais').focus(); }; return k;
  };
  $('k-mais').onclick = () => { const k = juntar(); ver(); $(k + '-n').focus(); };
  antes.filter(x => !x.rs).forEach(juntar); if (!linhas.size || resto) $(juntar() + '-n').focus(); ver();
}
const valorCompra = t => { const s = t.trim(), neg = /^[-−]/.test(s), v = L.lerValor(s.replace(/^[-−]\s*/, '')); return v === null ? null : neg ? -v : v; };

let emEdicao = null;
const tipoMov = () => $('f-e').checked ? 'e' : $('f-r').checked ? 'r' : 'd';
// Um lado que já veio de um extrato não se procura nem muda de conta
const procura = t => () => { const v = L.lerValor($('f-v').value), d = $('f-data').value; return tipoMov() === 'e' && v && L.valida(d) ? { t, v, d } : null; };
const ladoSai = campoConta('f', procura('d')), ladoEnt = campoConta('g', procura('r'));
const preencherCats = sel => $('f-c').innerHTML = opcoes(tipoMov() === 'r' ? 'r' : 'd', sel);
$('dmov').onclose = () => emEdicao = null;
function verTipo() {
  const t = tipoMov(), e = t === 'e', preso = !!emEdicao && (!!emEdicao.pm || emEdicao.c === L.CARTAO);
  $('f-tipo').hidden = $('f-v').disabled = preso; $('f-data').disabled = !!emEdicao?.pm;
  $('f-conta').hidden = t === 'r' || (!e && !!emEdicao?.b); $('g-conta').hidden = t === 'd' || (!e && !!emEdicao?.b); $('f-cats').hidden = e || emEdicao?.c === L.CARTAO; if (preso) $('f-conta').hidden = $('g-conta').hidden = true; if ($('f-cats').hidden) subF.esconder(); ladoSai.ver(); ladoEnt.ver();
}
function abrirMov(m, entre) {
  if (!armazem) return avisar(problema || 'Os teus dados ainda estão a abrir.');
  emEdicao = m || null; const par = parDe(m), e = entre || m?.c === L.PROPRIAS, sai = m?.t === 'd' ? m : par, ent = m?.t === 'r' ? m : par;
  $('dmov-t').textContent = m ? 'Editar movimento' : 'Novo movimento'; $('f-apagar').hidden = !m; $('f-erro').textContent = '';
  $(e ? 'f-e' : m?.t === 'r' ? 'f-r' : 'f-d').checked = true; $('f-v').value = m ? campoEur(m.v) : ''; $('f-n').value = m?.n || '';
  const hoje = L.iso(new Date()); $('f-data').value = m?.d || (hoje.startsWith(mes) ? hoje : mes + '-01');
  $('f-orig').textContent = m?.b ? `${m.b}: ${m.o}` : ''; $('f-lemb').hidden = !m?.o; $('f-l').checked = false; preencherCats(m && !e ? m.c : L.SEM); subF.por($('f-c').value, m?.sc);
  const vazio = m ? 'Sem conta indicada' : 'Escolhe a conta'; ladoSai.limpar(); ladoEnt.limpar(); ladoSai.por(L.conta(sai || {}), vazio, sai?.b); ladoEnt.por(L.conta(ent || {}), vazio, ent?.b);
  const pago = m?.c === L.CARTAO, pai = m && pagamentoDe(m);
  if (pago) $('f-lemb').hidden = true; if (pai) $('f-apagar').hidden = true;
  $('f-desm').hidden = !m || m.t !== 'd' || !!m.pm || (e && !pago) || !!par; $('f-desm').textContent = pago ? 'Anular o desmembramento' : 'Desmembrar com o extrato do cartão'; $('f-mao').hidden = $('f-desm').hidden; $('f-mao').textContent = pago ? 'Editar as compras' : 'Desmembrar à mão';
  $('f-cartao').textContent = pago ? `${resumoCartao(m).replace(/^d/, 'D')}. Conta para o saldo da conta, mas não como despesa, porque as compras já contam.` : pai ? `${m.rs ? 'Parte do pagamento ainda por desmembrar. Para a completares, abre o pagamento e carrega em "Editar as compras".' : m.od === m.d ? 'Compra do cartão.' : `Compra de ${dataCurta(m.od)}.`} Conta no dia do pagamento do cartão, ${dataCurta(pai.d)}, no total de ${eur(pai.v)}.` : '';
  verTipo(); $('dmov').showModal(); if (!m) $('f-v').focus();
}
$('f-d').onchange = $('f-r').onchange = $('f-e').onchange = () => {
  // Num movimento à mão, a conta já escolhida passa para o outro lado quando muda entre despesa e receita
  const t = tipoMov(), [para, de] = t === 'r' ? ['g-ct', 'f-ct'] : ['f-ct', 'g-ct']; if (t !== 'e' && !$(para).value && $(de).value && $(de).value !== '+' && !$(de).disabled) { $(para).value = $(de).value; $(de).value = ''; }
  preencherCats(L.SEM); subF.por(''); verTipo();
};
$('f-c').onchange = () => { if ($('f-c').value === L.PROPRIAS) { if (emEdicao?.pm) { $('f-c').value = emEdicao.c; return $('f-erro').textContent = SO_COMPRA; } $('f-e').checked = true; verTipo(); } else subF.por($('f-c').value); };
$('f-v').oninput = $('f-data').oninput = verTipo;
$('fmov').onsubmit = async e => {
  e.preventDefault(); const v = L.lerValor($('f-v').value), d = $('f-data').value, erro = t => $('f-erro').textContent = t, t = tipoMov(), m0 = emEdicao, par = parDe(m0);
  if (!v) { $('f-v').focus(); return erro('Escreve um valor maior do que zero, por exemplo 12,50.'); }
  if (!L.valida(d)) { $('f-data').focus(); return erro('Escolhe a data.'); }
  const fim = async ok => { if (!ok) return erro('Não consegui guardar. Tenta outra vez.'); $('dmov').close(); if (!m0) { mes = d.slice(0, 7); desenhar(); } };
  if (t === 'e') return entreAsContas({ v, d, m0, par, erro, fim });
  let ct = m0?.ct || '';
  if (!m0?.b && !m0?.pm) {
    const lado = t === 'r' ? ladoEnt : ladoSai, f = lado.falta(); if (f) return erro(f); ct = lado.nome();
    if (!ct && (!m0 || m0.ct)) { $(t === 'r' ? 'g-ct' : 'f-ct').focus(); return erro('Escolhe a conta.'); }
  }
  let c = m0?.c === L.CARTAO ? m0.c : $('f-c').value; const n = $('f-n').value.trim();
  const fs = subF.falta(); if (fs) return erro(fs);
  let a = m0 && m0.c === c ? m0.a : 0; const novas = []; let sc = subF.guardar(novas, c);
  if (!m0 && c === L.SEM && n) { const s = L.criarAdivinho(dic, eliminadas(), catVisa)(n, t); c = s.c; sc = s.sc || ''; a = 1; }
  const m = { ...(m0 || { id: novoId(), od: d, o: '', b: '', g: '' }), d, t, v, c, sc, a, ct, par: '', n: n || (c === L.SEM ? 'Sem descrição' : nomeCat(c)) };
  const lembrar = !!m.o && $('f-l').checked; if (m0 && (lembrar || m.c !== m0.c || m.n !== m0.n || sc !== (subDe(m0)?.id || ''))) m.a = lembrar ? 2 : 0;
  // Deixou de ser transferência: o outro lado fica por categorizar se veio de um extrato; se foi escrito à mão, sai
  fim(await guardarMov(m0, m, lembrar, [...novas, ...(m0?.c === L.CARTAO ? comprasDe(m0).flatMap(x => mudaMov(x, { ...x, d, od: x.od === x.d ? d : x.od })) : par ? mudaMov(par, par.b ? { ...par, par: '', c: L.SEM, a: 0 } : null) : [])]));
};
async function entreAsContas({ v, d, m0, par, erro, fim }) {
  const f = ladoSai.falta() || ladoEnt.falta(); if (f) return erro(f);
  const de = ladoSai.nome(), para = ladoEnt.nome(), n = $('f-n').value.trim(), velho = { d: m0?.t === 'd' ? m0 : par, r: m0?.t === 'r' ? m0 : par };
  // Num movimento do extrato, a outra conta pode ficar para depois
  if ((!de || !para) && !(m0?.b && (m0.t === 'd' ? de : para))) { $(de ? 'g-ct' : 'f-ct').focus(); return erro('Escolhe as duas contas.'); }
  if (de && de === para) return erro('Escolhe duas contas diferentes.');
  const mud = [], lado = (t, ct, achado) => {
    const x = velho[t];
    if (achado) { if (x) mud.push(...mudaMov(x, null)); return { antes: achado, depois: achado }; }
    if (!x) return { antes: null, depois: novoLado(t, { v, d, ct, n: n || TRANSF }) };
    // A data só muda nos dois lados se foi mesmo alterada: os bancos podem registá-la em dias diferentes
    return { antes: x, depois: { ...x, v, d: d === m0.d ? x.d : d, ct: x.b ? x.ct : ct, n: x === m0 || !x.b ? n || TRANSF : x.n } };
  };
  const lembrar = !!m0?.o && $('f-l').checked;
  if (!de || !para) return fim(await guardarMov(m0, { ...m0, v, d, c: L.PROPRIAS, a: lembrar ? 2 : 0, n: n || TRANSF }, lembrar, par ? mudaMov(par, par.b ? { ...par, par: '' } : null) : []));
  const a = lado('d', de, ladoSai.achado()), b = lado('r', para, ladoEnt.achado()); ligar(mud, a, b);
  const eu = m0 && [a, b].find(x => x.depois.id === m0.id)?.depois;
  if (lembrar && eu) lembrarTexto(mud, { ...eu, c: L.PROPRIAS });
  fim(await aplicar(mud, m0 ? 'Transferência guardada nas duas contas.' : 'Transferência adicionada nas duas contas.'));
}
$('f-apagar').onclick = async () => { const ms = comPares([emEdicao]); if (await aplicar(ms.flatMap(m => mudaMov(m, null)), emEdicao.c === L.CARTAO ? 'Pagamento do cartão apagado, com as compras.' : ms.length > 1 ? 'Transferência apagada, nos dois lados.' : 'Movimento apagado.')) $('dmov').close(); };
$('flim').onsubmit = async e => {
  e.preventDefault(); const t = $('l-v').value.trim(), l = t ? L.lerValor(t) : 0;
  if (l === null) return $('l-erro').textContent = 'O limite tem de ser um número, por exemplo 1200.';
  if (await aplicar([['cats', 'c', '_total', { l }]], l ? 'Limite guardado.' : 'Limite retirado.')) $('dlim').close();
};
let catEd = null;
function abrirCat(c) {
  if (!armazem) return avisar(problema || 'Os teus dados ainda estão a abrir.');
  catEd = c || null; $('dcat-t').textContent = c ? 'Editar categoria' : 'Nova categoria'; $('c-n').value = c?.nome || ''; $('c-l').value = c?.l ? campoEur(c.l) : '';
  $('c-tipo').hidden = !!c; $(c?.t === 'r' ? 'c-r' : 'c-d').checked = true; $('c-lim').hidden = $('c-extra').hidden = c?.t === 'r'; $('c-g').innerHTML = op('', 'Sem grupo', c?.gr) + mais.grupos().map(g => op(g.id, g.nome, c?.gr)).join(''); $('c-ob').checked = !!c?.ob; $('c-ocultar').hidden = $('c-eliminar').hidden = !c; $('c-ocultar').textContent = c?.o ? 'Voltar a mostrar' : 'Esconder'; $('c-erro').textContent = ''; $('c-lsubs').innerHTML = ''; subsDe(c?.id).forEach(linhaSub); $('dcat').showModal();
}
function linhaSub(x) {
  const l = document.createElement('div'); l.className = 'lsub'; l.innerHTML = `<input autocomplete="off" maxlength="40" aria-label="Nome da subcategoria" value="${esc(x?.n || '')}" data-id="${esc(x?.id || '')}"><button type="button" class="link" aria-label="Retirar ${esc(x?.n || 'esta subcategoria')}">Retirar</button>`;
  l.lastChild.onclick = () => { l.remove(); $('c-maissub').focus(); }; $('c-lsubs').append(l); return l.firstChild;
}
$('c-maissub').onclick = () => linhaSub().focus();
$('c-d').onchange = $('c-r').onchange = () => $('c-lim').hidden = $('c-extra').hidden = $('c-r').checked;
const guardarCat = (o, txt) => aplicar([['cats', 'c', catEd?.id || novoId(), o]], txt);
$('fcat').onsubmit = async e => {
  e.preventDefault(); const nome = $('c-n').value.trim(), t = catEd?.t || ($('c-r').checked ? 'r' : 'd'), lt = $('c-l').value.trim(), l = lt && t === 'd' ? L.lerValor(lt) : 0;
  if (!nome) return $('c-erro').textContent = 'Dá um nome à categoria.'; if (l === null) return $('c-erro').textContent = 'O limite tem de ser um número, por exemplo 200.';
  const id = catEd?.id || novoId(), ls = [...$('c-lsubs').querySelectorAll('input')].map(x => ({ id: x.dataset.id, n: x.value.trim() })).filter(x => x.id || x.n), ficam = new Set(ls.map(x => x.id));
  if (ls.some(x => !x.n)) return $('c-erro').textContent = 'Dá um nome à subcategoria, ou retira-a.'; if (new Set(ls.map(x => L.norm(x.n))).size < ls.length) return $('c-erro').textContent = 'Há duas subcategorias com o mesmo nome.';
  // Retirar uma subcategoria não mexe nos movimentos: ficam só com a categoria
  const fora = new Set(subsDe(catEd?.id).filter(x => !ficam.has(x.id)).map(x => x.id)), limpa = movs.filter(m => fora.has(m.sc));
  const mud = [['cats', 'c', id, { nome, t, l, o: catEd?.o || 0, ...(t === 'd' ? { gr: $('c-g').value, ob: $('c-ob').checked ? 1 : 0 } : {}) }], ...ls.filter(x => porSub.get(x.id)?.n !== x.n).map(x => ['subs', 'z', x.id || novoId(), { n: x.n, c: id }]), ...[...fora].map(x => ['subs', 'z', x, null]), ...limpa.flatMap(m => mudaMov(m, { ...m, sc: '' })), ...dic.filter(e => fora.has(e.sc)).map(e => ['dic', 'r', e.id, { sc: '' }])];
  if (await aplicar(mud, `Categoria guardada.${limpa.length ? ` ${plural(limpa.length, 'movimento ficou', 'movimentos ficaram')} sem subcategoria.` : ''}`)) $('dcat').close();
};
$('c-ocultar').onclick = async () => { if (await guardarCat({ nome: catEd.nome, t: catEd.t, l: catEd.l || 0, o: catEd.o ? 0 : 1 }, catEd.o ? 'Categoria visível.' : 'Categoria escondida. Os movimentos mantêm-na.')) $('dcat').close(); };
$('c-eliminar').onclick = () => { $('dcat').close(); mais.eliminarCat(catEd); };
document.querySelectorAll('[data-fechar]').forEach(b => b.onclick = () => b.closest('dialog').close());

async function exportar(tipo) {
  const csv = tipo === 'csv', nome = csv ? 'movimentos.csv' : `copia-gestao-financeira-${L.iso(new Date())}.${globalThis.disco ? 'cofre' : 'json'}`;
  if (!csv && armazem?.modo === 'exemplo') return avisar('Sai do exemplo para fazeres uma cópia dos teus dados.');
  try {
  const data = csv ? L.paraCsv([...movs].reverse(), nomeCat, m => subDe(m)?.n || '') : globalThis.disco ? await globalThis.disco.copia() : JSON.stringify({ app: 'gestao-financeira', versao: 1, docs });
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data])); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  } catch { avisar('O ficheiro não foi guardado.'); }
}
$('copia').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const mud = [];
  try {
    let j = JSON.parse(await f.text());
    if (j.cofre) { const t = await globalThis.Entrada.copia(JSON.stringify(j)); if (t === null) return; j = { app: 'gestao-financeira', docs: JSON.parse(t) }; }
    if (j.app !== 'gestao-financeira' || !j.docs) throw 0;
    // A cópia pode ter movimentos em categorias entretanto eliminadas: voltam a existir
    for (const id of eliminadas()) if (!j.docs.cats?.c?.[id]?.x) mud.push(['cats', 'c', id, { x: null }]);
    for (const [doc, v] of Object.entries(j.docs)) {
      const campo = /^m\d{4}-\d\d$/.test(doc) ? 'movs' : { cats: 'c', imports: 'i', dic: 'r', grupos: 'g', objs: 'o', alertas: 'a', saldos: 's', contas: 'k', subs: 'z', inv: 'p' }[doc]; if (!campo) continue;
      if (doc === 'inv') for (const [m, x] of limpos(v.f)) { if (!/^[A-Z]{3}$/.test(m) || !(x.p > 0) || !L.valida(x.d)) throw 0; mud.push(['inv', 'f', m, { p: x.p, d: x.d }]); }
      if (doc === 'inv') for (const [id, x] of limpos(v.d)) { if (!/^[\w-]{1,60}$/.test(id) || !x.n || !x.cor || !L.valida(x.d) || !/^[A-Z]{3}$/.test(x.cur) || !Number.isSafeInteger(x.b) || !(x.i >= 0 && x.i <= x.b) || !(x.fx > 0)) throw 0; mud.push(['inv', 'd', id, x]); }
      for (const [id, x] of limpos(v[campo])) {
        if (!/^[\w-]{1,60}$/.test(id) || (campo === 'movs' && !(L.valida(x.d) && doc === 'm' + x.d.slice(0, 7) && Number.isSafeInteger(x.v) && x.v > 0 && /^[dr]$/.test(x.t))) || (campo === 'r' && !(typeof x.k === 'string' && x.k && /^[dr]$/.test(x.t))) || (campo === 'p' && !(x.n && x.cor && x.q > 0 && x.pm > 0 && /^[A-Z]{3}$/.test(x.cur) && L.valida(x.pd))) || (campo === 's' && !(x.b && Number.isSafeInteger(x.v) && L.valida(x.d))) || (campo === 'a' && !(/^(t$|[cg]:)/.test(x.alvo) && /^[ma]$/.test(x.p) && /^[ero]$/.test(x.u) && x.v > 0)) || (campo === 'o' && !Number.isSafeInteger(x.v)) || (campo === 'g' && typeof x.nome !== 'string') || (campo === 'z' && !(typeof x.n === 'string' && x.n && typeof x.c === 'string' && x.c)) || (campo === 'k' && !(typeof x.n === 'string' && x.n))) throw 0;
        mud.push([doc, campo, id, campo === 'movs' ? campos(x) : x]);
      }
    }
  } catch { return avisar('Este ficheiro não é uma cópia de segurança desta app.'); }
  aplicar(mud, `Cópia reposta, com ${plural(mud.filter(m => m[1] === 'movs').length, 'movimento', 'movimentos')}.`);
};

$('bloquear').onclick = () => globalThis.disco.bloquear();
if (globalThis.disco) { $('bloquear').hidden = false; globalThis.Entrada.iniciar(iniciar).catch(() => { delete document.body.dataset.fechado; iniciar(); }); }
else { delete document.body.dataset.fechado; iniciar(); }
}
