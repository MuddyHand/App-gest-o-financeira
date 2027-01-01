# Gestão financeira

App para Windows que lê extratos bancários em PDF e lança os movimentos sozinha, com categoria. Os dados ficam num ficheiro no computador e a app não usa a internet.

## Usar

1. Corre `Gestao-Financeira-Instalar.exe`. Não pede permissões de administrador e cria um atalho no ambiente de trabalho.
2. Carrega em **Inserir extratos em PDF** ou arrasta os ficheiros para a janela.

O instalador não tem assinatura digital paga, por isso o Windows pode avisar que o editor é desconhecido.

## Como lê os extratos

Reconhece a CGD, o Banco Montepio e o Millennium bcp. Considera só a tabela de movimentos; do resto do extrato usa apenas o nome do banco e, se as datas não trouxerem o ano, o período. Lê cada linha "data, descrição, valor, saldo" e usa o saldo para confirmar o valor e o sinal. Se tudo bate certo, os movimentos entram logo. Se não, mostra-os para confirmares.

- Repetir um extrato, ou inserir dois com dias em comum, não duplica movimentos.
- Quando entra um movimento que a app não reconhece, pergunta a categoria e a descrição. A resposta fica na **Biblioteca** e é usada nos extratos seguintes.
- Nas transferências a app pergunta uma a uma, porque a mesma pessoa pode corresponder a coisas diferentes. Editar um movimento só muda esse, a não ser que peças para aplicar aos outros.
- Transferências entre dois dos teus bancos não contam como despesa nem receita.
- PDFs digitalizados (imagem) não são lidos.

**Os formatos foram testados só com extratos inventados**, feitos a partir de exemplos do aspeto das tabelas. Se um extrato não for bem lido, a app cria um relatório em que letras e números são trocados por A e 9.

## Dados

Em `%LOCALAPPDATA%\Gestao Financeira Dados`: `dados.json` e a versão anterior, `dados-anterior.json`. Ao abrir uma versão nova pela primeira vez, a app guarda também uma cópia dos dados como estavam. O ficheiro não está cifrado. Desinstalar a app não o apaga.

Este repositório é público: nunca lhe juntes extratos ou cópias de segurança reais.

## Desenvolver

`npm install`, `npm start` para abrir, `npm test` para as regras e a leitura, `npm run e2e` para a app completa, `npm run exe` para criar o instalador.

O leitor de PDF é o pdf.js 4.10.38 (Apache 2.0), incluído em `app/vendor`. O tipo de letra é o Figtree (OFL), em `app/fontes`. Os ícones foram desenhados para esta app.
