/* Simulação — sistema do ateliê (a "tela do adm"). Abre com #painel.
 * Menu: Início · Nova venda (PDV) · Pedidos · Clientes · Acervo · Caixa · Privacidade.
 * Lê e grava em window.SIM_LOJA (simulacao/estado.js). Regras de dinheiro, datas,
 * disponibilidade, pagamento, caixa e LGPD vêm de logica.js e têm provas.
 *
 * Desenho apoiado em pesquisa (ver PESQUISA_PAINEL.md): sistemas de locação de
 * trajes (agenda de retirada/devolução, bloqueio por peça, contrato), PDVs de
 * varejo (pagamento dividido, troco só no dinheiro, conferir "aprovado" antes de
 * fechar, caixa com abertura, sangria, suprimento e conferência cega) e LGPD
 * (dado mínimo por finalidade, consentimento de marketing à parte e registrado,
 * direitos do titular, prazo de guarda). */
(function () {
  'use strict';
  var LOJA = window.SIM_LOJA;
  var L = window.Logica;
  var C = window.CONFIG;
  var FANTASIAS = window.FANTASIAS;
  var PAG = C.pagamentos;
  var FORMAS = L.FORMAS_PAGAMENTO;

  var STATUS = {
    pendente: ['Aguardando sinal', 'aviso'], confirmada: ['Confirmado', 'info'], retirada: ['Com o cliente', 'magenta'],
    atrasada: ['Atrasado', 'erro'], concluida: ['Concluído', 'ok'], cancelada: ['Cancelado', 'neutro'], expirada: ['Expirado', 'neutro']
  };
  var TIPOS = {
    sinal: 'Sinal', saldo: 'Saldo do aluguel', total: 'Pedido pago', caucao: 'Caução recebida',
    cobranca: 'Cobrança de dano/atraso', caucao_devolvida: 'Caução devolvida', estorno: 'Estorno de sinal'
  };
  var FOTOS = [['frente', 'Frente'], ['costas', 'Costas'], ['barra', 'Barra'], ['detalhes', 'Detalhes']];
  var DEFEITOS = ['Mancha', 'Rasgo', 'Botão ou zíper', 'Barra descosturada', 'Desbotado', 'Peça faltando'];
  var ICONES = {
    inicio: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
    retirada: 'M6 8h12l1 12H5zM9 8V6a3 3 0 0 1 6 0v2M9.5 13.5l2 2 3.5-3.5',
    orcamentos: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h4',
    lembretes: 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5',
    relatorios: 'M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3',
    espera: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0',
    provas: 'M4 17L17 4l3 3L7 20zM8 13l1.5 1.5M11 10l1.5 1.5M14 7l1.5 1.5',
    venda: 'M4 5h2l2.4 10.2a1 1 0 0 0 1 .8h8.7a1 1 0 0 0 1-.8L21 8H7M10 20a1 1 0 1 0 0 .01M18 20a1 1 0 1 0 0 .01',
    pedidos: 'M8 4h8l1 2h3v15H4V6h3zM8 11h8M8 15h6',
    clientes: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M16 3.5a4 4 0 0 1 0 7.5M22 21v-1a6 6 0 0 0-4-5.7',
    acervo: 'M12 4a2 2 0 0 1 2 2c0 1.5-2 2-2 3.5M12 9.5L3 16h18zM3 16v2h18v-2',
    caixa: 'M3 7h18v12H3zM3 11h18M7 15h3',
    privacidade: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
    config: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .5-1.5-1.5.5-2-3-1-1 2h-2l-1-2-3 1 .5 2L6 7.5 4 7 3 10l2 1v2l-2 1 1 3 2-.5 1.5 1.5-.5 2 3 1 1-2h2l1 2 3-1-.5-2 1.5-1.5 2 .5 1-3-2-1z'
  };
  var PAGINAS = [['inicio', 'Início'], ['lembretes', 'Lembretes'], ['venda', 'Nova venda'], ['orcamentos', 'Orçamentos'], ['retirada', 'Retirada'], ['provas', 'Provas'], ['espera', 'Lista de espera'], ['pedidos', 'Pedidos'], ['clientes', 'Clientes'],
    ['acervo', 'Acervo'], ['caixa', 'Caixa'], ['relatorios', 'Relatórios'], ['privacidade', 'Privacidade'], ['config', 'Configurações']];
  // Sistema de verdade (sistema/painel.html): dia é o de hoje, quem atende é quem entrou com a senha.
  var SISTEMA = !!LOJA.sistema;
  var ARM = window.ARMAZEM || {};

  function $(id) { return document.getElementById(id); }
  function pode(acao) { return LOJA.pode(acao); }
  var SO_DONA = '<span class="sis-mudo" title="Peça para a dona">só a dona</span>';
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var R$ = L.formatarPreco;
  function curta(iso) { var d = L.dataComDia(iso); return d ? d.slice(0, 10) : ''; }
  function dia() { return LOJA.dia(); }
  function hora(ms) { return new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); }
  function icone(n) { return '<svg class="sis-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONES[n] + '"/></svg>'; }
  // "1.234,56" | "95" | "95,5" -> número
  function lerValor(t) {
    var s = String(t == null ? '' : t).trim().replace(/[R$\s]/g, '');
    if (s.indexOf(',') !== -1) s = s.replace(/\./g, '').replace(',', '.');
    var n = Number(s);
    return isFinite(n) ? Math.round(n * 100) / 100 : NaN;
  }
  function campoValor(n) { return n ? String(n.toFixed(2)).replace('.', ',') : ''; } // valor para <input> (não é texto de leitura)
  function visivel(p) { return p.status === 'retirada' && dia() > p.devolucao ? 'atrasada' : p.status; }
  function chip(p) { var s = STATUS[visivel(p)] || [p.status, 'neutro']; return '<span class="pn-status pn-status--' + s[1] + '">' + s[0] + '</span>'; }
  function nome(p) { return LOJA.nomeCliente(p); }
  function pecasTxt(p) {
    return (p.itens || []).map(function (it) { var f = LOJA.fantasiaDe(it.fantasia); return (f ? f.nome : it.fantasia) + ' ' + it.tamanho; }).join(' + ') ||
      (p.complementos || []).map(function (k) { return k.nome + (k.qtd > 1 ? ' ×' + k.qtd : ''); }).join(', ');
  }
  function unidadesTxt(p) { return (p.itens || []).map(function (it) { return it.unidade; }).join(', '); }
  function formatarCpf(c) { return String(c || '').replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4'); }
  function formatarFone(w) { var d = String(w || '').replace(/\D/g, '').replace(/^55/, ''); return d.length === 11 ? '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7) : d; }

  /* ---------- estrutura ---------- */
  var raiz = document.createElement('div');
  raiz.id = 'painel';
  raiz.className = 'sis';
  raiz.hidden = true;
  raiz.innerHTML =
    '<aside class="sis-menu" aria-label="Menu do sistema">' +
      '<div class="sis-marca"><span class="sis-marca__nome">' + esc(C.nomeSite) + '</span><span class="sis-marca__sub">Gestão do ateliê</span></div>' +
      '<nav class="sis-nav">' + PAGINAS.map(function (p) {
        return '<button type="button" class="sis-nav__item" data-pagina="' + p[0] + '">' + icone(p[0]) + '<span>' + p[1] + '</span><span class="sis-nav__conta" id="sis-conta-' + p[0] + '" hidden></span></button>';
      }).join('') + '</nav>' +
      '<div class="sis-menu__pe">' + (SISTEMA
        ? '<label>Quem está atendendo</label><strong id="sis-quem">' + esc(LOJA.operador()) + '</strong>' +
          '<button type="button" class="sis-link" id="sis-senha">Trocar minha senha</button>' +
          '<button type="button" class="sis-link" id="sis-sair">Sair</button>'
        : '<label for="sis-operador">Atendente</label>' +
          '<select id="sis-operador">' + (C.operadores || []).map(function (o) { return '<option value="' + esc(o.nome) + '">' + esc(o.nome) + ' (' + (o.papel === 'dona' ? 'dona' : 'atendente') + ')</option>'; }).join('') + '</select>' +
          '<button type="button" class="sis-link" id="sis-zerar">Recomeçar a simulação</button>') +
      '</div>' +
    '</aside>' +
    '<div class="sis-area">' +
      '<header class="sis-topo">' +
        '<div class="sis-topo__titulo"><h1 id="sis-titulo">Início</h1><span id="sis-sub"></span></div>' +
        '<div class="sis-topo__dir">' +
          (SISTEMA ? '<span class="sis-salvo" id="sis-salvo" role="status"></span>' :
          '<div class="sis-dia"><button type="button" class="pn-icone" id="sis-dia-ant" aria-label="Dia anterior">‹</button>' +
            '<input type="date" id="sis-dia" aria-label="Dia de trabalho">' +
            '<button type="button" class="pn-icone" id="sis-dia-prox" aria-label="Próximo dia">›</button></div>') +
          '<button type="button" class="sis-caixa" id="sis-caixa"></button>' +
        '</div>' +
      '</header>' +
      '<p class="sis-aviso" id="sis-aviso" hidden></p>' +
      '<main class="sis-conteudo" id="sis-conteudo"></main>' +
      '<p class="sis-rodape">' + (SISTEMA ? 'Tudo é salvo no servidor da loja a cada ação. Se outro computador mexer ao mesmo tempo, a tela se atualiza sozinha.' : 'Simulação: tudo fica neste navegador. No sistema de verdade, cada atendente entra com login e senha.') + '</p>' +
    '</div>';
  document.body.appendChild(raiz);

  var modal = document.createElement('dialog');
  modal.className = 'pn-modal';
  modal.id = 'painel-modal';
  modal.setAttribute('aria-labelledby', 'pn-modal-titulo');
  document.body.appendChild(modal);
  modal.addEventListener('click', function (e) { if (e.target === modal) modal.close(); });

  var pagina = 'inicio';
  function mostrar() {
    var ativo = SISTEMA || location.hash === '#painel';
    document.body.classList.toggle('modo-painel', ativo);
    raiz.hidden = !ativo;
    if (ativo) { render(); window.scrollTo(0, 0); }
  }
  window.addEventListener('hashchange', mostrar);

  raiz.querySelector('.sis-nav').addEventListener('click', function (e) {
    var b = e.target.closest('[data-pagina]');
    if (b) irPara(b.dataset.pagina);
  });
  function irPara(p) { pagina = p; render(); $('sis-conteudo').scrollTop = 0; window.scrollTo(0, 0); }
  if (SISTEMA) {
    $('sis-sair').addEventListener('click', function () { ARM.sair(); });
    $('sis-senha').addEventListener('click', abrirTrocarSenha);
    // O armazém avisa como está o envio ao servidor (salvando, salvo, sem conexão).
    if (ARM.aoSalvar) ARM.aoSalvar(function (txt, ruim) { var el = $('sis-salvo'); el.textContent = txt; el.classList.toggle('sis-salvo--ruim', !!ruim); });
  } else {
    $('sis-dia').addEventListener('change', function (e) { LOJA.definirDia(e.target.value); });
    $('sis-dia-ant').addEventListener('click', function () { LOJA.definirDia(L.somarDias(dia(), -1)); });
    $('sis-dia-prox').addEventListener('click', function () { LOJA.definirDia(L.somarDias(dia(), 1)); });
    $('sis-operador').addEventListener('change', function (e) { LOJA.definirOperador(e.target.value); });
    $('sis-zerar').addEventListener('click', function () { LOJA.zerar(); carrinho = carrinhoNovo(); });
  }
  $('sis-caixa').addEventListener('click', function () { irPara('caixa'); });
  LOJA.aoMudar(function () {
    if (raiz.hidden) return;
    if (pagina === 'venda') { topo(); atualizarVenda(); } else render();
  });

  function topo() {
    if (!SISTEMA) { $('sis-dia').value = dia(); $('sis-operador').value = LOJA.operador(); }
    $('sis-titulo').textContent = PAGINAS.find(function (p) { return p[0] === pagina; })[1];
    $('sis-sub').textContent = L.dataComDia(dia());
    raiz.querySelectorAll('.sis-nav__item').forEach(function (b) {
      b.setAttribute('aria-current', b.dataset.pagina === pagina ? 'page' : 'false');
      if (b.dataset.pagina === 'relatorios') b.hidden = !pode('relatorios');
      if (b.dataset.pagina === 'config') b.hidden = !pode('configurar');
    });
    var cx = LOJA.caixaAberto();
    var bc = $('sis-caixa');
    if (cx && LOJA.caixaDeOutroDia()) {
      bc.className = 'sis-caixa sis-caixa--fechado';
      bc.innerHTML = '<span class="sis-luz"></span>Caixa de ' + esc(L.dataBR(cx.abertoEm.dia).slice(0, 5)) + ' aberto · fechar';
    } else if (cx) {
      var e = L.esperadoCaixa(cx);
      bc.className = 'sis-caixa sis-caixa--aberto';
      bc.innerHTML = '<span class="sis-luz"></span>Caixa aberto · ' + R$(e.dinheiro) + ' na gaveta';
    } else {
      bc.className = 'sis-caixa sis-caixa--fechado';
      bc.innerHTML = '<span class="sis-luz"></span>Caixa fechado · abrir';
    }
    var rs = LOJA.todos();
    contar('inicio', rs.filter(function (p) { return p.status === 'pendente'; }).length + rs.filter(function (p) { return visivel(p) === 'atrasada'; }).length + LOJA.avisos().length);
    contar('retirada', rs.filter(function (p) { return (p.status === 'confirmada' || p.status === 'pendente') && (p.itens || []).length && p.retirada <= dia(); }).length);
    contar('lembretes', LOJA.lembretes().filter(function (x) { return !x.enviado; }).length);
    contar('espera', LOJA.espera().filter(function (w) { return w.liberou && w.status === 'aguardando'; }).length);
    contar('provas', LOJA.provas(dia()).filter(function (x) { return x.status === 'marcada'; }).length);
    contar('privacidade', LOJA.solicitacoes().filter(function (s) { return s.status === 'aberta'; }).length);
    var av = LOJA.aviso();
    $('sis-aviso').textContent = av;
    $('sis-aviso').hidden = !av;
  }
  function contar(p, n) { var el = $('sis-conta-' + p); el.textContent = n; el.hidden = !n; }

  function render() {
    topo();
    var corpo = $('sis-conteudo');
    if (pagina === 'inicio') corpo.innerHTML = htmlInicio();
    else if (pagina === 'venda') { corpo.innerHTML = htmlVenda(); ligarVenda(); atualizarVenda(); }
    else if (pagina === 'retirada') { corpo.innerHTML = htmlRetirada(); ligarRetirada(); }
    else if (pagina === 'provas') corpo.innerHTML = htmlProvas();
    else if (pagina === 'orcamentos') corpo.innerHTML = htmlOrcamentos();
    else if (pagina === 'espera') corpo.innerHTML = htmlEspera();
    else if (pagina === 'lembretes') corpo.innerHTML = htmlLembretes();
    else if (pagina === 'relatorios') { corpo.innerHTML = pode('relatorios') ? htmlRelatorios() : '<div class="pn-vazio"><p>Relatórios: só a dona.</p></div>'; ligarRelatorios(); }
    else if (pagina === 'pedidos') { corpo.innerHTML = htmlPedidos(); ligarBusca('sis-busca-ped', function (v) { buscaPedidos = v; }); }
    else if (pagina === 'clientes') { corpo.innerHTML = htmlClientes(); ligarBusca('sis-busca-cli', function (v) { buscaClientes = v; }); }
    else if (pagina === 'acervo') corpo.innerHTML = htmlAcervo();
    else if (pagina === 'caixa') { corpo.innerHTML = htmlCaixa(); ligarCaixa(); }
    else if (pagina === 'config') { corpo.innerHTML = pode('configurar') ? htmlConfig() : '<div class="pn-vazio"><p>Configurações: só a dona.</p></div>'; ligarConfig(); }
    else corpo.innerHTML = htmlPrivacidade();
  }
  function ligarBusca(id, guardar) {
    var b = $(id);
    if (!b) return;
    b.addEventListener('input', function (e) {
      guardar(e.target.value); limite = 40;
      var pos = e.target.selectionStart; render();
      var n = $(id); n.focus(); n.setSelectionRange(pos, pos);
    });
  }

  // Ações por delegação: data-acao + data-id em qualquer botão do sistema ou do modal.
  function acionar(e) {
    var b = e.target.closest('[data-acao]');
    if (!b) return;
    var id = b.dataset.id, a = b.dataset.acao;
    if (a === 'detalhe') abrirPedido(id);
    else if (a === 'confirmar') abrirSinal(id);
    else if (a === 'recusar') { LOJA.cancelar(id, { motivo: 'Recusado pelo ateliê' }); if (modal.open) modal.close(); }
    else if (a === 'retirar') irRetirada(id);
    else if (a === 'contrato') abrirContrato(LOJA.porId(id));
    else if (a === 'devolver') abrirDevolucao(id);
    else if (a === 'ir-dia') LOJA.definirDia(b.dataset.dia);
    else if (a === 'cliente') abrirCliente(id);
    else if (a === 'novo-cliente') abrirCadastro(null, b.dataset.volta);
    else if (a === 'filtro') { filtroPedidos = b.dataset.filtro; limite = 40; render(); }
    else if (a === 'mais') { limite += 40; render(); }
    else if (a === 'ir') irPara(b.dataset.pagina);
    else if (a === 'ver-orcamento') abrirOrcamento(id);
    else if (a === 'espera-status') LOJA.atualizarEspera(id, b.dataset.status);
    else if (a === 'espera-nova') abrirNovaEspera();
    else if (a === 'virar-pedido') virarPedido(id);
    else if (a === 'cancelar-orcamento') { LOJA.cancelarOrcamento(id); if (modal.open) modal.close(); }
    else if (a === 'marcar-prova') abrirMarcarProva(b.dataset.hora);
    else if (a === 'prova-status') LOJA.atualizarProva(id, b.dataset.status);
    else if (a === 'nova-fantasia') abrirCadastroFantasia(null);
    else if (a === 'editar-fantasia') { e.preventDefault(); abrirCadastroFantasia(id); }
    else if (a === 'exportar-acervo') abrirExportarAcervo();
    else if (a === 'bloquear') abrirBloqueio(b.dataset.unidade, b.dataset.fantasia, b.dataset.tamanho);
    else if (a === 'liberar') LOJA.liberar(id);
    else if (a === 'novo-produto') abrirProduto(null);
    else if (a === 'editar-produto') abrirProduto(id);
    else if (a === 'estoque-produto') abrirEstoque(id);
    else if (a === 'dispensar-aviso') LOJA.dispensarAviso(id);
  }
  raiz.addEventListener('click', acionar);
  modal.addEventListener('click', acionar);

  function botao(acao, id, texto, forte, extra) {
    return '<button type="button" class="botao ' + (forte ? 'botao--destaque' : 'botao--leve') + ' pn-botao" data-acao="' + acao + '"' + (id ? ' data-id="' + id + '"' : '') + (extra || '') + '>' + texto + '</button>';
  }
  function linha(p, extra, acoes) {
    return '<tr>' +
      '<td><button type="button" class="sis-link sis-forte" data-acao="detalhe" data-id="' + p.id + '">' + p.id + '</button>' + (p.codigoSite ? '<div class="sis-mudo pn-cod" title="Código que a cliente recebeu na mensagem">' + esc(p.codigoSite) + '</div>' : '') + '</td>' +
      '<td>' + (p.clienteId ? '<button type="button" class="sis-link" data-acao="cliente" data-id="' + p.clienteId + '">' + esc(nome(p)) + '</button>' : esc(nome(p))) + '</td>' +
      '<td>' + esc(pecasTxt(p)) + '<div class="sis-mudo pn-cod">' + esc(unidadesTxt(p)) + '</div></td>' +
      '<td class="sis-num">' + curta(p.retirada) + ' → ' + curta(p.devolucao) + (extra ? '<div class="sis-mudo">' + extra + '</div>' : '') + '</td>' +
      '<td>' + chip(p) + '</td>' +
      '<td class="sis-acoes">' + (acoes || '') + '</td></tr>';
  }
  function tabelaPedidos(lista, vazio) {
    if (!lista.length) return '<div class="pn-vazio"><p>' + vazio + '</p></div>';
    return '<div class="sis-tabela-rolagem"><table class="sis-tabela"><thead><tr><th>Pedido</th><th>Cliente</th><th>Peças</th><th>Retirada → devolução</th><th>Situação</th><th></th></tr></thead><tbody>' +
      lista.join('') + '</tbody></table></div>';
  }
  function tile(rotulo, valor, tom, sub) {
    return '<div class="pn-tile' + (tom ? ' pn-tile--' + tom : '') + '"><span>' + rotulo + '</span><strong>' + valor + '</strong>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>';
  }
  function cartao(titulo, dica, corpo, acoes) {
    return '<section class="sis-cartao"><header class="sis-cartao__topo"><div><h2>' + titulo + '</h2>' + (dica ? '<p class="pn-dica">' + dica + '</p>' : '') + '</div>' + (acoes || '') + '</header>' + corpo + '</section>';
  }
  function lembrete(p) {
    var c = p.clienteId && LOJA.clientePorId(p.clienteId);
    if (!c || !L.numeroWhatsAppValido(c.whatsapp)) return '';
    var f = LOJA.fantasiaDe(p.itens[0].fantasia);
    var texto = 'Olá, ' + c.nome.split(' ')[0] + '! Aqui é do ' + C.nomeSite + '. A devolução do pedido ' + p.id + ' (' + pecasTxt(p) + ') era em ' + L.dataBR(p.devolucao) +
      '. Cada dia de atraso é cobrado como dia extra (' + R$(f.diaExtra) + ' por peça). Podemos combinar a devolução para hoje?';
    return '<a class="botao botao--leve pn-botao" href="' + esc(L.linkWhatsApp(c.whatsapp, texto)) + '" target="_blank" rel="noopener">WhatsApp</a>';
  }

  /* =====================================================================
   * INÍCIO
   * ===================================================================== */
  function htmlInicio() {
    var d = dia();
    var rs = LOJA.todos();
    var pend = rs.filter(function (p) { return p.status === 'pendente'; });
    var sai = rs.filter(function (p) { return p.status === 'confirmada' && p.retirada <= d && (p.itens || []).length; }).sort(function (a, b) { return a.retirada < b.retirada ? -1 : 1; });
    var volta = rs.filter(function (p) { return p.status === 'retirada' && p.devolucao === d; });
    var atr = rs.filter(function (p) { return visivel(p) === 'atrasada'; });
    var cx = LOJA.caixaAberto();
    var recebido = cx ? cx.movimentos.filter(function (m) { return m.tipo === 'entrada' && m.dia === d && m.forma !== 'vale'; }).reduce(function (s, m) { return s + Math.round(m.valor * 100); }, 0) / 100 : 0;
    var sols = LOJA.solicitacoes().filter(function (s) { return s.status === 'aberta'; });

    var html = '<div class="pn-resumo">' +
      tile('Saem hoje', sai.length, sai.length ? 'retirada' : '') +
      tile('Voltam hoje', volta.length, '') +
      tile('Atrasados', atr.length, atr.length ? 'erro' : '') +
      tile('Pedidos do site', pend.length, pend.length ? 'aviso' : '') +
      tile('Recebido hoje', R$(recebido), '', cx ? 'no caixa aberto' : 'caixa fechado') + '</div>';
    if (cx && LOJA.caixaDeOutroDia()) html += '<div class="sis-alerta"><span>O caixa de ' + esc(L.dataBR(cx.abertoEm.dia)) + ' ainda está aberto. Confira e feche antes de receber hoje.</span>' + botao('ir', '', 'Fechar o caixa', true, ' data-pagina="caixa"') + '</div>';
    else if (!cx) html += '<div class="sis-alerta"><span>O caixa está fechado: sem ele não dá para receber sinal, saldo nem caução.</span>' + botao('ir', '', 'Abrir o caixa', true, ' data-pagina="caixa"') + '</div>';
    LOJA.avisos().forEach(function (a) {
      html += '<div class="sis-alerta sis-alerta--erro"><span>' + esc(a.texto) + '</span>' + botao('dispensar-aviso', a.id, 'Já avisei') + '</div>';
    });
    var baixo = LOJA.produtos().filter(function (x) { return x.ativo !== false && x.estoque <= (C.estoqueBaixo || 0); });
    if (baixo.length && pode('acervo')) html += '<div class="sis-alerta sis-alerta--aviso"><span>Itens à venda acabando: ' + esc(baixo.map(function (x) { return x.nome + ' (' + x.estoque + ')'; }).join(', ')) + '.</span>' +
      botao('ir', '', 'Ver no Acervo', false, ' data-pagina="acervo"') + '</div>';
    if (sols.length) html += '<div class="sis-alerta sis-alerta--aviso"><span>' + sols.length + ' pedido(s) de cliente sobre os dados dele, com prazo de resposta.</span>' + botao('ir', '', 'Ver em Privacidade', false, ' data-pagina="privacidade"') + '</div>';

    var pendLem = LOJA.lembretes().filter(function (x) { return !x.enviado; }).length;
    if (pendLem) html += '<div class="sis-alerta sis-alerta--aviso"><span>' + pendLem + (pendLem === 1 ? ' lembrete' : ' lembretes') + ' de WhatsApp para mandar hoje (retirada, devolução, atraso, prova).</span>' +
      botao('ir', '', 'Ver lembretes', false, ' data-pagina="lembretes"') + '</div>';
    var liberaram = LOJA.espera().filter(function (w) { return w.liberou && w.status === 'aguardando'; });
    if (liberaram.length) html += '<div class="sis-alerta sis-alerta--ok"><span>Lista de espera: ' + liberaram.length + (liberaram.length === 1 ? ' pessoa espera uma peça que liberou' : ' pessoas esperam peças que liberaram') + '. Avise antes que outro cliente pegue.</span>' +
      botao('ir', '', 'Ver a lista', true, ' data-pagina="espera"') + '</div>';
    var provasHoje = LOJA.provas(d).filter(function (x) { return x.status === 'marcada'; });
    if (provasHoje.length) html += cartao('Provas de hoje', '', '<ul class="sis-provas">' + provasHoje.map(linhaProva).join('') + '</ul>', botao('ir', '', 'Agenda de provas', false, ' data-pagina="provas"'));
    if (pend.length) html += cartao('Pedidos do site aguardando sinal', 'O cliente reservou pelo site e combina o Pix no WhatsApp. A peça fica segura por ' + LOJA.MINUTOS_PENDENTE + ' minutos.',
      tabelaPedidos(pend.map(function (p) {
        var min = Math.max(0, Math.ceil((p.expiraEm - Date.now()) / 60000));
        return linha(p, 'sinal ' + R$(p.valores.sinal) + ' · expira em ' + min + ' min', botao('confirmar', p.id, 'Sinal recebido', true) + botao('recusar', p.id, 'Recusar'));
      }), ''));
    html += cartao('Saem hoje', 'Receba o saldo e a caução e faça a vistoria com fotos antes de entregar.',
      tabelaPedidos(sai.map(function (p) {
        var x = p.retirada < d ? '<strong class="pn-alerta">devia ter saído ' + curta(p.retirada) + '</strong> · ' : '';
        return linha(p, x + 'receber ' + R$(LOJA.saldo(p)) + ' + caução ' + R$(p.valores.caucao), botao('retirar', p.id, 'Entregar', true));
      }), 'Nenhuma peça sai hoje.'));
    html += cartao('Voltam hoje', 'Compare com as fotos da entrega antes de devolver a caução.',
      tabelaPedidos(volta.map(function (p) { return linha(p, 'caução ' + R$(p.valores.caucao), botao('devolver', p.id, 'Receber de volta', true)); }), 'Nenhuma peça volta hoje.'));
    if (atr.length) html += cartao('Atrasados', 'Cada dia além da devolução é cobrado como dia extra e sai da caução.',
      tabelaPedidos(atr.map(function (p) {
        var n = L.diasEntre(p.devolucao, d);
        return linha(p, '<strong class="pn-alerta">' + n + (n === 1 ? ' dia' : ' dias') + ' de atraso</strong>', lembrete(p) + botao('devolver', p.id, 'Receber de volta', true));
      }), ''));
    if (!sai.length && !volta.length && !atr.length && !pend.length) {
      var prox = rs.filter(function (p) { return (p.status === 'confirmada' && p.retirada > d) || (p.status === 'retirada' && p.devolucao > d); })
        .map(function (p) { return p.status === 'confirmada' ? p.retirada : p.devolucao; }).sort()[0];
      if (prox) html += '<div class="pn-vazio"><p>Próximo dia com movimento: <strong>' + esc(L.dataComDia(prox)) + '</strong></p>' + (SISTEMA ? '' : botao('ir-dia', '', 'Ir para esse dia', false, ' data-dia="' + prox + '"')) + '</div>';
    }
    return html;
  }

  /* =====================================================================
   * NOVA VENDA (PDV)
   * ===================================================================== */
  function carrinhoNovo() {
    return { clienteId: '', buscaCliente: '', dataFesta: '', extras: 0, itens: [], complementos: [], desconto: '', motivoDesconto: '',
      busca: '', fantasia: '', tamanho: '', recebe: 'sinal', deOrcamento: '', buscaProduto: '' };
  }
  var carrinho = carrinhoNovo();

  function periodoCarrinho() {
    if (!carrinho.dataFesta) return null;
    return L.periodoAluguel(carrinho.dataFesta, dia(), carrinho.extras, C.lojas[Object.keys(C.lojas)[0]]);
  }
  function valoresCarrinho() {
    var per = periodoCarrinho();
    return LOJA.calcularPedido({ itens: carrinho.itens, complementos: carrinho.complementos, desconto: { valor: lerValor(carrinho.desconto) || 0 }, diasExtras: per ? per.diasExtras : 0 });
  }
  // Peças do carrinho que deixaram de estar livres (mudou a data, ou outro pedido pegou).
  function conflitos() {
    var per = periodoCarrinho();
    if (!per) return [];
    return carrinho.itens.filter(function (it) {
      var f = LOJA.fantasiaDe(it.fantasia);
      return L.disponibilidade(f, window.AGENDA, per, LOJA.margemDe(f))[it.tamanho].livres.indexOf(it.unidade) === -1;
    });
  }

  function htmlVenda() {
    return '<div class="sis-pdv">' +
      '<div class="sis-pdv__montagem">' +
        cartao('Cliente', 'Obrigatório para aluguel (vai no contrato). Venda só de complementos pode ser sem cadastro.',
          '<div id="pdv-cliente"></div>') +
        cartao('Datas', 'A retirada e a devolução saem da data da festa, como no site.',
          '<div class="pn-campos"><label>Data da festa <input type="date" id="pdv-festa" min="' + dia() + '" value="' + esc(carrinho.dataFesta) + '"></label>' +
          '<label>Dias extras <select id="pdv-extras">' + [0, 1, 2, 3, 4].map(function (n) { return '<option value="' + n + '"' + (carrinho.extras === n ? ' selected' : '') + '>' + (n ? '+' + n : 'Nenhum') + '</option>'; }).join('') + '</select></label></div>' +
          '<div id="pdv-periodo"></div>') +
        cartao('Peças para alugar', 'Busque a fantasia, escolha o tamanho e a peça física. Pode pôr várias no mesmo pedido (família, quadrilha).',
          '<input type="search" id="pdv-busca" class="pn-busca" placeholder="Nome, código ou tema (noiva, JN03, junina)" autocomplete="off" value="' + esc(carrinho.busca) + '">' +
          '<div id="pdv-resultados" class="pn-resultados"></div><div id="pdv-escolha"></div>') +
        cartao('Itens à venda', 'Produtos que a cliente leva e não devolve (chapéu, maquiagem, tiara). Dá para vender sem alugar nada.',
          '<input type="search" id="pdv-busca-prod" class="pn-busca" placeholder="Buscar item (nome ou código V001)" autocomplete="off" value="' + esc(carrinho.buscaProduto) + '">' +
          '<div id="pdv-produtos"></div>') +
        cartao('Complementos das fantasias', 'Os que vêm no cadastro de cada fantasia. Maquiagem e descartáveis são vendidos; os outros são alugados junto.', '<div id="pdv-complementos"></div>') +
      '</div>' +
      '<aside class="sis-pdv__resumo"><div class="sis-cartao sis-cupom">' +
        '<h2>Pedido' + (carrinho.deOrcamento ? ' <small class="sis-mudo">do orçamento ' + esc(carrinho.deOrcamento) + '</small>' : '') + '</h2><div id="pdv-itens"></div>' +
        '<div class="pn-campos pn-campos--desconto"><label>Desconto (R$) <input id="pdv-desconto" inputmode="decimal" placeholder="0,00" value="' + esc(carrinho.desconto) + '"></label>' +
        '<label>Motivo <input id="pdv-motivo" placeholder="Ex.: quadrilha com 6 peças" value="' + esc(carrinho.motivoDesconto) + '"></label></div>' +
        '<div id="pdv-totais"></div>' +
        '<div class="pn-campos" id="pdv-recebe-box"><label>Receber agora <select id="pdv-recebe"><option value="sinal"' + (carrinho.recebe === 'sinal' ? ' selected' : '') + '>Só o sinal (resto na retirada)</option><option value="total"' + (carrinho.recebe === 'total' ? ' selected' : '') + '>O pedido inteiro</option></select></label></div>' +
        '<ul class="pn-erros" id="pdv-erros" hidden></ul>' +
        '<button type="button" class="botao botao--destaque botao--largo" id="pdv-pagar">Ir para o pagamento</button>' +
        '<button type="button" class="botao botao--leve botao--largo" id="pdv-orcar">Salvar como orçamento</button>' +
        '<button type="button" class="sis-link" id="pdv-limpar">Limpar pedido</button>' +
      '</div></aside></div>';
  }

  function ligarVenda() {
    var area = $('sis-conteudo');
    $('pdv-festa').addEventListener('change', function (e) { carrinho.dataFesta = e.target.value; atualizarVenda(); });
    $('pdv-extras').addEventListener('change', function (e) { carrinho.extras = Number(e.target.value) || 0; atualizarVenda(); });
    $('pdv-busca').addEventListener('input', function (e) { carrinho.busca = e.target.value; carrinho.fantasia = ''; atualizarVenda(); });
    $('pdv-desconto').addEventListener('input', function (e) { carrinho.desconto = e.target.value; atualizarTotais(); });
    $('pdv-motivo').addEventListener('input', function (e) { carrinho.motivoDesconto = e.target.value; });
    $('pdv-recebe').addEventListener('change', function (e) { carrinho.recebe = e.target.value; atualizarTotais(); });
    $('pdv-limpar').addEventListener('click', function () { carrinho = carrinhoNovo(); render(); });
    $('pdv-pagar').addEventListener('click', irPagamento);
    $('pdv-orcar').addEventListener('click', salvarOrcamento);
    area.addEventListener('input', function (e) {
      if (e.target.id === 'pdv-busca-cli') { carrinho.buscaCliente = e.target.value; pintarCliente(true); }
      if (e.target.id === 'pdv-busca-prod') { carrinho.buscaProduto = e.target.value; pintarProdutos(); }
    });
    area.addEventListener('click', function (e) {
      var t = e.target.closest('[data-pdv]');
      if (!t) return;
      var a = t.dataset.pdv, v = t.dataset.v;
      if (a === 'cliente') { carrinho.clienteId = v; carrinho.buscaCliente = ''; atualizarVenda(); }
      else if (a === 'trocar-cliente') { carrinho.clienteId = ''; atualizarVenda(); setTimeout(function () { var b = $('pdv-busca-cli'); if (b) b.focus(); }); }
      else if (a === 'fantasia') { carrinho.fantasia = v; carrinho.tamanho = ''; atualizarVenda(); }
      else if (a === 'tamanho') { carrinho.tamanho = v; atualizarVenda(); }
      else if (a === 'adicionar') {
        var f = LOJA.fantasiaDe(carrinho.fantasia);
        var un = $('pdv-unidade').value;
        carrinho.itens.push({ fantasia: f.id, tamanho: carrinho.tamanho, unidade: un, preco: f.preco, diaExtra: f.diaExtra, caucao: f.caucao });
        carrinho.fantasia = ''; carrinho.tamanho = ''; carrinho.busca = '';
        $('pdv-busca').value = '';
        atualizarVenda();
      } else if (a === 'tirar') { carrinho.itens.splice(Number(v), 1); atualizarVenda(); }
      else if (a === 'comp-mais' || a === 'comp-menos') {
        var k = JSON.parse(v);
        var at = carrinho.complementos.find(function (c) { return c.fantasia === k.fantasia && c.kitId === k.kitId; });
        if (a === 'comp-mais') { if (at) at.qtd++; else carrinho.complementos.push(Object.assign({ qtd: 1 }, k)); }
        else if (at) { at.qtd--; if (!at.qtd) carrinho.complementos.splice(carrinho.complementos.indexOf(at), 1); }
        atualizarVenda();
      } else if (a === 'prod-mais' || a === 'prod-menos') {
        var pr = LOJA.produtoPorId(v);
        var ja = carrinho.complementos.find(function (c) { return c.produtoId === v; });
        if (a === 'prod-mais' && pr) { if (ja) ja.qtd = Math.min(pr.estoque, ja.qtd + 1); else if (pr.estoque > 0) carrinho.complementos.push({ produtoId: pr.id, nome: pr.nome, tipo: 'venda', preco: pr.preco, qtd: 1 }); }
        else if (ja) { ja.qtd--; if (!ja.qtd) carrinho.complementos.splice(carrinho.complementos.indexOf(ja), 1); }
        atualizarVenda();
      }
    });
  }

  function pintarCliente(soResultados) {
    var box = $('pdv-cliente');
    if (!box) return;
    var c = carrinho.clienteId && LOJA.clientePorId(carrinho.clienteId);
    if (c) {
      box.innerHTML = '<div class="pn-escolhida"><div><strong>' + esc(c.nome) + '</strong> <span class="pn-cod">' + c.id + '</span><br>' +
        '<small>CPF ' + L.mascararCpf(c.cpf) + ' · ' + esc(formatarFone(c.whatsapp)) + (c.credito ? ' · <strong>crédito na loja ' + R$(c.credito) + '</strong>' : '') + '</small></div>' +
        '<button type="button" class="sis-link" data-pdv="trocar-cliente">Trocar</button></div>';
      return;
    }
    var termo = L.normalizar(carrinho.buscaCliente);
    var dig = carrinho.buscaCliente.replace(/\D/g, '');
    var achados = termo.length < 2 ? [] : LOJA.clientes().filter(function (x) {
      return !x.anonimizado && (L.normalizar(x.nome).indexOf(termo) !== -1 || (dig.length >= 3 && (x.cpf.indexOf(dig) !== -1 || x.whatsapp.indexOf(dig) !== -1)));
    }).slice(0, 6);
    var res = '<div class="sis-lista-cli">' + (termo.length < 2 ? '<p class="pn-dica">Digite ao menos 2 letras do nome, ou parte do CPF ou do WhatsApp.</p>' :
      achados.length ? achados.map(function (x) {
        return '<button type="button" class="pn-resultado" data-pdv="cliente" data-v="' + x.id + '"><span><strong>' + esc(x.nome) + '</strong><br><small>CPF ' + L.mascararCpf(x.cpf) + ' · ' + esc(formatarFone(x.whatsapp)) + '</small></span></button>';
      }).join('') : '<p class="pn-dica">Ninguém com esse nome, CPF ou WhatsApp.</p>') + '</div>';
    if (soResultados && box.querySelector('.sis-lista-cli')) { box.querySelector('.sis-lista-cli').outerHTML = res; return; }
    box.innerHTML = '<div class="sis-linha-busca"><input type="search" id="pdv-busca-cli" class="pn-busca" placeholder="Buscar por nome, CPF ou WhatsApp" autocomplete="off" value="' + esc(carrinho.buscaCliente) + '">' +
      botao('novo-cliente', '', '+ Novo cliente', false, ' data-volta="venda"') + '</div>' + res;
  }

  function atualizarVenda() {
    if (!$('pdv-cliente')) return;
    pintarCliente(false);
    var per = periodoCarrinho();
    $('pdv-periodo').innerHTML = per
      ? '<div class="pn-periodo"><div><span>Retira</span><strong>' + esc(L.dataComDia(per.retirada)) + '</strong></div>' +
        '<div><span>Festa</span><strong>' + esc(L.dataComDia(per.dataFesta)) + '</strong></div>' +
        '<div><span>Devolve até</span><strong class="pn-devolve">' + esc(L.dataComDia(per.devolucao)) + '</strong></div></div>' +
        (per.retirada === dia() ? '<p class="pn-msg pn-msg--ok">Retirada é hoje: depois do pagamento já dá para entregar.</p>' : '')
      : '<p class="pn-dica">Escolha a data da festa para ver as peças livres.</p>';

    // busca e escolha de peça
    var res = $('pdv-resultados'), esc1 = $('pdv-escolha');
    var f = carrinho.fantasia && LOJA.fantasiaDe(carrinho.fantasia);
    if (f) {
      res.innerHTML = '';
      var disp = L.disponibilidade(f, window.AGENDA, per, LOJA.margemDe(f));
      var noCarrinho = carrinho.itens.map(function (it) { return it.unidade; });
      Object.keys(disp).forEach(function (t) { disp[t].livres = disp[t].livres.filter(function (u) { return noCarrinho.indexOf(u) === -1; }); });
      var livres = carrinho.tamanho ? disp[carrinho.tamanho].livres : [];
      esc1.innerHTML = '<div class="pn-escolhida"><span class="pn-cor" style="--cor:' + esc(f.cor) + '"></span><div><strong>' + esc(f.nome) + '</strong> <span class="pn-cod">' + f.id + '</span><br><small>' +
          R$(f.preco) + ' / 3 dias · dia extra ' + R$(f.diaExtra) + ' · caução ' + R$(f.caucao) + '</small></div>' +
          '<button type="button" class="sis-link" data-pdv="fantasia" data-v="">Trocar</button></div>' +
        (per ? '<div class="pn-tams">' + Object.keys(disp).map(function (t) {
          var n = disp[t].livres.length;
          return '<button type="button" class="pn-tam' + (carrinho.tamanho === t ? ' pn-tam--sel' : '') + '" data-pdv="tamanho" data-v="' + t + '"' + (!n ? ' disabled' : '') + '><b>' + t + '</b><small>' + (n ? n + ' livre' + (n === 1 ? '' : 's') : 'esgotado') + '</small></button>';
        }).join('') + '</div>' +
        (carrinho.tamanho && livres.length ? '<div class="sis-linha-busca"><label class="pn-unidade">Peça <select id="pdv-unidade">' + livres.map(function (u) { return '<option>' + u + '</option>'; }).join('') + '</select></label>' +
          '<button type="button" class="botao botao--destaque pn-botao" data-pdv="adicionar">Adicionar ao pedido</button></div>' : '')
        : '<p class="pn-msg pn-msg--erro">Escolha a data da festa antes de pôr peças.</p>');
    } else {
      esc1.innerHTML = '';
      var lista = carrinho.busca ? L.filtrar(FANTASIAS, { texto: carrinho.busca }) : FANTASIAS.filter(function (x) { return x.temas.indexOf('junina') !== -1; });
      res.innerHTML = (carrinho.busca ? '' : '<p class="pn-dica">Juninas (digite para buscar todas):</p>') + lista.slice(0, 8).map(function (x) {
        return '<button type="button" class="pn-resultado" data-pdv="fantasia" data-v="' + x.id + '"><span class="pn-cor" style="--cor:' + esc(x.cor) + '"></span>' +
          '<span><strong>' + esc(x.nome) + '</strong> <span class="pn-cod">' + x.id + '</span><br><small>' + R$(x.preco) + ' · ' + L.ordenarTamanhos(Object.keys(x.tamanhos)).join(' ') + '</small></span></button>';
      }).join('') + (lista.length ? '' : '<p class="pn-dica">Nenhuma fantasia com esse nome.</p>');
    }

    // complementos: os das peças do pedido primeiro, depois todos
    var vistos = {}, comps = [];
    var ordem = carrinho.itens.map(function (it) { return it.fantasia; }).concat(FANTASIAS.map(function (x) { return x.id; }));
    ordem.forEach(function (fid) {
      var fx = LOJA.fantasiaDe(fid);
      (fx.kit || []).forEach(function (k) {
        var chave = k.nome + '|' + k.preco;
        if (vistos[chave]) return;
        vistos[chave] = 1;
        comps.push({ fantasia: fid, kitId: k.id, nome: k.nome, tipo: k.tipo, preco: k.preco });
      });
    });
    $('pdv-complementos').innerHTML = '<div class="sis-tabela-rolagem"><table class="sis-tabela sis-tabela--compacta"><tbody>' + comps.slice(0, 14).map(function (k) {
      var at = carrinho.complementos.find(function (c) { return c.fantasia === k.fantasia && c.kitId === k.kitId; });
      var dados = esc(JSON.stringify(k));
      var qtd = at ? at.qtd : 0;
      // Acessório de aluguel: só com peça alugada (tem devolução) e até o estoque livre na data.
      var info = '', podeMais = true;
      if (k.tipo === 'aluguel') {
        if (!carrinho.itens.length || !per) { info = 'só junto com peça alugada'; podeMais = false; }
        else { var liv = LOJA.kitLivres(k.fantasia, k.kitId, per); info = liv + (liv === 1 ? ' livre' : ' livres') + ' na data'; podeMais = qtd < liv; }
      }
      return '<tr><td>' + esc(k.nome) + ' <small class="sis-mudo">(' + (k.tipo === 'venda' ? 'venda' : 'aluguel' + (info ? ' · ' + info : '')) + ')</small></td><td class="sis-num">' + R$(k.preco) + '</td>' +
        '<td class="sis-qtd"><button type="button" class="pn-icone" data-pdv="comp-menos" data-v="' + dados + '" aria-label="Tirar um">−</button><span>' + qtd + '</span>' +
        '<button type="button" class="pn-icone" data-pdv="comp-mais" data-v="' + dados + '" aria-label="Pôr um"' + (podeMais ? '' : ' disabled') + '>+</button></td></tr>';
    }).join('') + '</tbody></table></div>';

    pintarProdutos();

    // itens do cupom
    var conf = conflitos();
    $('pdv-itens').innerHTML = (carrinho.itens.length || carrinho.complementos.length) ? '<ul class="sis-cupom__itens">' +
      carrinho.itens.map(function (it, i) {
        var fx = LOJA.fantasiaDe(it.fantasia);
        var ruim = conf.indexOf(it) !== -1;
        return '<li' + (ruim ? ' class="sis-ruim"' : '') + '><span>' + esc(fx.nome) + ' ' + it.tamanho + '<small class="pn-cod">' + it.unidade + (ruim ? ' · não está livre nessa data' : '') + '</small></span>' +
          '<span class="sis-num">' + R$(it.preco) + '</span><button type="button" class="pn-icone" data-pdv="tirar" data-v="' + i + '" aria-label="Tirar do pedido">×</button></li>';
      }).join('') +
      carrinho.complementos.map(function (k) {
        return '<li><span>' + esc(k.nome) + (k.qtd > 1 ? ' ×' + k.qtd : '') + '</span><span class="sis-num">' + R$(k.preco * k.qtd) + '</span><span></span></li>';
      }).join('') + '</ul>' : '<p class="pn-dica">Pedido vazio.</p>';
    atualizarTotais();
  }

  // Itens à venda (estado.produtos): + até o estoque; a conferência final é no errosCarrinho e no estado.
  function pintarProdutos() {
    var box = $('pdv-produtos');
    if (!box) return;
    var termo = L.normalizar(carrinho.buscaProduto || '');
    var ativos = LOJA.produtos().filter(function (x) { return x.ativo !== false; });
    var lista = ativos.filter(function (x) { return !termo || L.normalizar(x.nome + ' ' + x.id).indexOf(termo) !== -1; });
    if (!ativos.length) { box.innerHTML = '<p class="pn-dica">Nenhum item à venda cadastrado.' + (pode('acervo') ? ' Cadastre em Acervo → Itens à venda.' : '') + '</p>'; return; }
    box.innerHTML = lista.length ? '<div class="sis-tabela-rolagem"><table class="sis-tabela sis-tabela--compacta"><tbody>' + lista.slice(0, 12).map(function (x) {
      var at = carrinho.complementos.find(function (c) { return c.produtoId === x.id; });
      var qtd = at ? at.qtd : 0;
      return '<tr><td>' + esc(x.nome) + ' <span class="pn-cod">' + x.id + '</span> <small class="sis-mudo">(' + (x.estoque ? x.estoque + ' em estoque' : 'esgotado') + ')</small></td><td class="sis-num">' + R$(x.preco) + '</td>' +
        '<td class="sis-qtd"><button type="button" class="pn-icone" data-pdv="prod-menos" data-v="' + x.id + '" aria-label="Tirar um ' + esc(x.nome) + '">−</button><span>' + qtd + '</span>' +
        '<button type="button" class="pn-icone" data-pdv="prod-mais" data-v="' + x.id + '" aria-label="Pôr um ' + esc(x.nome) + '"' + (qtd < x.estoque ? '' : ' disabled') + '>+</button></td></tr>';
    }).join('') + '</tbody></table></div>' : '<p class="pn-dica">Nenhum item com esse nome.</p>';
  }

  function atualizarTotais() {
    if (!$('pdv-totais')) return;
    var v = valoresCarrinho();
    var temAluguel = carrinho.itens.length > 0;
    var agora = !temAluguel || carrinho.recebe === 'total' ? v.total : v.sinal;
    $('pdv-recebe-box').hidden = !temAluguel;
    $('pdv-totais').innerHTML = '<dl class="pn-conta-tab">' +
      (temAluguel ? '<div><dt>Aluguel (' + carrinho.itens.length + (carrinho.itens.length === 1 ? ' peça' : ' peças') + ')</dt><dd>' + R$(v.aluguel) + '</dd></div>' : '') +
      (v.extras ? '<div><dt>Dias extras</dt><dd>' + R$(v.extras) + '</dd></div>' : '') +
      (v.complementos ? '<div><dt>Complementos</dt><dd>' + R$(v.complementos) + '</dd></div>' : '') +
      (v.desconto ? '<div><dt>Desconto</dt><dd>− ' + R$(v.desconto) + '</dd></div>' : '') +
      '<div class="pn-total"><dt>Total</dt><dd>' + R$(v.total) + '</dd></div>' +
      (temAluguel ? '<div><dt>Caução (na entrega, volta na devolução)</dt><dd>' + R$(v.caucao) + '</dd></div>' : '') +
      '<div class="sis-receber"><dt>Receber agora</dt><dd>' + R$(agora) + '</dd></div></dl>';
  }

  function errosCarrinho() {
    var e = [];
    var per = periodoCarrinho();
    if (!carrinho.itens.length && !carrinho.complementos.length) e.push('Ponha ao menos uma peça ou um complemento.');
    if (carrinho.itens.length && !carrinho.clienteId) e.push('Aluguel precisa de cliente cadastrado (vai no contrato).');
    if (carrinho.itens.length && !per) e.push('Escolha a data da festa.');
    if (conflitos().length) e.push('Tire as peças marcadas: não estão livres nessa data.');
    var aluguelAcess = carrinho.complementos.filter(function (k) { return k.tipo === 'aluguel'; });
    L.faltaEstoque(carrinho.complementos, LOJA.produtos()).forEach(function (x) { e.push(x.nome + ': pediu ' + x.pede + ', há ' + x.tem + ' em estoque.'); });
    if (aluguelAcess.length && !carrinho.itens.length) e.push('Acessório de aluguel só vai junto com uma peça alugada: tire-o ou ponha a peça.');
    else if (per) aluguelAcess.forEach(function (k) {
      if (k.qtd > LOJA.kitLivres(k.fantasia, k.kitId, per)) e.push(k.nome + ': não há ' + k.qtd + ' livres nessa data.');
    });
    var d = lerValor(carrinho.desconto);
    if (carrinho.desconto && !(d >= 0)) e.push('Desconto em reais, por exemplo 10,00.');
    if (d > 0 && !carrinho.motivoDesconto.trim()) e.push('Diga o motivo do desconto (fica no pedido).');
    if (d > 0 && !pode('descontoAcimaLimite')) {
      var vb = valoresCarrinho(), bruto = vb.aluguel + vb.extras + vb.complementos;
      if (L.percentualDesconto(d, bruto) > C.limiteDescontoAtendente) e.push('Desconto acima de ' + C.limiteDescontoAtendente + '% precisa da dona (troque o atendente no menu).');
    }
    return e;
  }

  function irPagamento() {
    var e = errosCarrinho();
    var ul = $('pdv-erros');
    ul.innerHTML = e.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('');
    ul.hidden = !e.length;
    if (e.length) return;
    if (!caixaPronto()) { pedirCaixa(irPagamento); return; }
    var v = valoresCarrinho();
    var temAluguel = carrinho.itens.length > 0;
    var devido = !temAluguel || carrinho.recebe === 'total' ? v.total : v.sinal;
    var cli = carrinho.clienteId && LOJA.clientePorId(carrinho.clienteId);
    abrirModal('Pagamento', '<p>' + (temAluguel ? (carrinho.recebe === 'total' ? 'Pedido inteiro' : 'Sinal de ' + v.percentualSinal + '% do pedido') : 'Venda de complementos') + (cli ? ' · ' + esc(cli.nome) : '') + '</p>' +
      '<div id="pg-editor"></div>',
      '<button type="button" class="botao botao--leve" id="pg-voltar">Voltar</button><button type="button" class="botao botao--destaque" id="pg-ok" disabled>Finalizar</button>');
    var ed = editorPagamento($('pg-editor'), devido, { valeDisponivel: cli ? cli.credito : 0, aoMudar: function (r) { $('pg-ok').disabled = !r.ok; } });
    $('pg-voltar').addEventListener('click', function () { modal.close(); });
    $('pg-ok').addEventListener('click', function () {
      var r = ed.resultado();
      if (!r.ok) return;
      var per = periodoCarrinho();
      var p = LOJA.criarPedidoBalcao({
        clienteId: carrinho.clienteId || null, periodo: temAluguel ? per : null, itens: carrinho.itens.slice(), complementos: carrinho.complementos.slice(),
        desconto: { valor: lerValor(carrinho.desconto) || 0, motivo: carrinho.motivoDesconto.trim() }, recebe: carrinho.recebe, linhas: ed.linhas()
      });
      if (carrinho.deOrcamento) LOJA.marcarOrcamentoConvertido(carrinho.deOrcamento, p.id);
      carrinho = carrinhoNovo();
      abrirRecibo(p.id, r.troco);
    });
  }

  /* ---------- orçamento a partir do carrinho ---------- */
  function salvarOrcamento() {
    var e = errosCarrinho().filter(function (x) { return !/precisa de cliente/.test(x); });
    var ul = $('pdv-erros');
    ul.innerHTML = e.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('');
    ul.hidden = !e.length;
    if (e.length) return;
    var cli = carrinho.clienteId && LOJA.clientePorId(carrinho.clienteId);
    abrirModal('Salvar orçamento', '<p>O orçamento não cobra nada e não segura as peças: elas só ficam garantidas com o sinal. Vale por ' + C.orcamento.validadeDias + ' dias.</p>' +
      '<div class="pn-campos"><label>Para quem (escola, quadrilha, empresa, pessoa) <input id="or-para" value="' + esc(cli ? cli.nome : '') + '"></label></div><p class="pn-msg pn-msg--erro" id="or-erro" hidden></p>',
      '<button type="button" class="botao botao--leve" id="or-voltar">Voltar</button><button type="button" class="botao botao--destaque" id="or-ok">Salvar orçamento</button>');
    $('or-voltar').addEventListener('click', function () { modal.close(); });
    $('or-ok').addEventListener('click', function () {
      var para = $('or-para').value.trim();
      if (!para) { $('or-erro').textContent = 'Diga para quem é o orçamento.'; $('or-erro').hidden = false; return; }
      var o = LOJA.criarOrcamento({ para: para, clienteId: carrinho.clienteId || null, periodo: carrinho.itens.length ? periodoCarrinho() : null,
        itens: carrinho.itens.slice(), complementos: carrinho.complementos.slice(), desconto: { valor: lerValor(carrinho.desconto) || 0, motivo: carrinho.motivoDesconto.trim() } });
      if (o.erro) { $('or-erro').textContent = o.erro; $('or-erro').hidden = false; return; }
      carrinho = carrinhoNovo();
      abrirOrcamento(o.id);
    });
  }

  /* ---------- editor de pagamento (várias formas, troco, parcelas, conferência) ---------- */
  function editorPagamento(box, devido, op) {
    var linhas = [{ forma: 'pix', valor: devido, entregue: '', parcelas: 1, confirmado: false, nsu: '' }];
    var ultimo = null;
    function lido() {
      return linhas.map(function (l) { return { forma: l.forma, valor: lerValor(l.valor), entregue: l.forma === 'dinheiro' && l.entregue !== '' ? lerValor(l.entregue) : null, parcelas: Number(l.parcelas) || 1, confirmado: l.confirmado, nsu: l.nsu }; });
    }
    function conta() { ultimo = L.validarPagamentos(devido, lido(), { valeDisponivel: op.valeDisponivel || 0, parcelas: PAG }); return ultimo; }
    function pintar() {
      box.innerHTML = '<div class="pg-devido"><span>Valor a receber</span><strong>' + R$(devido) + '</strong></div>' +
        '<div class="pg-linhas">' + linhas.map(function (l, i) {
          var f = FORMAS[l.forma];
          var v = lerValor(l.valor) || 0;
          var extra = '';
          if (l.forma === 'dinheiro') extra = '<label>Cliente entregou <input data-pg="entregue" data-i="' + i + '" inputmode="decimal" placeholder="' + campoValor(v) + '" value="' + esc(l.entregue) + '"></label><span class="pg-troco" id="pg-troco-' + i + '"></span>';
          if (l.forma === 'pix') extra = '<span class="pg-info">Chave Pix: <strong>' + esc(PAG.chavePix || '(preencha em config.js)') + '</strong></span>' +
            '<label class="pg-ok"><input type="checkbox" data-pg="confirmado" data-i="' + i + '"' + (l.confirmado ? ' checked' : '') + '> Conferi o crédito no app do banco</label>';
          if (l.forma === 'credito') {
            var max = L.maxParcelas(v, PAG);
            extra = '<label>Parcelas <select data-pg="parcelas" data-i="' + i + '">' + Array.from({ length: max }, function (_, k) {
              var n = k + 1, parc = L.dividirParcelas(v, n);
              return '<option value="' + n + '"' + (Number(l.parcelas) === n ? ' selected' : '') + '>' + n + 'x de ' + R$(parc[parc.length - 1]) + (n === 1 ? ' (à vista)' : ' sem juros') + '</option>';
            }).join('') + '</select></label>';
          }
          if (f.cartao) extra += '<label class="pg-ok"><input type="checkbox" data-pg="confirmado" data-i="' + i + '"' + (l.confirmado ? ' checked' : '') + '> Maquininha mostrou "aprovado"</label>' +
            '<label>Autorização/NSU (opcional) <input data-pg="nsu" data-i="' + i + '" value="' + esc(l.nsu) + '" inputmode="numeric"></label>';
          if (l.forma === 'vale') extra = '<span class="pg-info">Crédito disponível: <strong>' + R$(op.valeDisponivel || 0) + '</strong></span>';
          return '<div class="pg-linha">' +
            '<div class="pg-linha__base"><select data-pg="forma" data-i="' + i + '" aria-label="Forma de pagamento">' + Object.keys(FORMAS).filter(function (k) { return k !== 'vale' || (op.valeDisponivel || 0) > 0 || l.forma === 'vale'; }).map(function (k) {
              return '<option value="' + k + '"' + (k === l.forma ? ' selected' : '') + '>' + FORMAS[k].nome + '</option>';
            }).join('') + '</select>' +
            '<input data-pg="valor" data-i="' + i + '" inputmode="decimal" aria-label="Valor" value="' + esc(typeof l.valor === 'number' ? campoValor(l.valor) : l.valor) + '">' +
            (linhas.length > 1 ? '<button type="button" class="pn-icone" data-pg="tirar" data-i="' + i + '" aria-label="Tirar esta forma">×</button>' : '') + '</div>' +
            '<div class="pg-linha__extra">' + extra + '</div></div>';
        }).join('') + '</div>' +
        '<button type="button" class="sis-link" data-pg="mais">+ Dividir em outra forma de pagamento</button>' +
        '<dl class="pg-status" id="pg-status"></dl><ul class="pn-erros" id="pg-erros" hidden></ul>';
      status();
    }
    function status() {
      var r = conta();
      $('pg-status').innerHTML = '<div><dt>Recebido</dt><dd>' + R$(r.soma) + '</dd></div><div' + (r.falta ? ' class="pg-falta"' : '') + '><dt>Falta</dt><dd>' + R$(r.falta) + '</dd></div>' +
        '<div' + (r.troco ? ' class="pg-dartroco"' : '') + '><dt>Troco</dt><dd>' + R$(r.troco) + '</dd></div>';
      linhas.forEach(function (l, i) {
        var t = $('pg-troco-' + i);
        if (t) { var tr = l.entregue !== '' ? (lerValor(l.entregue) || 0) - (lerValor(l.valor) || 0) : 0; t.textContent = tr > 0 ? 'Troco: ' + R$(Math.round(tr * 100) / 100) : ''; }
      });
      var ul = $('pg-erros');
      var mostrar = r.erros.filter(function (e) { return !/confirme/.test(e) || r.falta === 0; });
      ul.innerHTML = mostrar.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('');
      ul.hidden = !mostrar.length;
      if (op.aoMudar) op.aoMudar(r);
    }
    box.addEventListener('input', function (e) {
      var k = e.target.dataset.pg, i = Number(e.target.dataset.i);
      if (k === 'valor' || k === 'entregue' || k === 'nsu') { linhas[i][k] = e.target.value; status(); }
    });
    box.addEventListener('change', function (e) {
      var k = e.target.dataset.pg, i = Number(e.target.dataset.i);
      if (k === 'forma') { linhas[i].forma = e.target.value; linhas[i].confirmado = false; linhas[i].parcelas = 1; pintar(); }
      else if (k === 'parcelas') { linhas[i].parcelas = Number(e.target.value); status(); }
      else if (k === 'confirmado') { linhas[i].confirmado = e.target.checked; status(); }
      else if (k === 'valor' && linhas[i].forma === 'credito') { pintar(); } // as parcelas dependem do valor
    });
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-pg]');
      if (!b || b.tagName === 'INPUT' || b.tagName === 'SELECT') return;
      if (b.dataset.pg === 'mais') { var r = conta(); linhas.push({ forma: 'dinheiro', valor: r.falta || '', entregue: '', parcelas: 1, confirmado: false, nsu: '' }); pintar(); }
      if (b.dataset.pg === 'tirar') { linhas.splice(Number(b.dataset.i), 1); pintar(); }
    });
    pintar();
    return { linhas: lido, resultado: conta };
  }

  function caixaPronto() { return !!LOJA.caixaAberto() && !LOJA.caixaDeOutroDia(); }

  function pedirCaixa(depois) {
    if (LOJA.caixaDeOutroDia()) {
      var velho = LOJA.caixaAberto();
      abrirModal('Feche o caixa de ' + esc(L.dataBR(velho.abertoEm.dia)), '<p>O caixa aberto é de outro dia. Confira e feche esse caixa, e abra o de hoje com o dinheiro que está na gaveta.</p>',
        '<button type="button" class="botao botao--leve" id="cx-voltar">Voltar</button>' + botao('ir', '', 'Ir para o caixa', true, ' data-pagina="caixa"'));
      $('cx-voltar').addEventListener('click', function () { modal.close(); });
      modal.querySelector('[data-pagina="caixa"]').addEventListener('click', function () { modal.close(); });
      return;
    }
    abrirModal('Abrir o caixa', '<p>Para receber pagamentos, abra o caixa com o dinheiro que está na gaveta para troco.</p>' +
      '<div class="pn-campos"><label>Fundo de troco (R$) <input id="cx-fundo" inputmode="decimal" value="100,00"></label></div><p class="pn-msg pn-msg--erro" id="cx-erro" hidden></p>',
      '<button type="button" class="botao botao--leve" id="cx-voltar">Voltar</button><button type="button" class="botao botao--destaque" id="cx-abrir">Abrir caixa</button>');
    $('cx-voltar').addEventListener('click', function () { modal.close(); });
    $('cx-abrir').addEventListener('click', function () {
      var v = lerValor($('cx-fundo').value);
      if (!(v >= 0)) { $('cx-erro').textContent = 'Valor em reais, por exemplo 100,00.'; $('cx-erro').hidden = false; return; }
      LOJA.abrirCaixa(v);
      modal.close();
      if (depois) depois();
    });
  }

  function abrirRecibo(id, troco) {
    var p = LOJA.porId(id);
    var cli = p.clienteId && LOJA.clientePorId(p.clienteId);
    abrirModal('Pedido ' + p.id + ' registrado',
      '<div class="sis-recibo">' +
        '<p class="sis-recibo__marca">' + esc(C.nomeSite) + ' · ' + esc(C.atelie) + '</p>' +
        '<p>Recibo do pedido <strong>' + p.id + '</strong> · ' + esc(L.dataBR(dia())) + ' · atendente ' + esc(LOJA.operador()) + '</p>' +
        (cli ? '<p>Cliente: ' + esc(cli.nome) + ' · CPF ' + L.mascararCpf(cli.cpf) + '</p>' : '<p>Cliente não identificado</p>') +
        ((p.itens || []).length ? '<p>Retira ' + esc(L.dataComDia(p.retirada)) + ' · devolve até <strong>' + esc(L.dataComDia(p.devolucao)) + '</strong></p>' : '') +
        htmlValores(p) + htmlPagamentos(p) +
        (troco ? '<p class="pn-msg pn-msg--ok">Troco: ' + R$(troco) + '</p>' : '') +
        '<p class="sis-mudo">Recibo simples, não é documento fiscal. A nota fiscal (NFC-e) sai do emissor do ateliê.</p>' +
      '</div>',
      ((p.itens || []).length ? botao('contrato', p.id, 'Contrato') : '') +
      ((p.itens || []).length && p.retirada === dia() ? botao('retirar', p.id, 'Entregar agora', true) : '') +
      '<button type="button" class="botao botao--leve" id="rc-ok">Fechar</button>');
    $('rc-ok').addEventListener('click', function () { modal.close(); render(); });
  }

  function htmlValores(p) {
    var v = p.valores;
    return '<dl class="pn-conta-tab">' +
      (p.itens || []).map(function (it) { var f = LOJA.fantasiaDe(it.fantasia); return '<div><dt>' + esc(f.nome) + ' ' + it.tamanho + ' <span class="pn-cod">' + it.unidade + '</span></dt><dd>' + R$(it.preco) + '</dd></div>'; }).join('') +
      (v.extras ? '<div><dt>Dias extras (' + p.diasExtras + ')</dt><dd>' + R$(v.extras) + '</dd></div>' : '') +
      (p.complementos || []).map(function (k) { return '<div><dt>' + esc(k.nome) + (k.qtd > 1 ? ' ×' + k.qtd : '') + '</dt><dd>' + R$(k.preco * (k.qtd || 1)) + '</dd></div>'; }).join('') +
      (v.desconto ? '<div><dt>Desconto' + (p.desconto && p.desconto.motivo ? ' (' + esc(p.desconto.motivo) + ')' : '') + '</dt><dd>− ' + R$(v.desconto) + '</dd></div>' : '') +
      '<div class="pn-total"><dt>Total</dt><dd>' + R$(v.total) + '</dd></div>' +
      ((p.itens || []).length ? '<div><dt>Falta receber do aluguel</dt><dd>' + R$(LOJA.saldo(p)) + '</dd></div><div><dt>Caução</dt><dd>' + R$(v.caucao) + '</dd></div>' : '') + '</dl>';
  }
  function htmlPagamentos(p) {
    var pags = p.pagamentos || [];
    if (!pags.length) return '<p class="pn-dica">' + (p.origem === 'exemplo' ? 'Pedido de exemplo: o sinal já foi pago antes.' : 'Nenhum pagamento ainda.') + '</p>';
    return '<div class="sis-tabela-rolagem"><table class="sis-tabela sis-tabela--compacta"><thead><tr><th>Dia</th><th>O quê</th><th>Forma</th><th class="sis-num">Valor</th></tr></thead><tbody>' + pags.map(function (x) {
      var saida = x.tipo === 'caucao_devolvida' || x.tipo === 'estorno';
      return '<tr><td>' + esc(L.dataBR(x.dia).slice(0, 5)) + '</td><td>' + TIPOS[x.tipo] + '</td><td>' + esc(FORMAS[x.forma] ? FORMAS[x.forma].nome : x.forma) + (x.parcelas > 1 ? ' ' + x.parcelas + 'x' : '') + '</td>' +
        '<td class="sis-num ' + (saida ? 'pn-saida' : 'pn-entrada') + '">' + (saida ? '− ' : '+ ') + R$(x.valor) + '</td></tr>';
    }).join('') + '</tbody></table></div>';
  }

  /* =====================================================================
   * MODAIS: pedido, sinal, entrega, devolução, cancelamento
   * ===================================================================== */
  function abrirModal(titulo, corpo, rodape) {
    modal.classList.remove('pn-modal--contrato');
    modal.innerHTML = '<div class="pn-modal__topo"><h2 id="pn-modal-titulo">' + titulo + '</h2>' +
      '<button type="button" class="sim-whats__fechar" id="pn-modal-fechar" aria-label="Fechar">×</button></div>' +
      '<div class="pn-modal__corpo">' + corpo + '</div>' + (rodape ? '<div class="pn-modal__rodape">' + rodape + '</div>' : '');
    $('pn-modal-fechar').addEventListener('click', function () { modal.close(); });
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
  }
  function cabeca(p) {
    return '<div class="pn-cabeca"><p><strong>' + esc(nome(p)) + '</strong> <span class="pn-cod">' + p.id + '</span> ' + chip(p) + '</p>' +
      '<p>' + esc(pecasTxt(p)) + ' · <span class="pn-cod">' + esc(unidadesTxt(p)) + '</span></p>' +
      ((p.itens || []).length ? '<p>Retira ' + esc(L.dataComDia(p.retirada)) + ' · devolve até <strong>' + esc(L.dataComDia(p.devolucao)) + '</strong></p>' : '') + '</div>';
  }

  function abrirPedido(id) {
    var p = LOJA.porId(id);
    var st = visivel(p);
    var acoes = '';
    if (st === 'pendente') acoes = botao('confirmar', p.id, 'Sinal recebido', true) + botao('recusar', p.id, 'Recusar');
    if (st === 'confirmada' && (p.itens || []).length) acoes = (dia() >= p.retirada ? botao('retirar', p.id, 'Entregar', true) : '') + (pode('cancelarPedido') ? '<button type="button" class="botao botao--leve pn-botao" id="pd-cancelar">Cancelar pedido</button>' : SO_DONA);
    if (st === 'retirada' || st === 'atrasada') acoes = lembrete(p) + botao('devolver', p.id, 'Receber de volta', true);
    if ((p.itens || []).length && st !== 'cancelada' && st !== 'expirada') acoes = botao('contrato', p.id, 'Contrato') + acoes;
    abrirModal('Pedido ' + p.id, cabeca(p) +
      '<p class="sis-mudo">Origem: ' + ({ site: 'pedido pelo site', balcao: 'balcão', exemplo: 'pedido de exemplo' }[p.origem]) + (p.dataFesta ? ' · festa ' + esc(L.dataBR(p.dataFesta)) : '') + '</p>' +
      '<h3>Valores</h3>' + htmlValores(p) + '<h3>Pagamentos</h3>' + htmlPagamentos(p) +
      (p.acerto ? '<h3>Acerto da devolução</h3><p>Retido ' + R$(p.acerto.retido) + ' (atraso ' + R$(p.acerto.multa) + ', danos ' + R$(p.acerto.danos) + ') · devolvido ' + R$(p.acerto.devolver) + (p.acerto.cobrar ? ' · cobrado à parte ' + R$(p.acerto.cobrar) : '') + '</p>' : '') +
      (p.vistorias && p.vistorias.retirada ? htmlLaudo(p.vistorias.retirada, 'Laudo da entrega') : '') +
      (p.vistorias && p.vistorias.devolucao ? htmlLaudo(p.vistorias.devolucao, 'Laudo da devolução') : '') +
      (p.virouCredito ? '<p class="pn-msg pn-msg--ok">Cancelado: ' + R$(p.virouCredito) + ' viraram crédito na loja para o cliente.</p>' : '') +
      '<div id="pd-cancelamento"></div>', acoes);
    var bc = $('pd-cancelar');
    if (bc) bc.addEventListener('click', function () { mostrarCancelamento(p); });
  }

  function mostrarCancelamento(p) {
    var pago = Math.round((p.valores.total - LOJA.saldo(p)) * 100) / 100;
    var rb = L.reembolsoCancelamento(pago, p.retirada, dia());
    $('pd-cancelamento').innerHTML = '<div class="pn-cancelar"><h3>Cancelar</h3>' +
      (rb.integral ? '<p>Faltam ' + rb.diasAntes + ' dias para a retirada: o cliente recebe de volta <strong>' + R$(pago) + '</strong>.</p>' +
        '<div class="pn-campos"><label>Estornar por <select id="pd-forma">' + ['pix', 'dinheiro', 'debito', 'credito'].map(function (k) { return '<option value="' + k + '">' + FORMAS[k].nome + '</option>'; }).join('') + '</select></label></div>'
        : '<p>Faltam ' + Math.max(0, rb.diasAntes) + ' dias para a retirada (menos de 7). Pela política do ateliê, os <strong>' + R$(pago) + '</strong> pagos viram crédito na loja para o cliente usar em outra data.</p>') +
      '<button type="button" class="botao botao--destaque" id="pd-ok">' + (rb.integral ? 'Cancelar e estornar ' + R$(pago) : 'Cancelar e gerar crédito de ' + R$(pago)) + '</button></div>';
    $('pd-ok').addEventListener('click', function () {
      if (rb.integral && !caixaPronto()) { pedirCaixa(function () { mostrarCancelamentoDepois(p, rb); }); return; }
      mostrarCancelamentoDepois(p, rb);
    });
  }
  function mostrarCancelamentoDepois(p, rb) {
    var forma = $('pd-forma') ? $('pd-forma').value : 'pix';
    LOJA.cancelar(p.id, { forma: rb.integral ? forma : null, motivo: rb.integral ? 'Cancelado com estorno' : 'Cancelado; sinal em crédito' });
    if (modal.open) modal.close();
  }

  // Pedido do site: escolhe ou cadastra o cliente e registra o Pix do sinal.
  function abrirSinal(id) {
    if (!caixaPronto()) { pedirCaixa(function () { abrirSinal(id); }); return; }
    var p = LOJA.porId(id);
    var escolhido = '';
    abrirModal('Sinal recebido · ' + p.id, cabeca(p) +
      '<h3>1. Quem é o cliente</h3><div class="sis-linha-busca"><input type="search" id="sn-busca" class="pn-busca" placeholder="Buscar por nome, CPF ou WhatsApp">' +
      botao('novo-cliente', '', '+ Novo cliente', false, ' data-volta="sinal:' + p.id + '"') + '</div><div id="sn-res"></div>' +
      '<h3>2. Pagamento do sinal</h3><div id="sn-pg"></div>',
      '<button type="button" class="botao botao--leve" id="sn-voltar">Voltar</button><button type="button" class="botao botao--destaque" id="sn-ok" disabled>Confirmar pedido</button>');
    var ok = false;
    var ed = editorPagamento($('sn-pg'), p.valores.sinal, { aoMudar: function (r) { ok = r.ok; $('sn-ok').disabled = !(ok && escolhido); } });
    function achar() {
      var t = L.normalizar($('sn-busca').value), dg = $('sn-busca').value.replace(/\D/g, '');
      var lista = t.length < 2 ? [] : LOJA.clientes().filter(function (x) { return !x.anonimizado && (L.normalizar(x.nome).indexOf(t) !== -1 || (dg.length >= 3 && (x.cpf.indexOf(dg) !== -1 || x.whatsapp.indexOf(dg) !== -1))); }).slice(0, 5);
      $('sn-res').innerHTML = lista.map(function (x) {
        return '<label class="sis-opcao"><input type="radio" name="sn-cli" value="' + x.id + '"' + (x.id === escolhido ? ' checked' : '') + '> ' + esc(x.nome) + ' <small class="sis-mudo">CPF ' + L.mascararCpf(x.cpf) + ' · ' + esc(formatarFone(x.whatsapp)) + '</small></label>';
      }).join('') || '<p class="pn-dica">Busque o cliente; se for a primeira vez, cadastre.</p>';
    }
    $('sn-busca').addEventListener('input', achar);
    $('sn-res').addEventListener('change', function (e) { escolhido = e.target.value; $('sn-ok').disabled = !(ok && escolhido); });
    $('sn-voltar').addEventListener('click', function () { modal.close(); });
    $('sn-ok').addEventListener('click', function () {
      LOJA.confirmarSinal(p.id, { clienteId: escolhido, linhas: ed.linhas() });
      modal.close();
    });
    achar();
  }

  /* ---------- fotos da vistoria ---------- */
  function htmlFotos(pref) {
    return '<div class="pn-fotos">' + FOTOS.map(function (f) {
      return '<div class="pn-foto"><div class="pn-foto__img" id="' + pref + '-img-' + f[0] + '"><span>' + f[1] + '</span></div>' +
        '<label class="pn-foto__botao">Tirar foto<input type="file" accept="image/*" capture="environment" data-foto="' + f[0] + '"></label>' +
        (SISTEMA ? '' : '<button type="button" class="sis-link" data-simular="' + f[0] + '">simular</button>') + '</div>';
    }).join('') + '</div>';
  }
  function reduzir(src, cb, lado, qualidade) {
    var img = new Image();
    img.onload = function () {
      var k = Math.min(1, (lado || 320) / Math.max(img.width, img.height));
      var cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      cb(cv.toDataURL('image/jpeg', qualidade || 0.7));
    };
    img.src = src;
  }
  function fotoSimulada(rot, p) {
    var cv = document.createElement('canvas'); cv.width = 240; cv.height = 300;
    var g = cv.getContext('2d');
    g.fillStyle = LOJA.fantasiaDe(p.itens[0].fantasia).cor; g.fillRect(0, 0, 240, 300);
    g.fillStyle = 'rgba(255,255,255,.85)'; g.font = 'bold 22px sans-serif'; g.fillText(rot, 16, 40);
    g.font = '14px sans-serif'; g.fillText(unidadesTxt(p).slice(0, 26), 16, 64); g.fillText(L.dataBR(dia()), 16, 84); g.fillText('foto simulada', 16, 280);
    return cv.toDataURL('image/jpeg', 0.6);
  }
  function ligarFotos(pref, p, fotos, onde) {
    var raizFotos = onde || modal;
    raizFotos.querySelectorAll('[data-foto]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var a = inp.files && inp.files[0];
        if (!a) return;
        var r = new FileReader();
        r.onload = function () { reduzir(r.result, function (u) { fotos[inp.dataset.foto] = u; pintar(); }); };
        r.readAsDataURL(a);
      });
    });
    raizFotos.querySelectorAll('[data-simular]').forEach(function (b) {
      b.addEventListener('click', function () { fotos[b.dataset.simular] = fotoSimulada(FOTOS.find(function (x) { return x[0] === b.dataset.simular; })[1], p); pintar(); });
    });
    pintar();
    function pintar() {
      FOTOS.forEach(function (f) {
        var box = $(pref + '-img-' + f[0]);
        box.innerHTML = fotos[f[0]] ? '<img src="' + fotos[f[0]] + '" alt="' + f[1] + '">' : '<span>' + f[1] + '</span>';
        box.classList.toggle('pn-foto__img--ok', !!fotos[f[0]]);
      });
    }
  }
  function htmlLaudo(v, titulo) {
    if (!v) return '<p class="pn-dica">' + titulo + ': sem laudo no simulador (pedido de exemplo).</p>';
    var fotos = FOTOS.map(function (f) { return v.fotos && v.fotos[f[0]] ? '<figure><img src="' + v.fotos[f[0]] + '" alt="' + f[1] + '"><figcaption>' + f[1] + '</figcaption></figure>' : ''; }).join('');
    return '<div class="pn-laudo"><p><strong>' + titulo + '</strong> · ' + esc(L.dataComDia(v.dia)) + '</p>' +
      (fotos ? '<div class="pn-laudo__fotos">' + fotos + '</div>' : v.fotosApagadasEm ? '<p class="sis-mudo">Fotos apagadas em ' + esc(L.dataBR(v.fotosApagadasEm)) + ' (fim do prazo de guarda).</p>' : '') +
      '<p>Defeitos anotados: ' + ((v.defeitos || []).length || v.obs ? esc((v.defeitos || []).concat(v.obs ? [v.obs] : []).join('; ')) : 'nenhum') + '</p></div>';
  }

  /* =====================================================================
   * RETIRADA — o cliente reservou (no site ou no balcão) e veio buscar
   * ===================================================================== */
  var ret = null;            // retirada em andamento
  var buscaRetirada = '';
  function irRetirada(id) {
    ret = id ? { id: id, clienteId: '', docOk: false, fotos: {}, defeitos: [], obs: '', assinado: false, feito: false } : null;
    if (modal.open) modal.close();
    irPara('retirada');
  }

  function htmlRetirada() {
    if (ret) {
      var p = LOJA.porId(ret.id);
      if (p && ret.feito) return htmlRetiradaFeita(p);
      if (p && (p.status === 'confirmada' || p.status === 'pendente')) return htmlRetiradaPedido(p);
      ret = null;
    }
    var d = dia();
    var t = L.normalizar(buscaRetirada), dg = buscaRetirada.replace(/\D/g, '');
    var cand = LOJA.todos().filter(function (p) { return (p.status === 'confirmada' || p.status === 'pendente') && (p.itens || []).length; });
    var acha = function (p) {
      var c = p.clienteId && LOJA.clientePorId(p.clienteId);
      return L.normalizar([p.id, nome(p), pecasTxt(p), unidadesTxt(p)].join(' ')).indexOf(t) !== -1 ||
        (dg.length >= 3 && c && (c.cpf.indexOf(dg) !== -1 || c.whatsapp.indexOf(dg) !== -1));
    };
    var lista = (t ? cand.filter(acha) : cand.filter(function (p) { return p.retirada <= d; })).sort(function (a, b) { return a.retirada < b.retirada ? -1 : 1; });
    var prox = t ? [] : cand.filter(function (p) { return p.retirada > d && p.retirada <= L.somarDias(d, 7); }).sort(function (a, b) { return a.retirada < b.retirada ? -1 : 1; });
    var fila = function (p) {
      var x = p.status === 'pendente' ? '<strong class="pn-alerta">sinal não pago</strong> · ' : '';
      if (p.retirada < d) x += '<strong class="pn-alerta">era para ' + curta(p.retirada) + '</strong> · ';
      return linha(p, x + 'receber ' + R$(LOJA.saldo(p)) + ' + caução ' + R$(p.valores.caucao), botao('retirar', p.id, 'Iniciar retirada', true));
    };
    setTimeout(function () { ligarBusca('sis-busca-ret', function (v) { buscaRetirada = v; }); });
    return '<div class="sis-barra"><input type="search" id="sis-busca-ret" class="pn-busca" placeholder="Código do pedido (P0001), nome, CPF ou WhatsApp do cliente" value="' + esc(buscaRetirada) + '"></div>' +
      '<p class="pn-dica">O cliente reservou e veio buscar. Busque pelo nome, CPF, WhatsApp, código do pedido ou da fantasia (ex.: JN05). ' +
        'No site publicado, a reserva chega pelo WhatsApp com o código da fantasia: registre-a em <strong>Nova venda</strong> quando o sinal entrar, e ela aparece aqui no dia.</p>' +
      cartao(t ? 'Resultado da busca' : 'Para retirar hoje', '', tabelaPedidos(lista.map(fila), t ? 'Nenhum pedido a retirar com essa busca.' : 'Ninguém para retirar hoje.')) +
      (prox.length ? cartao('Próximos 7 dias', 'Retirada antes do dia marcado não é liberada: a peça pode estar com outro cliente.', tabelaPedidos(prox.map(function (p) { return linha(p, 'retira ' + curta(p.retirada), ''); }), '')) : '');
  }

  function htmlRetiradaPedido(p) {
    var cliId = p.clienteId || ret.clienteId;
    var cli = cliId && LOJA.clientePorId(cliId);
    var voltar = '<button type="button" class="sis-link" id="rt-lista">← Voltar para a lista</button>';
    if (dia() < p.retirada) {
      return voltar + cartao('Retirada marcada para ' + esc(L.dataComDia(p.retirada)), 'Antes disso a peça pode estar com outro cliente ou em higienização.',
        cabeca(p) + botao('ir-dia', '', 'Ir para o dia da retirada', false, ' data-dia="' + p.retirada + '"'));
    }
    var site = p.origem === 'site';
    var pendente = p.status === 'pendente';
    return voltar +
      cartao('Retirada do pedido ' + p.id, (site ? 'Pedido feito pelo site. ' : '') + 'Siga os passos e entregue no fim.', cabeca(p)) +
      cartao('1. Cliente e documento', cli ? 'Confira um documento com foto: o CPF tem de ser o do cadastro.' : 'Quem reservou pelo site ainda não tem cadastro. Busque ou cadastre agora: vai no contrato.',
        cli ? '<dl class="pn-conta-tab"><div><dt>Nome</dt><dd>' + esc(cli.nome) + '</dd></div><div><dt>CPF</dt><dd>' + L.mascararCpf(cli.cpf) + '</dd></div>' +
            '<div><dt>WhatsApp</dt><dd>' + esc(formatarFone(cli.whatsapp)) + '</dd></div></dl>' +
            (!p.clienteId ? '<button type="button" class="sis-link" id="rt-trocar-cli">Trocar cliente</button>' : '') +
            '<label class="pn-aceite"><input type="checkbox" id="rt-doc"' + (ret.docOk ? ' checked' : '') + '> Conferi o documento com foto: o CPF confere.</label>'
          : '<div class="sis-linha-busca"><input type="search" id="rt-busca-cli" class="pn-busca" placeholder="Buscar por nome, CPF ou WhatsApp">' +
            botao('novo-cliente', '', '+ Cadastrar cliente', true, ' data-volta="retirada:' + p.id + '"') + '</div><div id="rt-res-cli"></div>') +
      cartao('2. Pagamento', pendente ? 'O sinal não foi pago pelo site: o aluguel inteiro é pago agora.' : 'O sinal já foi pago; falta o saldo do aluguel e a caução.',
        '<h3 class="sis-h3">Aluguel</h3>' + (LOJA.saldo(p) ? '<div id="rt-saldo"></div>' : '<p class="pn-msg pn-msg--ok">Aluguel já pago.</p>') +
        '<h3 class="sis-h3">Caução (volta na devolução)</h3>' + (LOJA.caucaoRecebida(p) ? '<p class="pn-msg pn-msg--ok">Caução já recebida.</p>' : '<div id="rt-caucao"></div>')) +
      cartao('3. Vistoria com fotos', 'As quatro fotos são obrigatórias. Elas protegem o ateliê e o cliente na devolução.',
        htmlFotos('rt') +
        '<p class="pn-rotulo">Defeitos que a peça já tem</p><div class="pn-chips" id="rt-def">' + DEFEITOS.map(function (d) {
          return '<button type="button" class="pn-chip" aria-pressed="' + (ret.defeitos.indexOf(d) !== -1) + '" data-def="' + esc(d) + '">' + esc(d) + '</button>';
        }).join('') + '</div>' +
        '<label class="pn-bloco">Onde e como <textarea id="rt-obs" rows="2" placeholder="Ex.: mancha pequena na barra, lado esquerdo">' + esc(ret.obs) + '</textarea></label>') +
      cartao('4. Contrato', 'Sai preenchido com o cliente, as peças, os valores e o laudo desta vistoria. Imprima duas vias e colha a assinatura.',
        '<div class="sis-botoes"><button type="button" class="botao botao--leve pn-botao" id="rt-contrato">Ver contrato preenchido</button></div>' +
        '<label class="pn-aceite"><input type="checkbox" id="rt-assinou"' + (ret.assinado ? ' checked' : '') + '> O cliente conferiu as fotos e assinou as duas vias.</label>') +
      '<ul class="pn-erros" id="rt-erros" hidden></ul>' +
      '<div class="sis-fim"><button type="button" class="botao botao--destaque" id="rt-ok">Confirmar retirada e entregar</button></div>';
  }

  function htmlRetiradaFeita(p) {
    return cartao('Pedido ' + p.id + ' entregue', 'Devolução até ' + esc(L.dataComDia(p.devolucao)) + ', até ' + esc(C.contrato.horarioDevolucao) + '.',
      cabeca(p) + '<div class="sis-botoes">' + botao('contrato', p.id, 'Ver o contrato com o laudo', true) +
      '<button type="button" class="botao botao--leve pn-botao" id="rt-nova">Próxima retirada</button></div>');
  }

  var edSaldo = null, edCaucao = null, okSaldo = true, okCaucao = true;
  function ligarRetirada() {
    var lista = $('rt-lista'), nova = $('rt-nova');
    if (lista) lista.addEventListener('click', function () { irRetirada(null); });
    if (nova) nova.addEventListener('click', function () { irRetirada(null); });
    if (!ret || ret.feito || !$('rt-ok')) return;
    var p = LOJA.porId(ret.id);
    var cliId = p.clienteId || ret.clienteId;
    var cli = cliId && LOJA.clientePorId(cliId);
    var area = $('sis-conteudo');
    okSaldo = !LOJA.saldo(p); okCaucao = LOJA.caucaoRecebida(p);
    edSaldo = $('rt-saldo') ? editorPagamento($('rt-saldo'), LOJA.saldo(p), { valeDisponivel: cli ? cli.credito : 0, aoMudar: function (r) { okSaldo = r.ok; } }) : null;
    edCaucao = $('rt-caucao') ? editorPagamento($('rt-caucao'), p.valores.caucao, { aoMudar: function (r) { okCaucao = r.ok; } }) : null;
    ligarFotos('rt', p, ret.fotos, area);
    var doc = $('rt-doc');
    if (doc) doc.addEventListener('change', function () { ret.docOk = doc.checked; });
    var troca = $('rt-trocar-cli');
    if (troca) troca.addEventListener('click', function () { ret.clienteId = ''; ret.docOk = false; render(); });
    var busca = $('rt-busca-cli');
    if (busca) {
      busca.addEventListener('input', function () {
        var t = L.normalizar(busca.value), dg = busca.value.replace(/\D/g, '');
        var achados = t.length < 2 ? [] : LOJA.clientes().filter(function (x) { return !x.anonimizado && (L.normalizar(x.nome).indexOf(t) !== -1 || (dg.length >= 3 && (x.cpf.indexOf(dg) !== -1 || x.whatsapp.indexOf(dg) !== -1))); }).slice(0, 6);
        $('rt-res-cli').innerHTML = '<div class="sis-lista-cli">' + achados.map(function (x) {
          return '<button type="button" class="pn-resultado" data-rt-cli="' + x.id + '"><span><strong>' + esc(x.nome) + '</strong><br><small>CPF ' + L.mascararCpf(x.cpf) + ' · ' + esc(formatarFone(x.whatsapp)) + '</small></span></button>';
        }).join('') + '</div>' + (t.length >= 2 && !achados.length ? '<p class="pn-dica">Não achei. Cadastre o cliente.</p>' : '');
      });
      $('rt-res-cli').addEventListener('click', function (e) { var b = e.target.closest('[data-rt-cli]'); if (b) { ret.clienteId = b.dataset.rtCli; render(); } });
    }
    $('rt-def').addEventListener('click', function (e) {
      var b = e.target.closest('[data-def]'); if (!b) return;
      var on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      ret.defeitos = on ? ret.defeitos.concat([b.dataset.def]) : ret.defeitos.filter(function (d) { return d !== b.dataset.def; });
    });
    $('rt-obs').addEventListener('input', function (e) { ret.obs = e.target.value; });
    $('rt-assinou').addEventListener('change', function (e) { ret.assinado = e.target.checked; });
    $('rt-contrato').addEventListener('click', function () { abrirContrato(previaRetirada(), 'Prévia: os pagamentos e a vistoria entram como estão na tela agora.'); });
    $('rt-ok').addEventListener('click', function () {
      if (!caixaPronto()) { pedirCaixa(function () { render(); }); return; }
      var p2 = LOJA.porId(ret.id);
      var cid = p2.clienteId || ret.clienteId;
      var faltam = FOTOS.filter(function (f) { return !ret.fotos[f[0]]; }).map(function (f) { return f[1].toLowerCase(); });
      var erros = [];
      if (!cid) erros.push('Escolha ou cadastre o cliente.');
      else if (!ret.docOk) erros.push('Confira o documento com foto.');
      if (!okSaldo) erros.push('Feche o pagamento do aluguel.');
      if (!okCaucao) erros.push('Feche o pagamento da caução.');
      if (faltam.length) erros.push('Falta foto: ' + faltam.join(', ') + '.');
      if (!ret.assinado) erros.push('Marque que o cliente assinou o contrato.');
      var ul = $('rt-erros');
      ul.innerHTML = erros.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('');
      ul.hidden = !erros.length;
      if (erros.length) { ul.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
      // Marca antes de gravar: gravar redesenha o painel, e a tela precisa saber que é "entregue".
      ret.feito = true;
      try {
        LOJA.registrarRetirada(ret.id, { clienteId: p2.clienteId ? null : cid, linhasSaldo: edSaldo ? edSaldo.linhas() : [], linhasCaucao: edCaucao ? edCaucao.linhas() : [],
          vistoria: { dia: dia(), fotos: ret.fotos, defeitos: ret.defeitos.slice(), obs: ret.obs.trim() } });
      } catch (e) { ret.feito = false; throw e; }
      render();
    });
  }

  // O pedido como vai ficar se a retirada for confirmada agora (para a prévia do contrato).
  function previaRetirada() {
    var p = LOJA.porId(ret.id);
    var linhasPara = function (ed, tipo) {
      return ed ? ed.linhas().filter(function (l) { return l.valor > 0; }).map(function (l) { return { tipo: tipo, forma: l.forma, valor: l.valor, parcelas: l.parcelas || 1 }; }) : [];
    };
    return Object.assign({}, p, {
      clienteId: p.clienteId || ret.clienteId,
      pagamentos: (p.pagamentos || []).concat(linhasPara(edSaldo, 'saldo'), linhasPara(edCaucao, 'caucao')),
      vistorias: Object.assign({}, p.vistorias, { retirada: { dia: dia(), fotos: ret.fotos, defeitos: ret.defeitos, obs: ret.obs } })
    });
  }

  /* ---------- contrato preenchido ---------- */
  function abrirContrato(p, aviso) {
    var cli = p.clienteId && LOJA.clientePorId(p.clienteId);
    var g = window.Contrato.gerar({ pedido: p, cliente: cli, fantasiaDe: LOJA.fantasiaDe, config: C, hoje: dia(), operador: LOJA.operador() });
    abrirModal('Contrato · ' + p.id,
      (aviso ? '<p class="pn-msg">' + esc(aviso) + '</p>' : '') +
      (g.pendencias.length ? '<p class="pn-msg pn-msg--erro">Sai em branco, para preencher à mão: ' + esc(g.pendencias.join(', ')) + '. Os dados do ateliê ficam em config.js (contrato).</p>' : '') +
      g.html,
      '<span class="sis-mudo" id="ct-nota"></span><button type="button" class="botao botao--leve" id="ct-fechar">Fechar</button><button type="button" class="botao botao--destaque" id="ct-imprimir">Imprimir</button>');
    modal.classList.add('pn-modal--contrato');
    $('ct-fechar').addEventListener('click', function () { modal.close(); });
    $('ct-imprimir').addEventListener('click', function () {
      try { window.print(); } catch (e) { /* moldura sem impressão */ }
      $('ct-nota').textContent = 'Se a impressão não abriu, é a moldura da simulação; no sistema publicado o botão imprime só o contrato.';
    });
  }

  function abrirDevolucao(id) {
    if (!caixaPronto()) { pedirCaixa(function () { abrirDevolucao(id); }); return; }
    var p = LOJA.porId(id);
    var diaExtra = p.itens.reduce(function (s, it) { return s + it.diaExtra; }, 0);
    var atraso = Math.max(0, L.diasEntre(p.devolucao, dia()) || 0);
    var fotos = {}, danos = [];
    var edCob = null, okCob = true;
    abrirModal('Devolução · ' + p.id, cabeca(p) +
      (atraso ? '<p class="pn-msg pn-msg--erro">Voltou com ' + atraso + (atraso === 1 ? ' dia' : ' dias') + ' de atraso: ' + R$(atraso * diaExtra) + ' (dia extra das peças: ' + R$(diaExtra) + ').</p>' : '<p class="pn-msg pn-msg--ok">Dentro do prazo.</p>') +
      htmlLaudo(p.vistorias && p.vistorias.retirada, 'Laudo da entrega') +
      '<h3>1. Fotos da devolução</h3>' + htmlFotos('dv') +
      '<h3>2. Dano novo</h3><p class="pn-dica">Só o que não está no laudo da entrega, cada item com seu valor: é o que o cliente recebe por escrito.</p>' +
      '<ul class="pn-danos" id="dv-danos"></ul>' +
      '<div class="pn-campos pn-campos--dano"><label>O quê <input id="dv-desc" placeholder="Ex.: rasgo de 3 cm na manga"></label><label>Valor (R$) <input id="dv-valor" inputmode="decimal" placeholder="0,00"></label>' +
      '<button type="button" class="botao botao--leve" id="dv-add">Adicionar</button></div>' +
      '<h3>3. Acerto da caução</h3><div id="dv-acerto"></div>' +
      '<div class="pn-campos" id="dv-forma-box"><label>Devolver a caução por <select id="dv-forma">' + ['pix', 'dinheiro'].map(function (k) { return '<option value="' + k + '">' + FORMAS[k].nome + '</option>'; }).join('') + '</select></label></div>' +
      '<div id="dv-cobranca"></div>' +
      '<label class="pn-aceite"><input type="checkbox" id="dv-aceite"> O cliente conferiu as fotos e o acerto.</label><p class="pn-msg pn-msg--erro" id="dv-erro" hidden></p>',
      '<button type="button" class="botao botao--leve" id="dv-voltar">Agora não</button><button type="button" class="botao botao--destaque" id="dv-ok">Confirmar devolução</button>');
    function conta() { return L.acertoDevolucao({ caucao: p.valores.caucao, danos: danos, diasAtraso: atraso, valorDiaAtraso: diaExtra }); }
    var cobrarAntes = -1;
    function pintar() {
      $('dv-danos').innerHTML = danos.length ? danos.map(function (d, i) { return '<li><span>' + esc(d.descricao) + '</span><span>' + R$(d.valor) + '</span><button type="button" class="sis-link" data-rem="' + i + '">tirar</button></li>'; }).join('') : '<li class="pn-dica">Nenhum dano novo.</li>';
      var a = conta();
      $('dv-acerto').innerHTML = '<dl class="pn-conta-tab"><div><dt>Caução</dt><dd>' + R$(a.caucao) + '</dd></div>' +
        (a.multa ? '<div><dt>Atraso (' + a.diasAtraso + ' dia' + (a.diasAtraso === 1 ? '' : 's') + ')</dt><dd>− ' + R$(a.multa) + '</dd></div>' : '') +
        (a.danos ? '<div><dt>Danos novos</dt><dd>− ' + R$(a.danos) + '</dd></div>' : '') +
        '<div class="pn-total"><dt>Devolver ao cliente</dt><dd>' + R$(a.devolver) + '</dd></div>' +
        (a.cobrar ? '<div class="pn-cobrar"><dt>Passou da caução: cobrar</dt><dd>' + R$(a.cobrar) + '</dd></div>' : '') + '</dl>';
      $('dv-forma-box').hidden = !a.devolver;
      if (a.cobrar !== cobrarAntes) {
        cobrarAntes = a.cobrar;
        if (a.cobrar) { $('dv-cobranca').innerHTML = '<h3>Receber a diferença</h3><div id="dv-cob-ed"></div>'; edCob = editorPagamento($('dv-cob-ed'), a.cobrar, { aoMudar: function (r) { okCob = r.ok; } }); }
        else { $('dv-cobranca').innerHTML = ''; edCob = null; okCob = true; }
      }
    }
    ligarFotos('dv', p, fotos);
    $('dv-add').addEventListener('click', function () {
      var desc = $('dv-desc').value.trim(), v = lerValor($('dv-valor').value);
      if (!desc || !(v > 0)) { $('dv-erro').textContent = 'Descreva o dano e ponha um valor maior que zero.'; $('dv-erro').hidden = false; return; }
      $('dv-erro').hidden = true; danos.push({ descricao: desc, valor: v }); $('dv-desc').value = ''; $('dv-valor').value = ''; pintar();
    });
    $('dv-danos').addEventListener('click', function (e) { var b = e.target.closest('[data-rem]'); if (b) { danos.splice(Number(b.dataset.rem), 1); pintar(); } });
    $('dv-voltar').addEventListener('click', function () { modal.close(); });
    $('dv-ok').addEventListener('click', function () {
      var faltam = FOTOS.filter(function (f) { return !fotos[f[0]]; }).map(function (f) { return f[1].toLowerCase(); });
      var erro = faltam.length ? 'Falta foto: ' + faltam.join(', ') + '.' : !okCob ? 'Feche o pagamento da diferença.' : !$('dv-aceite').checked ? 'Marque que o cliente conferiu o acerto.' : '';
      if (erro) { $('dv-erro').textContent = erro; $('dv-erro').hidden = false; return; }
      LOJA.registrarDevolucao(id, { acerto: conta(), danos: danos.slice(), forma: $('dv-forma').value, linhasCobranca: edCob ? edCob.linhas() : null,
        vistoria: { dia: dia(), fotos: fotos, defeitos: danos.map(function (d) { return d.descricao; }), obs: '' } });
      modal.close();
    });
    pintar();
  }

  /* =====================================================================
   * PEDIDOS
   * ===================================================================== */
  var filtroPedidos = 'ativas', buscaPedidos = '', limite = 40;
  var FILTROS = [
    ['ativas', 'Em andamento', function (s) { return s === 'pendente' || s === 'confirmada' || s === 'retirada' || s === 'atrasada'; }],
    ['pendente', 'Aguardando sinal', function (s) { return s === 'pendente'; }],
    ['confirmada', 'Confirmados', function (s) { return s === 'confirmada'; }],
    ['retirada', 'Com o cliente', function (s) { return s === 'retirada'; }],
    ['atrasada', 'Atrasados', function (s) { return s === 'atrasada'; }],
    ['concluida', 'Concluídos', function (s) { return s === 'concluida'; }],
    ['cancelada', 'Cancelados', function (s) { return s === 'cancelada' || s === 'expirada'; }],
    ['todas', 'Todos', function () { return true; }]
  ];
  function htmlPedidos() {
    var rs = LOJA.todos();
    var filtro = FILTROS.find(function (x) { return x[0] === filtroPedidos; });
    var t = L.normalizar(buscaPedidos);
    var desc = filtroPedidos === 'concluida' || filtroPedidos === 'cancelada';
    var lista = rs.filter(function (p) { return filtro[2](visivel(p)); }).filter(function (p) {
      return !t || L.normalizar([p.id, p.codigoSite || '', nome(p), pecasTxt(p), unidadesTxt(p)].join(' ')).indexOf(t) !== -1;
    }).sort(function (a, b) { var r = a.retirada < b.retirada ? -1 : a.retirada > b.retirada ? 1 : 0; return desc ? -r : r; });
    return '<div class="sis-barra">' + botao('ir', '', '+ Nova venda', true, ' data-pagina="venda"') +
      '<input type="search" id="sis-busca-ped" class="pn-busca" placeholder="Buscar por pedido, código do site, cliente, fantasia ou peça" value="' + esc(buscaPedidos) + '"></div>' +
      '<div class="pn-filtros">' + FILTROS.map(function (x) {
        var n = rs.filter(function (p) { return x[2](visivel(p)); }).length;
        return '<button type="button" class="pn-filtro" data-acao="filtro" data-filtro="' + x[0] + '" aria-pressed="' + (x[0] === filtroPedidos) + '">' + x[1] + ' <span>' + n + '</span></button>';
      }).join('') + '</div>' +
      tabelaPedidos(lista.slice(0, limite).map(function (p) {
        var s = visivel(p);
        var a = s === 'pendente' ? botao('confirmar', p.id, 'Sinal recebido', true) : s === 'confirmada' && dia() >= p.retirada && (p.itens || []).length ? botao('retirar', p.id, 'Entregar', true)
          : s === 'retirada' || s === 'atrasada' ? botao('devolver', p.id, 'Receber de volta') : '';
        return linha(p, R$(p.valores.total) + (LOJA.saldo(p) && s !== 'cancelada' ? ' · falta ' + R$(LOJA.saldo(p)) : ''), a);
      }), 'Nenhum pedido neste filtro.') +
      (lista.length > limite ? '<button type="button" class="botao botao--leve" data-acao="mais">Mostrar mais (' + (lista.length - limite) + ')</button>' : '');
  }

  /* =====================================================================
   * CLIENTES (cadastro dentro da LGPD)
   * ===================================================================== */
  var buscaClientes = '';
  function htmlClientes() {
    var t = L.normalizar(buscaClientes), dg = buscaClientes.replace(/\D/g, '');
    var todos = LOJA.clientes();
    var lista = todos.filter(function (c) {
      return !t || L.normalizar(c.nome).indexOf(t) !== -1 || (dg.length >= 3 && (c.cpf.indexOf(dg) !== -1 || c.whatsapp.indexOf(dg) !== -1));
    }).sort(function (a, b) { return a.nome < b.nome ? -1 : 1; });
    var linhas = LOJA.linhasPorPeca();
    return '<div class="sis-barra">' + botao('novo-cliente', '', '+ Novo cliente', true) +
      '<input type="search" id="sis-busca-cli" class="pn-busca" placeholder="Buscar por nome, CPF ou WhatsApp" value="' + esc(buscaClientes) + '"></div>' +
      '<p class="pn-dica">' + todos.length + ' clientes. O CPF aparece mascarado na lista; o número completo só na ficha, e ver fica registrado.</p>' +
      '<div class="sis-tabela-rolagem"><table class="sis-tabela"><thead><tr><th>Cliente</th><th>CPF</th><th>WhatsApp</th><th class="sis-num">Locações</th><th class="sis-num">Crédito</th><th>Novidades</th></tr></thead><tbody>' +
      lista.slice(0, limite).map(function (c) {
        var n = linhas.filter(function (l) { return l.clienteId === c.id; }).length;
        return '<tr><td><button type="button" class="sis-link sis-forte" data-acao="cliente" data-id="' + c.id + '">' + esc(c.nome) + '</button> <span class="pn-cod">' + c.id + '</span></td>' +
          '<td class="pn-cod">' + (c.anonimizado ? '—' : L.mascararCpf(c.cpf)) + '</td><td>' + esc(formatarFone(c.whatsapp)) + '</td><td class="sis-num">' + n + '</td>' +
          '<td class="sis-num">' + (c.credito ? R$(c.credito) : '') + '</td><td>' + (c.marketing && c.marketing.consentido ? '<span class="pn-status pn-status--ok">aceitou</span>' : '<span class="sis-mudo">não</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      (lista.length > limite ? '<button type="button" class="botao botao--leve" data-acao="mais">Mostrar mais (' + (lista.length - limite) + ')</button>' : '');
  }

  var AVISO = function () {
    return '<div class="sis-aviso-priv"><p><strong>Aviso de privacidade</strong> (versão ' + esc(C.lgpd.versaoAviso) + ') — leia ou mostre ao cliente:</p>' +
      '<p>O ' + esc(C.atelie) + ' usa seu nome, CPF, WhatsApp e endereço para fazer e cumprir o contrato de aluguel: identificar quem leva a peça, avisar de retirada e devolução e cobrar se ela não voltar. ' +
      'E-mail, RG e medidas são opcionais. Não vendemos nem passamos seus dados a terceiros; o contador e a maquininha recebem só o necessário para nota e pagamento. ' +
      'Guardamos o cadastro por ' + C.lgpd.retencaoCadastroAnos + ' anos depois da última locação e as fotos da vistoria por ' + C.lgpd.retencaoFotosMeses + ' meses depois da devolução. ' +
      'Você pode pedir para ver, corrigir ou apagar seus dados pelo WhatsApp do ateliê; respondemos em até ' + C.lgpd.prazoRespostaDias + ' dias.</p></div>';
  };

  function abrirCadastro(id, volta) {
    var c = id ? LOJA.clientePorId(id) : { nome: '', cpf: '', whatsapp: '', email: '', rg: '', endereco: { cep: '', rua: '', numero: '', complemento: '', bairro: '', cidade: C.cidade === 'sua cidade' ? '' : C.cidade, uf: '' }, medidas: null };
    var e = c.endereco || {};
    function campo(idc, rot, val, extra) { return '<label>' + rot + ' <input id="cd-' + idc + '" value="' + esc(val || '') + '"' + (extra || '') + '></label>'; }
    abrirModal(id ? 'Corrigir cadastro · ' + c.id : 'Novo cliente',
      (id ? '' : AVISO()) +
      '<h3>Necessário para o contrato</h3><div class="pn-campos">' +
        campo('nome', 'Nome completo', c.nome, ' autocomplete="off"') + campo('cpf', 'CPF', c.cpf ? formatarCpf(c.cpf) : '', ' inputmode="numeric" placeholder="000.000.000-00"') +
        campo('whats', 'WhatsApp com DDD', c.whatsapp ? formatarFone(c.whatsapp) : '', ' inputmode="tel" placeholder="(91) 98888-7777"') + '</div>' +
      '<div class="pn-campos">' + campo('cep', 'CEP', e.cep, ' inputmode="numeric"') + campo('rua', 'Rua', e.rua) + campo('numero', 'Número', e.numero) + '</div>' +
      '<div class="pn-campos">' + campo('comp', 'Complemento', e.complemento) + campo('bairro', 'Bairro', e.bairro) + campo('cidade', 'Cidade', e.cidade) + campo('uf', 'UF', e.uf, ' maxlength="2"') + '</div>' +
      '<h3>Opcional</h3><div class="pn-campos">' + campo('email', 'E-mail', c.email, ' inputmode="email"') + campo('rg', 'RG', c.rg) +
        campo('altura', 'Altura (cm), para sugerir tamanho', c.medidas && c.medidas.altura, ' inputmode="numeric"') + campo('peso', 'Peso (kg)', c.medidas && c.medidas.peso, ' inputmode="numeric"') + '</div>' +
      (id ? '' : '<label class="pn-aceite"><input type="checkbox" id="cd-aviso"> Mostrei o aviso de privacidade ao cliente.</label>' +
        '<label class="pn-aceite pn-aceite--opcional"><input type="checkbox" id="cd-mkt"> O cliente <strong>quer</strong> receber novidades e promoções pelo WhatsApp. <small>(Opcional; pergunte. Ele pode desistir quando quiser.)</small></label>') +
      '<ul class="pn-erros" id="cd-erros" hidden></ul>',
      '<button type="button" class="botao botao--leve" id="cd-voltar">Voltar</button><button type="button" class="botao botao--destaque" id="cd-ok">' + (id ? 'Salvar correção' : 'Cadastrar') + '</button>');
    $('cd-voltar').addEventListener('click', function () { modal.close(); });
    $('cd-ok').addEventListener('click', function () {
      var v = function (k) { return $('cd-' + k).value.trim(); };
      var alt = Number(v('altura')), pes = Number(v('peso'));
      var dados = { id: id || null, nome: v('nome'), cpf: v('cpf'), whatsapp: v('whats'), email: v('email'), rg: v('rg'),
        endereco: { cep: v('cep').replace(/\D/g, ''), rua: v('rua'), numero: v('numero'), complemento: v('comp'), bairro: v('bairro'), cidade: v('cidade'), uf: v('uf').toUpperCase() },
        medidas: alt > 0 || pes > 0 ? { altura: alt || null, peso: pes || null } : null,
        marketing: !id && $('cd-mkt').checked, avisoPrivacidade: id ? true : $('cd-aviso').checked };
      var erros = L.validarCliente(dados);
      var ul = $('cd-erros');
      if (erros.length) { ul.innerHTML = '<li>Falta: ' + erros.map(esc).join(' ') + '</li>'; ul.hidden = false; return; }
      var r = LOJA.salvarCliente(dados);
      if (r.erro) { ul.innerHTML = '<li>' + esc(r.erro) + '</li>'; ul.hidden = false; return; }
      modal.close();
      if (volta === 'venda') { carrinho.clienteId = r.id; irPara('venda'); }
      else if (volta && volta.indexOf('sinal:') === 0) abrirSinal(volta.slice(6));
      else if (volta && volta.indexOf('retirada:') === 0) { if (ret) { ret.clienteId = r.id; ret.docOk = false; } irPara('retirada'); }
      else abrirCliente(r.id);
    });
  }

  function abrirCliente(id) {
    var c = LOJA.clientePorId(id);
    var pedidos = LOJA.pedidosDoCliente(id).sort(function (a, b) { return a.retirada < b.retirada ? 1 : -1; });
    var sit = LOJA.situacaoEliminacao(id);
    var e = c.endereco || {};
    var mk = c.marketing || {};
    abrirModal(esc(c.nome),
      (c.anonimizado ? '<p class="pn-msg pn-msg--ok">Cadastro anonimizado em ' + esc(L.dataBR(c.anonimizadoEm)) + '. O histórico de locações ficou, sem dados que identifiquem a pessoa.</p>' :
      '<dl class="pn-conta-tab sis-ficha">' +
        '<div><dt>CPF</dt><dd><span id="cl-cpf">' + L.mascararCpf(c.cpf) + '</span> ' + (pode('verCpf') ? '<button type="button" class="sis-link" id="cl-ver-cpf">mostrar</button>' : SO_DONA) + '</dd></div>' +
        '<div><dt>WhatsApp</dt><dd>' + esc(formatarFone(c.whatsapp)) + '</dd></div>' +
        '<div><dt>Endereço</dt><dd>' + esc([e.rua, e.numero, e.complemento, e.bairro, e.cidade, e.uf].filter(Boolean).join(', ')) + ' · CEP ' + esc(e.cep) + '</dd></div>' +
        (c.email ? '<div><dt>E-mail</dt><dd>' + esc(c.email) + '</dd></div>' : '') +
        (c.rg ? '<div><dt>RG</dt><dd>' + esc(c.rg) + '</dd></div>' : '') +
        (c.medidas ? '<div><dt>Medidas</dt><dd>' + (c.medidas.altura ? c.medidas.altura + ' cm' : '') + (c.medidas.peso ? ' · ' + c.medidas.peso + ' kg' : '') + '</dd></div>' : '') +
        '<div><dt>Crédito na loja</dt><dd>' + R$(c.credito || 0) + '</dd></div>' +
        '<div><dt>Aviso de privacidade</dt><dd>' + (c.avisoPrivacidade ? 'mostrado em ' + esc(L.dataBR(c.avisoPrivacidade.em)) + ' (versão ' + esc(c.avisoPrivacidade.versao) + ')' : '—') + '</dd></div>' +
        '<div><dt>Novidades pelo WhatsApp</dt><dd>' + (mk.consentido ? 'aceitou em ' + esc(L.dataBR(mk.em)) + ' (versão ' + esc(mk.versao) + ', com ' + esc(mk.por || '') + ')' : mk.revogadoEm ? 'desistiu em ' + esc(L.dataBR(mk.revogadoEm)) : 'não aceitou') +
          ' <button type="button" class="sis-link" id="cl-mkt">' + (mk.consentido ? 'registrar que desistiu' : 'registrar que aceitou') + '</button></dd></div>' +
      '</dl>') +
      '<h3>Locações</h3>' + tabelaPedidos(pedidos.slice(0, 8).map(function (p) { return linha(p, R$(p.valores.total), ''); }), 'Nenhuma locação.') +
      (c.anonimizado ? '' : '<h3>Direitos do titular (LGPD)</h3><div class="sis-direitos">' +
        (pode('exportarDados') ? '<button type="button" class="botao botao--leve pn-botao" id="cl-exportar">Ver e copiar todos os dados</button>' : '') +
        '<button type="button" class="botao botao--leve pn-botao" id="cl-corrigir">Corrigir dados</button>' +
        '<button type="button" class="botao botao--leve pn-botao" id="cl-pedido">Registrar pedido do cliente</button>' +
        (pode('anonimizar') ? '<button type="button" class="botao botao--leve pn-botao" id="cl-apagar"' + (sit.pode ? '' : ' disabled') + '>Anonimizar cadastro</button>' : '') + '</div>' +
        (pode('exportarDados') ? '' : '<p class="pn-dica">Ver todos os dados e anonimizar: só a dona. Registre o pedido do cliente e avise-a.</p>') +
        (sit.pode ? '' : '<p class="pn-dica">Ainda não dá para apagar: ' + (sit.motivo === 'locacao' ? 'tem locação em andamento.' : 'a guarda vai até ' + esc(L.dataBR(sit.ate)) + ' (' + C.lgpd.retencaoCadastroAnos + ' anos depois da última locação, para defesa em eventual reclamação). Os dados ficam só para isso e para nada mais.') + '</p>') +
        '<div id="cl-extra"></div>') +
      '<h3>Histórico de acesso e alterações</h3><ul class="sis-log">' + (c.log || []).slice().reverse().map(function (l) {
        return '<li><span>' + esc(L.dataBR(l.quando)) + (l.hora ? ' ' + hora(l.hora) : '') + '</span><span>' + esc(l.quem || '') + '</span><span>' + esc(l.acao) + '</span></li>';
      }).join('') + '</ul>');
    if (c.anonimizado) return;
    if ($('cl-ver-cpf')) $('cl-ver-cpf').addEventListener('click', function () {
      $('cl-cpf').textContent = formatarCpf(c.cpf); this.remove();
      LOJA.registrarAcesso(id, 'Viu o CPF completo');
    });
    $('cl-mkt').addEventListener('click', function () { LOJA.definirMarketing(id, !mk.consentido); abrirCliente(id); });
    $('cl-corrigir').addEventListener('click', function () { abrirCadastro(id); });
    if ($('cl-exportar')) $('cl-exportar').addEventListener('click', function () {
      var dados = { cliente: LOJA.clientePorId(id), locacoes: LOJA.pedidosDoCliente(id).map(function (p) { return { pedido: p.id, pecas: pecasTxt(p), retirada: p.retirada, devolucao: p.devolucao, status: p.status, total: p.valores.total }; }) };
      dados.cliente = Object.assign({}, dados.cliente, { log: undefined });
      LOJA.registrarAcesso(id, 'Exportou os dados a pedido do titular');
      $('cl-extra').innerHTML = '<p class="pn-dica">Envie ao cliente pelo canal que ele pediu.</p><textarea class="sis-json" readonly rows="10">' + esc(JSON.stringify(dados, null, 2)) + '</textarea>' +
        '<button type="button" class="botao botao--leve pn-botao" id="cl-copiar">Copiar</button>';
      $('cl-copiar').addEventListener('click', function () {
        var ta = modal.querySelector('.sis-json'), b = this;
        try { navigator.clipboard.writeText(ta.value).then(function () { b.textContent = 'Copiado'; }, function () { ta.select(); b.textContent = 'Selecionado: use Ctrl+C'; }); }
        catch (x) { ta.select(); b.textContent = 'Selecionado: use Ctrl+C'; }
      });
    });
    $('cl-pedido').addEventListener('click', function () {
      $('cl-extra').innerHTML = '<div class="pn-campos"><label>O cliente pediu <select id="cl-tipo"><option>Ver os dados</option><option>Corrigir dados</option><option>Eliminação dos dados</option><option>Saber com quem os dados são compartilhados</option><option>Revogar consentimento</option></select></label>' +
        '<label>Por onde <select id="cl-canal"><option>WhatsApp</option><option>No balcão</option><option>E-mail</option></select></label></div>' +
        '<button type="button" class="botao botao--destaque pn-botao" id="cl-reg">Registrar (prazo de ' + C.lgpd.prazoRespostaDias + ' dias)</button>';
      $('cl-reg').addEventListener('click', function () { LOJA.abrirSolicitacao(id, $('cl-tipo').value, $('cl-canal').value); abrirCliente(id); });
    });
    if ($('cl-apagar')) $('cl-apagar').addEventListener('click', function () {
      $('cl-extra').innerHTML = '<div class="pn-cancelar"><p>Anonimizar tira nome, CPF, WhatsApp, endereço, e-mail, RG e medidas. As locações ficam no histórico, sem identificar a pessoa. Não tem volta.</p>' +
        '<button type="button" class="botao botao--destaque pn-botao" id="cl-apagar-ok">Anonimizar agora</button></div>';
      $('cl-apagar-ok').addEventListener('click', function () { LOJA.anonimizar(id); abrirCliente(id); });
    });
  }

  /* =====================================================================
   * ACERVO
   * ===================================================================== */
  var ESTADOS = { bloqueada: ['Bloqueada', 'neutro'], livre: ['Livre', 'ok'], 'sai-hoje': ['Sai hoje', 'info'], 'com-cliente': ['Com o cliente', 'magenta'], atrasada: ['Atrasada', 'erro'], higienizacao: ['Higienização', 'aviso'] };
  function htmlAcervo() {
    var d = dia();
    var linhas = LOJA.linhasPorPeca();
    var cont = { livre: 0, 'sai-hoje': 0, 'com-cliente': 0, atrasada: 0, higienizacao: 0, bloqueada: 0 };
    var blocos = FANTASIAS.map(function (f) {
      var m = LOJA.margemDe(f), livres = 0, total = 0;
      var lis = L.ordenarTamanhos(Object.keys(f.tamanhos)).map(function (t) {
        return L.unidades(f, t).map(function (u) {
          var bl = LOJA.bloqueioNoDia(u, d);
          var s = bl ? { estado: 'bloqueada' } : L.situacaoUnidade(u, linhas, d, m);
          cont[s.estado]++; total++; if (s.estado === 'livre') livres++;
          var e = ESTADOS[s.estado];
          var acao = bl ? botao('liberar', bl.id, 'Liberar') : s.estado === 'livre' && pode('bloquear') ? '<button type="button" class="botao botao--leve pn-botao" data-acao="bloquear" data-unidade="' + u + '" data-fantasia="' + f.id + '" data-tamanho="' + t + '">Bloquear</button>' : '';
          var info = bl ? esc(bl.motivo) + ' até ' + curta(bl.ate) + (bl.obs ? ' · ' + esc(bl.obs) : '') : s.estado === 'livre' ? (s.proxima ? 'próxima saída ' + curta(s.proxima.retirada) + ' · ' + esc(nome(s.proxima.pedido)) : 'sem reservas futuras')
            : s.estado === 'higienizacao' ? 'livre a partir de ' + curta(L.somarDias(s.ate, 1))
            : s.estado === 'atrasada' ? esc(nome(s.reserva.pedido)) + ' · ' + s.diasAtraso + ' dia(s) de atraso'
            : s.estado === 'com-cliente' ? esc(nome(s.reserva.pedido)) + ' · devolve ' + curta(s.reserva.devolucao) : esc(nome(s.reserva.pedido));
          return '<tr><td class="pn-cod">' + u + '</td><td><span class="pn-status pn-status--' + e[1] + '">' + e[0] + '</span></td><td>' + info + '</td><td class="sis-acoes">' + acao + '</td></tr>';
        }).join('');
      }).join('');
      var mini = f.fotos && f.fotos.length ? '<img class="pn-mini" src="' + esc(f.fotos[0]) + '" alt="">' : '<span class="pn-cor" style="--cor:' + esc(f.cor) + '"></span>';
      return '<details class="pn-fant"><summary>' + mini + '<strong>' + esc(f.nome) + '</strong> <span class="pn-cod">' + f.id + '</span>' +
        (f.ativo === false ? ' <span class="pn-status pn-status--neutro">fora da vitrine</span>' : '') +
        (f.fotos && f.fotos.length ? '' : ' <span class="sis-mudo">sem foto</span>') +
        '<span class="pn-fant__total">' + livres + ' de ' + total + ' livres hoje</span>' +
        (pode('acervo') ? botao('editar-fantasia', f.id, 'Editar') : '') + '</summary>' +
        '<p class="sis-mudo pn-fant__resumo">' + R$(f.preco) + ' / 3 dias · dia extra ' + R$(f.diaExtra) + ' · caução ' + R$(f.caucao) + ' · reposição ' + R$(f.reposicao) + '</p>' +
        '<table class="sis-tabela sis-tabela--compacta"><tbody>' + lis + '</tbody></table></details>';
    });
    var semFoto = FANTASIAS.filter(function (f) { return !(f.fotos || []).length; }).length;
    return '<div class="sis-barra">' + (pode('acervo') ? botao('nova-fantasia', '', '+ Cadastrar fantasia', true) + botao('novo-produto', '', '+ Item à venda') + (SISTEMA ? '' : botao('exportar-acervo', '', 'Exportar para o site (dados.js)')) : '<span class="sis-mudo">Cadastrar e editar peças: só a dona.</span>') + '</div>' +
      (SISTEMA ? '<p class="pn-dica">O site público mostra o acervo daqui: o que você salvar aparece lá em seguida.</p>' : '') +
      htmlProdutos() +
      (semFoto ? '<p class="pn-dica">' + semFoto + ' de ' + FANTASIAS.length + ' fantasias ainda sem foto real: no site aparecem com o cartão "foto ilustrativa". Toque em Editar para pôr as fotos.</p>' : '') +
      '<div class="pn-resumo">' + Object.keys(cont).map(function (k) { return tile(ESTADOS[k][0], cont[k], k === 'atrasada' && cont[k] ? 'erro' : ''); }).join('') + '</div>' +
      '<p class="pn-dica">Onde está cada peça física em ' + esc(L.dataComDia(d)) + '. Toque numa fantasia para ver as peças.</p>' + blocos.join('');
  }

  /* ---------- itens à venda (estado.produtos) ---------- */
  function htmlProdutos() {
    var ps = LOJA.produtos();
    var corpo = ps.length ? '<div class="sis-tabela-rolagem"><table class="sis-tabela sis-tabela--compacta"><thead><tr><th>Código</th><th>Item</th><th class="sis-num">Preço</th><th class="sis-num">Estoque</th><th></th></tr></thead><tbody>' +
      ps.map(function (x) {
        var baixo = x.ativo !== false && x.estoque <= (C.estoqueBaixo || 0);
        return '<tr><td class="pn-cod">' + x.id + '</td><td>' + esc(x.nome) + (x.ativo === false ? ' <span class="pn-status pn-status--neutro">fora de venda</span>' : '') + '</td>' +
          '<td class="sis-num">' + R$(x.preco) + '</td><td class="sis-num' + (baixo ? ' pn-saida' : '') + '">' + x.estoque + '</td>' +
          '<td class="sis-acoes">' + (pode('acervo') ? botao('estoque-produto', x.id, 'Entrada/saída') + botao('editar-produto', x.id, 'Editar') : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="pn-vazio"><p>Nenhum item à venda. Cadastre o que a loja vende avulso: chapéu de palha, maquiagem, tiara, meia-calça.</p></div>';
    return cartao('Itens à venda', 'Vendidos no balcão, junto com um aluguel ou sozinhos. A venda baixa o estoque; cancelar o pedido devolve.', corpo);
  }
  function abrirProduto(id) {
    var orig = id ? LOJA.produtoPorId(id) : null;
    abrirModal(orig ? 'Editar ' + esc(orig.nome) + ' · ' + orig.id : 'Novo item à venda',
      '<div class="pn-campos"><label>Nome <input id="pr-nome" value="' + esc(orig ? orig.nome : '') + '" placeholder="Ex.: Chapéu de palha"></label>' +
      '<label>Preço de venda (R$) <input id="pr-preco" inputmode="decimal" value="' + (orig ? campoValor(orig.preco) : '') + '"></label>' +
      (orig ? '' : '<label>Quantidade em estoque <input id="pr-estoque" inputmode="numeric" value="0"></label>') + '</div>' +
      (orig ? '<p class="pn-dica">Estoque atual: ' + orig.estoque + '. Para mudar, use Entrada/saída (fica registrado).</p>' : '') +
      '<label class="pn-aceite"><input type="checkbox" id="pr-ativo"' + (!orig || orig.ativo !== false ? ' checked' : '') + '> À venda no balcão</label>' +
      '<ul class="pn-erros" id="pr-erros" hidden></ul>',
      '<button type="button" class="botao botao--leve" id="pr-voltar">Voltar</button><button type="button" class="botao botao--destaque" id="pr-ok">' + (orig ? 'Salvar' : 'Cadastrar') + '</button>');
    $('pr-voltar').addEventListener('click', function () { modal.close(); });
    $('pr-ok').addEventListener('click', function () {
      var est = orig ? orig.estoque : Number($('pr-estoque').value.trim() === '' ? NaN : $('pr-estoque').value);
      var r = LOJA.salvarProduto({ __novo: !orig, id: orig ? orig.id : '', nome: $('pr-nome').value, preco: lerValor($('pr-preco').value), estoque: est, ativo: $('pr-ativo').checked });
      if (r.erros) { $('pr-erros').innerHTML = r.erros.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join(''); $('pr-erros').hidden = false; return; }
      modal.close();
    });
  }
  function abrirEstoque(id) {
    var x = LOJA.produtoPorId(id);
    abrirModal('Estoque de ' + esc(x.nome), '<p>Agora há <strong>' + x.estoque + '</strong>.</p>' +
      '<div class="pn-campos"><label>Movimento <select id="es-tipo"><option value="1">Entrada (chegou mercadoria)</option><option value="-1">Saída sem venda (quebra, uso)</option></select></label>' +
      '<label>Quantidade <input id="es-qtd" inputmode="numeric" value="1"></label></div>' +
      '<label class="pn-bloco">Motivo <input id="es-motivo" placeholder="Ex.: compra do fornecedor"></label><p class="pn-msg pn-msg--erro" id="es-erro" hidden></p>',
      '<button type="button" class="botao botao--leve" id="es-voltar">Voltar</button><button type="button" class="botao botao--destaque" id="es-ok">Registrar</button>');
    $('es-voltar').addEventListener('click', function () { modal.close(); });
    $('es-ok').addEventListener('click', function () {
      var n = Number($('es-qtd').value);
      var r = Number.isInteger(n) && n > 0 ? LOJA.ajustarEstoque(id, n * Number($('es-tipo').value), $('es-motivo').value.trim()) : { erro: 'Quantidade inteira, maior que zero.' };
      if (r.erro) { $('es-erro').textContent = r.erro; $('es-erro').hidden = false; return; }
      modal.close();
    });
  }

  function abrirBloqueio(unidade, fantasia, tamanho) {
    var f = LOJA.fantasiaDe(fantasia);
    abrirModal('Bloquear peça ' + esc(unidade), '<p>' + esc(f.nome) + ' ' + esc(tamanho) + '. Enquanto bloqueada, a peça não aparece livre no site nem no balcão.</p>' +
      '<div class="pn-campos"><label>Motivo <select id="bl-motivo"><option>Conserto</option><option>Ajuste</option><option>Higienização demorada</option><option>Fotos novas</option><option>Outro</option></select></label>' +
      '<label>De <input type="date" id="bl-de" value="' + dia() + '"></label><label>Até <input type="date" id="bl-ate" value="' + L.somarDias(dia(), 3) + '"></label></div>' +
      '<div class="pn-campos"><label>Observação <input id="bl-obs" placeholder="Ex.: zíper trocado na costureira"></label></div><p class="pn-msg pn-msg--erro" id="bl-erro" hidden></p>',
      '<button type="button" class="botao botao--leve" id="bl-voltar">Voltar</button><button type="button" class="botao botao--destaque" id="bl-ok">Bloquear</button>');
    $('bl-voltar').addEventListener('click', function () { modal.close(); });
    $('bl-ok').addEventListener('click', function () {
      var r = LOJA.bloquear({ unidade: unidade, fantasia: fantasia, tamanho: tamanho, de: $('bl-de').value, ate: $('bl-ate').value, motivo: $('bl-motivo').value, obs: $('bl-obs').value.trim() });
      if (r.erro) { $('bl-erro').textContent = r.erro; $('bl-erro').hidden = false; return; }
      modal.close();
    });
  }

  /* =====================================================================
   * ORÇAMENTOS
   * ===================================================================== */
  var STATUS_ORC = { aberto: ['Aberto', 'info'], vencido: ['Vencido', 'aviso'], convertido: ['Virou pedido', 'ok'], cancelado: ['Cancelado', 'neutro'] };
  function textoDe(o) {
    return L.textoOrcamento({ nomeSite: C.nomeSite, id: o.id, para: o.para, periodo: o.periodo, validoAte: o.validoAte, valores: o.valores,
      itens: o.itens.map(function (it) { return { nome: LOJA.fantasiaDe(it.fantasia).nome, tamanho: it.tamanho, preco: it.preco }; }),
      complementos: o.complementos });
  }
  function htmlOrcamentos() {
    var lista = LOJA.orcamentos();
    return '<div class="sis-barra">' + botao('ir', '', '+ Novo orçamento (monte em Nova venda)', true, ' data-pagina="venda"') + '</div>' +
      '<p class="pn-dica">Para escola, quadrilha ou empresa: monte as peças em Nova venda e use "Salvar como orçamento". Ele não cobra nem segura peça; quando o grupo fechar, "Virar pedido" leva tudo de volta ao caixa.</p>' +
      (lista.length ? '<div class="sis-tabela-rolagem"><table class="sis-tabela"><thead><tr><th>Orçamento</th><th>Para</th><th>Festa</th><th class="sis-num">Peças</th><th class="sis-num">Total</th><th>Validade</th><th>Situação</th><th></th></tr></thead><tbody>' +
        lista.map(function (o) {
          var st = STATUS_ORC[o.status];
          return '<tr><td><button type="button" class="sis-link sis-forte" data-acao="ver-orcamento" data-id="' + o.id + '">' + o.id + '</button></td><td>' + esc(o.para) + '</td>' +
            '<td>' + (o.periodo ? esc(curta(o.periodo.dataFesta)) : '—') + '</td><td class="sis-num">' + o.itens.length + '</td><td class="sis-num">' + R$(o.valores.total) + '</td>' +
            '<td>' + esc(L.dataBR(o.validoAte)) + '</td><td><span class="pn-status pn-status--' + st[1] + '">' + st[0] + '</span>' + (o.pedidoId ? ' <button type="button" class="sis-link" data-acao="detalhe" data-id="' + o.pedidoId + '">' + o.pedidoId + '</button>' : '') + '</td>' +
            '<td class="sis-acoes">' + (o.status === 'aberto' || o.status === 'vencido' ? botao('virar-pedido', o.id, 'Virar pedido', true) : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="pn-vazio"><p>Nenhum orçamento ainda.</p></div>');
  }
  function abrirOrcamento(id) {
    var o = LOJA.orcamentoPorId(id);
    var texto = textoDe(o);
    var cli = o.clienteId && LOJA.clientePorId(o.clienteId);
    var aberto = o.status === 'aberto' || o.status === 'vencido';
    abrirModal('Orçamento ' + o.id,
      (o.status === 'vencido' ? '<p class="pn-msg pn-msg--erro">Venceu em ' + esc(L.dataBR(o.validoAte)) + '. Ao virar pedido, confira se as peças ainda estão livres.</p>' : '') +
      '<p class="pn-dica">Mensagem pronta para mandar ao grupo:</p><textarea class="sis-json" id="or-texto" readonly rows="14">' + esc(texto) + '</textarea>',
      '<button type="button" class="botao botao--leve" id="or-copiar">Copiar</button>' +
      (cli && L.numeroWhatsAppValido(cli.whatsapp) ? '<a class="botao botao--leve" href="' + esc(L.linkWhatsApp(cli.whatsapp, texto)) + '" target="_blank" rel="noopener">Mandar no WhatsApp</a>' : '') +
      (aberto ? botao('cancelar-orcamento', o.id, 'Cancelar orçamento') + botao('virar-pedido', o.id, 'Virar pedido', true) : ''));
    $('or-copiar').addEventListener('click', function () {
      var ta = $('or-texto'), b = this;
      try { navigator.clipboard.writeText(ta.value).then(function () { b.textContent = 'Copiado'; }, function () { ta.select(); b.textContent = 'Selecionado: use Ctrl+C'; }); }
      catch (x) { ta.select(); b.textContent = 'Selecionado: use Ctrl+C'; }
    });
  }
  // Leva o orçamento de volta ao PDV. Peças que alguém pegou nesse meio-tempo aparecem marcadas.
  function virarPedido(id) {
    var o = LOJA.orcamentoPorId(id);
    carrinho = carrinhoNovo();
    carrinho.deOrcamento = o.id;
    carrinho.clienteId = o.clienteId || '';
    if (o.periodo) { carrinho.dataFesta = o.periodo.dataFesta; carrinho.extras = o.periodo.diasExtras || 0; }
    carrinho.itens = o.itens.map(function (it) { return Object.assign({}, it); });
    carrinho.complementos = o.complementos.map(function (k) { return Object.assign({}, k); });
    carrinho.desconto = o.valores.desconto ? campoValor(o.valores.desconto) : '';
    carrinho.motivoDesconto = (o.desconto && o.desconto.motivo) || '';
    if (modal.open) modal.close();
    irPara('venda');
  }

  /* =====================================================================
   * RELATÓRIOS (só a dona)
   * ===================================================================== */
  var mesRelatorio = '';
  function htmlRelatorios() {
    var mesDia = dia().slice(0, 7);
    if (!mesRelatorio) mesRelatorio = mesDia;
    var pedidos = LOJA.todos();
    var r = L.relatorioMes(pedidos, mesRelatorio);
    var totalPecas = FANTASIAS.reduce(function (s2, f) { return s2 + Object.keys(f.estoque || {}).reduce(function (a, t) { return a + f.estoque[t]; }, 0); }, 0);
    var ocup = L.ocupacaoMes(pedidos, mesRelatorio, totalPecas);
    var serie = L.faturamentoPorMes(pedidos, mesRelatorio, 12);
    var meses = [];
    for (var i = -11; i <= 7; i++) meses.push(L.somarMeses(mesDia, i));
    // recebido no caixa por forma, no mês
    var porForma = {};
    LOJA.caixas().forEach(function (cx) { cx.movimentos.forEach(function (m) {
      if (m.tipo !== 'entrada' || m.forma === 'vale' || m.dia.slice(0, 7) !== mesRelatorio) return;
      porForma[m.forma] = (porForma[m.forma] || 0) + Math.round(m.valor * 100);
    }); });
    var unidades = [];
    FANTASIAS.forEach(function (f) { Object.keys(f.tamanhos).forEach(function (t) { unidades = unidades.concat(L.unidades(f, t)); }); });
    var paradas = L.pecasParadas(unidades, pedidos, dia(), 90);
    var maxRank = r.ranking.length ? r.ranking[0].n : 1;
    return '<div class="sis-barra"><label class="sis-filtro-mes">Mês <select id="rel-mes">' + meses.map(function (m) {
        return '<option value="' + m + '"' + (m === mesRelatorio ? ' selected' : '') + '>' + L.nomeMes(m) + '</option>'; }).join('') + '</select></label>' +
      '<span class="pn-dica">Conta pelo mês em que a peça sai. Cancelados e pedidos sem sinal ficam fora.</span></div>' +
      '<div class="pn-resumo">' + tile('Faturamento', R$(r.faturamento)) + tile('Pedidos', r.pedidos) + tile('Ticket médio', R$(r.ticket)) +
        tile('Peças alugadas', r.pecas) + tile('Ocupação do acervo', String(ocup).replace('.', ',') + '%', '', totalPecas + ' peças × dias do mês') + '</div>' +
      cartao('Faturamento por mês', 'Últimos 12 meses até ' + L.nomeMes(mesRelatorio) + '. O mês escolhido em destaque.', graficoColunas(serie, mesRelatorio) +
        '<details class="sis-tabela-dados"><summary>Ver como tabela</summary><table class="sis-tabela sis-tabela--compacta"><thead><tr><th>Mês</th><th class="sis-num">Faturamento</th></tr></thead><tbody>' +
        serie.map(function (x) { return '<tr><td>' + L.nomeMes(x.mes) + '</td><td class="sis-num">' + R$(x.valor) + '</td></tr>'; }).join('') + '</tbody></table></details>') +
      '<div class="sis-duas">' +
        cartao('Mais alugadas em ' + L.nomeMes(mesRelatorio), 'Peças que saíram no mês, por fantasia.', r.ranking.length ? '<ul class="sis-ranking">' + r.ranking.slice(0, 8).map(function (x) {
          var f = LOJA.fantasiaDe(x.fantasia);
          return '<li><span class="sis-ranking__nome">' + esc(f ? f.nome : x.fantasia) + '</span><span class="sis-ranking__trilho"><span class="sis-ranking__barra" style="width:' + Math.max(4, Math.round(x.n * 100 / maxRank)) + '%"></span></span><span class="sis-ranking__valor">' + x.n + '</span></li>';
        }).join('') + '</ul>' : '<div class="pn-vazio"><p>Nenhuma peça saiu nesse mês.</p></div>') +
        cartao('Recebido no caixa em ' + L.nomeMes(mesRelatorio), 'Entradas registradas no sistema, por forma.', Object.keys(porForma).length ?
          '<table class="sis-tabela sis-tabela--compacta"><tbody>' + Object.keys(porForma).map(function (k) { return '<tr><td>' + FORMAS[k].nome + '</td><td class="sis-num">' + R$(porForma[k] / 100) + '</td></tr>'; }).join('') + '</tbody></table>'
          : '<div class="pn-vazio"><p>Nenhuma entrada no caixa nesse mês.</p></div>') +
      '</div>' +
      cartao('Peças paradas', paradas.length + ' de ' + unidades.length + ' peças não saíram nos últimos 90 dias (até ' + L.dataBR(dia()) + '). Candidatas a promoção, conserto ou sair do acervo.',
        paradas.length ? '<div class="sis-paradas">' + paradas.slice(0, 40).map(function (u) { return '<span class="pn-cod">' + u + '</span>'; }).join(' ') + (paradas.length > 40 ? ' <span class="sis-mudo">e mais ' + (paradas.length - 40) + '</span>' : '') + '</div>' : '<p>Todas as peças saíram nos últimos 90 dias.</p>');
  }
  // Colunas de uma série: o mês escolhido em magenta, os outros em cinza; valor só no destaque (o resto no tooltip e na tabela).
  function graficoColunas(serie, destaque) {
    var W = 720, H = 220, esq = 56, dir = 8, top = 24, base = H - 28;
    var max = Math.max.apply(null, serie.map(function (x) { return x.valor; }).concat([1]));
    var passo = Math.pow(10, Math.floor(Math.log10(max))), topo = Math.ceil(max / passo) * passo;
    if (topo / passo < 4) { passo = passo / 2; topo = Math.ceil(max / passo) * passo; }
    var y = function (v) { return base - (v / topo) * (base - top); };
    var banda = (W - esq - dir) / serie.length, larg = Math.min(24, banda * 0.6);
    var ticks = [];
    for (var t = 0; t <= topo + 0.001; t += passo) ticks.push(t);
    var compacto = function (v) { return v >= 1000 ? 'R$ ' + (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : R$(v).replace(',00', ''); };
    var svg = '<svg class="sis-grafico" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Faturamento por mês">' +
      ticks.map(function (tk) { return '<line x1="' + esq + '" x2="' + (W - dir) + '" y1="' + y(tk) + '" y2="' + y(tk) + '" class="sis-grafico__grade"/><text x="' + (esq - 8) + '" y="' + (y(tk) + 4) + '" class="sis-grafico__eixo" text-anchor="end">' + compacto(tk) + '</text>'; }).join('') +
      serie.map(function (x, i) {
        var cx = esq + banda * i + banda / 2, x0 = cx - larg / 2, y0 = y(x.valor), h = base - y0, r = Math.min(4, h);
        var dest = x.mes === destaque;
        var barra = h > 0 ? '<path class="sis-grafico__barra' + (dest ? ' sis-grafico__barra--destaque' : '') + '" d="M' + x0 + ' ' + base + 'V' + (y0 + r) + 'Q' + x0 + ' ' + y0 + ' ' + (x0 + r) + ' ' + y0 + 'H' + (x0 + larg - r) + 'Q' + (x0 + larg) + ' ' + y0 + ' ' + (x0 + larg) + ' ' + (y0 + r) + 'V' + base + 'Z"/>' : '';
        return barra + (dest && x.valor ? '<text x="' + cx + '" y="' + (y0 - 6) + '" text-anchor="middle" class="sis-grafico__valor">' + compacto(x.valor) + '</text>' : '') +
          '<text x="' + cx + '" y="' + (H - 8) + '" text-anchor="middle" class="sis-grafico__eixo' + (dest ? ' sis-grafico__eixo--forte' : '') + '">' + L.nomeMes(x.mes) + '</text>' +
          '<rect class="sis-grafico__alvo" x="' + (esq + banda * i) + '" y="' + top + '" width="' + banda + '" height="' + (base - top) + '" data-dica="' + esc(L.nomeMes(x.mes) + ': ' + R$(x.valor)) + '"/>';
      }).join('') + '<line x1="' + esq + '" x2="' + (W - dir) + '" y1="' + base + '" y2="' + base + '" class="sis-grafico__base"/></svg>';
    return '<div class="sis-grafico-caixa">' + svg + '<div class="sis-dica" id="sis-dica" hidden></div></div>';
  }
  function ligarRelatorios() {
    var sel = $('rel-mes');
    if (sel) sel.addEventListener('change', function (e) { mesRelatorio = e.target.value; render(); });
    var caixa = raiz.querySelector('.sis-grafico-caixa');
    if (!caixa) return;
    var dica = $('sis-dica');
    caixa.addEventListener('mousemove', function (e) {
      var alvo = e.target.closest('[data-dica]');
      if (!alvo) { dica.hidden = true; return; }
      var r = caixa.getBoundingClientRect();
      dica.textContent = alvo.getAttribute('data-dica');
      dica.hidden = false;
      dica.style.left = Math.min(r.width - 140, Math.max(0, e.clientX - r.left + 12)) + 'px';
      dica.style.top = Math.max(0, e.clientY - r.top - 36) + 'px';
    });
    caixa.addEventListener('mouseleave', function () { dica.hidden = true; });
  }

  /* =====================================================================
   * LEMBRETES
   * ===================================================================== */
  var TIPOS_LEM = [['atraso', 'Atrasados', 'erro'], ['devolucao', 'Devolvem hoje', 'magenta'], ['retirada', 'Retiram amanhã', 'info'], ['prova', 'Prova amanhã', 'info']];
  function htmlLembretes() {
    var lista = LOJA.lembretes();
    var html = '<p class="pn-dica">Mensagens do dia, montadas sozinhas a partir dos pedidos e das provas. Cada uma abre o WhatsApp já escrita; quando o ateliê ligar a API oficial do WhatsApp (Fase 2), estes mesmos textos saem sem clique.</p>';
    if (!lista.length) return html + '<div class="pn-vazio"><p>Nenhum lembrete para ' + esc(L.dataComDia(dia())) + '.</p></div>';
    TIPOS_LEM.forEach(function (t) {
      var doTipo = lista.filter(function (x) { return x.tipo === t[0]; });
      if (!doTipo.length) return;
      html += cartao(t[1] + ' <span class="pn-conta">' + doTipo.length + '</span>', '', '<ul class="sis-lembretes">' + doTipo.map(function (x) {
        return '<li><div class="sis-lembrete__quem"><strong>' + esc(x.nome) + '</strong> <span class="pn-cod">' + esc(x.ref) + '</span><div class="sis-mudo">' + esc(formatarFone(x.whatsapp)) + '</div></div>' +
          '<p class="sis-lembrete__texto">' + esc(x.texto) + '</p>' +
          '<div class="sis-acoes">' + (x.enviado ? '<span class="pn-status pn-status--ok">Enviado ' + hora(x.enviado.hora) + ' · ' + esc(x.enviado.quem) + '</span>' :
            '<a class="botao botao--destaque pn-botao" data-lembrete="' + esc(x.chave) + '" href="' + esc(L.linkWhatsApp(x.whatsapp, x.texto)) + '" target="_blank" rel="noopener">Enviar no WhatsApp</a>') + '</div></li>';
      }).join('') + '</ul>');
    });
    return html;
  }
  raiz.addEventListener('click', function (e) {
    var a = e.target.closest('[data-lembrete]');
    if (a) LOJA.marcarLembrete(a.dataset.lembrete);
  });

  /* =====================================================================
   * LISTA DE ESPERA
   * ===================================================================== */
  var STATUS_ESPERA = { aguardando: ['Aguardando', 'neutro'], avisado: ['Avisado', 'info'], atendido: ['Virou pedido', 'ok'], desistiu: ['Desistiu', 'neutro'], passou: ['Passou a data', 'neutro'] };
  function htmlEspera() {
    var lista = LOJA.espera();
    var ativos = lista.filter(function (w) { return w.status === 'aguardando' || w.status === 'avisado'; });
    var outros = lista.filter(function (w) { return ativos.indexOf(w) === -1; });
    var linhaW = function (w) {
      var f = LOJA.fantasiaDe(w.fantasia);
      var st = w.liberou && w.status === 'aguardando' ? ['Liberou!', 'ok'] : STATUS_ESPERA[w.status];
      var msg = 'Olá, ' + w.nome.split(' ')[0] + '! Aqui é do ' + C.nomeSite + '. Boa notícia: a fantasia ' + f.nome + ' tamanho ' + w.tamanho +
        ' ficou livre para a sua festa em ' + L.dataBR(w.dataFesta) + '. Quer reservar? O sinal garante a peça.';
      var acoes = (w.status === 'aguardando' || w.status === 'avisado') ?
        (w.liberou ? '<a class="botao botao--destaque pn-botao" data-espera-avisar="' + w.id + '" href="' + esc(L.linkWhatsApp(w.whatsapp, msg)) + '" target="_blank" rel="noopener">Avisar no WhatsApp</a>' : '') +
        botao('espera-status', w.id, 'Virou pedido', false, ' data-status="atendido"') + botao('espera-status', w.id, 'Desistiu', false, ' data-status="desistiu"') : '';
      return '<tr><td><strong>' + esc(w.nome) + '</strong><div class="sis-mudo">' + esc(formatarFone(w.whatsapp)) + '</div></td>' +
        '<td>' + esc(f.nome) + ' · ' + esc(w.tamanho) + '</td><td>' + esc(curta(w.dataFesta)) + '</td><td>' + esc(L.dataBR(w.criadoEm)) + '</td>' +
        '<td><span class="pn-status pn-status--' + st[1] + '">' + st[0] + '</span></td><td class="sis-acoes">' + acoes + '</td></tr>';
    };
    var tabela = function (l, vazio) {
      return l.length ? '<div class="sis-tabela-rolagem"><table class="sis-tabela"><thead><tr><th>Quem</th><th>Peça</th><th>Festa</th><th>Desde</th><th>Situação</th><th></th></tr></thead><tbody>' +
        l.map(linhaW).join('') + '</tbody></table></div>' : '<div class="pn-vazio"><p>' + vazio + '</p></div>';
    };
    return '<div class="sis-barra">' + botao('espera-nova', '', '+ Pôr na lista', true) + '</div>' +
      '<p class="pn-dica">Quem pediu uma peça esgotada na data (pelo site chega no WhatsApp como "Avise-me se liberar"). O sistema marca "Liberou!" sozinho quando a peça fica livre no período da festa: cancelamento, bloqueio liberado, outra peça devolvida.</p>' +
      cartao('Esperando', '', tabela(ativos.sort(function (a, b) { return (b.liberou ? 1 : 0) - (a.liberou ? 1 : 0); }), 'Ninguém na lista.')) +
      (outros.length ? cartao('Encerrados', '', tabela(outros, '')) : '');
  }
  raiz.addEventListener('click', function (e) {
    var a = e.target.closest('[data-espera-avisar]');
    if (a) LOJA.atualizarEspera(a.dataset.esperaAvisar, 'avisado');
  });
  function abrirNovaEspera() {
    var fantasia = '';
    abrirModal('Pôr na lista de espera',
      '<div class="pn-campos"><label>Nome <input id="we-nome"></label><label>WhatsApp com DDD <input id="we-whats" inputmode="tel" placeholder="(91) 98888-7777"></label></div>' +
      '<p class="pn-rotulo">Peça</p><input type="search" id="we-busca" class="pn-busca" placeholder="Fantasia (nome ou código)"><div id="we-res" class="pn-chips"></div>' +
      '<div class="pn-campos"><label>Tamanho <select id="we-tam"><option value="">Escolha a fantasia</option></select></label><label>Data da festa <input type="date" id="we-festa" min="' + dia() + '"></label></div>' +
      '<p class="pn-msg pn-msg--erro" id="we-erro" hidden></p>',
      '<button type="button" class="botao botao--leve" id="we-voltar">Voltar</button><button type="button" class="botao botao--destaque" id="we-ok">Pôr na lista</button>');
    $('we-busca').addEventListener('input', function (e) {
      var l = e.target.value.trim() ? L.filtrar(FANTASIAS, { texto: e.target.value }).slice(0, 8) : [];
      $('we-res').innerHTML = l.map(function (f) { return '<button type="button" class="pn-chip" aria-pressed="' + (f.id === fantasia) + '" data-we="' + f.id + '">' + esc(f.nome) + '</button>'; }).join('');
    });
    $('we-res').addEventListener('click', function (e) {
      var b = e.target.closest('[data-we]'); if (!b) return;
      fantasia = b.dataset.we;
      $('we-res').querySelectorAll('[data-we]').forEach(function (x) { x.setAttribute('aria-pressed', x.dataset.we === fantasia); });
      $('we-tam').innerHTML = L.ordenarTamanhos(Object.keys(LOJA.fantasiaDe(fantasia).tamanhos)).map(function (t) { return '<option>' + t + '</option>'; }).join('');
    });
    $('we-voltar').addEventListener('click', function () { modal.close(); });
    $('we-ok').addEventListener('click', function () {
      var r = LOJA.entrarEspera({ nome: $('we-nome').value, whatsapp: $('we-whats').value, fantasia: fantasia, tamanho: $('we-tam').value, dataFesta: $('we-festa').value });
      if (r.erro) { $('we-erro').textContent = r.erro; $('we-erro').hidden = false; return; }
      modal.close();
    });
  }

  /* =====================================================================
   * PROVAS
   * ===================================================================== */
  var STATUS_PROVA = { marcada: ['Marcada', 'info'], realizada: ['Realizada', 'ok'], faltou: ['Faltou', 'erro'], cancelada: ['Cancelada', 'neutro'] };
  function nomesFantasias(ids) { return ids.map(function (i) { var f = LOJA.fantasiaDe(i); return f ? f.nome : i; }).join(', '); }
  function linhaProva(x) {
    var st = STATUS_PROVA[x.status];
    var local = C.local || {};
    var lembrete = 'Olá, ' + x.nome.split(' ')[0] + '! Lembrando da sua prova no ' + C.nomeSite + ' em ' + L.dataComDia(x.dia) + ' às ' + x.hora.replace(':00', 'h').replace(':', 'h') +
      (x.fantasias.length ? '. Separamos: ' + nomesFantasias(x.fantasias) : '') + (local.endereco ? '. Endereço: ' + local.endereco : '') + '. Até lá!';
    return '<li class="sis-prova sis-prova--' + x.status + '"><span class="sis-prova__hora">' + x.hora + '</span>' +
      '<div class="sis-prova__info"><strong>' + esc(x.nome) + '</strong> <span class="pn-status pn-status--' + st[1] + '">' + st[0] + '</span>' +
        '<div class="sis-mudo">' + esc(formatarFone(x.whatsapp)) + (x.fantasias.length ? ' · ' + esc(nomesFantasias(x.fantasias)) : '') + (x.obs ? ' · ' + esc(x.obs) : '') + '</div></div>' +
      '<div class="sis-acoes">' + (x.status === 'marcada' ?
        '<a class="botao botao--leve pn-botao" href="' + esc(L.linkWhatsApp(x.whatsapp, lembrete)) + '" target="_blank" rel="noopener">Lembrar</a>' +
        '<button type="button" class="botao botao--destaque pn-botao" data-acao="prova-status" data-status="realizada" data-id="' + x.id + '">Realizada</button>' +
        '<button type="button" class="botao botao--leve pn-botao" data-acao="prova-status" data-status="faltou" data-id="' + x.id + '">Faltou</button>' +
        '<button type="button" class="botao botao--leve pn-botao" data-acao="prova-status" data-status="cancelada" data-id="' + x.id + '">Cancelar</button>' : '') + '</div></li>';
  }
  function htmlProvas() {
    var d = dia();
    var slots = LOJA.horariosDeProva(d);
    var doDia = LOJA.provas(d);
    var html = '<p class="pn-dica">Prova antes de alugar evita o "não serviu" na retirada. Cada prova dura ' + C.provas.duracaoMinutos + ' minutos; ' +
      C.provas.provadores + (C.provas.provadores === 1 ? ' pessoa prova' : ' pessoas provam') + ' por vez. Mude o dia no topo.</p>';
    if (!slots.length) html += '<div class="pn-vazio"><p>O ateliê não atende em ' + esc(L.dataComDia(d)) + '.</p></div>';
    else html += cartao('Horários de ' + esc(L.dataComDia(d)), '', '<ul class="sis-provas">' + slots.map(function (sl) {
      var aqui = doDia.filter(function (x) { return x.hora === sl.hora && x.status !== 'cancelada'; });
      return aqui.map(linhaProva).join('') + (sl.livre && d >= LOJA.dia() ? '<li class="sis-prova sis-prova--livre"><span class="sis-prova__hora">' + sl.hora + '</span><div class="sis-prova__info sis-mudo">livre</div>' +
        '<div class="sis-acoes"><button type="button" class="botao botao--leve pn-botao" data-acao="marcar-prova" data-hora="' + sl.hora + '">Marcar</button></div></li>' : '');
    }).join('') + '</ul>');
    var prox = LOJA.provas().filter(function (x) { return x.dia > d && x.dia <= L.somarDias(d, 7) && x.status === 'marcada'; });
    if (prox.length) html += cartao('Próximos 7 dias', '', '<ul class="sis-provas">' + prox.map(function (x) {
      return '<li class="sis-prova"><span class="sis-prova__hora">' + esc(curta(x.dia)) + '<br>' + x.hora + '</span><div class="sis-prova__info"><strong>' + esc(x.nome) + '</strong><div class="sis-mudo">' + esc(nomesFantasias(x.fantasias)) + '</div></div>' +
        '<div class="sis-acoes">' + botao('ir-dia', '', 'Ver o dia', false, ' data-dia="' + x.dia + '"') + '</div></li>';
    }).join('') + '</ul>');
    return html;
  }
  function abrirMarcarProva(hora) {
    var escolhidas = [], clienteId = '';
    abrirModal('Marcar prova · ' + esc(L.dataComDia(dia())) + ' às ' + hora,
      '<p class="pn-dica">Para a prova basta nome e WhatsApp. O cadastro completo (CPF e endereço) fica para o dia do aluguel.</p>' +
      '<div class="sis-linha-busca"><input type="search" id="mp-busca" class="pn-busca" placeholder="Já é cliente? Busque pelo nome ou WhatsApp"></div><div id="mp-res"></div>' +
      '<div class="pn-campos"><label>Nome <input id="mp-nome"></label><label>WhatsApp com DDD <input id="mp-whats" inputmode="tel" placeholder="(91) 98888-7777"></label></div>' +
      '<p class="pn-rotulo">O que vai provar</p><input type="search" id="mp-fant" class="pn-busca" placeholder="Fantasia (ex.: caipirinha, noiva, IN01)"><div id="mp-fres" class="pn-chips"></div><div id="mp-sel" class="pn-chips"></div>' +
      '<div class="pn-campos"><label>Observação <input id="mp-obs" placeholder="Ex.: 3 crianças da mesma turma, tamanhos 6 a 10"></label></div><p class="pn-msg pn-msg--erro" id="mp-erro" hidden></p>',
      '<button type="button" class="botao botao--leve" id="mp-voltar">Voltar</button><button type="button" class="botao botao--destaque" id="mp-ok">Marcar prova</button>');
    function pintarSel() {
      $('mp-sel').innerHTML = escolhidas.map(function (i) { return '<button type="button" class="pn-chip" aria-pressed="true" data-tirar="' + i + '">' + esc(LOJA.fantasiaDe(i).nome) + ' ×</button>'; }).join('');
    }
    $('mp-busca').addEventListener('input', function (e) {
      var t = L.normalizar(e.target.value), dg = e.target.value.replace(/\D/g, '');
      var r = t.length < 2 ? [] : LOJA.clientes().filter(function (x) { return !x.anonimizado && (L.normalizar(x.nome).indexOf(t) !== -1 || (dg.length >= 3 && x.whatsapp.indexOf(dg) !== -1)); }).slice(0, 5);
      $('mp-res').innerHTML = r.map(function (x) { return '<label class="sis-opcao"><input type="radio" name="mp-cli" value="' + x.id + '"> ' + esc(x.nome) + ' <small class="sis-mudo">' + esc(formatarFone(x.whatsapp)) + '</small></label>'; }).join('');
    });
    $('mp-res').addEventListener('change', function (e) {
      clienteId = e.target.value;
      var c = LOJA.clientePorId(clienteId);
      $('mp-nome').value = c.nome; $('mp-whats').value = formatarFone(c.whatsapp);
    });
    $('mp-fant').addEventListener('input', function (e) {
      var lista = e.target.value.trim() ? L.filtrar(FANTASIAS, { texto: e.target.value }).slice(0, 8) : [];
      $('mp-fres').innerHTML = lista.map(function (f) { return '<button type="button" class="pn-chip" data-pegar="' + f.id + '">+ ' + esc(f.nome) + '</button>'; }).join('');
    });
    $('mp-fres').addEventListener('click', function (e) { var b = e.target.closest('[data-pegar]'); if (b && escolhidas.indexOf(b.dataset.pegar) === -1) { escolhidas.push(b.dataset.pegar); pintarSel(); } });
    $('mp-sel').addEventListener('click', function (e) { var b = e.target.closest('[data-tirar]'); if (b) { escolhidas = escolhidas.filter(function (i) { return i !== b.dataset.tirar; }); pintarSel(); } });
    $('mp-voltar').addEventListener('click', function () { modal.close(); });
    $('mp-ok').addEventListener('click', function () {
      var c = clienteId && LOJA.clientePorId(clienteId);
      var r = LOJA.marcarProva({ clienteId: c && c.nome === $('mp-nome').value.trim() ? clienteId : null, nome: $('mp-nome').value, whatsapp: $('mp-whats').value,
        dia: dia(), hora: hora, fantasias: escolhidas, obs: $('mp-obs').value.trim() });
      if (r.erro) { $('mp-erro').textContent = r.erro; $('mp-erro').hidden = false; return; }
      modal.close();
    });
  }

  /* ---------- cadastro de fantasia (com fotos) ---------- */
  var MEDIDAS_PADRAO = {
    '2': [52, 50, 54, 92], '4': [56, 53, 58, 104], '6': [60, 55, 63, 116], '8': [66, 58, 68, 128], '10': [70, 61, 73, 140], '12': [76, 64, 80, 152], '14': [82, 67, 86, 164],
    PP: [80, 62, 88, 155], P: [86, 68, 94, 160], M: [92, 74, 100, 166], G: [100, 82, 108, 172], GG: [108, 90, 116, 176], XG: [118, 100, 124, 182]
  };
  function abrirCadastroFantasia(id) {
    var orig = id ? LOJA.fantasiaDe(id) : null;
    // rascunho: cópia editável; só vai para o acervo no Salvar
    var f = orig ? JSON.parse(JSON.stringify(orig)) : { __nova: true, id: '', nome: '', temas: ['junina'], genero: 'feminino', publico: 'adulto', preco: '', diaExtra: '', caucao: '', reposicao: '',
      cor: '#c2185b', descricao: '', tamanhos: {}, estoque: {}, inclui: [], kit: [], palavras: [], fotos: [], ativo: true };
    f.publico = f.publico || 'adulto';
    if (f.ativo === undefined) f.ativo = true;
    var linhasTam = L.ordenarTamanhos(Object.keys(f.tamanhos)).map(function (t) { return { t: t, m: f.tamanhos[t].slice(), q: f.estoque[t] }; });
    var kit = (f.kit || []).map(function (k) { return Object.assign({}, k); });
    var num = function (v) { var n = lerValor(v); return isNaN(n) ? '' : n; };

    function htmlFotosCad() {
      return f.fotos.map(function (src, i) {
        return '<figure class="cad-foto"><img src="' + esc(src) + '" alt="Foto ' + (i + 1) + '">' +
          '<figcaption>' + (i === 0 ? '<b>Capa</b>' : '<button type="button" class="sis-link" data-capa="' + i + '">Usar como capa</button>') +
          ' <button type="button" class="sis-link" data-tirar-foto="' + i + '">Tirar</button></figcaption></figure>';
      }).join('') + (f.fotos.length < 4 ? '<label class="cad-foto cad-foto--nova">+ Adicionar fotos<input type="file" accept="image/*" multiple id="cad-arquivos"></label>' +
        (SISTEMA ? '' : '<button type="button" class="sis-link cad-simular" id="cad-simular">simular uma foto</button>') : '');
    }
    function htmlTams() {
      var opcoes = (f.publico === 'infantil' ? L.TAMANHOS_INFANTIS : ['PP', 'P', 'M', 'G', 'GG', 'XG']);
      return '<table class="sis-tabela sis-tabela--compacta cad-tams"><thead><tr><th>Tamanho</th><th>Busto</th><th>Cintura</th><th>Quadril</th><th>Altura até</th><th>Peças</th><th></th></tr></thead><tbody>' +
        linhasTam.map(function (l, i) {
          return '<tr><td><select data-tam="t" data-i="' + i + '">' + opcoes.map(function (o) { return '<option' + (o === l.t ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select></td>' +
            [0, 1, 2, 3].map(function (k) { return '<td><input inputmode="numeric" data-tam="m' + k + '" data-i="' + i + '" value="' + (l.m[k] || '') + '"></td>'; }).join('') +
            '<td><input inputmode="numeric" data-tam="q" data-i="' + i + '" value="' + (l.q || '') + '"></td>' +
            '<td><button type="button" class="pn-icone" data-tirar-tam="' + i + '" aria-label="Tirar tamanho">×</button></td></tr>';
        }).join('') + '</tbody></table><button type="button" class="sis-link" id="cad-mais-tam">+ Tamanho</button>';
    }
    function htmlKit() {
      return (kit.length ? '<table class="sis-tabela sis-tabela--compacta cad-kit"><thead><tr><th>Complemento</th><th>Tipo</th><th>Preço (R$)</th><th>Unidades</th><th></th></tr></thead><tbody>' +
        kit.map(function (k, i) {
          return '<tr><td><input data-kit="nome" data-i="' + i + '" value="' + esc(k.nome) + '"></td>' +
            '<td><select data-kit="tipo" data-i="' + i + '"><option value="venda"' + (k.tipo === 'venda' ? ' selected' : '') + '>venda (fica com o cliente)</option><option value="aluguel"' + (k.tipo === 'aluguel' ? ' selected' : '') + '>aluguel (volta)</option></select></td>' +
            '<td><input inputmode="decimal" data-kit="preco" data-i="' + i + '" value="' + (k.preco ? campoValor(k.preco) : '') + '"></td>' +
            '<td>' + (k.tipo === 'aluguel' ? '<input inputmode="numeric" data-kit="estoque" data-i="' + i + '" value="' + (k.estoque || '') + '">' : '—') + '</td>' +
            '<td><button type="button" class="pn-icone" data-tirar-kit="' + i + '" aria-label="Tirar complemento">×</button></td></tr>';
        }).join('') + '</tbody></table>' : '<p class="pn-dica">Sem complementos.</p>') + '<button type="button" class="sis-link" id="cad-mais-kit">+ Complemento</button>';
    }
    abrirModal(orig ? 'Editar ' + esc(orig.nome) + ' · ' + orig.id : 'Cadastrar fantasia',
      '<h3>Fotos</h3><p class="pn-dica">Até 4 fotos reais, com a peça vestida ou no manequim; a primeira é a capa no site. Elas são reduzidas para carregar rápido no celular.</p>' +
      '<div class="cad-fotos" id="cad-fotos">' + htmlFotosCad() + '</div>' +
      '<h3>Dados</h3><div class="pn-campos">' +
        '<label>Nome (descritivo, sem marca) <input id="cad-nome" value="' + esc(f.nome) + '" placeholder="Ex.: Caipira de Chita Florida"></label>' +
        '<label>Código <input id="cad-id" value="' + esc(f.id) + '" ' + (orig ? 'disabled' : 'placeholder="automático"') + '></label></div>' +
      '<div class="pn-campos"><label>Para <select id="cad-genero">' + [['feminino', 'Feminino'], ['masculino', 'Masculino'], ['unissex', 'Unissex']].map(function (g) { return '<option value="' + g[0] + '"' + (g[0] === f.genero ? ' selected' : '') + '>' + g[1] + '</option>'; }).join('') + '</select></label>' +
        '<label>Idade <select id="cad-publico"' + (orig ? ' disabled' : '') + '><option value="adulto"' + (f.publico !== 'infantil' ? ' selected' : '') + '>Adulto (PP a XG)</option><option value="infantil"' + (f.publico === 'infantil' ? ' selected' : '') + '>Infantil (2 a 14)</option></select></label>' +
        '<label>Cor do cartão sem foto <input type="color" id="cad-cor" value="' + esc(f.cor || '#c2185b') + '"></label></div>' +
      '<p class="pn-rotulo">Temas</p><div class="pn-chips" id="cad-temas">' + window.TEMAS.map(function (t) { return '<button type="button" class="pn-chip" aria-pressed="' + (f.temas.indexOf(t.id) !== -1) + '" data-tema="' + t.id + '">' + esc(t.nome) + '</button>'; }).join('') + '</div>' +
      '<label class="pn-bloco">Descrição <textarea id="cad-desc" rows="2" placeholder="Tecido, modelo, o que chama atenção">' + esc(f.descricao) + '</textarea></label>' +
      '<div class="pn-campos"><label>Vem com (separe por vírgula) <input id="cad-inclui" value="' + esc(f.inclui.join(', ')) + '" placeholder="Vestido, Chapéu, Fita"></label>' +
        '<label>Palavras para a busca <input id="cad-palavras" value="' + esc((f.palavras || []).join(', ')) + '" placeholder="quadrilha, são joão, arraiá"></label></div>' +
      '<h3>Preços</h3><div class="pn-campos">' +
        '<label>Aluguel 3 dias (R$) <input id="cad-preco" inputmode="decimal" value="' + (f.preco ? campoValor(f.preco) : '') + '"></label>' +
        '<label>Dia extra (R$) <input id="cad-extra" inputmode="decimal" value="' + (f.diaExtra ? campoValor(f.diaExtra) : '') + '"></label>' +
        '<label>Caução (R$) <input id="cad-caucao" inputmode="decimal" value="' + (f.caucao !== '' ? campoValor(f.caucao) : '') + '"></label>' +
        '<label>Reposição (R$) <input id="cad-repos" inputmode="decimal" value="' + (f.reposicao ? campoValor(f.reposicao) : '') + '"></label></div>' +
      '<h3>Tamanhos, medidas (cm) e estoque</h3><p class="pn-dica">Cada peça física ganha uma etiqueta (ex.: ' + esc((f.id || 'JN07') + '-M-1') + '). Diminuir a quantidade tira as últimas etiquetas.</p><div id="cad-tams">' + htmlTams() + '</div>' +
      '<h3>Complementos</h3><div id="cad-kit">' + htmlKit() + '</div>' +
      '<label class="pn-aceite"><input type="checkbox" id="cad-ativo"' + (f.ativo !== false ? ' checked' : '') + '> Aparece no site e no balcão (desmarque para tirar da vitrine sem apagar o histórico)</label>' +
      '<ul class="pn-erros" id="cad-erros" hidden></ul>',
      '<button type="button" class="botao botao--leve" id="cad-voltar">Voltar</button><button type="button" class="botao botao--destaque" id="cad-ok">' + (orig ? 'Salvar alterações' : 'Cadastrar') + '</button>');
    modal.classList.add('pn-modal--contrato');

    function pintarFotos() { $('cad-fotos').innerHTML = htmlFotosCad(); ligarArquivos(); }
    function ligarArquivos() {
      var inp = $('cad-arquivos');
      if (inp) inp.addEventListener('change', function () {
        Array.prototype.slice.call(inp.files, 0, 4 - f.fotos.length).forEach(function (arq) {
          var r = new FileReader();
          r.onload = function () { reduzir(r.result, function (u) { if (f.fotos.length < 4) { f.fotos.push(u); pintarFotos(); } }, 720, 0.78); };
          r.readAsDataURL(arq);
        });
      });
      var sim = $('cad-simular');
      if (sim) sim.addEventListener('click', function () {
        var cv = document.createElement('canvas'); cv.width = 480; cv.height = 600;
        var g = cv.getContext('2d'); g.fillStyle = $('cad-cor').value; g.fillRect(0, 0, 480, 600);
        g.fillStyle = 'rgba(255,255,255,.85)'; g.font = 'bold 34px sans-serif'; g.fillText($('cad-nome').value || 'Fantasia', 24, 70);
        g.font = '22px sans-serif'; g.fillText('foto simulada ' + (f.fotos.length + 1), 24, 570);
        f.fotos.push(cv.toDataURL('image/jpeg', 0.7)); pintarFotos();
      });
    }
    $('cad-fotos').addEventListener('click', function (e) {
      var c = e.target.closest('[data-capa]'), t = e.target.closest('[data-tirar-foto]');
      if (c) { var i = Number(c.dataset.capa); f.fotos.unshift(f.fotos.splice(i, 1)[0]); pintarFotos(); }
      if (t) { f.fotos.splice(Number(t.dataset.tirarFoto), 1); pintarFotos(); }
    });
    ligarArquivos();
    $('cad-temas').addEventListener('click', function (e) {
      var b = e.target.closest('[data-tema]'); if (!b) return;
      var on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', on);
      f.temas = on ? f.temas.concat([b.dataset.tema]) : f.temas.filter(function (t) { return t !== b.dataset.tema; });
    });
    $('cad-publico').addEventListener('change', function (e) { f.publico = e.target.value; linhasTam = []; $('cad-tams').innerHTML = htmlTams(); });
    var area = modal;
    area.addEventListener('input', function (e) {
      var d = e.target.dataset;
      if (d.tam) { var l = linhasTam[Number(d.i)]; if (d.tam === 'q') l.q = Number(e.target.value) || ''; else if (d.tam !== 't') l.m[Number(d.tam.slice(1))] = Number(e.target.value) || ''; }
      if (d.kit) { var k = kit[Number(d.i)]; if (d.kit === 'nome') k.nome = e.target.value; if (d.kit === 'preco') k.preco = num(e.target.value); if (d.kit === 'estoque') k.estoque = Number(e.target.value) || ''; }
    });
    area.addEventListener('change', function (e) {
      var d = e.target.dataset;
      if (d.tam === 't') { var l = linhasTam[Number(d.i)]; l.t = e.target.value; if (!l.m.some(Boolean)) l.m = (MEDIDAS_PADRAO[l.t] || []).slice(); $('cad-tams').innerHTML = htmlTams(); }
      if (d.kit === 'tipo') { kit[Number(d.i)].tipo = e.target.value; $('cad-kit').innerHTML = htmlKit(); }
    });
    area.addEventListener('click', function (e) {
      var t = e.target;
      if (t.id === 'cad-mais-tam') {
        var usados = linhasTam.map(function (l) { return l.t; });
        var livre = (f.publico === 'infantil' ? L.TAMANHOS_INFANTIS : ['PP', 'P', 'M', 'G', 'GG', 'XG']).find(function (o) { return usados.indexOf(o) === -1; });
        if (livre) { linhasTam.push({ t: livre, m: (MEDIDAS_PADRAO[livre] || []).slice(), q: 1 }); $('cad-tams').innerHTML = htmlTams(); }
      }
      if (t.dataset && t.dataset.tirarTam !== undefined) { linhasTam.splice(Number(t.dataset.tirarTam), 1); $('cad-tams').innerHTML = htmlTams(); }
      if (t.id === 'cad-mais-kit') { kit.push({ id: '', nome: '', tipo: 'venda', preco: '' }); $('cad-kit').innerHTML = htmlKit(); }
      if (t.dataset && t.dataset.tirarKit !== undefined) { kit.splice(Number(t.dataset.tirarKit), 1); $('cad-kit').innerHTML = htmlKit(); }
    });
    $('cad-voltar').addEventListener('click', function () { modal.close(); });
    $('cad-ok').addEventListener('click', function () {
      var lista = function (v) { return v.split(',').map(function (x) { return x.trim(); }).filter(Boolean); };
      f.nome = $('cad-nome').value.trim(); f.genero = $('cad-genero').value; f.cor = $('cad-cor').value;
      f.descricao = $('cad-desc').value.trim(); f.inclui = lista($('cad-inclui').value); f.palavras = lista($('cad-palavras').value);
      f.preco = num($('cad-preco').value); f.diaExtra = num($('cad-extra').value); f.caucao = num($('cad-caucao').value); f.reposicao = num($('cad-repos').value);
      f.ativo = $('cad-ativo').checked;
      f.tamanhos = {}; f.estoque = {};
      linhasTam.forEach(function (l) { f.tamanhos[l.t] = l.m.map(Number); f.estoque[l.t] = Number(l.q); });
      f.kit = kit.map(function (k) {
        var x = { id: k.id || L.normalizar(k.nome).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item', nome: (k.nome || '').trim(), tipo: k.tipo, preco: Number(k.preco) };
        if (k.tipo === 'aluguel') x.estoque = Number(k.estoque);
        return x;
      });
      if (!orig) { f.id = $('cad-id').value.trim().toUpperCase() || L.proximoCodigo(FANTASIAS, f); }
      var r = LOJA.salvarFantasia(f);
      if (r.erros) {
        $('cad-erros').innerHTML = r.erros.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('');
        $('cad-erros').hidden = false; $('cad-erros').scrollIntoView({ block: 'center' }); return;
      }
      modal.close();
    });
  }

  function abrirExportarAcervo() {
    var js = L.gerarDadosJs(window.TEMAS, FANTASIAS);
    var fotos = [];
    FANTASIAS.forEach(function (f) { (f.fotos || []).forEach(function (src, i) { if (/^data:/.test(src)) fotos.push('fotos/' + f.id + '-' + (i + 1) + '.jpg (' + f.nome + ')'); }); });
    abrirModal('Exportar para o site',
      '<p>O site publicado lê o acervo do arquivo <strong>dados.js</strong>. Copie o texto abaixo e cole no lugar do conteúdo de <code>dados.js</code>.</p>' +
      (fotos.length ? '<p class="pn-msg">Salve estas fotos na pasta <code>fotos/</code> do site, com estes nomes (use os arquivos originais do celular):</p><ul class="sis-lista">' + fotos.map(function (x) { return '<li class="pn-cod">' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
      '<p class="pn-dica">Depois, rode <code>node simulacao/gerar_agenda.js</code> e <code>node conferir_landing.js</code>: a suíte confere o acervo novo.</p>' +
      '<textarea class="sis-json" id="exp-js" readonly rows="14">' + esc(js) + '</textarea>',
      '<button type="button" class="botao botao--leve" id="exp-fechar">Fechar</button><button type="button" class="botao botao--destaque" id="exp-copiar">Copiar</button>');
    $('exp-fechar').addEventListener('click', function () { modal.close(); });
    $('exp-copiar').addEventListener('click', function () {
      var ta = $('exp-js'), b = this;
      try { navigator.clipboard.writeText(ta.value).then(function () { b.textContent = 'Copiado'; }, function () { ta.select(); b.textContent = 'Selecionado: use Ctrl+C'; }); }
      catch (x) { ta.select(); b.textContent = 'Selecionado: use Ctrl+C'; }
    });
  }

  /* =====================================================================
   * CAIXA
   * ===================================================================== */
  function htmlCaixa() {
    var cx = LOJA.caixaAberto();
    var hist = LOJA.caixas().filter(function (x) { return x.fechadoEm; }).reverse();
    var histHtml = hist.length ? cartao('Caixas fechados', '', '<div class="sis-tabela-rolagem"><table class="sis-tabela"><thead><tr><th>Caixa</th><th>Aberto</th><th>Fechado</th><th class="sis-num">Diferença</th></tr></thead><tbody>' +
      hist.map(function (h) {
        var dif = h.conferencia.diferenca;
        return '<tr><td class="pn-cod">' + h.id + '</td><td>' + esc(L.dataBR(h.abertoEm.dia)) + ' ' + hora(h.abertoEm.hora) + ' · ' + esc(h.abertoEm.quem) + '</td><td>' + esc(L.dataBR(h.fechadoEm.dia)) + ' ' + hora(h.fechadoEm.hora) + ' · ' + esc(h.fechadoEm.quem) + '</td>' +
          '<td class="sis-num ' + (dif ? 'pn-saida' : 'pn-entrada') + '">' + (dif ? R$(dif) : 'conferiu') + '</td></tr>';
      }).join('') + '</tbody></table></div>') : '';
    if (!cx) {
      return cartao('Caixa fechado', 'Conte o dinheiro da gaveta e abra o caixa com esse valor de troco. Sem caixa aberto, o sistema não recebe pagamentos.',
        '<div class="pn-campos"><label>Fundo de troco (R$) <input id="cx-fundo-pg" inputmode="decimal" value="100,00"></label><label>Atendente <input value="' + esc(LOJA.operador()) + '" disabled></label></div>' +
        '<button type="button" class="botao botao--destaque" id="cx-abrir-pg">Abrir caixa</button>') + histHtml;
    }
    var e = L.esperadoCaixa(cx);
    var ent = {}, sai = {};
    Object.keys(FORMAS).forEach(function (f) { ent[f] = 0; sai[f] = 0; });
    cx.movimentos.forEach(function (m) {
      var f = m.tipo === 'sangria' || m.tipo === 'suprimento' ? 'dinheiro' : m.forma;
      if (m.tipo === 'entrada' || m.tipo === 'suprimento') ent[f] += Math.round(m.valor * 100); else sai[f] += Math.round(m.valor * 100);
    });
    var taxas = 0, totEnt = 0;
    cx.movimentos.filter(function (m) { return m.tipo === 'entrada' && m.forma !== 'vale'; }).forEach(function (m) {
      taxas += Math.round(L.taxaEstimada(m.valor, m.forma, m.parcelas || 1, PAG.taxas).taxa * 100);
      totEnt += Math.round(m.valor * 100);
    });
    return '<div class="pn-resumo">' + tile('Fundo de troco', R$(cx.fundo)) + tile('Entradas', R$(totEnt / 100)) +
      tile('Dinheiro na gaveta', R$(e.dinheiro), '', 'esperado agora') + tile('Taxas estimadas', R$(taxas / 100), '', 'cartão (taxas de exemplo)') + '</div>' +
      cartao('Caixa ' + cx.id + ' aberto', 'Aberto em ' + esc(L.dataBR(cx.abertoEm.dia)) + ' às ' + hora(cx.abertoEm.hora) + ' por ' + esc(cx.abertoEm.quem) + '.',
        '<div class="sis-tabela-rolagem"><table class="sis-tabela"><thead><tr><th>Forma</th><th class="sis-num">Entradas</th><th class="sis-num">Saídas</th><th class="sis-num">Saldo esperado</th></tr></thead><tbody>' +
        Object.keys(FORMAS).map(function (f) {
          return '<tr><td>' + FORMAS[f].nome + (f === 'vale' ? ' <small class="sis-mudo">(não é dinheiro)</small>' : '') + '</td><td class="sis-num">' + R$(ent[f] / 100) + '</td><td class="sis-num">' + R$(sai[f] / 100) + '</td><td class="sis-num"><strong>' + R$(e[f]) + '</strong></td></tr>';
        }).join('') + '</tbody></table></div>',
        '<div class="sis-botoes">' + (LOJA.caixaDeOutroDia() ? '<span class="pn-msg pn-msg--erro">Caixa de outro dia: só falta fechar.</span>' : pode('sangria') ? '<button type="button" class="botao botao--leve pn-botao" id="cx-sup">Suprimento</button><button type="button" class="botao botao--leve pn-botao" id="cx-san">Sangria</button>' : '<span class="sis-mudo">Sangria e suprimento: só a dona</span>') +
        '<button type="button" class="botao botao--destaque pn-botao" id="cx-fechar">Fechar caixa</button></div>') +
      cartao('Lançamentos', '', cx.movimentos.length ? '<div class="sis-tabela-rolagem"><table class="sis-tabela"><thead><tr><th>Hora</th><th>O quê</th><th>Forma</th><th>Atendente</th><th class="sis-num">Valor</th></tr></thead><tbody>' +
        cx.movimentos.slice().reverse().map(function (m) {
          var mais = m.tipo === 'entrada' || m.tipo === 'suprimento';
          var oque = m.tipo === 'sangria' ? 'Sangria' + (m.motivo ? ': ' + m.motivo : '') : m.tipo === 'suprimento' ? 'Suprimento' + (m.motivo ? ': ' + m.motivo : '') : m.motivo;
          return '<tr><td>' + hora(m.hora) + '</td><td>' + (m.ref ? '<button type="button" class="sis-link" data-acao="detalhe" data-id="' + m.ref + '">' + esc(oque) + '</button>' : esc(oque)) + '</td>' +
            '<td>' + (FORMAS[m.forma] ? FORMAS[m.forma].nome : 'Dinheiro') + '</td><td>' + esc(m.quem) + '</td><td class="sis-num ' + (mais ? 'pn-entrada' : 'pn-saida') + '">' + (mais ? '+ ' : '− ') + R$(m.valor) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="pn-vazio"><p>Nenhum lançamento ainda.</p></div>') + histHtml;
  }
  function ligarCaixa() {
    var ab = $('cx-abrir-pg');
    if (ab) ab.addEventListener('click', function () { var v = lerValor($('cx-fundo-pg').value); if (v >= 0) LOJA.abrirCaixa(v); });
    var sup = $('cx-sup'), san = $('cx-san'), fe = $('cx-fechar');
    if (sup) sup.addEventListener('click', function () { movCaixa('suprimento'); });
    if (san) san.addEventListener('click', function () { movCaixa('sangria'); });
    if (fe) fe.addEventListener('click', fecharCaixa);
  }
  function movCaixa(tipo) {
    abrirModal(tipo === 'sangria' ? 'Sangria (tirar dinheiro da gaveta)' : 'Suprimento (pôr dinheiro na gaveta)',
      '<div class="pn-campos"><label>Valor (R$) <input id="mv-valor" inputmode="decimal"></label><label>Motivo <input id="mv-motivo" placeholder="' + (tipo === 'sangria' ? 'Ex.: depósito no banco' : 'Ex.: reforço de troco') + '"></label></div><p class="pn-msg pn-msg--erro" id="mv-erro" hidden></p>',
      '<button type="button" class="botao botao--leve" id="mv-voltar">Voltar</button><button type="button" class="botao botao--destaque" id="mv-ok">Registrar</button>');
    $('mv-voltar').addEventListener('click', function () { modal.close(); });
    $('mv-ok').addEventListener('click', function () {
      var v = lerValor($('mv-valor').value), mo = $('mv-motivo').value.trim();
      var e = L.esperadoCaixa(LOJA.caixaAberto());
      var erro = !(v > 0) ? 'Valor maior que zero.' : !mo ? 'Diga o motivo (fica no caixa).' : tipo === 'sangria' && v > e.dinheiro ? 'A gaveta só tem ' + R$(e.dinheiro) + '.' : '';
      if (erro) { $('mv-erro').textContent = erro; $('mv-erro').hidden = false; return; }
      LOJA[tipo](v, mo); modal.close();
    });
  }
  function fecharCaixa() {
    var formas = ['dinheiro', 'pix', 'debito', 'credito'];
    abrirModal('Fechar caixa · conferência cega',
      '<p>Conte o que tem, sem olhar o sistema: dinheiro na gaveta, Pix no extrato do banco e cartões no relatório da maquininha. O sistema só mostra o esperado depois.</p>' +
      '<div class="pn-campos">' + formas.map(function (f) { return '<label>' + FORMAS[f].nome + ' (R$) <input id="fc-' + f + '" inputmode="decimal" placeholder="0,00"></label>'; }).join('') + '</div><p class="pn-msg pn-msg--erro" id="fc-erro" hidden></p>',
      '<button type="button" class="botao botao--leve" id="fc-voltar">Voltar</button><button type="button" class="botao botao--destaque" id="fc-ok">Conferir e fechar</button>');
    $('fc-voltar').addEventListener('click', function () { modal.close(); });
    $('fc-ok').addEventListener('click', function () {
      var contado = {}, ruim = false;
      formas.forEach(function (f) { var v = $('fc-' + f).value.trim(); var n = v === '' ? 0 : lerValor(v); if (!(n >= 0)) ruim = true; contado[f] = n; });
      if (ruim) { $('fc-erro').textContent = 'Valores em reais, por exemplo 150,00.'; $('fc-erro').hidden = false; return; }
      var cx = LOJA.fecharCaixa(contado);
      var c = cx.conferencia;
      abrirModal('Caixa ' + cx.id + ' fechado',
        '<p class="pn-msg ' + (c.confere ? 'pn-msg--ok">Tudo conferiu.' : 'pn-msg--erro">Diferença de ' + R$(c.diferenca) + '. Fica registrada no histórico.') + '</p>' +
        '<div class="sis-tabela-rolagem"><table class="sis-tabela"><thead><tr><th>Forma</th><th class="sis-num">Esperado</th><th class="sis-num">Contado</th><th class="sis-num">Diferença</th></tr></thead><tbody>' +
        c.linhas.map(function (l) { return '<tr><td>' + FORMAS[l.forma].nome + '</td><td class="sis-num">' + R$(l.esperado) + '</td><td class="sis-num">' + R$(l.contado) + '</td><td class="sis-num ' + (l.diferenca ? 'pn-saida' : '') + '">' + R$(l.diferenca) + '</td></tr>'; }).join('') +
        '</tbody></table></div>', '<button type="button" class="botao botao--destaque" id="fc-fim">Fechar</button>');
      $('fc-fim').addEventListener('click', function () { modal.close(); });
    });
  }

  /* =====================================================================
   * CONFIGURAÇÕES (dona): dados da loja; no sistema, equipe e cópia de segurança
   * ===================================================================== */
  var CAMPOS_CONFIG = [
    ['whatsapp', 'WhatsApp (com DDD)', 'Ex.: (91) 98888-7777', function () { return C.whatsappCentral; }],
    ['endereco', 'Endereço', 'Rua, número, bairro', function () { return C.local.endereco; }],
    ['cidade', 'Cidade', 'Ex.: Belém', function () { return C.local.cidade || (C.cidade === 'sua cidade' ? '' : C.cidade); }],
    ['uf', 'UF', 'PA', function () { return C.local.uf; }],
    ['referencia', 'Ponto de referência', 'Ex.: em frente à praça', function () { return C.local.referencia; }],
    ['instagram', 'Instagram', '@cantinhodaday', function () { return C.instagram; }],
    ['chavePix', 'Chave Pix', 'CNPJ, e-mail, telefone ou aleatória', function () { return PAG.chavePix; }],
    ['documento', 'CNPJ ou CPF (vai no contrato)', '', function () { return C.contrato.documento; }],
    ['enderecoContrato', 'Endereço no contrato', 'Se for diferente do endereço da loja', function () { return C.contrato.endereco; }]
  ];
  function htmlConfig() {
    var html = cartao('Dados da loja', 'Aparecem no site, nas mensagens de WhatsApp, no recibo e no contrato.' + (SISTEMA ? ' O site público é atualizado ao salvar.' : ''),
      '<div class="pn-campos pn-campos--config">' + CAMPOS_CONFIG.map(function (c) {
        var v = c[3](); v = v == null ? '' : String(v);
        return '<label>' + c[1] + ' <input data-cfg="' + c[0] + '" value="' + esc(c[0] === 'whatsapp' ? formatarFone(v) : v) + '" placeholder="' + esc(c[2]) + '"></label>';
      }).join('') + '</div><p class="pn-msg" id="cfg-msg" hidden></p>' +
      '<div class="sis-barra"><button type="button" class="botao botao--destaque pn-botao" id="cfg-salvar">Salvar dados da loja</button></div>');
    if (SISTEMA) {
      html += cartao('Equipe', 'Cada pessoa entra com o próprio usuário; tudo o que ela faz fica registrado com o nome dela.', '<div id="cfg-equipe"><p class="pn-dica">Carregando…</p></div>',
        '<button type="button" class="botao botao--leve pn-botao" id="cfg-nova-pessoa">+ Pessoa</button>');
      html += cartao('Cópia de segurança', 'Baixe uma cópia de tudo (pedidos, clientes, caixa, acervo) e guarde fora do servidor, pelo menos uma vez por semana. O servidor também guarda sozinho uma cópia por dia dos últimos 30 dias.',
        '<div class="sis-barra"><a class="botao botao--leve pn-botao" href="' + esc(ARM.urlBackup || '#') + '" download>Baixar cópia de segurança</a>' +
        '<label class="botao botao--leve pn-botao">Restaurar uma cópia<input type="file" accept=".json,application/json" id="cfg-restaurar" hidden></label></div>' +
        '<p class="pn-dica">A cópia tem dados pessoais dos clientes: guarde num lugar com senha. As fotos não vão no arquivo (ficam no servidor, que a Hostinger também copia).</p>' +
        '<p class="pn-msg pn-msg--erro" id="cfg-rest-erro" hidden></p>');
    }
    return html;
  }
  function ligarConfig() {
    var bs = $('cfg-salvar');
    if (!bs) return;
    bs.addEventListener('click', function () {
      var a = {};
      raiz.querySelectorAll('[data-cfg]').forEach(function (i) { a[i.dataset.cfg] = i.value; });
      var r = LOJA.salvarConfigLoja(a);
      var m = $('cfg-msg');
      if (r && r.erro) { m.textContent = r.erro; m.className = 'pn-msg pn-msg--erro'; m.hidden = false; return; }
      render();
      m = $('cfg-msg'); m.textContent = 'Dados salvos.'; m.className = 'pn-msg pn-msg--ok'; m.hidden = false;
    });
    if (!SISTEMA) return;
    pintarEquipe();
    $('cfg-nova-pessoa').addEventListener('click', function () { abrirPessoa(null); });
    $('cfg-restaurar').addEventListener('change', function (e) {
      var arq = e.target.files && e.target.files[0];
      if (!arq) return;
      if (!window.confirm('Restaurar a cópia "' + arq.name + '"? Tudo o que foi feito depois dela some (o estado de agora fica guardado nas cópias do servidor).')) { e.target.value = ''; return; }
      arq.text().then(function (t) { return ARM.restaurar(t); }).then(function () { location.reload(); },
        function (x) { var m = $('cfg-rest-erro'); m.textContent = x.message; m.hidden = false; });
    });
  }
  function pintarEquipe() {
    ARM.equipe_listar().then(function (lista) {
      var box = $('cfg-equipe');
      if (!box) return;
      box.innerHTML = '<div class="sis-tabela-rolagem"><table class="sis-tabela sis-tabela--compacta"><thead><tr><th>Nome</th><th>Usuário</th><th>Papel</th><th>Situação</th><th></th></tr></thead><tbody>' +
        lista.map(function (u) {
          return '<tr><td>' + esc(u.nome) + '</td><td class="pn-cod">' + esc(u.usuario) + '</td><td>' + (u.papel === 'dona' ? 'dona' : 'atendente') + '</td>' +
            '<td>' + (u.ativo ? '<span class="pn-status pn-status--ok">Ativo</span>' : '<span class="pn-status pn-status--neutro">Sem acesso</span>') + '</td>' +
            '<td class="sis-acoes"><button type="button" class="botao botao--leve pn-botao" data-pessoa="' + u.id + '">Editar</button></td></tr>';
        }).join('') + '</tbody></table></div>';
      box.querySelectorAll('[data-pessoa]').forEach(function (b) {
        b.addEventListener('click', function () { abrirPessoa(lista.find(function (u) { return String(u.id) === b.dataset.pessoa; })); });
      });
    }, function (e) { var box = $('cfg-equipe'); if (box) box.innerHTML = '<p class="pn-msg pn-msg--erro">' + esc(e.message) + '</p>'; });
  }
  function abrirPessoa(u) {
    abrirModal(u ? 'Editar ' + esc(u.nome) : 'Nova pessoa na equipe',
      '<div class="pn-campos"><label>Nome <input id="eq-nome" value="' + esc(u ? u.nome : '') + '"></label>' +
      '<label>Usuário (para entrar) <input id="eq-usuario" autocapitalize="none" value="' + esc(u ? u.usuario : '') + '"' + (u ? ' disabled' : '') + '></label>' +
      '<label>Papel <select id="eq-papel"><option value="atendente">Atendente</option><option value="dona"' + (u && u.papel === 'dona' ? ' selected' : '') + '>Dona (tudo)</option></select></label></div>' +
      '<label class="pn-bloco">' + (u ? 'Nova senha (deixe vazio para manter)' : 'Senha inicial') + ' <input id="eq-senha" type="password" autocomplete="new-password"></label>' +
      '<p class="pn-dica">Senha com pelo menos 8 caracteres. Passe para a pessoa pessoalmente, não por mensagem.</p>' +
      (u ? '<label class="pn-aceite"><input type="checkbox" id="eq-ativo"' + (u.ativo ? ' checked' : '') + '> Pode entrar no sistema</label>' : '') +
      '<p class="pn-msg pn-msg--erro" id="eq-erro" hidden></p>',
      '<button type="button" class="botao botao--leve" id="eq-voltar">Voltar</button><button type="button" class="botao botao--destaque" id="eq-ok">Salvar</button>');
    $('eq-voltar').addEventListener('click', function () { modal.close(); });
    $('eq-ok').addEventListener('click', function () {
      var d = { id: u ? u.id : null, nome: $('eq-nome').value.trim(), usuario: $('eq-usuario').value.trim(), papel: $('eq-papel').value, senha: $('eq-senha').value, ativo: u ? $('eq-ativo').checked : true };
      ARM.equipe_salvar(d).then(function () { modal.close(); pintarEquipe(); },
        function (e) { $('eq-erro').textContent = e.message; $('eq-erro').hidden = false; });
    });
  }
  function abrirTrocarSenha() {
    abrirModal('Trocar minha senha',
      '<label class="pn-bloco">Senha atual <input id="ts-atual" type="password" autocomplete="current-password"></label>' +
      '<label class="pn-bloco">Nova senha (8 caracteres ou mais) <input id="ts-nova" type="password" autocomplete="new-password"></label>' +
      '<label class="pn-bloco">Repita a nova senha <input id="ts-nova2" type="password" autocomplete="new-password"></label><p class="pn-msg pn-msg--erro" id="ts-erro" hidden></p>',
      '<button type="button" class="botao botao--leve" id="ts-voltar">Voltar</button><button type="button" class="botao botao--destaque" id="ts-ok">Trocar</button>');
    $('ts-voltar').addEventListener('click', function () { modal.close(); });
    $('ts-ok').addEventListener('click', function () {
      var erro = function (t) { $('ts-erro').textContent = t; $('ts-erro').hidden = false; };
      if ($('ts-nova').value !== $('ts-nova2').value) return erro('As duas novas senhas não são iguais.');
      ARM.trocarSenha($('ts-atual').value, $('ts-nova').value).then(function () { modal.close(); }, function (e) { erro(e.message); });
    });
  }

  /* =====================================================================
   * PRIVACIDADE (LGPD)
   * ===================================================================== */
  function htmlPrivacidade() {
    var sols = LOJA.solicitacoes().slice().reverse();
    var fotos = LOJA.fotosVencidas();
    var vencidos = LOJA.clientes().filter(function (c) {
      if (c.anonimizado) return false;
      var ps = LOJA.pedidosDoCliente(c.id);
      return ps.some(function (p) { return p.status === 'concluida'; }) && LOJA.situacaoEliminacao(c.id).pode;
    });
    var ROPA = [
      ['Nome, CPF, RG (opcional)', 'Identificar quem leva a peça; contrato', 'Execução de contrato (art. 7º, V)', C.lgpd.retencaoCadastroAnos + ' anos após a última locação'],
      ['WhatsApp', 'Avisos de retirada, devolução e atraso', 'Execução de contrato (art. 7º, V)', 'Idem'],
      ['Endereço', 'Cobrança se a peça não voltar', 'Execução de contrato (art. 7º, V)', 'Idem'],
      ['Fotos da vistoria', 'Provar o estado da peça na entrega e na volta', 'Execução de contrato e defesa (art. 7º, V e VI)', C.lgpd.retencaoFotosMeses + ' meses após a devolução'],
      ['Pagamentos', 'Caixa, nota fiscal, contabilidade', 'Obrigação legal (art. 7º, II)', 'Prazo fiscal'],
      ['WhatsApp para novidades', 'Promoções e lançamentos', 'Consentimento (art. 7º, I), à parte e revogável', 'Até o cliente desistir'],
      ['Medidas (opcional)', 'Sugerir o tamanho', 'A pedido do cliente (art. 7º, V)', 'Com o cadastro']
    ];
    return cartao('O que o ateliê guarda e por quê', 'Registro simplificado das operações de tratamento, como a ANPD permite a agentes de pequeno porte (Resolução CD/ANPD nº 2/2022). Nada além disso é pedido ao cliente.',
        '<div class="sis-tabela-rolagem"><table class="sis-tabela"><thead><tr><th>Dado</th><th>Para quê</th><th>Base legal (LGPD)</th><th>Por quanto tempo</th></tr></thead><tbody>' +
        ROPA.map(function (r) { return '<tr><td>' + r.map(esc).join('</td><td>') + '</td></tr>'; }).join('') + '</tbody></table></div>') +
      cartao('Pedidos dos clientes sobre os próprios dados', 'Ver, corrigir, apagar, saber com quem compartilha, revogar consentimento. Prazo de resposta: ' + C.lgpd.prazoRespostaDias + ' dias. Registre na ficha do cliente.',
        sols.length ? '<div class="sis-tabela-rolagem"><table class="sis-tabela"><thead><tr><th>Pedido</th><th>Cliente</th><th>O quê</th><th>Aberto</th><th>Prazo</th><th>Situação</th><th></th></tr></thead><tbody>' + sols.map(function (s) {
          var c = LOJA.clientePorId(s.clienteId);
          var vencido = s.status === 'aberta' && dia() > s.prazo;
          return '<tr><td class="pn-cod">' + s.id + '</td><td><button type="button" class="sis-link" data-acao="cliente" data-id="' + s.clienteId + '">' + esc(c ? c.nome : s.clienteId) + '</button></td><td>' + esc(s.tipo) + ' <small class="sis-mudo">(' + esc(s.canal) + ')</small></td>' +
            '<td>' + esc(L.dataBR(s.em)) + '</td><td class="' + (vencido ? 'pn-saida' : '') + '">' + esc(L.dataBR(s.prazo)) + '</td>' +
            '<td>' + (s.status === 'aberta' ? '<span class="pn-status pn-status--' + (vencido ? 'erro">Vencido' : 'aviso">Aberto') + '</span>' : '<span class="pn-status pn-status--ok">Atendido ' + esc(L.dataBR(s.respondidaEm)) + '</span>') + '</td>' +
            '<td>' + (s.status === 'aberta' ? '<button type="button" class="botao botao--leve pn-botao" data-resp="' + s.id + '">Marcar atendido</button>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="pn-vazio"><p>Nenhum pedido registrado.</p></div>') +
      cartao('Prazos de guarda vencidos', 'Depois do prazo, o dado não tem mais motivo para ficar.',
        '<p>Fotos de vistoria com mais de ' + C.lgpd.retencaoFotosMeses + ' meses: <strong>' + fotos.length + '</strong> pedido(s). ' +
          (fotos.length ? (pode('apagarFotos') ? '<button type="button" class="botao botao--leve pn-botao" id="pv-fotos">Apagar essas fotos</button>' : SO_DONA) : '') + '</p>' +
        '<p>Clientes sem locação há mais de ' + C.lgpd.retencaoCadastroAnos + ' anos: <strong>' + vencidos.length + '</strong>. ' +
          (vencidos.length ? vencidos.slice(0, 5).map(function (c) { return '<button type="button" class="sis-link" data-acao="cliente" data-id="' + c.id + '">' + esc(c.nome) + '</button>'; }).join(', ') : '') + '</p>' +
        (SISTEMA ? '' : '<p class="pn-dica">Dica para testar: avance o dia de trabalho para depois de 2032 e os clientes de exemplo aparecem aqui.</p>')) +
      cartao('Aviso de privacidade para o cliente', 'É o texto mostrado no cadastro. Mude em config.js (lgpd) e troque a versão quando o texto mudar.', AVISO()) +
      cartao('Segurança', '', '<ul class="sis-lista"><li>CPF mascarado em listas; ver o número completo fica registrado no histórico do cliente.</li>' +
        '<li>Cada ação registra o atendente; no sistema de verdade, cada um entra com o próprio login.</li>' +
        '<li>Fotos reduzidas (320 px) e apagadas no fim da guarda.</li>' +
        '<li>Vazamento de dados: avise a ANPD e os clientes afetados (LGPD, art. 48).</li></ul>');
  }
  raiz.addEventListener('click', function (e) {
    var r = e.target.closest('[data-resp]');
    if (r) LOJA.responderSolicitacao(r.dataset.resp, 'Atendido');
    if (e.target.id === 'pv-fotos') LOJA.apagarFotosVencidas();
  });

  mostrar();
})();
