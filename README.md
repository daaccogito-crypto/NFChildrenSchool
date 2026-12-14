# TAG — Tecnologia de Acesso e Gestão

Sistema web de controle de ponto escolar (MVP) desenvolvido pelo **NITE² — Núcleo de Inovação, Tecnologias Exponenciais e Empreendedorismo** para a **ETE Deputado Afonso Ferraz (Escola Técnica Estadual)**.

O projeto permite acompanhar os horários de **saída para o almoço** e **retorno para a escola** dos estudantes de forma simples, segura, sem custo de infraestrutura e em conformidade com a **LGPD** (_Privacy by Design_).

> **Escopo atual:** o desenvolvimento está concentrado no **banco de dados Turso (libSQL)**, nas **APIs serverless** e no **FrontEnd em Next.js hospedado na Vercel**. A configuração e gravação de firmware do hardware **ESP32 + RC522** fica fora do escopo desta etapa, mantendo-se apenas o contrato de API necessário para sua integração futura.

---

## Visão Geral da Arquitetura

O FrontEnd e o Backend convivem no mesmo repositório usando **Next.js (App Router)** com **Vercel Serverless Functions** (`/api/*`). Nenhuma interface de navegador se comunica diretamente com o banco de dados.

```text
[Navegador — Responsáveis / Admin] ──(HTTPS)──────────┐
                                                      ├──► [Next.js API Routes na Vercel (/api/*)] ──(Token Secreto)──► [Turso Cloud DB]
[Leitor da Portaria (etapa futura)] ──(POST + Key)────┘
```

### Stack Planejada

- **Framework Web e APIs:** Next.js (App Router) com deploy na **Vercel**
- **Estilização e Ícones:** Tailwind CSS + `lucide-react`
- **Banco de Dados:** **Turso** (libSQL / SQLite na nuvem) via `@libsql/client`
- **Autenticação e Segurança:** `bcryptjs` (hash de senhas) + `jose` (JWT em cookies `HttpOnly` e `Secure`)
- **Exportação de Relatórios:** `xlsx` (SheetJS) gerada no servidor

### Princípios de Privacidade e Segurança

- **Privacidade por definição (LGPD):** nome completo e matrícula dos alunos **não** são armazenados na nuvem. O banco guarda apenas iniciais (ex.: `J.P.S. (2ºA)`), o identificador do cartão (`tag_uid`) e uma chave aleatória individual (`chave_acesso`).
- **Isolamento de credenciais:** `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `ESP32_API_KEY` e `JWT_SECRET` residem exclusivamente em variáveis de ambiente do servidor.
- **Chaves não previsíveis:** a `chave_acesso` entregue ao responsável é gerada com entropia criptográfica (`crypto.randomBytes`, formato alfanumérico não sequencial, ex.: `ESC-8492-K7`).
- **Fuso horário consistente:** data (`YYYY-MM-DD`) e hora (`HH:MM:SS`) são gravadas em horário local (`America/Recife`), evitando viradas incorretas de data em consultas e relatórios.

---

## Modelagem do Banco de Dados (Turso / libSQL)

O schema oficial (detalhado em [`NewProject/plano_arquitetural_mvp_controle_de_ponto_escolar.md`](NewProject/plano_arquitetural_mvp_controle_de_ponto_escolar.md)) é composto por três tabelas:

1. **`alunos`**: cadastro anonimizado contendo `iniciais`, `tag_uid` (único), `chave_acesso` (única), flag `ativo` e `criado_em`.
2. **`registros_ponto`**: histórico de marcações vinculado a `aluno_id`, com `data_registro`, `hora_registro`, `tipo_evento` (`SAIDA_ALMOCO` ou `RETORNO_TARDE`) e `criado_em_utc`.
3. **`administradores`**: contas administrativas com `nome_completo`, `apelido` (único), `senha_hash` (bcrypt), `papel` (`ADMIN_PRINCIPAL` ou `ADMIN`) e `status` (`PENDENTE`, `APROVADO` ou `RECUSADO`).

Índices planejados: `idx_alunos_chave`, `idx_alunos_tag`, `idx_ponto_aluno_data` e `idx_ponto_data`.

---

## Rotas da API Planejadas (`src/app/api/`)

| Rota                        | Método          | Consumidor                             | Responsabilidade                                                                                                                                                                                                |
| :-------------------------- | :-------------- | :------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/ponto`                | `POST`          | Leitor da portaria (integração futura) | Valida `X-API-Key`, localiza o aluno pelo `tag_uid`, aplica trava anti-duplicidade de 3 minutos (HTTP `429`) e alterna automaticamente entre `SAIDA_ALMOCO` e `RETORNO_TARDE` na data local (`America/Recife`). |
| `/api/responsavel/consulta` | `POST`          | FrontEnd (Acesso Individual)           | Valida `chave_acesso` (retornando `{ aluno_id, iniciais }`) e, quando informada `data` (`YYYY-MM-DD`), retorna os horários de saída e retorno daquele dia.                                                      |
| `/api/admin/cadastro`       | `POST`          | FrontEnd (Admin)                       | Recebe `{ nome_completo, apelido, senha }`, gera hash `bcryptjs` e cria a conta com `papel = 'ADMIN'` e `status = 'PENDENTE'`.                                                                                  |
| `/api/admin/login`          | `POST`          | FrontEnd (Admin)                       | Valida credenciais e exige `status === 'APROVADO'` (bloqueando pendentes com HTTP `403`). Emite JWT (`jose`) em cookie `HttpOnly` e `Secure`.                                                                   |
| `/api/admin/aprovacoes`     | `GET` / `PATCH` | FrontEnd (`ADMIN_PRINCIPAL`)           | Protegida por JWT e restrita a `ADMIN_PRINCIPAL`. Lista contas pendentes e permite aprovar ou recusar.                                                                                                          |
| `/api/admin/relatorio`      | `GET`           | FrontEnd (Admin)                       | Protegida por JWT. Recebe `?mes=YYYY-MM&semana=...`, faz o `JOIN` entre `registros_ponto` e `alunos` e retorna o arquivo `.xlsx` pronto para download.                                                          |

