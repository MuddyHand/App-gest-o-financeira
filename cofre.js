/* Dados cifrados com a palavra-passe. Nunca há uma versão legível no disco.
   Uma chave aleatória cifra os dados (AES-256-GCM). Essa chave fica guardada no próprio ficheiro, cifrada à parte
   por cada forma de entrar: palavra-passe e código de recuperação (scrypt) e, se ativado, Windows Hello.
   Cada ficheiro .cofre abre-se sozinho, por isso uma cópia de segurança é só uma cópia do ficheiro. */
const fs = require('node:fs'), path = require('node:path'), c = require('node:crypto'), { promisify } = require('node:util');
const scrypt = promisify(c.scrypt), b64 = b => b.toString('base64'), de64 = t => Buffer.from(t, 'base64');
const CUSTO = { N: 2 ** 17, r: 8, p: 1 }, LETRAS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

function fechar(chave, dados, uso) {
  const iv = c.randomBytes(12), x = c.createCipheriv('aes-256-gcm', chave, iv); x.setAAD(Buffer.from(uso));
  const ct = Buffer.concat([x.update(dados), x.final()]); return { iv: b64(iv), ct: b64(Buffer.concat([ct, x.getAuthTag()])) };
}
function abrirCaixa(chave, { iv, ct }, uso) {
  const t = de64(ct), x = c.createDecipheriv('aes-256-gcm', chave, de64(iv), { authTagLength: 16 }); x.setAAD(Buffer.from(uso)); x.setAuthTag(t.subarray(-16));
  return Buffer.concat([x.update(t.subarray(0, -16)), x.final()]);
}
const derivar = (segredo, e) => scrypt(Buffer.from(segredo, 'utf8'), de64(e.sal), 32, { N: e.N, r: e.r, p: e.p, maxmem: 300 * 2 ** 20 });
const daSenha = s => String(s).normalize('NFKC');
const doCodigo = s => String(s).toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
const novoCodigo = () => Array.from({ length: 25 }, () => LETRAS[c.randomInt(32)]).join('').replace(/.{5}(?=.)/g, '$&-');
const daAssinatura = (ass, desafio) => Buffer.from(c.hkdfSync('sha256', ass, desafio, 'gestao-financeira hello', 32));
async function envelope(segredo, mestra, uso) { const e = { sal: b64(c.randomBytes(16)), ...CUSTO }; return { ...e, ...fechar(await derivar(segredo, e), mestra, uso) }; }
async function tirarChave(segredo, e, uso) {
  // Um ficheiro trocado não pode pedir contas mais pesadas do que as nossas
  if (e.N > CUSTO.N || e.r > CUSTO.r || e.p > CUSTO.p) throw new Error('formato');
  const k = await derivar(segredo, e); try { return abrirCaixa(k, e, uso); } catch { return null; }
}
const soma = j => { const { soma: _, ...r } = j; return c.createHash('sha256').update(JSON.stringify(r)).digest('hex'); };
// A soma distingue um ficheiro estragado de uma palavra-passe errada. A proteção contra alterações é a do AES-GCM.
function lerFormato(t) { const j = JSON.parse(t); if (j?.cofre !== 1 || !j.senha || !j.codigo || !j.dados || j.soma !== soma(j)) throw new Error('formato'); return j; }
const montar = (env, mestra, texto) => { const j = { cofre: 1, ...env, dados: fechar(mestra, Buffer.from(texto, 'utf8'), 'dados') }; return JSON.stringify({ ...j, soma: soma(j) }); };
const lerDados = (j, mestra) => abrirCaixa(mestra, j.dados, 'dados').toString('utf8');
const objeto = t => { const j = JSON.parse(t); if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('formato'); return t; };
const senhaFraca = s => [...daSenha(s)].length < 10 || new Set(daSenha(s)).size < 5;

function escrever(f, t) {
  const tmp = f + '.tmp', fd = fs.openSync(tmp, 'w');
  try { fs.writeFileSync(fd, t); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, f);
}
// Escreve zeros por cima antes de apagar. Num SSD isto não garante que nada se recupere com ferramentas próprias.
function destruir(f) {
  try { const fd = fs.openSync(f, 'r+'); try { fs.writeSync(fd, Buffer.alloc(fs.fstatSync(fd).size)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); } } catch { /* apagar na mesma */ }
  fs.rmSync(f);
}

