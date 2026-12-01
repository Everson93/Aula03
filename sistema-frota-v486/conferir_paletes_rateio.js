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

// A planilha de ORIGEM que o usuário manda importar. Devolve os valores
// exatamente como o Sheets devolveria: número é número, texto é texto.
let ORIGEM = {};
function folha(nome, linhas) {
  return {
    getName: function () { return nome; },
    getLastRow: function () { return linhas.length; },
    getLastColumn: function () {
      return linhas.reduce(function (m, l) { return Math.max(m, l.length); }, 0);
    },
    getRange: function (linha, coluna, nL, nC) {
      return { getValues: function () {
        const saida = [];
        for (let i = 0; i < nL; i++) {
          const l = linhas[linha - 1 + i] || [];
          const fatia = [];
          for (let j = 0; j < nC; j++) fatia.push(l[coluna - 1 + j] === undefined ? '' : l[coluna - 1 + j]);
          saida.push(fatia);
        }
        return saida;
      } };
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
  SpreadsheetApp: {
    getActiveSpreadsheet: () => null, flush: () => {},
    openById: function (id) {
      if (!ORIGEM[id]) throw new Error('não tem permissão ou não existe: ' + id);
      const abas = ORIGEM[id];
      return {
        getSheets: function () { return Object.keys(abas).map(function (n) { return folha(n, abas[n]); }); },
        getSheetByName: function (n) { return abas[n] ? folha(n, abas[n]) : null; },
      };
    },
  },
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
    colunasDePaletes_, quantidadeDeCelula_, ehLinhaDeTotal_, lerPlanilhaPaletes_,
    lerLayoutViagensPorLoja_, centroDoCodigoDeLoja_, escolherAbaPaletes_,
    chaveTextoSimples_,
    webPaletesAnalisarPlanilha, webPaletesImportarPlanilha,
    LIMITE_LINHAS_PLANILHA_PALETES_,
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
  // Colunas: 0 centro, 1 paletes, 2 próprios, 3 terceiros, 4 custo,
  // 5 R$/palete próprio, 6 % dos paletes.
  ok('R$/palete da LOJA 01 = 5000/100 = 50', linha('LOJA 01')[5] === 50,
    JSON.stringify(linha('LOJA 01')));
  ok('R$/palete da LOJA 02 = 6000/200 = 30', linha('LOJA 02')[5] === 30);
  ok('loja sem palete fica com R$/palete VAZIO, não zero',
    linha('LOJA 03')[5] === null,
    'zero diria "custa nada por palete"; o que se sabe é que ninguém contou');
  ok('e o % dos paletes também fica vazio', linha('LOJA 03')[6] === null);
  ok('o total geral divide custo total por paletes PRÓPRIOS',
    Math.abs(rel.totais[5] - 12000 / 300) < 1e-9, String(rel.totais[5]));
  // Linha antiga, sem a separação gravada: o resgate faz os próprios valerem
  // o total, senão o R$/palete sumiria de toda loja importada antes da V4.52.
  ok('linha sem separação conta como frota própria', linha('LOJA 01')[2] === 100,
    JSON.stringify(linha('LOJA 01')));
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

console.log('\n6b. O R$/palete divide pelos PRÓPRIOS');
(function () {
  montar();
  // Loja atendida quase só por terceiro: 5 próprios, 1.547 de terceiros.
  const l = new Array(ctx.TOTAL_COL_PM).fill('');
  l[ctx.COL_PM.COMPETENCIA - 1] = '2026-12';
  l[ctx.COL_PM.CENTRO - 1] = 'LOJA 01';
  l[ctx.COL_PM.PALETES - 1] = 1552;
  l[ctx.COL_PM.PROPRIOS - 1] = 5;
  l[ctx.COL_PM.TERCEIROS - 1] = 1547;
  PM = [l];
  const lr = new Array(40).fill(0);
  lr[ctx.R_.CENTRO] = 'LOJA 01'; lr[ctx.R_.TOTAL] = 500;
  RESUMO = [lr];
  limparCaches();
  const rel = ctx.relatorioCustoPorPalete_('', '', '');
  const linha = rel.linhas.filter(x => x[0] === 'LOJA 01')[0];
  ok('os três números aparecem', linha[1] === 1552 && linha[2] === 5 && linha[3] === 1547,
    JSON.stringify(linha));
  ok('R$/palete = 500/5 = 100, e não 500/1552',
    linha[5] === 100, String(linha[5]) +
    ' — dividir pelo total faria a loja atendida por terceiro parecer baratíssima');
  ok('e o resgate NÃO dispara quando há terceiros medidos', linha[2] === 5,
    'transformar 1.547 de terceiros em próprios seria inventar medição');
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

console.log('\n8. Ler de outra planilha');
const LINK = 'https://docs.google.com/spreadsheets/d/1aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789abcd/edit';
(function () {
  montar(); limparCaches();
  ORIGEM = { '1aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789abcd': { 'Romaneio': [
    ['ROMANEIO DE CARGA — DEZEMBRO'],
    [],
    ['Data', 'Loja destino', 'Motorista', 'Paletes'],
    ['01/12/2026', 'LOJA 01', 'Fulano', 40],
    ['02/12/2026', 'LOJA 02', 'Beltrano', 300],
    ['03/12/2026', 'LOJA 01', 'Fulano', 60],
    ['', 'TOTAL', '', 400],
  ] } };
  const r = ctx.lerPlanilhaPaletes_(LINK, '');
  ok('acha o cabeçalho mesmo fora da linha 1', r.ok === true && r.colunas.detectado === true,
    JSON.stringify(r.colunas));
  ok('e diz quais colunas leu',
    r.colunas.rotuloLoja === 'Loja destino' && r.colunas.rotuloQtd === 'Paletes',
    JSON.stringify(r.colunas));
  ok('ignora a coluna Motorista no meio', r.total === 400, String(r.total));
  ok('a mesma loja em duas viagens SOMA',
    r.itens.filter(i => i.centro === 'LOJA 01')[0].paletes === 100,
    JSON.stringify(r.itens) + ' — romaneio traz a loja uma vez por viagem');
  ok('a linha TOTAL não vira loja', r.quantidade === 2, JSON.stringify(r.itens));
  // Sem a guarda, "TOTAL" não vira loja — vira "loja fora do cadastro", e a
  // tela pede ao operador que confira uma linha que nunca foi loja. Cada item
  // falso nessa lista é uma conferência à toa, e é assim que a lista deixa de
  // ser lida.
  ok('e também não aparece como loja fora do cadastro',
    r.semCadastro.indexOf('TOTAL') === -1, JSON.stringify(r.semCadastro));

  // Sem cabeçalho reconhecível: cai em A e B, e AVISA que foi palpite.
  ORIGEM = { '1aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789abcd': { 'Plan1': [
    ['LOJA 01', 40], ['LOJA 02', 60],
  ] } };
  const semCab = ctx.lerPlanilhaPaletes_(LINK, '');
  ok('sem cabeçalho, lê A e B', semCab.total === 100, String(semCab.total));
  ok('e marca que NÃO detectou', semCab.colunas.detectado === false,
    'importar um palpite sem avisar levaria o rateio inteiro junto');

  // Cabeçalho exige as duas colunas na MESMA linha.
  ORIGEM = { '1aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789abcd': { 'Plan1': [
    ['Loja'], ['x'], ['Paletes'], ['LOJA 01', 40],
  ] } };
  ok('"loja" numa linha e "paletes" noutra NÃO é cabeçalho',
    ctx.lerPlanilhaPaletes_(LINK, '').colunas.detectado === false,
    'duas colunas que não se correspondem leriam dados trocados');

  // Loja fora do cadastro e linha ilegível.
  ORIGEM = { '1aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789abcd': { 'Plan1': [
    ['Loja', 'Paletes'], ['LOJA 01', 40], ['LOJA 99', 10], ['LOJA 02', 'n/d'],
  ] } };
  const parcial = ctx.lerPlanilhaPaletes_(LINK, '');
  ok('loja fora do cadastro é recusada e listada',
    parcial.total === 40 && parcial.semCadastro.indexOf('LOJA 99') !== -1, JSON.stringify(parcial));
  ok('linha sem quantidade legível é ignorada, não vira zero',
    parcial.totalIgnoradas === 1 && parcial.quantidade === 1, JSON.stringify(parcial));

  // Escolha de aba.
  ORIGEM = { '1aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789abcd': {
    'Capa': [['nada aqui']],
    'Dezembro': [['Loja', 'Paletes'], ['LOJA 02', 77]],
  } };
  ok('sem aba informada, lê a PRIMEIRA', ctx.lerPlanilhaPaletes_(LINK, '').aba === 'Capa');
  ok('com aba informada, lê aquela', ctx.lerPlanilhaPaletes_(LINK, 'Dezembro').total === 77);
  const semAba = ctx.lerPlanilhaPaletes_(LINK, 'Janeiro');
  ok('aba inexistente recusa e lista as que existem',
    semAba.ok === false && /Capa/.test(semAba.mensagem) && /Dezembro/.test(semAba.mensagem),
    semAba.mensagem);

  ok('link sem ID recusa com instrução',
    (function () { const r = ctx.lerPlanilhaPaletes_('abc', ''); return !r.ok && /link/i.test(r.mensagem); })());
  ok('planilha inacessível recusa explicando',
    (function () {
      const r = ctx.lerPlanilhaPaletes_('https://docs.google.com/spreadsheets/d/0000000000000000000000000000/edit', '');
      return !r.ok && /não consegui abrir/i.test(r.mensagem) && /Planilhas Google/.test(r.mensagem);
    })());
})();

console.log('\n9. Número da célula, não da colagem');
(function () {
  // A heurística de separador decimal existe para TEXTO colado. Aplicada a um
  // número de verdade ela erra: 1.234 vira 1234, porque três casas depois do
  // ponto parecem separador de milhar.
  ok('célula numérica 1.234 continua 1,234', ctx.quantidadeDeCelula_(1.234) === 1.234,
    String(ctx.quantidadeDeCelula_(1.234)));
  ok('TEXTO "1.234" é mil duzentos e trinta e quatro', ctx.quantidadeDeCelula_('1.234') === 1234,
    String(ctx.quantidadeDeCelula_('1.234')));
  ok('célula numérica inteira passa igual', ctx.quantidadeDeCelula_(400) === 400);
  ok('texto vazio é nulo, não zero', ctx.quantidadeDeCelula_('') === null);
  ok('texto ilegível é nulo', ctx.quantidadeDeCelula_('n/d') === null);
  ok('zero é zero, não nulo', ctx.quantidadeDeCelula_(0) === 0,
    '0 tratado como nulo faria a loja que não recebeu nada sumir do arquivo');
  ok('TOTAL é linha de total', ctx.ehLinhaDeTotal_('TOTAL GERAL') === true);
  ok('e "Total Shop" não é loja chamada Total... mas LOJA 01 não é total',
    ctx.ehLinhaDeTotal_('LOJA 01') === false);
})();

console.log('\n10. Prévia antes de gravar');
(function () {
  montar(); limparCaches();
  ORIGEM = { '1aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789abcd': { 'Plan1': [
    ['Loja', 'Paletes'], ['LOJA 01', 100], ['LOJA 02', 300],
  ] } };
  const previa = ctx.webPaletesAnalisarPlanilha('tk', LINK, '');
  ok('a prévia traz o total para conferir', previa.ok === true && previa.total === 400);
  ok('e NÃO grava nada', PM.length === 0 && diario.gravados === null,
    'num arquivo que o usuário não digitou, conferir antes é obrigatório');
  ok('traz amostra das linhas lidas', (previa.amostra || []).length === 2,
    JSON.stringify(previa.amostra));

  const r = ctx.webPaletesImportarPlanilha('tk', LINK, '', '2026-12');
  ok('confirmando, grava e aplica no rateio',
    r.ok === true && PM.length === 2 && diario.gravados !== null, JSON.stringify(r.mensagem));
  ok('e o Log guarda de qual planilha e aba veio',
    diario.log.some(l => /1aBcDeFgHiJkLmNoPqRsTuVwXyZ/.test(l) && /Plan1/.test(l)),
    JSON.stringify(diario.log));
  ok('a mensagem diz a aba e o de-para do rateio',
    /Plan1/.test(r.mensagem) && /→/.test(r.mensagem), r.mensagem);

  montar(); limparCaches();
  ORIGEM = { '1aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789abcd': { 'Plan1': [
    ['Loja', 'Paletes'], ['LOJA 99', 100],
  ] } };
  const nada = ctx.webPaletesImportarPlanilha('tk', LINK, '', '2026-12');
  ok('nenhuma loja do cadastro: não grava e diz qual coluna leu',
    nada.ok === false && PM.length === 0 && /Loja/.test(nada.mensagem), nada.mensagem);
})();

console.log('\n11. O arquivo DE VERDADE do usuário');
// Fixture extraído do Paletes_Novembro_2026.xlsx que ele mandou, aba "Viagens
// por loja". Prova contra o arquivo real, não contra o que eu imaginei que um
// romaneio seria — foi justamente essa diferença que invalidou a primeira
// versão do importador.
(function () {
  const real = JSON.parse(fs.readFileSync('fixture_paletes_novembro.json', 'utf8'));
  // O cadastro real: Loja 01..19 e COMBO 01..09 recebem; depósito e ADM não.
  CENTROS = [];
  for (let i = 1; i <= 19; i++) CENTROS.push(['Loja ' + ('0' + i).slice(-2), 0, 'SIM']);
  for (let i = 1; i <= 9; i++) CENTROS.push(['COMBO ' + ('0' + i).slice(-2), 0, 'SIM']);
  CENTROS.push(['DEPÓSITO', 0, 'NAO'], ['EMPILHADEIRAS', 0, 'NAO'], ['ADM Central', 0, 'NAO']);
  PM = []; RM = []; BASE = 'DEPÓSITO,EMPILHADEIRAS';
  diario.log.length = 0; diario.ordem.length = 0; diario.gravados = null; diario.espelhado = null;
  limparCaches();

  const ID = '1aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789abcd';
  ORIGEM = {}; ORIGEM[ID] = {
    // A PRIMEIRA aba do arquivo dele é o layout lado a lado, que leitor nenhum
    // entende. Se o sistema pegasse "a primeira", leria o arquivo errado calado.
    'Paletes': [
      ['CD - Paletes Transportados - Frota Propria', '', '', '', 'CD - Paletes Transportados - Vieira'],
      ['Giassi', 'Novembro', 'Total', '', '3º'],
      ['L01', 719, 719, '', 'L01'],
    ],
    'Viagens por loja': real,
  };
  const link = 'https://docs.google.com/spreadsheets/d/' + ID + '/edit';

  const r = ctx.lerPlanilhaPaletes_(link, '');
  ok('escolhe a aba certa sozinho, e NÃO a primeira', r.aba === 'Viagens por loja',
    'leu "' + r.aba + '" — a primeira aba é o layout lado a lado e seria lida errada em silêncio');
  ok('reconhece o layout rico', r.layout === 'viagens-por-loja', r.layout);
  ok('as 28 lojas casam com o cadastro', r.quantidade === 28,
    r.quantidade + ' lojas • sem par: ' + JSON.stringify(r.semCadastro));
  ok('nenhuma loja fica sem par', r.semCadastro.length === 0, JSON.stringify(r.semCadastro));
  ok('a linha TOTAL não entra', !r.itens.some(i => /total/i.test(i.centro)), JSON.stringify(r.semCadastro));

  // Os três totais conferidos contra o próprio arquivo.
  ok('paletes total = 28.203', r.total === 28203, String(r.total));
  ok('frota própria = 22.405', r.proprios === 22405, String(r.proprios));
  ok('terceiros (Vieira) = 5.798', r.terceiros === 5798, String(r.terceiros));
  ok('próprios + terceiros fecham no total', r.proprios + r.terceiros === r.total,
    r.proprios + ' + ' + r.terceiros + ' ≠ ' + r.total);

  // L01 -> "Loja 01" e CB08 -> "COMBO 08". A coluna de NOME do arquivo traz
  // "Loja 1" e "CB8", que não casariam: é o CÓDIGO que resolve.
  const l01 = r.itens.filter(i => i.centro === 'Loja 01')[0];
  ok('L01 virou "Loja 01"', !!l01, JSON.stringify(r.itens.slice(0, 3)));
  ok('e trouxe os números dela', l01 && l01.paletes === 1092 && l01.proprios === 1092 &&
    l01.terceiros === 0, JSON.stringify(l01));
  const cb08 = r.itens.filter(i => i.centro === 'COMBO 08')[0];
  ok('CB08 virou "COMBO 08"', !!cb08 && cb08.paletes === 887, JSON.stringify(cb08));

  // A Loja 08 é o caso que decidiu o driver: 5 próprios contra 1.547 da Vieira.
  const l08 = r.itens.filter(i => i.centro === 'Loja 08')[0];
  ok('Loja 08: 5 próprios e 1.547 de terceiros',
    l08 && l08.proprios === 5 && l08.terceiros === 1547, JSON.stringify(l08));
  ok('e viagens e KM vieram junto', l08 && l08.viagens === 67 && l08.km === 48280,
    JSON.stringify(l08));

  // Aplicar: o driver é o TOTAL, decisão do usuário.
  const efeito = ctx.webPaletesImportarPlanilha('tk', link, '', '2026-12');
  ok('importa e aplica no rateio', efeito.ok === true && PM.length === 28,
    JSON.stringify(efeito.mensagem));
  const pctL08 = (diario.gravados.itens.filter(i => i.centro === 'Loja 08')[0] || {}).percentual;
  ok('a Loja 08 fica com ~5,5% do depósito, pelo TOTAL',
    Math.abs(pctL08 - 1552 / 28203) < 1e-9,
    String(pctL08) + ' — por "só própria" ela ficaria com 5/22405, quase zero');
  const soma = diario.gravados.itens.reduce((t, i) => t + i.percentual, 0);
  ok('e os percentuais somam 100%', Math.abs(soma - 1) < 1e-9, String(soma));

  // A Loja 14 é atendida SÓ por terceiro: própria = 0, Vieira = 1.069. É o caso
  // que separa "não tem separação gravada" de "tem separação e a própria é
  // zero". Tratar os dois igual transformaria 1.069 de terceiros em próprios.
  const l14 = ctx.paletesDaCompetencia_('2026-12').itens.filter(i => i.centro === 'Loja 14')[0];
  ok('Loja 14 fica com 0 próprios e 1.069 de terceiros',
    l14 && l14.proprios === 0 && l14.terceiros === 1069, JSON.stringify(l14));
  ok('e o total da competência não dobra os de terceiro',
    ctx.paletesDaCompetencia_('2026-12').proprios === 22405,
    String(ctx.paletesDaCompetencia_('2026-12').proprios) + ' — o resgate da linha antiga ' +
    'não pode disparar onde a separação FOI medida');

  // Cabeçalho com Código e sem Paletes total não é o layout rico: seguir com
  // ele leria a coluna de quantidade como `undefined` e descartaria tudo.
  ORIGEM[ID]['So codigo'] = [['Loja', 'Código', 'Cidade'], ['Loja 1', 'L01', 'Içara']];
  const soCod = ctx.lerPlanilhaPaletes_(link, 'So codigo');
  ok('"Código" sem "Paletes total" NÃO é o layout rico',
    soCod.layout === 'duas-colunas', soCod.layout +
    ' — meia detecção leria a quantidade de lugar nenhum e descartaria o arquivo inteiro');

  // E a aba lado a lado, se ele mandar na marra, não é lida como rica.
  const lado = ctx.lerPlanilhaPaletes_(link, 'Paletes');
  ok('a aba lado a lado NÃO é reconhecida como layout rico',
    lado.layout === 'duas-colunas', lado.layout);
  ok('e avisa que não reconheceu o cabeçalho', lado.colunas.detectado === false,
    'ler seis blocos como duas colunas sem avisar seria o pior desfecho');
})();

console.log('\n12. O mapeamento do código de loja');
(function () {
  const cad = { 'Loja 01': {}, 'COMBO 08': {}, 'DEPÓSITO': {} };
  ok('L01 → Loja 01', ctx.centroDoCodigoDeLoja_('L01', 'Loja 1', cad) === 'Loja 01');
  ok('CB08 → COMBO 08', ctx.centroDoCodigoDeLoja_('CB08', 'CB8', cad) === 'COMBO 08');
  ok('L1 sem zero também', ctx.centroDoCodigoDeLoja_('L1', '', cad) === 'Loja 01');
  ok('minúsculo também', ctx.centroDoCodigoDeLoja_('cb08', '', cad) === 'COMBO 08');
  ok('código sem par devolve null, não adivinha',
    ctx.centroDoCodigoDeLoja_('L77', 'Loja 77', cad) === null,
    'adivinhar loja poria a carga de uma na conta de outra');
  ok('o NOME do arquivo também serve quando casa',
    ctx.centroDoCodigoDeLoja_('', 'DEPÓSITO', cad) === 'DEPÓSITO');
  ok('e o nome "Loja 1" sozinho NÃO casa com "Loja 01"',
    ctx.centroDoCodigoDeLoja_('', 'Loja 1', cad) === null,
    'é por isso que a chave é o código, não o nome');
  ok('acento não atrapalha', ctx.centroDoCodigoDeLoja_('', 'Deposito', cad) === 'DEPÓSITO');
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
  ok('a leitura da planilha tem teto de linhas',
    /const LIMITE_LINHAS_PLANILHA_PALETES_ = \d+;/.test(fonte) &&
    /Math\.min\(sheet\.getLastRow\(\), LIMITE_LINHAS_PLANILHA_PALETES_\)/.test(fonte),
    'planilha com 200 mil linhas estoura os 6 minutos do Apps Script');
  ok('a importação de planilha tem DOIS passos',
    /function webPaletesAnalisarPlanilha/.test(fonte) &&
    /function webPaletesImportarPlanilha/.test(fonte) &&
    !/function webPaletesAnalisarPlanilha[\s\S]{0,900}aplicarPaletesNaCompetencia_/.test(fonte),
    'analisar que grava tira do usuário a única chance de conferir o arquivo');
  ok('célula numérica não passa pela heurística de texto',
    /function quantidadeDeCelula_[\s\S]{0,260}typeof celula === 'number'/.test(fonte),
    '1.234 numérico viraria 1234');
  ok('a competência é gravada como texto na aba',
    /COL_PM\.COMPETENCIA, todas\.length, 1\)\.setNumberFormat\('@'\)/.test(fonte),
    '"2026-12" numa célula sem formato texto vira data — já aconteceu duas vezes aqui');
})();

if (falhas) {
  console.log('\n' + falhas + ' FALHA(S) de ' + provas);
  process.exit(1);
}
console.log('\nTUDO OK: ' + provas + ' provas');
