/* Armazém do sistema de verdade: liga o painel (estado.js + painel.js) ao
 * servidor (api.php). Carrega antes do estado.js e define window.ARMAZEM.
 *
 * - O estado chega embutido na página (window.INICIO, posto pelo painel.php).
 * - Cada mudança agenda um envio; envios seguidos viram um só (vai o mais novo).
 * - Fotos tiradas no painel (data:image/...) sobem antes, viram endereço:
 *   as do acervo vão para o site; as de vistoria ficam fechadas, só com senha.
 * - O servidor guarda a versão: se outro computador salvou antes (409), a tela
 *   recarrega com o que está lá e avisa que a última ação pode não ter entrado.
 * - A cada INTERVALO_MS pergunta se algo mudou e se chegaram reservas do site;
 *   as reservas viram pedidos aguardando sinal (estado.importarReservas). */
(function () {
  'use strict';
  var INTERVALO_MS = 15000;
  var I = window.INICIO;
  var versao = I.versao;
  var pendente = null;        // { estado, vitrine } mais novo ainda não enviado
  var enviando = false;
  var importadas = [];        // ids de reservas do site já viradas pedido, a marcar no próximo envio
  var ouvinte = null;
  var timer = null;

  function loja() { return window.SIM_LOJA; }
  function status(txt, ruim) { if (ouvinte) ouvinte(txt, ruim); }

  function api(acao, corpo) {
    return fetch('api.php?acao=' + acao, {
      method: corpo === undefined ? 'GET' : 'POST',
      credentials: 'same-origin',
      headers: { 'X-Cantinho': '1', 'Content-Type': 'application/json' },
      body: corpo === undefined ? undefined : (typeof corpo === 'string' ? corpo : JSON.stringify(corpo))
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (r.status === 401) { location.href = 'painel.php'; throw new Error(d.erro || 'Entre de novo.'); }
        if (!r.ok) { var e = new Error(d.erro || 'Erro ' + r.status + ' no servidor.'); e.status = r.status; e.dados = d; throw e; }
        return d;
      });
    });
  }

  /* ---------- fotos ---------- */
  // Acha toda foto ainda em data:image dentro do objeto; o caminho diz se é do acervo (pública).
  function fotosSoltas(obj, caminho, achadas) {
    if (!obj || typeof obj !== 'object') return achadas;
    Object.keys(obj).forEach(function (k) {
      var v = obj[k];
      if (typeof v === 'string' && v.indexOf('data:image/') === 0) achadas.push({ dono: obj, chave: k, dados: v, publica: (caminho[0] || k) === 'acervo' || caminho[0] === 'fantasias' });
      else if (v && typeof v === 'object') fotosSoltas(v, caminho.concat([k]), achadas);
    });
    return achadas;
  }
  var enviadas = {}; // data URL -> endereço, para a mesma foto (acervo e vitrine) subir uma vez
  function subirFotos(estado, vitrine) {
    var lista = fotosSoltas(estado, [], []).concat(fotosSoltas(vitrine, [], []));
    return lista.reduce(function (p, f) {
      return p.then(function () {
        if (enviadas[f.dados]) { if (f.dono[f.chave] === f.dados) f.dono[f.chave] = enviadas[f.dados]; return; }
        status('Enviando foto…');
        return api('foto', { dados: f.dados, publica: f.publica }).then(function (d) {
          enviadas[f.dados] = d.url;
          if (f.dono[f.chave] === f.dados) f.dono[f.chave] = d.url;
        });
      });
    }, Promise.resolve());
  }

  /* ---------- envio ---------- */
  function agendar() { clearTimeout(timer); timer = setTimeout(enviar, 250); }
  function enviar() {
    if (enviando || !pendente) return;
    enviando = true;
    var vez = pendente, ids = importadas.slice();
    pendente = null;
    status('Salvando…');
    subirFotos(vez.estado, vez.vitrine).then(function () {
      return api('salvar', { versao: versao, estado: vez.estado, vitrine: vez.vitrine, reservasImportadas: ids });
    }).then(function (d) {
      versao = d.versao;
      importadas = importadas.filter(function (x) { return ids.indexOf(x) === -1; });
      enviando = false;
      if (pendente) enviar(); else status('Tudo salvo');
    }, function (e) {
      enviando = false;
      if (e.status === 409) {
        // Outro computador salvou antes: vale o do servidor. Reservas importadas aqui voltam à fila.
        versao = e.dados.versao; pendente = null; importadas = [];
        loja().recarregar(e.dados.estado);
        status('Atualizado com outro computador');
        window.alert('Outro computador salvou ao mesmo tempo. A tela foi atualizada com o que está no servidor.\n\nConfira se a sua última ação aparece; se não, faça de novo.');
        return;
      }
      if (!pendente) pendente = vez; // não perde: tenta de novo com o mais novo
      if (e.status && e.status < 500) { status('Não salvou: ' + e.message, true); window.alert('Não salvou: ' + e.message); return; }
      status('Sem conexão com o servidor: tentando de novo…', true);
      setTimeout(enviar, 5000);
    });
  }

  /* ---------- novidades do servidor ---------- */
  var perguntando = false;
  function perguntar() {
    if (perguntando || !loja()) return;
    perguntando = true;
    api('estado&versao=' + versao).then(function (d) {
      perguntando = false;
      window.CONFIG.operadores = d.equipe;
      if (d.estado && d.versao > versao && !enviando && !pendente) { versao = d.versao; loja().recarregar(d.estado); }
      var novas = (d.reservas || []).filter(function (r) { return importadas.indexOf(r.id) === -1; });
      if (novas.length && !enviando && !pendente && !d.estado) {
        var feitas = loja().importarReservas(novas);
        importadas = importadas.concat(feitas);
        agendar();
      }
      if (!enviando && !pendente) status('Tudo salvo');
    }, function (e) {
      perguntando = false;
      if (!e.status) status('Sem conexão com o servidor', true);
    });
  }
  setInterval(perguntar, INTERVALO_MS);
  setTimeout(perguntar, 800);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) perguntar(); });
  window.addEventListener('beforeunload', function (e) {
    if (pendente || enviando) { e.preventDefault(); e.returnValue = ''; }
  });

  window.ARMAZEM = {
    sistema: true,
    usuario: I.eu,
    equipe: I.equipe,
    urlBackup: 'api.php?acao=backup',
    carregar: function () { return I.estado; },
    salvar: function (estado, vitrine) { pendente = { estado: estado, vitrine: vitrine }; status('Salvando…'); agendar(); },
    aoSalvar: function (fn) { ouvinte = fn; status('Tudo salvo'); },
    sair: function () {
      var ir = function () { location.href = 'painel.php'; };
      if (pendente || enviando) { window.alert('Espere terminar de salvar.'); return; }
      api('sair', {}).then(ir, ir);
    },
    trocarSenha: function (atual, nova) { return api('senha', { atual: atual, nova: nova }); },
    equipe_listar: function () { return api('equipe'); },
    equipe_salvar: function (d) { return api('equipe-salvar', d).then(function (r) { perguntar(); return r; }); },
    restaurar: function (texto) { return api('restaurar', texto); },
    // Para as provas: estado interno do armazém.
    _situacao: function () { return { versao: versao, pendente: !!pendente, enviando: enviando, importadas: importadas.slice() }; },
    _perguntar: perguntar
  };
})();
