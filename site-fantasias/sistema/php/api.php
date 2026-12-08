<?php
/* API do painel. Toda chamada exige quem entrou com a senha.
 *
 * O estado da loja é um documento só (o mesmo da simulação), com número de
 * versão: quem salva manda a versão que tinha; se outro computador salvou
 * antes, a resposta é 409 com o estado novo, e o painel recarrega e avisa.
 * Junto vem a vitrine (o que o site público mostra), calculada no painel.
 *
 * Ações: estado, salvar, foto, ver-foto, senha, equipe, equipe-salvar, backup, restaurar, sair. */
declare(strict_types=1);
require __DIR__ . '/_base.php';
cabecalhosSeguranca();

$acao = (string) ($_GET['acao'] ?? '');
if (!instalado()) erro('Sistema não instalado. Abra instalar.php.', 503);
$eu = usuarioAtual();
if (!$eu) erro('Entre de novo com sua senha.', 401);

// Downloads (link comum) não mandam cabeçalho; o resto precisa dele (contra CSRF, junto com o cookie SameSite).
$semCabecalho = ['ver-foto', 'backup'];
if (!in_array($acao, $semCabecalho, true) && ($_SERVER['HTTP_X_CANTINHO'] ?? '') !== '1') erro('Pedido recusado.', 403);
$post = $_SERVER['REQUEST_METHOD'] === 'POST';
function soDona(array $eu): void { if ($eu['papel'] !== 'dona') erro('Só a dona.', 403); }