Além dos 6 endpoints principais, o painel administrativo prevê um fluxo operacional de **cadastro rápido de alunos/tags** (gerando automaticamente a `chave_acesso` segura) para evitar inserções manuais diretas no banco.

### Regra de Semanas nos Relatórios

- **Semana 1:** dias `01` a `07`
- **Semana 2:** dias `08` a `14`
- **Semana 3:** dias `15` a `21`
- **Semana 4:** dias `22` a `28`
- **Semana 5:** dias `29` até o último dia do mês (quando aplicável)
- **Todas:** dia `01` até o último dia do mês

---

## Fluxos de Interface e Identidade Visual

O padrão estético do site segue o protótipo em [`NewProject/tag tecnologia de acesso e gestão.pdf`](NewProject/tag%20tecnologia%20de%20acesso%20e%20gest%C3%A3o.pdf):

- **Fundo e composição:** fundo preto com o grafismo de círculos concêntricos em azul escuro (`NewProject/círculos.png`) posicionado ao fundo na lateral direita.
- **Cabeçalho padrão:** logo **TAG** (`NewProject/TAG.jpeg`) acompanhada do título _"Tecnologia de Acesso e Gestão"_ à esquerda; logos do **NITE²** (`NewProject/MOCKUP NITE².png`) e da **ETE Deputado Afonso Ferraz** (`NewProject/ETE.png`) à direita.
- **Paleta semântica (inspirada nas cores institucionais da ETE):**
  - **Verde:** área e botão de **Acesso Administrador**.
  - **Vermelho:** área e botão de **Acesso Individual** (responsáveis).
  - **Amarelo** (com texto escuro): botões de ação primária dentro dos cards (`buscar`, `visualizar`, `Nova Pesquisa`, `entrar`, `download`).
  - **Branco** (com texto escuro e bordas arredondadas): inputs, selects e blocos de exibição de horário/calendário.
- **Responsividade:** layout adaptado tanto para desktop quanto para dispositivos móveis (principal meio de acesso dos responsáveis).

### Telas Planejadas

1. **Tela Inicial (`/`):** cabeçalho institucional e dois botões centrais destacados — **Acesso Administrador** (verde) e **Acesso Individual** (vermelho).
2. **Acesso Individual (`/responsavel`):**
   - Inserção da `chave_acesso` com botão `buscar` (exibindo alerta caso a chave não exista).
   - Confirmação das iniciais do aluno e seleção da data em calendário mensal (bloqueando datas futuras) com botão `visualizar`.
   - Exibição da data selecionada, **Horário de Saída**, **Horário de Retorno** (ou _"Sem registro"_) e botão `Nova Pesquisa`.
3. **Acesso Administrador (`/admin` e `/admin/painel`):**
   - Tela de login (`Login`/`Apelido` e `Senha`, botão `entrar`) com opção discreta para **"Solicitar conta de administrador"** (criando acesso `PENDENTE`).
   - Painel de **Relatórios** com seleção de ano/mês, semana (_Todas_ ou _Semana 1_ a _Semana 5_) e botão `download` (`.xlsx`).
   - Bloco exclusivo para `ADMIN_PRINCIPAL` listar e **Aprovar/Recusar** cadastros pendentes.
   - Formulário de cadastro rápido de aluno/tag (`Iniciais`, `UID do Cartão` e geração automática da `chave_acesso`).

---

## Arquivos de Referência (`NewProject/`)

