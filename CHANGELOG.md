# Changelog

Todas as mudanças relevantes do projeto são registradas aqui.
O formato segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o versionamento segue [SemVer](https://semver.org/lang/pt-BR/).

## [Não lançado]

### Corrigido

- Erro de permissão ao salvar: projetos novos do Supabase exigem GRANT explícito nas tabelas (migração 5). Os testes locais agora simulam esse comportamento.
- Campos de valor: máscara de moeda com dígitos entrando pela direita, separador de milhar e centavos automáticos, teclado numérico no celular e botão de sinal para saldo negativo.
- Erros de carregamento agora aparecem na tela inicial com orientação, em vez de telas vazias.

### Melhorado

- Troca de abas instantânea: dados principais pré-carregados em paralelo após o login e mantidos em cache por 5 minutos.
- Esqueleto de carregamento no lugar do texto "Carregando...".
- Cabeçalho sem efeito de desfoque, mais leve em celulares.

### Adicionado

- Dashboard na tela inicial: saldo atual e previsto para o fim do mês, resumo do mês, vencimentos dos próximos 15 dias, faturas, despesas por categoria e gráfico de receitas e despesas dos últimos 6 meses (com tabela).

- Estrutura inicial com Vite, React, TypeScript, Tailwind CSS e PWA.
- Utilitários de valores em centavos (formatação, leitura e divisão em parcelas) com testes.
- Schema do banco: perfis, contas, categorias, cartões de crédito, lançamentos, objetivos, preferências e pontos de restauração.
- Políticas RLS e compartilhamento somente leitura entre usuários, com testes em Postgres local.
- Login, cadastro, recuperação de senha e saída, com mensagens em português.
- Contas com saldo atual, arquivamento e saldo total.
- Categorias e subcategorias, com 14 categorias padrão criadas no cadastro.
- Lançamentos por mês: receitas, despesas e transferências, fixos mensais e parcelados, pago ou pendente.
- Edição e exclusão de séries (só este ou este e os próximos).
- Cartões de crédito com limite disponível, fechamento e vencimento.
- Faturas por mês com status (aberta, fechada, paga, vencida), compras, estornos e pagamentos parciais ou totais.
- Compras no cartão à vista ou parceladas, com a fatura calculada pela data e opção de escolher outra.
- Faturas a pagar na tela inicial.
- Navegação inferior no celular e superior no computador.
- CI no GitHub Actions (lint, testes e build) e deploy automático no GitHub Pages.
