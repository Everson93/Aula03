/**
 * Revisao do modulo de pendencias: o que acontece ENTRE duas revalidacoes.
 *
 * Tres defeitos achados na revisao, todos da mesma familia — estado que o
 * operador escreveu (status, observacao) sendo perdido ou aplicado no item
 * errado, sempre em silencio:
 *
 *  1. RESOLVIDO escondia problema que continuava existindo. Antes da V4.9.1,
 *     marcar resolvido era a UNICA forma de limpar a tela, e o habito ficou.
 *     Um lancamento sem centro de custo sumia da contagem e seguia errado.
 *  2. A chave da pendencia incluia o NUMERO DA LINHA. Excluir um lancamento
 *     sobe as linhas de baixo uma casa, entao uma exclusao apagava o status e
 *     a observacao de todas as pendencias abaixo.
 *  3. webAtualizarPendencia gravava num numero de linha sem conferir se ainda
 *     era a mesma pendencia.
 */
const fs = require('fs');
const vm = require('vm');

const PEND = [];   // linhas 3.. da aba de pendencias (indice 0 = linha 3)

function fakePend() {
  return {
    getLastRow: () => PEND.length + 2,
    getMaxRows: () => PEND.length + 50,
    getDataRange: () => ({ breakApart: () => {} }),
    clear: () => {},
    clearConditionalFormatRules: () => {},
    setConditionalFormatRules: () => {},
    setFrozenRows: () => {},
    setColumnWidth: () => {},
    getRange: (linha, col, nL, nC) => ({
      getValue: () => { const l = PEND[linha - 3]; return l ? l[col - 1] : ''; },
      setValue: function (v) {
        if (!PEND[linha - 3]) PEND[linha - 3] = new Array(7).fill('');
        PEND[linha - 3][col - 1] = v;
        return this;
      },
      getValues: () => {
        const saida = [];
        for (let i = 0; i < (nL || 1); i++) {
          const o = PEND[linha - 3 + i] || new Array(7).fill('');
          const l = [];
          for (let j = 0; j < (nC || 1); j++) l.push(o[col - 1 + j] === undefined ? '' : o[col - 1 + j]);
          saida.push(l);
        }
        return saida;
      },
      setValues: (vals) => {
        vals.forEach((l, i) => {
          const alvo = linha - 3 + i;
          PEND[alvo] = PEND[alvo] || new Array(7).fill('');
          l.forEach((v, j) => { PEND[alvo][col - 1 + j] = v; });
        });
      },
      getDisplayValues: function () {
        return this.getValues().map(function (l) {
          return l.map(function (v) { return String(v == null ? '' : v); });
        });
      },
      setNumberFormat: function () { return this; },
      setFontColor: function () { return this; },
      setBackground: function () { return this; },
      setFontWeight: function () { return this; },
      setFontSize: function () { return this; },
      setVerticalAlignment: function () { return this; },
      setFormula: function () { return this; },
      merge: function () { return this; },
      setDataValidation: function () { return this; },
      createFilter: function () { return this; },
    }),
    setRowHeight: () => {},
  };
}

