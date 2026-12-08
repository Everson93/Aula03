<?php
/* Base do sistema do ateliê: banco SQLite, sessão, respostas JSON.
 * Hospedagem de sites da Hostinger (PHP 8 + SQLite), sem configuração.
 *
 * Onde ficam os dados (banco, fotos de vistoria, sessões):
 *   1. fora da pasta pública, ao lado de public_html (cantinho-privado/),
 *      quando a hospedagem deixa criar — é o caso da Hostinger;
 *   2. senão, em privado/ dentro do site, protegida por .htaccess.
 * Nada aqui é servido direto: o .htaccess da raiz bloqueia arquivos com "_". */
declare(strict_types=1);
date_default_timezone_set('America/Belem'); // UTC-3, sem horário de verão

const VERSAO_SISTEMA = '1.0';
const TENTATIVAS_LOGIN = 5;        // erros seguidos antes de esperar
const JANELA_LOGIN_MIN = 15;       // minutos de espera depois disso
const SESSAO_HORAS = 12;           // sem uso por isso, pede a senha de novo
const RESERVAS_POR_HORA_IP = 20;   // reservas do site por endereço por hora
const LIMITE_ESTADO_MB = 40;       // tamanho máximo do documento da loja
const COPIAS_DIARIAS = 30;         // cópias automáticas (uma por dia) guardadas

function raizSite(): string { return __DIR__; }

function dirPrivado(): string {
  static $dir = null;
  if ($dir !== null) return $dir;
  $fora = dirname(__DIR__) . '/cantinho-privado';
  if ((is_dir($fora) || @mkdir($fora, 0700, true)) && is_writable($fora)) {
    $dir = $fora;
  } else {
    $dir = __DIR__ . '/privado';
    if (!is_dir($dir)) @mkdir($dir, 0700, true);
    if (!file_exists($dir . '/.htaccess')) @file_put_contents($dir . '/.htaccess', "Require all denied\nDeny from all\n");
  }
  foreach (['fotos', 'sessoes'] as $sub) if (!is_dir("$dir/$sub")) @mkdir("$dir/$sub", 0700, true);
  return $dir;
}

