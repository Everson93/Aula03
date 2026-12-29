/**
 * Prova da importação da fatura de pedágio (Sem Parar).
 *
 * A fatura chega como colagem de planilha: cabeçalho, uma linha por placa,
 * totalizador no fim. O que pode dar errado não é somar — é:
 *
 *   - ler a coluna errada. O TOTAL muda de posição entre faturas, e um índice
 *     fixo lançaria o valor de outra coluna sem errar nada visível;
 *   - casar placa por semelhança. Jogar o pedágio no veículo errado é um erro
 *     que ninguém encontra depois, porque o total da fatura continua batendo;
 *   - importar a mesma fatura duas vezes. O custo dobra, e o mês fecha errado;
 *   - ler "1.234,56" como mil e duzentos — a armadilha pt-BR de sempre.
 */
const fs = require('fs');
const vm = require('vm');

let provas = 0, falhas = 0;
function ok(nome, cond, detalhe) {
  provas++;
  if (cond) { console.log('  ok   ' + nome); return; }
  falhas++;
  console.log('  FALHA ' + nome + (detalhe ? '\n        ' + detalhe : ''));
}

let VEIC = [];
let LANC = [];
const diario = { log: [], gravados: null };

const ctx = {
  console: { log: () => {}, error: () => {} },
  Utilities: {
    getUuid: () => 'aaaaaaaa-bbbb-cccc',
    formatDate: function (d, _tz, p) {
      const z = n => ('0' + n).slice(-2);
      if (p === 'yyyy-MM-dd') return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());
      if (p === 'yyyy-MM') return d.getFullYear() + '-' + z(d.getMonth() + 1);
      return z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear();
    },
  },
  PropertiesService: { getDocumentProperties: () => ({ getProperty: () => null, setProperty: () => {}, deleteProperty: () => {} }),
                       getScriptProperties: () => ({ getProperty: () => null, setProperty: () => {}, deleteProperty: () => {} }) },
  SpreadsheetApp: { getActiveSpreadsheet: () => null, flush: () => {} },
  CacheService: { getScriptCache: () => ({ get: () => null, put: () => {}, remove: () => {} }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {} }) },
};
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('Codigo.gs', 'utf8') + `
  Object.assign(globalThis, { analisarImportacaoPedagio_, webPedagioImportar, webPedagioAnalisar,
    ehPlacaBrasileira_, chavePlacaImportacao_, linhasTsv_, lancamentosDaFaturaPedagio_,
    TIPO_PEDAGIO_, PREFIXO_DOC_PEDAGIO_, COL_VEIC, L_, ABAS });
  exigirExecucaoLeitura_ = function () {};
  exigirExecucaoMutacao_ = function () {};
  autorizarContextoWeb_ = function () {};
  exigirCompetenciaAberta_ = function () {};
  timezone_ = function () { return 'America/Sao_Paulo'; };
  emailContextoAtual_ = function () { return 'operador@giassi.com.br'; };
  registrarLog_ = function (a, b) { __diario.log.push(a + ' | ' + b); };
  invalidarCacheLancamentos_ = function () {};
  invalidarCacheInicio_ = function () {};
  atualizarResumoSeguro_ = function () {};
  param_ = function (n) { return n === 'MES_REFERENCIA' ? '2026-11' : ''; };
  dadosVeiculosExecucao_ = function () { return __veic(); };
  lerLancamentos_ = function () { return __lanc(); };
  aba_ = function () { return {}; };
  ss_ = function () { return { getSpreadsheetTimeZone: function () { return 'America/Sao_Paulo'; } }; };
  novoIdLancamento_ = function () { return 'LAN-' + (__diario.log.length + 1); };
  gravarBlocoLancamentos_ = function (sheet, linhas) {
    __diario.gravados = linhas;
    return { ok: true, linha: 2 };
  };
`, ctx);
ctx.__diario = diario;
ctx.__veic = function () { return VEIC; };
ctx.__lanc = function () { return LANC; };

