/* Onde ficam os dados: num ficheiro deste computador (app) ou, ao desenvolver num navegador, no localStorage.
   Documentos: "mAAAA-MM" {movs:{id:mov|null}}, "cats" {c:{id:cat}}, "imports" {i:{id:imp|null}},
   "dic" {r:{id:associação|null}}. */
(() => {
  const CHAVE = 'gestao-financeira-v1', disco = globalThis.disco;
  const juntar = (a, b) => { const r = { ...a }; for (const k in b) { if (b[k] === null) delete r[k]; else r[k] = typeof b[k] === 'object' && r[k] && typeof r[k] === 'object' ? juntar(r[k], b[k]) : b[k]; } return r; };
  function criar(modo, docs, aoMudar, guardar) {
    let fila = Promise.resolve();
    return { modo, escrever: p => {
      const t = fila.then(async () => {
        const novo = { ...docs }; for (const id in p) novo[id] = juntar(novo[id] || {}, p[id]);
        await guardar?.(JSON.stringify(novo)); docs = novo; aoMudar(docs);
      });
      fila = t.catch(() => {}); return t;
    } };
  }
  async function abrir(aoMudar) {
    const docs = JSON.parse(disco ? await disco.ler() : localStorage.getItem(CHAVE) || '{}');
    const a = criar('local', docs, aoMudar, t => disco ? disco.gravar(t) : localStorage.setItem(CHAVE, t));
    aoMudar(docs); return a;
  }
  function abrirExemplo(docs, aoMudar) { aoMudar(docs); return criar('exemplo', docs, aoMudar); }
  globalThis.Armazem = { abrir, abrirExemplo };
})();
