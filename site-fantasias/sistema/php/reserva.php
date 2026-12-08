<?php
/* Reserva feita no site: o botão "Reservar pelo WhatsApp" abre a conversa e,
 * ao mesmo tempo, deixa o pedido nesta fila (sistema/reserva.js).
 * O painel importa a fila, confere a peça e recalcula os valores: nada do que
 * chega aqui é tomado como verdade, só como pedido. */
declare(strict_types=1);
require __DIR__ . '/_base.php';
cabecalhosSeguranca();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') erro('Use POST.', 405);
if (!instalado()) erro('Sistema não instalado.', 503);

$ip = ipCliente();
if (excedeu('reserva:' . $ip, RESERVAS_POR_HORA_IP, 3600)) erro('Muitas reservas deste endereço. Fale com a loja pelo WhatsApp.', 429);

$d = corpoJson(4096);
$data = fn($x) => is_string($x) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $x) && checkdate((int) substr($x, 5, 2), (int) substr($x, 8, 2), (int) substr($x, 0, 4));
$ok = is_string($d['codigo'] ?? null) && preg_match('/^S-[A-Z0-9]{4,8}$/', $d['codigo'])
  && is_string($d['fantasia'] ?? null) && preg_match('/^[A-Z0-9]{2,10}$/', $d['fantasia'])
  && is_string($d['tamanho'] ?? null) && preg_match('/^[A-Z0-9]{1,4}$/', $d['tamanho'])
  && is_string($d['unidade'] ?? null) && preg_match('/^[A-Z0-9]{2,10}-[A-Z0-9]{1,4}-\d{1,3}$/', $d['unidade'])
  && $data($d['dataFesta'] ?? null) && $data($d['retirada'] ?? null) && $data($d['devolucao'] ?? null)
  && $d['retirada'] <= $d['dataFesta'] && $d['dataFesta'] <= $d['devolucao']
  && (strtotime($d['devolucao']) - strtotime($d['retirada'])) <= 12 * 86400
  && $d['devolucao'] >= date('Y-m-d') && $d['retirada'] <= date('Y-m-d', strtotime('+2 years'))
  && is_int($d['diasExtras'] ?? null) && $d['diasExtras'] >= 0 && $d['diasExtras'] <= 4
  && is_array($d['kit'] ?? null) && count($d['kit']) <= 10;
if ($ok) foreach ($d['kit'] as $k) if (!is_string($k) || !preg_match('/^[a-z0-9-]{1,40}$/', $k)) $ok = false;
if (!$ok) erro('Reserva com dados inválidos.');

$dados = ['codigo' => $d['codigo'], 'fantasia' => $d['fantasia'], 'tamanho' => $d['tamanho'], 'unidade' => $d['unidade'],
  'dataFesta' => $d['dataFesta'], 'retirada' => $d['retirada'], 'devolucao' => $d['devolucao'],
  'diasExtras' => $d['diasExtras'], 'kit' => array_values($d['kit'])];
anotarTentativa('reserva:' . $ip);
bd()->prepare('INSERT INTO reservas_site (codigo, criado_em, ip, dados) VALUES (?, ?, ?, ?)')
  ->execute([$d['codigo'], agoraMs(), $ip, json_encode($dados, JSON_UNESCAPED_UNICODE)]);
responder(['ok' => true]);
