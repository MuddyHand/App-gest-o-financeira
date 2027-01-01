/* Objetivos, Tendências e Investimentos, mais os saldos por banco e os alertas do Resumo.
   Recebe de app.js os dados atuais (c.movs, c.cats…) e as funções comuns. */
globalThis.criarMais = c => {
  const L = globalThis.Logica, P = globalThis.Planos, I = globalThis.Icones, $ = id => document.getElementById(id), { esc, eur, campoEur, plural, nomeMes, dataF, dataCurta, op, avisar, aplicar, novoId, desenhar, nomeCat } = c;
  const agora = () => L.iso(new Date()).slice(0, 7), lista = (doc, campo) => Object.entries(c.docs[doc]?.[campo] || {}).filter(([, v]) => v).map(([id, v]) => ({ ...v, id }));
  const mesCurto = m => dataF(m + '-01', { month: 'short' }).replace('.', ''), sinal = v => (v > 0 ? '+' : v < 0 ? '−' : '') + eur(Math.abs(v));
  const barra = (parte, mau, nome) => `<div class="barra" role="img" aria-label="${esc(nome)}"><i class="${mau ? 'mau' : ''}" style="width:${Math.max(0, Math.min(1, parte)) * 100}%"></i></div>`;
  let cacheDe = null, cache = null; const rm = () => { if (cacheDe !== c.movs) { cacheDe = c.movs; cache = P.porMes(c.movs, c.regra); } return cache; };
  const grupos = () => { const g = c.docs.grupos?.g || {}; return [...Object.entries(P.GRUPOS).map(([id, nome]) => ({ id, nome: g[id]?.nome || nome, fixo: 1 })), ...Object.entries(g).filter(([id, v]) => v && !P.GRUPOS[id]).map(([id, v]) => ({ id, nome: v.nome }))]; };
  const grupoDe = id => c.cats.find(x => x.id === id)?.gr || '', obrigatoria = id => !!c.cats.find(x => x.id === id)?.ob, nomeGrupo = id => grupos().find(g => g.id === id)?.nome || 'Sem grupo';
  const orcAnual = () => c.docs.cats?.c?._total?.oa || 0;

  /* Um só diálogo para todos os formulários deste ficheiro. guardar() devolve o texto de um erro, ou nada se ficou guardado. */
  function formulario({ titulo, campos, botao = 'Guardar', apagar, abrir, guardar, largo }) {
    const d = $('dmais'); d.classList.toggle('largo', !!largo); d.innerHTML = `<form method="dialog" novalidate><h2 id="dmais-t">${esc(titulo)}</h2>${campos}<p class="erro" role="alert"></p><div class="botoes">${apagar ? `<button type="button" class="perigo" data-x="apagar">${esc(apagar.nome)}</button>` : ''}<span></span><button type="button" class="leve" data-x="fechar">Cancelar</button><button class="forte">${botao}</button></div></form>`;
    const f = d.firstChild, erro = t => f.querySelector('.erro:last-of-type').textContent = t; let ocupado = false;
    const correr = async g => { if (ocupado) return; ocupado = true; erro(''); try { const e = await g(); if (e) erro(e); else d.close(); } finally { ocupado = false; } };
    f.onsubmit = e => { e.preventDefault(); correr(guardar); }; f.onclick = e => { const x = e.target.dataset.x; if (x === 'fechar') d.close(); else if (x === 'apagar') correr(apagar.fazer); else if (x === 'abrir' && !ocupado) abrir(); };
    if (!d.open) d.showModal(); return f;
  }
  const falhou = 'Não consegui guardar. Tenta outra vez.', gravar = async (mud, txt) => await aplicar(mud, txt) ? '' : falhou;
  const valorOuZero = id => { const t = $(id).value.trim(); return t ? L.lerValor(t) : 0; }, MAU = 'Escreve um número, por exemplo 1200.';
  function pedirValor(titulo, nota, atual, guardar) {
    formulario({ titulo, campos: `<label>Valor em euros<input id="k-v" class="valor" inputmode="decimal" autocomplete="off" value="${atual ? campoEur(atual) : ''}"></label><p class="nota">${nota}</p>`, guardar: async () => { const v = valorOuZero('k-v'); return v === null ? MAU : guardar(v); } }); $('k-v').focus();
  }

  // ---------- Saldo por banco ----------
  const osSaldos = () => P.saldos(c.imports, lista('saldos', 's'), c.movs, lista('contas', 'k').map(x => x.n));
  function saldos() {
    const v = osSaldos(), nova = '<button type="button" class="link" data-novaconta>Nova conta ou saldo inicial</button>'; if (!v.length) return ''; const com = v.filter(x => x.v !== null);
    return `<section id="saldos"><div class="cab"><h2>Saldo por conta</h2>${com.length > 1 ? `<b class="val">${eur(com.reduce((a, x) => a + x.v, 0))}</b>` : ''}</div><div class="bancos">${v.map(x => `<button type="button" data-saldo="${esc(x.b)}"><span>${esc(x.b)}</span><b class="val">${x.v === null ? 'Indicar saldo' : eur(x.v)}</b><small>${x.v === null ? x.ext ? 'O extrato não trouxe um saldo confirmado' : 'Indica quanto tem para a app somar os movimentos' : `${x.de === 'mao' ? 'indicado por ti em' : 'do extrato de'} ${esc(dataCurta(x.d))}${x.depois ? `, mais ${plural(x.depois, 'movimento', 'movimentos')} até ${esc(dataF(x.ate, { day: 'numeric', month: 'short' }))}` : ''}`}</small></button>`).join('')}</div>${nova}</section>`;
  }
  // ---------- Contas ----------
  const lerSaldo = t => { const neg = /^[-−]/.test(t), v = L.lerValor(t.replace(/^[-−]/, '')); return v === null ? null : neg ? -v : v; };
  const movsDe = b => c.movs.filter(m => !m.pm && L.conta(m) === b), importsDe = b => c.imports.filter(i => i.b === b);
  function cartaoContas() {
    const v = osSaldos();
    return `<section class="cartao" id="contas"><div class="cab"><div><h2>Contas</h2><p class="nota">Podes ter várias no mesmo banco, por exemplo à ordem, poupança e a prazo. Carrega numa para mudar o nome, indicar o saldo inicial ou eliminar.</p></div><button type="button" class="forte" data-novaconta>Nova conta</button></div><div>${v.map(x => `<div class="mov simples"><button type="button" data-conta="${esc(x.b)}"><span class="d">${esc(x.b)}</span><span class="val">${x.v === null ? 'Indicar saldo' : eur(x.v)}</span><small>${[c.bancoDe(x.b) !== x.b && c.bancoDe(x.b), plural(movsDe(x.b).length, 'movimento', 'movimentos')].filter(Boolean).map(esc).join(' · ')}</small></button></div>`).join('') || '<p class="nota">Ainda não tens contas. Aparecem aqui quando inserires um extrato ou criares uma.</p>'}</div></section>`;
  }
  /* Saldo inicial: um valor num dia, sem movimento. Guarda-se no mesmo sítio do saldo acertado à mão. */
  function abrirConta(b = '') {
    const reg = lista('contas', 'k').find(x => x.n === b), mao = lista('saldos', 's').find(y => y.b === b), bk = b ? c.bancoDe(b) : '';
    formulario({
      titulo: b ? 'Editar conta' : 'Nova conta', abrir: () => eliminarConta(b),
      campos: `<label>Nome<input id="k-n" autocomplete="off" maxlength="40" placeholder="Por exemplo, CGD Poupança" value="${esc(b)}"></label><label>Banco<select id="k-bk">${op('', 'Nenhum', bk)}${[...new Set([...c.bancos, bk])].filter(Boolean).map(x => op(x, x, bk)).join('')}</select></label>
        <div class="dois"><label>Saldo inicial<input id="k-v" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${mao ? campoEur(mao.v) : ''}"></label><label>No fim do dia<input id="k-d" type="date" value="${mao?.d || L.iso(new Date())}"></label></div>
        <p class="nota">O saldo não cria nenhum movimento nem conta como receita. Os movimentos com data posterior somam-se a ele. Se um extrato trouxer um saldo mais recente, vale o do extrato.</p>${b ? LIGA_ELIMINAR : ''}`,
      guardar: async () => {
        const n = $('k-n').value.trim(), t = $('k-v').value.trim(), v = t ? lerSaldo(t) : null, d = $('k-d').value; if (!n) return 'Dá um nome à conta.'; if (n === '+') return 'Escolhe outro nome.';
        const igual = c.contasEmUso().find(x => x !== b && L.mesmaConta(n, [x]) === x); if (igual) return `Já tens uma conta com o nome ${igual}.`;
        if (t && v === null) return MAU; if (t && (!L.valida(d) || d > L.iso(new Date()))) return 'Escolhe uma data até hoje.';
        const mud = [['contas', 'k', reg?.id || novoId(), { n, bk: $('k-bk').value }]];
        if (b && n !== b) { mud.push(...c.movs.filter(m => m.b === b || (m.ct === b && !m.pm)).map(m => ['m' + m.d.slice(0, 7), 'movs', m.id, { b: m.b === b ? n : m.b || '', ct: m.ct === b ? n : m.ct || '' }]), ...importsDe(b).map(i => ['imports', 'i', i.id, { b: n }])); c.mudouNome(b, n); }
        if (t) mud.push(['saldos', 's', mao?.id || novoId(), { b: n, v, d }]); else if (mao) mud.push(['saldos', 's', mao.id, null]);
        return gravar(mud, 'Conta guardada.');
      },
    }); if (!b) $('k-n').focus();
  }
  /* Eliminar uma conta. Com movimentos, passam para outra ou apagam-se. O outro lado de uma transferência fica sempre na conta dele,
     porque o dinheiro entrou ou saiu dela; só deixa de estar ligado. */
  const LIGA_ELIMINAR = '<button type="button" class="link" data-x="abrir">Eliminar conta</button>';
  function eliminarConta(b) {
    const ms = c.movs.filter(m => L.conta(m) === b), dentro = new Set(ms.map(m => m.id)); ms.push(...c.movs.filter(m => m.pm && dentro.has(m.pm) && !dentro.has(m.id)));
    const sai = new Set(ms.map(m => m.id)), is = importsDe(b), osMaos = lista('saldos', 's').filter(x => x.b === b), doc = m => 'm' + m.d.slice(0, 7), q = movsDe(b).length;
    const pares = ms.map(m => c.movs.find(y => y.id === m.par && y.par === m.id)).filter(y => y && !sai.has(y.id)), tem = [q && plural(q, 'movimento', 'movimentos'), is.length && plural(is.length, 'extrato', 'extratos')].filter(Boolean).join(' e ');
    const v = c.contas().filter(x => x !== b && !(is.length && x === 'Dinheiro'));
    formulario({
      titulo: `Eliminar ${b}?`, botao: 'Eliminar',
      campos: tem ? `<p>Tem ${tem}.</p><label>O que fazer com ${q === 1 ? 'o movimento' : 'os movimentos'}<select id="k-para">${op('', 'Escolhe', '')}${v.map(x => op('p' + x, `Passar para ${x}`, '')).join('')}${op('x', 'Apagar', '')}</select></label><p class="nota">Se passares para outra conta, os que já lá estiverem não se repetem.${pares.length ? ` ${pares.length === 1 ? 'Uma transferência está ligada' : `${pares.length} transferências estão ligadas`} a outra conta: o lado dessa conta mantém-se, para o saldo dela não mudar.` : ''}</p>` : '<p>Não tem movimentos. O saldo inicial sai com ela.</p>',
      guardar: async () => {
        const e = tem ? $('k-para').value : 'x', para = e[0] === 'p' ? e.slice(1) : ''; if (!e) return 'Escolhe o que fazer com os movimentos.';
        const mud = lista('contas', 'k').filter(x => x.n === b).map(x => ['contas', 'k', x.id, null]); let fora = 0;
        if (para) {
          const rep = new Set(L.cruzar(ms.filter(m => m.b === b && !m.pm && !c.movs.some(y => y.pm === m.id)).map(m => ({ id: m.id, d: m.od, t: m.t, v: m.v, n: m.o })), c.movs.filter(m => m.b === para), para).repetidas.map(l => l.id)); fora = rep.size;
          for (const m of ms) {
            const par = pares.find(y => y.id === m.par), solta = par && (rep.has(m.id) || L.conta(par) === para);
            mud.push([doc(m), 'movs', m.id, rep.has(m.id) ? null : { ...(m.b === b ? { b: para } : {}), ...(m.ct === b ? { ct: para } : {}), ...(solta ? { par: '' } : {}) }]); if (solta) mud.push([doc(par), 'movs', par.id, { par: '' }]);
          }
          mud.push(...is.map(i => ['imports', 'i', i.id, { b: para, bk: i.bk || c.bancoDe(b) }]));
        } else mud.push(...ms.map(m => [doc(m), 'movs', m.id, null]), ...pares.map(y => [doc(y), 'movs', y.id, { par: '' }]), ...is.map(i => ['imports', 'i', i.id, null]));
        // O saldo inicial só passa se a outra conta ainda não tiver nenhum
        const semSaldo = para && (osSaldos().find(x => x.b === para)?.v ?? null) === null; mud.push(...osMaos.map(x => ['saldos', 's', x.id, semSaldo ? { b: para } : null]));
        const r = await gravar(mud, `${b} eliminada.${para ? ` ${plural(q - fora, 'movimento passou', 'movimentos passaram')} para ${para}${fora ? `, e ${plural(fora, 'já lá estava', 'já lá estavam')}` : ''}.` : q ? ` ${plural(q, 'movimento apagado', 'movimentos apagados')}.` : ''}`);
        if (!r) c.mudouNome(b, para); return r;
      },
    });
  }
  // Passar um extrato já inserido para outra conta. O que já lá estiver não fica repetido.
  function mudarExtrato(id) {
    const i = c.imports.find(x => x.id === id), ligados = new Set((i.lg || '').split(',')), ms = c.movs.filter(m => m.g === id || (ligados.has(m.id) && m.b === i.b)), v = c.contas().filter(x => x !== i.b && x !== 'Dinheiro');
    const f = formulario({
      titulo: 'Passar para outra conta', botao: 'Passar',
      campos: `<p>${esc(i.f)}: ${plural(ms.length, 'movimento', 'movimentos')}, agora em ${esc(i.b)}.</p><label>Conta<select id="k-ct">${op('', 'Escolhe a conta', '')}${v.map(x => op(x, x, '')).join('')}${op('+', 'Nova conta…', '')}</select></label><label id="k-nova" hidden>Nome da conta<input id="k-cn" autocomplete="off" maxlength="40"></label>`,
      guardar: async () => {
        const x = $('k-ct').value, n = x === '+' ? $('k-cn').value.trim() : x; if (!n) return x ? 'Escreve o nome da conta.' : 'Escolhe a conta.'; const para = L.mesmaConta(n, c.contasEmUso()); if (para === i.b) return 'O extrato já está nessa conta.';
        const rep = new Set(L.cruzar(ms.map(m => ({ id: m.id, d: m.od, t: m.t, v: m.v, n: m.o })), c.movs.filter(m => m.b === para), para).repetidas.map(l => l.id)), doc = m => 'm' + m.d.slice(0, 7), mud = [];
        for (const m of ms) {
          const par = c.movs.find(y => y.id === m.par && y.par === m.id), fica = !rep.has(m.id) || c.movs.some(y => y.pm === m.id), solta = par && (!fica || L.conta(par) === para);
          mud.push([doc(m), 'movs', m.id, fica ? { b: para, ...(solta ? { par: '' } : {}) } : null]); if (solta) mud.push([doc(par), 'movs', par.id, { par: '' }]);
        }
        mud.push(['imports', 'i', id, { b: para, bk: i.bk || c.bancoDe(i.b) }]); if (!c.contasEmUso().includes(para)) mud.push(['contas', 'k', novoId(), { n: para, bk: i.bk || c.bancoDe(i.b) }]);
        return gravar(mud, `Extrato passado para ${para}. Se faltar algum movimento, insere outra vez o mesmo ficheiro: os que já lá estão não se repetem.`);
      },
    });
    f.addEventListener('change', () => { $('k-nova').hidden = $('k-ct').value !== '+'; if ($('k-ct').value === '+') $('k-cn').focus(); });
  }

  // ---------- Receitas que contam no mês seguinte ----------
  const mesDe = m => dataF(m + '-01', { month: 'long' });
  function notaReceitas() {
    return `<p class="nota">${c.regra ? c.regra === '*' ? 'As receitas contam no mês seguinte àquele em que entram.' : `Estas receitas contam no mês seguinte: ${esc(c.regra.split(',').map(nomeCat).join(', '))}.` : 'As receitas contam no mês em que entram.'} <button type="button" class="link" data-adiar>Mudar</button></p>`;
  }
  function abrirAdiar() {
    const r = c.regra, tem = new Set(r === '*' ? [] : r.split(',')), v = c.cats.filter(x => x.t === 'r' && (!x.o || tem.has(x.id)));
    const f = formulario({
      titulo: 'Em que mês contam as receitas',
      campos: `<label>As receitas contam<select id="k-r">${op('', 'No mês em que entram', r)}${op('*', 'No mês seguinte, todas', r)}${op('c', 'No mês seguinte, só algumas', r && r !== '*' ? 'c' : '')}</select></label><div id="k-cats">${v.map(x => `<label class="visto"><input type="checkbox" value="${esc(x.id)}"${tem.has(x.id) ? ' checked' : ''}><span>${esc(x.nome)}</span></label>`).join('')}</div>
        <p class="nota">Serve para quem recebe no fim do mês: o ordenado de dezembro passa a contar em janeiro. Muda o Resumo, os objetivos, as tendências e os alertas. As datas dos movimentos e os saldos das contas ficam iguais.</p>`,
      guardar: async () => { const s = $('k-r').value, ids = [...f.querySelectorAll('#k-cats :checked')].map(x => x.value); if (s === 'c' && !ids.length) return 'Escolhe pelo menos uma categoria.'; return gravar([['cats', 'c', '_total', { ra: s === 'c' ? ids.join(',') : s }]], s ? 'As receitas passam a contar no mês seguinte.' : 'As receitas contam no mês em que entram.'); },
    });
    const ver = () => $('k-cats').hidden = $('k-r').value !== 'c'; f.addEventListener('change', ver); ver();
  }

  function abrirSaldo(b) {
    const x = osSaldos().find(y => y.b === b), mao = lista('saldos', 's').find(y => y.b === b);
    formulario({
      titulo: `Saldo: ${b}`, apagar: mao && { nome: x?.ext ? 'Usar o do extrato' : 'Retirar saldo', fazer: () => gravar([['saldos', 's', mao.id, null]], x?.ext ? 'A usar o saldo do extrato.' : 'Saldo retirado.') }, abrir: () => eliminarConta(b),
      campos: `<p class="nota">${x?.ext ? 'O saldo contabilístico vem do último extrato que inseriste. Se o banco já mostra outro valor, escreve-o aqui. Um extrato mais recente volta a ter prioridade.' : 'Escreve quanto tinhas no fim do dia que indicares. Os movimentos com data posterior somam-se a esse valor.'}</p><label>Saldo em euros<input id="k-v" class="valor" inputmode="decimal" autocomplete="off" value="${x?.v != null ? campoEur(x.v) : ''}"></label><label>No fim do dia<input id="k-d" type="date" value="${L.iso(new Date())}"></label>${LIGA_ELIMINAR}`,
      guardar: async () => {
        const t = $('k-v').value.trim(), neg = /^[-−]/.test(t), v = L.lerValor(t.replace(/^[-−]/, '')), d = $('k-d').value; if (v === null) return MAU; if (!L.valida(d) || d > L.iso(new Date())) return 'Escolhe uma data até hoje.';
        return gravar([['saldos', 's', mao?.id || novoId(), { b, v: neg ? -v : v, d }]], 'Saldo guardado.');
      },
    });
  }

  // ---------- Alertas ----------
  const nomeAlvo = a => a.alvo === 't' ? 'Todas as despesas' : a.alvo[0] === 'g' ? `Grupo ${nomeGrupo(a.alvo.slice(2))}` : nomeCat(a.alvo.slice(2));
  const pct = v => (v / 100).toLocaleString('pt-PT', { maximumFractionDigits: 2 }) + ' %';
  const regra = a => a.u === 'e' ? '' : a.u === 'r' ? `${pct(a.v)} do rendimento ${a.p === 'm' ? 'mensal' : 'anual'}` : `${pct(a.v)} do orçamento anual`;
  const avaliados = () => lista('alertas', 'a').map(a => P.avaliar(a, rm(), c.mes, { orcAnual: orcAnual(), grupoDe })).sort((a, b) => b.parte - a.parte);
  const quando = a => a.p === 'm' ? nomeMes(c.mes) : c.mes.slice(0, 4);
  function avisos() {
    const v = avaliados().filter(a => a.estado === 'passou' || a.estado === 'perto'); if (!v.length) return '';
    return `<div class="chamada alertas" role="status"><div>${v.slice(0, 4).map(a => `<p><b>${esc(nomeAlvo(a))}</b>: ${eur(a.gasto)} em ${esc(quando(a))}, ${a.estado === 'passou' ? `<span class="mau">${eur(a.gasto - a.limite)} acima do alerta</span>` : `${Math.round(a.parte * 100)} % do alerta`} de ${eur(a.limite)}.</p>`).join('')}${v.length > 4 ? `<p>E mais ${v.length - 4}.</p>` : ''}</div><button type="button" data-para="objetivos">Ver alertas</button></div>`;
  }
  function abrirAlerta(a) {
    const f = formulario({
      titulo: a ? 'Editar alerta' : 'Novo alerta', apagar: a && { nome: 'Apagar', fazer: () => gravar([['alertas', 'a', a.id, null]], 'Alerta apagado.') },
      campos: `<label>Despesas de<select id="k-alvo">${op('t', 'Todas as despesas', a?.alvo)}<optgroup label="Grupos">${grupos().map(g => op('g:' + g.id, g.nome, a?.alvo)).join('')}</optgroup><optgroup label="Categorias">${c.cats.filter(x => x.t === 'd' && !x.o).map(x => op('c:' + x.id, x.nome, a?.alvo)).join('')}</optgroup></select></label>
        <div class="dois"><label>Período<select id="k-p">${op('m', 'Por mês', a?.p)}${op('a', 'Por ano', a?.p)}</select></label><label>Limite em<select id="k-u">${op('e', 'Euros', a?.u)}${op('r', '% do rendimento', a?.u)}${op('o', '% do orçamento anual', a?.u)}</select></label></div>
        <label><span id="k-nome"></span><input id="k-v" class="valor" inputmode="decimal" autocomplete="off" value="${a ? campoEur(a.v) : ''}"></label><p class="nota" id="k-ex"></p>`,
      guardar: async () => {
        const v = L.lerValor($('k-v').value); if (!v) return 'Escreve um valor maior do que zero.'; if ($('k-u').value !== 'e' && v > 100000) return 'A percentagem é demasiado alta.';
        if ($('k-u').value === 'o' && !orcAnual()) return 'Define primeiro o orçamento anual, na secção Alertas.';
        return gravar([['alertas', 'a', a?.id || novoId(), { alvo: $('k-alvo').value, p: $('k-p').value, u: $('k-u').value, v }]], 'Alerta guardado.');
      },
    });
    const ver = () => {
      const u = $('k-u').value, p = $('k-p').value, v = L.lerValor($('k-v').value || '0'), lim = v && u !== 'e' ? P.limiteAlerta({ p, u, v }, rm(), c.mes, orcAnual()) : 0;
      $('k-nome').textContent = u === 'e' ? 'Valor em euros' : 'Percentagem';
      $('k-ex').textContent = (u === 'r' ? `O rendimento é a média das entradas dos três meses anteriores${p === 'a' ? ', vezes 12' : ''}.` : u === 'o' ? orcAnual() ? `O teu orçamento anual é ${eur(orcAnual())}.` : 'Ainda não definiste um orçamento anual.' : 'A app avisa quando chegares a 80 % e quando passares.') + (lim ? ` Agora dá ${eur(lim)} por ${p === 'a' ? 'ano' : 'mês'}.` : '');
    };
    f.oninput = ver; ver();
  }
  function cartaoAlertas() {
    const v = avaliados();
    return `<section class="cartao" id="alertas"><div class="cab"><h2>Alertas de despesas</h2><div class="acoes"><button type="button" class="link" data-orcanual>${orcAnual() ? `Orçamento anual: ${eur(orcAnual())}` : 'Definir orçamento anual'}</button><button type="button" class="forte" data-novoalerta>Novo alerta</button></div></div>
      ${v.length ? v.map(a => `<button type="button" class="medida" data-alerta="${esc(a.id)}"><span class="cab"><b>${esc(nomeAlvo(a))}</b><span class="val ${a.estado === 'passou' ? 'mau' : ''}">${eur(a.gasto)}${a.limite === null ? '' : ` de ${eur(a.limite)}`}</span></span>${barra(a.parte, a.estado === 'passou', `${Math.round(a.parte * 100)} % do limite`)}<small>${esc(quando(a))}${regra(a) ? ' · ' + esc(regra(a)) : ''}${a.estado === 'passou' ? ' · Passou o limite' : a.estado === 'perto' ? ' · Perto do limite' : a.estado === 'sem' ? a.u === 'o' ? ' · Falta definir o orçamento anual' : ' · Ainda sem rendimento registado' : ''}</small></button>`).join('') : '<p class="nota">Escolhe uma categoria ou um grupo e um limite por mês ou por ano, em euros ou em percentagem. O aviso aparece no Resumo.</p>'}</section>`;
  }

  // ---------- Objetivos de poupança ----------
  let anoObj = new Date().getFullYear();
  const obj = id => c.docs.objs?.o?.[id] || null;
  // Um objetivo define-se em euros ou em percentagem do rendimento; o ecrã mostra sempre os dois
  const temObj = o => !!(o?.v || o?.pc), planoAno = (a, ano) => P.distribuir({ alvo: a.v || 0, pc: a.pc || 0, ano, rm: rm(), agora: agora(), fixos: a.fx || {} });
  const parteDe = (v, rend) => rend > 0 ? pct(Math.round(v / rend * 1000) * 10) : '';
  function pedirObjetivo(titulo, nota, o, emEuros, guardar) {
    const f = formulario({
      titulo, apagar: temObj(o) && { nome: 'Retirar', fazer: () => guardar({ v: 0, pc: 0 }, 'Objetivo retirado.') },
      campos: `<label>Definir em<select id="k-u">${op('e', 'Euros', o?.pc ? 'p' : 'e')}${op('p', '% do rendimento do mês', o?.pc ? 'p' : 'e')}</select></label><label><span id="k-nome"></span><input id="k-v" class="valor" inputmode="decimal" autocomplete="off" value="${o?.pc ? campoEur(o.pc).replace(/,00$/, '') : o?.v ? campoEur(o.v) : ''}"></label><p class="nota" id="k-ex"></p><p class="nota">${nota}</p>`,
      guardar: async () => { const v = L.lerValor($('k-v').value), p = $('k-u').value === 'p'; if (!v) return p ? 'Escreve uma percentagem, por exemplo 20.' : MAU; if (p && v > 10000) return 'A percentagem não pode passar de 100.'; return guardar(p ? { v: 0, pc: v } : { v, pc: 0 }, 'Objetivo guardado.'); },
    });
    const ver = e => { if (e?.target.id === 'k-u') $('k-v').value = ''; const p = $('k-u').value === 'p', v = L.lerValor($('k-v').value || '0'); $('k-nome').textContent = p ? 'Percentagem' : 'Valor em euros'; $('k-ex').textContent = v && !(p && v > 10000) ? emEuros(p ? { pc: v } : { v }) : ''; };
    f.addEventListener('input', ver); ver(); $('k-v').focus();
  }
  function objetivos() {
    const ano = anoObj, om = obj('m'), mm = P.metaMes(om, rm(), c.mes, agora()), m = mm.v, x = rm()[c.mes], poup = x ? x.rec - x.des : 0, a = obj('a' + ano);
    let anual = `<p class="nota">Diz quanto queres poupar em ${ano} e a app sugere quanto pôr de lado em cada mês, a partir do que costuma sobrar.</p>`;
    if (temObj(a)) {
      const d = planoAno(a, ano), alvo = d.alvo, resto = d.meses.filter(y => !y.passado);
      const conta = resto.length && d.esperado !== null && d.falta ? d.esperado >= d.falta ? `Costuma sobrar o suficiente: cerca de ${eur(d.esperado)} nos meses que faltam.` : `${d.esperado ? `Costuma sobrar cerca de ${eur(d.esperado)} nos meses que faltam.` : 'Pelos meses anteriores, não costuma sobrar dinheiro.'} Para chegares lá, tens de poupar mais ${eur(Math.round((d.falta - d.esperado) / resto.length))} por mês. Vê as sugestões em Tendências.` : '';
      anual = `<div class="cab"><span><b class="grande">${eur(d.poupado)}</b> <span class="nota">poupados nos meses terminados, de ${eur(alvo)}${a.pc ? ` (${pct(a.pc)} do rendimento)` : parteDe(alvo, d.rend) ? `, cerca de ${parteDe(alvo, d.rend)} do rendimento` : ''}</span></span><span class="nota">${!alvo ? 'Ainda sem rendimento registado' : d.falta ? `Faltam ${eur(d.falta)}` : 'Objetivo atingido'}</span></div>${barra(alvo ? d.poupado / alvo : 0, false, `${alvo ? Math.round(d.poupado / alvo * 100) : 0} % do objetivo`)}${a.pc && resto.length && d.rend ? `<p class="nota">O total é ${pct(a.pc)} do rendimento de cada mês. Nos meses por terminar, o rendimento é uma estimativa a partir dos meses anteriores e acerta-se com o que entrar.</p>` : ''}${conta ? `<p>${conta}</p>` : ''}${d.porRepartir ? `<p class="mau">Com os valores que fixaste ficam por distribuir ${eur(d.porRepartir)}.</p>` : ''}
        <div class="scroll"><table><thead><tr><th>Mês</th>${a.pc ? '<th class="n">Rendimento</th>' : ''}<th class="n">Poupado</th><th class="n">Costuma sobrar</th><th class="n">Sugestão, em euros</th></tr></thead><tbody>${d.meses.map(y => `<tr><td>${esc(dataF(y.m + '-01', { month: 'long' }))}</td>${a.pc ? `<td class="n">${y.rend.v ? `${y.rend.est ? '≈ ' : ''}${eur(y.rend.v)}` : ''}</td>` : ''}<td class="n ${y.real < 0 ? 'mau' : ''}">${y.real === null ? y.passado ? 'sem dados' : '' : eur(y.real)}</td><td class="n">${y.passado || y.esperado === null ? '' : eur(y.esperado)}</td><td class="n">${y.passado ? '' : `<input class="fixo" data-fixo="${y.mm}" inputmode="decimal" autocomplete="off" aria-label="Poupança para ${esc(nomeMes(y.m))}" value="${y.fixo === null ? '' : campoEur(y.fixo)}" placeholder="${campoEur(y.plano)}">`}</td></tr>`).join('')}</tbody></table></div>${resto.length ? `<p class="nota">${a.pc ? 'A sugestão segue o rendimento de cada mês, e junta o que ficou por poupar.' : 'A sugestão dá mais peso aos meses em que costuma sobrar mais.'} Escreve um valor para o fixares e a app redistribui o resto; apaga-o para voltar à sugestão.</p>` : ''}`;
    }
    return `<div class="larg corpo">${c.avisoExemplo()}<div class="cab"><div><h1>Objetivos</h1><p class="nota">Poupança é o que entra menos o que sai, sem contar transferências entre as tuas contas.</p>${notaReceitas()}</div></div>
      <section class="cartao" id="objmes"><div class="cab"><h2>Poupança mensal</h2>${c.navMes()}<button type="button" class="link" data-objmes>${temObj(om) ? 'Mudar objetivo' : 'Definir objetivo'}</button></div>${temObj(om) && !m ? `<p class="nota">O objetivo é ${pct(om.pc)} do rendimento, mas ${esc(nomeMes(c.mes))} não tem entradas registadas.</p>` : m ? `<div class="cab"><span><b class="grande ${poup < 0 ? 'mau' : ''}">${eur(poup)}</b> <span class="nota">em ${esc(nomeMes(c.mes))}, de ${eur(m)}${om.pc ? ` (${pct(om.pc)} do rendimento${mm.est ? ', estimativa' : ''})` : parteDe(m, mm.rend) ? `, ${mm.est ? 'cerca de ' : ''}${parteDe(m, mm.rend)} do rendimento` : ''}</span></span><span class="nota">${poup >= m ? 'Objetivo atingido' : `Faltam ${eur(m - poup)}`}</span></div>${barra(poup / m, false, `${Math.round(Math.max(0, poup) / m * 100)} % do objetivo`)}${om.pc ? `<p class="nota">${mm.est ? `Enquanto o mês não termina, conta com um rendimento de ${eur(mm.rend)}, a partir dos meses anteriores.` : `${c.regra ? 'Contam' : 'Entraram'} ${eur(mm.rend)} ${c.regra ? 'como rendimento deste' : 'neste'} mês.`}</p>` : ''}` : '<p class="nota">Um valor em euros ou uma percentagem do rendimento, igual para todos os meses.</p>'}</section>
      <section class="cartao" id="objano"><div class="cab"><div class="mes"><h2>Poupança em ${ano}</h2><button type="button" data-anoobj="-1" aria-label="Ano anterior">‹</button><button type="button" data-anoobj="1" aria-label="Ano seguinte">›</button></div><button type="button" class="link" data-objano>${temObj(a) ? 'Mudar objetivo' : 'Definir objetivo'}</button></div>${anual}</section>${cartaoAlertas()}</div>`;
  }

  // ---------- Tendências ----------
  const vista = { por: 'cat', n: 12, sel: '' };
  function tendencias() {
    const cab = `${c.avisoExemplo()}<div><h1>Tendências</h1><p class="nota">Só conta meses já terminados.</p>${c.regra ? notaReceitas() : ''}</div>`, porG = vista.por === 'grupo', t = P.tendencias(rm(), agora(), porG ? id => grupoDe(id) || '_' : id => id, vista.n);
    if (t.meses.length < 2 || !t.linhas.length) return `<div class="larg corpo">${cab}<section class="cartao"><p class="nota">Preciso de despesas em pelo menos dois meses terminados para mostrar tendências.</p></section></div>`;
    const nome = id => porG ? nomeGrupo(id) : nomeCat(id), s = t.linhas.find(l => l.id === vista.sel) || t.linhas[0], max = Math.max(1, ...s.vs);
    const muda = l => l.dif === null ? '<small>Poucos meses para comparar</small>' : Math.abs(l.dif) < 100 ? '<small>Estável</small>' : `<small class="${l.dif > 0 ? 'mau' : 'bom'}">${l.dif > 0 ? '▲' : '▼'} ${eur(Math.abs(l.dif))} por mês${l.pct === null ? '' : ` (${l.pct > 0 ? '+' : '−'}${Math.abs(l.pct)} %)`}</small>`;
    return `<div class="larg corpo">${cab}<div class="filtrar"><select id="tp" aria-label="Agrupar">${op('cat', 'Por categoria', vista.por)}${op('grupo', 'Por grupo', vista.por)}</select><select id="tn" aria-label="Meses">${[6, 12, 24].map(n => op(String(n), `Últimos ${n} meses`, String(vista.n))).join('')}</select></div>
      <section class="cartao" id="tgraf"><div class="cab"><h2>${esc(nome(s.id))}</h2><p class="nota">Média de ${eur(s.media)} por mês</p></div><div class="graf um" role="img" aria-label="${esc(nome(s.id))}: ${t.meses.map((m, i) => `${nomeMes(m)} ${eur(s.vs[i])}`).join(', ')}">${t.meses.map((m, i) => `<div class="col"><i class="des" style="height:${s.vs[i] / max * 100}%"></i><span class="dica">${esc(nomeMes(m))}<br>${eur(s.vs[i])}</span></div>`).join('')}<hr style="bottom:${s.media / max * 100}%"></div><div class="eixo" aria-hidden="true">${t.meses.map((m, i) => `<span>${t.meses.length > 12 && i % 3 ? '' : mesCurto(m)}</span>`).join('')}</div>
        <details><summary>Ver em tabela</summary><table><tbody>${t.meses.map((m, i) => `<tr><td>${esc(nomeMes(m))}</td><td class="n">${eur(s.vs[i])}</td></tr>`).join('')}</tbody></table></details>${porG ? '' : subsTend(s.id, t.meses)}</section>
      <section class="cartao" id="tlista"><h2>${porG ? 'Grupos' : 'Categorias'}</h2><p class="nota">A variação compara a média dos últimos meses com a dos anteriores.</p><div class="linhas">${t.linhas.map(l => `<button type="button" data-tend="${esc(l.id)}" aria-pressed="${l === s}">${porG ? I.categoria(c.cats.find(x => x.gr === l.id)?.id || '_') : I.categoria(l.id)}<b>${esc(nome(l.id))}${!porG && obrigatoria(l.id) ? ' <small class="etiq">Obrigatória</small>' : ''}</b><span class="val">${eur(l.recente)}</span>${muda(l)}</button>`).join('')}</div></section>${estrategias(t)}</div>`;
  }
  // Média mensal de cada subcategoria, nos meses do gráfico
  function subsTend(id, meses) {
    const ss = c.subs.filter(x => x.c === id); if (!ss.length) return ''; const dentro = new Set(meses), ms = c.movs.filter(m => m.c === id && m.t === 'd' && dentro.has(m.d.slice(0, 7)));
    const v = [...ss.map(x => [x.n, ms.filter(m => c.subDe(m) === x)]), ['Sem subcategoria', ms.filter(m => !c.subDe(m))]].map(([n, x]) => [n, x.reduce((a, m) => a + m.v, 0)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]), tot = v.reduce((a, x) => a + x[1], 0);
    return tot ? `<h3>Por subcategoria</h3><table id="tsubs"><tbody>${v.map(([n, x]) => `<tr><td>${esc(n)}</td><td class="n">${eur(Math.round(x / meses.length))} por mês</td><td class="n">${Math.round(x / tot * 100)} %</td></tr>`).join('')}</tbody></table>` : '';
  }
  function estrategias() {
    const v = P.estrategias(c.movs, rm(), agora(), obrigatoria), ms = P.completos(rm(), agora()).slice(-3), t = ms.map(m => rm()[m]), des = t.reduce((a, x) => a + x.des, 0), ob = t.reduce((a, x) => a + Object.entries(x.cats).reduce((b, [id, y]) => b + (obrigatoria(id) ? y : 0), 0), 0);
    const tot = v.reduce((a, x) => a + x.p, 0), ce = P.comEntradas(rm(), agora()).slice(-3).map(m => rm()[m]), sobra = Math.round(ce.reduce((a, x) => a + x.rec - x.des, 0) / (ce.length || 1)), ano = +agora().slice(0, 4), a = obj('a' + ano), d = temObj(a) && planoAno(a, ano), meta = Math.max(P.metaMes(obj('m'), rm(), agora(), agora()).v, d ? Math.round(d.falta / d.meses.filter(x => !x.passado).length) : 0);
    const txt = x => x.tipo === 'subiu' ? [`${nomeCat(x.c)} subiu`, `Passou de ${eur(x.de)} para ${eur(x.para)} por mês. Voltar ao que era poupa ${eur(x.p)} por mês.`]
      : x.tipo === 'corte' ? [`Gastar menos 10 % em ${nomeCat(x.c)}`, `Gastas ${eur(x.para)} por mês. Menos 10 % são ${eur(x.p)} por mês, ou ${eur(x.p * 12)} por ano.`]
      : x.tipo === 'regulares' ? ['Pagamentos que se repetem', `${x.itens.map(i => `${i.n} (${eur(i.v)})`).join(', ')}. Ao todo são cerca de ${eur(x.ano)} por ano. Vê se ainda usas todos.`]
      : [`Muitas compras pequenas em ${nomeCat(x.c)}`, `Cerca de ${x.q} por mês até 10 €, num total de ${eur(x.mes)} por mês.`];
    return `<section class="cartao" id="estrategias"><div class="cab"><h2>Onde podes poupar</h2>${tot ? `<span class="nota">Até ${eur(tot)} por mês</span>` : ''}</div>${meta ? `<p>${sobra >= meta ? `Nos últimos meses sobraram cerca de ${eur(sobra)} por mês, o que chega para o teu objetivo de ${eur(meta)}.` : `Para o teu objetivo de ${eur(meta)} por mês faltam ${eur(meta - sobra)}. ${tot >= meta - sobra ? 'As sugestões abaixo chegam para isso.' : tot ? `As sugestões abaixo somam ${eur(tot)}.` : ''}`}</p>` : ''}
      ${v.length ? v.map(x => { const [a1, b1] = txt(x); return `<div class="medida">${x.c ? I.categoria(x.c) : I.categoria('lazer')}<div><b>${esc(a1)}</b><p class="nota">${esc(b1)}</p></div></div>`; }).join('') : '<p class="nota">Não encontrei nada a apontar nas despesas que podes cortar.</p>'}
      <p class="nota">As despesas obrigatórias (${esc(c.cats.filter(x => x.t === 'd' && x.ob).map(x => x.nome).join(', ') || 'nenhuma')}) são ${des ? Math.round(ob / des * 100) : 0} % do que gastas e ficam fora das sugestões. Mudas isto em Categorias. As contas são feitas neste computador.</p></section>`;
  }

  // ---------- Investimentos: preços e câmbios escritos à mão ----------
  const posicoes = () => lista('inv', 'p'), cambios = () => c.docs.inv?.f || {}, hoje = () => L.iso(new Date()), dec = v => String(v).replace('.', ',');
  const preco = (v, cur) => v.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 6, useGrouping: 'always' }) + ' ' + cur, quant = q => (q / 1e6).toLocaleString('pt-PT', { maximumFractionDigits: 6, useGrouping: 'always' });
  const lerMoeda = t => { const m = t.trim(), r = m === 'GBp' ? 'GBX' : m.toUpperCase(); return /^[A-Z]{3}$/.test(r) ? r : null; };
  const estrangeiras = () => [...new Set(posicoes().map(p => P.moeda(p.cur)))].filter(m => m !== 'EUR').sort();
  const ANTIGO = 35, velho = d => L.diaNum(hoje()) - L.diaNum(d) > ANTIGO;
  function investimentos() {
    const ps = posicoes().map(p => ({ ...p, x: P.valor(p, cambios()) })), com = ps.filter(p => p.x.v !== null), tot = com.reduce((a, p) => a + p.x.v, 0), ci = com.filter(p => p.x.base), g = ci.reduce((a, p) => a + p.x.ganho, 0), inv = ci.reduce((a, p) => a + p.x.base, 0), cors = [...new Set(ps.map(p => p.cor))].sort((a, b) => a.localeCompare(b, 'pt'));
    const comBase = new Set(ci.map(p => p.n + '|' + p.cor)), recebido = divs().filter(x => comBase.has(x.n + '|' + x.cor)).reduce((a, x) => a + P.dividendo(x).l, 0);
    const datas = [...com.map(p => p.pd), ...com.map(p => p.x.dc).filter(Boolean)].sort(), falta = [...new Set(ps.filter(p => p.x.v === null).map(p => p.x.moeda))];
    const gp = (v, base) => `<span class="${v < 0 ? 'mau' : 'bom'}">${sinal(v)} (${v < 0 ? '−' : '+'}${Math.abs(Math.round(v / base * 1000) / 10).toLocaleString('pt-PT')} %)</span>`;
    return `<div class="larg corpo">${c.avisoExemplo()}<div class="cab"><div><h1>Investimentos</h1><p class="nota">Os preços e os câmbios são escritos por ti. A app não usa a internet.</p></div><div class="acoes">${ps.length ? '<button type="button" data-precos>Atualizar preços</button>' : ''}<button type="button" class="forte" data-novoinv>Adicionar título</button></div></div>
      ${ps.length ? `<section class="cartao" id="invtot"><p class="nota">Valor total</p><b class="total">${eur(tot)}</b>${inv ? `<p>${gp(g, inv)} <span class="nota">face ao que investiste${ci.length < com.length ? ', nos títulos em que o indicaste' : ''}</span></p>` : ''}${inv && recebido ? `<p id="comdiv">${gp(g + recebido, inv)} <span class="nota">com ${eur(recebido)} de dividendos recebidos</span></p>` : ''}${datas.length ? `<p class="nota">${datas[0] === datas.at(-1) ? `Valores de ${esc(dataCurta(datas[0]))}.` : `Valores atualizados entre ${esc(dataCurta(datas[0]))} e ${esc(dataCurta(datas.at(-1)))}.`}</p>` : ''}${falta.length ? `<p class="mau">Falta o câmbio de ${esc(falta.join(', '))}. ${plural(ps.length - com.length, 'título ainda não conta', 'títulos ainda não contam')} para o total.</p>` : ''}</section>
      ${com.length ? `<section class="cartao" id="calor"><div class="cab"><h2>Mapa de calor</h2><div class="escala" aria-hidden="true">${[[-20, '−10 %'], [-5, ''], [-2, ''], [0, '0 %'], [2, ''], [5, ''], [20, '+10 %']].map(([x, t]) => `<span><i style="background:${tom(x)}"></i>${t}</span>`).join('')}</div></div><div id="mapa"></div><p class="nota">O tamanho é o valor em euros. A cor é o ganho ou a perda desde a compra.${ci.length < com.length ? ' Em cinzento sem percentagem: falta indicar quanto investiste ou o preço de compra.' : ''}</p></section>` : ''}
      ${cors.map(k => { const v = ps.filter(p => p.cor === k); return `<section class="cartao"><div class="cab"><h2>${esc(k)}</h2><b class="val">${eur(v.reduce((a, p) => a + (p.x.v || 0), 0))}</b></div><div>${v.map(p => `<div class="mov"><button type="button" data-inv="${esc(p.id)}">${I.categoria('juros')}<span class="d">${esc(p.n)}</span><span class="val">${p.x.v === null ? 'Falta o câmbio' : eur(p.x.v)}</span><small>${quant(p.q)} × ${esc(preco(p.pm, p.cur))} · preço de <span class="${velho(p.pd) ? 'mau' : ''}">${esc(dataCurta(p.pd))}</span>${p.x.ganho != null ? ` · ${gp(p.x.ganho, p.x.base)}` : ''}</small></button></div>`).join('')}</div></section>`; }).join('')}
      ${cartaoDividendos()}
      ${estrangeiras().length ? `<section class="cartao" id="cambios"><div class="cab"><h2>Câmbios</h2><button type="button" class="link" data-precos>Atualizar</button></div><table><tbody>${estrangeiras().map(m => `<tr><td>1 EUR</td><td class="n">${cambios()[m] ? `${esc(preco(cambios()[m].p, m))}` : `${esc(m)}: por indicar`}</td><td class="n">${cambios()[m] ? esc(dataCurta(cambios()[m].d)) : ''}</td></tr>`).join('')}</tbody></table></section>` : ''}` : '<section class="cartao"><p class="nota">Diz que ETF ou ações tens, quantas unidades, a que preço e em que corretora. Podes ter o mesmo título em várias corretoras, em Portugal ou no estrangeiro, e em qualquer moeda.</p></section>' + (divs().length ? cartaoDividendos() : '')}</div>`;
  }
  // ---------- Dividendos ----------
  const divs = () => lista('inv', 'd').sort((a, b) => a.d < b.d ? 1 : -1); let anoDiv = 0; // 0: o ano mais recente com dividendos
  const pct2 = v => v.toLocaleString('pt-PT', { maximumFractionDigits: 2 }) + ' %';
  function cartaoDividendos() {
    const ds = divs(); anoDiv ||= +(ds[0]?.d || hoje()).slice(0, 4); const t = P.dividendos(ds, posicoes(), cambios(), anoDiv, hoje()), max = Math.max(1, ...t.meses), doAno = ds.filter(x => x.d.startsWith(String(anoDiv))), mm = i => `${anoDiv}-${String(i + 1).padStart(2, '0')}`;
    return `<section class="cartao" id="dividendos"><div class="cab"><h2>Dividendos</h2><button type="button" data-novodiv>Registar dividendo</button></div>${!ds.length ? '<p class="nota">Regista os dividendos que recebeste, com o imposto retido. A app soma-os por mês, ano e título.</p>' : `
      <div class="cab"><div class="mes"><button type="button" data-anodiv="-1" aria-label="Ano anterior">‹</button><b>${anoDiv}</b><button type="button" data-anodiv="1" aria-label="Ano seguinte">›</button></div>${t.rend === null ? '' : `<span class="nota">Renderam ${pct2(t.rend)} do que investiste, nos últimos 12 meses</span>`}</div>
      <div class="numeros"><span>Recebido<b>${eur(t.l)}</b></span><span>Bruto<b>${eur(t.b)}</b></span><span>Imposto retido<b>${eur(t.i)}</b></span><span>Desde sempre<b>${eur(t.total)}</b></span></div>
      ${doAno.length ? `<div class="graf um" style="height:150px" role="img" aria-label="Dividendos recebidos em ${anoDiv}: ${t.meses.map((v, i) => `${dataF(mm(i) + '-01', { month: 'long' })} ${eur(v)}`).join(', ')}">${t.meses.map((v, i) => `<div class="col"><i style="height:${v / max * 100}%"></i><span class="dica">${esc(nomeMes(mm(i)))}<br>${eur(v)}</span></div>`).join('')}</div><div class="eixo" aria-hidden="true">${t.meses.map((_, i) => `<span>${mesCurto(mm(i))}</span>`).join('')}</div>` : `<p class="nota">Sem dividendos em ${anoDiv}.</p>`}
      <div class="scroll"><table><thead><tr><th>Título</th><th class="n">Em ${anoDiv}</th><th class="n">Desde sempre</th><th class="n">Rendimento, 12 meses</th></tr></thead><tbody>${t.titulos.map(x => `<tr><td>${esc(x.n)}</td><td class="n">${eur(x.ano)}</td><td class="n">${eur(x.total)}</td><td class="n">${x.rend === null ? '' : pct2(x.rend)}</td></tr>`).join('')}</tbody></table></div>
      ${doAno.length ? `<details id="listadiv"${divAberto ? ' open' : ''}><summary>Ver os ${plural(doAno.length, 'dividendo', 'dividendos')} de ${anoDiv}</summary><div>${doAno.map(x => { const e = P.dividendo(x); return `<div class="mov simples"><button type="button" data-div="${esc(x.id)}"><span class="d">${esc(x.n)}</span><span class="val">${eur(e.l)}</span><small>${esc(dataCurta(x.d))} · ${esc(x.cor)}${x.i ? ` · imposto ${eur(e.i)}` : ''}${x.cur === 'EUR' ? '' : ` · ${esc(preco((x.b - x.i) / 100, x.cur))}`}</small></button></div>`; }).join('')}</div></details>` : ''}
      <p class="nota">Valores líquidos, depois do imposto que indicaste. Ficam só aqui e não somam às receitas do Resumo. Se um dividendo também aparecer num extrato do banco, lá conta como receita, uma única vez.</p>`}</section>`;
  }
  let divAberto = false;
  function abrirDiv(x) {
    const ps = posicoes(), chaveP = p => JSON.stringify([p.n, p.cor]), ops = new Map(ps.map(p => [chaveP(p), p])); if (x) ops.set(chaveP(x), ops.get(chaveP(x)) || x);
    if (!ops.size) return avisar('Adiciona primeiro o título a que o dividendo pertence.');
    const ks = [...ops.keys()].sort((a, b) => a.localeCompare(b, 'pt')), sel = x ? chaveP(x) : ks[0], curDe = k => divs().find(y => chaveP(y) === k)?.cur || ops.get(k).cur;
    const f = formulario({
      titulo: x ? 'Editar dividendo' : 'Registar dividendo', apagar: x && { nome: 'Apagar', fazer: () => gravar([['inv', 'd', x.id, null]], 'Dividendo apagado.') },
      campos: `<label>Título e corretora<select id="k-t">${ks.map(k => op(k, `${ops.get(k).n}, ${ops.get(k).cor}`, sel)).join('')}</select></label>
        <div class="dois"><label>Data de pagamento<input id="k-d" type="date" value="${x?.d || hoje()}"></label><label>Moeda<input id="k-m" autocomplete="off" maxlength="3" value="${esc(x?.cur || curDe(sel))}"></label></div>
        <div class="dois"><label>Valor bruto<input id="k-b" inputmode="decimal" autocomplete="off" value="${x ? campoEur(x.b) : ''}"></label><label>Imposto retido<input id="k-i" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${x?.i ? campoEur(x.i) : ''}"></label></div>
        <label id="k-lf"><span id="k-nf"></span><input id="k-f" inputmode="decimal" autocomplete="off"></label><p class="nota" id="k-ex"></p><p class="nota">Valores totais recebidos, na moeda indicada. Se só souberes o líquido, escreve-o em Valor bruto e deixa o imposto vazio.</p>`,
      guardar: async () => {
        const [n, cor] = JSON.parse($('k-t').value), d = $('k-d').value, cur = lerMoeda($('k-m').value), b = L.lerValor($('k-b').value), i = valorOuZero('k-i'), fora = cur && P.moeda(cur) !== 'EUR', fx = fora ? P.lerPreco($('k-f').value) : 1;
        if (!L.valida(d) || d > hoje()) return 'Escolhe uma data até hoje.'; if (!cur) return 'A moeda tem três letras, por exemplo EUR, USD ou GBP.'; if (!b) return 'Escreve o valor bruto, por exemplo 12,50.'; if (i === null) return 'O imposto não é um número.'; if (i > b) return 'O imposto não pode ser maior do que o valor bruto.'; if (!fx) return 'Escreve o câmbio do dia em que recebeste.';
        if (divs().some(y => y.id !== x?.id && y.n === n && y.cor === cor && y.d === d && y.b === b && y.cur === cur)) return 'Já registaste este dividendo.';
        anoDiv = +d.slice(0, 4); return gravar([['inv', 'd', x?.id || novoId(), { n, cor, d, cur, b, i, fx }]], x ? 'Dividendo guardado.' : 'Dividendo registado.');
      },
    });
    let ultima = ''; const ver = e => {
      if (e?.target.id === 'k-t') $('k-m').value = curDe($('k-t').value);
      const cur = lerMoeda($('k-m').value), m = cur && P.moeda(cur), fora = !!m && m !== 'EUR'; $('k-lf').hidden = !fora; $('k-nf').textContent = `1 EUR em ${m || ''}, no dia do pagamento`;
      if (m !== ultima) { ultima = m; $('k-f').value = !fora ? '' : x && P.moeda(x.cur) === m ? dec(x.fx) : cambios()[m] ? dec(cambios()[m].p) : ''; }
      const b = L.lerValor($('k-b').value), i = valorOuZero('k-i'), fx = fora ? P.lerPreco($('k-f').value) : 1; $('k-ex').textContent = b && i !== null && i <= b && cur && fx ? `Líquido: ${eur(P.dividendo({ b, i, cur, fx }).l)}.` : '';
    };
    f.addEventListener('input', ver); ver(); $('k-b').focus();
  }

  // Cor por escalões, com a percentagem sempre escrita. Todos os tons têm contraste suficiente com texto branco.
  function tom(pct) { if (pct === null || Math.abs(pct) < 1) return '#4a5060'; const k = Math.abs(pct) < 3 ? 0 : Math.abs(pct) < 10 ? 1 : 2; return (pct > 0 ? ['#22503b', '#14663f', '#0b7d48'] : ['#64282d', '#932b32', '#c92a35'])[k]; }
  function desenharMapa() {
    const el = $('mapa'); if (!el) return; const W = el.clientWidth, H = el.clientHeight, tits = new Map(); if (!W) return;
    for (const p of posicoes()) { const x = P.valor(p, cambios()); if (!x.v) continue; const k = p.n + '|' + p.cur, t = tits.get(k) || { id: p.id, n: p.n, cod: '', set: '', v: 0, comBase: 0, base: 0 }; t.v += x.v; t.cod ||= p.cod || ''; t.set ||= p.set || ''; if (x.base) { t.base += x.base; t.comBase += x.v; } tits.set(k, t); }
    const ts = [...tits.values()].map(t => ({ ...t, pct: t.base ? (t.comBase - t.base) / t.base * 100 : null })), sets = new Map(); for (const t of ts) { const k = t.set || 'Outros'; sets.set(k, [...(sets.get(k) || []), t]); }
    const bloco = t => {
      const nome = t.cod || t.n, pc = t.pct === null ? '' : `${t.pct < 0 ? '−' : '+'}${Math.abs(t.pct).toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`, w = t.w - 2, h = t.h - 2, larg = Math.max(nome.length * 0.62, pc.length * 0.42, 1), fs = Math.min(34, (w - 12) / larg, h / 2.6), cabe = fs >= 11, fn = cabe ? fs : Math.min(13, h / 2.8), ver = cabe || (w > 64 && h > 36), txt = `${t.n}: ${eur(t.v)}${pc ? ', ' + pc : ''}`;
      return `<button type="button" data-inv="${esc(t.id)}" title="${esc(txt)}" aria-label="${esc(txt)}" style="left:${t.x}px;top:${t.y}px;width:${Math.max(1, w)}px;height:${Math.max(1, h)}px;background:${tom(t.pct)}">${ver ? `<b style="font-size:${fn}px">${esc(nome)}</b>${pc ? `<span style="font-size:${Math.max(11, fn * 0.66)}px">${pc}</span>` : ''}` : ''}</button>`;
    };
    const agrupar = sets.size > 1, CAB = 24;
    el.innerHTML = !agrupar ? P.mapa(ts, W, H).map(bloco).join('') : P.mapa([...sets].map(([nome, l]) => ({ nome, l, v: l.reduce((a, t) => a + t.v, 0) })), W, H).map(g => { const c = g.h > 60 && g.w > 50 ? CAB : 0; return (c ? `<span class="setor" style="left:${g.x}px;top:${g.y}px;width:${g.w - 6}px">${esc(g.nome)}</span>` : '') + P.mapa(g.l, g.w - 4, g.h - c - 4).map(t => bloco({ ...t, x: t.x + g.x, y: t.y + g.y + c })).join(''); }).join('');
  }
  const obsMapa = new ResizeObserver(desenharMapa);
  // Todos os preços e câmbios num só sítio. O mesmo título em várias corretoras aparece uma vez.
  function abrirPrecos() {
    const tits = new Map(); for (const p of posicoes()) { const k = p.n + '|' + p.cur; tits.set(k, [...(tits.get(k) || []), p]); }
    const ts = [...tits.values()].sort((a, b) => a[0].n.localeCompare(b[0].n, 'pt')), ms = estrangeiras();
    formulario({
      titulo: 'Atualizar preços', campos: `<label>Valores do dia<input id="k-d" type="date" value="${hoje()}"></label>${ts.map((v, i) => `<label>${esc(v[0].n)}, em ${esc(v[0].cur)}<input id="k-t${i}" inputmode="decimal" autocomplete="off" placeholder="${dec(v[0].pm)}"></label>`).join('')}${ms.map((m, i) => `<label>1 EUR em ${esc(m)}<input id="k-f${i}" inputmode="decimal" autocomplete="off" placeholder="${cambios()[m] ? dec(cambios()[m].p) : ''}"></label>`).join('')}<p class="nota">Preenche só os que queres mudar. Os outros ficam com o valor e a data que tinham.</p>`,
      guardar: async () => {
        const d = $('k-d').value, mud = []; if (!L.valida(d) || d > hoje()) return 'Escolhe uma data até hoje.';
        for (const [i, v] of ts.entries()) { const t = $('k-t' + i).value.trim(); if (!t) continue; const x = P.lerPreco(t); if (!x) return `O preço de ${v[0].n} não é um número.`; for (const p of v) mud.push(['inv', 'p', p.id, { pm: x, pd: d }]); }
        for (const [i, m] of ms.entries()) { const t = $('k-f' + i).value.trim(); if (!t) continue; const x = P.lerPreco(t); if (!x) return `O câmbio de ${m} não é um número.`; mud.push(['inv', 'f', m, { p: x, d }]); }
        return mud.length ? gravar(mud, 'Preços atualizados.') : 'Escreve pelo menos um valor.';
      },
    }); $('k-t0')?.focus();
  }
  function abrirInv(p) {
    const cors = [...new Set(posicoes().map(x => x.cor))];
    const f = formulario({
      titulo: p ? 'Editar título' : 'Adicionar título', apagar: p && { nome: 'Apagar', fazer: () => gravar([['inv', 'p', p.id, null]], 'Título apagado.') },
      campos: `<label>ETF ou ação<input id="k-n" autocomplete="off" maxlength="120" value="${esc(p?.n || '')}"></label>
        <div class="dois"><label>Código (opcional)<input id="k-cod" autocomplete="off" maxlength="10" value="${esc(p?.cod || '')}"></label><label>Setor (opcional)<input id="k-set" autocomplete="off" maxlength="30" list="k-sets" value="${esc(p?.set || '')}"><datalist id="k-sets">${[...new Set([...posicoes().map(x => x.set).filter(Boolean), 'ETF', 'Tecnologia', 'Finanças', 'Saúde', 'Energia', 'Consumo', 'Indústria', 'Telecomunicações', 'Imobiliário', 'Matérias-primas'])].map(x => `<option value="${esc(x)}">`).join('')}</datalist></label></div>
        <div class="dois"><label>Quantidade<input id="k-qt" inputmode="decimal" autocomplete="off" value="${p ? dec(p.q / 1e6) : ''}"></label><label>Corretora<input id="k-c" autocomplete="off" maxlength="40" list="k-cors" value="${esc(p?.cor || '')}"><datalist id="k-cors">${cors.map(x => `<option value="${esc(x)}">`).join('')}</datalist></label></div>
        <div class="dois"><label>Preço por unidade<input id="k-pm" inputmode="decimal" autocomplete="off" value="${p ? dec(p.pm) : ''}"></label><label>Moeda<input id="k-m" autocomplete="off" maxlength="3" value="${esc(p?.cur || 'EUR')}"></label></div>
        <div class="dois"><label>Preço do dia<input id="k-d" type="date" value="${p?.pd || hoje()}"></label><label id="k-lf"><span id="k-nf"></span><input id="k-f" inputmode="decimal" autocomplete="off"></label></div><p class="nota" id="k-ex"></p>
        <div class="dois"><label>Preço médio de compra<input id="k-pc" inputmode="decimal" autocomplete="off" value="${p?.pc ? dec(p.pc) : ''}"></label><label>Ou total investido, em euros<input id="k-i" inputmode="decimal" autocomplete="off" value="${p?.inv ? campoEur(p.inv) : ''}"></label></div><p class="nota">Basta um dos dois, para saber o ganho e dar cor ao mapa. Com o total em euros, a conta inclui também a variação do câmbio.</p>`,
      guardar: async () => {
        const n = $('k-n').value.trim(), q = P.lerQuantidade($('k-qt').value), cor = $('k-c').value.trim(), cur = lerMoeda($('k-m').value), inv = valorOuZero('k-i'), pm = P.lerPreco($('k-pm').value), d = $('k-d').value, tf = $('k-lf').hidden ? '' : $('k-f').value.trim(), fx = tf && P.lerPreco(tf), tc = $('k-pc').value.trim(), pc = tc ? P.lerPreco(tc) : 0;
        if (!n) return 'Escreve o nome do título.'; if (!q) return 'Escreve a quantidade, por exemplo 12 ou 3,5.'; if (!cor) return 'Escreve a corretora.'; if (!pm) return 'Escreve o preço por unidade, por exemplo 104,25.'; if (!cur) return 'A moeda tem três letras, por exemplo EUR, USD ou GBP.'; if (!L.valida(d) || d > hoje()) return 'Escolhe uma data até hoje.'; if (tf && !fx) return 'O câmbio não é um número.'; if (inv === null) return MAU; if (pc === null) return 'O preço de compra não é um número.';
        // Se o preço mudou e a data não, é porque o valor é de hoje
        const pd = p && pm !== p.pm && d === p.pd ? hoje() : d, mud = [['inv', 'p', p?.id || novoId(), { n, q, cor, cur, pm, pd, inv, pc, cod: $('k-cod').value.trim().toUpperCase(), set: $('k-set').value.trim() }]]; if (fx && fx !== cambios()[P.moeda(cur)]?.p) mud.push(['inv', 'f', P.moeda(cur), { p: fx, d: hoje() }]);
        // Os dividendos acompanham o título quando muda de nome ou de corretora
        if (p && (n !== p.n || cor !== p.cor) && !posicoes().some(y => y.id !== p.id && y.n === p.n && y.cor === p.cor)) for (const x of divs()) if (x.n === p.n && x.cor === p.cor) mud.push(['inv', 'd', x.id, { n, cor }]);
        return gravar(mud, 'Título guardado.');
      },
    });
    let ultima = ''; const ver = () => {
      const cur = lerMoeda($('k-m').value), m = cur && P.moeda(cur), fora = !!m && m !== 'EUR'; $('k-lf').hidden = !fora; $('k-nf').textContent = `1 EUR em ${m || ''}`; if (m !== ultima) { ultima = m; $('k-f').value = fora && cambios()[m] ? dec(cambios()[m].p) : ''; }
      const q = P.lerQuantidade($('k-qt').value), pm = P.lerPreco($('k-pm').value), fx = P.lerPreco($('k-f').value), x = q && pm && cur && P.valor({ q, pm, cur }, fora && fx ? { [m]: { p: fx } } : {});
      $('k-ex').textContent = (cur === 'GBX' ? 'GBX são pence: 100 GBX = 1 GBP. ' : cur === 'GBP' ? 'Se a cotação de Londres vier em pence, usa GBX. ' : '') + (x && x.v !== null ? `Vale ${eur(x.v)}.` : '');
    };
    f.addEventListener('input', ver); ver(); $('k-n').focus();
  }

  // ---------- Grupos ----------
  function cartaoGrupos() {
    return `<section class="cartao" id="grupos"><div class="cab"><div><h2>Grupos</h2><p class="nota">Juntam categorias, para tendências e alertas. Escolhes o grupo ao editar cada categoria.</p></div><button type="button" data-novogrupo>Novo grupo</button></div><div>${grupos().map(g => `<div class="mov simples"><button type="button" data-grupo="${esc(g.id)}"><span class="d">${esc(g.nome)}</span><span></span><small>${esc(c.cats.filter(x => x.t === 'd' && x.gr === g.id).map(x => x.nome).join(', ') || 'Sem categorias')}</small></button></div>`).join('')}</div></section>`;
  }
  function abrirGrupo(g) {
    formulario({
      titulo: g ? 'Editar grupo' : 'Novo grupo', campos: `<label>Nome<input id="k-n" autocomplete="off" maxlength="40" value="${esc(g?.nome || '')}"></label>`,
      apagar: g && !g.fixo && { nome: 'Apagar', fazer: () => gravar([['grupos', 'g', g.id, null], ...c.cats.filter(x => x.gr === g.id).map(x => ['cats', 'c', x.id, { gr: '' }]), ...lista('alertas', 'a').filter(a => a.alvo === 'g:' + g.id).map(a => ['alertas', 'a', a.id, null])], 'Grupo apagado, com os alertas dele.') },
      guardar: async () => { const nome = $('k-n').value.trim(); if (!nome) return 'Dá um nome ao grupo.'; return gravar([['grupos', 'g', g?.id || novoId(), { nome }]], 'Grupo guardado.'); },
    }); $('k-n').focus();
  }

  // Eliminar uma categoria nunca apaga movimentos: passam para outra, ou ficam por categorizar
  function eliminarCat(k) {
    const ms = c.movs.filter(m => m.c === k.id), regras = lista('dic', 'r').filter(e => e.c === k.id), al = lista('alertas', 'a').filter(a => a.alvo === 'c:' + k.id), ss = c.subs.filter(x => x.c === k.id), dela = L.CATEGORIAS.some(x => x.id === k.id);
    const tem = [ms.length && plural(ms.length, 'movimento', 'movimentos'), regras.length && plural(regras.length, 'associação na Biblioteca', 'associações na Biblioteca')].filter(Boolean).join(' e '), perde = [k.l && 'o limite mensal', al.length && plural(al.length, 'alerta', 'alertas'), ss.length && plural(ss.length, 'subcategoria', 'subcategorias')].filter(Boolean).join(' e ');
    formulario({
      titulo: `Eliminar ${k.nome}?`, botao: 'Eliminar',
      campos: `${tem ? `<p>Tem ${tem}. Nenhum movimento é apagado.</p><label>Passar para<select id="k-c">${op(L.SEM, 'Por categorizar', '')}${c.cats.filter(x => x.t === k.t && x.id !== k.id && !x.o).map(x => op(x.id, x.nome, '')).join('')}</select></label>${regras.length ? '<p class="nota">Se escolheres "Por categorizar", as associações são apagadas.</p>' : ''}` : '<p>Não tem movimentos.</p>'}${perde ? `<p class="nota">Também se apaga ${perde} desta categoria.</p>` : ''}`,
      guardar: async () => {
        const para = $('k-c')?.value || L.SEM;
        return gravar([...ms.map(m => ['m' + m.d.slice(0, 7), 'movs', m.id, { c: para, sc: '' }]), ...regras.map(e => ['dic', 'r', e.id, para === L.SEM ? null : { c: para, sc: '' }]), ...ss.map(x => ['subs', 'z', x.id, null]), ...al.map(a => ['alertas', 'a', a.id, null]), ['cats', 'c', k.id, dela ? { x: 1, l: 0 } : null]], `${k.nome} eliminada.`);
      },
    });
  }

  const ano = () => String(anoObj);
  const CLIQUES = {
    saldo: abrirSaldo, novaconta: () => abrirConta(), conta: abrirConta, mudarconta: mudarExtrato, adiar: abrirAdiar, alerta: id => abrirAlerta(lista('alertas', 'a').find(a => a.id === id)), novoalerta: () => abrirAlerta(), para: h => c.irPara(h), tend: id => { vista.sel = id; desenhar(); $('tgraf').scrollIntoView({ block: 'nearest' }); },
    anoobj: n => { anoObj += +n; desenhar(); },
    orcanual: () => pedirValor('Orçamento anual', 'Quanto contas gastar num ano. Serve para alertas em percentagem do orçamento.', orcAnual(), v => gravar([['cats', 'c', '_total', { oa: v }]], 'Orçamento anual guardado.')),
    objmes: () => pedirObjetivo('Poupança mensal', 'Aplica-se a todos os meses. O rendimento são as entradas do mês, sem transferências entre as tuas contas.', obj('m'), o => { const r = P.metaMes(o, rm(), c.mes, agora()); return !r.rend ? `Ainda sem rendimento em ${nomeMes(c.mes)}.` : o.pc ? `Em ${nomeMes(c.mes)} dá ${r.est ? 'cerca de ' : ''}${eur(r.v)}.` : `Em ${nomeMes(c.mes)} é ${r.est ? 'cerca de ' : ''}${parteDe(r.v, r.rend)} do rendimento.`; }, (o, t) => gravar([['objs', 'o', 'm', o]], t)),
    objano: () => pedirObjetivo(`Poupança em ${ano()}`, 'A percentagem aplica-se ao rendimento de cada mês e o total do ano é a soma dos meses.', obj('a' + ano()), o => { const d = planoAno(o, anoObj); return !d.rend ? 'Ainda sem rendimento registado.' : o.pc ? `Dá cerca de ${eur(d.alvo)} em ${ano()}.` : `É cerca de ${parteDe(o.v, d.rend)} do rendimento de ${ano()}.`; }, (o, t) => gravar([['objs', 'o', 'a' + ano(), o]], t)),
    inv: id => abrirInv(posicoes().find(p => p.id === id)), novoinv: () => abrirInv(), precos: abrirPrecos, novodiv: () => abrirDiv(), div: id => { divAberto = true; abrirDiv(divs().find(x => x.id === id)); }, anodiv: n => { divAberto = !!$('listadiv')?.open; anoDiv += +n; desenhar(); }, grupo: id => abrirGrupo(grupos().find(g => g.id === id)), novogrupo: () => abrirGrupo(),
  };
  return {
    ecras: { objetivos, tendencias, investimentos }, depois() { obsMapa.disconnect(); if ($('mapa')) { desenharMapa(); obsMapa.observe($('mapa')); } }, saldos, cartaoContas, notaReceitas, mesDe, avisos, formulario, eliminarCat, cartaoGrupos, grupos,
    clique(d) { for (const k in CLIQUES) if (k in d) { CLIQUES[k](d[k]); return true; } return false; },
    mudar(e) {
      if (e.id === 'tp' || e.id === 'tn') { if (e.id === 'tp') { vista.por = e.value; vista.sel = ''; } else vista.n = +e.value; desenhar(); return true; }
      if (e.dataset.fixo) { const t = e.value.trim(), v = t ? L.lerValor(t) : null; if (t && v === null) { avisar(MAU); return true; } aplicar([['objs', 'o', 'a' + ano(), { fx: { [e.dataset.fixo]: v } }]], t ? 'Valor fixado. Redistribuí o resto.' : 'De volta à sugestão.'); return true; }
      return false;
    },
  };
};