const ctx = {
  console: { log: console.log, error: () => {} },
  PropertiesService: {
    getDocumentProperties: () => ({ getProperty: () => null, setProperty: () => {}, deleteProperty: () => {} }),
    getScriptProperties: () => ({ getProperty: () => null, setProperty: () => {}, deleteProperty: () => {} }),
  },
  SpreadsheetApp: {
    getActiveSpreadsheet: () => null, flush: () => {},
    newDataValidation: () => ({ requireValueInList: function () { return this; },
      setAllowInvalid: function () { return this; }, build: () => ({}) }),
    newConditionalFormatRule: () => ({ whenFormulaSatisfied: function () { return this; },
      setBackground: function () { return this; }, setRanges: function () { return this; },
      build: () => ({}) }),
  },
  Utilities: { getUuid: () => 'x', formatDate: () => '' },
  CacheService: { getScriptCache: () => ({ get: () => null, put: () => {}, remove: () => {} }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {} }) },
};
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('Codigo.gs', 'utf8') + `
  Object.assign(globalThis, {
    chavePendencia_, casarAnteriores_, resolvidoSobrevive_, escreverConferencia_,
    webAtualizarPendencia, contarPendenciasConferencia_, specDaPendencia_, ABAS,
    estadoConferencia_, resumirExcecoes_, chaveEstavelPendencia_,
    statusInicialPendencia_, ehProblemaInformativo_, PROBLEMAS_INFORMATIVOS_,
    STATUS_INFORMATIVO_,
  });
  exigirExecucaoMutacao_ = function () {};
  autorizarContextoWeb_ = function () { return { perfil: 'ADMIN' }; };
  registrarLog_ = function () {};
  invalidarCacheInicio_ = function () {};
  removerFiltro_ = function () {};
  estilizarCabecalho_ = function () {};
  fx_ = function (x) { return x; };
  dataHoraBR_ = function () { return 'NOW()'; };
  depreciacaoPodeContarComoPendencia_ = function () { return true; };
  ehPendenciaDepreciacao_ = function () { return false; };
  listaCentros_ = function () { return []; };
  listaCategorias_ = function () { return []; };
  listaPlacas_ = function () { return []; };
`, ctx, { filename: 'Codigo.gs' });

ctx.garantirAbaPendencias_ = function () { return fakePend(); };
ctx.aba_ = function () { return fakePend(); };
ctx.ss_ = function () { return { getSheetByName: () => fakePend() }; };

let falhas = 0, provas = 0;
function ok(t, c, d) {
  provas++;
  if (c) { console.log('  ok   ' + t); return; }
  falhas++;
  console.log('  FALHA ' + t + (d ? '\n        ' + d : ''));
}
function problema(origem, placa, nome, detalhe) { return [origem, placa, nome, detalhe]; }
function estado() {
  return PEND.filter(function (l) { return l && l[0]; })
    .map(function (l) { return { problema: l[2], detalhe: l[3], status: l[4], obs: l[5] }; });
}
function marcar(i, status, obs) { PEND[i][4] = status; PEND[i][5] = obs || ''; }

const L = ctx.ABAS.LANCAMENTOS;

// ---- 1. a chave não depende mais do número da linha ------------------------
console.log('\n1. Chave estável a deslocamento de linha');
ok('"linha 10 • x" e "linha 7 • x" têm a MESMA chave',
  ctx.chavePendencia_(problema(L, 'AAA1A11', 'Valor negativo', 'linha 10 • x')) ===
  ctx.chavePendencia_(problema(L, 'AAA1A11', 'Valor negativo', 'linha 7 • x')),
  'excluir um lançamento sobe as linhas de baixo; com o número na chave, todas perdiam o status');
ok('mas detalhes diferentes continuam sendo chaves diferentes',
  ctx.chavePendencia_(problema(L, 'AAA1A11', 'Valor negativo', 'linha 10 • R$ -5')) !==
  ctx.chavePendencia_(problema(L, 'AAA1A11', 'Valor negativo', 'linha 10 • R$ -9')));
ok('placas diferentes continuam separadas',
  ctx.chavePendencia_(problema(L, 'AAA1A11', 'Valor negativo', 'linha 10')) !==
  ctx.chavePendencia_(problema(L, 'BBB2B22', 'Valor negativo', 'linha 10')));

console.log('\n2. O caso real: exclusão de lançamento desloca tudo abaixo');
PEND.length = 0;
ctx.escreverConferencia_([
  problema(L, 'AAA1A11', 'Oficina sem NF/OS/documento', 'linha 10 • informe o documento'),
  problema(L, 'BBB2B22', 'Oficina sem NF/OS/documento', 'linha 20 • informe o documento'),
]);
marcar(0, 'EM ANÁLISE', 'cobrando a oficina');
marcar(1, 'EM ANÁLISE', 'nota perdida, pedindo 2ª via');
// o operador exclui um lançamento acima: tudo abaixo sobe uma casa
ctx.escreverConferencia_([
  problema(L, 'AAA1A11', 'Oficina sem NF/OS/documento', 'linha 9 • informe o documento'),
  problema(L, 'BBB2B22', 'Oficina sem NF/OS/documento', 'linha 19 • informe o documento'),
]);
let e = estado();
ok('o status sobreviveu ao deslocamento',
  e[0].status === 'EM ANÁLISE' && e[1].status === 'EM ANÁLISE',
  JSON.stringify(e.map(function (x) { return x.status; })));
