<?php
/* Vitrine do site público: o que o painel publicou (acervo, peças ocupadas,
 * dados da loja), em JavaScript, carregado pelo index.html depois do logica.js
 * e antes do app.js. Não leva nome nem dado de cliente.
 *
 * Também ocupa, por reservaSiteMinutos, a peça das reservas que chegaram pelo
 * site e o painel ainda não importou — para duas pessoas não reservarem a mesma
 * peça enquanto ninguém abre o painel. */
declare(strict_types=1);
require __DIR__ . '/_base.php';

header('Content-Type: application/javascript; charset=utf-8');
header('Cache-Control: no-cache');
header('X-Content-Type-Options: nosniff');

try {
  $doc = documento();
} catch (Throwable $e) {
  $doc = null;
}
if (!$doc) { echo "/* sistema ainda não instalado: vitrine de exemplo do dados.js */\n"; exit; }

$v = json_decode($doc['vitrine'], true) ?: [];
$agora = agoraMs();
$minutos = (int) ($v['reservaSiteMinutos'] ?? 240);
if ($minutos <= 0) $minutos = 240;

// Pedido do site sem sinal que já venceu deixa de ocupar a peça.
$agenda = array_values(array_filter($v['agenda'] ?? [], function ($r) use ($agora) {
  return empty($r['expiraEm']) || $r['expiraEm'] > $agora;
}));
foreach ($agenda as &$r) unset($r['expiraEm']);
unset($r);

$st = bd()->prepare("SELECT dados FROM reservas_site WHERE situacao = 'nova' AND criado_em > ?");
$st->execute([$agora - $minutos * 60000]);
foreach ($st->fetchAll() as $linha) {
  $x = json_decode($linha['dados'], true);
  if (!$x || empty($x['unidade'])) continue;
  $agenda[] = ['fantasia' => $x['fantasia'], 'tamanho' => $x['tamanho'], 'unidade' => $x['unidade'],
    'retirada' => $x['retirada'], 'devolucao' => $x['devolucao']];
}

$j = fn($x) => json_encode($x, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP);
$ativas = array_values(array_filter($v['fantasias'] ?? [], fn($f) => ($f['ativo'] ?? true) !== false));

echo "/* vitrine publicada pelo painel em " . date('d/m/Y H:i', intdiv((int) $doc['salvo_em'], 1000)) . " */\n";
echo 'window.FANTASIAS = ' . $j($ativas) . ";\n";
echo 'window.AGENDA = ' . $j($agenda) . ";\n";
echo 'window.AGENDA_KITS = ' . $j($v['kits'] ?? []) . ";\n";
echo 'window.Logica.aplicarConfigLoja(window.CONFIG, ' . $j((object) ($v['ajustes'] ?? [])) . ");\n";
echo 'window.CONFIG.reservaSiteMinutos = ' . $minutos . ";\n";
echo "window.SISTEMA_RESERVA = true;\n";
