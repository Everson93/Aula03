/**
 * Prova da manutenção preventiva.
 *
 * O cálculo é uma função pura — `calcularPreventiva_(veículos, plano, feitas,
 * kmAtual, hoje)` — e isso é o que torna a coisa testável. Aqui se prova o que
 * decide se um caminhão para na estrada:
 *
 *   - qual foi a ÚLTIMA manutenção de cada serviço. Pegar a errada atrasa ou
 *     antecipa a próxima troca sem ninguém perceber;
 *   - vencer por KM, por TEMPO, ou pelos dois — e o que acontece quando só um
 *     dos dois é conhecido;
 *   - a ordem da lista. Quem olha a tela olha as primeiras linhas: se o VENCIDO
 *     não vier antes, a lista existe e não serve.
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

const ctx = {
  console: { log: () => {}, error: () => {} },
  Utilities: { getUuid: () => 'x', formatDate: (d, _t, p) => {
    const z = n => ('0' + n).slice(-2);
    return p === 'yyyy-MM-dd' ? d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate())
      : z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear();
  } },
  PropertiesService: { getDocumentProperties: () => ({ getProperty: () => null, setProperty: () => {} }),
                       getScriptProperties: () => ({ getProperty: () => null, setProperty: () => {} }) },
  SpreadsheetApp: { getActiveSpreadsheet: () => null, flush: () => {} },
  CacheService: { getScriptCache: () => ({ get: () => null, put: () => {}, remove: () => {} }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {} }) },
};
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('Codigo.gs', 'utf8') + `
  Object.assign(globalThis, { calcularPreventiva_, planoDaCategoria_, somarMeses_,
    alertasPreventiva_, situacaoPreventivaAtual_, SITUACAO_PREVENTIVA_,
    AVISO_PREVENTIVA_KM_, AVISO_PREVENTIVA_DIAS_, CATEGORIA_TODAS_, chaveServico_ });
  exigirExecucaoLeitura_ = function () {};
  timezone_ = function () { return 'America/Sao_Paulo'; };
  ss_ = function () { return { getSpreadsheetTimeZone: function () { return 'America/Sao_Paulo'; } }; };
  situacaoPreventivaAtual_ = function () { return __situacao(); };
`, ctx);
const D = vm.runInContext('(function (a, m, d) { return new Date(a, m - 1, d, 12, 0, 0, 0); })', ctx);
let SITUACAO = [];
ctx.__situacao = function () { return SITUACAO; };

const HOJE = D(2026, 12, 1);
const veic = (placa, cat) => ({ placa: placa, descricao: 'Truck', categoria: cat || 'Truck Normal', centro: 'Loja 02' });
const plano = (servico, km, meses, cat) => ({ servico: servico, km: km, meses: meses, categoria: cat || 'TODAS' });
const feita = (placa, servico, data, km) => ({ placa: placa, servico: servico, data: data, km: km });
const S = ctx.SITUACAO_PREVENTIVA_;
function calc(veiculos, p, f, km) {
  return ctx.calcularPreventiva_(veiculos, p, f, km || {}, HOJE);
}
const um = (r, placa, servico) => r.filter(i => i.placa === placa && i.servico === servico)[0];

console.log('\n1. Sem registro é diferente de em dia');
(function () {
  const r = calc([veic('AAA 0001')], [plano('Óleo', 10000, 6)], []);
  ok('serviço nunca feito aparece como SEM REGISTRO',
    r.length === 1 && r[0].situacao === S.SEM_REGISTRO, JSON.stringify(r[0] && r[0].situacao));
  ok('e não finge saber o próximo',
    r[0].proximoKm === null && r[0].proximaData === null, JSON.stringify(r[0]));
})();

console.log('\n2. Vence por KM');
(function () {
  const p = [plano('Óleo', 10000, 0)];
  const f = [feita('AAA 0001', 'Óleo', D(2026, 6, 1), 50000)];
  let r = calc([veic('AAA 0001')], p, f, { 'AAA 0001': { km: 59000 } });
  ok('faltando 1.000 km: A VENCER', um(r, 'AAA 0001', 'Óleo').situacao === S.A_VENCER,
    JSON.stringify(um(r, 'AAA 0001', 'Óleo')));
  r = calc([veic('AAA 0001')], p, f, { 'AAA 0001': { km: 58999 } });
  ok('faltando 1.001 km: EM DIA', um(r, 'AAA 0001', 'Óleo').situacao === S.EM_DIA,
    'a borda do aviso é ' + ctx.AVISO_PREVENTIVA_KM_ + ' km, e tem de ser inclusiva de um lado só');
  r = calc([veic('AAA 0001')], p, f, { 'AAA 0001': { km: 60000 } });
  ok('no km exato da troca: VENCIDA', um(r, 'AAA 0001', 'Óleo').situacao === S.VENCIDA);
  r = calc([veic('AAA 0001')], p, f, { 'AAA 0001': { km: 65000 } });
  ok('passado do ponto: VENCIDA e diz quanto passou',
    um(r, 'AAA 0001', 'Óleo').faltamKm === -5000, JSON.stringify(um(r, 'AAA 0001', 'Óleo').faltamKm));
  // Sem leitura de odômetro não dá para dizer que venceu por km.
  r = calc([veic('AAA 0001')], p, f, {});
  ok('sem leitura de odômetro, não inventa vencimento por km',
    um(r, 'AAA 0001', 'Óleo').situacao === S.EM_DIA &&
    um(r, 'AAA 0001', 'Óleo').faltamKm === null,
    'acusar sem medida poria o operador atrás de um problema que não se sabe se existe');
})();

console.log('\n3. Vence por tempo');
(function () {
  const p = [plano('Revisão', 0, 6)];
  let r = calc([veic('AAA 0001')], p, [feita('AAA 0001', 'Revisão', D(2026, 6, 1), 1)]);
  ok('6 meses depois de 01/06, em 01/12: VENCIDA',
    um(r, 'AAA 0001', 'Revisão').situacao === S.VENCIDA,
    JSON.stringify(um(r, 'AAA 0001', 'Revisão')));
  r = calc([veic('AAA 0001')], p, [feita('AAA 0001', 'Revisão', D(2026, 6, 20), 1)]);
  const i = um(r, 'AAA 0001', 'Revisão');
  ok('vencendo em 20/12: A VENCER quando faltam 19 dias? não',
    i.situacao === S.EM_DIA && i.faltamDias === 19,
    JSON.stringify(i) + ' — a borda é ' + ctx.AVISO_PREVENTIVA_DIAS_ + ' dias');
  r = calc([veic('AAA 0001')], p, [feita('AAA 0001', 'Revisão', D(2026, 6, 16), 1)]);
  ok('faltando 15 dias: A VENCER', um(r, 'AAA 0001', 'Revisão').situacao === S.A_VENCER,
    JSON.stringify(um(r, 'AAA 0001', 'Revisão').faltamDias));

  // 31/01 + 1 mês não pode virar 03/03.
  ok('31/01 + 1 mês = 28/02, não 03/03',
    ctx.somarMeses_(D(2026, 1, 31), 1).getMonth() === 1 &&
    ctx.somarMeses_(D(2026, 1, 31), 1).getDate() === 28,
    ctx.somarMeses_(D(2026, 1, 31), 1).toDateString());
  ok('e em ano bissexto dá 29/02',
    ctx.somarMeses_(D(2024, 1, 31), 1).getDate() === 29,
    ctx.somarMeses_(D(2024, 1, 31), 1).toDateString());
})();

console.log('\n4. Qual manutenção conta: a ÚLTIMA');
(function () {
  const p = [plano('Óleo', 10000, 0)];
  const f = [
    feita('AAA 0001', 'Óleo', D(2026, 1, 10), 10000),
    feita('AAA 0001', 'Óleo', D(2026, 9, 10), 50000),   // a última
    feita('AAA 0001', 'Óleo', D(2026, 5, 10), 30000),
  ];
  const i = um(calc([veic('AAA 0001')], p, f, { 'AAA 0001': { km: 55000 } }), 'AAA 0001', 'Óleo');
  ok('conta a de data mais recente, não a primeira da lista',
    i.ultimoKm === 50000 && i.proximoKm === 60000, JSON.stringify(i.ultimoKm));
  // Duas no MESMO dia: desempata pelo maior KM — é a que aconteceu depois.
  const g = [feita('AAA 0001', 'Óleo', D(2026, 9, 10), 50000),
             feita('AAA 0001', 'Óleo', D(2026, 9, 10), 52000)];
  const j = um(calc([veic('AAA 0001')], p, g, { 'AAA 0001': { km: 55000 } }), 'AAA 0001', 'Óleo');
  ok('no mesmo dia, desempata pelo maior KM', j.ultimoKm === 52000, String(j.ultimoKm));
  // Serviço de OUTRO veículo não conta para este.
  const h = [feita('BBB 0002', 'Óleo', D(2026, 11, 1), 90000)];
  ok('manutenção de outra placa não conta',
    um(calc([veic('AAA 0001')], p, h), 'AAA 0001', 'Óleo').situacao === S.SEM_REGISTRO);
})();

console.log('\n5. O plano por categoria');
(function () {
  const p = [plano('Óleo', 10000, 0, 'TODAS'), plano('Quinta roda', 20000, 0, 'CARRETA NORMAL')];
  let r = calc([veic('AAA 0001', 'Truck Normal')], p, []);
  ok('o truck recebe só o que é de TODAS', r.length === 1 && r[0].servico === 'Óleo',
    JSON.stringify(r.map(i => i.servico)));
  r = calc([veic('CCC 0003', 'Carreta Normal')], p, []);
  ok('a carreta recebe os dois', r.length === 2, JSON.stringify(r.map(i => i.servico)));
  // Regra específica da categoria vence a regra de TODAS para o mesmo serviço.
  // Nas DUAS ordens. Com a específica depois da genérica, "fica a última" e
  // "fica a específica" dão o mesmo resultado — e o teste passaria sem medir a
  // regra. É a ordem inversa que separa as duas leituras.
  [[['TODAS', 10000], ['CARRETA NORMAL', 5000]],
   [['CARRETA NORMAL', 5000], ['TODAS', 10000]],
  ].forEach(function (ordem, k) {
    const p2 = ordem.map(function (o) { return plano('Óleo', o[1], 0, o[0]); });
    const esp = ctx.planoDaCategoria_(p2, 'Carreta Normal');
    ok('regra da categoria vence a de TODAS (ordem ' + (k + 1) + ')',
      esp.length === 1 && esp[0].km === 5000, JSON.stringify(esp) +
      ' — duas regras para o mesmo serviço dariam duas linhas contraditórias na tela');
  });
})();

console.log('\n6. A ordem da lista');
(function () {
  const p = [plano('Óleo', 10000, 0)];
  const km = { 'AAA 0001': { km: 60500 }, 'BBB 0002': { km: 59500 }, 'CCC 0003': { km: 51000 } };
  const f = [feita('AAA 0001', 'Óleo', D(2026, 6, 1), 50000),   // vencida
             feita('BBB 0002', 'Óleo', D(2026, 6, 1), 50000),   // a vencer
             feita('CCC 0003', 'Óleo', D(2026, 6, 1), 50000)];  // em dia
  const r = calc([veic('AAA 0001'), veic('BBB 0002'), veic('CCC 0003'), veic('DDD 0004')], p, f, km);
  ok('vencida primeiro, depois a vencer, depois sem registro, por último em dia',
    r.map(i => i.situacao).join(' > ') ===
      [S.VENCIDA, S.A_VENCER, S.SEM_REGISTRO, S.EM_DIA].join(' > '),
    r.map(i => i.placa + ':' + i.situacao).join(' | ') +
    ' — quem olha a tela olha as primeiras linhas');
})();

console.log('\n7. O alerta diário só fala do que urge');
(function () {
  SITUACAO = [
    { placa: 'AAA 0001', servico: 'Óleo', situacao: S.VENCIDA, faltamKm: -500, faltamDias: null },
    { placa: 'BBB 0002', servico: 'Óleo', situacao: S.A_VENCER, faltamKm: 300, faltamDias: null },
    { placa: 'CCC 0003', servico: 'Óleo', situacao: S.EM_DIA, faltamKm: 9000, faltamDias: null },
    { placa: 'DDD 0004', servico: 'Óleo', situacao: S.SEM_REGISTRO, faltamKm: null, faltamDias: null },
  ];
  const a = ctx.alertasPreventiva_();
  ok('só vencida e a vencer entram', a.length === 2, JSON.stringify(a));
  ok('em dia e sem registro ficam de fora', !a.join(' ').match(/CCC|DDD/), JSON.stringify(a),
    'avisar todo dia sobre quem está em dia é como o alerta deixa de ser lido');
  ok('a vencida diz quanto passou', /passou 500 km/.test(a[0]), a[0]);

  SITUACAO = [];
  ok('frota em dia: o alerta fica calado', ctx.alertasPreventiva_().length === 0,
    'bloco vazio não entra no e-mail — é o que mantém o silêncio significando algo');

  // Muitos itens: a lista é cortada, mas diz que cortou.
  SITUACAO = [];
  for (let i = 0; i < 45; i++) {
    SITUACAO.push({ placa: 'P' + i, servico: 'Óleo', situacao: S.VENCIDA, faltamKm: -1, faltamDias: null });
  }
  const muitos = ctx.alertasPreventiva_();
  ok('acima de 40 corta a lista', muitos.length === 41, String(muitos.length));
  ok('e a última linha diz quantos ficaram de fora',
    /e mais 5 item/.test(muitos[muitos.length - 1]), muitos[muitos.length - 1],
    'cortar em silêncio esconde justamente o excesso que motivou o corte');
})();

console.log('\n8. Regras estáticas');
(function () {
  const fonte = fs.readFileSync('Codigo.gs', 'utf8');
  ok('o cálculo é função pura: recebe tudo por argumento',
    /function calcularPreventiva_\(veiculos, plano, feitas, kmAtual, hoje\)/.test(fonte),
    'ler a planilha de dentro do cálculo o tornaria impossível de provar');
  ok('e não lê planilha nenhuma', (function () {
    const ini = fonte.indexOf('function calcularPreventiva_');
    const corpo = fonte.slice(ini, fonte.indexOf('\nfunction ', ini + 10));
    return !/lerPlanoManutencao_|lerManutencoesFeitas_|aba_\(|ss_\(/.test(corpo);
  })());
  ok('registrar manutenção roda sob lock',
    /function webPreventivaRegistrar[\s\S]{0,2000}LockService\.getScriptLock\(\)/.test(fonte));
  ok('e recusa data futura',
    /function webPreventivaRegistrar[\s\S]{0,900}não pode ser futura/.test(fonte),
    'serviço com data futura antecipa a próxima troca e some do vencimento');
  ok('só aceita serviço que está no plano',
    /function webPreventivaRegistrar[\s\S]{0,1400}Escolha um serviço do plano/.test(fonte),
    'serviço digitado livre nunca casaria com o plano, e o veículo ficaria SEM REGISTRO para sempre');
  ok('as duas abas da preventiva estão registradas no Instalar',
    /ABAS\.PLANO_MANUTENCAO, ABAS\.MANUTENCOES_REALIZADAS\]\s*\n\s*\.forEach/.test(fonte),
    'aba criada por fora não é protegida, nem entra no backup, nem é limpa no zeramento');
})();

if (falhas) { console.log('\n' + falhas + ' FALHA(S) de ' + provas); process.exit(1); }
console.log('\nTUDO OK: ' + provas + ' provas');
