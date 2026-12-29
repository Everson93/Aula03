/**
 * Regra estatica: toda funcao CHAMADA no HTML tem de existir no HTML.
 *
 * Por que isto existe. Ao reescrever `blocoCorrecao`, meu recorte foi de
 * "function blocoCorrecao" ate "function corrigirPendencia" — e entre as duas
 * moravam `blocoAcao` e `rodarAcaoPendencia`, que sumiram junto. A chamada
 * `blocoCorrecao(p)+blocoAcao(p)` continuou la, e a tela de pendencias passou a
 * morrer inteira com ReferenceError.
 *
 * Nenhuma suite pegou:
 *   - conferir_callbacks.js confere so as cadeias google.script.run;
 *   - a checagem de handlers confere so onclick/onchange inline.
 * Chamada JS comum dentro do codigo de renderizacao nao era conferida por
 * ninguem — e e a forma mais comum de chamar funcao que existe.
 *
 * Sexta ocorrencia do mesmo padrao: a verificacao olha um lado do contrato.
 */
const fs = require('fs');

let falhas = 0, provas = 0;
function ok(t, c, d) {
  provas++;
  if (c) { console.log('  ok   ' + t); return; }
  falhas++;
  console.log('  FALHA ' + t + (d ? '\n        ' + d : ''));
}

// Nomes que o navegador/linguagem fornecem, ou que vêm do servidor pela cadeia
// google.script.run — nenhum deles precisa existir no HTML.
const GLOBAIS = new Set([
  'if', 'for', 'while', 'switch', 'catch', 'function', 'return', 'typeof', 'new',
  'Number', 'String', 'Boolean', 'Array', 'Object', 'JSON', 'Math', 'Date', 'RegExp',
  'parseInt', 'parseFloat', 'isNaN', 'isFinite', 'encodeURIComponent', 'decodeURIComponent',
  'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'alert', 'confirm',
  'prompt', 'console', 'window', 'document', 'google', 'Set', 'Map', 'Promise',
  'requestAnimationFrame', 'fetch', 'URL', 'Error', 'Intl', 'escape', 'unescape',
  // nomes do navegador com a mesma cara dos do projeto
  'getElementById', 'querySelector', 'querySelectorAll', 'addEventListener',
  'removeEventListener', 'createElement', 'toLocaleString', 'toFixed', 'parseFloat',
  // funções de CSS: o <style> está no mesmo arquivo e translateY( passa no crivo
  'translateY', 'translateX', 'translateZ', 'scaleX', 'scaleY', 'rotateZ',
  'minmax', 'drop-shadow',
]);

/**
 * Procura chamadas a funcoes do PROJETO que nao existem.
 *
 * Nao tenta separar codigo de texto. A primeira versao tentou, e um literal de
 * expressao regular — `/[&<>"]/g` — tem aspas dentro: o varredor achou que
 * abria uma string e engoliu o resto do arquivo, deixando "2 funcoes
 * definidas" de 194. Escrever um tokenizador de JavaScript para isto seria
 * desproporcional.
 *
 * Em vez disso, so considera nomes com a cara das funcoes deste projeto:
 * comecam em minuscula, tem maiuscula no meio e ao menos 6 letras
 * (`blocoAcao`, `rodarAcaoPendencia`, `telaBomba`). Palavra solta dentro
 * de frase em portugues — "1 pendência (" — nao passa nesse crivo, e foi
 * exatamente o ruido que afogou a primeira tentativa.
 *
 * O preco e nao cobrir funcoes de nome curto ou todo minusculo. Aceito: o
 * defeito real tinha a cara que esta regra pega, e uma regra que dispara 27
 * falsos positivos nao e lida por ninguem.
 */
const NOME_DO_PROJETO = /^[a-z][A-Za-z0-9_$]*[A-Z][A-Za-z0-9_$]*$/;

/**
 * O nome esta dentro de um literal de texto nesta linha?
 *
 * Contagem de aspas ate a coluna. Nao e analise lexica: linha com `/[&<>"]/g`
 * conta uma aspa a mais e a funcao diz "esta em texto". O erro cai do lado
 * seguro — a chamada e PULADA, nao acusada sem motivo.
 */
