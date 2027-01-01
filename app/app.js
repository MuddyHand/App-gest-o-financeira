{
const L = globalThis.Logica, $ = id => document.getElementById(id), main = $('main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eurF = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const eur = c => eurF.format(c / 100);
const campoEur = c => (c / 100).toFixed(2).replace('.', ',');
const dataF = (s, o) => new Intl.DateTimeFormat('pt-PT', { timeZone: 'UTC', ...o }).format(new Date(L.diaNum(s) * 864e5));
const nomeMes = ym => dataF(ym + '-01', { month: 'long' }) + ' de ' + ym.slice(0, 4);
const dataCurta = s => dataF(s, { day: 'numeric', month: 'long', year: 'numeric' });
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const novoId = () => 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

let armazem = null, docs = {}, movs = [], cats = [], imports = [], pronto = false, problema = '', mes = null;
const filtro = { q: '', c: '' };

// ---------- Dados ----------
const limpos = o => Object.entries(o || {}).filter(([, v]) => v);
function receber(d) {
  docs = d; pronto = true;
  movs = Object.entries(d).filter(([k]) => /^m\d{4}-\d\d$/.test(k)).flatMap(([, v]) => limpos(v.movs).map(([id, m]) => ({ ...m, id })))
    .sort((a, b) => a.d === b.d ? (a.id < b.id ? 1 : -1) : a.d < b.d ? 1 : -1);
  const c = d.cats?.c || {};
  const base = L.CATEGORIAS.map(x => ({ ...x, ...c[x.id] }));
  const extra = Object.entries(c).filter(([id, v]) => v?.nome && v.t && !L.CATEGORIAS.some(x => x.id === id)).map(([id, v]) => ({ id, ...v }));
  cats = [...base, ...extra];
  imports = limpos(d.imports?.i).map(([id, v]) => ({ id, ...v })).sort((a, b) => a.em < b.em ? 1 : -1);
  if (!mes) { const hoje = L.iso(new Date()).slice(0, 7); const com = movs.find(m => m.d.slice(0, 7) <= hoje); mes = com ? com.d.slice(0, 7) : hoje; }
  desenhar();
}
const real = d => { if (armazem?.modo !== 'exemplo') receber(d); };
async function iniciar() {
  armazem = null; docs = {}; movs = []; mes = null; pronto = false; problema = '';
  try { armazem = await globalThis.Armazem.abrir(real); }
  catch { problema = 'Não consegui ler o ficheiro de dados deste computador. Não alterei nada. Abre a pasta dos dados e repõe uma cópia de segurança.'; }
  desenhar();
}
const nomeCat = id => (cats.find(c => c.id === id) || L.ESPECIAIS.find(c => c.id === id))?.nome || 'Por categorizar';
const campos = ({ id, ...m }) => ({ d: m.d, od: m.od || m.d, t: m.t, v: m.v, c: m.c, n: m.n, o: m.o || '', b: m.b || '', a: m.a || 0, g: m.g || '' });

/* mudancas: [documento, campo, id, valor|null]. Devolve as mudanças que desfazem. */
async function gravar(mudancas) {
  if (!armazem || !pronto) throw new Error('sem ligação');
  const p = {}, volta = [];
  for (const [doc, campo, id, val] of mudancas) {
    volta.unshift([doc, campo, id, docs[doc]?.[campo]?.[id] ?? null]);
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
async function importar(ficheiros) {
  const fs = [...ficheiros]; if (!fs.length || aImportar) return;
  if (!armazem || !pronto) return avisar(problema || 'Os teus dados ainda estão a abrir.');
  aImportar = true; ultimoRel = null; const res = [], erros = [], volta = []; let novosMes = '';
  try {
    for (const f of fs) {
      avisar(`A ler ${f.name}…`);
      let r;
      try { r = await globalThis.Extratos.ler(new Uint8Array(await f.arrayBuffer()), await carregarPdfjs()); }
      catch (e) {
        erros.push(e?.name === 'PasswordException' ? `${f.name} está protegido com palavra-passe. Guarda uma cópia sem ela e tenta de novo.` : e?.message === 'leitor' ? 'Não consegui carregar o leitor de PDF.' : `${f.name} não parece ser um PDF válido.`); continue;
      }
      if (!r.linhas.length) { if (r.temTexto) ultimoRel = r.relatorio; erros.push(r.temTexto ? `Não encontrei movimentos em ${f.name}.` : `${f.name} parece ser uma imagem digitalizada, sem texto para ler.`); continue; }
      let linhas = r.linhas, revisto = false;
      if (!r.fiavel || r.banco === 'Outro banco') { linhas = await rever(f.name, r); revisto = true; if (!linhas) { erros.push(`${f.name} não foi introduzido.`); continue; } }
      const x = L.cruzar(linhas, movs, r.banco), g = novoId(), adivinha = L.criarAdivinho(movs);
      const novos = x.novas.map((l, i) => ({ id: g + i.toString(36).padStart(3, '0'), d: l.d, od: l.d, t: l.t, v: l.v, n: l.n || 'Sem descrição', o: l.n, b: r.banco, c: adivinha(l.n, l.t), a: 1, g }));
      const ligados = x.ligadas.map(({ linha, mov }) => ({ ...mov, od: linha.d, o: linha.n, b: r.banco }));
      const todos = [...novos, ...ligados], ids = new Set(todos.map(m => m.id));
      const proprias = new Set(L.acharProprias([...movs.filter(m => !ids.has(m.id)), ...todos]));
      const porId = new Map([...movs, ...todos].map(m => [m.id, m]));
      for (const id of proprias) { const m = porId.get(id); if (m.c !== L.PROPRIAS) porId.set(id, { ...m, c: L.PROPRIAS }); else proprias.delete(id); }
      for (const id of proprias) ids.add(id);
      const mud = [...ids].flatMap(id => mudaMov(null, porId.get(id)));
      mud.push(['imports', 'i', g, { f: f.name.slice(0, 120), b: r.banco, q: novos.length, em: new Date().toISOString(), s: revisto ? null : r.saldo?.v ?? null, sd: r.saldo?.d ?? '' }]);
      volta.unshift(...await gravar(mud));
      const ult = linhas.reduce((a, l) => l.d > a ? l.d : a, ''); if (ult.slice(0, 7) > novosMes) novosMes = ult.slice(0, 7);
      res.push({ b: r.banco, novos: novos.length, rep: x.repetidas.length, lig: ligados.length, sem: novos.filter(m => porId.get(m.id).c === L.SEM).length });
    }
    if (novosMes) { mes = novosMes; desenhar(); }
    const s = k => res.reduce((a, r) => a + r[k], 0), partes = [];
    if (res.length) {
      partes.push(`${plural(s('novos'), 'movimento introduzido', 'movimentos introduzidos')} (${[...new Set(res.map(r => r.b))].join(', ')}).`);
      if (s('rep')) partes.push(`${plural(s('rep'), 'já existia', 'já existiam')}.`);
      if (s('lig')) partes.push(`${plural(s('lig'), 'foi associado a um que escreveste', 'foram associados a movimentos que escreveste')} à mão.`);
      if (s('sem')) partes.push(`${s('sem')} por categorizar.`);
    }
    avisar([...partes, ...erros].join(' '), volta.length ? volta : null, !!ultimoRel);
  } catch { avisar('Não consegui guardar os movimentos. Tenta outra vez: os que já entraram não se repetem.', volta.length ? volta : null); }
  finally { aImportar = false; $('ficheiros').value = ''; }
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
const opcoes = (t, sel) => [L.ESPECIAIS[0], ...cats.filter(c => c.t === t && (!c.o || c.id === sel)), L.ESPECIAIS[1]].map(c => `<option value="${esc(c.id)}"${c.id === sel ? ' selected' : ''}>${esc(c.nome)}</option>`).join('');
const doMes = ym => movs.filter(m => m.d.startsWith(ym));
const navMes = () => `<div class="mes"><button type="button" data-mes="-1" aria-label="Mês anterior">‹</button><b>${esc(nomeMes(mes))}</b><button type="button" data-mes="1" aria-label="Mês seguinte">›</button></div>`;
function barra(c, v, max) {
  const lim = c.l || 0, passou = lim && v > lim;
  return `<button type="button" class="barra" data-cat="${esc(c.id)}"><span class="l"><span>${esc(c.nome)}</span><span>${eur(v)}</span></span>
    <span class="trilho${passou ? ' passou' : ''}"><i style="width:${v / max * 100}%"></i>${lim ? `<b style="left:calc(${lim / max * 100}% - 2px)"></b>` : ''}</span>
    ${lim ? `<small class="${passou ? 'mau' : ''}">${passou ? `${eur(v - lim)} acima do limite de ${eur(lim)}` : `Restam ${eur(lim - v)} de ${eur(lim)}`}</small>` : ''}</button>`;
}
function grafico() {
  const ms = [-5, -4, -3, -2, -1, 0].map(n => L.somaMes(mes, n)), ts = ms.map(m => L.totais(doMes(m))), max = Math.max(1, ...ts.flatMap(t => [t.rec, t.des]));
  return `<section class="inteira"><div class="cab"><h2>Receitas e despesas em seis meses</h2><div class="leg"><span><i></i>Receitas</span><span><i></i>Despesas</span></div></div>
    <div class="graf">${ms.map((m, i) => `<button type="button" class="col" data-ir="${m}" aria-pressed="${m === mes}" aria-label="${esc(nomeMes(m))}: receitas ${eur(ts[i].rec)}, despesas ${eur(ts[i].des)}"><i style="height:${ts[i].rec / max * 88}%"></i><i style="height:${ts[i].des / max * 88}%"></i><span class="dica">${esc(nomeMes(m))}<br>Receitas ${eur(ts[i].rec)}<br>Despesas ${eur(ts[i].des)}</span></button>`).join('')}</div>
    <div class="eixo" aria-hidden="true">${ms.map(m => `<span>${esc(dataF(m + '-01', { month: 'short' }).replace('.', ''))}</span>`).join('')}</div>
    <details><summary>Ver em tabela</summary><div class="scroll"><table><thead><tr><th>Mês</th><th class="n">Receitas</th><th class="n">Despesas</th></tr></thead><tbody>${ms.map((m, i) => `<tr><td>${esc(nomeMes(m))}</td><td class="n">${eur(ts[i].rec)}</td><td class="n">${eur(ts[i].des)}</td></tr>`).join('')}</tbody></table></div></details></section>`;
}
function resumo() {
  const ms = doMes(mes), t = L.totais(ms), saldo = t.rec - t.des, sem = ms.filter(m => m.c === L.SEM).length, vazio = !movs.length;
  const gastos = [...cats, L.ESPECIAIS[0]].map(c => [c, t.cats[c.id] || 0]).filter(([c, v]) => v || (c.l && !c.o && c.t === 'd')).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...gastos.flatMap(([c, v]) => [v, c.o ? 0 : c.l || 0])), bancos = {};
  for (const i of imports) if (i.s != null && (!bancos[i.b] || i.sd > bancos[i.b].sd)) bancos[i.b] = i;
  const lb = Object.values(bancos);
  return `<div class="faixa"><div class="larg">${vazio ? '' : navMes()}<div class="heroi"><div>
      ${vazio ? `<h1 style="font-size:clamp(32px,5vw,52px)">Junta os teus extratos e vê para onde vai o dinheiro</h1><p style="margin-top:14px">Os movimentos entram sozinhos, já com categoria. Se repetires um extrato, nada fica em duplicado.</p>`
      : `<h1>${saldo >= 0 ? 'Sobrou este mês' : 'Gastaste a mais este mês'}</h1><p class="total">${eur(Math.abs(saldo))}</p><div class="dois-val"><span>Receitas<b>${eur(t.rec)}</b></span><span>Despesas<b>${eur(t.des)}</b></span></div>`}</div>
      <div class="importar"><button type="button" data-importar>Inserir extratos em PDF</button><p>CGD, Banco Montepio e Millennium bcp. Podes escolher vários de uma vez. Os ficheiros são lidos neste computador e não saem daqui.</p>
      <button type="button" class="link" data-novo>Escrever um movimento à mão</button>${vazio && armazem?.modo !== 'exemplo' ? '<button type="button" class="link" data-exemplo>Experimentar com dados de exemplo</button>' : ''}</div></div></div></div>
    ${vazio ? '' : `<div class="larg corpo">${sem ? `<div class="chamada inteira"><span>${plural(sem, 'movimento por categorizar', 'movimentos por categorizar')} neste mês.</span><button type="button" class="forte" data-cat="${L.SEM}">Categorizar</button></div>` : ''}
      <section><h2>Para onde foi o dinheiro</h2><div>${gastos.map(([c, v]) => barra(c, v, max)).join('') || '<p class="nota">Sem despesas neste mês.</p>'}</div></section>
      <section><div class="cab"><h2>Últimos movimentos</h2><a href="#movimentos" style="color:inherit">Ver todos</a></div><div>${ms.slice(0, 7).map(m => linhaMov(m, true)).join('') || '<p class="nota">Sem movimentos neste mês.</p>'}</div></section>
      ${grafico()}${lb.length ? `<section class="inteira"><h2>Saldo no último extrato de cada banco</h2><div class="bancos">${lb.map(i => `<span>${esc(i.b)}<b>${eur(i.s)}</b><span class="nota">em ${esc(dataCurta(i.sd))}</span></span>`).join('')}</div></section>` : ''}</div>`}`;
}
const linhaMov = (m, comData) => `<div class="mov"><button type="button" data-mov="${esc(m.id)}"><span class="d">${esc(m.n)}</span><span class="val">${m.t === 'r' ? '+' : '−'}${eur(m.v)}</span><small>${[comData && dataF(m.d, { day: 'numeric', month: 'short' }), nomeCat(m.c), m.b].filter(Boolean).map(esc).join(' · ')}</small></button>
  ${!comData && m.c === L.SEM ? `<select id="s-${esc(m.id)}" data-escolher="${esc(m.id)}" aria-label="Categoria de ${esc(m.n)}">${opcoes(m.t, m.c)}</select>` : ''}</div>`;
function movimentos() {
  return `<div class="faixa"><div class="larg">${navMes()}</div></div><div class="larg corpo"><section class="inteira">
    <div class="cab"><h2>Movimentos</h2><div class="acoes"><button type="button" data-novo>Novo movimento</button><button type="button" class="forte" data-importar>Inserir extratos</button></div></div>
    <div class="filtros"><input id="q" type="search" placeholder="Procurar em todos os meses" aria-label="Procurar" value="${esc(filtro.q)}"><select id="fc" aria-label="Filtrar por categoria"><option value="">Todas as categorias</option>${[...L.ESPECIAIS, ...cats].map(c => `<option value="${esc(c.id)}"${c.id === filtro.c ? ' selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></div>
    <div id="lista">${lista()}</div></section></div>`;
}
let mostrar = 200;
function lista() {
  const q = L.norm(filtro.q.trim());
  const v = (q ? movs : doMes(mes)).filter(m => (!filtro.c || m.c === filtro.c) && (!q || L.norm(`${m.n} ${m.o} ${m.b} ${nomeCat(m.c)} ${campoEur(m.v)}`).includes(q)));
  if (!v.length) return `<p class="nota">${movs.length ? 'Nenhum movimento encontrado.' : 'Ainda não há movimentos. Insere um extrato para começar.'}</p>`;
  const t = L.totais(v); let dia = '';
  return `<p class="nota">${plural(v.length, 'movimento', 'movimentos')}: receitas ${eur(t.rec)}, despesas ${eur(t.des)}</p>` + v.slice(0, mostrar).map(m => (m.d !== dia ? `<p class="dia">${esc(dataF(dia = m.d, { weekday: 'long', day: 'numeric', month: 'long', ...(q ? { year: 'numeric' } : {}) }))}</p>` : '') + linhaMov(m)).join('') + (v.length > mostrar ? '<button type="button" class="link" data-mais>Mostrar mais</button>' : '');
}
function categorias() {
  const t = doMes(mes), soma = id => t.filter(m => m.c === id).reduce((a, m) => a + m.v, 0);
  const bloco = (tp, nome) => `<section><h2>${nome}</h2><div>${cats.filter(c => c.t === tp).map(c => `<div class="mov"><button type="button" data-editcat="${esc(c.id)}"><span class="d">${esc(c.nome)}</span><span class="val">${eur(soma(c.id))}</span><small>${c.o ? 'Escondida' : c.l ? 'Limite de ' + eur(c.l) + ' por mês' : tp === 'd' ? 'Sem limite' : ''}</small></button></div>`).join('')}</div></section>`;
  return `<div class="faixa"><div class="larg">${navMes()}</div></div><div class="larg corpo"><div class="inteira cab"><p class="nota">Clica numa categoria para mudar o nome ou definir um limite mensal.</p><button type="button" data-novacat>Nova categoria</button></div>${bloco('d', 'Despesas')}${bloco('r', 'Receitas')}
    <section class="inteira"><h2>Extratos inseridos</h2>${imports.length ? `<div>${imports.map(i => `<div class="mov"><div style="padding:10px 0"><span class="d">${esc(i.f)}</span><br><small>${esc(i.b)} · ${plural(i.q, 'movimento', 'movimentos')}</small></div><button type="button" class="link" style="grid-column:auto;display:block" data-retirar="${esc(i.id)}">Retirar</button></div>`).join('')}</div>` : '<p class="nota">Ainda não inseriste nenhum.</p>'}</section>
    <section class="inteira"><h2>Os teus dados</h2><p class="nota">${armazem?.modo === 'exemplo' ? 'Dados de exemplo. Nada fica guardado.' : 'Guardados só neste computador. A app não usa a internet. Faz uma cópia de segurança de vez em quando: se o disco avariar, não há outra.'}</p>
    <div class="acoes"><button type="button" data-exportar="csv">Exportar para Excel (CSV)</button><button type="button" data-exportar="json">Fazer cópia de segurança</button><button type="button" data-repor>Repor uma cópia</button>${globalThis.disco ? '<button type="button" data-pasta>Abrir a pasta dos dados</button>' : ''}</div></section></div>`;
}
const ecras = { resumo, movimentos, categorias }, ecra = () => ecras[location.hash.slice(1)] ? location.hash.slice(1) : 'resumo';
function desenhar() {
  const e = ecra();
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + e ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (!pronto && !movs.length) { main.innerHTML = `<div class="larg vazio"><p>${esc(problema || 'A abrir os teus dados…')}</p>${problema && globalThis.disco ? '<p style="margin-top:16px"><button type="button" data-pasta>Abrir a pasta dos dados</button></p>' : ''}</div>`; return; }
  const foco = document.activeElement, fid = foco?.id, sel = fid === 'q' ? foco.selectionStart : null;
  main.innerHTML = (armazem?.modo === 'exemplo' ? '<div class="faixa-exemplo"><div class="larg"><span>Dados inventados. Nada do que fizeres aqui fica guardado.</span><button type="button" data-sair>Sair do exemplo</button></div></div>' : '') + ecras[e]();
  if (fid && main.contains($(fid))) { $(fid).focus(); if (sel != null) $(fid).setSelectionRange(sel, sel); }
}
addEventListener('hashchange', () => { mostrar = 200; desenhar(); scrollTo(0, 0); });
const irPara = h => { if (ecra() === h) desenhar(); else location.hash = h; };

// ---------- Ações ----------
main.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if ('importar' in d) $('ficheiros').click();
  else if ('novo' in d) abrirMov();
  else if (d.mov) abrirMov(movs.find(m => m.id === d.mov));
  else if (d.mes) { mes = L.somaMes(mes, +d.mes); mostrar = 200; desenhar(); main.querySelector(`[data-mes="${d.mes}"]`).focus(); }
  else if (d.ir) { mes = d.ir; desenhar(); main.querySelector(`[data-ir="${d.ir}"]`)?.focus(); }
  else if (d.cat) { filtro.c = d.cat; filtro.q = ''; irPara('movimentos'); }
  else if ('mais' in d) { mostrar += 200; $('lista').innerHTML = lista(); }
  else if (d.editcat) abrirCat(cats.find(c => c.id === d.editcat));
  else if ('novacat' in d) abrirCat();
  else if (d.retirar) {
    const i = imports.find(x => x.id === d.retirar), fora = movs.filter(m => m.g === i.id);
    aplicar([...fora.flatMap(m => mudaMov(m, null)), ['imports', 'i', i.id, null]], `Extrato retirado, com ${plural(fora.length, 'movimento', 'movimentos')}.`);
  }
  else if ('exemplo' in d) { mes = null; armazem = globalThis.Armazem.abrirExemplo(globalThis.dadosExemplo(new Date()), receber); desenhar(); }
  else if ('sair' in d) { filtro.c = filtro.q = ''; iniciar(); }
  else if ('pasta' in d) globalThis.disco.abrirPasta();
  else if ('repor' in d) $('copia').click();
  else if (d.exportar) exportar(d.exportar);
});
main.addEventListener('input', e => { if (e.target.id === 'q') { filtro.q = e.target.value; $('lista').innerHTML = lista(); } });
main.addEventListener('change', e => {
  if (e.target.id === 'fc') { filtro.c = e.target.value; $('lista').innerHTML = lista(); }
  const id = e.target.dataset.escolher; if (id) { const m = movs.find(x => x.id === id); guardarMov(m, { ...m, c: e.target.value, a: 0 }); }
});
// Escolher a categoria de um movimento aplica-a aos iguais que ainda não foram escolhidos à mão
function guardarMov(antes, depois) {
  const mud = mudaMov(antes, depois); let n = 0;
  if (depois.o && depois.c !== L.SEM && antes?.c !== depois.c) for (const m of movs)
    if (m.id !== depois.id && m.a && m.t === depois.t && m.c !== L.PROPRIAS && m.c !== depois.c && L.chave(m.o) === L.chave(depois.o)) { n++; mud.push(...mudaMov(m, { ...m, c: depois.c })); }
  return aplicar(mud, antes ? n ? `Guardado, e aplicado também a ${plural(n, 'movimento igual', 'movimentos iguais')}.` : 'Guardado.' : 'Movimento adicionado.');
}
let emEdicao = null;
const preencherCats = sel => $('f-c').innerHTML = opcoes($('f-r').checked ? 'r' : 'd', sel);
function abrirMov(m) {
  if (!armazem) return avisar(problema || 'Os teus dados ainda estão a abrir.');
  emEdicao = m || null;
  $('dmov-t').textContent = m ? 'Editar movimento' : 'Novo movimento'; $('f-apagar').hidden = !m; $('f-erro').textContent = '';
  $(m?.t === 'r' ? 'f-r' : 'f-d').checked = true; $('f-v').value = m ? campoEur(m.v) : ''; $('f-n').value = m?.n || '';
  const hoje = L.iso(new Date()); $('f-data').value = m?.d || (hoje.startsWith(mes) ? hoje : mes + '-01');
  $('f-orig').textContent = m?.b ? `${m.b}: ${m.o}` : ''; preencherCats(m?.c || L.SEM); $('dmov').showModal(); if (!m) $('f-v').focus();
}
$('f-d').onchange = $('f-r').onchange = () => preencherCats(L.SEM);
$('fmov').onsubmit = async e => {
  e.preventDefault(); const v = L.lerValor($('f-v').value), d = $('f-data').value, erro = t => $('f-erro').textContent = t;
  if (!v) { $('f-v').focus(); return erro('Escreve um valor maior do que zero, por exemplo 12,50.'); }
  if (!L.valida(d)) { $('f-data').focus(); return erro('Escolhe a data.'); }
  const t = $('f-r').checked ? 'r' : 'd'; let c = $('f-c').value; const n = $('f-n').value.trim();
  let a = emEdicao && emEdicao.c === c ? emEdicao.a : 0;
  if (!emEdicao && c === L.SEM && n) { c = L.criarAdivinho(movs)(n, t); a = 1; }
  const m = { ...(emEdicao || { id: novoId(), od: d, o: '', b: '', g: '' }), d, t, v, c, a, n: n || (c === L.SEM ? 'Sem descrição' : nomeCat(c)) };
  const novo = !emEdicao; if (await guardarMov(emEdicao, m)) { $('dmov').close(); if (novo) { mes = d.slice(0, 7); desenhar(); } } else erro('Não consegui guardar. Tenta outra vez.');
};
$('f-apagar').onclick = async () => { if (await aplicar(mudaMov(emEdicao, null), 'Movimento apagado.')) $('dmov').close(); };
let catEd = null;
function abrirCat(c) {
  if (!armazem) return avisar(problema || 'Os teus dados ainda estão a abrir.');
  catEd = c || null; $('dcat-t').textContent = c ? 'Editar categoria' : 'Nova categoria'; $('c-n').value = c?.nome || ''; $('c-l').value = c?.l ? campoEur(c.l) : '';
  $('c-tipo').hidden = !!c; $(c?.t === 'r' ? 'c-r' : 'c-d').checked = true; $('c-lim').hidden = c?.t === 'r'; $('c-ocultar').hidden = !c; $('c-ocultar').textContent = c?.o ? 'Voltar a mostrar' : 'Esconder'; $('c-erro').textContent = ''; $('dcat').showModal();
}
$('c-d').onchange = $('c-r').onchange = () => $('c-lim').hidden = $('c-r').checked;
const guardarCat = (o, txt) => aplicar([['cats', 'c', catEd?.id || novoId(), o]], txt);
$('fcat').onsubmit = async e => {
  e.preventDefault(); const nome = $('c-n').value.trim(), t = catEd?.t || ($('c-r').checked ? 'r' : 'd'), lt = $('c-l').value.trim(), l = lt && t === 'd' ? L.lerValor(lt) : 0;
  if (!nome) return $('c-erro').textContent = 'Dá um nome à categoria.'; if (l === null) return $('c-erro').textContent = 'O limite tem de ser um número, por exemplo 200.';
  if (await guardarCat({ nome, t, l, o: catEd?.o || 0 }, 'Categoria guardada.')) $('dcat').close();
};
$('c-ocultar').onclick = async () => { if (await guardarCat({ nome: catEd.nome, t: catEd.t, l: catEd.l || 0, o: catEd.o ? 0 : 1 }, catEd.o ? 'Categoria visível.' : 'Categoria escondida. Os movimentos mantêm-na.')) $('dcat').close(); };
document.querySelectorAll('[data-fechar]').forEach(b => b.onclick = () => b.closest('dialog').close());

async function exportar(tipo) {
  const csv = tipo === 'csv', nome = csv ? 'movimentos.csv' : `copia-gestao-financeira-${L.iso(new Date())}.json`;
  const data = csv ? L.paraCsv([...movs].reverse(), nomeCat) : JSON.stringify({ app: 'gestao-financeira', versao: 1, docs });
  try {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data])); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  } catch { avisar('O ficheiro não foi guardado.'); }
}
$('copia').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const mud = [];
  try {
    const j = JSON.parse(await f.text()); if (j.app !== 'gestao-financeira' || !j.docs) throw 0;
    for (const [doc, v] of Object.entries(j.docs)) {
      const campo = /^m\d{4}-\d\d$/.test(doc) ? 'movs' : { cats: 'c', imports: 'i' }[doc]; if (!campo) continue;
      for (const [id, x] of limpos(v[campo])) {
        if (!/^[\w-]{1,60}$/.test(id) || (campo === 'movs' && !(L.valida(x.d) && doc === 'm' + x.d.slice(0, 7) && Number.isSafeInteger(x.v) && x.v > 0 && /^[dr]$/.test(x.t)))) throw 0;
        mud.push([doc, campo, id, campo === 'movs' ? campos(x) : x]);
      }
    }
  } catch { return avisar('Este ficheiro não é uma cópia de segurança desta app.'); }
  aplicar(mud, `Cópia reposta, com ${plural(mud.filter(m => m[1] === 'movs').length, 'movimento', 'movimentos')}.`);
};

iniciar();
}