ok('e a observação também',
  e[0].obs === 'cobrando a oficina' && e[1].obs === 'nota perdida, pedindo 2ª via',
  JSON.stringify(e.map(function (x) { return x.obs; })));

console.log('\n3. Duas pendências iguais do mesmo veículo não se misturam');
PEND.length = 0;
ctx.escreverConferencia_([
  problema(L, 'AAA1A11', 'Valor negativo', 'linha 5'),
  problema(L, 'AAA1A11', 'Valor negativo', 'linha 8'),
]);
marcar(0, 'EM ANÁLISE', 'primeira');
marcar(1, 'PENDENTE', '');
ctx.escreverConferencia_([
  problema(L, 'AAA1A11', 'Valor negativo', 'linha 5'),
  problema(L, 'AAA1A11', 'Valor negativo', 'linha 8'),
]);
e = estado();
ok('a primeira mantém EM ANÁLISE e a segunda segue PENDENTE',
  e[0].status === 'EM ANÁLISE' && e[1].status === 'PENDENTE',
  JSON.stringify(e.map(function (x) { return x.status + '/' + x.obs; })) +
  ' — um mapa simples daria o mesmo status às duas');

// ---- 4. RESOLVIDO não esconde problema que persiste ------------------------
console.log('\n4. RESOLVIDO é exceção aprovada: sobrevive à revalidação');
// Política mudada em 09/11/2026 a pedido do usuário. Antes, RESOLVIDO num
// problema com conserto por campo voltava a PENDENTE na revalidação seguinte,
// porque o dado continuava errado. Agora RESOLVIDO é a decisão consciente de
// quem conferiu, e a decisão não é apagada pelo coletor.
//
// O preço disso é real e está provado no bloco 6: o dado SEGUE errado e o
// fechamento destrava. É por isso que a exceção passou a ser contada e
// nomeada — some da conta que bloqueia, não some da vista.
PEND.length = 0;
ctx.escreverConferencia_([problema(L, 'AAA1A11', 'Oficina sem detalhe da peça/serviço', 'linha 5 • descreva')]);
marcar(0, 'RESOLVIDO', 'falei com o Marcos');
ctx.escreverConferencia_([problema(L, 'AAA1A11', 'Oficina sem detalhe da peça/serviço', 'linha 5 • descreva')]);
e = estado();
ok('continua RESOLVIDO mesmo com o coletor achando de novo', e[0].status === 'RESOLVIDO',
  e[0].status);
ok('a observação do operador é preservada', /falei com o Marcos/.test(e[0].obs), e[0].obs);
ok('e NÃO é carimbada com o aviso de reversão', !/continua na base/.test(e[0].obs), e[0].obs);
ok('resolvidoSobrevive_ vale para os dois tipos de problema',
  ctx.resolvidoSobrevive_('Sem nenhum custo no período') === true &&
  ctx.resolvidoSobrevive_('Oficina sem detalhe da peça/serviço') === true);

console.log('\n5. O julgamento também sobrevive, como antes');
PEND.length = 0;
ctx.escreverConferencia_([[ctx.ABAS.RESUMO, 'CCC3C33', 'Sem nenhum custo no período', 'parado']]);
marcar(0, 'RESOLVIDO', 'veículo encostado, previsto');
ctx.escreverConferencia_([[ctx.ABAS.RESUMO, 'CCC3C33', 'Sem nenhum custo no período', 'parado']]);
e = estado();
ok('continua RESOLVIDO', e[0].status === 'RESOLVIDO',
  'repetir o aviso todo mês ensina a ignorar a tela');