switch ($acao) {

  case 'estado': {
    $doc = documento();
    $tem = (int) ($_GET['versao'] ?? -1);
    $reservas = [];
    foreach (bd()->query("SELECT id, codigo, criado_em, dados FROM reservas_site WHERE situacao = 'nova' ORDER BY id")->fetchAll() as $r) {
      $reservas[] = array_merge(json_decode($r['dados'], true) ?: [], ['id' => (int) $r['id'], 'codigo' => $r['codigo'], 'criadoEm' => (int) $r['criado_em']]);
    }
    $extra = ['versao' => (int) $doc['versao'], 'reservas' => $reservas, 'equipe' => equipeAtiva(), 'eu' => ['nome' => $eu['nome'], 'papel' => $eu['papel']]];
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    $json = json_encode($extra, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    // Estado só vai quando mudou (é o pedaço grande).
    echo $tem === (int) $doc['versao'] ? $json : substr($json, 0, -1) . ',"estado":' . $doc['estado'] . '}';
    exit;
  }

  case 'salvar': {
    if (!$post) erro('Use POST.', 405);
    $d = corpoJson(LIMITE_ESTADO_MB * 1024 * 1024);
    if (!isset($d['versao'], $d['estado'], $d['vitrine']) || !is_array($d['estado']) || !is_array($d['vitrine'])) erro('Faltam dados.');
    $estado = json_encode($d['estado'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $vitrine = json_encode($d['vitrine'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if (strpos($estado, '"data:image/') !== false) erro('Foto sem enviar: tente de novo.');
    $pdo = bd();
    $pdo->exec('BEGIN IMMEDIATE');
    try {
      $doc = documento();
      if ((int) $d['versao'] !== (int) $doc['versao']) {
        $pdo->exec('ROLLBACK');
        header('Content-Type: application/json; charset=utf-8');
        http_response_code(409);
        echo '{"erro":"Outro computador salvou antes.","versao":' . (int) $doc['versao'] . ',"estado":' . $doc['estado'] . '}';
        exit;
      }
      $nova = (int) $doc['versao'] + 1;
      $pdo->prepare('UPDATE documento SET versao = ?, estado = ?, vitrine = ?, salvo_em = ?, salvo_por = ? WHERE id = 1')
        ->execute([$nova, $estado, $vitrine, agoraMs(), $eu['nome']]);
      // Uma cópia automática por dia (a primeira gravação do dia), as últimas COPIAS_DIARIAS.
      $pdo->prepare('INSERT OR IGNORE INTO copias (dia, versao, estado) VALUES (?, ?, ?)')->execute([date('Y-m-d'), (int) $doc['versao'], $doc['estado']]);
      $pdo->exec('DELETE FROM copias WHERE id NOT IN (SELECT id FROM copias ORDER BY dia DESC LIMIT ' . COPIAS_DIARIAS . ')');
      $ids = array_values(array_filter($d['reservasImportadas'] ?? [], 'is_int'));
      if ($ids) {
        // Importada: sai da fila e o endereço IP (só servia para o limite) é apagado.
        $st = $pdo->prepare("UPDATE reservas_site SET situacao = 'importada', ip = '' WHERE id = ?");
        foreach ($ids as $id) $st->execute([$id]);
      }
      $pdo->exec('COMMIT');
    } catch (Throwable $e) {
      $pdo->exec('ROLLBACK');
      erro('Não salvou: ' . $e->getMessage(), 500);
    }
    if (random_int(1, 20) === 1) limparFotosSoltas($estado);
    responder(['versao' => $nova]);
  }

  case 'foto': {
    if (!$post) erro('Use POST.', 405);
    $d = corpoJson(4 * 1024 * 1024);
    if (!preg_match('#^data:image/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$#', (string) ($d['dados'] ?? ''), $m)) erro('Foto em formato desconhecido.');
    $bin = base64_decode($m[2], true);
    $info = $bin === false ? false : @getimagesizefromstring($bin);
    if (!$info || !in_array($info['mime'], ['image/jpeg', 'image/png', 'image/webp'], true)) erro('Arquivo não é uma foto.');
    $ext = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'][$info['mime']];
    $nome = hash('sha256', $bin) . '.' . $ext;
    if (!empty($d['publica'])) {
      // Foto do acervo: vai para o site (pasta fotos/, sem PHP).
      $dir = raizSite() . '/fotos';
      if (!is_dir($dir)) @mkdir($dir, 0755, true);
      if (!file_exists("$dir/$nome")) file_put_contents("$dir/$nome", $bin);
      responder(['url' => 'fotos/' . $nome]);
    }
    // Foto de vistoria: dado pessoal, fica fora do site e só abre com senha.
    $dir = dirPrivado() . '/fotos';
    if (!file_exists("$dir/$nome")) file_put_contents("$dir/$nome", $bin);
    responder(['url' => 'api.php?acao=ver-foto&f=' . $nome]);
  }

  case 'ver-foto': {
    $f = (string) ($_GET['f'] ?? '');
    if (!preg_match('/^[a-f0-9]{64}\.(jpg|png|webp)$/', $f)) erro('Foto não encontrada.', 404);
    $arq = dirPrivado() . '/fotos/' . $f;
    if (!is_file($arq)) erro('Foto não encontrada (pode ter sido apagada no fim do prazo de guarda).', 404);
    header('Content-Type: ' . ['jpg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'][pathinfo($f, PATHINFO_EXTENSION)]);
    header('Cache-Control: private, max-age=86400');
    readfile($arq);
    exit;
  }

  case 'senha': {
    if (!$post) erro('Use POST.', 405);
    $d = corpoJson(2048);
    $st = bd()->prepare('SELECT hash FROM usuarios WHERE id = ?');
    $st->execute([$eu['id']]);
    if (!password_verify((string) ($d['atual'] ?? ''), (string) $st->fetchColumn())) erro('Senha atual errada.');
    if ($msg = senhaValida((string) ($d['nova'] ?? ''))) erro($msg);
    $agora = time();
    bd()->prepare('UPDATE usuarios SET hash = ?, senha_em = ? WHERE id = ?')->execute([password_hash((string) $d['nova'], PASSWORD_DEFAULT), $agora, $eu['id']]);
    $_SESSION['senha_em'] = $agora;
    session_regenerate_id(true);
    responder(['ok' => true]);
  }

  case 'equipe': {
    soDona($eu);
    $lista = bd()->query("SELECT id, usuario, nome, papel, ativo FROM usuarios ORDER BY ativo DESC, papel = 'dona' DESC, nome")->fetchAll();
    foreach ($lista as &$u) { $u['id'] = (int) $u['id']; $u['ativo'] = (bool) $u['ativo']; }
    responder($lista);
  }

  case 'equipe-salvar': {
    if (!$post) erro('Use POST.', 405);
    soDona($eu);
    $d = corpoJson(4096);
    $nome = trim((string) ($d['nome'] ?? ''));
    $papel = ($d['papel'] ?? '') === 'dona' ? 'dona' : 'atendente';
    $ativo = !empty($d['ativo']) ? 1 : 0;
    $senha = (string) ($d['senha'] ?? '');
    if (mb_strlen($nome) < 2 || mb_strlen($nome) > 60) erro('Nome com 2 a 60 letras.');
    $pdo = bd();
    $mesmoNome = $pdo->prepare('SELECT id FROM usuarios WHERE nome = ? AND id != ?');
    $mesmoNome->execute([$nome, (int) ($d['id'] ?? 0)]);
    if ($mesmoNome->fetch()) erro('Já tem alguém com esse nome na equipe (o nome assina o histórico).');
    if (empty($d['id'])) {
      $usuario = strtolower(trim((string) ($d['usuario'] ?? '')));
      if (!preg_match('/^[a-z0-9._-]{3,30}$/', $usuario)) erro('Usuário com 3 a 30 letras sem acento, números, ponto ou traço.');
      if ($msg = senhaValida($senha)) erro($msg);
      $st = $pdo->prepare('SELECT 1 FROM usuarios WHERE usuario = ?');
      $st->execute([$usuario]);
      if ($st->fetch()) erro('Esse usuário já existe.');
      $pdo->prepare('INSERT INTO usuarios (usuario, nome, papel, hash, ativo, criado_em, senha_em) VALUES (?, ?, ?, ?, 1, ?, ?)')
        ->execute([$usuario, $nome, $papel, password_hash($senha, PASSWORD_DEFAULT), time(), time()]);
      responder(['ok' => true]);
    }
    $id = (int) $d['id'];
    // Sempre sobra uma dona com acesso (senão ninguém administra a equipe).
    $donas = $pdo->prepare("SELECT COUNT(*) FROM usuarios WHERE papel = 'dona' AND ativo = 1 AND id != ?");
    $donas->execute([$id]);
    if (($papel !== 'dona' || !$ativo) && (int) $donas->fetchColumn() === 0) erro('Precisa ficar pelo menos uma dona com acesso.');
    $pdo->prepare('UPDATE usuarios SET nome = ?, papel = ?, ativo = ? WHERE id = ?')->execute([$nome, $papel, $ativo, $id]);
    if ($senha !== '') {
      if ($msg = senhaValida($senha)) erro($msg);
      $pdo->prepare('UPDATE usuarios SET hash = ?, senha_em = ? WHERE id = ?')->execute([password_hash($senha, PASSWORD_DEFAULT), time(), $id]);
    }
    responder(['ok' => true]);
  }

  case 'backup': {
    soDona($eu);
    $doc = documento();
    $equipe = bd()->query('SELECT usuario, nome, papel, ativo FROM usuarios')->fetchAll();
    header('Content-Type: application/json; charset=utf-8');
    header('Content-Disposition: attachment; filename="cantinho-copia-' . date('Y-m-d-His') . '.json"');
    header('Cache-Control: no-store');
    echo '{"sistema":"cantinho","versaoSistema":"' . VERSAO_SISTEMA . '","exportadoEm":"' . date('c') . '","versao":' . (int) $doc['versao'] .
      ',"equipe":' . json_encode($equipe, JSON_UNESCAPED_UNICODE) . ',"estado":' . $doc['estado'] . '}';
    exit;
  }

  case 'restaurar': {
    // Volta uma cópia baixada em "Cópia de segurança". O estado atual vira a cópia do dia antes.
    if (!$post) erro('Use POST.', 405);
    soDona($eu);
    $d = corpoJson(LIMITE_ESTADO_MB * 1024 * 1024);
    if (($d['sistema'] ?? '') !== 'cantinho' || !is_array($d['estado'] ?? null) || !isset($d['estado']['pedidos'])) erro('Esse arquivo não é uma cópia do sistema.');
    $pdo = bd();
    $pdo->exec('BEGIN IMMEDIATE');
    $doc = documento();
    $pdo->prepare('INSERT OR REPLACE INTO copias (dia, versao, estado) VALUES (?, ?, ?)')->execute([date('Y-m-d') . ' antes de restaurar', (int) $doc['versao'], $doc['estado']]);
    $pdo->prepare('UPDATE documento SET versao = versao + 1, estado = ?, salvo_em = ?, salvo_por = ? WHERE id = 1')
      ->execute([json_encode($d['estado'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), agoraMs(), $eu['nome'] . ' (restaurou cópia)']);
    $pdo->exec('COMMIT');
    responder(['ok' => true]);
  }

  case 'sair': {
    if (!$post) erro('Use POST.', 405);
    $_SESSION = [];
    session_destroy();
    responder(['ok' => true]);
  }
}
erro('Ação desconhecida.', 404);

// Fotos que o estado não cita mais (vistoria apagada no fim da guarda, foto trocada no acervo).
// Só as com mais de um dia: a que acabou de subir ainda não está no estado salvo.
function limparFotosSoltas(string $estado): void {
  foreach ([dirPrivado() . '/fotos', raizSite() . '/fotos'] as $dir) {
    foreach (glob($dir . '/*') ?: [] as $arq) {
      if (!preg_match('/^[a-f0-9]{64}\.(jpg|png|webp)$/', basename($arq))) continue;
      if (filemtime($arq) < time() - 86400 && strpos($estado, basename($arq)) === false) @unlink($arq);
    }
  }
}
