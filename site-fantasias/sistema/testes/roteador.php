<?php
/* Para os testes com "php -S": faz o que o .htaccess faz na Hostinger
 * (php -S não lê .htaccess). Mesmas regras do sistema/htaccess-*. */
$p = rawurldecode((string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
$nome = basename($p);
$negado = preg_match('/^(_.*|.*\.(sqlite|sqlite-wal|sqlite-shm|db|bak|json|md))$/', $nome)
  || strpos($p, '/privado/') === 0
  || (strpos($p, '/fotos/') === 0 && preg_match('/\.(php|phtml|phar|pl|py|cgi|sh|html?|js|svg)$/', $p))
  || ($nome === '.htaccess');
if ($negado) { http_response_code(403); echo 'negado'; return true; }
if (substr($p, -1) === '/' && is_file($_SERVER['DOCUMENT_ROOT'] . $p . 'index.html')) { readfile($_SERVER['DOCUMENT_ROOT'] . $p . 'index.html'); return true; }
return false;