function veiculo(placa, centro, categoria, ativo) {
  const l = new Array(ctx.COL_VEIC.CAVALO || 20).fill('');
  l[ctx.COL_VEIC.PLACA - 1] = placa;
  l[ctx.COL_VEIC.DESCRICAO - 1] = 'Caminhão ' + placa;
  l[ctx.COL_VEIC.CENTRO - 1] = centro || 'Loja 02';
  l[ctx.COL_VEIC.CATEGORIA - 1] = categoria || 'Truck Normal';
  l[ctx.COL_VEIC.ATIVO - 1] = ativo === false ? 'NAO' : 'SIM';
  return l;
}
function montar() {
  VEIC = [veiculo('ABC1D23'), veiculo('XYZ4A56', 'Loja 03'), veiculo('QIT0047', 'Loja 05')];
  LANC = []; diario.log.length = 0; diario.gravados = null;
}

console.log('\n1. O que é placa e o que não é');
montar();
[['ABC1D23', true], ['ABC-1D23', true], ['abc1d23', true], ['ABC 1D23', true],
 ['ABC1234', true], ['TOTAL', false], ['', false], ['Sem Parar', false],
 ['12345678', false], ['AB1C234', false],
].forEach(function (par) {
  ok('"' + par[0] + '" ' + (par[1] ? 'é placa' : 'não é placa'),
    ctx.ehPlacaBrasileira_(par[0]) === par[1]);
});
ok('hífen e espaço não fazem placas diferentes',
  ctx.chavePlacaImportacao_('ABC-1D23') === ctx.chavePlacaImportacao_('ABC 1D23'),
  'duas grafias da mesma placa dariam dois lançamentos');

console.log('\n2. A colagem em TSV');
(function () {
  const r = ctx.linhasTsv_('a\tb\tc\nd\te\tf');
  ok('TAB separa coluna e quebra separa linha',
    r.length === 2 && r[0].length === 3 && r[1][2] === 'f', JSON.stringify(r));
  const q = ctx.linhasTsv_('"com\ttab"\tdepois');
  ok('célula entre aspas guarda o TAB de dentro',
    q[0][0] === 'com\ttab' && q[0][1] === 'depois', JSON.stringify(q));
  const n = ctx.linhasTsv_('"duas""aspas"\tx');
  ok('aspas dobradas viram uma', n[0][0] === 'duas"aspas', JSON.stringify(n));
})();

console.log('\n3. A coluna TOTAL vem do cabeçalho, não de um índice fixo');
(function () {
  montar();
  // Fatura com o TOTAL na coluna 3, não na 7: um índice fixo pegaria "Tag(s)".
  const texto = [
    'Sem Parar — Fatura nº 998877   Emissão: 05/11/2026',
    'Placa\tTag(s)\tTOTAL (R$)',
    'ABC1D23\tTAG-1\t1.234,56',
    'XYZ4A56\tTAG-2\t200,00',
    'TOTAL\t\t1.434,56',
  ].join('\n');
  const r = ctx.analisarImportacaoPedagio_(texto);
  ok('acha a coluna TOTAL pelo cabeçalho', r.total === 1434.56, JSON.stringify(r.total));
  ok('e lê 1.234,56 como mil duzentos e trinta e quatro',
    r.itens[0].valor === 1234.56, String(r.itens[0].valor) +
    ' — ler como 1,23 dividiria o pedágio da placa por mil');
  ok('pega o número da fatura do texto', r.fatura === '998877', r.fatura);
  ok('e a data de emissão', r.emissao === '2026-11-05', r.emissao);
  ok('a linha TOTAL não vira placa', r.quantidade === 2, JSON.stringify(r.itens));
  ok('as duas casam com o cadastro', r.prontos === 2 && r.semCadastro.length === 0);
  ok('o centro e a categoria vêm do cadastro do veículo',
    r.itens[0].centro === 'Loja 02' && r.itens[0].categoria === 'Truck Normal',
    JSON.stringify(r.itens[0]));
})();

