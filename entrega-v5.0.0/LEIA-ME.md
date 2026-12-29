# V5.0.0 — instalação

As duas linhas viraram uma. São **15 arquivos**: cole cada um no arquivo de
mesmo nome no editor do Apps Script.

## Atenção ao nome dos arquivos

O Apps Script diferencia maiúsculas. Um deles está em minúsculo:

    app_js_preventiva      <- minúsculo, como já estava na sua planilha

Se o nome não bater com o `include()` do App.html, a página inteira para de
abrir. Por isso eu NÃO renomeei: renomear no editor é um passo que, esquecido,
derruba tudo.

## Ordem

1. Cole os 15 arquivos.
2. Salve.
3. Rode **"Instalar / atualizar sistema"** pelo menu da planilha (não pelo
   editor — função de app da web executada no editor não tem sessão).
4. **Implantar → Gerenciar implantações → editar → Nova versão.** Sem isso o
   app da web continua servindo o código antigo.

## O que o Instalar cria

Três abas novas: **Paletes Mensal**, **Plano de Manutenção** e
**Manutenções Realizadas**. As duas últimas já existiam na sua planilha, criadas
por fora; agora passam a ser protegidas, entrar no backup e ser limpas pelo
"Zerar sistema" na medida certa — a manutenção realizada sai com o movimento, o
plano só no apagamento completo.

## O que mudou para quem usa

- **📦 Paletes por loja** passa a funcionar (o servidor dela não existia).
- **🔧 Manutenção preventiva** e **🗄️ Arquivar anos antigos** passam a abrir
  (faltava uma linha de `include`).
- O **documento do fechamento** aceita competência anterior, saindo da
  fotografia do mês fechado.
- O **alerta diário** não manda mais e-mail quando ele próprio falha ao apurar.

## Conferir depois de instalar

Aba **Parâmetros**, célula **A2**: deve dizer `Código V5.0.0`.
