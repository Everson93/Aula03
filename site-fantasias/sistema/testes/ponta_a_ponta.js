/* Teste de ponta a ponta do pacote da Hostinger: monta o zip, sobe com
 * "php -S" (o roteador faz o papel do .htaccess) e percorre, num Chromium de
 * verdade: instalação, login, equipe, dados da loja, item à venda, foto do
 * acervo, reserva pelo site até virar pedido no painel, conflito entre dois
 * computadores, fotos de vistoria fechadas e arquivos internos bloqueados.
 *
 * Uso: node sistema/testes/ponta_a_ponta.js   (precisa de php com pdo_sqlite e do playwright)
 * Sai com código 1 se algo falhar. Erro de JavaScript na página também reprova. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { chromium } = require('playwright');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cantinho-sis-'));
const saidaMontar = execFileSync(process.execPath, [path.join(__dirname, '..', 'montar.js'), tmp]).toString();
const CHAVE = /chave de instalação: (\S+)/.exec(saidaMontar)[1];
const SITE = path.join(tmp, 'site');
const PORTA = 8700 + Math.floor(Math.random() * 200);
const URL = 'http://127.0.0.1:' + PORTA + '/';

let ok = 0, falhas = 0;
function prova(nome, cond, detalhe) {
  if (cond) { ok++; return; }
  falhas++;
  console.log('FALHA: ' + nome + (detalhe !== undefined ? ' — ' + JSON.stringify(detalhe).slice(0, 400) : ''));
}
const esperar = ms => new Promise(r => setTimeout(r, ms));
const texto = async (p, sel) => ((await p.textContent(sel)) || '').replace(/\s+/g, ' ').trim();

(async () => {
  const php = spawn('php', ['-S', '127.0.0.1:' + PORTA, '-t', SITE, path.join(__dirname, 'roteador.php')], { stdio: ['ignore', 'ignore', 'pipe'] });
  let logPhp = '';
  php.stderr.on('data', d => { logPhp += d; });
  for (let i = 0; i < 50; i++) { try { await fetch(URL + 'favicon.svg'); break; } catch (e) { await esperar(100); } }

  const b = await chromium.launch();
  const erros = [];
  async function pagina() {
    const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'pt-BR' });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com|googletagmanager\.com|plausible\.io/, r => r.fulfill({ status: 200, body: '' }));
    await ctx.route(/wa\.me/, r => r.fulfill({ status: 200, contentType: 'text/html', body: 'whatsapp' }));
    const p = await ctx.newPage();
    p.setDefaultTimeout(8000);
    p.on('pageerror', e => erros.push(e.message));
    p.on('dialog', d => d.accept());
    return p;
  }
  async function cenario(nome, fn) {
    try { await fn(); } catch (e) { prova('cenário "' + nome + '" foi até o fim', false, String(e.message).split('\n')[0]); }
  }
  async function salvo(p) { await p.waitForFunction(() => { const s = window.ARMAZEM._situacao(); return !s.pendente && !s.enviando; }, null, { timeout: 10000 }); }
  async function entrar(p, usuario, senha) {
    await p.goto(URL + 'painel.php');
    await p.fill('[name=usuario]', usuario); await p.fill('[name=senha]', senha);
    await p.click('button[type=submit]');
  }
  const publico = async () => (await fetch(URL + 'publico.php')).text();

  const vitrine = async () => {
    const js = await publico();
    const m = /window\.FANTASIAS = (.*);\n/.exec(js);
    return { js, fantasias: m ? JSON.parse(m[1]) : [] };
  };

  /* 1. Antes de instalar */
  await cenario('antes de instalar', async () => {
    prova('pacote: chave de instalação gerada (e só legível pelo servidor: ver "bloqueado: _instalacao.php")', /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(CHAVE));
    prova('vitrine antes de instalar: usa o dados.js', (await publico()).includes('ainda não instalado'));
    const r = await fetch(URL + 'painel.php', { redirect: 'manual' });
    prova('painel antes de instalar manda para o instalar.php', r.status === 302 && /instalar\.php/.test(r.headers.get('location')));
  });

  /* 2. Instalação */
  const p = await pagina();
  await cenario('instalação', async () => {
    await p.goto(URL + 'instalar.php');
    await p.fill('[name=chave]', 'AAAA-BBBB-CCCC'); await p.fill('[name=nome]', 'Néia'); await p.fill('[name=usuario]', 'neia');
    await p.fill('[name=senha]', 'senha-da-neia'); await p.fill('[name=senha2]', 'senha-da-neia');
    await p.click('button[type=submit]');
    prova('instalar: chave errada recusada', (await texto(p, '.entrar__erro')).includes('Chave de instalação errada'));
    await p.fill('[name=chave]', CHAVE.toLowerCase()); await p.fill('[name=senha]', 'senha-da-neia'); await p.fill('[name=senha2]', 'senha-da-neia');
    await p.click('button[type=submit]');
    prova('instalar: com a chave certa (sem ligar para maiúscula), instala', (await texto(p, '.entrar__ok')).includes('instalado'));
    const pv = await publico();
    prova('instalar: vitrine já mostra o acervo de exemplo', (await vitrine()).fantasias.length === 34, pv.slice(0, 120));
    const de = await fetch(URL + 'instalar.php', { redirect: 'manual' });
    prova('instalar: depois de instalado, não instala de novo', de.status === 302);
    prova('dados ficam fora da pasta pública', fs.existsSync(path.join(tmp, 'cantinho-privado', 'loja.sqlite')) && !fs.existsSync(path.join(SITE, 'privado', 'loja.sqlite')));
  });

  /* 3. Arquivos internos */
  await cenario('bloqueios', async () => {
    for (const f of ['_base.php', '_instalacao.php', '_acervo_exemplo.json', 'privado/.htaccess', '.htaccess']) {
      prova('bloqueado: ' + f, (await fetch(URL + f)).status === 403);
    }
    const semLogin = await fetch(URL + 'api.php?acao=estado', { headers: { 'X-Cantinho': '1' } });
    prova('api sem login: 401', semLogin.status === 401);
    const ruim = await fetch(URL + 'reserva.php', { method: 'POST', body: JSON.stringify({ codigo: 'x' }) });
    prova('reserva com dado inválido: 400', ruim.status === 400);
  });

  // O roteador do teste imita o .htaccess (php -S não lê .htaccess): os dois têm de dizer o mesmo.
  {
    const rot = fs.readFileSync(path.join(__dirname, 'roteador.php'), 'utf8');
    const raiz = fs.readFileSync(path.join(__dirname, '..', 'htaccess-raiz'), 'utf8');
    const fotos = fs.readFileSync(path.join(__dirname, '..', 'htaccess-fotos'), 'utf8');
    const deRaiz = /<FilesMatch "\^\((.*)\)\$">/.exec(raiz)[1];
    const deFotos = /<FilesMatch "\\\.\((.*)\)\$">/.exec(fotos)[1];
    prova('roteador do teste bloqueia o mesmo que o .htaccess da raiz', rot.includes('/^(' + deRaiz + ')$/'), deRaiz);
    prova('roteador do teste bloqueia o mesmo que o .htaccess das fotos', rot.includes('\\.(' + deFotos + ')$/'), deFotos);
    prova('pasta privada nega tudo', /Require all denied/.test(fs.readFileSync(path.join(__dirname, '..', 'htaccess-privado'), 'utf8')) && rot.includes("'/privado/'"));
  }

  /* 4. Login e painel */
  await cenario('login', async () => {
    await entrar(p, 'neia', 'errada-errada');
    prova('login: senha errada', (await texto(p, '.entrar__erro')).includes('errados'));
    await entrar(p, 'NEIA', 'senha-da-neia');
    await p.waitForSelector('#painel:not([hidden])');
    prova('painel: abre direto, com quem entrou', (await texto(p, '#sis-quem')) === 'Néia');
    prova('painel: sem troca de dia, de atendente e sem "recomeçar"', !(await p.$('#sis-dia')) && !(await p.$('#sis-operador')) && !(await p.$('#sis-zerar')));
    prova('painel: dia de trabalho é hoje', await p.evaluate(() => { const d = new Date(); return window.SIM_LOJA.dia() === d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }));
    prova('painel: acervo do servidor (34)', await p.evaluate(() => window.FANTASIAS.length === 34));
    prova('painel: sem pedidos de exemplo', await p.evaluate(() => window.SIM_LOJA.todos().length === 0));
  });

  /* 5. Dados da loja → site */
  await cenario('configurações', async () => {
    await p.click('[data-pagina="config"].sis-nav__item');
    await p.fill('[data-cfg="whatsapp"]', '(91) 98888-7777'); await p.fill('[data-cfg="cidade"]', 'Belém'); await p.fill('[data-cfg="chavePix"]', 'pix@cantinho.com');
    await p.click('#cfg-salvar');
    await salvo(p);
    prova('site: sem endereço, avisa que falta configurar no painel', await (async () => {
      const s = await pagina(); await s.goto(URL);
      const t = await texto(s, '#aviso-config'); await s.context().close();
      return t.includes('no painel (Configurações)') && t.includes('endereço');
    })());
    await p.fill('[data-cfg="endereco"]', 'Travessa São Pedro, 120');
    await p.click('#cfg-salvar');
    await salvo(p);
    const pv = await publico();
    prova('configurações: WhatsApp e cidade chegam ao site', pv.includes('"whatsapp":"5591988887777"') && pv.includes('"cidade":"Belém"'), pv.slice(-400));
  });

  /* 6. Equipe */
  await cenario('equipe', async () => {
    await p.click('#cfg-nova-pessoa');
    await p.fill('#eq-nome', 'Daiane'); await p.fill('#eq-usuario', 'daiane'); await p.fill('#eq-senha', 'curta');
    await p.click('#eq-ok');
    await p.waitForSelector('#eq-erro:not([hidden])');
    prova('equipe: senha curta recusada', (await texto(p, '#eq-erro')).includes('8 caracteres'));
    await p.fill('#eq-senha', 'senha-da-daiane'); await p.click('#eq-ok');
    await p.waitForSelector('#cfg-equipe td:has-text("Daiane")');
    prova('equipe: atendente cadastrada', (await texto(p, '#cfg-equipe')).includes('daiane'));
  });

  /* 7. Item à venda + venda só de item */
  await cenario('item à venda', async () => {
    await p.click('[data-pagina="acervo"].sis-nav__item');
    await p.click('[data-acao="novo-produto"]');
    await p.fill('#pr-nome', 'Chapéu de palha'); await p.fill('#pr-preco', '15,00'); await p.fill('#pr-estoque', '3');
    await p.click('#pr-ok');
    prova('item: cadastrado no Acervo', (await texto(p, '#sis-conteudo')).includes('Chapéu de palha'));
    await p.evaluate(() => window.SIM_LOJA.abrirCaixa(50));
    await p.click('[data-pagina="venda"].sis-nav__item');
    await p.click('[data-pdv="prod-mais"][data-v="V001"]'); await p.click('[data-pdv="prod-mais"][data-v="V001"]');
    await p.click('#pdv-pagar');
    await p.selectOption('[data-pg="forma"][data-i="0"]', 'dinheiro');
    await p.fill('[data-pg="entregue"][data-i="0"]', '50,00');
    await p.click('#pg-ok');
    prova('item: venda só do item, sem cliente, emite recibo', (await texto(p, '.sis-recibo')).includes('Chapéu de palha'));
    await p.keyboard.press('Escape');
    await salvo(p);
    const est = await (await p.context().request.get(URL + 'api.php?acao=estado', { headers: { 'X-Cantinho': '1' } })).json();
    prova('item: estoque baixou no servidor (3 − 2 = 1)', est.estado.produtos[0].estoque === 1, est.estado.produtos);
  });

  /* 8. Foto do acervo: sobe para fotos/ e aparece no site */
  await cenario('foto do acervo', async () => {
    await p.click('[data-pagina="acervo"].sis-nav__item');
    await p.locator('[data-acao="editar-fantasia"][data-id="JN05"]').click();
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAHUlEQVR4nGP8z8DAQApgIkn1qIZRDaMahpMGBgYAJ1kBH6Dd0vsAAAAASUVORK5CYII=', 'base64');
    await p.setInputFiles('#cad-arquivos', { name: 'foto.png', mimeType: 'image/png', buffer: png });
    await p.waitForSelector('#cad-fotos img');
    await p.click('#cad-ok');
    await salvo(p);
    const v = await vitrine();
    const jn = v.fantasias.find(f => f.id === 'JN05') || {};
    const url = /^fotos\/[a-f0-9]{64}\.jpg$/.test((jn.fotos || [])[0]) && jn.fotos[0];
    prova('foto: vira arquivo em fotos/ (não data:) no estado e na vitrine', !!url && !v.js.includes('data:image'), jn.fotos);
    prova('foto: abre pelo site', !!url && (await fetch(URL + url)).status === 200);
    const site = await pagina();
    await site.goto(URL);
    prova('site: mostra a foto nova', (await site.locator('.cartao[data-id="JN05"] img').count()) === 1);
    await site.context().close();
  });

  /* 9. Foto de vistoria: fechada */
  await cenario('foto de vistoria', async () => {
    const r = await p.evaluate(async () => {
      const cv = document.createElement('canvas'); cv.width = 8; cv.height = 8;
      const res = await fetch('api.php?acao=foto', { method: 'POST', headers: { 'X-Cantinho': '1' }, body: JSON.stringify({ dados: cv.toDataURL('image/jpeg'), publica: false }) });
      return res.json();
    });
    prova('vistoria: endereço protegido', /^api\.php\?acao=ver-foto&f=[a-f0-9]{64}\.jpg$/.test(r.url), r);
    prova('vistoria: com senha abre', (await p.context().request.get(URL + r.url)).status() === 200);
    prova('vistoria: sem senha não abre', (await fetch(URL + r.url)).status === 401);
    prova('vistoria: não fica na pasta pública', !fs.readdirSync(path.join(SITE, 'fotos')).some(f => r.url.endsWith(f)));
    const html = await (await fetch(URL + 'api.php?acao=foto', { method: 'POST', headers: { 'X-Cantinho': '1' }, body: '{}' })).status;
    prova('foto sem login: recusada', html === 401);
    // O servidor não aceita estado com foto ainda embutida (pesaria o banco e iria para a vitrine).
    const embutida = await p.evaluate(async () => {
      const r = await fetch('api.php?acao=salvar', { method: 'POST', headers: { 'X-Cantinho': '1' },
        body: JSON.stringify({ versao: window.ARMAZEM._situacao().versao, estado: { pedidos: [{ vistorias: { retirada: { fotos: { frente: 'data:image/jpeg;base64,AAAA' } } } }] }, vitrine: {} }) });
      return [r.status, (await r.json()).erro];
    });
    prova('servidor recusa estado com foto não enviada', embutida[0] === 400 && /Foto sem enviar/.test(embutida[1]), embutida);
    // Sem o cabeçalho do painel (formulário ou script de outro site), mesmo com o cookie: recusado.
    const semCab = await p.context().request.post(URL + 'api.php?acao=senha', { data: { atual: 'x', nova: 'yyyyyyyy' } });
    prova('pedido sem o cabeçalho do painel é recusado (CSRF)', semCab.status() === 403);
  });

  /* 10. Reserva pelo site → fila → pedido no painel */
  await cenario('reserva pelo site', async () => {
    const site = await pagina();
    await site.goto(URL);
    prova('site: com WhatsApp configurado, sem aviso de configuração', !(await site.isVisible('#aviso-config')));
    const festa = await site.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 40); while (d.getDay() !== 6) d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10); });
    await site.fill('#busca-data', festa); await site.locator('#busca-data').dispatchEvent('change');
    await site.locator('.cartao[data-id="JN05"]').click();
    await site.locator('.tam:not(.tam--esgotado) input + span').first().click();
    const [popup] = await Promise.all([site.context().waitForEvent('page'), site.click('#botao-reservar')]);
    const href = decodeURIComponent(popup.url());
    const cod = (/Código da reserva: (S-[A-Z0-9]{5})/.exec(href) || [])[1];
    prova('site: mensagem do WhatsApp leva o código da reserva', !!cod, href);
    await esperar(400);
    const unidade = await site.evaluate(() => window.FantasiaApp.ultimoPedido().unidade);
    prova('fila: a peça fica ocupada na vitrine antes do painel importar', (await publico()).includes('"unidade":"' + unidade + '"'));
    // painel pergunta ao servidor e importa
    await p.evaluate(() => window.ARMAZEM._perguntar());
    await p.waitForFunction(c => window.SIM_LOJA.todos().some(x => x.codigoSite === c), cod, { timeout: 10000 });
    await salvo(p);
    const ped = await p.evaluate(c => window.SIM_LOJA.todos().find(x => x.codigoSite === c), cod);
    prova('painel: reserva do site virou pedido aguardando sinal', ped.status === 'pendente' && ped.itens[0].fantasia === 'JN05');
    const est = await (await p.context().request.get(URL + 'api.php?acao=estado', { headers: { 'X-Cantinho': '1' } })).json();
    prova('fila: importada sai da fila', est.reservas.length === 0, est.reservas);
    await p.click('[data-pagina="inicio"].sis-nav__item');
    prova('painel: Início mostra o código do site', (await texto(p, '#sis-conteudo')).includes(cod));
    await site.context().close();
  });

  /* 11. Dois computadores ao mesmo tempo */
  await cenario('conflito', async () => {
    const q = await pagina();
    await entrar(q, 'daiane', 'senha-da-daiane');
    await q.waitForSelector('#painel:not([hidden])');
    prova('atendente: entra e não vê Configurações', (await texto(q, '#sis-quem')) === 'Daiane' && !(await q.isVisible('[data-pagina="config"].sis-nav__item')));
    const proibido = await q.evaluate(async () => (await fetch('api.php?acao=equipe', { headers: { 'X-Cantinho': '1' } })).status);
    prova('atendente: equipe e cópia de segurança só da dona (servidor)', proibido === 403 && (await q.context().request.get(URL + 'api.php?acao=backup')).status() === 403);
    // Néia salva primeiro; Daiane, com a versão velha, tenta salvar depois
    await p.evaluate(() => window.SIM_LOJA.salvarProduto({ __novo: true, nome: 'Tiara de flores', preco: 12, estoque: 4 }));
    await salvo(p);
    let alerta = '';
    q.removeAllListeners('dialog');
    q.on('dialog', d => { alerta = d.message(); d.accept(); });
    await q.evaluate(() => window.SIM_LOJA.salvarCliente({ nome: 'Rita Prado', cpf: '111.444.777-35', whatsapp: '(91) 95555-4444', email: '', rg: '',
      endereco: { cep: '66000000', rua: 'Rua A', numero: '1', bairro: 'Centro', cidade: 'Belém', uf: 'PA' }, marketing: false, avisoPrivacidade: true }));
    await q.waitForFunction(() => window.SIM_LOJA.produtos().some(x => x.nome === 'Tiara de flores'), null, { timeout: 10000 });
    prova('conflito: quem salvou depois recebe aviso e a tela recarrega com o do servidor', alerta.includes('Outro computador') && await q.evaluate(() => window.SIM_LOJA.produtos().length === 2), [alerta, await q.evaluate(() => window.SIM_LOJA.produtos().map(x => x.nome))]);
    prova('conflito: nada do primeiro se perdeu', (await (await p.context().request.get(URL + 'api.php?acao=estado', { headers: { 'X-Cantinho': '1' } })).json()).estado.produtos.length === 2);
    // e a novidade chega sozinha ao outro computador
    await p.evaluate(() => window.SIM_LOJA.ajustarEstoque('V002', 1, 'teste'));
    await salvo(p);
    await q.evaluate(() => window.ARMAZEM._perguntar());
    await q.waitForFunction(() => window.SIM_LOJA.produtoPorId('V002').estoque === 5, null, { timeout: 10000 });
    prova('sincronia: mudança de um computador aparece no outro', true);
    // dona desliga o acesso: a sessão da atendente cai
    await p.evaluate(async () => {
      const l = await window.ARMAZEM.equipe_listar();
      const d = l.find(u => u.usuario === 'daiane');
      await window.ARMAZEM.equipe_salvar({ id: d.id, nome: d.nome, papel: 'atendente', ativo: false, senha: '' });
    });
    const st = await q.evaluate(async () => (await fetch('api.php?acao=estado', { headers: { 'X-Cantinho': '1' } })).status);
    prova('acesso desligado: a sessão cai na hora', st === 401);
    await q.context().close();
  });

  /* 12. Cópia de segurança e restaurar */
  await cenario('cópia de segurança', async () => {
    const r = await p.context().request.get(URL + 'api.php?acao=backup');
    const copia = await r.json();
    prova('cópia: baixa com estado e equipe, sem senhas', r.status() === 200 && copia.estado.produtos.length === 2 && copia.equipe.length === 2 && !JSON.stringify(copia).includes('$2y$'));
    await p.evaluate(() => window.SIM_LOJA.salvarProduto({ __novo: true, nome: 'Meia-calça', preco: 9, estoque: 2 }));
    await salvo(p);
    await p.click('[data-pagina="config"].sis-nav__item');
    await p.setInputFiles('#cfg-restaurar', { name: 'copia.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(copia)) });
    await p.waitForURL(/painel\.php/);
    await p.waitForFunction(() => window.SIM_LOJA && window.SIM_LOJA.produtos().length === 2, null, { timeout: 10000 });
    prova('restaurar: volta ao estado da cópia', await p.evaluate(() => !window.SIM_LOJA.produtos().some(x => x.nome === 'Meia-calça')));
  });

  /* 13. Limite de tentativas de login: por usuário (5) e por endereço (20) */
  await cenario('limite de login', async () => {
    const z = await pagina();
    for (let i = 0; i < 5; i++) await entrar(z, 'neia', 'chute-' + i);
    await entrar(z, 'neia', 'senha-da-neia');
    prova('login: depois de 5 erros, nem a senha certa entra por um tempo', (await texto(z, '.entrar__erro')).includes('Muitas tentativas'));
    await entrar(z, 'daiane', 'senha-da-daiane');
    prova('login: o bloqueio é por usuário (outro usuário ainda responde)', (await texto(z, '.entrar__erro')).includes('desligado'));
    // 1 erro no começo + 5 acima = 6; mais 14 usuários diferentes chegam a 20 do mesmo endereço
    for (let i = 0; i < 14; i++) await entrar(z, 'chute' + i, 'qualquer-coisa');
    await entrar(z, 'daiane', 'senha-da-daiane');
    prova('login: 20 erros do mesmo endereço, trocando de usuário, também bloqueiam', (await texto(z, '.entrar__erro')).includes('Muitas tentativas'));
    await z.context().close();
  });

  /* 14. Sair */
  await cenario('sair', async () => {
    await p.click('#sis-sair');
    await p.waitForSelector('[name=usuario]');
    const st = await p.evaluate(async () => (await fetch('api.php?acao=estado', { headers: { 'X-Cantinho': '1' } })).status);
    prova('sair: encerra a sessão', st === 401);
  });

  await b.close();
  php.kill();
  const avisosPhp = logPhp.split('\n').filter(l => /PHP (Warning|Fatal|Parse|Deprecated|Notice)/.test(l));
  prova('PHP sem avisos nem erros', !avisosPhp.length, avisosPhp);
  prova('nenhum erro de JavaScript nas páginas', !erros.length, erros);
  console.log((falhas ? 'REPROVADO' : 'OK') + ' — ' + ok + ' provas do sistema (PHP + navegador) aprovadas, ' + falhas + ' falhas');
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
