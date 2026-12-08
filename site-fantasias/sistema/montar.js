/* Monta o pacote do sistema para a Hostinger (Hospedagem de sites: PHP + SQLite).
 *
 * Uso: node sistema/montar.js <pasta-de-saida>
 *
 * Gera em <pasta-de-saida>:
 *   cantinho-sistema.zip     — extraia dentro de public_html
 *   LEIA-ANTES-DE-INSTALAR.txt — os passos e a chave que o instalar.php pede (não vai no zip)
 *   site/                    — o mesmo conteúdo do zip, aberto (para testar com php -S)
 *
 * Lê os arquivos reais do site e do painel: o sistema nunca diverge da simulação.
 * O index.html troca a agenda de exemplo pela vitrine do servidor (publico.php)
 * e ganha a fila de reservas (sistema/reserva.js). */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const raiz = path.join(__dirname, '..');
const saida = process.argv[2];
if (!saida) { console.error('uso: node sistema/montar.js <pasta-de-saida>'); process.exit(2); }
const site = path.join(saida, 'site');
fs.rmSync(site, { recursive: true, force: true });
fs.mkdirSync(site, { recursive: true });

const ler = f => fs.readFileSync(path.join(raiz, f));
const arquivos = {}; // caminho no zip -> conteúdo
const por = (destino, conteudo) => { arquivos[destino] = Buffer.isBuffer(conteudo) ? conteudo : Buffer.from(conteudo); };

// 1. Site público
let html = ler('index.html').toString('utf8');
const trocar = (de, para) => {
  if (html.split(de).length !== 2) throw new Error('index.html mudou: não achei ' + de);
  html = html.replace(de, para);
};
trocar('<script src="agenda.js"></script>\n', '');
trocar('<script src="logica.js"></script>\n', '<script src="logica.js"></script>\n  <script src="publico.php"></script>\n');
trocar('<script src="app.js"></script>\n', '<script src="app.js"></script>\n  <script src="sistema/reserva.js"></script>\n');
por('index.html', html);
for (const f of ['config.js', 'dados.js', 'logica.js', 'contrato.js', 'app.js', 'estilo.css', 'favicon.svg', 'og-imagem.png']) por(f, ler(f));
for (const f of ['robots.txt', 'sitemap.xml']) if (fs.existsSync(path.join(raiz, f))) por(f, ler(f));

// 2. Painel (os mesmos arquivos da simulação) e o que liga ao servidor
por('sistema/estado.js', ler('simulacao/estado.js'));
por('sistema/painel.js', ler('simulacao/painel.js'));
por('sistema/painel.css', ler('simulacao/painel.css'));
por('sistema/simulacao.css', ler('simulacao/simulacao.css'));
for (const f of ['armazem.js', 'reserva.js', 'entrar.css']) por('sistema/' + f, ler('sistema/' + f));

// 3. Servidor
for (const f of fs.readdirSync(path.join(__dirname, 'php'))) por(f, ler('sistema/php/' + f));
por('.htaccess', ler('sistema/htaccess-raiz'));
por('fotos/.htaccess', ler('sistema/htaccess-fotos'));
por('privado/.htaccess', ler('sistema/htaccess-privado'));

// Acervo de exemplo (o instalar.php oferece começar com ele)
const vm = require('vm');
const ctx = vm.createContext({ window: {} });
vm.runInContext(ler('dados.js').toString('utf8'), ctx);
por('_acervo_exemplo.json', JSON.stringify(ctx.window.FANTASIAS));

// Chave de instalação: aleatória a cada montagem, fora do zip.
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const chave = Array.from(crypto.randomBytes(12), b => LETRAS[b % LETRAS.length]).join('');
const chaveLegivel = chave.match(/.{4}/g).join('-');
por('_instalacao.php', "<?php\n// Chave de instalação (o instalar.php compara sem os traços). Gerada pelo sistema/montar.js.\nreturn '" + chave + "';\n");

