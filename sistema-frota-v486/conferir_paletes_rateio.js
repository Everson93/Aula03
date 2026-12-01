/**
 * Prova dos paletes por loja como driver do rateio (V4.51).
 *
 * O custo do DEPÓSITO e das EMPILHADEIRAS era rateado por um percentual
 * digitado à mão e herdado do mês anterior indefinidamente — o único número
 * importante do sistema que ninguém re-derivava. Palete enviado por loja é um
 * driver medido.
 *
 * O que pode dar errado aqui não é a divisão. É:
 *
 *   - o DENOMINADOR. Loja que não recebe rateio precisa sair dos dois lados da
 *     fração; só do numerador, ela come uma fatia que ninguém recebe e o rateio
 *     distribui menos que o custo inteiro;
 *   - o centro-BASE receber a própria fatia, fechando um círculo;
 *   - a loja que não enviou nada ficar com o percentual ANTIGO e continuar
 *     pagando depósito sem receber carga;
 *   - herdar a contagem do mês anterior, que daria um rateio de aparência
 *     perfeita a partir de um dado que ninguém contou;
 *   - as duas rotas de gravação do rateio (ajuste manual e paletes) divergirem
 *     na trava do mês encerrado.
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

let PM = [];        // aba Paletes Mensal
let RM = [];        // aba Rateio Mensal
let CENTROS = [];   // [nome, %, recebe]
let RESUMO = [];    // linhas do Resumo
let BASE = 'DEPOSITO,EMPILHADEIRAS';
const diario = { log: [], ordem: [], gravados: null, espelhado: null };

function abaSimples(dados, largura) {
  return {
    getLastRow: function () { return dados.length + 1; },
    getLastColumn: function () { return largura; },
    getMaxColumns: function () { return largura; },
    getMaxRows: function () { return dados.length + 200; },
    insertColumnsAfter: function () { return this; },
    insertRowsAfter: function () { return this; },
    getRange: function (linha, coluna, nL, nC) {
      nL = nL || 1; nC = nC || 1;
      return {
        getValues: function () {
          const saida = [];
          for (let i = 0; i < nL; i++) {
            const l = dados[linha - 2 + i] || [];
            const fatia = [];
            for (let j = 0; j < nC; j++) fatia.push(l[coluna - 1 + j] === undefined ? '' : l[coluna - 1 + j]);
            saida.push(fatia);
          }
          return saida;
        },
        setValues: function (vs) {
          vs.forEach(function (lv, i) {
            if (!dados[linha - 2 + i]) dados[linha - 2 + i] = [];
            lv.forEach(function (x, j) { dados[linha - 2 + i][coluna - 1 + j] = x; });
          });
          return this;
        },
        setValue: function (v) {
          if (!dados[linha - 2]) dados[linha - 2] = [];
          dados[linha - 2][coluna - 1] = v; return this;
        },
        clearContent: function () { dados.length = 0; return this; },
        setNumberFormat: function () { return this; },
        setNumberFormats: function () { return this; },
      };
    },
  };
}

const ctx = {
  console: { log: () => {}, error: () => {} },
  Utilities: {
    getUuid: () => 'x',
    formatDate: function (d, _tz, padrao) {
      const z = n => ('0' + n).slice(-2);
      if (padrao === 'yyyy-MM') return d.getFullYear() + '-' + z(d.getMonth() + 1);
      if (padrao === 'yyyy-MM-dd') return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());
      return z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear();
    },
  },
  PropertiesService: { getDocumentProperties: () => ({ getProperty: () => null, setProperty: () => {}, deleteProperty: () => {} }),
                       getScriptProperties: () => ({ getProperty: () => null, setProperty: () => {}, deleteProperty: () => {} }) },
  SpreadsheetApp: { getActiveSpreadsheet: () => null, flush: () => {} },
  CacheService: { getScriptCache: () => ({ get: () => null, put: () => {}, remove: () => {}, removeAll: () => {} }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {} }) },
};
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('Codigo.gs', 'utf8') + `
  Object.assign(globalThis, { paletesDaCompetencia_, competenciaTemPaletes_,
    percentuaisDePaletes_, centrosBaseDoRateio_, analisarImportacaoPaletes_,
    gravarPaletesCompetencia_, aplicarPaletesNaCompetencia_, salvarRateioLote_,
    textoMudancaRateio_, relatorioCustoPorPalete_, webPaletes, webPaletesImportar,
    webPaletesSalvarLote, webPaletesAplicarNoRateio, normalizarCentroCusto_,
    ABAS, COL_PM, TOTAL_COL_PM, R_ });
  exigirExecucaoLeitura_ = function () {};
  exigirExecucaoMutacao_ = function () {};
  exigirPerfilToken_ = function () {};
  autorizarContextoWeb_ = function () {};
  timezone_ = function () { return 'America/Sao_Paulo'; };
  emailContextoAtual_ = function () { return 'operador@giassi.com.br'; };
  registrarLog_ = function (a, b) { __diario.log.push(a + ' | ' + b); };
  invalidarCacheInicio_ = function () {};
  invalidarCacheSaude_ = function () {};
  garantirColunas_ = function () {};
  garantirLinhas_ = function () {};
  garantirCabecalhoAba_ = function () {};
  competenciasDisponiveis_ = function () { return ['2026-12']; };
  param_ = function (n) {
    if (n === 'MES_REFERENCIA') return '2026-12';
    if (n === 'BASE_RATEIO') return __base();
    if (n === 'DIA_FIM_PERIODO') return 31;
    if (n === 'DIA_INICIO_PERIODO') return 1;
    return '';
  };
  dadosCentrosExecucao_ = function () { return __centros(); };
  lerRateioMensal_ = function () { return __rm(); };
  filtrarResumo_ = function () { return __resumo(); };
  ss_ = function () { return {
    getSpreadsheetTimeZone: function () { return 'America/Sao_Paulo'; },
    getSheetByName: function (n) { return __abaPorNome(n); },
  }; };
  aba_ = function (n) { return __abaPorNome(n); };
  // Espiões: o que importa é O QUE foi mandado gravar, e em que ordem.
  gravarPercentuaisCompetencia_ = function (mes, itens) {
    __diario.ordem.push('rateio:' + mes);
    __diario.gravados = { mes: mes, itens: itens };
    return itens.length;
  };
  espelharPercentuaisNosCentros_ = function (mapa) { __diario.espelhado = mapa; };
`, ctx);
ctx.__diario = diario;
ctx.__base = function () { return BASE; };
ctx.__centros = function () { return CENTROS; };
ctx.__rm = function () { return RM; };
ctx.__resumo = function () { return RESUMO; };
ctx.__abaPorNome = function (nome) {
  if (nome === ctx.ABAS.PALETES_MENSAL) return abaSimples(PM, ctx.TOTAL_COL_PM);
  return abaSimples([], 10);
};
const D = vm.runInContext('(function (a, m, d) { return new Date(a, m - 1, d); })', ctx);

function pm(competencia, centro, paletes) {
  const l = new Array(ctx.TOTAL_COL_PM).fill('');
  l[ctx.COL_PM.COMPETENCIA - 1] = competencia;
  l[ctx.COL_PM.CENTRO - 1] = centro;
  l[ctx.COL_PM.PALETES - 1] = paletes;
  return l;
}
function montar() {
  CENTROS = [
    ['DEPOSITO', 0, 'NAO'],
    ['EMPILHADEIRAS', 0, 'NAO'],
    ['LOJA 01', 0.40, 'SIM'],
    ['LOJA 02', 0.35, 'SIM'],
    ['LOJA 03', 0.25, 'SIM'],
    ['ADMINISTRATIVO', 0, 'NAO'],
  ];
  PM = []; RM = []; RESUMO = []; BASE = 'DEPOSITO,EMPILHADEIRAS';
  diario.log.length = 0; diario.ordem.length = 0;
  diario.gravados = null; diario.espelhado = null;
  vm.runInContext('invalidarCachePaletesMensal_(); invalidarCacheRateioMensal_(); CENTROS_EXEC_CACHE_ = null;', ctx);
}
function limparCaches() {
  vm.runInContext('invalidarCachePaletesMensal_(); invalidarCacheRateioMensal_(); CENTROS_EXEC_CACHE_ = null;', ctx);
}
const pctDe = (r, centro) => (r.itens.filter(i => i.centro === centro)[0] || {}).percentual;

console.log('\n1. A contagem da competência');
(function () {
  montar();
  PM = [pm('2026-12', 'LOJA 01', 100), pm('2026-12', 'LOJA 02', 300),
        pm('2026-11', 'LOJA 01', 999)];
  limparCaches();
  const r = ctx.paletesDaCompetencia_('2026-12');
  ok('soma só a competência pedida', r.total === 400, String(r.total));
  ok('e o mês anterior NÃO vaza', !r.itens.some(i => i.paletes === 999), JSON.stringify(r.itens));

  // Competência SEM contagem devolve vazia: palete é medição, não política.
  // Herdar a contagem de novembro daria um rateio de aparência perfeita a
  // partir de um dado que ninguém contou.
  ok('competência sem paletes vem vazia, não herdada',
    ctx.paletesDaCompetencia_('2026-10').total === 0,
    'herdar contagem é inventar medição');

  PM = [pm('2026-12', 'LOJA 01', 100), pm('2026-12', 'LOJA 01', 50)];
  limparCaches();
  ok('duas linhas da mesma loja SOMAM',
    ctx.paletesDaCompetencia_('2026-12').total === 150,
    'quem envia em dois romaneios perderia metade da carga');

  PM = [pm(D(2026, 12, 1), 'LOJA 01', 80)];
  limparCaches();
  ok('competência que o Sheets converteu em data ainda casa',
    ctx.paletesDaCompetencia_('2026-12').total === 80);

  PM = [pm('2026-12', 'LOJA 01', 10)];
  limparCaches();
  ok('mesRef ilegível devolve vazio sem explodir',
    ctx.paletesDaCompetencia_('dezembro').total === 0);
  ok('competenciaTemPaletes_ responde pela competência certa',
    ctx.competenciaTemPaletes_('2026-12') === true &&
    ctx.competenciaTemPaletes_('2026-11') === false);
})();

console.log('\n2. O percentual que sai dos paletes');
(function () {
  montar();
  PM = [pm('2026-12', 'LOJA 01', 100), pm('2026-12', 'LOJA 02', 300),
        pm('2026-12', 'LOJA 03', 100)];
  limparCaches();
  const r = ctx.percentuaisDePaletes_('2026-12');
  ok('calcula', r.ok === true, JSON.stringify(r.mensagem));
  ok('LOJA 02 com 300 de 500 fica com 60%', Math.abs(pctDe(r, 'LOJA 02') - 0.6) < 1e-9,
    String(pctDe(r, 'LOJA 02')));
  ok('LOJA 01 com 100 de 500 fica com 20%', Math.abs(pctDe(r, 'LOJA 01') - 0.2) < 1e-9);
  const soma = r.itens.reduce((t, i) => t + i.percentual, 0);
  ok('a soma fecha em 100%', Math.abs(soma - 1) < 1e-9, String(soma));

  // O DENOMINADOR: a loja que não recebe sai dos DOIS lados.
  montar();
  PM = [pm('2026-12', 'LOJA 01', 100), pm('2026-12', 'LOJA 02', 300),
        pm('2026-12', 'ADMINISTRATIVO', 400)];
  limparCaches();
  const r2 = ctx.percentuaisDePaletes_('2026-12');
  ok('loja com Recebe=NAO fica com 0%', pctDe(r2, 'ADMINISTRATIVO') === 0);
  ok('e sai TAMBÉM do denominador: LOJA 02 fica com 75%, não 37,5%',
    Math.abs(pctDe(r2, 'LOJA 02') - 0.75) < 1e-9, String(pctDe(r2, 'LOJA 02')) +
    ' — no numerador só, 400 paletes comeriam uma fatia que ninguém recebe');
  ok('e a soma continua fechando em 100%',
    Math.abs(r2.itens.reduce((t, i) => t + i.percentual, 0) - 1) < 1e-9);

  // O centro-BASE não recebe a própria fatia, mesmo marcado Recebe=SIM.
  montar();
  CENTROS = CENTROS.map(c => c[0] === 'DEPOSITO' ? ['DEPOSITO', 0, 'SIM'] : c);
  PM = [pm('2026-12', 'DEPOSITO', 500), pm('2026-12', 'LOJA 01', 100)];
  limparCaches();
  const r3 = ctx.percentuaisDePaletes_('2026-12');
  ok('centro em BASE_RATEIO fica com 0% mesmo com Recebe=SIM',
    pctDe(r3, 'DEPOSITO') === 0,
    'ele é a ORIGEM do custo: receber a própria fatia fecha um círculo');
  ok('e LOJA 01 fica com 100%', Math.abs(pctDe(r3, 'LOJA 01') - 1) < 1e-9);
  ok('o motivo da exclusão é dito', (r3.fora || []).some(f => /base do rateio/.test(f)),
    JSON.stringify(r3.fora));

  // Loja cadastrada que não enviou nada tem de vir com 0%, e não ficar de fora.
  montar();
  PM = [pm('2026-12', 'LOJA 01', 100), pm('2026-12', 'LOJA 02', 100)];
  limparCaches();
  const r4 = ctx.percentuaisDePaletes_('2026-12');
  ok('loja sem palete vem na lista, com 0%',
    r4.itens.some(i => i.centro === 'LOJA 03') && pctDe(r4, 'LOJA 03') === 0,
    'faltando na lista, ela guardaria o percentual ANTIGO e continuaria ' +
    'pagando depósito sem receber carga');

  montar(); limparCaches();
  const vazio = ctx.percentuaisDePaletes_('2026-12');
  ok('sem paletes, não calcula e diz o que fazer',
    vazio.ok === false && /Informe a quantidade/.test(vazio.mensagem), vazio.mensagem);

  montar();
  PM = [pm('2026-12', 'ADMINISTRATIVO', 400)];
  limparCaches();
  const soNao = ctx.percentuaisDePaletes_('2026-12');
  ok('se nenhuma loja com palete recebe rateio, recusa em vez de dividir por zero',
    soNao.ok === false && /recebe rateio/.test(soNao.mensagem), soNao.mensagem);

  montar();
  PM = [pm('2026-12', 'LOJA 09', 400), pm('2026-12', 'LOJA 01', 100)];
  limparCaches();
  const foraCad = ctx.percentuaisDePaletes_('2026-12');
  ok('loja fora do cadastro não entra no denominador',
    Math.abs(pctDe(foraCad, 'LOJA 01') - 1) < 1e-9, String(pctDe(foraCad, 'LOJA 01')));
  ok('e o motivo aparece', (foraCad.fora || []).some(f => /não está no cadastro/.test(f)),
    JSON.stringify(foraCad.fora));
})();

console.log('\n3. A colagem');
(function () {
  montar(); limparCaches();
  let r = ctx.analisarImportacaoPaletes_('LOJA 01\t120\nLOJA 02\t80');
  ok('TAB separa', r.quantidade === 2 && r.total === 200, JSON.stringify(r.itens));
  r = ctx.analisarImportacaoPaletes_('LOJA 01;120\nLOJA 02;80');
  ok('ponto e vírgula também', r.total === 200, JSON.stringify(r.itens));
  // A vírgula NÃO separa: em pt-BR ela é separador decimal.
  r = ctx.analisarImportacaoPaletes_('LOJA 01\t1.234');
  ok('ponto é MILHAR: 1.234 é mil duzentos e trinta e quatro', r.total === 1234,
    String(r.total) + ' — errar aqui divide a carga da loja por mil');
  r = ctx.analisarImportacaoPaletes_('LOJA 01\t100\nLOJA 01\t50');
  ok('duas linhas da mesma loja somam na colagem', r.total === 150, JSON.stringify(r.itens));
  r = ctx.analisarImportacaoPaletes_('LOJA 09\t100\nLOJA 01\t10');
  ok('loja fora do cadastro vai para recusadas',
    r.total === 10 && r.semCadastro.indexOf('LOJA 09') !== -1, JSON.stringify(r));
  r = ctx.analisarImportacaoPaletes_('LOJA 01\tabc\nLOJA 02\t\nLOJA 03\t7');
  ok('linha sem quantidade legível é ignorada, não vira zero',
    r.total === 7 && r.quantidade === 1, JSON.stringify(r));
  ok('e as ignoradas são contadas', r.ignoradas.length === 2, JSON.stringify(r.ignoradas));
  r = ctx.analisarImportacaoPaletes_('   \n\nLOJA 01\t5\n');
  ok('linha vazia não conta', r.quantidade === 1 && r.total === 5, JSON.stringify(r));
})();

console.log('\n4. Importar grava E aplica no rateio');
(function () {
  montar(); limparCaches();
  const r = ctx.webPaletesImportar('tk', 'LOJA 01\t100\nLOJA 02\t300\nLOJA 03\t100', '2026-12');
  ok('grava', r.ok === true, JSON.stringify(r.mensagem));
  ok('e aplica no rateio na mesma ida', diario.gravados !== null, JSON.stringify(diario.ordem));
  ok('nessa ordem: paletes antes do rateio',
    PM.length === 3 && diario.ordem.join('>') === 'rateio:2026-12',
    'calcular o rateio antes de gravar a contagem leria a contagem anterior');
  ok('o percentual gravado veio dos paletes',
    Math.abs((diario.gravados.itens.filter(i => i.centro === 'LOJA 02')[0] || {}).percentual - 0.6) < 1e-9,
    JSON.stringify(diario.gravados.itens));
  ok('a mensagem traz o de-para das maiores mudanças',
    /LOJA 02 .*% → .*%/.test(r.mensagem), r.mensagem);
  ok('e espelha na aba Centros porque é a competência corrente',
    diario.espelhado !== null && !!diario.espelhado['LOJA 02']);
  ok('o Log registra a contagem e o rateio',
    diario.log.some(l => /Paletes da competência 2026-12/.test(l)) &&
    diario.log.some(l => /Rateio da competência 2026-12/.test(l)), JSON.stringify(diario.log));
  ok('e o Log diz que a origem foi os paletes',
    diario.log.some(l => /paletes da competência/.test(l)), JSON.stringify(diario.log));

  // Competência encerrada: a CONTAGEM é histórico e fica; o rateio dela não.
  montar(); limparCaches();
  const antiga = ctx.webPaletesImportar('tk', 'LOJA 01\t100', '2026-10');
  ok('competência encerrada: a contagem é gravada', antiga.ok === true && PM.length === 1,
    JSON.stringify(PM));
  ok('mas o rateio dela NÃO é mexido', diario.gravados === null, JSON.stringify(diario.ordem));
  ok('e a mensagem diz por quê',
    /NÃO foi atualizado/.test(antiga.mensagem) && /encerrada/.test(antiga.mensagem),
    antiga.mensagem);

  montar(); limparCaches();
  const nada = ctx.webPaletesImportar('tk', 'LOJA 09\t100', '2026-12');
  ok('colagem que não casa com o cadastro não grava nada',
    nada.ok === false && PM.length === 0, JSON.stringify(nada.mensagem));
})();

console.log('\n5. Digitação');
(function () {
  montar(); limparCaches();
  let r = ctx.webPaletesSalvarLote('tk', { competencia: '2026-12', itens: [
    { centro: 'LOJA 01', paletes: '120' }, { centro: 'LOJA 02', paletes: '' },
  ] });
  ok('branco não é zero: a loja em branco não entra', r.ok === true &&
    ctx.paletesDaCompetencia_('2026-12').itens.length === 1,
    JSON.stringify(ctx.paletesDaCompetencia_('2026-12').itens));
  ok('zero explícito É gravado', (function () {
    montar(); limparCaches();
    ctx.webPaletesSalvarLote('tk', { competencia: '2026-12', itens: [
      { centro: 'LOJA 01', paletes: 100 }, { centro: 'LOJA 02', paletes: 0 }] });
    const itens = ctx.paletesDaCompetencia_('2026-12').itens;
    return itens.length === 2 && itens.filter(i => i.centro === 'LOJA 02')[0].paletes === 0;
  })(), 'zero é "não enviei nada", e isso é diferente de "não contei"');

  montar(); limparCaches();
  r = ctx.webPaletesSalvarLote('tk', { competencia: '2026-12', itens: [
    { centro: 'LOJA 01', paletes: '' }] });
  ok('tudo em branco recusa e indica a saída',
    r.ok === false && /apagaria a contagem/.test(r.mensagem), r.mensagem);
  r = ctx.webPaletesSalvarLote('tk', { competencia: '2026-12', itens: [
    { centro: 'LOJA 01', paletes: '-5' }] });
  ok('quantidade negativa recusa', r.ok === false && /entre 0 e/.test(r.mensagem), r.mensagem);
  r = ctx.webPaletesSalvarLote('tk', { competencia: '2026-12', itens: [
    { centro: 'LOJA 09', paletes: '5' }] });
  ok('loja fora do cadastro recusa', r.ok === false && /não encontrada/.test(r.mensagem), r.mensagem);
})();

console.log('\n6. O relatório de custo por palete');
(function () {
  montar();
  PM = [pm('2026-12', 'LOJA 01', 100), pm('2026-12', 'LOJA 02', 200)];
  const linhaResumo = (centro, total) => {
    const l = new Array(40).fill(0);
    l[ctx.R_.CENTRO] = centro; l[ctx.R_.TOTAL] = total; return l;
  };
  RESUMO = [linhaResumo('LOJA 01', 5000), linhaResumo('LOJA 02', 6000),
            linhaResumo('LOJA 03', 1000)];
  limparCaches();
  const rel = ctx.relatorioCustoPorPalete_('', '', '');
  const linha = (centro) => rel.linhas.filter(l => l[0] === centro)[0];
  ok('R$/palete da LOJA 01 = 5000/100 = 50', linha('LOJA 01')[3] === 50,
    JSON.stringify(linha('LOJA 01')));
  ok('R$/palete da LOJA 02 = 6000/200 = 30', linha('LOJA 02')[3] === 30);
  ok('loja sem palete fica com R$/palete VAZIO, não zero',
    linha('LOJA 03')[3] === null,
    'zero diria "custa nada por palete"; o que se sabe é que ninguém contou');
  ok('e o % dos paletes também fica vazio', linha('LOJA 03')[4] === null);
  ok('o total geral divide custo total por paletes totais',
    Math.abs(rel.totais[3] - 12000 / 300) < 1e-9, String(rel.totais[3]));
  ok('o subtítulo diz quantos paletes a competência tem',
    /300 palete/.test(rel.subtitulo), rel.subtitulo);

  // Loja que recebeu palete e não tem veículo próprio aparece: a linha com
  // custo zero é a informação de que o atendimento dela é todo de terceiro.
  montar();
  PM = [pm('2026-12', 'LOJA 03', 50)];
  RESUMO = [linhaResumo('LOJA 01', 5000)];
  limparCaches();
  const rel2 = ctx.relatorioCustoPorPalete_('', '', '');
  ok('loja com palete e sem veículo próprio aparece no relatório',
    rel2.linhas.some(l => l[0] === 'LOJA 03'), JSON.stringify(rel2.linhas));

  montar(); RESUMO = [linhaResumo('LOJA 01', 5000)]; limparCaches();
  const rel3 = ctx.relatorioCustoPorPalete_('', '', '');
  ok('sem palete nenhum, o relatório explica em vez de mostrar zeros',
    /Nenhum palete informado/.test(rel3.subtitulo), rel3.subtitulo);
})();

console.log('\n7. A tela recebe a previsão sem nada ser gravado');
(function () {
  montar();
  PM = [pm('2026-12', 'LOJA 01', 100), pm('2026-12', 'LOJA 02', 300)];
  limparCaches();
  const t = ctx.webPaletes('tk', '2026-12');
  ok('traz a previsão do percentual', !!t.previsao &&
    Math.abs((t.previsao.filter(i => i.centro === 'LOJA 02')[0] || {}).percentual - 75) < 1e-9,
    JSON.stringify(t.previsao));
  ok('e não gravou nada', diario.gravados === null && diario.espelhado === null,
    'tela que grava ao abrir é como se perde a chance de conferir antes');
  ok('marca quem é base do rateio', t.itens.filter(i => i.centro === 'DEPOSITO')[0].base === true);
  ok('competência encerrada vem como não editável',
    ctx.webPaletes('tk', '2026-10').editavel === false);
})();

console.log('\n8. Regras estáticas');
(function () {
  const fonte = fs.readFileSync('Codigo.gs', 'utf8');
  // Duas rotas gravam percentual agora. Se cada uma tiver a sua cópia da regra
  // do mês encerrado, elas divergem na primeira vez que uma mudar — e aí uma
  // delas reescreve rateio de mês fechado em silêncio.
  const chamadas = (fonte.match(/^\s*(?:return )?gravarPercentuaisCompetencia_\(/gm) || []).length;
  ok('gravarPercentuaisCompetencia_ tem no máximo dois chamadores', chamadas === 2,
    chamadas + ' chamada(s)');
  ok('e eles são o dono do lote e a semeadura da instalação',
    /function salvarRateioLote_[\s\S]{0,900}gravarPercentuaisCompetencia_\(/.test(fonte) &&
    /function semearRateioCompetenciaAtual_[\s\S]{0,700}gravarPercentuaisCompetencia_\(/.test(fonte));
  ok('a trava do mês encerrado tem dono único',
    (fonte.match(/já foi encerrada\. /g) || []).length === 1,
    'duas redações da mesma regra divergem na primeira mudança');
  ok('as duas rotas do rateio passam pelo dono',
    /function webSalvarRateioLote[\s\S]{0,1600}salvarRateioLote_\(/.test(fonte) &&
    /function aplicarPaletesNaCompetencia_[\s\S]{0,900}salvarRateioLote_\(/.test(fonte));
  ok('o relatório está registrado e tem despacho',
    /'Custo por palete': \{/.test(fonte) &&
    /case 'Custo por palete': return relatorioCustoPorPalete_\(/.test(fonte),
    'relatório registrado sem despacho quebra na tela, não no teste');
  ok('o relatório NÃO refaz o rateio do depósito',
    !/function relatorioCustoPorPalete_[\s\S]{0,2000}percentuaisDaCompetencia_\(/.test(fonte),
    'reproduzir o rateio aqui criaria uma segunda verdade');
  ok('paletesDaCompetencia_ não tem herança de mês anterior',
    !/function paletesDaCompetencia_[\s\S]{0,1400}anterior/i.test(fonte),
    'herdar contagem é inventar medição');
  ok('a competência é gravada como texto na aba',
    /COL_PM\.COMPETENCIA, todas\.length, 1\)\.setNumberFormat\('@'\)/.test(fonte),
    '"2026-12" numa célula sem formato texto vira data — já aconteceu duas vezes aqui');
})();

if (falhas) {
  console.log('\n' + falhas + ' FALHA(S) de ' + provas);
  process.exit(1);
}
console.log('\nTUDO OK: ' + provas + ' provas');
