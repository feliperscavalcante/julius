# Changelog

Todas as mudanças relevantes do projeto são registradas aqui.
O formato segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o versionamento segue [SemVer](https://semver.org/lang/pt-BR/).

## [Não lançado]

### Corrigido

- Gesto de voltar do celular fechava o app com um formulário ou menu aberto: agora fecha só a janela de cima. No app instalado, sair pela primeira tela pede um segundo "voltar".
- Tabela oculta do gráfico do resumo deixava a página mais larga que a tela do celular.
- Botões de excluir e principais legíveis ao passar o mouse no modo escuro.
- Erro de permissão ao salvar: projetos novos do Supabase exigem GRANT explícito nas tabelas (migração 5). Os testes locais agora simulam esse comportamento.
- Campos de valor: máscara de moeda com dígitos entrando pela direita, separador de milhar e centavos automáticos, teclado numérico no celular e botão de sinal para saldo negativo.
- Erros de carregamento agora aparecem na tela inicial com orientação, em vez de telas vazias.

### Melhorado

- Formulário de lançamento em linhas, em tela cheia no celular, com Salvar no topo na cor do tipo, sem abrir o teclado sozinho e com "Mais informações".
- Lista de lançamentos mostra a categoria com a principal e destaca pendentes vencidos.
- Avisos de confirmação ao salvar e excluir, com "Desfazer" para lançamentos e pagamentos.
- Diálogo próprio de confirmação no lugar da janela do navegador.
- Botão Salvar fixo no rodapé dos formulários.
- Busca por descrição em todos os meses e filtros por tipo, conta/cartão e categoria.
- Roteiro de primeiros passos no dashboard.
- Ícones desenhados na navegação e nos controles.
- Menu de perfil no cabeçalho.
- Sugestões de descrição com a categoria usada antes.
- Opção de ocultar valores, salva na conta.
- Troca de abas instantânea: dados principais pré-carregados em paralelo após o login e mantidos em cache por 5 minutos.
- Esqueleto de carregamento no lugar do texto "Carregando...".
- Cabeçalho sem efeito de desfoque, mais leve em celulares.

### Adicionado

- Lembretes de vencimento por notificação (migração 9 e função `lembretes`): resumo diário às 9h com o que vence em 2 dias, hoje ou está atrasado. Configuração em `docs/lembretes.md`.
- Menu no botão "+": Transferência, Receita, Despesa e Despesa no cartão.
- Vencidas de meses anteriores no topo da lista do mês atual.
- App instalável: ícones novos, atalhos no ícone (Novo lançamento, Lançamentos, Calendário), botão de instalar e aviso de nova versão.
- Aviso de sem internet.
- Dia do pagamento (migração 8): saldo e extrato contam no dia em que foi pago; orçamento e relatórios seguem a data do lançamento. Marcar como pago pergunta o dia.
- Calendário mensal com receitas, despesas, pendências e vencimentos de fatura de cada dia.
- Resumo personalizável: mostrar, ocultar e reordenar blocos arrastando, salvo na conta.
- Limite total, usado e disponível de todos os cartões (tela de cartões e resumo).
- Despesas do mês separadas em fixas, parceladas e avulsas, com o total de parcelas a vencer.
- Saldo final de cada conta em meses passados e previsto em meses futuros.
- Resumo navegável por mês: saldo inicial, saldo hoje e previsto no fim do mês, com linha diária (realizado × previsto).
- Previsto por conta, aviso de despesas pendentes, taxa de economia do mês, últimas despesas e cartão de orçamentos no resumo.
- Orçamentos mensais por categoria (migração 7), com cópia do mês anterior e alerta ao passar de 80%.
- Menu lateral (gaveta no celular, fixo no computador) e botão "+" de novo lançamento em todas as telas.
- Preferências: tema automático, claro ou escuro, e seis cores de destaque.
- Pontos de restauração: criar, baixar como arquivo, importar, restaurar (com cópia automática antes e opção de desfazer) e cópia automática semanal.
- Objetivos com progresso pelo saldo de uma conta e quanto guardar por mês até a data.
- Relatórios por período: despesas/receitas por categoria, receitas × despesas mês a mês, extrato de conta (com saldo linha a linha) ou de cartão, e histórico de faturas.
- Exportação dos relatórios em CSV, Excel (.xlsx) e PDF (pela impressão do navegador).
- Tela de compartilhamento: compartilhar por e-mail (somente leitura), remover acesso, ver as finanças compartilhadas comigo e sair do compartilhamento.
- Modo de visualização somente leitura, com faixa de aviso e botão para voltar às minhas finanças.
- Alterar senha pelo menu de perfil.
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
