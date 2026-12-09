# Julius

Controle de finanças pessoais com contas, cartões de crédito, faturas e dashboard. PWA sincronizado entre celular e computador, com Supabase.

**App:** https://feliperscavalcante.github.io/julius/

## Funcionalidades

### Fase 1 (em desenvolvimento)

- [x] Login com e-mail e senha
- [x] Contas (corrente, poupança, carteira, investimento)
- [x] Categorias e subcategorias de receitas e despesas
- [x] Lançamentos únicos, fixos e parcelados
- [x] Cartões de crédito com fechamento, vencimento e faturas
- [x] Dashboard com resumo mensal e gráficos
- [x] Compartilhamento somente leitura entre usuários
- [x] Instalação no celular e no computador (PWA), com atalhos e aviso de nova versão

### Fase 2 (concluída)

- [x] Objetivos financeiros ligados ao saldo de uma conta
- [x] Relatórios por período com exportação (CSV, Excel e PDF)

### Fase 3 (concluída)

- [x] Personalização: tema claro, escuro ou automático e cor de destaque
- [x] Pontos de restauração: backup, download, importação e restauração segura

### Fase 4 (concluída)

- [x] Menu lateral no lugar da barra do rodapé e botão "+" em todas as telas
- [x] Orçamentos mensais por categoria, com alerta ao passar de 80%
- [x] Resumo navegável por mês: saldo inicial, atual e previsto, previsto por conta, pendências e últimas despesas
- [x] Limite total dos cartões, despesas fixas × parceladas e parcelas a vencer
- [x] Resumo personalizável (mostrar, ocultar e reordenar blocos)
- [x] Calendário mensal de lançamentos e vencimentos
- [x] Dia do pagamento separado da data do lançamento (saldo × orçamento)
- [x] Lembretes de vencimento por notificação ([configuração](docs/lembretes.md))

## Stack

| Camada               | Tecnologia                      |
| -------------------- | ------------------------------- |
| Interface            | React, TypeScript, Vite         |
| Estilo               | Tailwind CSS                    |
| App instalável       | vite-plugin-pwa                 |
| Dados e autenticação | Supabase (Postgres com RLS)     |
| Testes               | Vitest                          |
| Hospedagem           | GitHub Pages com GitHub Actions |

## Segurança dos dados

- Cada usuário só edita os próprios dados. Isso é garantido pelas políticas RLS do Postgres, não pela interface.
- O compartilhamento é sempre somente leitura.
- O código usa apenas a chave publishable do Supabase. A chave `service_role` nunca entra no repositório.
- Valores monetários são guardados em centavos inteiros para evitar erros de arredondamento.

## Como rodar localmente

Requisitos: Node.js 20 ou superior.

```bash
git clone https://github.com/feliperscavalcante/julius.git
cd julius
npm install
cp .env.example .env.local   # preencha com os dados do seu projeto Supabase
npm run dev
```

### Scripts

| Comando           | O que faz                                             |
| ----------------- | ----------------------------------------------------- |
| `npm run dev`     | Servidor de desenvolvimento                           |
| `npm run build`   | Verifica tipos e gera a versão de produção em `dist/` |
| `npm test`        | Roda os testes                                        |
| `npm run lint`    | Verifica o código com oxlint                          |
| `npm run preview` | Serve a versão de produção localmente                 |

## Banco de dados

As migrações ficam em `supabase/migrations/` e devem ser aplicadas em ordem, pelo SQL Editor do Supabase ou pela Supabase CLI. Detalhes em [`docs/banco-de-dados.md`](docs/banco-de-dados.md).

## Estrutura de pastas

```
julius/
├── .github/workflows/    # CI e deploy no GitHub Pages
├── docs/                 # Documentação do projeto
├── public/               # Ícones e arquivos estáticos
├── src/
│   ├── components/       # Componentes reutilizáveis de interface
│   ├── features/         # Módulos por funcionalidade: telas, consultas e regras
│   │                     # (accounts, auth, backups, cards, categories, dashboard, goals,
│   │                     # reports, settings, sharing, transactions)
│   ├── lib/              # Utilitários (cliente Supabase, dinheiro, datas)
│   ├── pages/            # Telas que não pertencem a uma funcionalidade (ex.: Mais)
│   └── types/            # Tipos compartilhados
└── supabase/
    └── migrations/       # Scripts SQL do banco, em ordem
```

## Padrão de commits

O projeto segue [Conventional Commits](https://www.conventionalcommits.org/pt-br/):

- `feat:` nova funcionalidade
- `fix:` correção de bug
- `docs:` documentação
- `chore:` configuração e manutenção
- `refactor:` mudança de código sem alterar comportamento
- `test:` testes

As mudanças de cada versão ficam no [`CHANGELOG.md`](CHANGELOG.md).
