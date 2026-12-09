# Changelog

Todas as mudanças relevantes do projeto são registradas aqui.
O formato segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o versionamento segue [SemVer](https://semver.org/lang/pt-BR/).

## [Não lançado]

### Adicionado

- Estrutura inicial com Vite, React, TypeScript, Tailwind CSS e PWA.
- Utilitários de valores em centavos (formatação, leitura e divisão em parcelas) com testes.
- Schema do banco: perfis, contas, categorias, cartões de crédito, lançamentos, objetivos, preferências e pontos de restauração.
- Políticas RLS e compartilhamento somente leitura entre usuários, com testes em Postgres local.
- Login, cadastro, recuperação de senha e saída, com mensagens em português.
- CI no GitHub Actions (lint, testes e build) e deploy automático no GitHub Pages.