console.log('\n6. Sai da conta que bloqueia, NÃO sai da vista');
PEND.length = 0;
ctx.escreverConferencia_([
  problema(L, 'AAA1A11', 'Oficina sem detalhe da peça/serviço', 'linha 5 • descreva'),
  [ctx.ABAS.RESUMO, 'CCC3C33', 'Sem nenhum custo no período', 'parado'],
  problema(L, 'BBB2B22', 'Valor negativo', 'linha 9'),
]);
marcar(0, 'RESOLVIDO', 'falei com o Marcos');
marcar(1, 'RESOLVIDO', '');
ctx.escreverConferencia_([
  problema(L, 'AAA1A11', 'Oficina sem detalhe da peça/serviço', 'linha 5 • descreva'),
  [ctx.ABAS.RESUMO, 'CCC3C33', 'Sem nenhum custo no período', 'parado'],
  problema(L, 'BBB2B22', 'Valor negativo', 'linha 9'),
]);
const est = ctx.estadoConferencia_();
ok('só o que não foi aceito bloqueia', est.pendentes === 1, String(est.pendentes));
ok('e a contagem antiga continua dando o mesmo número',
  ctx.contarPendenciasConferencia_() === est.pendentes,
  'duas contagens diferentes do mesmo fato é a receita de um número mentir');
// A exceção fora da conta E fora da vista era o risco de trocar a política.
ok('as duas aceitas voltam NOMEADAS', est.excecoes.length === 2,
  JSON.stringify(est.excecoes.map(function (x) { return x.placa; })));
ok('com placa, problema e a observação de quem aceitou',
  est.excecoes[0].placa === 'AAA1A11' &&
  /Oficina sem detalhe/.test(est.excecoes[0].problema) &&
  /falei com o Marcos/.test(est.excecoes[0].observacao),
  JSON.stringify(est.excecoes[0]));
ok('quem aceitou sem escrever nada aparece assim mesmo',
  est.excecoes[1].observacao === '', JSON.stringify(est.excecoes[1]));
ok('a linha do Log nomeia cada exceção',
  ctx.resumirExcecoes_(est.excecoes).length === 2 &&
  /AAA1A11/.test(ctx.resumirExcecoes_(est.excecoes)[0]) &&
  /sem observação/.test(ctx.resumirExcecoes_(est.excecoes)[1]),
  ctx.resumirExcecoes_(est.excecoes).join(' | '));
ok('sem exceção nenhuma, a lista vem vazia', (function () {
  PEND.length = 0;
  ctx.escreverConferencia_([problema(L, 'AAA1A11', 'Valor negativo', 'linha 5')]);
  const x = ctx.estadoConferencia_();
  return x.pendentes === 1 && x.excecoes.length === 0;
})());

// ---- 7. gravar status no item certo ----------------------------------------
console.log('\n7. Salvar status com a lista mudada por baixo');
PEND.length = 0;
ctx.escreverConferencia_([
  problema(L, 'AAA1A11', 'Valor negativo', 'linha 5'),
  problema(L, 'BBB2B22', 'Oficina sem NF/OS/documento', 'linha 9'),
]);
let r = ctx.webAtualizarPendencia('t', 3, 'EM ANÁLISE', 'ok', 'Valor negativo');
ok('grava quando o problema confere', r.ok === true, JSON.stringify(r));
ok('e grava na linha certa', PEND[0][4] === 'EM ANÁLISE', JSON.stringify(PEND[0]));

r = ctx.webAtualizarPendencia('t', 4, 'RESOLVIDO', 'resolvi', 'Valor negativo');
ok('RECUSA quando a linha virou outra pendência', r.ok === false, JSON.stringify(r));
ok('a mensagem nomeia o que estava e o que está',
  /Valor negativo/.test(r.mensagem) && /Oficina sem NF/.test(r.mensagem), r.mensagem);
ok('e nada foi gravado na pendência alheia', PEND[1][4] !== 'RESOLVIDO', JSON.stringify(PEND[1]));
ok('pede recarregar a tela', r.recarregar === true);

r = ctx.webAtualizarPendencia('t', 4, 'EM ANÁLISE', 'x', '');
ok('sem o esperado, continua funcionando (compatível com tela antiga)', r.ok === true,
  JSON.stringify(r));

