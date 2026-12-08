<?php
/* Primeira vez: cria o banco, a conta da dona e (se quiser) o acervo de exemplo.
 * Pede a chave de instalação que veio junto com o zip, para ninguém instalar
 * no lugar da loja entre o envio dos arquivos e o primeiro acesso.
 * Depois de instalado, esta página só manda para o painel. */
declare(strict_types=1);
require __DIR__ . '/_base.php';
cabecalhosSeguranca();
header('Cache-Control: no-store');

$h = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
$problemas = [];
if (version_compare(PHP_VERSION, '8.0', '<')) $problemas[] = 'PHP ' . PHP_VERSION . ': precisa do 8.0 ou mais novo (hPanel → Avançado → Configuração do PHP).';
if (!extension_loaded('pdo_sqlite')) $problemas[] = 'Extensão pdo_sqlite desligada (hPanel → Avançado → Configuração do PHP → Extensões).';
if (!is_writable(__DIR__)) $problemas[] = 'A pasta do site não aceita gravar arquivos (permissão).';

$feito = false;
$erro = '';
if (!$problemas) {
  try {
    if (instalado()) { header('Location: painel.php'); exit; }
  } catch (Throwable $e) { $problemas[] = 'Não abriu o banco: ' . $e->getMessage(); }
}

if (!$problemas && $_SERVER['REQUEST_METHOD'] === 'POST') {
  $chaveCerta = (string) (require __DIR__ . '/_instalacao.php');
  $chave = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string) ($_POST['chave'] ?? '')));
  $nome = trim((string) ($_POST['nome'] ?? ''));
  $usuario = strtolower(trim((string) ($_POST['usuario'] ?? '')));
  $senha = (string) ($_POST['senha'] ?? '');
  if (excedeu('instalar:' . ipCliente(), 10, 3600)) $erro = 'Muitas tentativas. Espere uma hora.';
  elseif (!hash_equals(hash('sha256', $chaveCerta), hash('sha256', $chave))) { anotarTentativa('instalar:' . ipCliente()); $erro = 'Chave de instalação errada (está no arquivo que veio junto com o zip).'; }
  elseif (mb_strlen($nome) < 2) $erro = 'Seu nome (aparece no histórico).';
  elseif (!preg_match('/^[a-z0-9._-]{3,30}$/', $usuario)) $erro = 'Usuário com 3 a 30 letras sem acento, números, ponto ou traço.';
  elseif ($m = senhaValida($senha)) $erro = $m;
  elseif ($senha !== (string) ($_POST['senha2'] ?? '')) $erro = 'As duas senhas não são iguais.';
  else {
    $acervo = [];
    if (!empty($_POST['exemplo']) && is_file(__DIR__ . '/_acervo_exemplo.json')) {
      foreach (json_decode((string) file_get_contents(__DIR__ . '/_acervo_exemplo.json'), true) ?: [] as $f) $acervo[$f['id']] = $f;
    }
    $estado = ['acervo' => (object) $acervo, 'config' => (object) [], 'pedidos' => [], 'clientes' => []];
    $vitrine = ['fantasias' => array_values($acervo), 'agenda' => [], 'kits' => [], 'ajustes' => (object) [], 'reservaSiteMinutos' => 240];
    $pdo = bd();
    $pdo->exec('BEGIN IMMEDIATE');
    if ((int) $pdo->query('SELECT COUNT(*) FROM usuarios')->fetchColumn() === 0) {
      $pdo->prepare('INSERT INTO usuarios (usuario, nome, papel, hash, ativo, criado_em, senha_em) VALUES (?, ?, ?, ?, 1, ?, ?)')
        ->execute([$usuario, $nome, 'dona', password_hash($senha, PASSWORD_DEFAULT), time(), time()]);
      $j = fn($x) => json_encode($x, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
      $pdo->prepare('INSERT OR REPLACE INTO documento (id, versao, estado, vitrine, salvo_em, salvo_por) VALUES (1, 1, ?, ?, ?, ?)')
        ->execute([$j($estado), $j($vitrine), agoraMs(), $nome . ' (instalação)']);
    }
    $pdo->exec('COMMIT');
    $feito = true;
  }
}
?><!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Instalar · Painel do ateliê</title><link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="estilo.css"><link rel="stylesheet" href="sistema/entrar.css"></head>
<body class="entrar">
<main class="entrar__caixa">
  <h1>Instalar o sistema</h1>
<?php if ($problemas): ?>
  <p class="entrar__sub">Antes de instalar, arrume isto na hospedagem:</p>
  <ul class="entrar__erro"><?php foreach ($problemas as $p) echo '<li>' . $h($p) . '</li>'; ?></ul>
<?php elseif ($feito): ?>
  <p class="entrar__ok" role="status">Pronto! Sistema instalado.</p>
  <p class="entrar__sub">Entre com o usuário <strong><?= $h($usuario) ?></strong> e a senha que você acabou de criar. Depois, em Configurações, preencha o WhatsApp, o endereço e a chave Pix da loja: o site usa esses dados.</p>
  <a class="botao botao--destaque botao--largo" href="painel.php">Ir para o painel</a>
<?php else: ?>
  <p class="entrar__sub">Uma vez só. Esta conta é a da dona: vê tudo e cadastra a equipe.</p>
  <?php if ($erro): ?><p class="entrar__erro" role="alert"><?= $h($erro) ?></p><?php endif; ?>
  <form method="post" action="instalar.php">
    <label>Chave de instalação <input name="chave" autocomplete="off" autocapitalize="characters" required value="<?= $h($_POST['chave'] ?? '') ?>" placeholder="XXXX-XXXX-XXXX"></label>
    <label>Seu nome <input name="nome" required value="<?= $h($_POST['nome'] ?? '') ?>" placeholder="Ex.: Néia"></label>
    <label>Usuário para entrar <input name="usuario" autocomplete="username" autocapitalize="none" required value="<?= $h($_POST['usuario'] ?? '') ?>" placeholder="Ex.: neia"></label>
    <label>Senha (8 caracteres ou mais) <input name="senha" type="password" autocomplete="new-password" required></label>
    <label>Repita a senha <input name="senha2" type="password" autocomplete="new-password" required></label>
    <label class="entrar__marcar"><input type="checkbox" name="exemplo" value="1" checked> Começar com o acervo de exemplo (34 fantasias, sem foto; dá para editar ou tirar da vitrine depois)</label>
    <button class="botao botao--destaque botao--largo" type="submit">Instalar</button>
  </form>
<?php endif; ?>
</main>
</body></html>