console.log('\n4. Os casos que não podem passar calados');
(function () {
  montar();
  const base = 'Placa\tTag\tTOTAL (R$)\n';
  let r = ctx.analisarImportacaoPedagio_(base + 'ABC1D23\tT\t10,00\nABC-1D23\tT\t5,00');
  ok('a mesma placa em duas linhas SOMA', r.quantidade === 1 && r.itens[0].valor === 15,
    JSON.stringify(r.itens) + ' — a fatura traz a placa uma vez por praça');
  ok('e a soma é contada', r.duplicadas === 1, String(r.duplicadas));

  r = ctx.analisarImportacaoPedagio_(base + 'PPP9X99\tT\t10,00');
  ok('placa fora do cadastro não entra', r.prontos === 0 &&
    r.semCadastro.indexOf('PPP9X99') !== -1, JSON.stringify(r.semCadastro));

  // Duas linhas de cadastro com a MESMA placa: o pedágio não pode escolher.
  VEIC.push(veiculo('ABC1D23', 'Loja 09'));
  r = ctx.analisarImportacaoPedagio_(base + 'ABC1D23\tT\t10,00');
  ok('placa duplicada no cadastro é recusada, não chutada',
    r.prontos === 0 && r.ambiguos.indexOf('ABC1D23') !== -1, JSON.stringify(r.ambiguos) +
    ' — escolher uma das duas poria o custo na loja errada');
  montar();

  r = ctx.analisarImportacaoPedagio_(base + 'ABC1D23\tT\t-\nXYZ4A56\tT\t0,00');
  ok('valor "-" e zero não viram lançamento', r.quantidade === 0, JSON.stringify(r.itens));
  ok('e aparecem como ignoradas, com motivo', r.ignoradas.length === 2 &&
    /zero/.test(r.ignoradas[0].motivo), JSON.stringify(r.ignoradas));

  r = ctx.analisarImportacaoPedagio_(base + 'ABC1D23\tT\txpto');
  ok('valor ilegível é ignorado, não vira zero',
    r.quantidade === 0 && /não reconhecido/.test(r.ignoradas[0].motivo),
    JSON.stringify(r.ignoradas));

  VEIC[0][ctx.COL_VEIC.ATIVO - 1] = 'NAO';
  r = ctx.analisarImportacaoPedagio_(base + 'ABC1D23\tT\t10,00');
  ok('veículo inativo entra, mas é sinalizado',
    r.prontos === 1 && r.inativos.indexOf('ABC1D23') !== -1, JSON.stringify(r.inativos) +
    ' — a fatura é real; quem decide se lança é quem confere');
})();