console.log('\n8. Marcar RESOLVIDO é aceito em qualquer pendência');
// Antes o servidor RECUSAVA marcar RESOLVIDO onde havia conserto por campo,
// porque a revalidação desfaria. Com a política nova não desfaz, então
// recusar seria impedir a exceção que o usuário quis poder registrar.
PEND.length = 0;
ctx.escreverConferencia_([
  problema(L, 'AAA1A11', 'Oficina sem detalhe da peça/serviço', 'linha 5 • descreva'),
  [ctx.ABAS.RESUMO, 'CCC3C33', 'Sem nenhum custo no período', 'parado'],
]);
let rr = ctx.webAtualizarPendencia('t', 3, 'RESOLVIDO', 'feito',
  'Oficina sem detalhe da peça/serviço');
ok('aceita no problema que tem conserto por campo', rr.ok === true, JSON.stringify(rr));
ok('e grava', PEND[0][4] === 'RESOLVIDO', JSON.stringify(PEND[0]));
rr = ctx.webAtualizarPendencia('t', 4, 'RESOLVIDO', 'veículo encostado',
  'Sem nenhum custo no período');
ok('e no de julgamento também', rr.ok === true && PEND[1][4] === 'RESOLVIDO', JSON.stringify(rr));
rr = ctx.webAtualizarPendencia('t', 3, 'EM ANÁLISE', 'cobrando a oficina',
  'Oficina sem detalhe da peça/serviço');
ok('EM ANÁLISE continua aceito', rr.ok === true && PEND[0][4] === 'EM ANÁLISE',
  JSON.stringify(rr));
// A mesma regra dos dois lados: o que o servidor aceita, a revalidação
// mantém. Se divergissem, um deles estaria mentindo.
ok('a regra é a mesma de resolvidoSobrevive_',
  ctx.resolvidoSobrevive_('Oficina sem detalhe da peça/serviço') === true &&
  ctx.resolvidoSobrevive_('Sem nenhum custo no período') === true);

