# Gestão financeira

App para Windows que lê extratos bancários em PDF e Excel e lança os movimentos sozinha, com categoria. Os dados ficam num ficheiro cifrado no computador e a app não usa a internet.

## Usar

1. Corre `Gestao-Financeira-Instalar.exe`. Não pede permissões de administrador e cria um atalho no ambiente de trabalho.
2. Carrega em **Inserir extratos** ou arrasta os ficheiros para a janela.

O instalador não tem assinatura digital paga, por isso o Windows pode avisar que o editor é desconhecido.

## Como lê os extratos

Reconhece a CGD, o Banco Montepio e o Millennium bcp. Considera só a tabela de movimentos; do resto do extrato usa apenas o nome do banco, o número da conta (para saber a que conta pertence; fica só nos dados cifrados) e, se as datas não trouxerem o ano, o período. Lê cada linha "data, descrição, valor, saldo" e usa o saldo para confirmar o valor e o sinal. Se tudo bate certo, os movimentos entram logo. Se não, mostra-os para confirmares.

- Repetir um extrato, ou inserir dois com dias em comum, não duplica movimentos.
- Quando entra um movimento que a app não reconhece, pergunta a categoria e a descrição. A resposta fica na **Biblioteca** e é usada nos extratos seguintes.
- Nas transferências a app pergunta uma a uma, porque a mesma pessoa pode corresponder a coisas diferentes. Editar um movimento só muda esse, a não ser que peças para aplicar aos outros.
- Em **Movimentos**, "Selecionar" permite apagar vários de uma vez, ou todos os que passam nos filtros.
- Transferências entre dois dos teus bancos não contam como despesa nem receita.
- O ActivoBank entra em Excel (`.xlsx`, `.xls` ou `.csv`), com as colunas Data Lanc., Data Valor, Descrição, Valor e Saldo. Se o ficheiro não disser o banco, a app pergunta a conta. Macros, fórmulas e ligações do ficheiro nunca correm.
- **Cartão de crédito:** o pagamento mensal fica sozinho na categoria "Cartão Visa". No pagamento mensal que sai da conta, "Desmembrar com o extrato do cartão" troca-o pelas compras, se o total bater certo. "Desmembrar à mão" faz o mesmo com compras escritas por ti, e o que faltar fica em "Cartão Visa" até completares. As compras contam no dia do pagamento, e a data de cada uma fica à vista. O pagamento continua a contar para o saldo, mas não como despesa. Dá para anular. Lê o extrato do cartão do Banco Montepio em PDF, e conta só as colunas em euros.
- PDFs digitalizados (imagem) não são lidos.

**Os formatos foram testados só com extratos inventados**, feitos a partir de exemplos do aspeto das tabelas. Se um extrato não for bem lido, a app cria um relatório em que letras e números são trocados por A e 9.

## Planear

- **Objetivos:** poupança mensal e anual, em euros ou em percentagem do rendimento do mês. Na anual, a app reparte o que falta pelos meses, com mais peso nos meses em que costuma sobrar mais, e deixa fixar valores. Alertas por categoria, grupo ou total, por mês ou ano, em euros, em percentagem do rendimento ou do orçamento anual.
- **Tendências:** evolução por categoria ou grupo e sugestões de poupança. As despesas marcadas como obrigatórias ficam de fora das sugestões.
- **Saldo por conta:** o do último extrato, mais os movimentos que entraram depois. Pode ser acertado à mão.
- **Subcategorias:** opcionais, dentro de cada categoria. Escolhem-se num movimento, em vários de uma vez ou na Biblioteca, e mostram a divisão da categoria no Resumo, em Movimentos e em Tendências.
- **Várias contas no mesmo banco:** cada uma com nome, saldo e filtro próprios. Ao inserir um extrato, a app reconhece a conta pelo número ou pergunta. Um extrato já inserido pode passar para outra conta, em Categorias. Ao eliminar uma conta, os movimentos passam para outra ou são apagados.
- **Saldo inicial:** um valor e uma data por conta, sem criar movimento. Um extrato com saldo mais recente prevalece.
- **Receitas no mês seguinte:** opção, desligada de início, para quem recebe no fim do mês. Muda o Resumo por mês ou ano, objetivos, tendências e alertas; não muda datas nem saldos.
- **Entre contas próprias:** cada transferência são dois movimentos ligados, a saída de uma conta e a entrada na outra. Mexe nos dois saldos e não conta como receita nem despesa.
- **Movimentos escritos à mão:** indicam a conta de onde sai ou onde entra o dinheiro. Se o movimento vier depois num extrato dessa conta, não fica duplicado.
- **Investimentos:** quantidades, preços e câmbios escritos à mão, por corretora, com mapa de calor e dividendos (bruto, imposto retido e câmbio do dia). Os dividendos não somam às receitas. A app não consulta cotações.

## Dados e segurança

Em `%LOCALAPPDATA%\Gestao Financeira Dados`: `dados.cofre`, a versão anterior (`dados-anterior.cofre`) e uma cópia de quando abriste cada versão nova da app. Desinstalar a app não os apaga.

- Tudo fica cifrado (AES-256-GCM) com uma chave aleatória, que só se obtém com a palavra-passe ou com o código de recuperação (scrypt, N=2^17, r=8, p=1). Sem nenhum dos dois, os dados não se recuperam.
- Ao atualizar da versão 1.4 ou anterior, os ficheiros `.json` legíveis são cifrados, verificados e só depois apagados. Num SSD, apagar não garante que nada se recupere com ferramentas próprias.
- A app bloqueia ao fim de 5 minutos sem uso, e quando o Windows bloqueia ou adormece.
- A impressão digital é opcional e usa o Windows Hello: a chave vem de uma assinatura que o Windows só faz depois de confirmar quem é. O Windows aceita também o PIN ou o rosto.
- As cópias de segurança (`.cofre`) vão cifradas com a palavra-passe desse momento. O ficheiro para Excel (`.csv`) não vai cifrado.
- Não protege de programas maliciosos já instalados no computador, nem de quem o use com a app aberta.

Este repositório é público: nunca lhe juntes extratos ou cópias de segurança reais.

## Desenvolver

`npm install`, `npm start` para abrir, `npm test` para as regras e a leitura, `npm run e2e` para a app completa, `npm run exe` para criar o instalador. Em Windows, `hello/compilar.ps1` cria o `hello.exe` antes disso; sem ele, a app funciona só com a palavra-passe.

O leitor de PDF é o pdf.js 4.10.38 (Apache 2.0), incluído em `app/vendor`. O tipo de letra é o Figtree (OFL), em `app/fontes`. Os ícones foram desenhados para esta app.
