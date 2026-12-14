# TAG — Tecnologia de Acesso e Gestão

MVP de controle de ponto escolar desenvolvido pelo **NITE²** para a **ETE Deputado Afonso Ferraz**, permitindo que responsáveis consultem horários de **saída para o almoço** e **retorno para a escola**, e que a administração gerencie alunos/tags, aprovações e relatórios em `.xlsx`.

---

## O que foi pensado

- **Arquitetura unificada e gratuita:** FrontEnd e APIs Serverless no mesmo projeto **Next.js (App Router)** hospedado na **Vercel**, conectados exclusivamente pelo servidor ao banco **Turso (libSQL)**.
- **Privacidade por definição (LGPD):** nome completo e matrícula dos estudantes **não** ficam na nuvem — apenas iniciais/turma, `tag_uid` do cartão e uma `chave_acesso` aleatória entregue ao responsável.
- **Identidade visual oficial:** fundo preto com círculos concêntricos (`círculos.png`), cabeçalho com logos **TAG**, **NITE²** e **ETE**, fluxo **vermelho** para Acesso Individual, **verde** para Acesso Administrador e botões primários em **amarelo**.
- **Referências originais em `NewProject/`:** especificação técnica ([`plano_arquitetural_mvp_controle_de_ponto_escolar.md`](NewProject/plano_arquitetural_mvp_controle_de_ponto_escolar.md)), protótipo visual ([`tag tecnologia de acesso e gestão.pdf`](NewProject/tag%20tecnologia%20de%20acesso%20e%20gest%C3%A3o.pdf)) e assets originais (`TAG.jpeg`, `ETE.png`, `MOCKUP NITE².png`, `círculos.png`).

---

## O que já foi feito

- **Banco de dados (Turso):** schema oficial (`alunos`, `registros_ponto`, `administradores` e 4 índices) criado e conta inicial `ADMIN_PRINCIPAL` validada.
- **Backend e APIs (`src/app/api/`):** todas as rotas do MVP implementadas com fuso `America/Recife`, autenticação JWT (`HttpOnly`), hash `bcryptjs` e geração de planilhas `.xlsx` no servidor (`/api/ponto`, `/api/responsavel/consulta`, `/api/admin/cadastro`, `/api/admin/login`, `/api/admin/logout`, `/api/admin/me`, `/api/admin/aprovacoes`, `/api/admin/relatorio` e `/api/admin/alunos`).
- **FrontEnd (`src/app/` e `src/components/`):** Tela Inicial (`/`), Acesso Individual (`/responsavel` com calendário mensal), Login/Solicitação Admin (`/admin`) e Painel Administrativo (`/admin/painel` com exportação `.xlsx`, aprovações para `ADMIN_PRINCIPAL` e cadastro rápido de alunos/tags), com otimização de imagens (`avif`/`webp`).
- **Qualidade, CI e Testes:** ESLint (Flat Config Next.js 16), Prettier, pre-commit com Husky v9 + lint-staged, GitHub Actions para PRs (`.github/workflows/ci.yml`) e testes Vitest (unitários, integração de APIs e smoke test com build).

---

## O que está faltando

- **Produção na Vercel (Etapa 5):** cadastrar as variáveis `JWT_SECRET` e `ESP32_API_KEY` na Vercel (junto a `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN`), realizar o redeploy e validar todos os fluxos em produção.
- **Etapa futura (fora do escopo web atual):** configurar e gravar o firmware do leitor RFID (**ESP32 + RC522**) apontando para `POST /api/ponto`.

---

## Como começar (para novos desenvolvedores ou agentes)

Leia o guia completo de configuração do ambiente (nova conta Turso, variáveis de ambiente, ESLint, Prettier, Husky, Vitest e convenções) em **[`AGENTS.md`](AGENTS.md)**.

```bash
npm install          # instala dependências e ativa o Husky
npm run dev          # ambiente local
npm test             # testes unitários e de integração das APIs
npm run test:smoke   # build de produção + smoke test das rotas
```

---

## Histórico de Modificações

> Atualize esta seção antes de cada `git push`.

- **2026-12-14:** Reestruturação do `AGENTS.md` com guia completo de onboarding (setup de nova conta Turso, variáveis de ambiente, Vercel, ESLint, Prettier, Husky, CI e Vitest) voltado a programadores e agentes de IA, e síntese do `README.md` em formato panorâmico.
- **2026-12-14:** Implementação completa das APIs, telas (`/`, `/responsavel`, `/admin`, `/admin/painel`), otimização de imagens, ESLint, Prettier, Husky/lint-staged, GitHub Actions CI e suíte Vitest.
- **2026-12-14:** Estrutura inicial Next.js com verificação de leitura do Turso na Vercel e documentação base do repositório.