console.log('\n5. A gravação');
const TEXTO = 'Placa\tTag\tTOTAL (R$)\nABC1D23\tT\t100,00\nXYZ4A56\tT\t50,00';
function importar(fatura, data) {
  montar();
  return ctx.webPedagioImportar('tk', TEXTO, fatura, data);
}
(function () {
  let r = importar('', '2026-11-10');
  ok('sem número de fatura, recusa', r.ok === false && /fatura/i.test(r.mensagem), r.mensagem);
  r = importar('998877', '');
  ok('sem data, recusa', r.ok === false && /data/i.test(r.mensagem), r.mensagem);
  r = importar('998877', '2026-12-05');
  ok('data fora do período aberto, recusa',
    r.ok === false && /período aberto/.test(r.mensagem), r.mensagem);
  ok('e nada foi gravado', diario.gravados === null);

  r = importar('998877', '2026-11-10');
  ok('com tudo certo, grava', r.ok === true, JSON.stringify(r.mensagem));
  ok('um lançamento por placa', (diario.gravados || []).length === 2,
    String((diario.gravados || []).length));
  ok('o documento carrega o número da fatura',
    String(diario.gravados[0][ctx.L_.DOCUMENTO]).indexOf('998877') !== -1,
    JSON.stringify(diario.gravados[0][ctx.L_.DOCUMENTO]));
  ok('o tipo é pedágio', diario.gravados[0][ctx.L_.TIPO] === ctx.TIPO_PEDAGIO_);
  ok('o centro vem congelado do cadastro',
    diario.gravados[0][ctx.L_.CENTRO] === 'Loja 02', JSON.stringify(diario.gravados[0][ctx.L_.CENTRO]));
  ok('e o valor da fatura aparece em pt-BR na mensagem',
    /R\$ 150,00/.test(r.mensagem), r.mensagem);
  ok('o Log registra a fatura', diario.log.some(l => /998877/.test(l)), JSON.stringify(diario.log));
  ok('e o Log NÃO usa ponto decimal',
    diario.log.every(function (l) { return !/R\$ \d+\.\d\d\b/.test(l); }),
    JSON.stringify(diario.log) + ' — em pt-BR o ponto se lê como milhar');

  // A MESMA fatura de novo: o custo dobraria e o mês fecharia errado.
  const jaGravado = new Array(20).fill('');
  jaGravado[ctx.L_.TIPO] = ctx.TIPO_PEDAGIO_;
  jaGravado[ctx.L_.DOCUMENTO] = ctx.PREFIXO_DOC_PEDAGIO_ + '998877';
  montar();
  LANC = [jaGravado];
  r = ctx.webPedagioImportar('tk', TEXTO, '998877', '2026-11-10');
  ok('fatura já importada é recusada', r.ok === false && /já foi importada/.test(r.mensagem),
    r.mensagem);
  ok('e a recusa diz como refazer', /excluir/.test(r.mensagem), r.mensagem);
  ok('nada foi gravado na segunda tentativa', diario.gravados === null);

  // O número é normalizado: "nº 998.877" e "998877" são a mesma fatura.
  montar(); LANC = [jaGravado];
  r = ctx.webPedagioImportar('tk', TEXTO, '998.877', '2026-11-10');
  ok('o número da fatura é normalizado antes de comparar',
    r.ok === false && /já foi importada/.test(r.mensagem),
    'sem normalizar, "998.877" passaria como fatura nova e dobraria o custo');
})();

console.log('\n6. Regras estáticas');
(function () {
  const fonte = fs.readFileSync('Codigo.gs', 'utf8');
  ok('a gravação passa pelo dono único de linhas',
    /function webPedagioImportar[\s\S]{0,2000}gravarBlocoLancamentos_\(/.test(fonte),
    'escrever direto na aba era o defeito que a V4.43 fechou em cinco caminhos');
  // A ordem é o que importa: o lock tem de fechar ANTES da conferência de
  // fatura repetida e da gravação. Entre conferir e gravar sem lock, duas
  // importações simultâneas passam as duas pela conferência.
  ok('e sob lock, antes de conferir e de gravar', (function () {
    // Até a PRÓXIMA função, achada a partir do início desta: fatiar até um
    // nome escolhido à mão quebra quando esse nome muda de lugar no arquivo —
    // e o recorte vazio faz a regra "passar" sem medir nada.
    const ini = fonte.indexOf('function webPedagioImportar');
    const prox = fonte.indexOf('\nfunction ', ini + 10);
    const corpo = fonte.slice(ini, prox === -1 ? fonte.length : prox);
    const lock = corpo.indexOf('LockService.getScriptLock()');
    const confere = corpo.indexOf('lancamentosDaFaturaPedagio_(numero)');
    const grava = corpo.indexOf('gravarBlocoLancamentos_(');
    return lock > 0 && lock < confere && confere < grava;
  })(), 'entre conferir e gravar sem lock, duas importações passam juntas');
  ok('a trava de fatura repetida vem ANTES de montar as linhas',
    /lancamentosDaFaturaPedagio_\(numero\)[\s\S]{0,700}linhaLancamento_\(/.test(fonte),
    'conferir depois de montar gastaria o tempo e arriscaria gravar');
  ok('o prefixo do documento tem dono único',
    (fonte.match(/const PREFIXO_DOC_PEDAGIO_/g) || []).length === 1);
})();

if (falhas) { console.log('\n' + falhas + ' FALHA(S) de ' + provas); process.exit(1); }
console.log('\nTUDO OK: ' + provas + ' provas');