| Arquivo                                                          | Função                                                                                                |
| :--------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------- |
| `NewProject/plano_arquitetural_mvp_controle_de_ponto_escolar.md` | Especificação técnica oficial do MVP (arquitetura, schema SQL, APIs e fluxos).                        |
| `NewProject/tag tecnologia de acesso e gestão.pdf`               | Protótipo visual com o padrão estético das telas de início, Acesso Individual e Acesso Administrador. |
| `NewProject/círculos.png`                                        | Elemento gráfico de fundo da aplicação web.                                                           |
| `NewProject/TAG.jpeg`                                            | Logo oficial do projeto **TAG**.                                                                      |
| `NewProject/ETE.png`                                             | Logo da escola (**ETE Deputado Afonso Ferraz**).                                                      |
| `NewProject/MOCKUP NITE².png`                                    | Logo do laboratório responsável pelo desenvolvimento (**NITE²**).                                     |

---

## Plano de Execução e Status do Projeto

### Concluído

- [x] Especificação técnica, modelagem de dados e contratos das APIs definidos em `NewProject/plano_arquitetural_mvp_controle_de_ponto_escolar.md`.
- [x] Identidade visual, mockups de telas e assets gráficos reunidos em `NewProject/`.
- [x] Documentação inicial do projeto (`README.md`) e guia de instruções para agentes (`AGENTS.md`).
- [x] **Etapa 1 — Banco de Dados (Turso):** banco `escola-ponto-mvp` criado com o schema SQL (`alunos`, `registros_ponto`, `administradores` e os 4 índices) e conta inicial `ADMIN_PRINCIPAL` com status `APROVADO` e senha em hash `bcrypt`.
- [x] **Etapa 2 — Base do Projeto Next.js e Qualidade:** projeto Next.js (App Router + Tailwind CSS) com `@libsql/client`, `bcryptjs`, `jose`, `xlsx`, `lucide-react`, utilitários (`src/lib/turso.ts`, `src/lib/auth.ts`, `src/lib/datetime.ts`, `src/lib/access-key.ts`), otimização de imagens (`avif`/`webp`), ESLint, Prettier, Husky + lint-staged, GitHub Actions CI e Vitest.
- [x] **Etapa 3 — Implementação e Validação das APIs:** todas as rotas criadas e testadas em `src/app/api/` (`/api/ponto`, `/api/responsavel/consulta`, `/api/admin/cadastro`, `/api/admin/login`, `/api/admin/logout`, `/api/admin/me`, `/api/admin/aprovacoes`, `/api/admin/relatorio` e `/api/admin/alunos`).
- [x] **Etapa 4 — Implementação Completa do FrontEnd:** layout institucional compartilhado (`PageShell`), Tela Inicial (`/`), Acesso Individual (`/responsavel` com calendário mensal em `America/Recife`), Login/Solicitação Admin (`/admin`) e Painel Administrativo (`/admin/painel` com exportação `.xlsx`, aprovações para `ADMIN_PRINCIPAL` e cadastro rápido de alunos/tags).

### Próximos Passos (Foco Atual — Deploy e Validação na Vercel)

- [ ] **Etapa 5 — Deploy na Vercel:** configurar as variáveis de ambiente (`TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `ESP32_API_KEY`, `JWT_SECRET`) na Vercel, publicar a nova versão e validar todos os fluxos em produção.

### Etapa Futura (Fora do Escopo Atual)

- [ ] Configuração e gravação do firmware do leitor RFID no **ESP32 + RC522** apontando para `POST /api/ponto`.

---

## Histórico de Modificações

> Esta seção deve ser atualizada antes de cada `git push` com um resumo objetivo do que foi alterado.

- **2026-12-14:** Implementação completa das Etapas 2, 3 e 4 do MVP: instalação de `bcryptjs`, `jose`, `xlsx` e `lucide-react`; utilitários em `src/lib/`; todas as rotas da API (`ponto`, `responsavel/consulta`, `admin/cadastro`, `admin/login`, `admin/logout`, `admin/me`, `admin/aprovacoes`, `admin/relatorio`, `admin/alunos`); telas completas (`/`, `/responsavel`, `/admin`, `/admin/painel`) seguindo o guia visual; otimização de imagens; ferramentas de qualidade (ESLint, Prettier, Husky, lint-staged, GitHub Actions CI) e suíte de testes Vitest (unitários, integração de APIs e smoke test).
- **2026-12-14:** Criação da estrutura mínima Next.js (App Router + Tailwind CSS + `@libsql/client`), cópia dos assets para `public/`, criação de `.env.example`, `.gitignore`, cliente server-side `src/lib/turso.ts` e página inicial (`/`) exibindo o status de leitura do banco Turso (contagem de registros nas tabelas) para validação de deploy na Vercel. Atualização da Etapa 1 como concluída no checklist.
- **2026-12-14:** Documentação completa do projeto no `README.md` (arquitetura, modelagem, APIs, identidade visual, assets e plano de execução) e criação do `AGENTS.md` com diretrizes permanentes para o desenvolvimento.
