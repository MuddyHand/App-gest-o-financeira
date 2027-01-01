// Leitura e gravação do ficheiro de dados, sem nunca o deixar a meio.
const fs = require('node:fs'), path = require('node:path');
function criarDisco(pasta) {
  const f = path.join(pasta, 'dados.json'), ant = path.join(pasta, 'dados-anterior.json');
  const tentar = p => { const t = fs.readFileSync(p, 'utf8'); const j = JSON.parse(t); if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('formato'); return t; };
  return {
    // Cópia dos dados como estavam antes de cada versão nova da app
    antesDaVersao(v) {
      const c = path.join(pasta, `dados-antes-da-${v}.json`);
      if (fs.existsSync(f) && !fs.existsSync(c)) fs.copyFileSync(f, c);
    },
    ler() {
      if (!fs.existsSync(f) && !fs.existsSync(ant)) return '{}';
      try { return tentar(f); } catch {
        // Ficheiro estragado ou em falta: usa a versão anterior e guarda o estragado para análise
        const t = tentar(ant);
        if (fs.existsSync(f)) fs.renameSync(f, path.join(pasta, `dados-danificado-${Date.now()}.json`));
        fs.copyFileSync(ant, f); return t;
      }
    },
    gravar(t) {
      JSON.parse(t); fs.mkdirSync(pasta, { recursive: true });
      const tmp = f + '.tmp', fd = fs.openSync(tmp, 'w');
      try { fs.writeSync(fd, t); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      if (fs.existsSync(f)) fs.copyFileSync(f, ant);
      fs.renameSync(tmp, f);
    },
  };
}
module.exports = { criarDisco };