// Grava a pasta aberta e o zip
for (const [nome, dados] of Object.entries(arquivos)) {
  const destino = path.join(site, nome);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, dados);
}
fs.writeFileSync(path.join(saida, 'cantinho-sistema.zip'), zip(arquivos));
fs.writeFileSync(path.join(saida, 'LEIA-ANTES-DE-INSTALAR.txt'), [
  'Sistema Cantinho da Day — como instalar na Hostinger (Hospedagem de sites)',
  '',
  'CHAVE DE INSTALAÇÃO:   ' + chaveLegivel,
  '(vale só para o cantinho-sistema.zip montado junto com este arquivo; não envie este arquivo para a hospedagem)',
  '',
  '1. hPanel > Sites > seu domínio > Gerenciador de arquivos > abra public_html.',
  '   Se houver o default.php da Hostinger, apague.',
  '2. Envie o cantinho-sistema.zip, clique com o botão direito nele > Extrair,',
  '   para public_html mesmo (os arquivos ficam direto lá, não numa subpasta). Depois apague o .zip.',
  '3. hPanel > Segurança > SSL: confira que o certificado está ativo e ligue "Forçar HTTPS".',
  '4. Abra https://SEU-DOMINIO/instalar.php, digite a chave acima e crie a conta da dona.',
  '5. Entre em https://SEU-DOMINIO/painel.php > Configurações: WhatsApp, endereço, cidade,',
  '   chave Pix e CNPJ. O site usa esses dados na hora. Em Equipe, cadastre as atendentes.',
  '',
  'Guarde o endereço do painel nos favoritos do computador e do celular da loja.',
  '',
  'ATUALIZAR depois: extraia o zip novo por cima. Os dados (banco, fotos de vistoria)',
  'ficam na pasta cantinho-privado, ao lado de public_html, e não são apagados.',
  '',
  'Se o instalar.php reclamar de PHP ou de pdo_sqlite: hPanel > Avançado > Configuração do PHP',
  '(PHP 8.1 ou mais novo, extensão pdo_sqlite ligada).',
  ''
].join('\n'));
console.log('montado: ' + path.join(saida, 'cantinho-sistema.zip') + ' (' + Object.keys(arquivos).length + ' arquivos)');
console.log('chave de instalação: ' + chaveLegivel);

/* Zip simples (deflate), sem dependência. */
function zip(mapa) {
  const partes = [], central = [];
  let pos = 0;
  const dataDos = new Date();
  const hora = (dataDos.getHours() << 11) | (dataDos.getMinutes() << 5) | (dataDos.getSeconds() >> 1);
  const dia = ((dataDos.getFullYear() - 1980) << 9) | ((dataDos.getMonth() + 1) << 5) | dataDos.getDate();
  for (const nome of Object.keys(mapa).sort()) {
    const dados = mapa[nome];
    const nomeB = Buffer.from(nome, 'utf8');
    const comp = zlib.deflateRawSync(dados, { level: 9 });
    const crc = zlib.crc32(dados);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(8, 8);
    local.writeUInt16LE(hora, 10); local.writeUInt16LE(dia, 12); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(dados.length, 22); local.writeUInt16LE(nomeB.length, 26); local.writeUInt16LE(0, 28);
    const cab = Buffer.alloc(46);
    cab.writeUInt32LE(0x02014b50, 0); cab.writeUInt16LE(0x031e, 4); cab.writeUInt16LE(20, 6); cab.writeUInt16LE(0x0800, 8); cab.writeUInt16LE(8, 10);
    cab.writeUInt16LE(hora, 12); cab.writeUInt16LE(dia, 14); cab.writeUInt32LE(crc, 16); cab.writeUInt32LE(comp.length, 20); cab.writeUInt32LE(dados.length, 24);
    cab.writeUInt16LE(nomeB.length, 28); cab.writeUInt32LE((0o100644 << 16) >>> 0, 38); cab.writeUInt32LE(pos, 42);
    partes.push(local, nomeB, comp);
    central.push(cab, nomeB);
    pos += local.length + nomeB.length + comp.length;
  }
  const c = Buffer.concat(central);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(central.length / 2, 8); fim.writeUInt16LE(central.length / 2, 10);
  fim.writeUInt32LE(c.length, 12); fim.writeUInt32LE(pos, 16);
  return Buffer.concat([...partes, c, fim]);
}