function criarCofre(pasta, { versao = '', hello = null } = {}) {
  const em = n => path.join(pasta, n), f = em('dados.cofre'), ant = em('dados-anterior.cofre'), velho = em('dados.json'), velhoAnt = em('dados-anterior.json');
  let mestra = null, env = null;
  const ficheiros = re => fs.existsSync(pasta) ? fs.readdirSync(pasta).filter(n => re.test(n)) : [];
  const legiveis = () => ficheiros(/^dados.*\.json(\.tmp)?$/);
  const existe = () => fs.existsSync(f) || fs.existsSync(ant);
  const formato = p => { try { return lerFormato(fs.readFileSync(p, 'utf8')); } catch { return null; } };
  // O ficheiro em uso; se estiver estragado, a versão anterior
  function atual() { const j = formato(f); if (j) return { j, de: f }; const a = formato(ant); if (a) return { j: a, de: ant }; throw new Error('estragado'); }
  const envDe = ({ senha, codigo, hello }) => ({ senha, codigo, ...(hello ? { hello } : {}) });
  function lerVelho() {
    if (!fs.existsSync(velho) && !fs.existsSync(velhoAnt)) return '{}';
    try { return objeto(fs.readFileSync(velho, 'utf8')); } catch { return objeto(fs.readFileSync(velhoAnt, 'utf8')); }
  }
  /* Passa para cifrado tudo o que as versões até à 1.4 deixaram legível, e só depois apaga.
     Corre em cada entrada, para acabar o trabalho se a app tiver fechado a meio. */
  function limparLegiveis(dados) {
    for (const n of legiveis()) try {
      const t = fs.readFileSync(em(n), 'utf8');
      if (!n.endsWith('.tmp') && t !== dados) {
        let alvo = n.replace(/\.json$/, '.cofre'); if (fs.existsSync(em(alvo)) || alvo === 'dados.cofre') alvo = `dados-antigos-${Date.now()}-${c.randomInt(1e6)}.cofre`;
        escrever(em(alvo), montar(env, mestra, t)); if (lerDados(formato(em(alvo)), mestra) !== t) throw new Error('verificação');
      }
      destruir(em(n));
    } catch (e) { console.error('Ficheiro antigo por cifrar', e.code || e.message); }
    return legiveis().length;
  }
  function entrar(chave, { j, de }) {
    let dados;
    try { dados = objeto(lerDados(j, chave)); } catch (e) {
      if (de === ant) throw e;
      const a = formato(ant); if (!a) throw e; dados = objeto(lerDados(a, chave)); de = ant; j = a;
    }
    if (de === ant) { if (fs.existsSync(f)) fs.renameSync(f, em(`dados-danificado-${Date.now()}.cofre`)); fs.copyFileSync(ant, f); }
    mestra = chave; env = envDe(j);
    try { const v = em(`dados-antes-da-${versao}.cofre`); if (versao && !fs.existsSync(v)) fs.copyFileSync(f, v); } catch { /* a cópia é uma segurança extra */ }
    return { ok: true, porCifrar: limparLegiveis(dados) };
  }
  // Chave, código e envelopes novos: quem souber a palavra-passe antiga não abre o que for gravado daqui em diante
  async function renovar(senha, dados) {
    if (senhaFraca(senha)) return { erro: 'fraca' };
    const chave = c.randomBytes(32), codigo = novoCodigo();
    const [s, r] = [await envelope(daSenha(senha), chave, 'senha'), await envelope(doCodigo(codigo), chave, 'codigo')];
    const novo = { senha: s, codigo: r }, texto = dados(), antiga = mestra, t = montar(novo, chave, texto);
    fs.mkdirSync(pasta, { recursive: true }); escrever(f, t);
    if (lerDados(lerFormato(fs.readFileSync(f, 'utf8')), chave) !== texto) throw new Error('verificação');
    try { escrever(ant, t); } catch { fs.rmSync(ant, { force: true }); } // nunca deixar a versão anterior com a palavra-passe antiga
    if (antiga) {
      for (const n of ficheiros(/^dados-.*\.cofre$/)) if (em(n) !== ant) try { const j = formato(em(n)); if (j) escrever(em(n), montar(novo, chave, lerDados(j, antiga))); } catch { /* de outra palavra-passe: fica como está */ }
      if (env?.hello) hello?.apagar(env.hello.nome).catch(() => {});
      antiga.fill(0);
    }
    mestra = chave; env = novo;
    return { ok: true, codigo, porCifrar: limparLegiveis(texto) };
  }
  const aberto = () => { if (!mestra) throw new Error('bloqueado'); };
  const ler = () => { aberto(); return objeto(lerDados(lerFormato(fs.readFileSync(f, 'utf8')), mestra)); };
  const comSenha = async (j, s) => await tirarChave(daSenha(s), j.senha, 'senha') || (doCodigo(s).length === 25 ? await tirarChave(doCodigo(s), j.codigo, 'codigo') : null);
  const regravar = () => { const t = montar(env, mestra, ler()); escrever(f, t); escrever(ant, t); };
  return {
    estado() {
      if (mestra) return { fase: 'aberto', hello: !!env.hello };
      if (existe()) { try { return { fase: 'fechado', hello: !!atual().j.hello }; } catch { return { fase: 'estragado' }; } }
      try { return { fase: 'criar', antigos: lerVelho() !== '{}' }; } catch { return { fase: 'estragado' }; }
    },
    criar: async senha => { if (existe()) throw new Error('já existe'); return renovar(senha, () => { if (existe()) throw new Error('já existe'); return lerVelho(); }); },
    async abrir(senha) { const a = atual(), k = await tirarChave(daSenha(senha), a.j.senha, 'senha'); return k ? entrar(k, a) : { erro: 'errada' }; },
    async recuperar(codigo, nova) {
      if (senhaFraca(nova)) return { erro: 'fraca' };
      const a = atual(), k = await tirarChave(doCodigo(codigo), a.j.codigo, 'codigo'); if (!k) return { erro: 'errada' };
      entrar(k, a); return renovar(nova, ler);
    },
    async mudar(senha, nova) {
      aberto(); if (senhaFraca(nova)) return { erro: 'fraca' };
      const k = await tirarChave(daSenha(senha), env.senha, 'senha'); aberto(); return k ? renovar(nova, ler) : { erro: 'errada' };
    },
    ler,
    gravar(t) {
      aberto(); objeto(t); const novo = montar(env, mestra, t);
      if (formato(f)) fs.copyFileSync(f, ant);
      escrever(f, novo);
    },
    copia() { const { hello: _, ...e } = env || {}; return montar(e, mestra, ler()); },
    // Cópia de segurança: abre-se com a chave de agora ou, se for de outra altura, com a palavra-passe ou o código de então
    async abrirCopia(t, senha) {
      aberto(); let j; try { j = lerFormato(t); } catch { return { erro: 'formato' }; }
      try { return { docs: objeto(lerDados(j, mestra)) }; } catch { /* outra chave */ }
      if (!senha) return { erro: 'senha' };
      const k = await comSenha(j, senha); return k ? { docs: objeto(lerDados(j, k)) } : { erro: 'errada' };
    },
    bloquear() { mestra?.fill(0); mestra = null; env = null; },

    // ---------- Windows Hello: a chave vem da assinatura que só o Windows faz, depois de confirmar quem é ----------
    async helloVer() { return !!hello && await hello.ver().catch(() => false); },
    async helloAtivar() {
      aberto(); if (!hello) return { erro: 'sem' };
      const minha = mestra, nome = 'GestaoFinanceira-' + c.randomBytes(8).toString('hex'), desafio = c.randomBytes(32);
      const r = await hello.criar(nome, desafio); if (!r.ass) return { erro: r.erro || 'falhou' };
      // Só serve se a assinatura for sempre igual para o mesmo desafio, como é em RSA PKCS#1 v1.5
      let serve = false; try { serve = c.verify('sha256', desafio, { key: c.createPublicKey({ key: r.pub, format: 'der', type: 'spki' }), padding: c.constants.RSA_PKCS1_PADDING }, r.ass); } catch { /* outro tipo de chave */ }
      if (!serve || mestra !== minha) { hello.apagar(nome).catch(() => {}); return { erro: 'falhou' }; }
      env = { ...env, hello: { nome, desafio: b64(desafio), ...fechar(daAssinatura(r.ass, desafio), mestra, 'hello') } }; regravar(); return { ok: true };
    },
    async helloDesativar() { aberto(); const h = env.hello; if (!h) return { ok: true }; env = { senha: env.senha, codigo: env.codigo }; regravar(); await hello?.apagar(h.nome).catch(() => {}); return { ok: true }; },
    async helloAbrir() {
      const a = atual(), h = a.j.hello; if (!h || !hello) return { erro: 'sem' };
      const r = await hello.assinar(h.nome, de64(h.desafio)); if (!r.ass) return { erro: r.erro || 'falhou' };
      let k; try { k = abrirCaixa(daAssinatura(r.ass, de64(h.desafio)), h, 'hello'); } catch { return { erro: 'falhou' }; }
      return entrar(k, a);
    },
  };
}
module.exports = { criarCofre };
