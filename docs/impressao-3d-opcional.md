# Impressão 3D opcional no administrador

O painel restaurado permanece como base. A função começa desativada e pode ser
ativada em **Configurações → Conta → Impressão 3D** por um administrador.

- O Dashboard, Transações, Analytics, mapa de receitas e relatórios continuam
  recebendo o histórico completo. Não há corte por data nem reclassificação em lote.
- Novos lançamentos recebem `iptv` por padrão; o formulário 3D grava
  `printing_3d`. Registros antigos mantêm `activity = NULL`, inclusive ao editar.
- A preferência `cashflow_printing_3d` fica nos metadados da própria conta de
  autenticação. É uma preferência de apresentação; a permissão continua sendo
  validada por `public.is_admin()` e pelas políticas RLS existentes.
- Desativar esconde a aba, o resumo e a criação de lançamentos 3D. Não apaga,
  reclassifica ou exclui valores dos totais. O administrador ainda pode editar os
  lançamentos 3D já existentes pelo histórico geral.
- Vendas 3D não têm servidor nem movimentação de créditos. O banco já possui as
  colunas `activity` e `printing_details` e as restrições correspondentes.
- A edição manual mantém os vínculos, créditos, snapshots de custos, atividade e
  metadados originais. Campos omitidos em uma atualização não apagam dados salvos.
- O formulário manual e o formulário 3D aguardam a confirmação da gravação,
  conservam os campos em caso de falha e bloqueiam envio duplicado enquanto salvam.
  A edição manual atualiza a lista sem desmontar a tela nem perder o mês escolhido.

## Validação

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm test:printing
npm ci --ignore-scripts --prefix tests/database
npm test --prefix tests/database
pnpm build
```

Os testes de banco usam PostgreSQL em memória com dados sintéticos e reproduzem
as permissões existentes. Nenhum teste acessa ou grava dados de produção.

`tests/preview/prepare.mjs` prepara uma cópia separada para revisão visual, usando
o componente completo do Dashboard com um cliente de dados fictícios. Exclui
credenciais, arquivos de ambiente, memória e metadados Git. Essa cópia não é um
destino de publicação. Em máquinas sem as fontes Google, usa Arial na prévia;
o aplicativo mantém Geist.

O projeto restaurado tem diagnósticos TypeScript anteriores a esta alteração e
`ignoreBuildErrors` já estava ativado. A validação compara a mesma configuração e
os tipos de rotas gerados nas duas versões; não há novos diagnósticos nas mudanças.

## Publicação e retorno

Esta alteração não exige nova migração nem atualização dos dados financeiros.
Publicar somente depois da validação do proprietário. Para ocultar a função,
desativar a opção na conta; não restaurar um backup antigo sobre o banco atual.
Um retorno de código deve manter os lançamentos existentes e as colunas do banco.

## Vendas pagas com vários itens

O formulário novo aceita número do orçamento, cliente, pagamento (Pix por padrão)
e até 50 linhas com peça, categoria, quantidade inteira e valor unitário.
O total é calculado em centavos e gravado em uma única transação. Não há contas a
receber nem saldo de orçamento: o proprietário lança somente após o pagamento.

As categorias de peças/vendas e despesas são configuráveis separadamente na
conta do administrador. Guardam-se como preferência `cashflow_printing_categories`
nos metadados da própria conta, sem usar esses metadados para autorização e sem
substituir a preferência de ativação. As categorias salvas nos itens são cópias
dos nomes da época da venda; renomear/remover opções não altera vendas antigas.

Itens e orçamento usam o JSON `printing_details` existente, sem migração:
`saleVersion: 1`, `paymentStatus: 'paid'`, `quoteNumber` e `items`.
Os lançamentos anteriores sem itens continuam abrindo no formato original.
Somente a ação explícita "Detalhar itens desta venda" inicia a composição,
exigindo quantidade e preço para cada linha; não são inferidos consumos ou
quantidades antigas.

O ranking divide a receita pelos itens, sem repetir o valor da transação.
Quando há vendas antigas sem quantidade do mesmo produto, o ranking avisa que
a quantidade não foi registrada em todas as vendas. O histórico geral também
permite buscar pelo número do orçamento, cliente e nome das peças.

O catálogo de produtos, parâmetros de impressão e consumo de filamentos fica
para uma etapa futura. Nenhum orçamento é criado automaticamente pelo formulário.
