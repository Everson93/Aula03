/**
 * Prova do ajuste de KM em mês anterior (V4.50).
 *
 * O portão recusava QUALQUER leitura datada antes do período aberto, mandando
 * reabrir o mês. Duas coisas estavam colapsadas numa:
 *
 *   - mês anterior que NÃO foi fechado não tem lacre nenhum: recusar era atrito
 *     puro, não havia o que proteger;
 *   - mês FECHADO tem lacre, e o KM entra nele ('O|data|placa|km').
 *
 * Mesmo no mês fechado a trava não precisa ser a dos lançamentos: corrigir um KM
 * não mexe em dinheiro. O que muda é o KM rodado e os indicadores que dependem
 * dele — nos DOIS meses, porque uma leitura errada no fim do mês N erra o N e o
 * N+1.
 *
 * O defeito que esta suíte existe para pegar é o RE-SELO lendo a base antes da
 * escrita. Reselar com o cache antigo gravaria o hash do estado ANTERIOR, e o
 * lacre passaria a divergir justamente por causa do re-selo — a mesma família do
 * cache que escondia o lançamento do Resumo na V4.43. É o pior desfecho
 * possível: silencioso, e detectado meses depois como adulteração.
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

// ------------------------------------------------- planilha falsa
let ODO = [];       // [data, placa, km]
let HIST = [];      // [competência, total, qtd, hash, fechado em, origem]
const diario = { log: [], flushes: 0 };

function aba(nome, dados, largura) {
  return {
    getName: () => nome,
    getLastRow: function () { return dados.length + 1; },
    getLastColumn: function () { return largura; },
    getMaxColumns: function () { return largura; },
    getMaxRows: function () { return dados.length + 100; },
    insertColumnsAfter: function () { return this; },
    getRange: function (linha, coluna, nL, nC) {
      nL = nL || 1; nC = nC || 1;
      if (linha < 2) throw new Error(nome + ': intervalo invade o cabeçalho');
      if (linha + nL - 1 > dados.length + 1) {
        throw new Error(nome + ': intervalo passa da última linha');
      }
      return {
        getValues: function () {
          const saida = [];
          for (let i = 0; i < nL; i++) {
            const l = dados[linha - 2 + i];
            const fatia = [];
            for (let j = 0; j < nC; j++) fatia.push(l[coluna - 1 + j] === undefined ? '' : l[coluna - 1 + j]);
            saida.push(fatia);
          }
          return saida;
        },
        getDisplayValues: function () {
          return this.getValues().map(l => l.map(x => String(x == null ? '' : x)));
        },
        setValue: function (v) { dados[linha - 2][coluna - 1] = v; return this; },
        setValues: function (vs) {
          vs.forEach(function (lv, i) { lv.forEach(function (x, j) { dados[linha - 2 + i][coluna - 1 + j] = x; }); });
          return this;
        },
        setNumberFormat: function () { return this; },
      };
    },
    deleteRow: function (linha) { dados.splice(linha - 2, 1); },
  };
}

const ctx = {
  console: { log: () => {}, error: () => {} },
  Utilities: {
    getUuid: () => 'aaaaaaaa-bbbb',
    DigestAlgorithm: { SHA_256: 'SHA_256' },
    Charset: { UTF_8: 'UTF_8' },
    // Hash DE VERDADE em espírito: muda quando a entrada muda. Um duplê que
    // devolvesse constante faria a prova do re-selo passar sem reselar nada.
    computeDigest: function (_alg, texto) {
      let h1 = 0x811c9dc5, h2 = 0x01000193;
      for (let i = 0; i < texto.length; i++) {
        h1 = ((h1 ^ texto.charCodeAt(i)) * 16777619) >>> 0;
        h2 = ((h2 + texto.charCodeAt(i) * (i + 7)) * 2246822519) >>> 0;
      }
      const bytes = [];
      for (let i = 0; i < 4; i++) bytes.push((h1 >>> (i * 8)) & 255);
      for (let i = 0; i < 4; i++) bytes.push((h2 >>> (i * 8)) & 255);
      return bytes;
    },
    formatDate: function (d, _tz, padrao) {
      const z = n => ('0' + n).slice(-2);
      if (padrao === 'yyyy-MM-dd') return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());
      if (padrao === 'yyyy-MM') return d.getFullYear() + '-' + z(d.getMonth() + 1);
      return z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear();
    },
  },
  PropertiesService: { getDocumentProperties: () => ({ getProperty: () => null, setProperty: () => {}, deleteProperty: () => {} }),
                       getScriptProperties: () => ({ getProperty: () => null, setProperty: () => {}, deleteProperty: () => {} }) },
  SpreadsheetApp: { getActiveSpreadsheet: () => null, flush: function () { diario.flushes++; } },
  CacheService: { getScriptCache: () => ({ get: () => null, put: () => {}, remove: () => {}, removeAll: () => {} }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {} }) },
};
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('Codigo.gs', 'utf8') + `
  Object.assign(globalThis, { situacaoLeituraPeriodoAnterior_, textoLeituraMesFechado_,
    reselarCompetencia_, textoSeloRecalculado_, ajustarLeituraOdometro_,
    excluirLeituraOdometro_, snapshotIntegridadeBase_, auditarIntegridadeHistorico_,
    hashIntegridade_, ABAS, L_ });
  exigirExecucaoLeitura_ = function () {};
  exigirExecucaoMutacao_ = function () {};
  autorizarContextoWeb_ = function () {};
  timezone_ = function () { return 'America/Sao_Paulo'; };
  emailContextoAtual_ = function () { return 'operador@giassi.com.br'; };
  registrarLog_ = function (a, b) { __diario.log.push(a + ' | ' + b); };
  invalidarCacheSaude_ = function () {};
  // Mes civil, como o usuario passou a fechar. Sem isto mesCompetenciaDaData_
  // usaria o corte 25 e jogaria 28/11 para a competencia de DEZEMBRO — e a
  // prova do mes fechado passaria a medir outra coisa.
  param_ = function (n) {
    if (n === 'MES_REFERENCIA') return '2026-12';
    if (n === 'DIA_FIM_PERIODO') return 31;
    if (n === 'DIA_INICIO_PERIODO') return 1;
    return '';
  };
  paramOuPadrao_ = function (n, padrao) { return param_(n) || padrao; };
  invalidarCacheInicio_ = function () {};
  quantidadeLancamentosReais_ = function () { return 0; };
  // O periodo aberto e dezembro/2026 (01/12 a 31/12): mes civil, como o
  // usuario passou a fechar.
  periodoAtual_ = function () {
    return { inicio: new Date(2026, 11, 1, 0, 0, 0, 0), fim: new Date(2026, 11, 31, 23, 59, 59, 999) };
  };
  // Nao ha percurso alto nestas provas: o que se mede aqui e o portao do mes,
  // nao a guarda do digito a mais, que tem suite propria.
  avaliarPercursoAlto_ = function () { return { alto: false }; };
  ss_ = function () { return {
    getSpreadsheetTimeZone: function () { return 'America/Sao_Paulo'; },
    getSheetByName: function (n) { return __aba(n); },
  }; };
  aba_ = function (n) { return __aba(n); };
  lerOdometro_ = function () {
    if (__cacheOdo() === null) __porCache(__odo().map(function (l) { return l.slice(); }));
    return __cacheOdo();
  };
  invalidarCacheOdometro_ = function () { __porCache(null); };
`, ctx);

let CACHE_ODO = null;
ctx.__diario = diario;
ctx.__odo = function () { return ODO; };
ctx.__cacheOdo = function () { return CACHE_ODO; };
ctx.__porCache = function (v) { CACHE_ODO = v; };
ctx.__aba = function (nome) {
  if (nome === ctx.ABAS.ODOMETRO) return aba(nome, ODO, 3);
  if (nome === ctx.ABAS.HISTORICO) return aba(nome, HIST, 6);
  return null;
};
const D = vm.runInContext('(function (a, m, d) { return new Date(a, m - 1, d); })', ctx);

function montar(fechadas) {
  ODO = [
    [D(2026, 11, 28), 'AAA 0001', 80000],   // novembro — a leitura errada
    [D(2026, 11, 30), 'AAA 0001', 81000],
    [D(2026, 12, 5), 'AAA 0001', 82000],    // dezembro, período aberto
    [D(2026, 10, 20), 'AAA 0001', 70000],   // outubro
  ];
  HIST = (fechadas || []).map(function (m) {
    return [m, 100000, 500, 'hash-antigo-' + m, D(2026, 12, 1), 'fechamento automático'];
  });
  CACHE_ODO = null;
  diario.log.length = 0; diario.flushes = 0;
}

function selar(mes) {
  // Sela de verdade: grava no Histórico o hash que a base tem AGORA.
  const atual = ctx.snapshotIntegridadeBase_()[mes] || { hash: ctx.hashIntegridade_('') };
  for (let i = 0; i < HIST.length; i++) if (HIST[i][0] === mes) HIST[i][3] = atual.hash;
}

console.log('\n1. Que data permite o quê');
(function () {
  montar(['2026-11']);
  ok('data do período aberto: livre',
    ctx.situacaoLeituraPeriodoAnterior_('2026-12-05').livre === true);
  ok('mês anterior FECHADO: pede confirmação',
    ctx.situacaoLeituraPeriodoAnterior_('2026-11-28').fechado === true);
  ok('mês anterior NÃO fechado: livre, sem confirmação nenhuma',
    ctx.situacaoLeituraPeriodoAnterior_('2026-10-20').livre === true,
    'recusar um mês sem lacre era atrito puro — é o caso mais comum do usuário');
  montar([]);
  ok('sem nenhum mês fechado, novembro também fica livre',
    ctx.situacaoLeituraPeriodoAnterior_('2026-11-28').livre === true,
    'o portão tem de olhar o LACRE, não o calendário');
  ok('data inválida não inventa trava',
    ctx.situacaoLeituraPeriodoAnterior_('xx').livre === true);
})();

console.log('\n2. Mês anterior sem lacre: ajusta direto');
(function () {
  montar([]);
  const r = ctx.ajustarLeituraOdometro_({ placa: 'AAA 0001', data: '2026-11-28', km: 80000 }, 80500);
  ok('aceita sem pedir confirmação', r.ok === true, JSON.stringify(r));
  ok('e grava o KM novo', ODO[0][2] === 80500, String(ODO[0][2]));
  ok('não fala de lacre nenhum', !/lacre/i.test(r.mensagem), r.mensagem);
  ok('não manda reabrir o mês', !/[Rr]eabra/.test(r.mensagem), r.mensagem);
})();

console.log('\n3. Mês fechado: confirma uma vez, e o lacre é refeito');
(function () {
  montar(['2026-11']); selar('2026-11');
  const antes = HIST[0][3];
  const ref = { placa: 'AAA 0001', data: '2026-11-28', km: 80000 };

  let r = ctx.ajustarLeituraOdometro_(ref, 80500);
  ok('sem confirmar, recusa e explica', r.ok === false && r.mesFechado === true, JSON.stringify(r));
  ok('o KM NÃO foi gravado na recusa', ODO[0][2] === 80000, String(ODO[0][2]));
  ok('a explicação diz que R$ não muda',
    /Nenhum valor em R\$ muda/.test(r.mensagem), r.mensagem);
  ok('e que os DOIS meses mudam de KM',
    r.mensagem.indexOf('2026-11') !== -1 && r.mensagem.indexOf('2026-12') !== -1,
    r.mensagem + ' — uma leitura errada no fim do mês erra o mês e o seguinte');
  ok('e que não precisa reabrir', /[Nn]ão é preciso reabrir/.test(r.mensagem), r.mensagem);

  r = ctx.ajustarLeituraOdometro_(ref, 80500, false, true);
  ok('confirmando, grava', r.ok === true && ODO[0][2] === 80500, JSON.stringify(r));
  ok('o lacre de novembro mudou', HIST[0][3] !== antes, 'antes ' + antes + ' • agora ' + HIST[0][3]);
  ok('e a mensagem diz que foi recalculado',
    /Lacre de 2026-11 recalculado/.test(r.mensagem), r.mensagem);
  ok('a origem no Histórico guarda o de-para',
    /KM ajustado/.test(String(HIST[0][5])) && /80\.000.*80\.500/.test(String(HIST[0][5])),
    String(HIST[0][5]));
  ok('e quem fez', /operador@giassi\.com\.br/.test(String(HIST[0][5])), String(HIST[0][5]));
  ok('a origem do fechamento não foi apagada',
    /fechamento automático/.test(String(HIST[0][5])), String(HIST[0][5]));
  ok('o de-para também está no Log',
    diario.log.some(l => /Odômetro alterado/.test(l)) &&
    diario.log.some(l => /Lacre recalculado/.test(l)), JSON.stringify(diario.log));
})();

console.log('\n4. O lacre novo confere com a base — é a prova do cache');
// Se o re-selo lesse o odômetro ANTES da escrita (ou com o cache de execução
// ainda cheio), gravaria o hash do estado anterior: a Auditoria passaria a
// acusar adulteração de novembro justamente por causa da correção. Silencioso,
// e descoberto meses depois.
(function () {
  montar(['2026-11']); selar('2026-11');
  const ref = { placa: 'AAA 0001', data: '2026-11-28', km: 80000 };
  ctx.ajustarLeituraOdometro_(ref, 80500, false, true);
  const auditoria = ctx.auditarIntegridadeHistorico_();
  ok('a Auditoria não aponta divergência depois do ajuste',
    auditoria.divergencias.length === 0,
    'divergiu em ' + JSON.stringify(auditoria.divergencias) +
    ' — o lacre foi gravado a partir do estado ANTIGO da base');
  ok('e o flush aconteceu antes de ler', diario.flushes >= 1, String(diario.flushes));

  // A Auditoria está VIVA: uma edição que NÃO passa pelo sistema continua
  // sendo acusada. Sem esta metade, reselar com qualquer lixo passaria.
  ODO[1][2] = 99999;
  CACHE_ODO = null;
  const depois = ctx.auditarIntegridadeHistorico_();
  ok('edição digitada direto na aba continua sendo acusada',
    depois.divergencias.indexOf('2026-11') !== -1, JSON.stringify(depois.divergencias));
})();

console.log('\n5. Excluir leitura segue a mesma regra');
(function () {
  montar(['2026-11']); selar('2026-11');
  const ref = { placa: 'AAA 0001', data: '2026-11-28', km: 80000 };
  let r = ctx.excluirLeituraOdometro_(ref);
  ok('sem confirmar, recusa', r.ok === false && r.mesFechado === true, JSON.stringify(r));
  ok('a leitura continua lá', ODO.length === 4, String(ODO.length));
  ok('o texto fala de excluir, não de alterar KM',
    /excluir a leitura/.test(r.mensagem), r.mensagem);
  r = ctx.excluirLeituraOdometro_(ref, true);
  ok('confirmando, exclui', r.ok === true && ODO.length === 3, JSON.stringify(r));
  ok('e o lacre também é refeito', /Lacre de 2026-11 recalculado/.test(r.mensagem), r.mensagem);
  ok('a Auditoria fica limpa', ctx.auditarIntegridadeHistorico_().divergencias.length === 0);
  montar([]);
  r = ctx.excluirLeituraOdometro_({ placa: 'AAA 0001', data: '2026-10-20', km: 70000 });
  ok('mês sem lacre exclui direto', r.ok === true && ODO.length === 3, JSON.stringify(r));
})();

console.log('\n6. Quando o re-selo não dá: o aviso é alto');
// Calar aqui seria o pior desfecho: o KM mudou, o lacre não, e a Auditoria
// acusaria adulteração meses depois sem ninguém lembrar da correção.
//
// "Fechada" é DERIVADO do Histórico, então competência fechada sem linha no
// Histórico não existe — a primeira versão desta prova media o impossível. O
// que sobra é a corrida: a aba sair debaixo da execução entre o portão e o
// re-selo. Os três desfechos da mensagem são provados direto.
(function () {
  const sit = { fechado: true, mes: '2026-11' };
  // Formatador que LANÇA é defeito, não motivo para a suíte morrer: um arquivo
  // que cai produz zero linhas de FALHA e passa por aprovação para quem conta
  // linhas em vez de ler o código de saída. Toda chamada passa por aqui.
  function selo_(situacao, s) {
    try { return ctx.textoSeloRecalculado_(situacao, s); }
    catch (e) { return 'EXPLODIU: ' + e.message; }
  }
  ok('mês aberto: nada sobre lacre', selo_({ livre: true }, null) === '');
  const bom = selo_(sit, { ok: true, hash: 'abcdef012345678' });
  ok('re-selo ok: diz o mês e o hash',
    /Lacre de 2026-11 recalculado \(abcdef012345/.test(bom), bom);
  const ruim = selo_(sit, { ok: false, mensagem: 'Histórico não encontrado.' });
  ok('re-selo falhou: avisa em maiúsculas',
    /ATENÇÃO/.test(ruim) && /NÃO foi recalculado/.test(ruim), ruim);
  ok('e diz que a Auditoria vai apontar', /Auditoria vai apontar/.test(ruim), ruim);
  ok('e cita o motivo', /Histórico não encontrado/.test(ruim), ruim);
  // Formatador que LANÇA é defeito, não motivo para a suíte morrer: um arquivo
  // que cai produz zero linhas de FALHA e passa por aprovação para quem conta
  // linhas em vez de ler o código de saída.
  const semSelo = selo_(sit, null);
  ok('selo ausente não vira silêncio nem "ok"', /ATENÇÃO/.test(semSelo),
    semSelo + ' — null tratado como sucesso esconderia exatamente o caso que importa');

  // A corrida: a aba Histórico responde ao portão e desaparece antes do re-selo.
  montar(['2026-11']); selar('2026-11');
  let acessos = 0;
  const abaNormal = ctx.__aba;
  ctx.__aba = function (nome) {
    if (nome === ctx.ABAS.HISTORICO && ++acessos > 1) return null;
    return abaNormal(nome);
  };
  const r = ctx.ajustarLeituraOdometro_(
    { placa: 'AAA 0001', data: '2026-11-28', km: 80000 }, 80500, false, true);
  ctx.__aba = abaNormal;
  ok('o KM é gravado mesmo assim', r.ok === true && ODO[0][2] === 80500, JSON.stringify(r));
  ok('e a mensagem avisa que o lacre ficou para trás',
    /ATENÇÃO/.test(r.mensagem) && /NÃO foi recalculado/.test(r.mensagem), r.mensagem);
})();

console.log('\n7. Regras estáticas');
(function () {
  const fonte = fs.readFileSync('Codigo.gs', 'utf8');
  ok('a trava antiga, que recusava qualquer mês anterior, não existe mais',
    fonte.indexOf('recusarLeituraDePeriodoFechado_') === -1,
    'duas travas convivendo divergem na primeira vez que uma delas mudar');
  const chamadas = (fonte.match(/^\s+const situacao = situacaoLeituraPeriodoAnterior_\(/gm) || []).length;
  ok('ajustar E excluir passam pelo mesmo portão', chamadas === 2,
    chamadas + ' chamada(s) — o defeito que mais voltou neste projeto foi a ' +
    'verificação que cobria um lado de algo que tem dois');
  ok('o re-selo lê a base DEPOIS do flush',
    /function reselarCompetencia_[\s\S]{0,120}SpreadsheetApp\.flush\(\)[\s\S]{0,1600}snapshotIntegridadeBase_\(\)/
      .test(fonte),
    'reselar antes do flush gravaria o hash do estado anterior');
  ok('e depois de invalidar o cache do odômetro',
    /invalidarCacheOdometro_\(\);[\s\S]{0,700}reselarCompetencia_\(/.test(fonte),
    'o cache de execução é o que escondeu o lançamento do Resumo na V4.43');
  ok('os dois web* aceitam a confirmação',
    /function webAjustarOdometro\(token, ref, novoKm, confirmarAlto, confirmarFechado\)/.test(fonte) &&
    /function webExcluirOdometro\(token, ref, confirmarFechado\)/.test(fonte));
  ok('a confirmação é estrita (=== true)',
    (fonte.match(/confirmarFechado === true/g) || []).length >= 2,
    'um valor qualquer vindo da tela não pode valer por confirmação');
  const app = fs.readFileSync('App.html', 'utf8');
  ok('a tela trata mesFechado nos três lugares',
    (app.match(/mesFechado/g) || []).length >= 4,
    'servidor que pergunta e tela que não ouve é recusa sem saída');
})();

if (falhas) {
  console.log('\n' + falhas + ' FALHA(S) de ' + provas);
  process.exit(1);
}
console.log('\nTUDO OK: ' + provas + ' provas');
