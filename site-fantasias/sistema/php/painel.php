<?php
/* Painel do ateliê. Sem sessão: tela de entrar. Com sessão: o mesmo painel da
 * simulação (sistema/painel.js), com o estado da loja vindo do servidor já
 * embutido na página, para abrir sem esperar uma segunda requisição. */
declare(strict_types=1);
require __DIR__ . '/_base.php';
cabecalhosSeguranca();
header('Cache-Control: no-store');

if (!instalado()) { header('Location: instalar.php'); exit; }
iniciarSessao();
$erro = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
  $usuario = strtolower(trim((string) ($_POST['usuario'] ?? '')));
  $senha = (string) ($_POST['senha'] ?? '');
  $ip = ipCliente();
  if (!hash_equals((string) ($_SESSION['token'] ?? ''), (string) ($_POST['token'] ?? ''))) {
    $erro = 'A página ficou aberta muito tempo. Tente de novo.';
  } elseif (excedeu('login-ip:' . $ip, TENTATIVAS_LOGIN * 4, JANELA_LOGIN_MIN * 60) || excedeu('login:' . $usuario, TENTATIVAS_LOGIN, JANELA_LOGIN_MIN * 60)) {
    $erro = 'Muitas tentativas erradas. Espere ' . JANELA_LOGIN_MIN . ' minutos e tente de novo.';
  } else {
    $st = bd()->prepare('SELECT id, hash, ativo, senha_em FROM usuarios WHERE usuario = ?');
    $st->execute([$usuario]);
    $u = $st->fetch();
    // password_verify mesmo sem usuário, para o tempo de resposta não dizer se ele existe.
    $certo = password_verify($senha, $u ? $u['hash'] : '$2y$10$LRZhV2lS2lmkZg4Mb38Hz.JROQgVTfI7Wtkw1H7i7bEKxhjKSl0dC');
    if ($u && $certo && $u['ativo']) {
      limparTentativas('login:' . $usuario);
      session_regenerate_id(true);
      $_SESSION['uid'] = (int) $u['id'];
      $_SESSION['senha_em'] = (int) $u['senha_em'];
      if (password_needs_rehash($u['hash'], PASSWORD_DEFAULT)) {
        bd()->prepare('UPDATE usuarios SET hash = ? WHERE id = ?')->execute([password_hash($senha, PASSWORD_DEFAULT), $u['id']]);
      }
      header('Location: painel.php');
      exit;
    }
    anotarTentativa('login:' . $usuario);
    anotarTentativa('login-ip:' . $ip);
    $erro = $u && $certo ? 'Esse acesso foi desligado. Fale com a dona.' : 'Usuário ou senha errados.';
  }
}

$eu = usuarioAtual();
$h = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
$fontes = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' .
  '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Dancing+Script:wght@700&family=Lobster&family=Nunito:wght@400;600;700;800&display=swap">';

if (!$eu) {
  $_SESSION['token'] = $_SESSION['token'] ?? bin2hex(random_bytes(16));
  ?><!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Entrar · Painel do ateliê</title><link rel="icon" href="favicon.svg" type="image/svg+xml">
<?= $fontes ?><link rel="stylesheet" href="estilo.css"><link rel="stylesheet" href="sistema/entrar.css"></head>
<body class="entrar">
<main class="entrar__caixa">
  <h1>Painel do ateliê</h1>
  <p class="entrar__sub">Entre com o usuário e a senha que a dona te passou.</p>
  <?php if ($erro): ?><p class="entrar__erro" role="alert"><?= $h($erro) ?></p><?php endif; ?>
  <form method="post" action="painel.php">
    <input type="hidden" name="token" value="<?= $h($_SESSION['token']) ?>">
    <label>Usuário <input name="usuario" autocomplete="username" autocapitalize="none" required value="<?= $h($_POST['usuario'] ?? '') ?>"></label>
    <label>Senha <input name="senha" type="password" autocomplete="current-password" required></label>
    <button class="botao botao--destaque botao--largo" type="submit">Entrar</button>
  </form>
  <p class="entrar__pe"><a href="./">Voltar ao site</a></p>
</main>
</body></html><?php
  exit;
}

$doc = documento();
$inicio = '{"versao":' . (int) $doc['versao'] . ',"eu":' . json_encode(['nome' => $eu['nome'], 'papel' => $eu['papel']], JSON_UNESCAPED_UNICODE) .
  ',"equipe":' . json_encode(equipeAtiva(), JSON_UNESCAPED_UNICODE) . ',"estado":' . $doc['estado'] . '}';
// O estado vai dentro de <script>: "</" e "<!--" são escapados para nenhum texto de cliente fechar a tag.
$inicio = str_replace(['</', '<!--'], ['<\/', '<\u0021--'], $inicio);
?><!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Painel do ateliê</title><link rel="icon" href="favicon.svg" type="image/svg+xml">
<?= $fontes ?><link rel="stylesheet" href="estilo.css"><link rel="stylesheet" href="sistema/simulacao.css"><link rel="stylesheet" href="sistema/painel.css"></head>
<body>
<script>window.INICIO = <?= $inicio ?>;</script>
<script src="config.js"></script>
<script src="dados.js"></script>
<script src="logica.js"></script>
<script src="contrato.js"></script>
<script src="sistema/armazem.js"></script>
<script src="sistema/estado.js"></script>
<script src="sistema/painel.js"></script>
</body></html>
