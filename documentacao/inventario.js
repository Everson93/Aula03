/**
 * Gera INVENTARIO.md a partir do código. Rode depois de mexer no Codigo.gs:
 *
 *     node inventario.js > INVENTARIO.md
 *
 * Documentação escrita à mão envelhece em silêncio — e inventário errado é
 * pior que inventário nenhum, porque quem revisa confia nele. Este sai do
 * fonte, então ou está certo ou não roda.
 */
const fs = require('fs');

const gs = fs.readFileSync('Codigo.gs', 'utf8');
const linhas = gs.split('\n');

function funcoes() {
  const achadas = [];
  linhas.forEach(function (l, i) {
    const m = /^function ([A-Za-z0-9_]+)\(([^)]*)\)/.exec(l);
    if (m) achadas.push({ nome: m[1], args: m[2], linha: i + 1 });
  });
  achadas.forEach(function (f, i) {
    f.tamanho = (i + 1 < achadas.length ? achadas[i + 1].linha : linhas.length) - f.linha;
  });
  return achadas;
}

/** O comentário /** … *​/ imediatamente acima da função, em uma linha. */
function docDe(linha) {
  let i = linha - 2;
  while (i >= 0 && linhas[i].trim() === '') i--;
  if (i < 0 || !linhas[i].trim().endsWith('*/')) return '';
  const fim = i;
  while (i >= 0 && !linhas[i].trim().startsWith('/**')) i--;
  if (i < 0) return '';
  return linhas.slice(i + 1, fim)
    .map(function (l) { return l.replace(/^\s*\*\s?/, '').trim(); })
    .filter(Boolean).join(' ').slice(0, 150);
}

const todas = funcoes();
const web = todas.filter(function (f) { return /^web/.test(f.nome); });
const privadas = todas.filter(function (f) { return /_$/.test(f.nome); });

function guardaDe(f) {
  const corpo = linhas.slice(f.linha, f.linha + 5).join('\n');
  const m = /(autorizarContextoWeb_|exigirPerfilToken_)\(token,\s*([^)]*)\)/.exec(corpo);
  if (m) return m[2].trim();
  if (/execucaoTemPlanilhaAtiva_/.test(corpo)) return 'só pela planilha';
  return '—';
}

const out = [];
out.push('# Inventário do código-fonte');
out.push('');
out.push('Gerado por `node inventario.js`. Não edite à mão: rode de novo.');
out.push('');
out.push('| | |');
out.push('|---|---|');
out.push('| Linhas em `Codigo.gs` | ' + linhas.length + ' |');
out.push('| Funções | ' + todas.length + ' |');
out.push('| API web | ' + web.length + ' |');
out.push('| Privadas (sufixo `_`) | ' + privadas.length + ' |');
out.push('');

out.push('## API web — a única porta de entrada');
out.push('');
out.push('| Função | Perfil exigido | Argumentos | Linha |');
out.push('|---|---|---|---|');
web.forEach(function (f) {
  out.push('| `' + f.nome + '` | ' + guardaDe(f) + ' | `' + (f.args || '—') + '` | ' + f.linha + ' |');
});
out.push('');

out.push('## As 40 maiores funções');
out.push('');
out.push('Tamanho não é defeito por si — mas é onde o defeito se esconde melhor.');
out.push('');
out.push('| Função | Linhas | Em | O que diz o comentário |');
out.push('|---|---|---|---|');
todas.slice().sort(function (a, b) { return b.tamanho - a.tamanho; }).slice(0, 40)
  .forEach(function (f) {
    out.push('| `' + f.nome + '` | ' + f.tamanho + ' | ' + f.linha + ' | ' +
      (docDe(f.linha) || '—') + ' |');
  });
out.push('');

out.push('## Todas as funções, na ordem do arquivo');
out.push('');
out.push('| Linha | Função | Tam. |');
out.push('|---|---|---|');
todas.forEach(function (f) {
  out.push('| ' + f.linha + ' | `' + f.nome + '` | ' + f.tamanho + ' |');
});

console.log(out.join('\n'));
