/**
 * Monta o App.html EFETIVO — o que o navegador realmente recebe.
 *
 * O App foi dividido em partes (App_css, App_js_*) que o servidor junta com
 * `include()`. A casca sozinha tem 89 linhas e NENHUMA chamada ao servidor:
 * uma regra estática que a lesse passaria dizendo "todos os callbacks
 * resolvem" sem conferir nada — foi exatamente o que escondeu seis funções
 * ausentes de paletes. Zero FALHA parecendo aprovação é o pior desfecho que
 * uma suíte pode ter.
 *
 * Aqui a montagem é feita na hora, a partir dos arquivos no disco: não há
 * artefato gerado para ficar velho sem ninguém notar.
 */
const fs = require('fs');
const path = require('path');

function montar(dir) {
  dir = dir || __dirname;
  const casca = fs.readFileSync(path.join(dir, 'App.html'), 'utf8');
  const faltando = [];
  const efetivo = casca.replace(/<\?!=\s*include\('([^']+)'\)\s*\?>/g, function (m, nome) {
    const p = path.join(dir, nome + '.html');
    if (!fs.existsSync(p)) { faltando.push(nome); return m; }
    return fs.readFileSync(p, 'utf8');
  });
  // include apontando para arquivo que não existe derruba a página inteira no
  // Apps Script. Falhar aqui, alto, é melhor que montar um App pela metade.
  if (faltando.length) {
    throw new Error('include() sem arquivo: ' + faltando.join(', '));
  }
  return efetivo;
}

/** As partes que NÃO são incluídas por ninguém — código morto que não carrega. */
function partesOrfas(dir) {
  dir = dir || __dirname;
  const casca = fs.readFileSync(path.join(dir, 'App.html'), 'utf8');
  const incluidas = (casca.match(/include\('([^']+)'\)/g) || [])
    .map(function (s) { return s.replace(/include\('|'\)/g, ''); });
  return fs.readdirSync(dir)
    .filter(function (f) { return /^app_(css|js_)/i.test(f) && f.endsWith('.html'); })
    .map(function (f) { return f.replace(/\.html$/, ''); })
    .filter(function (n) { return incluidas.indexOf(n) === -1; });
}

module.exports = montar;
module.exports.montar = montar;
module.exports.partesOrfas = partesOrfas;