function dentroDeTexto(codigo, posicao) {
  const inicioLinha = codigo.lastIndexOf('\n', posicao) + 1;
  const antes = codigo.slice(inicioLinha, posicao);
  const simples = (antes.match(/'/g) || []).length;
  const duplas = (antes.match(/"/g) || []).length;
  return (simples % 2) === 1 || (duplas % 2) === 1;
}

/**
 * As faixas de <script> do arquivo.
 *
 * O crivo de nome minusculo precisa disto: `rgba(`, `calc(`, `repeat(` e
 * `nth-child(` sao funcoes de CSS, e o <style> mora no mesmo arquivo. Engordar
 * a lista de excecoes com nome de CSS seria trabalho sem fim e esconderia um
 * `calc` de verdade; olhar so o script tira a classe inteira de ruido na raiz.
 */
function faixasDeScript(codigo) {
  const faixas = [];
  const re = /<script[^>]*>/gi;
  let m;
  while ((m = re.exec(codigo))) {
    const inicio = m.index + m[0].length;
    const fim = codigo.toLowerCase().indexOf('</script>', inicio);
    faixas.push([inicio, fim === -1 ? codigo.length : fim]);
  }
  return faixas;
}

function dentroDeScript(faixas, posicao) {
  return faixas.some(function (f) { return posicao >= f[0] && posicao < f[1]; });
}

function conferir(arquivo) {
  // App.html é só a casca: o conteúdo mora nas partes que o include() junta.
  // Ler a casca daria "0 funções definidas" e a regra aprovaria o arquivo
  // inteiro sem olhar uma linha de código.
  const codigo = arquivo === 'App.html'
    ? require('./app_efetivo')()
    : fs.readFileSync(arquivo, 'utf8');
  const faixas = faixasDeScript(codigo);

  const definidas = new Set();
  let m;
  const reDef = /function\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/g;
  while ((m = reDef.exec(codigo))) definidas.add(m[1]);
  const reVar = /(?:var|let|const)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*(?:function|\()/g;
  while ((m = reVar.exec(codigo))) definidas.add(m[1]);
  // PARÂMETRO também é definição. `comVigia(botao, rotulo, trabalho)` recebe o
  // trabalho e o chama; dentro dele, `pronto` e `erro` são os parâmetros do
  // callback. Sem isto a regra acusava os três, e a saída fácil seria baixá-la
  // de novo para só camelCase — perdendo o que ela acabou de passar a pegar.
  const reParam = /(?:function\s*[A-Za-z0-9_$]*\s*|catch\s*)\(([^)]*)\)/g;
  while ((m = reParam.exec(codigo))) {
    m[1].split(',').forEach(function (bruto) {
      const nome = String(bruto).trim().replace(/^\.\.\./, '').split('=')[0].trim();
      if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(nome)) definidas.add(nome);
    });
  }

  const chamadas = {};
  const reCall = /(^|[^.\w$])([A-Za-z_$][A-Za-z0-9_$]*)(\s*)\(/g;
  while ((m = reCall.exec(codigo))) {
    const nome = m[2];
    if (GLOBAIS.has(nome)) continue;
    if (definidas.has(nome)) continue;
    // Nome do projeto com maiúscula no meio: crivo original, inalterado.
    const camel = nome.length >= 6 && NOME_DO_PROJETO.test(nome);
    // V4.51: e o nome TODO MINÚSCULO também, que era o ponto cego assumido
    // desta regra. Ele custou dois defeitos de uma vez: `render(` e `avisar(`
    // entraram numa tela nova e a suíte aprovou — nenhum dos dois existe neste
    // arquivo, e a tela morreria com ReferenceError no primeiro clique.
    //
    // Dois crivos a mais evitam o ruído que afogou a primeira tentativa:
    //   - sem espaço antes do parêntese. Código escreve `render(`; frase em
    //     português escreve "1 pendência (" — e o espaço é a diferença;
    //   - fora de string na mesma linha. A contagem de aspas erra em linha com
    //     literal de expressão regular, mas erra para o lado de PULAR a
    //     chamada, não de acusar à toa.
    const posicao = m.index + m[1].length;
    const minusculo = !camel && nome.length >= 4 && /^[a-z][a-z0-9_$]*$/.test(nome) &&
      m[3] === '' && dentroDeScript(faixas, posicao) && !dentroDeTexto(codigo, posicao);
    if (!camel && !minusculo) continue;
    chamadas[nome] = (chamadas[nome] || 0) + 1;
  }
  return { definidas: definidas, orfas: chamadas };
}

['App.html', 'Lancamento.html', 'Central.html'].forEach(function (arq) {
  console.log('\n' + arq);
  const r = conferir(arq);
  const nomes = Object.keys(r.orfas);
  ok(r.definidas.size + ' função(ões) definida(s); nenhuma chamada sem definição',
    nomes.length === 0,
    nomes.map(function (n) { return n + '() — ' + r.orfas[n] + ' chamada(s)'; }).join('\n        ') +
    '\n        -> ReferenceError derruba a tela inteira, sem mensagem útil');
});

console.log('\nNenhuma parte do App fica de fora do include');
// O App foi dividido em partes que o include() junta. Uma parte que existe no
// projeto e NAO e incluida nunca chega ao navegador: a tela dela simplesmente
// nao abre, e o menu aponta para uma funcao que nao existe.
//
// Foi o que aconteceu com app_js_preventiva: 304 linhas, duas telas inteiras,
// um `include` faltando. Nada acusava — porque, do ponto de vista de quem le a
// casca, o arquivo nem existe.
(function () {
  const orfas = require('./app_efetivo').partesOrfas();
  ok('toda parte do App é incluída', orfas.length === 0,
    'fora do include: ' + orfas.join(', ') +
    '\n        -> o arquivo existe, o código está escrito, e nunca carrega');
  // E o contrário: include apontando para arquivo que não existe derruba a
  // página inteira no Apps Script, com erro de servidor e tela branca.
  let erro = '';
  try {
    require('./app_efetivo')(require('os').tmpdir());
  } catch (e) { erro = e.message; }
  ok('e o montador reclama de include sem arquivo', /include\(\) sem arquivo|ENOENT/.test(erro),
    erro || 'montou um App pela metade em silêncio');
})();

console.log('\nA regra pega os dois formatos de nome');
// Sem estas duas provas, o crivo de minúsculo poderia parar de funcionar e
// ninguém saberia: ele só se manifesta quando há defeito.
(function () {
  const falso = '<style>a{color:rgba(0,0,0,.1)}</style><script>\n' +
    'function telaX(){ return render(1) + avisar(2) + algumaCoisaQueNaoExiste(3); }\n' +
    'var ok2 = render2;\n</script>';
  const tmp = require('os').tmpdir() + '/conferir_funcoes_html_prova.html';
  fs.writeFileSync(tmp, falso);
  const r = conferir(tmp);
  const nomes = Object.keys(r.orfas);
  ok('pega chamada de nome TODO MINÚSCULO que não existe',
    nomes.indexOf('render') !== -1 && nomes.indexOf('avisar') !== -1, JSON.stringify(nomes));
  ok('e continua pegando o nome camelCase', nomes.indexOf('algumaCoisaQueNaoExiste') !== -1,
    JSON.stringify(nomes));
  ok('e NÃO acusa função de CSS fora do script', nomes.indexOf('rgba') === -1,
    JSON.stringify(nomes));
  fs.unlinkSync(tmp);
})();

console.log('\nAs funções que o defeito apagou');
const app = require('./app_efetivo')();
['blocoCorrecao', 'blocoAcao', 'rodarAcaoPendencia', 'corrigirPendencia',
 'renderPendencias', 'salvarPendencia'].forEach(function (f) {
  ok(f + ' existe', app.indexOf('function ' + f + '(') !== -1);
});

console.log('\n' + (falhas ? 'FALHOU: ' + falhas + ' de ' + provas : 'TUDO OK: ' + provas + ' provas'));
process.exit(falhas ? 1 : 0);
