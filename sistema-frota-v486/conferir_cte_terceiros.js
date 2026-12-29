/**
 * Prova do importador de CTe de terceiros.
 *
 * O CTe é nota de OUTRA empresa. Ele entra para responder uma pergunta só:
 * quanto custou o palete da loja com o terceiro, contra quanto custa com
 * caminhão nosso. Para isso ele NÃO precisa — e não pode — entrar no Resumo.
 *
 * O que pode dar errado:
 *
 *   - ler o XML com namespace e achar tudo vazio. O CTe declara
 *     xmlns="http://www.portalfiscal.inf.br/cte", e `getChild('ide')` devolve
 *     null sem reclamar: o arquivo inteiro viraria "sem valor", e o total daria
 *     zero sem um único erro na tela;
 *   - importar o mesmo CTe duas vezes quando a pasta recebe o lote de novo;
 *   - contar CTe cancelado;
 *   - ler vCarga (o valor da mercadoria) no lugar de vTPrest (o frete);
 *   - adivinhar a loja. Duas lojas dividem cidade, e a razão social não bate
 *     com o apelido do centro de custo.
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

// --------------------------------------------------- um XmlService de mentira
// Pequeno, mas de VERDADE quanto ao que importa: ele devolve o nome local do
// elemento como o Apps Script devolve, e NÃO resolve namespace sozinho. Um
// duplê que ignorasse namespace esconderia justamente o defeito mais provável.
function parseXml(texto) {
  let i = 0;
  function no(nome) { return { nome: nome, filhos: [], texto: '', attrs: {} }; }
  function lerAte(c) { const j = texto.indexOf(c, i); const s = texto.slice(i, j); i = j; return s; }
  function elemento() {
    if (texto[i] !== '<') return null;
    i++;
    const cabeca = lerAte('>'); i++;
    if (cabeca[0] === '?' || cabeca[0] === '!') return elemento();
    const autoFecha = cabeca.endsWith('/');
    const partes = cabeca.replace(/\/$/, '').trim();
    const nomeCompleto = partes.split(/\s/)[0];
    const el = no(nomeCompleto.indexOf(':') === -1 ? nomeCompleto : nomeCompleto.split(':')[1]);
    const re = /([A-Za-z_:][-\w:.]*)\s*=\s*"([^"]*)"/g;
    let m; while ((m = re.exec(partes))) if (m[1] !== 'xmlns') el.attrs[m[1]] = m[2];
    if (autoFecha) return el;
    for (;;) {
      while (i < texto.length && texto[i] !== '<') { el.texto += texto[i]; i++; }
      if (i >= texto.length) break;
      if (texto[i + 1] === '/') { lerAte('>'); i++; break; }
      const f = elemento();
      if (f) el.filhos.push(f);
    }
    el.texto = el.texto.trim();
    return el;
  }
  const raiz = elemento();
  if (!raiz) throw new Error('XML vazio');
  function envolver(n) {
    return {
      getName: function () { return n.nome; },
      getText: function () { return n.texto; },
      getChildren: function () { return n.filhos.map(envolver); },
      getAttribute: function (a) {
        return n.attrs[a] === undefined ? null : { getValue: function () { return n.attrs[a]; } };
      },
    };
  }
  return { getRootElement: function () { return envolver(raiz); } };
}

let CENTROS = [], CTES = [], PALETES = [], RESUMO = [];
const diario = { log: [], gravados: null };

const ctx = {
  console: { log: () => {}, error: () => {} },
  XmlService: { parse: function (t) { if (!/^\s*</.test(t)) throw new Error('não começa com <'); return parseXml(t); } },
  Utilities: { getUuid: () => 'x', formatDate: function (d, _t, p) {
    const z = n => ('0' + n).slice(-2);
    return p === 'yyyy-MM' ? d.getFullYear() + '-' + z(d.getMonth() + 1)
      : d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());
  } },
  PropertiesService: { getDocumentProperties: () => ({ getProperty: () => null, setProperty: () => {} }),
                       getScriptProperties: () => ({ getProperty: () => null, setProperty: () => {} }) },
  SpreadsheetApp: { getActiveSpreadsheet: () => null, flush: () => {} },
  CacheService: { getScriptCache: () => ({ get: () => null, put: () => {}, remove: () => {} }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {} }) },
  DriveApp: {},
};
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('Codigo.gs', 'utf8') + `
  Object.assign(globalThis, { lerXmlCte_, centroPorCnpj_, centroDoCte_, soDigitos_,
    xmlFilho_, xmlEm_, xmlTexto_, xmlProcurar_, relatorioFreteTerceiros_,
    COL_CTE, COL_CENTRO, R_, CSTAT_AUTORIZADO_ });
  exigirExecucaoLeitura_ = function () {};
  exigirExecucaoMutacao_ = function () {};
  autorizarContextoWeb_ = function () {};
  timezone_ = function () { return 'America/Sao_Paulo'; };
  emailContextoAtual_ = function () { return 'operador@giassi.com.br'; };
  registrarLog_ = function (a, b) { __diario.log.push(a + ' | ' + b); };
  param_ = function (n) { return n === 'MES_REFERENCIA' ? '2026-11' : ''; };
  dadosCentrosExecucao_ = function () { return __centros(); };
  lerCtes_ = function () { return __ctes(); };
  paletesDaCompetencia_ = function () { return { competencia: '2026-11', itens: __paletes(),
    total: 0, proprios: 0, terceiros: 0 }; };
  filtrarResumo_ = function () { return __resumo(); };
  ss_ = function () { return { getSpreadsheetTimeZone: function () { return 'America/Sao_Paulo'; } }; };
  mesCompetenciaDaData_ = function (d) {
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2);
  };
`, ctx);
ctx.__diario = diario;
ctx.__centros = () => CENTROS;
ctx.__ctes = () => CTES;
ctx.__paletes = () => PALETES;
ctx.__resumo = () => RESUMO;

// --------------------------------------------------------------- um CTe real
function xmlCte(o) {
  o = o || {};
  const chave = o.chave || '35261112345678000199570010000123451000123456';
  const prot = o.semProtocolo ? '' :
    '<protCTe><infProt><chCTe>' + chave + '</chCTe><cStat>' + (o.cStat || '100') +
    '</cStat></infProt></protCTe>';
  return '<?xml version="1.0" encoding="UTF-8"?>' +
    '<cteProc xmlns="http://www.portalfiscal.inf.br/cte" versao="3.00">' +
    '<CTe><infCte Id="CTe' + chave + '" versao="3.00">' +
      '<ide><cUF>42</cUF><mod>' + (o.modelo || '57') + '</mod><serie>' + (o.serie || '1') +
        '</serie><nCT>' + (o.numero || '12345') + '</nCT>' +
        '<dhEmi>' + (o.emissao || '2026-11-18T09:30:00-03:00') + '</dhEmi>' +
        '<xMunFim>' + (o.munFim || 'Criciúma') + '</xMunFim><UFFim>SC</UFFim></ide>' +
      '<emit><CNPJ>' + (o.cnpjEmit || '12345678000199') + '</CNPJ>' +
        '<xNome>' + (o.emitente || 'VIEIRA TRANSPORTES LTDA') + '</xNome></emit>' +
      '<dest><CNPJ>' + (o.cnpjDest || '11222333000181') + '</CNPJ>' +
        '<xNome>' + (o.destinatario || 'GIASSI E CIA LTDA FILIAL 08') + '</xNome>' +
        '<enderDest><xMun>' + (o.munDest || 'Joinville') + '</xMun><UF>SC</UF></enderDest></dest>' +
      '<vPrest><vTPrest>' + (o.valor || '1850.00') + '</vTPrest><vRec>' + (o.valor || '1850.00') +
        '</vRec></vPrest>' +
      '<infCTeNorm><infCarga><vCarga>' + (o.vCarga || '98000.00') + '</vCarga>' +
        '<proPred>ALIMENTOS</proPred>' +
        '<infQ><cUnid>03</cUnid><tpMed>PALETES</tpMed><qCarga>' + (o.volumes || '28') +
        '</qCarga></infQ>' +
        '<infQ><cUnid>01</cUnid><tpMed>PESO</tpMed><qCarga>18000</qCarga></infQ>' +
      '</infCarga></infCTeNorm>' +
    '</infCte></CTe>' + prot + '</cteProc>';
}

console.log('\n1. O XML, com namespace e tudo');
(function () {
  const c = ctx.lerXmlCte_(xmlCte(), 'cte-1.xml');
  ok('lê apesar do namespace', c.ok === true, JSON.stringify(c.motivo));
  ok('a chave tem 44 dígitos', c.chave.length === 44, c.chave);
  ok('o número e a série', c.numero === '12345' && c.serie === '1', c.numero + '/' + c.serie);
  ok('o emitente é a transportadora', /VIEIRA/.test(c.emitente), c.emitente);
  ok('o VALOR é o do frete (vTPrest), não o da carga (vCarga)',
    c.valor === 1850, String(c.valor) + ' — vCarga é 98.000 e é o valor da mercadoria');
  // `instanceof Date` NÃO serve aqui: o Date nasce dentro do vm, e o
  // construtor de lá é outro objeto. A prova passaria a medir o realm em vez
  // da data. É a armadilha que o CLAUDE.md descreve.
  ok('a emissão vira data',
    Object.prototype.toString.call(c.emissao) === '[object Date]' &&
    c.emissao.getMonth() === 10 && c.emissao.getDate() === 18, String(c.emissao));
  ok('o destinatário e o CNPJ dele', c.cnpjDestinatario === '11222333000181', c.cnpjDestinatario);
  ok('o município do destinatário vence o de fim do trajeto',
    c.municipio === 'Joinville', c.municipio);
  ok('os paletes declarados (cUnid 03) vêm junto', c.volumes === 28, String(c.volumes) +
    ' — serve para confrontar com a contagem do romaneio');
  ok('e o peso (cUnid 01) NÃO é contado como volume', c.volumes !== 18028, String(c.volumes));
  ok('autorizado', c.autorizado === true && c.cStat === '100');
})();

console.log('\n2. O que não pode entrar');
(function () {
  let c = ctx.lerXmlCte_(xmlCte({ cStat: '101' }), 'cancelado.xml');
  ok('CTe cancelado é lido mas marcado como não autorizado',
    c.ok === true && c.autorizado === false, JSON.stringify(c.cStat) +
    ' — contar cancelado inflaria o frete do mês');
  c = ctx.lerXmlCte_(xmlCte({ modelo: '55' }), 'nfe.xml');
  ok('NFe (modelo 55) na pasta é recusada', c.ok === false && /não é CTe/.test(c.motivo), c.motivo);
  c = ctx.lerXmlCte_('isto não é xml', 'lixo.txt');
  ok('arquivo que não é XML é recusado com motivo',
    c.ok === false && /XML/.test(c.motivo), c.motivo);
  c = ctx.lerXmlCte_('<nada><a>1</a></nada>', 'outro.xml');
  ok('XML que não é CTe é recusado', c.ok === false && /infCte/.test(c.motivo), c.motivo);
  c = ctx.lerXmlCte_(xmlCte({ chave: '123' }), 'curto.xml');
  ok('chave fora do padrão de 44 dígitos é recusada',
    c.ok === false && /chave/.test(c.motivo), c.motivo);
  // Sem protocolo (XML de contingência): entra, porque não há o que negar.
  c = ctx.lerXmlCte_(xmlCte({ semProtocolo: true }), 'sem-prot.xml');
  ok('sem protocolo, a chave sai do Id e o CTe entra',
    c.ok === true && c.chave.length === 44 && c.autorizado === true, JSON.stringify(c.motivo));
})();

console.log('\n3. De qual loja é o frete');
(function () {
  CENTROS = [
    ['Loja 08', 0.06, 'SIM', 'NAO', '11.222.333/0001-81'],
    ['Loja 09', 0.05, 'SIM', 'NAO', '11222333000262'],
    ['Loja 14', 0.04, 'SIM', 'NAO', ''],
  ];
  const mapa = ctx.centroPorCnpj_();
  ok('o CNPJ com máscara casa com o sem máscara',
    mapa['11222333000181'] === 'Loja 08', JSON.stringify(mapa));
  ok('loja sem CNPJ cadastrado não entra no mapa',
    Object.keys(mapa).length === 2, JSON.stringify(Object.keys(mapa)));

  const c = ctx.lerXmlCte_(xmlCte(), 'x.xml');
  ok('o CTe encontra a loja pelo CNPJ', ctx.centroDoCte_(c, mapa) === 'Loja 08');

  const outro = ctx.lerXmlCte_(xmlCte({ cnpjDest: '99999999000100',
    destinatario: 'GIASSI E CIA LTDA FILIAL 14', munDest: 'Joinville' }), 'y.xml');
  ok('sem CNPJ no cadastro, NÃO adivinha pelo nome nem pela cidade',
    ctx.centroDoCte_(outro, mapa) === '',
    'a Loja 08 e a 14 são as duas de Joinville, e a razão social é igual nas duas: ' +
    'chutar poria o frete de uma na conta da outra');
})();

console.log('\n4. O relatório que compara');
(function () {
  CENTROS = [['Loja 08', 0.06, 'SIM', 'NAO', '11222333000181']];
  PALETES = [
    { centro: 'Loja 08', paletes: 1552, proprios: 5, terceiros: 1547, viagens: 67, km: 48280 },
    { centro: 'Loja 11', paletes: 1471, proprios: 1471, terceiros: 0, viagens: 63, km: 1922 },
  ];
  const linhaResumo = (centro, total) => { const l = new Array(40).fill(0);
    l[ctx.R_.CENTRO] = centro; l[ctx.R_.TOTAL] = total; return l; };
  RESUMO = [linhaResumo('Loja 08', 500), linhaResumo('Loja 11', 14710)];
  const cte = (centro, valor, comp) => { const l = new Array(ctx.COL_CTE.IMPORTADO).fill('');
    l[ctx.COL_CTE.CHAVE - 1] = '3526' + valor; l[ctx.COL_CTE.COMPETENCIA - 1] = comp || '2026-11';
    l[ctx.COL_CTE.CENTRO - 1] = centro; l[ctx.COL_CTE.VALOR - 1] = valor; return l; };
  CTES = [cte('Loja 08', 30000), cte('Loja 08', 16410), cte('', 1000),
          cte('Loja 08', 99999, '2026-10')];

  const r = ctx.relatorioFreteTerceiros_('', '', '');
  const linha = n => r.linhas.filter(l => l[0] === n)[0];
  const l08 = linha('Loja 08');
  ok('R$/palete próprio = 500/5 = 100', l08[2] === 100, JSON.stringify(l08));
  ok('R$/palete terceiro = 46.410/1.547 = 30', Math.abs(l08[6] - 30) < 1e-9, String(l08[6]));
  ok('e a diferença mostra que o terceiro é mais barato aqui',
    Math.abs(l08[7] - (30 - 100)) < 1e-9, String(l08[7]));
  ok('CTe de OUTRA competência não entra', l08[5] === 46410, String(l08[5]) +
    ' — o de outubro somaria 99.999 e a comparação do mês viraria ficção');
  const l11 = linha('Loja 11');
  ok('loja sem terceiro fica com R$/palete terceiro VAZIO, não zero',
    l11[6] === null, JSON.stringify(l11) + ' — zero diria "o terceiro leva de graça"');
  ok('e sem diferença, porque só há um lado', l11[7] === null);
  const sem = r.linhas.filter(l => /sem loja/.test(String(l[0])))[0];
  ok('o CTe sem loja aparece numa linha própria, não some',
    !!sem && sem[5] === 1000, JSON.stringify(sem) +
    ' — escondê-lo faria o total do relatório divergir do da aba sem explicação');
})();

console.log('\n5. Regras estáticas: o CTe não encosta na contabilidade');
(function () {
  const fonte = fs.readFileSync('Codigo.gs', 'utf8');
  function corpo(nome) {
    const i = fonte.indexOf('function ' + nome);
    if (i === -1) return '';
    const j = fonte.indexOf('\nfunction ', i + 10);
    return fonte.slice(i, j === -1 ? fonte.length : j);
  }
  // Pedido explícito do usuário, e também a decisão de arquitetura: frete de
  // terceiro é nota de outra empresa. Dentro do Resumo, o R$/km passaria a
  // somar quilômetro que a frota própria não rodou, e o documento que vai para
  // a contabilidade mudaria de valor por causa de uma nota que não é nossa.
  [['dadosFechamento_', 'o documento da contabilidade'],
   ['relatorioOperacionalVeiculos_', 'o relatório que alimenta esse documento'],
   ['atualizarResumoSemLock_', 'o Resumo'],
   ['snapshotIntegridadeBase_', 'o lacre de integridade'],
  ].forEach(function (par) {
    const c = corpo(par[0]);
    ok(par[1] + ' não lê CTe', c.length > 50 && !/lerCtes_|COL_CTE|CTE_TERCEIROS/.test(c),
      par[0] + ' passou a enxergar o CTe — o frete de terceiro deixaria de ser comparação ' +
      'e viraria custo nosso');
  });
  ok('o relatório de comparação é o único que lê os dois lados',
    /function relatorioFreteTerceiros_[\s\S]{0,3000}lerCtes_\(\)/.test(fonte) &&
    /function relatorioFreteTerceiros_[\s\S]{0,3000}filtrarResumo_\(/.test(fonte));
  ok('a chave de acesso é gravada como TEXTO',
    /COL_CTE\.CHAVE[\s\S]{0,200}setNumberFormat\('@'\)/.test(fonte),
    '44 dígitos em formato numérico viram notação científica e a chave deixa de ' +
    'casar com ela mesma na leitura seguinte');
  ok('a importação roda sob lock',
    /function webCteImportar[\s\S]{0,400}LockService\.getScriptLock\(\)/.test(fonte));
  ok('e tem teto de arquivos por rodada',
    /const LIMITE_XML_POR_RODADA_ = \d+;/.test(fonte) &&
    /lidos >= LIMITE_XML_POR_RODADA_/.test(fonte),
    'pasta com mil XML estoura os 6 minutos do Apps Script no meio da gravação');
  // Recorte até a PRÓXIMA função: uma janela de N caracteres alcança a
  // definição de gravarCtes_, que vem logo depois, e a regra acusaria uma
  // chamada que não existe.
  ok('ler a pasta NÃO grava', !/gravarCtes_\(/.test(corpo('lerPastaCte_')),
    'num lote que o operador não abriu um a um, conferir antes é a única defesa');
  ok('e o recorte da regra realmente pegou o corpo da função',
    corpo('lerPastaCte_').length > 500 && /getFiles\(\)/.test(corpo('lerPastaCte_')),
    'recorte vazio faz a regra passar sem medir nada');
})();

if (falhas) { console.log('\n' + falhas + ' FALHA(S) de ' + provas); process.exit(1); }
console.log('\nTUDO OK: ' + provas + ' provas');
