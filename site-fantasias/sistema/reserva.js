/* Site público no sistema: ao tocar em "Reservar pelo WhatsApp", além de abrir
 * a conversa, a reserva vai para a fila do servidor (reserva.php) com um código
 * que também segue na mensagem. No painel ela vira "aguardando sinal" e o
 * atendente acha pelo código. Carrega depois do app.js.
 *
 * Roda na fase de bolha do documento: o app.js já guardou a reserva
 * (FantasiaApp.ultimoPedido) e o navegador ainda não abriu o link. */
(function () {
  'use strict';
  if (!window.SISTEMA_RESERVA || !window.FantasiaApp) return;
  var LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem 0/O e 1/I, que confundem ao ditar
  var MARCA = '\n• Código da reserva: ';

  function codigo() {
    var n = new Uint8Array(5), s = '';
    (window.crypto || window.msCrypto).getRandomValues(n);
    for (var i = 0; i < n.length; i++) s += LETRAS[n[i] % LETRAS.length];
    return 'S-' + s;
  }
  function comCodigo(href, cod) {
    var m = /^(https:\/\/wa\.me\/\d+\?text=)(.*)$/.exec(href);
    if (!m) return href;
    var texto = decodeURIComponent(m[2]);
    var i = texto.indexOf(MARCA);
    if (i !== -1) texto = texto.slice(0, i);
    return m[1] + encodeURIComponent(texto + MARCA + cod);
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('#botao-reservar');
    if (!a || a.getAttribute('aria-disabled') === 'true') return;
    var p = window.FantasiaApp.ultimoPedido();
    if (!p) return; // sem data ou sem peça livre: é só uma pergunta, não reserva
    var cod = codigo();
    a.setAttribute('href', comCodigo(a.getAttribute('href'), cod));
    var dados = JSON.stringify({ codigo: cod, fantasia: p.fantasia, tamanho: p.tamanho, unidade: p.unidade, dataFesta: p.dataFesta,
      retirada: p.retirada, devolucao: p.devolucao, diasExtras: p.diasExtras || 0, kit: p.kit || [] });
    var foi = false;
    try { foi = navigator.sendBeacon && navigator.sendBeacon('reserva.php', new Blob([dados], { type: 'text/plain' })); } catch (x) { foi = false; }
    if (!foi) { try { fetch('reserva.php', { method: 'POST', body: dados, keepalive: true }); } catch (x) { /* sem rede: a mensagem do WhatsApp ainda vai */ } }
  });
})();