console.log('\nLançamento de período FUTURO não tranca o fechamento');
// Defeito que o usuário reportou: ele lançou uma despesa com data de dezembro
// e o fechamento de novembro travou. Um lançamento fora do período que está
// sendo fechado não entra no Resumo dele e não pode torná-lo errado — travar
// por causa disso é travar novembro por causa de dezembro, e o operador não
// tem o que corrigir, porque não há nada errado.
//
// O aviso continua: ele nasceu para pegar quem digitou 2027 no lugar de 2026.
// Mas como ponto de atenção, não como tranca.
(function () {
  const FUTURO = ['Lançamentos', 'QIT 0047', 'Lançamento em período futuro',
    'linha 1595 • 30/12/2026'];
  const REAL = ['Lançamentos', 'ABC 1234', 'Lançamento sem centro de custo', 'linha 10'];

  ok('o status inicial de um problema informativo é INFORMATIVO',
    ctx.statusInicialPendencia_('Lançamento em período futuro') === ctx.STATUS_INFORMATIVO_);
  ok('e o da leitura de KM futura também',
    ctx.statusInicialPendencia_('Leitura de KM em período futuro') === ctx.STATUS_INFORMATIVO_);
  ok('um problema de verdade continua nascendo PENDENTE',
    ctx.statusInicialPendencia_('Lançamento sem centro de custo') === 'PENDENTE');
  ok('nome desconhecido nasce PENDENTE, não informativo',
    ctx.statusInicialPendencia_('qualquer coisa nova') === 'PENDENTE',
    'o padrão seguro é BLOQUEAR: um problema que ninguém classificou pode ser grave');

  PEND.length = 0;
  ctx.escreverConferencia_([FUTURO, REAL]);
  const linhaFuturo = PEND.filter(function (l) { return /futuro/.test(l[2]); })[0];
  const linhaReal = PEND.filter(function (l) { return /centro de custo/.test(l[2]); })[0];
  ok('a linha de período futuro é gravada como INFORMATIVO',
    linhaFuturo && String(linhaFuturo[4]) === ctx.STATUS_INFORMATIVO_, JSON.stringify(linhaFuturo));
  ok('e a de verdade como PENDENTE',
    linhaReal && String(linhaReal[4]) === 'PENDENTE', JSON.stringify(linhaReal));

  const estado = ctx.estadoConferencia_();
  ok('o fechamento conta só a de verdade', estado.pendentes === 1,
    estado.pendentes + ' pendente(s) — era 2 antes da correção, e o fechamento travava');
  ok('e a futura entra como informativa', estado.informativos === 1, JSON.stringify(estado));

  // Planilha em uso: a linha JÁ está gravada como PENDENTE. Sem forçar, ela
  // continuaria travando para sempre e o usuário teria de trocar o status de
  // cada uma à mão, sem saber disso.
  PEND.length = 0;
  PEND.push(['Lançamentos', 'QIT 0047', 'Lançamento em período futuro',
    'linha 1595 • 30/12/2026', 'PENDENTE', 'olhei, é de dezembro mesmo', new Date()]);
  ctx.escreverConferencia_([FUTURO]);
  ok('a linha que já estava PENDENTE vira INFORMATIVO ao revalidar',
    String(PEND[0][4]) === ctx.STATUS_INFORMATIVO_, JSON.stringify(PEND[0]));
  ok('e a observação do operador é preservada',
    /é de dezembro mesmo/.test(String(PEND[0][5])), JSON.stringify(PEND[0]));
  ok('o fechamento destrava sozinho', ctx.estadoConferencia_().pendentes === 0,
    'sem isso, consertar o código não consertaria a planilha dele');

  // E o contrário: um problema de verdade marcado RESOLVIDO continua resolvido.
  PEND.length = 0;
  PEND.push(['Lançamentos', 'ABC 1234', 'Lançamento sem centro de custo', 'linha 10',
    'RESOLVIDO', 'conferido com o fiscal', new Date()]);
  ctx.escreverConferencia_([REAL]);
  ok('RESOLVIDO de problema comum não é atropelado pela mudança',
    String(PEND[0][4]) === 'RESOLVIDO', JSON.stringify(PEND[0]));
})();

console.log('\nRegras estáticas do informativo');
(function () {
  const fonte = fs.readFileSync('Codigo.gs', 'utf8');
  // Dois lugares decidem o status de uma linha: a que nasce e a que é herdada.
  // Era exatamente aqui que o projeto já se queimou — verificação que cobre um
  // lado de algo que tem dois.
  ok('o status inicial tem dono único',
    (fonte.match(/function statusInicialPendencia_/g) || []).length === 1 &&
    (fonte.match(/statusInicialPendencia_\(/g) || []).length >= 4,
    'escrito à mão nos dois lugares, um deles ficaria para trás');
  ok('a lista de problemas informativos tem dono único',
    (fonte.match(/const PROBLEMAS_INFORMATIVOS_ = \[/g) || []).length === 1);
  ok('os dois lados usam o dono: a linha nova e a herdada',
    /function casarAnteriores_[\s\S]{0,700}statusInicialPendencia_\(linha\[2\]\)/.test(fonte) &&
    /function escreverConferencia_[\s\S]{0,2500}statusInicialPendencia_\(p\[2\]\)/.test(fonte));
  ok('o informativo é FORÇADO, não só herdado',
    /if \(ehProblemaInformativo_\(p\[2\]\)\) status = STATUS_INFORMATIVO_;/.test(fonte),
    'a planilha em uso já tem linhas PENDENTE gravadas');
  ok('os dois nomes da lista casam com os que o coletor escreve',
    ctx.PROBLEMAS_INFORMATIVOS_.every(function (nome) {
      return fonte.indexOf("'" + nome + "'") !== -1;
    }), JSON.stringify(ctx.PROBLEMAS_INFORMATIVOS_) +
    ' — um nome fora de sincronia faz a lista não pegar nada, em silêncio');
})();

console.log('\n' + (falhas ? 'FALHOU: ' + falhas + ' de ' + provas : 'TUDO OK: ' + provas + ' provas'));
process.exit(falhas ? 1 : 0);
