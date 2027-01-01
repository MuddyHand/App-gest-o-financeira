// Regras de negócio, sem interface: valores, datas, categorias, repetidos e totais.
// Valores sempre em cêntimos inteiros.
(() => {
  const CATEGORIAS = [
    ['super', 'd', 'Supermercado'], ['casa', 'd', 'Casa e contas'], ['transp', 'd', 'Transportes'],
    ['rest', 'd', 'Restaurantes e cafés'], ['saude', 'd', 'Saúde'], ['compras', 'd', 'Compras'],
    ['lazer', 'd', 'Lazer e subscrições'], ['educ', 'd', 'Educação'], ['banco', 'd', 'Banco e impostos'],
    ['creditos', 'd', 'Créditos e seguros'], ['levant', 'd', 'Levantamentos'], ['visa', 'd', 'Cartão Visa'], ['outd', 'd', 'Outras despesas'],
    ['sal', 'r', 'Salário'], ['reemb', 'r', 'Reembolsos'], ['juros', 'r', 'Juros e rendimentos'], ['outr', 'r', 'Outras receitas'],
  ].map(([id, t, nome]) => ({ id, t, nome }));
  // Categorias que servem para os dois lados
  const SEM = 'x', PROPRIAS = 'proprias', CARTAO = 'cartao';
  // Não são despesa nem receita: transferências entre contas próprias e pagamentos do cartão já desmembrados nas compras
  const neutra = c => c === PROPRIAS || c === CARTAO;
  const ESPECIAIS = [{ id: SEM, t: '', nome: 'Por categorizar' }, { id: PROPRIAS, t: '', nome: 'Entre contas próprias' }, { id: CARTAO, t: '', nome: 'Pagamento do cartão' }];

  /* O pagamento mensal do cartão de crédito, numa linha só. Só quando o texto não diz mais nada: com o nome de uma loja, é uma compra. */
  const pagaCartao = s => { const p = s.replace(/[^A-Z]+/g, ' ').trim(); return /^((PAG|PAGTO|PAGAMENTO|PAGAMENTOS|LIQUIDACAO|COBRANCA|DEB|DEBITO|DIRETO|DIRECTO|EXTRATO|EXTRACTO|SALDO|DE|DO|DA|N|X+|CARTAO|CARTOES|CRED|CREDITO|VISA|MASTERCARD|CLASSIC|GOLD|PREMIER|MONTEPIO|CGD|BCP)( |$))+$/.test(p) && /VISA|MASTERCARD|CARTA?O\w* (DE )?CRED|(PAG|LIQUIDACAO|COBRANCA|EXTRA).* CART/.test(p); };
  // A categoria "Cartão Visa" que o utilizador já tenha criado serve no lugar da da app
  const eVisa = nome => /^((CARTAO|CARTOES)( DE CREDITO)? )?VISA$/.test(nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim());

  // Ordem importa: a primeira regra que acerta ganha
  const REGRAS_D = [
    ['visa', { test: pagaCartao }],
    ['rest', /UBER ?\*? ?EATS|GLOVO|BOLT ?FOOD|MC ?DONALD|BURGER|KFC|PIZZ|RESTAURANTE|\bCAFE|PASTELARIA|PADARIA|CERVEJARIA|STARBUCKS|TASCA|SUSHI/],
    ['super', /CONTINENTE|MODELO|PINGO DOCE|\bLIDL|\bALDI\b|AUCHAN|MERCADONA|INTERMARCHE|MINIPRECO|SUPERMERCADO|\bSPAR\b|\bMEU SUPER|TALHO|FRUTARIA/],
    ['saude', /FARMACIA|HOSPITAL|CLINICA|\bCUF\b|LUZ SAUDE|LUSIADAS|WELLS|DENTAL|DENTARIA|OPTICA|LABORATORIO/],
    ['creditos', /SEGURO|FIDELIDADE|TRANQUILIDADE|ALLIANZ|GENERALI|OCIDENTAL|PRESTACAO|EMPRESTIMO|CREDITO HAB|COFIDIS|CETELEM|\bMGEN\b/],
    ['casa', /\bRENDA\b|CONDOMINIO|\bEDP\b|ENDESA|GOLDENERGY|IBERDROLA|\bGALP (POWER|ENERGIA)|\bAGUAS?\b|\bEPAL\b|\bSMAS\b|\bNOS\b(?! ALIVE)|\bMEO\b|VODAFONE|\bNOWO\b|\bDIGI\b|LEROY|IKEA/],
    ['transp', /\bGALP|REPSOL|\bBP\b|\bPRIO\b|CEPSA|COMBUST|\bUBER\b|\bBOLT\b|VIA ?VERDE|\bCP\b|COMBOIOS|METRO\b|CARRIS|\bSTCP\b|NAVEGANTE|ANDANTE|\bEMEL\b|ESTACION|PARQUE|PORTAGE|BRISA|FERTAGUS/],
    ['lazer', /NETFLIX|SPOTIFY|DISNEY|\bHBO|YOUTUBE|PLAYSTATION|STEAM|CINEMA|GINASIO|FITNESS|HOTEL|BOOKING|AIRBNB|RYANAIR|EASYJET|\bTAP\b|TICKETLINE|PRIME VIDEO|APPLE COM|GOOGLE/],
    ['educ', /ESCOLA|UNIVERSIDADE|PROPINA|COLEGIO|CRECHE|BERTRAND|LIVRARIA|UDEMY/],
    ['compras', /WORTEN|\bFNAC|ZARA|PRIMARK|\bH ?& ?M\b|DECATHLON|SPORT ZONE|AMAZON|TEMU|SHEIN|ALIEXPRESS|PAYPAL|CORTE INGLES|RADIO POPULAR|\bCTT\b/],
    ['banco', /COMISSAO|COM\. |MANUTENCAO|IMPOSTO|IMP\.? ?(DE )?SELO|I\.?S\.? |\bIVA\b|I\.V\.A|\bIMI\b|\bIUC\b|\bIRS\b|AUTORIDADE TRIB|PAG(AMENTO)?\.? ?(AO )?ESTADO|ANUIDADE|DESPESAS/],
    ['levant', /LEVANTAMENTO|\bLEV\b|\bATM\b/],
  ];
  const REGRAS_R = [
    ['sal', /ORDENADO|SALARIO|VENCIMENTO|REMUNERACAO|\bPENSAO/],
    ['reemb', /REEMBOLSO|DEVOLUCAO|ESTORNO|\bIRS\b/],
    ['juros', /JUROS|DIVIDENDO|RENDIMENTO/],
  ];

  const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  // Mesmo comerciante em dias diferentes dá a mesma chave: fora números, datas e pontuação
  // Se só sobrar o género ("TRF. 0000351"), mantém o número: senão todas as transferências seriam iguais
  const GENERICAS = /\b(TRF|TRANSF|TRANSFERENCIA|TR|MB|MBWAY|WAY|PAGAMENTO|PAG|PAGTO|COMPRA|COMPRAS|DEB|DEBITO|CRED|CREDITO|DIRETO|DIRECTO|DD|SEPA|IMEDIATA|CONTA|CARTAO|SERV|SERVICOS|ENTIDADE|REF|REFERENCIA|DE|DO|DA|PARA|P|A|O)\b/g;
  const chave = s => {
    const k = norm(s).split(/\s+/).filter(w => !/\d/.test(w)).join(' ').replace(/[^A-Z&]+/g, ' ').trim();
    return k.replace(GENERICAS, '').trim() ? k : norm(s).replace(/\s+/g, ' ').trim();
  };

  function lerValor(txt) {
    let s = String(txt).replace(/[€\s\u00a0]/g, '');
    if (!/^\d[\d.,]*$/.test(s)) return null;
    const v = s.lastIndexOf(','), p = s.lastIndexOf('.');
    let dec = Math.max(v, p);
    // "1.234" são milhares; "12.5" e "12,50" são decimais
    if (dec >= 0 && s.length - dec - 1 === 3 && (s[dec] === '.' || s.split(',').length > 2)) dec = -1;
    const int = (dec < 0 ? s : s.slice(0, dec)).replace(/[.,]/g, ''), frac = dec < 0 ? '' : s.slice(dec + 1);
    if (frac.length > 2) return null;
    const n = Number(int || 0) * 100 + Number(frac.padEnd(2, '0') || 0);
    return Number.isSafeInteger(n) ? n : null;
  }

  const p2 = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const diaNum = s => { const [a, m, d] = s.split('-').map(Number); return Date.UTC(a, m - 1, d) / 864e5; };
  const valida = s => /^\d{4}-\d\d-\d\d$/.test(s) && new Date(diaNum(s) * 864e5).toISOString().slice(0, 10) === s;
  const somaMes = (ym, n) => { const [a, m] = ym.split('-').map(Number); return iso(new Date(a, m - 1 + n, 1)).slice(0, 7); };

  // A mesma pessoa pode receber ou enviar dinheiro por motivos diferentes: uma transferência não se adivinha pela anterior
  const transferencia = s => /\b(TRF|TRANSF\w*|MB ?WAY|MBWAY)\b/.test(norm(s));

  /* Biblioteca: [{id, t, k, n, c, x, s}]. k é a chave do texto do banco; com x, basta o texto conter k.
     s diz que o utilizador escolheu aplicá-la sempre; sem isso (nem x), não se usa em transferências.
     O que está na biblioteca vale mais do que as regras da app. Devolve {c, n, e}: categoria, descrição e associação usada. */
  // fora: categorias eliminadas, que as regras da app deixam de usar
  // visa: a categoria a usar nos pagamentos do cartão
  function criarAdivinho(dic, fora = new Set(), visa = 'visa') {
    const exatas = new Map(dic.map(e => [e.t + e.k, e]));
    const contem = dic.filter(e => e.x).sort((a, b) => b.k.length - a.k.length);
    return (desc, t) => {
      const k = chave(desc); if (!k) return { c: SEM, n: '', e: '' };
      const e = exatas.get(t + k) || contem.find(e => e.t === t && ` ${k} `.includes(` ${e.k} `));
      if (e && transferencia(desc) && !e.s && !e.x) return { c: SEM, n: '', e: '' };
      if (e) return { c: e.c, n: e.n, e: e.id, ...(e.sc ? { sc: e.sc } : {}) };
      const s = norm(desc);
      const c = (t === 'd' ? REGRAS_D : REGRAS_R).find(([, r]) => r.test(s))?.[0] ?? SEM; return { c: c === 'visa' && visa !== 'visa' ? visa : fora.has(c) ? SEM : c, n: '', e: '' };
    };
  }

  // Contas sempre disponíveis nos movimentos escritos à mão
  const CONTAS = ['CGD', 'Banco Montepio', 'Millennium bcp', 'ActivoBank', 'Dinheiro'], conta = m => m.b || m.ct || '';
  // O mesmo banco escrito de outra maneira (Activo Bank, ActivoBank, Ativobank) é a mesma conta: fica o nome já em uso
  const chaveConta = s => norm(s).replace(/[^A-Z0-9]/g, '').replace('ACTIVO', 'ATIVO');
  const mesmaConta = (nome, emUso) => emUso.find(x => chaveConta(x) === chaveConta(nome)) || nome;
  /* Cruza as linhas de um extrato com o que já existe.
     Um extrato lista o dia completo, por isso basta contar: se já há N movimentos do mesmo banco,
     dia e valor, só entram os que passarem de N. Os escritos à mão (sem b) ligam-se até 3 dias, se não
     forem de outra conta (ct). Entre iguais, ganha o que diz esta conta. */
  function cruzar(linhas, existentes, banco) {
    const porChave = new Map(), manuais = existentes.filter(m => !m.b && !m.pm && (!m.ct || m.ct === banco || (banco === 'Outro banco' && !CONTAS.includes(m.ct))));
    for (const m of existentes) if (m.b === banco) {
      const k = m.od + m.t + m.v; porChave.set(k, [...(porChave.get(k) || []), m]);
    }
    const novas = [], repetidas = [], ligadas = [], pend = [];
    // Primeiro as que batem certo também na descrição, para entrar a linha certa quando sobra uma
    for (const l of linhas) {
      const l2 = porChave.get(l.d + l.t + l.v), i = l2 ? l2.findIndex(m => chave(m.o) === chave(l.n)) : -1;
      if (i >= 0) { l2.splice(i, 1); repetidas.push(l); } else pend.push(l);
    }
    for (const l of pend) {
      const l2 = porChave.get(l.d + l.t + l.v);
      if (l2?.length) { l2.shift(); repetidas.push(l); continue; }
      let melhor = -1, dist = 4;
      manuais.forEach((m, i) => {
        const x = Math.abs(diaNum(m.d) - diaNum(l.d)) + (m.ct ? 0 : 0.5);
        if (m.t === l.t && m.v === l.v && x < dist) { melhor = i; dist = x; }
      });
      if (melhor >= 0) ligadas.push({ linha: l, mov: manuais.splice(melhor, 1)[0] });
      else novas.push(l);
    }
    return { novas, repetidas, ligadas };
  }

  /* Uma transferência entre contas próprias são dois movimentos, a saída e a entrada, ligados por par (o id do outro).
     Ligam-se sozinhas as que vêm dos extratos de dois bancos, com o mesmo valor e até 3 dias de diferença, quando só há uma
     possibilidade. Havendo mais, ninguém adivinha: o utilizador escolhe. Devolve [[id da saída, id da entrada]]. */
  const perto = (a, b) => Math.abs(diaNum(a.d) - diaNum(b.d)) <= 3;
  function acharPares(movs) {
    const trf = movs.filter(m => m.b && !m.par && (m.c === PROPRIAS || (m.a === 1 && /\bTRF|TRANSF|POUPANCA|A PRAZO|MOBILIZACAO|CONSTITUICAO/.test(norm(m.o)))));
    const sai = trf.filter(m => m.t === 'd'), ent = trf.filter(m => m.t === 'r'), serve = (s, e) => s.v === e.v && s.b !== e.b && perto(s, e), r = [];
    for (const s of sai) { const c = ent.filter(e => serve(s, e)); if (c.length === 1 && sai.filter(x => serve(x, c[0])).length === 1) r.push([s.id, c[0].id]); }
    return r;
  }
  // Movimentos de extratos que podem ser o lado t (saída ou entrada) de uma transferência: {t, v, d, conta}
  const candidatos = (movs, x, fora) => movs.filter(m => m.b && m.b === x.conta && !m.par && m.id !== fora && m.t === x.t && m.v === x.v && valida(x.d) && perto(m, x));
  // Total entre contas próprias: cada transferência conta uma vez, mesmo com os dois lados à vista
  function entreContas(movs) { const ids = new Set(movs.filter(m => m.t === 'd').map(m => m.id)); return movs.reduce((a, m) => a + (m.c === PROPRIAS && !(m.t === 'r' && ids.has(m.par)) ? m.v : 0), 0); }

  /* Extrato do cartão face ao pagamento que saiu da conta. Conforme o banco, as compras vêm com ou sem sinal: fica o sentido em
     que o total bate certo ou, sem isso, o que tem mais compras. O pagamento do mês anterior não é compra, e um movimento que já
     está noutro pagamento (ja) não entra duas vezes: ficam por incluir. Devolve as linhas com fica: true ou false. */
  const PAGAMENTO = /\bPAG(AMENTO|TO)?S?\b.*(CARTAO|CONTA|EXTRATO|ANTERIOR|RECEBID|DEBITO DIRETO|DEBITO DIRECTO)|^PAG(AMENTOS?|TO|AM)?\b(?!.*(REEMBOLSO|DEVOLUC))|PAGAMENTO EFETUADO|COBRANCA (AUTOMATICA|DO EXTRATO)|LIQUIDACAO (DO )?(CARTAO|EXTRATO|SALDO)/;
  const somaCartao = ls => ls.reduce((a, l) => a + (l.fica ? l.t === 'd' ? l.v : -l.v : 0), 0);
  function prepararCartao(linhas, valorPago, ja = []) {
    const usados = new Map(); for (const m of ja) { const k = m.od + m.t + m.v + chave(m.o); usados.set(k, (usados.get(k) || 0) + 1); }
    const tenta = troca => { const u = new Map(usados); return linhas.map(l => {
      const t = troca ? l.t === 'd' ? 'r' : 'd' : l.t, k = l.d + t + l.v + chave(l.n), rep = (u.get(k) || 0) > 0; if (rep) u.set(k, u.get(k) - 1);
      return { ...l, t, rep, fica: !rep && !(t === 'r' && PAGAMENTO.test(norm(l.n))) };
    }); };
    // Se sobrar um só crédito que explique a diferença, é esse o pagamento do mês anterior, com outro nome
    const a = tenta(false), b = tenta(true); for (const x of [a, b]) { const dif = valorPago - somaCartao(x), c = x.filter(l => l.fica && l.t === 'r' && l.v === dif); if (c.length === 1) c[0].fica = false; }
    const n = x => x.filter(l => l.t === 'd').length;
    return somaCartao(a) === valorPago ? a : somaCartao(b) === valorPago ? b : n(b) > n(a) ? b : a;
  }

  /* Número da conta num extrato (IBAN ou "Conta n.º"), só para saber a que conta pertence. Com mais do que um, não adivinha. */
  function numeroConta(linhas) {
    const t = linhas.map(norm), unico = v => { const x = [...new Set(v.map(s => s.replace(/\D/g, '').replace(/^0+/, '')))].filter(s => s.length >= 7); return x.length === 1 ? x[0] : ''; };
    const ib = t.flatMap(s => [...s.matchAll(/PT ?50((?:[ .]*\d){21})(?!\d)/g)].map(m => m[1])); if (ib.length) return unico(ib);
    return unico(t.flatMap(s => [...s.matchAll(/\bCONTA\b(?: (?:N\.? ?[\u00ba\u00b0O]?\.?|NUMERO|D\.?O\.?|A ORDEM|ORDEM|A PRAZO|POUPANCA|DE DEPOSITOS?))*\s*[:.]?\s*(\d(?:[ .\/-]?\d){6,24})/g)].map(m => m[1]).filter(x => !/^(\d{4}[-\/.]\d{2}[-\/.]\d{2}|\d{2}[-\/.]\d{2}[-\/.]\d{4})/.test(x))));
  }
  // O IBAN contém o número da conta: os dois são a mesma conta
  const mesmoNumero = (a, b) => !!a && !!b && (a.includes(b) || b.includes(a));
  const outraConta = linhas => linhas.some(l => /POUPANCA|DEPOSITOS? A PRAZO|CONTA A PRAZO/.test(norm(l)));

  // incluirProprias: só quando o utilizador filtra mesmo por essa categoria
  function totais(movs, incluirProprias) {
    const r = { rec: 0, des: 0, cats: {}, catsR: {} };
    for (const m of movs) {
      if (neutra(m.c) && !incluirProprias) continue;
      if (m.t === 'r') { r.rec += m.v; r.catsR[m.c] = (r.catsR[m.c] || 0) + m.v; } else { r.des += m.v; r.cats[m.c] = (r.cats[m.c] || 0) + m.v; }
    }
    return r;
  }

  // Colunas do gráfico para um intervalo: meses, ou anos quando são muitos
  function intervalos(de, ate) {
    const a = de.slice(0, 7), b = ate.slice(0, 7), r = [];
    for (let m = a; m <= b && r.length <= 24; m = somaMes(m, 1)) r.push(m);
    if (r.length <= 24) return r;
    return Array.from({ length: +b.slice(0, 4) - +a.slice(0, 4) + 1 }, (_, i) => String(+a.slice(0, 4) + i));
  }
  // Soma acumulada dia a dia. sinal(m) diz quanto conta cada movimento.
  function acumulado(movs, sinal) {
    const dias = new Map(); for (const m of movs) dias.set(m.d, (dias.get(m.d) || 0) + sinal(m));
    let s = 0; return [...dias].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([d, v]) => ({ d, v: s += v }));
  }

  const csvCampo = s => { s = String(s ?? ''); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const paraCsv = (movs, nomeCat, nomeSub = () => '') => '\ufeff' + ['Data;Tipo;Valor;Categoria;Descrição;Conta;Subcategoria',
    ...movs.map(m => [m.d, m.t === 'r' ? 'Receita' : 'Despesa', (m.t === 'd' ? '-' : '') + (m.v / 100).toFixed(2).replace('.', ','),
      ...[nomeCat(m.c), m.n, conta(m), nomeSub(m)].map(csvCampo)].join(';'))].join('\r\n');

  globalThis.Logica = { CATEGORIAS, ESPECIAIS, SEM, PROPRIAS, CARTAO, eVisa, neutra, numeroConta, mesmoNumero, outraConta, prepararCartao, somaCartao, norm, chave, lerValor, transferencia, iso, diaNum, valida, somaMes, CONTAS, conta, mesmaConta, criarAdivinho, cruzar, acharPares, candidatos, entreContas, totais, intervalos, acumulado, paraCsv };
})();