function bd(): PDO {
  static $pdo = null;
  if ($pdo) return $pdo;
  $pdo = new PDO('sqlite:' . dirPrivado() . '/loja.sqlite');
  $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
  $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
  $pdo->exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
  $pdo->exec("
    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY, usuario TEXT NOT NULL UNIQUE, nome TEXT NOT NULL UNIQUE,
      papel TEXT NOT NULL CHECK (papel IN ('dona','atendente')), hash TEXT NOT NULL,
      ativo INTEGER NOT NULL DEFAULT 1, criado_em INTEGER NOT NULL, senha_em INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS documento (
      id INTEGER PRIMARY KEY CHECK (id = 1), versao INTEGER NOT NULL, estado TEXT NOT NULL,
      vitrine TEXT NOT NULL, salvo_em INTEGER NOT NULL, salvo_por TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS copias (
      id INTEGER PRIMARY KEY, dia TEXT NOT NULL UNIQUE, versao INTEGER NOT NULL, estado TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS reservas_site (
      id INTEGER PRIMARY KEY, codigo TEXT NOT NULL, criado_em INTEGER NOT NULL, ip TEXT NOT NULL,
      dados TEXT NOT NULL, situacao TEXT NOT NULL DEFAULT 'nova');
    CREATE INDEX IF NOT EXISTS reservas_situacao ON reservas_site (situacao, criado_em);
    CREATE TABLE IF NOT EXISTS tentativas (chave TEXT NOT NULL, quando INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS tentativas_chave ON tentativas (chave, quando);
  ");
  return $pdo;
}

function instalado(): bool {
  return (int) bd()->query('SELECT COUNT(*) FROM usuarios')->fetchColumn() > 0;
}

function agoraMs(): int { return (int) floor(microtime(true) * 1000); }

function ipCliente(): string { return substr((string) ($_SERVER['REMOTE_ADDR'] ?? '?'), 0, 64); }

function https(): bool {
  return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
}

function iniciarSessao(): void {
  if (session_status() === PHP_SESSION_ACTIVE) return;
  session_save_path(dirPrivado() . '/sessoes');
  ini_set('session.gc_maxlifetime', (string) (SESSAO_HORAS * 3600));
  ini_set('session.use_strict_mode', '1');
  session_name('cantinho');
  session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => https(), 'httponly' => true, 'samesite' => 'Strict']);
  session_start();
  if (isset($_SESSION['visto']) && time() - $_SESSION['visto'] > SESSAO_HORAS * 3600) { $_SESSION = []; session_regenerate_id(true); }
  $_SESSION['visto'] = time();
}

// Quem está logado, lido do banco a cada pedido: tirar o acesso vale na hora.
function usuarioAtual(): ?array {
  iniciarSessao();
  if (empty($_SESSION['uid'])) return null;
  $st = bd()->prepare('SELECT id, usuario, nome, papel, ativo, senha_em FROM usuarios WHERE id = ?');
  $st->execute([$_SESSION['uid']]);
  $u = $st->fetch();
  // Trocou a senha em outro lugar: as sessões antigas caem.
  if (!$u || !$u['ativo'] || (int) $u['senha_em'] !== (int) ($_SESSION['senha_em'] ?? -1)) { $_SESSION = []; return null; }
  return $u;
}

function equipeAtiva(): array {
  return bd()->query("SELECT nome, papel FROM usuarios WHERE ativo = 1 ORDER BY papel = 'dona' DESC, nome")->fetchAll();
}

function responder($dados, int $status = 200): void {
  http_response_code($status);
  header('Content-Type: application/json; charset=utf-8');
  header('Cache-Control: no-store');
  echo json_encode($dados, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  exit;
}
function erro(string $msg, int $status = 400): void { responder(['erro' => $msg], $status); }

function corpoJson(int $maxBytes): array {
  $bruto = file_get_contents('php://input', false, null, 0, $maxBytes + 1);
  if ($bruto === false || strlen($bruto) > $maxBytes) erro('Pedido grande demais.', 413);
  $d = json_decode($bruto, true);
  if (!is_array($d)) erro('Pedido inválido.');
  return $d;
}

// Limite por chave numa janela de tempo (login, reservas do site).
function excedeu(string $chave, int $max, int $janelaSeg): bool {
  $st = bd()->prepare('SELECT COUNT(*) FROM tentativas WHERE chave = ? AND quando > ?');
  $st->execute([$chave, time() - $janelaSeg]);
  return (int) $st->fetchColumn() >= $max;
}
function anotarTentativa(string $chave): void {
  bd()->prepare('INSERT INTO tentativas (chave, quando) VALUES (?, ?)')->execute([$chave, time()]);
  if (random_int(1, 50) === 1) bd()->prepare('DELETE FROM tentativas WHERE quando < ?')->execute([time() - 86400]);
}
function limparTentativas(string $chave): void { bd()->prepare('DELETE FROM tentativas WHERE chave = ?')->execute([$chave]); }

function senhaValida(string $s): ?string {
  if (mb_strlen($s) < 8) return 'Senha com pelo menos 8 caracteres.';
  if (mb_strlen($s) > 200) return 'Senha longa demais.';
  return null;
}

function cabecalhosSeguranca(): void {
  header('X-Content-Type-Options: nosniff');
  header('Referrer-Policy: same-origin');
  header('X-Frame-Options: DENY');
}

// Documento da loja (estado do painel + vitrine do site), com versão para não sobrescrever.
function documento(): ?array {
  $d = bd()->query('SELECT versao, estado, vitrine, salvo_em, salvo_por FROM documento WHERE id = 1')->fetch();
  return $d ?: null;
}
