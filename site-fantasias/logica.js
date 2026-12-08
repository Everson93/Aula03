/* Regras puras da landing — sem DOM, para rodar no navegador e no Node.
 * Valores em dinheiro são tratados em centavos para não acumular erro de ponto flutuante. */
(function (raiz, fabrica) {
  var mod = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else raiz.Logica = mod;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Infantil (idade em anos, numeração brasileira) e adulto.
  var TAMANHOS_INFANTIS = ['2', '4', '6', '8', '10', '12', '14'];
  var ORDEM_TAMANHOS = TAMANHOS_INFANTIS.concat(['PP', 'P', 'M', 'G', 'GG', 'XG']);

  // Tabela genérica de referência (adulto). Cada linha: tamanho, altura máx (cm), peso máx (kg).
  var TABELA_REFERENCIA = [
    ['PP', 155, 50],
    ['P', 165, 60],
    ['M', 172, 72],
    ['G', 180, 85],
    ['GG', 188, 100],
    ['XG', 999, 999]
  ];
  // Infantil: altura máx (cm) e peso máx (kg) de referência por tamanho.
  var TABELA_INFANTIL = [
    ['2', 92, 14], ['4', 104, 17], ['6', 116, 22], ['8', 128, 28], ['10', 140, 35], ['12', 152, 43], ['14', 999, 999]
  ];
  function ehInfantil(tamanhos) {
    return (tamanhos || []).length > 0 && tamanhos.every(function (t) { return TAMANHOS_INFANTIS.indexOf(t) !== -1; });
  }

  // Preço sempre em pt-BR: "R$ 1.234,50". Nunca toFixed — o ponto se lê como milhar.
  function formatarPreco(reais) {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(reais);
  }

  function centavos(reais) {
    return Math.round(Number(reais) * 100);
  }

  // "2027-02-13" -> "13/02/2027". Lê a string, sem passar por Date (fuso não desloca o dia).
  function dataBR(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
  }

  function diasEntre(isoInicio, isoFim) {
    var a = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoInicio || '');
    var b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoFim || '');
    if (!a || !b) return null;
    var ua = Date.UTC(+a[1], +a[2] - 1, +a[3]);
    var ub = Date.UTC(+b[1], +b[2] - 1, +b[3]);
    return Math.round((ub - ua) / 86400000);
  }

  var RE_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
  var DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

  // Aritmética de datas sempre em UTC sobre a string ISO: horário de verão e fuso não mexem no dia.
  function somarDias(iso, n) {
    var m = RE_ISO.exec(iso || '');
    if (!m) return '';
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + n));
    var p = function (x) { return (x < 10 ? '0' : '') + x; };
    return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
  }

  function diaSemana(iso) {
    var m = RE_ISO.exec(iso || '');
    return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay() : -1;
  }

  // "sex, 05/02/2027"
  function dataComDia(iso) {
    var d = diaSemana(iso);
    return d < 0 ? '' : DIAS_SEMANA[d] + ', ' + dataBR(iso);
  }

  /* Período do aluguel para uma festa.
   * Padrão de 3 dias: retira na véspera, devolve no dia seguinte à festa.
   * Cada dia extra empurra a devolução. Dia em que a loja não abre
   * (loja.diasFechados, 0 = domingo) nunca é dia de retirada nem de devolução:
   * a retirada recua (sem passar de hoje) e a devolução avança — sem custo.
   * Devolve null para data inválida ou que já passou. */
  function periodoAluguel(dataFesta, hoje, diasExtras, loja) {
    if (!RE_ISO.test(dataFesta || '') || !RE_ISO.test(hoje || '') || dataFesta < hoje) return null;
    var fechados = (loja && loja.diasFechados) || [];
    var fechado = function (iso) { return fechados.indexOf(diaSemana(iso)) !== -1; };
    var extras = Math.max(0, Math.floor(Number(diasExtras) || 0));
    var i;

    var retirada = somarDias(dataFesta, -1);
    for (i = 0; i < 7 && fechado(retirada) && retirada > hoje; i++) retirada = somarDias(retirada, -1);
    if (retirada < hoje) retirada = hoje;
    for (i = 0; i < 7 && fechado(retirada) && retirada < dataFesta; i++) retirada = somarDias(retirada, 1);

    var devolucaoPadrao = somarDias(dataFesta, 1 + extras);
    var devolucao = devolucaoPadrao;
    for (i = 0; i < 7 && fechado(devolucao); i++) devolucao = somarDias(devolucao, 1);

    return {
      dataFesta: dataFesta,
      retirada: retirada,
      devolucao: devolucao,
      dias: diasEntre(retirada, devolucao) + 1,
      diasExtras: extras,
      devolucaoAdiada: devolucao !== devolucaoPadrao
    };
  }

  /* ---------- estoque e agenda ----------
   * Cada peça física é uma unidade: "HW01-M-2" é a 2ª bruxa M.
   * Uma reserva ocupa a unidade da retirada até a devolução + a margem de
   * higienização da loja. Duas reservas da mesma unidade não podem se cruzar
   * (é a constraint de exclusão que o banco do MVP vai ter). */
  function unidades(fantasia, tamanho) {
    var n = (fantasia.estoque && fantasia.estoque[tamanho]) || 0;
    var lista = [];
    for (var i = 1; i <= n; i++) lista.push(fantasia.id + '-' + tamanho + '-' + i);
    return lista;
  }

  function seCruzam(ini1, fim1, ini2, fim2) {
    return ini1 <= fim2 && ini2 <= fim1;
  }

  function unidadeLivre(unidade, agenda, periodo, margem) {
    var fimNovo = somarDias(periodo.devolucao, margem);
    return !agenda.some(function (r) {
      return r.unidade === unidade && seCruzam(periodo.retirada, fimNovo, r.retirada, somarDias(r.devolucao, margem));
    });
  }

  /* { M: { total: 3, livres: ['HW01-M-1', ...] }, ... }. Sem período, todas as unidades contam como livres. */
  function disponibilidade(fantasia, agenda, periodo, margem) {
    var res = {};
    ordenarTamanhos(Object.keys(fantasia.tamanhos)).forEach(function (t) {
      var todas = unidades(fantasia, t);
      res[t] = {
        total: todas.length,
        livres: periodo ? todas.filter(function (u) { return unidadeLivre(u, agenda || [], periodo, margem || 0); }) : todas
      };
    });
    return res;
  }

  function tamanhosLivres(disp) {
    return Object.keys(disp).filter(function (t) { return disp[t].livres.length > 0; });
  }

  /* Primeira data de festa, a partir de dataFesta, em que o tamanho (ou qualquer tamanho) tem unidade livre. */
  function proximaDataLivre(fantasia, agenda, dataFesta, hoje, loja, tamanho, limiteDias) {
    var limite = limiteDias || 60;
    for (var i = 1; i <= limite; i++) {
      var data = somarDias(dataFesta, i);
      var per = periodoAluguel(data, hoje, 0, loja);
      if (!per) continue;
      var disp = disponibilidade(fantasia, agenda, per, loja.margemHigienizacao);
      var ok = tamanho ? (disp[tamanho] && disp[tamanho].livres.length > 0) : tamanhosLivres(disp).length > 0;
      if (ok) return data;
    }
    return null;
  }

  /* Confere a agenda como o banco conferiria: unidade existe, datas em ordem,
   * e nenhuma unidade com duas reservas que se cruzam (contando a margem). */
  function validarAgenda(fantasias, agenda, lojas) {
    var erros = [];
    var porId = {};
    fantasias.forEach(function (f) { porId[f.id] = f; });
    agenda.forEach(function (r, i) {
      var f = porId[r.fantasia];
      if (!f) { erros.push('reserva ' + i + ': fantasia ' + r.fantasia + ' não existe'); return; }
      if (unidades(f, r.tamanho).indexOf(r.unidade) === -1) erros.push('reserva ' + i + ': unidade ' + r.unidade + ' não existe no estoque');
      if (!RE_ISO.test(r.retirada) || !RE_ISO.test(r.devolucao) || r.retirada > r.devolucao) erros.push('reserva ' + i + ': datas inválidas');
      var margem = (lojas[f.loja] && lojas[f.loja].margemHigienizacao) || 0;
      for (var j = 0; j < i; j++) {
        var o = agenda[j];
        if (o.unidade === r.unidade &&
            seCruzam(r.retirada, somarDias(r.devolucao, margem), o.retirada, somarDias(o.devolucao, margem))) {
          erros.push('reservas ' + j + ' e ' + i + ' cruzam na unidade ' + r.unidade);
        }
      }
    });
    return erros;
  }

  /* Acessório alugado (vassoura, chapéu, espada) não tem etiqueta por peça:
   * tem quantidade. Livres = estoque − o pico de uso em qualquer dia do período
   * pedido (cada reserva ocupa da retirada até a devolução + margem). Pico por
   * dia, e não soma de tudo que cruza o período: duas reservas em sequência não
   * contam em dobro. reservas: [{ retirada, devolucao, qtd }] */
  function kitLivres(estoque, reservas, periodo, margem) {
    var total = Math.max(0, Math.floor(Number(estoque) || 0));
    if (!periodo) return total;
    var fim = somarDias(periodo.devolucao, margem || 0), pico = 0;
    for (var dia = periodo.retirada, i = 0; dia <= fim && i < 60; dia = somarDias(dia, 1), i++) {
      var uso = (reservas || []).reduce(function (s, r) {
        return s + (r.retirada <= dia && dia <= somarDias(r.devolucao, margem || 0) ? (r.qtd || 1) : 0);
      }, 0);
      if (uso > pico) pico = uso;
    }
    return Math.max(0, total - pico);
  }

  /* ---------- balcão e painel do ateliê ---------- */

  // CPF pelos dois dígitos verificadores. Rejeita sequências repetidas (111.111.111-11).
  function cpfValido(cpf) {
    var d = String(cpf || '').replace(/\D/g, '');
    if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
    for (var t = 9; t < 11; t++) {
      var soma = 0;
      for (var i = 0; i < t; i++) soma += Number(d[i]) * (t + 1 - i);
      if ((soma * 10) % 11 % 10 !== Number(d[t])) return false;
    }
    return true;
  }

  /* Acerto na devolução. A caução cobre multa de atraso e danos NOVOS
   * (os que não estão no laudo da retirada), cada um com valor próprio.
   * O que passar da caução é cobrado à parte; o que sobrar volta ao cliente.
   * { caucao, danos: [{ descricao, valor }], diasAtraso, valorDiaAtraso } */
  function acertoDevolucao(d) {
    var caucao = centavos(d.caucao || 0);
    var atraso = Math.max(0, Math.floor(Number(d.diasAtraso) || 0));
    var multa = atraso * centavos(d.valorDiaAtraso || 0);
    var danos = (d.danos || []).reduce(function (s, x) { return s + Math.max(0, centavos(x.valor || 0)); }, 0);
    var descontos = multa + danos;
    var retido = Math.min(caucao, descontos);
    return {
      caucao: caucao / 100,
      diasAtraso: atraso,
      multa: multa / 100,
      danos: danos / 100,
      retido: retido / 100,
      devolver: (caucao - retido) / 100,
      cobrar: (descontos - retido) / 100
    };
  }

  /* Cancelamento: até 7 dias antes da retirada, o sinal volta inteiro (CDC e regra
   * do site). Depois disso vale a política da loja, que o painel mostra. */
  function reembolsoCancelamento(sinalPago, retirada, hoje) {
    var dias = diasEntre(hoje, retirada);
    var integral = dias !== null && dias >= 7;
    return { integral: integral, diasAntes: dias, valor: integral ? centavos(sinalPago || 0) / 100 : 0 };
  }

  /* Onde está cada peça física num dia. reservas: [{ unidade, status, retirada,
   * devolucao, devolvidaEm }] com status já resolvido ('pendente', 'confirmada',
   * 'retirada', 'concluida', 'cancelada'). Prioridade: atrasada > com o cliente >
   * higienização > sai hoje > livre. */
  function situacaoUnidade(unidade, reservas, dia, margem) {
    var minhas = reservas.filter(function (r) { return r.unidade === unidade && r.status !== 'cancelada'; });
    var achar = function (cond) { for (var i = 0; i < minhas.length; i++) if (cond(minhas[i])) return minhas[i]; return null; };
    var r;
    if ((r = achar(function (x) { return x.status === 'retirada' && dia > x.devolucao; }))) {
      return { estado: 'atrasada', reserva: r, diasAtraso: diasEntre(r.devolucao, dia) };
    }
    if ((r = achar(function (x) { return x.status === 'retirada'; }))) return { estado: 'com-cliente', reserva: r };
    if ((r = achar(function (x) {
      return x.status === 'concluida' && x.devolvidaEm && dia >= x.devolvidaEm && dia <= somarDias(x.devolvidaEm, margem);
    }))) return { estado: 'higienizacao', reserva: r, ate: somarDias(r.devolvidaEm, margem) };
    if ((r = achar(function (x) { return (x.status === 'confirmada' || x.status === 'pendente') && x.retirada === dia; }))) {
      return { estado: 'sai-hoje', reserva: r };
    }
    var futuras = minhas.filter(function (x) { return (x.status === 'confirmada' || x.status === 'pendente') && x.retirada > dia; })
      .sort(function (a, b) { return a.retirada < b.retirada ? -1 : 1; });
    return { estado: 'livre', proxima: futuras[0] || null };
  }

  /* ---------- pagamentos (PDV) ----------
   * Cada linha de pagamento tem forma e valor. Troco só sai do dinheiro:
   * Pix, cartão e vale nunca passam do que falta. Pix e cartão só contam
   * depois de confirmados (Pix no app do banco, cartão "aprovado" na maquininha). */
  var FORMAS_PAGAMENTO = {
    dinheiro: { nome: 'Dinheiro' },
    pix: { nome: 'Pix', confirmar: true },
    debito: { nome: 'Cartão de débito', confirmar: true, cartao: true },
    credito: { nome: 'Cartão de crédito', confirmar: true, cartao: true, parcela: true },
    vale: { nome: 'Crédito na loja (vale)' }
  };

  // Divide em parcelas de centavos inteiros; a primeira leva o resto.
  function dividirParcelas(valor, n) {
    var c = centavos(valor), q = Math.max(1, Math.floor(Number(n) || 1));
    var base = Math.floor(c / q), resto = c - base * q;
    var lista = [];
    for (var i = 0; i < q; i++) lista.push((base + (i === 0 ? resto : 0)) / 100);
    return lista;
  }

  // Quantas parcelas cabem: até o máximo, sem parcela menor que a mínima.
  function maxParcelas(valor, cfg) {
    var max = (cfg && cfg.parcelasMax) || 1, min = (cfg && cfg.parcelaMinima) || 0;
    var cabe = min > 0 ? Math.floor(centavos(valor) / centavos(min)) : max;
    return Math.max(1, Math.min(max, cabe));
  }

  // Taxa estimada da maquininha (só para mostrar o líquido; a real vem da adquirente).
  function taxaEstimada(valor, forma, parcelas, taxas) {
    var t = taxas || {};
    var pct = forma === 'debito' ? t.debito : forma === 'credito' ? ((parcelas || 1) > 1 ? t.creditoParcelado : t.creditoVista) : forma === 'pix' ? t.pix : 0;
    var c = centavos(valor), taxa = Math.round(c * (Number(pct) || 0) / 100);
    return { percentual: Number(pct) || 0, taxa: taxa / 100, liquido: (c - taxa) / 100 };
  }

  /* linhas: [{ forma, valor, entregue?, parcelas?, confirmado? }]
   * opcoes: { valeDisponivel, parcelas: cfg } */
  function validarPagamentos(devido, linhas, opcoes) {
    var o = opcoes || {};
    var alvo = centavos(devido), soma = 0, naoDinheiro = 0, troco = 0, vale = 0;
    var erros = [];
    (linhas || []).forEach(function (l, i) {
      var n = i + 1, v = centavos(l.valor || 0), f = FORMAS_PAGAMENTO[l.forma];
      if (!f) { erros.push('Linha ' + n + ': escolha a forma de pagamento.'); return; }
      if (!(v > 0)) { erros.push('Linha ' + n + ' (' + f.nome + '): valor precisa ser maior que zero.'); return; }
      soma += v;
      if (l.forma === 'dinheiro') {
        var ent = l.entregue === '' || l.entregue == null ? v : centavos(l.entregue);
        if (ent < v) erros.push('Linha ' + n + ' (Dinheiro): o cliente entregou menos que o valor.');
        else troco += ent - v;
      } else {
        naoDinheiro += v;
        if (f.confirmar && !l.confirmado) erros.push('Linha ' + n + ' (' + f.nome + '): confirme ' + (f.cartao ? 'o "aprovado" na maquininha.' : 'o crédito no app do banco.'));
        if (l.forma === 'credito') {
          var p = Math.max(1, Math.floor(Number(l.parcelas) || 1));
          if (p > maxParcelas(v / 100, o.parcelas)) erros.push('Linha ' + n + ' (Crédito): no máximo ' + maxParcelas(v / 100, o.parcelas) + 'x para esse valor.');
        }
        if (l.forma === 'vale') vale += v;
      }
    });
    if (vale > centavos(o.valeDisponivel || 0)) erros.push('O cliente tem só ' + formatarPreco(centavos(o.valeDisponivel || 0) / 100) + ' de crédito na loja.');
    if (naoDinheiro > alvo) erros.push('Pix, cartão e vale passaram do total: troco só sai do dinheiro.');
    else if (soma > alvo) erros.push('A soma passou do total. Se o cliente deu mais em dinheiro, ponha o valor certo e o que ele entregou: o troco é calculado.');
    return { ok: !erros.length && soma === alvo, devido: alvo / 100, soma: soma / 100, falta: Math.max(0, alvo - soma) / 100, troco: troco / 100, erros: erros };
  }

  /* ---------- caixa ----------
   * caixa: { fundo, movimentos: [{ tipo, forma, valor }] }
   * tipo: 'entrada' | 'saida' | 'suprimento' | 'sangria'. Troco é saída em dinheiro. */
  function esperadoCaixa(caixa) {
    var e = {};
    Object.keys(FORMAS_PAGAMENTO).forEach(function (f) { e[f] = 0; });
    e.dinheiro = centavos(caixa.fundo || 0);
    (caixa.movimentos || []).forEach(function (m) {
      var v = centavos(m.valor || 0), f = m.tipo === 'suprimento' || m.tipo === 'sangria' ? 'dinheiro' : m.forma;
      if (!(f in e)) e[f] = 0;
      e[f] += m.tipo === 'entrada' || m.tipo === 'suprimento' ? v : -v;
    });
    Object.keys(e).forEach(function (f) { e[f] = e[f] / 100; });
    return e;
  }

  function conferirCaixa(esperado, contado) {
    var linhas = Object.keys(esperado).map(function (f) {
      var es = centavos(esperado[f]), co = centavos((contado || {})[f] || 0);
      return { forma: f, esperado: es / 100, contado: co / 100, diferenca: (co - es) / 100 };
    });
    var total = linhas.reduce(function (s, l) { return s + centavos(l.diferenca); }, 0) / 100;
    return { linhas: linhas, diferenca: total, confere: linhas.every(function (l) { return l.diferenca === 0; }) };
  }

  /* ---------- cadastro de cliente (LGPD) ----------
   * Só o necessário para o contrato de locação (art. 7º, V): identificar quem
   * leva a peça (nome, CPF), falar com ele (WhatsApp) e cobrar se ela não
   * voltar (endereço). E-mail, RG e medidas são opcionais. Marketing pede
   * consentimento à parte (art. 7º, I e art. 8º), nunca marcado de fábrica. */
  // "(91) 98888-7777" ou "91988887777" -> "5591988887777"
  function normalizarWhatsApp(w) {
    var d = String(w || '').replace(/\D/g, '');
    return d.length === 10 || d.length === 11 ? '55' + d : d;
  }

  function mascararCpf(cpf) {
    var d = String(cpf || '').replace(/\D/g, '');
    return d.length === 11 ? '***.' + d.slice(3, 6) + '.' + d.slice(6, 9) + '-**' : '';
  }

  function validarCliente(c) {
    var erros = [];
    var e = c.endereco || {};
    if (String(c.nome || '').trim().split(/\s+/).length < 2) erros.push('Nome e sobrenome.');
    if (!cpfValido(c.cpf)) erros.push('CPF válido.');
    if (!numeroWhatsAppValido(normalizarWhatsApp(c.whatsapp))) erros.push('WhatsApp com DDD.');
    if (String(e.cep || '').replace(/\D/g, '').length !== 8) erros.push('CEP com 8 números.');
    if (!String(e.rua || '').trim() || !String(e.numero || '').trim() || !String(e.bairro || '').trim() || !String(e.cidade || '').trim()) erros.push('Endereço completo (rua, número, bairro, cidade).');
    if (c.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.email)) erros.push('E-mail em formato válido (ou deixe em branco).');
    if (!c.avisoPrivacidade) erros.push('Mostrar o aviso de privacidade ao cliente.');
    return erros;
  }

  function somarAnos(iso, anos) {
    var m = RE_ISO.exec(iso || '');
    if (!m) return '';
    var ano = +m[1] + anos, mes = m[2], dia = m[3];
    if (mes === '02' && dia === '29' && !((ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0)) dia = '28';
    return ano + '-' + mes + '-' + dia;
  }

  /* Pode apagar (anonimizar) o cadastro? Não com locação em andamento, nem
   * antes de terminar a guarda depois da última locação (defesa em eventual
   * reclamação: art. 16, I e art. 7º, VI). pedidos: [{ status, devolucao, devolvidaEm }] */
  function situacaoEliminacao(pedidos, hoje, anos) {
    var ativos = pedidos.filter(function (p) { return p.status === 'pendente' || p.status === 'confirmada' || p.status === 'retirada'; });
    if (ativos.length) return { pode: false, motivo: 'locacao', ate: '' };
    var ultima = pedidos.filter(function (p) { return p.status === 'concluida'; })
      .map(function (p) { return p.devolvidaEm || p.devolucao; }).sort().pop();
    if (!ultima) return { pode: true, motivo: '', ate: '' };
    var ate = somarAnos(ultima, anos);
    return hoje >= ate ? { pode: true, motivo: '', ate: ate } : { pode: false, motivo: 'guarda', ate: ate };
  }

  // Tira tudo que identifica a pessoa; o histórico de locações fica, sem nome.
  function anonimizarCliente(c, quando) {
    return {
      id: c.id, anonimizado: true, nome: 'Cliente anonimizado ' + c.id, cpf: '', whatsapp: '', email: '', rg: '',
      endereco: null, medidas: null, credito: 0, marketing: { consentido: false },
      criadoEm: c.criadoEm, anonimizadoEm: quando,
      log: [{ quando: quando, acao: 'Dados pessoais anonimizados a pedido do titular ou fim da guarda' }]
    };
  }

  /* ---------- site: onde estamos ----------
   * horarios: [{ dias: [1,2,3,4,5], abre: '09:00', fecha: '18:00' }] — 0 = domingo. */
  var NOMES_DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  var SCHEMA_DIAS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  function horaCurta(h) { var m = /^(\d{1,2}):(\d{2})$/.exec(h || ''); return m ? Number(m[1]) + 'h' + (m[2] === '00' ? '' : m[2]) : ''; }
  function faixaDias(d) {
    var l = d.slice().sort(function (a, b) { return a - b; });
    var seguidos = l.every(function (x, i) { return i === 0 || x === l[i - 1] + 1; });
    if (l.length === 1) return NOMES_DIAS[l[0]];
    if (seguidos && l.length > 2) return NOMES_DIAS[l[0]] + ' a ' + NOMES_DIAS[l[l.length - 1]].toLowerCase();
    return l.map(function (x, i) { return i ? NOMES_DIAS[x].toLowerCase() : NOMES_DIAS[x]; }).join(', ').replace(/, ([^,]*)$/, ' e $1');
  }
  // ["Segunda a sexta: 9h às 18h", "Sábado: 9h às 13h", "Domingo: fechado"]
  function textoHorarios(horarios) {
    var abertos = {};
    var linhas = (horarios || []).map(function (h) {
      h.dias.forEach(function (d) { abertos[d] = 1; });
      return faixaDias(h.dias) + ': ' + horaCurta(h.abre) + ' às ' + horaCurta(h.fecha);
    });
    var fechados = [0, 1, 2, 3, 4, 5, 6].filter(function (d) { return !abertos[d]; });
    if (fechados.length) linhas.push(faixaDias(fechados) + ': fechado');
    return linhas;
  }
  function diasSemHorario(horarios) {
    var abertos = {};
    (horarios || []).forEach(function (h) { h.dias.forEach(function (d) { abertos[d] = 1; }); });
    return [0, 1, 2, 3, 4, 5, 6].filter(function (d) { return !abertos[d]; });
  }
  function linkMapa(endereco) {
    return endereco ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(endereco) : '';
  }
  // Dados estruturados (schema.org) para o Google mostrar endereço, horário e telefone.
  function dadosEstruturados(cfg, url) {
    var local = cfg.local || {};
    var loja = cfg.lojas[Object.keys(cfg.lojas)[0]];
    var d = { '@context': 'https://schema.org', '@type': 'ClothingStore', name: cfg.nomeSite,
      alternateName: cfg.atelie, description: 'Aluguel de trajes juninos e fantasias.' };
    if (url) d.url = url;
    if (loja.whatsapp) d.telephone = '+' + loja.whatsapp;
    if (local.endereco) d.address = { '@type': 'PostalAddress', streetAddress: local.endereco, addressLocality: local.cidade || '', addressRegion: local.uf || '', addressCountry: 'BR' };
    if ((local.horarios || []).length) d.openingHoursSpecification = local.horarios.map(function (h) {
      return { '@type': 'OpeningHoursSpecification', dayOfWeek: h.dias.map(function (x) { return 'https://schema.org/' + ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][x]; }), opens: h.abre, closes: h.fecha };
    });
    if (cfg.instagram) d.sameAs = ['https://www.instagram.com/' + cfg.instagram.replace(/^@/, '')];
    return d;
  }

  /* ---------- agenda de prova ----------
   * Horários de prova de um dia: de "abre" até "fecha − duração", de duração em
   * duração. Cada horário comporta "provadores" provas ao mesmo tempo.
   * ocupados: ['09:30', '09:30', '14:00'] (uma entrada por prova marcada). */
  function minutos(h) { var m = /^(\d{1,2}):(\d{2})$/.exec(h || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; }
  function hhmm(min) { return ('0' + Math.floor(min / 60)).slice(-2) + ':' + ('0' + (min % 60)).slice(-2); }
  function horariosDeProva(dataIso, horarios, duracaoMin, ocupados, provadores) {
    var dsem = diaSemana(dataIso);
    var dur = Math.max(5, Number(duracaoMin) || 30), cap = Math.max(1, Number(provadores) || 1);
    var out = [];
    (horarios || []).filter(function (h) { return h.dias.indexOf(dsem) !== -1; }).forEach(function (h) {
      for (var t = minutos(h.abre); t + dur <= minutos(h.fecha); t += dur) {
        var hora = hhmm(t);
        var usados = (ocupados || []).filter(function (o) { return o === hora; }).length;
        out.push({ hora: hora, usados: usados, livre: usados < cap });
      }
    });
    return out;
  }

  /* ---------- orçamento para grupos ----------
   * d: { nomeSite, id, para, itens: [{ nome, tamanho, preco }], complementos: [{ nome, qtd, preco }],
   *      periodo, valores: { total, sinal, caucao, desconto, percentualSinal }, validoAte } */
  function textoOrcamento(d) {
    var grupos = {}, ordem = [];
    (d.itens || []).forEach(function (it) {
      if (!grupos[it.nome]) { grupos[it.nome] = { n: 0, tams: [], valor: 0 }; ordem.push(it.nome); }
      var g = grupos[it.nome];
      g.n++; g.valor += centavos(it.preco);
      if (g.tams.indexOf(it.tamanho) === -1) g.tams.push(it.tamanho);
    });
    var v = d.valores;
    var l = ['Orçamento ' + d.id + ' — ' + d.nomeSite + (d.para ? '\nPara: ' + d.para : ''), ''];
    if (d.periodo) l.push('Festa: ' + dataComDia(d.periodo.dataFesta) + '\nRetirada: ' + dataComDia(d.periodo.retirada) + ' · Devolução: ' + dataComDia(d.periodo.devolucao), '');
    ordem.forEach(function (nome) {
      var g = grupos[nome];
      l.push('• ' + g.n + '× ' + nome + ' (' + (g.tams.length > 1 ? 'tamanhos ' : 'tamanho ') + ordenarTamanhos(g.tams).join(', ') + '): ' + formatarPreco(g.valor / 100));
    });
    (d.complementos || []).forEach(function (k) { l.push('• ' + (k.qtd || 1) + '× ' + k.nome + ': ' + formatarPreco(centavos(k.preco) * (k.qtd || 1) / 100)); });
    l.push('');
    if (v.desconto) l.push('Desconto: − ' + formatarPreco(v.desconto));
    l.push('Total: ' + formatarPreco(v.total));
    if ((d.itens || []).length) {
      l.push('Sinal para garantir as peças (' + v.percentualSinal + '%): ' + formatarPreco(v.sinal));
      l.push('Caução (volta na devolução): ' + formatarPreco(v.caucao));
    }
    l.push('', 'Válido até ' + dataBR(d.validoAte) + '. As peças só ficam garantidas depois do sinal.');
    return l.join('\n');
  }

  /* ---------- perfis de acesso ----------
   * operadores: [{ nome, papel }]; permissoes: { papel: [ações] }. */
  function papelDe(nome, operadores) {
    var o = (operadores || []).find(function (x) { return (x.nome || x) === nome; });
    return o ? (o.papel || 'atendente') : 'atendente';
  }
  function pode(nome, acao, operadores, permissoes) {
    return ((permissoes || {})[papelDe(nome, operadores)] || []).indexOf(acao) !== -1;
  }
  // Desconto em % do valor bruto (aluguel + extras + complementos).
  function percentualDesconto(desconto, bruto) {
    var b = centavos(bruto);
    return b > 0 ? Math.round(centavos(desconto) * 10000 / b) / 100 : 0;
  }

  /* ---------- lembretes do dia ----------
   * Os mesmos textos viram os modelos aprovados quando a API oficial do WhatsApp
   * entrar (Fase 2); até lá, cada um sai com um clique.
   * d: { dia, nomeSite, endereco, horarioDevolucao,
   *      pedidos: [{ id, status, retirada, devolucao, nome, whatsapp, pecas, diaExtra }],
   *      provas: [{ id, dia, hora, nome, whatsapp, status }] } */
  function lembretesDoDia(d) {
    var amanha = somarDias(d.dia, 1), out = [];
    var primeiro = function (n) { return String(n || '').split(' ')[0]; };
    var onde = d.endereco ? ' Endereço: ' + d.endereco + '.' : '';
    (d.pedidos || []).forEach(function (p) {
      if (!numeroWhatsAppValido(p.whatsapp)) return;
      if (p.status === 'confirmada' && p.retirada === amanha) {
        out.push({ tipo: 'retirada', ref: p.id, nome: p.nome, whatsapp: p.whatsapp,
          texto: 'Olá, ' + primeiro(p.nome) + '! Amanhã (' + dataComDia(p.retirada) + ') é dia de retirar ' + p.pecas + ' no ' + d.nomeSite + '. Traga um documento com foto.' + onde });
      }
      if (p.status === 'retirada' && p.devolucao === d.dia) {
        out.push({ tipo: 'devolucao', ref: p.id, nome: p.nome, whatsapp: p.whatsapp,
          texto: 'Olá, ' + primeiro(p.nome) + '! Hoje é o dia de devolver ' + p.pecas + ' no ' + d.nomeSite + ', até ' + (d.horarioDevolucao || '18h') + '. Esperamos que a festa tenha sido ótima!' + onde });
      }
      if (p.status === 'retirada' && p.devolucao < d.dia) {
        var n = diasEntre(p.devolucao, d.dia);
        out.push({ tipo: 'atraso', ref: p.id, nome: p.nome, whatsapp: p.whatsapp, dias: n,
          texto: 'Olá, ' + primeiro(p.nome) + '. A devolução de ' + p.pecas + ' era em ' + dataBR(p.devolucao) + ' (' + n + (n === 1 ? ' dia' : ' dias') + ' de atraso). ' +
            'Cada dia é cobrado como dia extra (' + formatarPreco(p.diaExtra) + '). Podemos combinar a devolução para hoje?' });
      }
    });
    (d.provas || []).forEach(function (x) {
      if (x.status === 'marcada' && x.dia === amanha && numeroWhatsAppValido(x.whatsapp)) {
        out.push({ tipo: 'prova', ref: x.id, nome: x.nome, whatsapp: x.whatsapp,
          texto: 'Olá, ' + primeiro(x.nome) + '! Lembrando da sua prova amanhã (' + dataComDia(x.dia) + ') às ' + x.hora + ' no ' + d.nomeSite + '.' + onde + ' Se não puder vir, avise por aqui.' });
      }
    });
    var ordem = { atraso: 0, devolucao: 1, retirada: 2, prova: 3 };
    return out.sort(function (a, b) { return ordem[a.tipo] - ordem[b.tipo]; });
  }

  /* ---------- relatórios ----------
   * Um pedido conta no mês em que a peça sai (retirada). Não contam: cancelado,
   * expirado, aguardando sinal. pedidos: [{ status, retirada, devolucao, devolvidaEm,
   * valores: { total }, itens: [{ fantasia, unidade }] }] */
  var CONTA = ['confirmada', 'retirada', 'concluida'];
  function mesDe(iso) { return String(iso || '').slice(0, 7); }
  function somarMeses(mes, n) {
    var a = Number(mes.slice(0, 4)), m = Number(mes.slice(5, 7)) - 1 + n;
    a += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    return a + '-' + ('0' + (m + 1)).slice(-2);
  }
  function relatorioMes(pedidos, mes) {
    var doMes = pedidos.filter(function (p) { return CONTA.indexOf(p.status) !== -1 && mesDe(p.retirada) === mes; });
    var fat = doMes.reduce(function (s, p) { return s + centavos(p.valores.total); }, 0);
    var porFantasia = {};
    doMes.forEach(function (p) { (p.itens || []).forEach(function (it) { porFantasia[it.fantasia] = (porFantasia[it.fantasia] || 0) + 1; }); });
    var pecas = Object.keys(porFantasia).reduce(function (s, k) { return s + porFantasia[k]; }, 0);
    return {
      mes: mes, faturamento: fat / 100, pedidos: doMes.length, pecas: pecas,
      ticket: doMes.length ? Math.round(fat / doMes.length) / 100 : 0,
      ranking: Object.keys(porFantasia).map(function (k) { return { fantasia: k, n: porFantasia[k] }; })
        .sort(function (a, b) { return b.n - a.n || (a.fantasia < b.fantasia ? -1 : 1); })
    };
  }
  function faturamentoPorMes(pedidos, ultimoMes, n) {
    var out = [];
    for (var i = n - 1; i >= 0; i--) { var m = somarMeses(ultimoMes, -i); out.push({ mes: m, valor: relatorioMes(pedidos, m).faturamento }); }
    return out;
  }
  /* Ocupação do mês: peça-dias com cliente (retirada..devolução dentro do mês) ÷
   * (peças do acervo × dias do mês). */
  function ocupacaoMes(pedidos, mes, totalPecas) {
    var ini = mes + '-01', fim = somarDias(somarMeses(mes, 1) + '-01', -1);
    var diasMes = diasEntre(ini, fim) + 1, usados = 0;
    pedidos.filter(function (p) { return CONTA.indexOf(p.status) !== -1; }).forEach(function (p) {
      var a = p.retirada > ini ? p.retirada : ini, b = p.devolucao < fim ? p.devolucao : fim;
      if (a <= b) usados += (diasEntre(a, b) + 1) * (p.itens || []).length;
    });
    return totalPecas ? Math.round(usados * 1000 / (totalPecas * diasMes)) / 10 : 0;
  }
  /* Peças sem nenhuma saída nos últimos "dias" até "hoje" (candidatas a sair do acervo). */
  function pecasParadas(unidadesTodas, pedidos, hoje, dias) {
    var desde = somarDias(hoje, -dias), saiu = {};
    pedidos.filter(function (p) { return CONTA.indexOf(p.status) !== -1 && p.retirada >= desde && p.retirada <= hoje; })
      .forEach(function (p) { (p.itens || []).forEach(function (it) { saiu[it.unidade] = 1; }); });
    return unidadesTodas.filter(function (u) { return !saiu[u]; });
  }
  function nomeMes(mes) {
    var m = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][Number(mes.slice(5, 7)) - 1];
    return m + '/' + mes.slice(2, 4);
  }

  /* Medição: Plausible não usa cookies (pode medir direto); GA4 usa, então só
   * depois que o visitante aceitar (LGPD). escolha: 'aceito' | 'recusado' | '' */
  function medicaoPermitida(medicao, escolha) {
    if (medicao === 'plausible') return true;
    if (medicao === 'ga4') return escolha === 'aceito';
    return false;
  }

  /* ---------- cadastro do acervo ----------
   * As mesmas regras que conferir_landing.js aplica ao dados.js valem para uma
   * fantasia cadastrada na tela: o que entra pelo sistema não fura a suíte. */
  var MARCAS = /marvel|disney|batman|superman|homem[- ]aranha|spider|frozen|elsa|mulher[- ]maravilha|harry potter|jack sparrow|piratas do caribe|star wars|pokemon/i;
  function temMarcaRegistrada(texto) { return MARCAS.test(String(texto || '')); }

  var PREFIXOS = { junina: 'JN', carnaval: 'CV', halloween: 'HW', decadas: 'DC', medieval: 'MD', herois: 'HR', historia: 'HS' };
  // Código curto: prefixo pelo público/tema + próximo número livre (JN07, IN07...).
  function proximoCodigo(fantasias, nova) {
    var pref = nova.publico === 'infantil' ? 'IN' : (PREFIXOS[(nova.temas || [])[0]] || 'FT');
    var maior = (fantasias || []).reduce(function (m, f) {
      var r = new RegExp('^' + pref + '(\\d+)$').exec(f.id);
      return r ? Math.max(m, Number(r[1])) : m;
    }, 0);
    return pref + ('0' + (maior + 1)).slice(-2);
  }

  function validarFantasia(f, existentes, temasValidos) {
    var e = [];
    var outros = (existentes || []).filter(function (x) { return x.id !== f.id || f.__nova; });
    if (!/^[A-Z]{2}\d{2,4}$/.test(f.id || '')) e.push('Código no formato de 2 letras e 2 números (ex.: JN07).');
    else if (f.__nova && (existentes || []).some(function (x) { return x.id === f.id; })) e.push('Já existe fantasia com o código ' + f.id + '.');
    if (String(f.nome || '').trim().length < 3) e.push('Nome da fantasia.');
    else if (outros.some(function (x) { return normalizar(x.nome) === normalizar(f.nome) && x.id !== f.id; })) e.push('Já existe fantasia com esse nome.');
    if (temMarcaRegistrada([f.nome, f.descricao, (f.palavras || []).join(' ')].join(' '))) e.push('Sem nome de personagem ou marca registrada: use um nome descritivo (veja o README).');
    if (!(f.temas || []).length || !f.temas.every(function (t) { return (temasValidos || []).indexOf(t) !== -1; })) e.push('Escolha ao menos um tema.');
    if (['feminino', 'masculino', 'unissex'].indexOf(f.genero) === -1) e.push('Para quem: feminino, masculino ou unissex.');
    if (!(f.preco > 0)) e.push('Preço do aluguel maior que zero.');
    if (!(f.diaExtra > 0)) e.push('Valor do dia extra maior que zero.');
    if (!(f.caucao >= 0)) e.push('Caução (pode ser zero).');
    if (!(f.reposicao > f.caucao)) e.push('Valor de reposição maior que a caução.');
    var tams = Object.keys(f.tamanhos || {});
    if (!tams.length) e.push('Ao menos um tamanho.');
    if (tams.some(function (t) { return ORDEM_TAMANHOS.indexOf(t) === -1; })) e.push('Tamanho desconhecido.');
    else if (tams.length && (f.publico === 'infantil') !== ehInfantil(tams)) e.push(f.publico === 'infantil' ? 'Peça infantil usa tamanhos de 2 a 14.' : 'Peça adulta usa tamanhos de PP a XG.');
    tams.forEach(function (t) {
      var m = f.tamanhos[t];
      if (!m || m.length !== 4 || !m.every(function (n) { return n > 0; })) e.push('Tamanho ' + t + ': as 4 medidas (busto, cintura, quadril, altura).');
      var q = (f.estoque || {})[t];
      if (!(Number.isInteger(q) && q > 0)) e.push('Tamanho ' + t + ': quantas peças (1 ou mais).');
    });
    var kids = (f.kit || []).map(function (k) { return k.id; });
    if (kids.some(function (id, i) { return kids.indexOf(id) !== i; })) e.push('Complementos com código repetido.');
    (f.kit || []).forEach(function (k) {
      if (!String(k.nome || '').trim() || !(k.preco > 0) || ['venda', 'aluguel'].indexOf(k.tipo) === -1) e.push('Complemento: nome, tipo e preço maior que zero.');
      if (k.tipo === 'aluguel' && !(Number.isInteger(k.estoque) && k.estoque > 0)) e.push('Complemento de aluguel "' + (k.nome || '') + '": quantas unidades.');
    });
    if ((f.fotos || []).length > 4) e.push('No máximo 4 fotos.');
    return e.filter(function (x, i, a) { return a.indexOf(x) === i; });
  }

  /* dados.js a partir do acervo atual (para levar o cadastro feito no sistema ao
   * site publicado). Foto vira caminho de arquivo: fotos/<código>-<n>.jpg. */
  function gerarDadosJs(temas, fantasias) {
    var limpa = fantasias.map(function (f) {
      var x = {};
      ['id', 'nome', 'loja', 'temas', 'genero', 'publico', 'preco', 'diaExtra', 'caucao', 'reposicao', 'cor', 'descricao',
        'tamanhos', 'estoque', 'inclui', 'kit', 'palavras', 'fotos', 'ativo'].forEach(function (k) { if (f[k] !== undefined) x[k] = f[k]; });
      if (x.publico === 'adulto') delete x.publico;
      if (x.ativo !== false) delete x.ativo;
      x.fotos = (f.fotos || []).map(function (src, i) { return /^data:/.test(src) ? 'fotos/' + f.id + '-' + (i + 1) + '.jpg' : src; });
      return x;
    });
    return '/* ===== Acervo da vitrine =====\n * Gerado pelo sistema do ateliê (Acervo > Exportar para o site).\n' +
      ' * Fotos: salve cada imagem na pasta fotos/ com o nome indicado em "fotos". */\n' +
      'window.TEMAS = ' + JSON.stringify(temas, null, 2) + ';\n\n' +
      'window.FANTASIAS = ' + JSON.stringify(limpa, null, 2) + ';\n';
  }

  /* ---------- itens à venda (maquiagem, chapéu, meia-calça...) ----------
   * Peça que a loja vende, com estoque próprio, sem ligação com uma fantasia.
   * Produto: { id: 'V001', nome, preco (reais), estoque (inteiro ≥ 0), ativo }.
   * No pedido, entra como complemento de venda: { produtoId, nome, tipo: 'venda', preco, qtd }. */
  function proximoCodigoProduto(produtos) {
    var maior = (produtos || []).reduce(function (m, p) {
      var r = /^V(\d+)$/.exec(p.id || '');
      return r ? Math.max(m, Number(r[1])) : m;
    }, 0);
    return 'V' + ('00' + (maior + 1)).slice(-3);
  }
  function validarProduto(p, existentes) {
    var e = [];
    var outros = p.__novo ? (existentes || []) : (existentes || []).filter(function (x) { return x.id !== p.id; });
    if (!/^V\d{3,4}$/.test(p.id || '')) e.push('Código no formato V001.');
    else if (p.__novo && (existentes || []).some(function (x) { return x.id === p.id; })) e.push('Já existe item com o código ' + p.id + '.');
    if (String(p.nome || '').trim().length < 2) e.push('Nome do item.');
    else if (outros.some(function (x) { return normalizar(x.nome) === normalizar(p.nome); })) e.push('Já existe item com esse nome.');
    if (!(centavos(p.preco) > 0)) e.push('Preço de venda maior que zero.');
    if (!(Number.isInteger(p.estoque) && p.estoque >= 0)) e.push('Estoque: número inteiro, zero ou mais.');
    return e;
  }
  // Itens que o pedido leva a mais do que há na prateleira (item fora de venda conta como zero).
  function faltaEstoque(complementos, produtos) {
    var pede = {};
    (complementos || []).forEach(function (k) { if (k.produtoId) pede[k.produtoId] = (pede[k.produtoId] || 0) + (k.qtd || 1); });
    return Object.keys(pede).map(function (id) {
      var p = (produtos || []).find(function (x) { return x.id === id; });
      return { produtoId: id, nome: p ? p.nome : id, pede: pede[id], tem: p && p.ativo !== false ? p.estoque : 0 };
    }).filter(function (x) { return x.pede > x.tem; });
  }
  /* Estoque depois do pedido: sinal -1 baixa (venda), +1 devolve (cancelamento).
   * Devolve uma lista nova; a recebida não muda. */
  function movimentarEstoque(produtos, complementos, sinal) {
    var delta = {};
    (complementos || []).forEach(function (k) { if (k.produtoId) delta[k.produtoId] = (delta[k.produtoId] || 0) + (k.qtd || 1) * sinal; });
    return (produtos || []).map(function (p) {
      return delta[p.id] ? Object.assign({}, p, { estoque: Math.max(0, p.estoque + delta[p.id]) }) : p;
    });
  }

  /* ---------- dados da loja ajustados no sistema ----------
   * A dona preenche no painel (Configurações) o que antes ficava no config.js:
   * WhatsApp, endereço, chave Pix, CNPJ. O ajuste vale por cima do config.js,
   * no painel e no site. Campo ausente não mexe; campo vazio apaga. */
  var CAMPOS_LOJA = ['whatsapp', 'endereco', 'cidade', 'uf', 'referencia', 'instagram', 'chavePix', 'documento', 'enderecoContrato'];
  function aplicarConfigLoja(config, ajustes) {
    var a = ajustes || {};
    function tem(k) { return typeof a[k] === 'string'; }
    if (tem('whatsapp')) {
      var w = normalizarWhatsApp(a.whatsapp);
      config.whatsappCentral = w;
      Object.keys(config.lojas || {}).forEach(function (k) { config.lojas[k].whatsapp = w; });
    }
    config.local = config.local || {};
    ['endereco', 'cidade', 'uf', 'referencia'].forEach(function (k) { if (tem(k)) config.local[k] = a[k].trim(); });
    if (tem('cidade') && a.cidade.trim()) config.cidade = a.cidade.trim();
    if (tem('uf')) config.local.uf = a.uf.trim().toUpperCase();
    if (tem('instagram')) config.instagram = a.instagram.trim();
    if (tem('chavePix')) { config.pagamentos = config.pagamentos || {}; config.pagamentos.chavePix = a.chavePix.trim(); }
    config.contrato = config.contrato || {};
    if (tem('documento')) config.contrato.documento = a.documento.trim();
    if (tem('enderecoContrato')) config.contrato.endereco = a.enderecoContrato.trim();
    return config;
  }

  function normalizar(texto) {
    return String(texto || '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .trim();
  }

  function ordenarTamanhos(lista) {
    return lista.slice().sort(function (a, b) {
      return ORDEM_TAMANHOS.indexOf(a) - ORDEM_TAMANHOS.indexOf(b);
    });
  }

  /* Sugere o tamanho pela altura e pelo peso: vale o maior dos dois índices
   * (quem é alto e magro ainda precisa do comprimento). Se a fantasia não tem
   * o tamanho ideal, sobe para o próximo disponível; se não houver maior,
   * devolve null — sugerir um menor seria mentir. */
  function sugerirTamanho(alturaCm, pesoKg, disponiveis) {
    var altura = Number(alturaCm);
    var peso = Number(pesoKg);
    if (!(altura > 0) || !(peso > 0)) return null;

    // Peça infantil usa a tabela de criança; o resto, a de adulto.
    var tabela = ehInfantil(disponiveis) ? TABELA_INFANTIL : TABELA_REFERENCIA;
    var idxAltura = tabela.findIndex(function (l) { return altura <= l[1]; });
    var idxPeso = tabela.findIndex(function (l) { return peso <= l[2]; });
    var ideal = tabela[Math.max(idxAltura, idxPeso)][0];

    var lista = ordenarTamanhos(disponiveis || []);
    if (lista.indexOf(ideal) !== -1) return { tamanho: ideal, ideal: ideal, exato: true };
    var posIdeal = ORDEM_TAMANHOS.indexOf(ideal);
    for (var i = 0; i < lista.length; i++) {
      if (ORDEM_TAMANHOS.indexOf(lista[i]) > posIdeal) {
        return { tamanho: lista[i], ideal: ideal, exato: false };
      }
    }
    return { tamanho: null, ideal: ideal, exato: false };
  }

  /* filtros: { texto, tema, genero, precoMax, tamanho } — todos opcionais. */
  function filtrar(fantasias, filtros) {
    var f = filtros || {};
    var termo = normalizar(f.texto);
    return fantasias.filter(function (x) {
      if (x.ativo === false && !f.incluirForaDaVitrine) return false;
      if (f.tema && x.temas.indexOf(f.tema) === -1) return false;
      if (f.genero && x.genero !== f.genero && x.genero !== 'unissex') return false;
      if (f.publico && (x.publico || 'adulto') !== f.publico) return false;
      if (f.precoMax && x.preco > Number(f.precoMax)) return false;
      if (f.tamanho && !Object.prototype.hasOwnProperty.call(x.tamanhos, f.tamanho)) return false;
      if (termo) {
        var alvo = normalizar([x.nome, x.descricao, x.temas.join(' '), (x.palavras || []).join(' ')].join(' '));
        var partes = termo.split(/\s+/);
        for (var i = 0; i < partes.length; i++) if (alvo.indexOf(partes[i]) === -1) return false;
      }
      return true;
    });
  }

  /* Orçamento estimado. kitIds: ids dos itens do kit marcados.
   * O sinal incide sobre aluguel + kit; a caução é à parte (devolvida). */
  function calcularOrcamento(fantasia, kitIds, percentualSinal, diasExtras) {
    var marcados = (fantasia.kit || []).filter(function (k) { return (kitIds || []).indexOf(k.id) !== -1; });
    var extras = Math.max(0, Math.floor(Number(diasExtras) || 0));
    var extra = centavos(fantasia.diaExtra || 0) * extras;
    var aluguel = centavos(fantasia.preco) + extra;
    var kit = marcados.reduce(function (s, k) { return s + centavos(k.preco); }, 0);
    var total = aluguel + kit;
    var pct = Math.min(50, Math.max(30, Number(percentualSinal) || 30));
    var sinal = Math.round((total * pct) / 100);
    return {
      aluguel: aluguel / 100,
      diasExtras: extras,
      valorDiasExtras: extra / 100,
      kit: kit / 100,
      total: total / 100,
      percentualSinal: pct,
      sinal: sinal / 100,
      saldo: (total - sinal) / 100,
      caucao: centavos(fantasia.caucao) / 100,
      itensKit: marcados
    };
  }

  /* dados: { nomeSite, fantasia, tamanho, dataFesta, periodo, orcamento, indisponivel }
   * indisponivel = o tamanho escolhido não tem unidade livre na data: a mensagem
   * vira pergunta (outra data ou tamanho), para a loja não ler como reserva. */
  function mensagemReserva(dados) {
    var f = dados.fantasia;
    var o = dados.orcamento;
    var p = dados.periodo;
    var linhas = [
      dados.indisponivel
        ? 'Olá! Vi no site ' + dados.nomeSite + ' que esta fantasia está esgotada na minha data. Têm outra data ou tamanho?'
        : 'Olá! Vi no site ' + dados.nomeSite + ' e quero reservar:',
      '',
      '• Fantasia: ' + f.nome + ' (cód. ' + f.id + ')',
      '• Tamanho: ' + (dados.tamanho || 'preciso de ajuda para escolher'),
      '• Data da festa: ' + (dataComDia(dados.dataFesta) || 'ainda não defini')
    ];
    if (p) {
      linhas.push('• Retirada: ' + dataComDia(p.retirada));
      linhas.push('• Devolução: ' + dataComDia(p.devolucao) +
        (p.diasExtras ? ' (' + p.diasExtras + (p.diasExtras === 1 ? ' dia extra' : ' dias extras') + ')' : ''));
    }
    if (o.itensKit.length) {
      linhas.push('• Kit: ' + o.itensKit.map(function (k) { return k.nome; }).join(', '));
    }
    linhas.push('• Total estimado: ' + formatarPreco(o.total) + ' (sinal de ' + o.percentualSinal + '%: ' + formatarPreco(o.sinal) + ')');
    linhas.push('• Caução: ' + formatarPreco(o.caucao));
    linhas.push('', dados.indisponivel ? 'Obrigado!' : (p ? 'Pelo site aparece disponível. Podem confirmar?' : 'Está disponível nessa data?'));
    return linhas.join('\n');
  }


  function numeroWhatsAppValido(numero) {
    return /^55\d{10,11}$/.test(String(numero || ''));
  }

  function linkWhatsApp(numero, texto) {
    return 'https://wa.me/' + numero + '?text=' + encodeURIComponent(texto);
  }

  return {
    ORDEM_TAMANHOS: ORDEM_TAMANHOS,
    TAMANHOS_INFANTIS: TAMANHOS_INFANTIS,
    ehInfantil: ehInfantil,
    formatarPreco: formatarPreco,
    dataBR: dataBR,
    diasEntre: diasEntre,
    normalizar: normalizar,
    ordenarTamanhos: ordenarTamanhos,
    sugerirTamanho: sugerirTamanho,
    filtrar: filtrar,
    calcularOrcamento: calcularOrcamento,
    somarDias: somarDias,
    diaSemana: diaSemana,
    dataComDia: dataComDia,
    periodoAluguel: periodoAluguel,
    unidades: unidades,
    disponibilidade: disponibilidade,
    tamanhosLivres: tamanhosLivres,
    proximaDataLivre: proximaDataLivre,
    validarAgenda: validarAgenda,
    kitLivres: kitLivres,
    textoHorarios: textoHorarios,
    temMarcaRegistrada: temMarcaRegistrada,
    proximoCodigo: proximoCodigo,
    validarFantasia: validarFantasia,
    gerarDadosJs: gerarDadosJs,
    medicaoPermitida: medicaoPermitida,
    somarMeses: somarMeses,
    relatorioMes: relatorioMes,
    faturamentoPorMes: faturamentoPorMes,
    ocupacaoMes: ocupacaoMes,
    pecasParadas: pecasParadas,
    nomeMes: nomeMes,
    lembretesDoDia: lembretesDoDia,
    papelDe: papelDe,
    proximoCodigoProduto: proximoCodigoProduto,
    validarProduto: validarProduto,
    faltaEstoque: faltaEstoque,
    movimentarEstoque: movimentarEstoque,
    CAMPOS_LOJA: CAMPOS_LOJA,
    aplicarConfigLoja: aplicarConfigLoja,
    pode: pode,
    percentualDesconto: percentualDesconto,
    textoOrcamento: textoOrcamento,
    horariosDeProva: horariosDeProva,
    diasSemHorario: diasSemHorario,
    linkMapa: linkMapa,
    dadosEstruturados: dadosEstruturados,
    cpfValido: cpfValido,
    FORMAS_PAGAMENTO: FORMAS_PAGAMENTO,
    dividirParcelas: dividirParcelas,
    maxParcelas: maxParcelas,
    taxaEstimada: taxaEstimada,
    validarPagamentos: validarPagamentos,
    esperadoCaixa: esperadoCaixa,
    conferirCaixa: conferirCaixa,
    mascararCpf: mascararCpf,
    normalizarWhatsApp: normalizarWhatsApp,
    validarCliente: validarCliente,
    somarAnos: somarAnos,
    situacaoEliminacao: situacaoEliminacao,
    anonimizarCliente: anonimizarCliente,
    acertoDevolucao: acertoDevolucao,
    reembolsoCancelamento: reembolsoCancelamento,
    situacaoUnidade: situacaoUnidade,
    mensagemReserva: mensagemReserva,
    numeroWhatsAppValido: numeroWhatsAppValido,
    linkWhatsApp: linkWhatsApp
  };
});
