# AGENTS.md — Guia de Desenvolvimento e Operação do Projeto TAG

Este arquivo é o manual permanente do repositório, destinado tanto a **modelos/agentes de IA** quanto a **programadores** que clonarem ou derem continuidade ao projeto. Ele concentra configuração de ambiente, ferramentas de qualidade, convenções arquiteturais, regras de segurança e diretrizes visuais.

---

## 1. Contexto e Fontes de Verdade

Este repositório desenvolve o **TAG — Tecnologia de Acesso e Gestão**, um MVP de controle de ponto escolar criado pelo **NITE²** para a **ETE Deputado Afonso Ferraz**.

Consulte sempre os documentos de referência antes de iniciar qualquer trabalho:

- **`README.md`**: panorama resumido do projeto, **o que já foi feito**, **o que está faltando** e **histórico de modificações**. Leia-o no início de toda sessão ou ao assumir uma tarefa.
- **`NewProject/plano_arquitetural_mvp_controle_de_ponto_escolar.md`**: especificação técnica oficial (arquitetura, schema SQL do Turso, contratos das rotas de API e regras de negócio).
- **`NewProject/tag tecnologia de acesso e gestão.pdf`**: referência estética oficial das telas (paleta, cabeçalho, cards e fluxos).
- **`NewProject/`**: assets gráficos originais (`TAG.jpeg`, `ETE.png`, `MOCKUP NITE².png` e `círculos.png`), cuja versão de produção fica em `public/`.

---

## 2. Configuração Inicial (Para Quem Clona o Repositório)

Qualquer pessoa que clonar o projeto em uma nova máquina ou com novas contas de infraestrutura deve seguir estes passos:

### 2.1 Pré-requisitos e Instalação Local

- **Node.js 24+** e **npm** instalados.
- Clone o repositório e instale as dependências:

```bash
npm install
```

> O script `prepare` do `package.json` executa `husky` automaticamente durante o `npm install`, ativando o hook de `pre-commit`.

### 2.2 Criar e Configurar uma Nova Conta / Banco no Turso

1. Crie uma conta gratuita no [Turso](https://turso.tech/) e instale a CLI oficial (ou use o painel web).
2. Autentique-se e crie o banco (ex.: `escola-ponto-mvp`):

```bash
turso auth login
turso db create escola-ponto-mvp
```

3. Aplique integralmente o **schema SQL** (tabelas `alunos`, `registros_ponto`, `administradores` e os 4 índices) definido na Seção 2 de `NewProject/plano_arquitetural_mvp_controle_de_ponto_escolar.md`:

```bash
turso db shell escola-ponto-mvp
```

4. Gere o hash `bcrypt` da senha do primeiro administrador e insira a conta inicial `ADMIN_PRINCIPAL` já aprovada:

```bash
node -e "console.log(require('bcryptjs').hashSync('SUA_SENHA_FORTE', 10))"
```

```sql
INSERT INTO administradores (nome_completo, apelido, senha_hash, papel, status)
VALUES ('Nome do Responsável', 'apelido.admin', '<HASH_BCRYPT_GERADO>', 'ADMIN_PRINCIPAL', 'APROVADO');
```

5. Obtenha a URL e o token de autenticação do banco:

```bash
turso db show escola-ponto-mvp --url
turso db tokens create escola-ponto-mvp
```

### 2.3 Variáveis de Ambiente (`.env.local` e Vercel)

Copie `.env.example` para `.env.local` (nunca commite `.env.local`) e preencha as 4 variáveis:

| Variável             | Como obter / gerar                                                                | Onde é usada                                              |
| :------------------- | :-------------------------------------------------------------------------------- | :-------------------------------------------------------- |
| `TURSO_DATABASE_URL` | `turso db show <banco> --url` (`libsql://...`)                                    | Conexão server-side com o Turso (`src/lib/turso.ts`)      |
| `TURSO_AUTH_TOKEN`   | `turso db tokens create <banco>`                                                  | Autenticação server-side no Turso                         |
| `JWT_SECRET`         | Chave aleatória com mínimo de 16 caracteres (recomendado: `openssl rand -hex 32`) | Assinatura e validação do cookie de sessão admin (JWT)    |
| `ESP32_API_KEY`      | Outra chave aleatória distinta (`openssl rand -hex 32`)                           | Validação do header `X-API-Key` na rota `POST /api/ponto` |

### 2.4 Deploy na Vercel

1. Importe o repositório na **Vercel** usando um **Project Name todo em letras minúsculas** (ex.: `nfchildrenschool` ou `tag-controle-ponto`).
2. Confirme em **Settings → Build & Development Settings** que o **Framework Preset** está definido como **Next.js** e o **Root Directory** na raiz do repositório.
3. Cadastre as 4 variáveis de ambiente acima em **Settings → Environment Variables**.
4. Publique (ou faça **Redeploy** após alterar variáveis de ambiente).

---

## 3. Ferramentas de Qualidade, Testes e CI

O repositório já possui automações configuradas para manter o padrão do código. Use e respeite todas elas:

| Comando                | Ferramenta             | O que faz                                                                                                                                                                            |
| :--------------------- | :--------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`          | Next.js                | Sobe o servidor de desenvolvimento local.                                                                                                                                            |
| `npm run build`        | Next.js                | Compila a aplicação em modo produção e valida tipos TypeScript.                                                                                                                      |
| `npm run lint`         | ESLint 9 (Flat Config) | Executa `eslint .` com `eslint-config-next/core-web-vitals` e `eslint-config-next/typescript` (`eslint.config.mjs`).                                                                 |
| `npm run format`       | Prettier               | Formata todo o projeto conforme `.prettierrc.json` e `.prettierignore`.                                                                                                              |
| `npm run format:check` | Prettier               | Verifica se todos os arquivos seguem a formatação (sem modificar).                                                                                                                   |
| `npm test`             | Vitest                 | Executa testes unitários (`tests/lib.test.ts`) e testes de integração das APIs (`tests/api.test.ts`) usando banco SQLite local temporário (`file:`), sem tocar no Turso de produção. |
| `npm run test:smoke`   | Next.js + Vitest       | Faz `npm run build`, sobe `next start` em uma porta livre, valida rotas principais (`200`, redirect e `404`) em `tests/smoke.test.ts` e encerra o servidor automaticamente.          |

### Hooks e Integração Contínua

- **Pre-commit (Husky v9 + lint-staged):** definido em `.husky/pre-commit` e `package.json`. Todo `git commit` roda `eslint --max-warnings=0` e `prettier --check` nos arquivos em stage, bloqueando o commit caso haja erro de lint, warning ou formatação fora do padrão.
- **GitHub Actions (`.github/workflows/ci.yml`):** em todo Pull Request para `main`, executa `npm ci`, `npm run lint` e `npm run format:check`.

---

## 4. Escopo Arquitetural e Ordem de Dependências

- **Stack:** Next.js (App Router) + Tailwind CSS + Vercel Serverless Functions (`src/app/api/*`) + Turso (`@libsql/client`).
- **Bibliotecas principais:** `bcryptjs`, `jose`, `xlsx` e `lucide-react`.
- **Limite de escopo (hardware/ESP32):** o desenvolvimento deste repositório foca no **banco de dados Turso**, nas **APIs na Vercel** e no **FrontEnd web**. Não crie, configure nem modifique código de firmware ou instruções de bancada para ESP32/RC522, salvo quando solicitado explicitamente. No backend, mantenha apenas o contrato HTTP de `POST /api/ponto`.
- **Ordem estrutural de evolução:** banco de dados (Turso) → utilitários base (`src/lib/`) → rotas da API (`src/app/api/`) com testes → interface web (`src/app/` e `src/components/`) → validação (`lint`, `format:check`, `test`, `test:smoke`) e deploy na Vercel.

---

## 5. Regras de Engenharia, Segurança e Privacidade

- **LGPD (_Privacy by Design_):** nunca armazene nome completo, CPF ou número de matrícula de alunos no banco de dados. Armazene apenas `iniciais`, `tag_uid` e `chave_acesso`.
- **Acesso exclusivo pelo servidor:** o FrontEnd nunca deve se conectar diretamente ao Turso nem expor `TURSO_AUTH_TOKEN`, `ESP32_API_KEY` ou `JWT_SECRET` em código client-side (`NEXT_PUBLIC_*` jamais deve carregar segredos).
- **Segredos fora do Git:** nunca commite arquivos `.env.local` ou credenciais reais. Documente apenas os nomes das variáveis em `.env.example`.
- **Autenticação e autorização administrativa:**
  - Senhas devem usar hash `bcryptjs`; nunca armazene senha em texto puro.
  - Sessões devem usar JWT (`jose`) armazenado em cookie `HttpOnly`, `Secure` (em produção) e `SameSite=Lax`.
  - Contas recém-criadas iniciam sempre com `papel = 'ADMIN'` e `status = 'PENDENTE'` e devem ser bloqueadas no login (HTTP `403`) até aprovação.
  - Somente usuários autenticados com `papel === 'ADMIN_PRINCIPAL'` podem listar, aprovar ou recusar cadastros pendentes.
- **Chaves de acesso individuais:** gere `chave_acesso` no backend com entropia criptográfica (`crypto.randomBytes`) em formato alfanumérico não sequencial para impedir enumeração.
- **Fuso horário (`America/Recife`):** carimbe `data_registro` (`YYYY-MM-DD`) e `hora_registro` (`HH:MM:SS`) no servidor usando `America/Recife`.
- **Regras de negócio obrigatórias:**
  - `POST /api/ponto`: validar header `X-API-Key`, rejeitar duplicidade no intervalo de 3 minutos com HTTP `429` e alternar `SAIDA_ALMOCO` ↔ `RETORNO_TARDE` para a data corrente.
  - `GET /api/admin/relatorio`: gerar a planilha `.xlsx` exclusivamente no backend para administradores autenticados, respeitando a divisão fixa de semanas (`Semana 1`: 01–07, `Semana 2`: 08–14, `Semana 3`: 15–21, `Semana 4`: 22–28, `Semana 5`: 29–fim do mês, `Todas`: mês inteiro).

---

## 6. Diretrizes de Interface e Identidade Visual

Toda interface construída deve respeitar o padrão estético definido em `NewProject/tag tecnologia de acesso e gestão.pdf`:

- **Fundo:** preto com `circulos.png` aplicado como elemento decorativo de fundo à direita, sem prejudicar a legibilidade em telas pequenas.
- **Cabeçalho institucional:** logo **TAG** (`tag-logo.jpeg`) + _"Tecnologia de Acesso e Gestão"_ à esquerda; logos do **NITE²** (`nite2-logo.png`) e da **ETE Deputado Afonso Ferraz** (`ete-logo.png`) à direita.
- **Semântica de cores:**
  - **Verde** para fluxos e componentes de **Acesso Administrador**.
  - **Vermelho** para fluxos e componentes de **Acesso Individual** (responsáveis).
  - **Amarelo** com texto escuro de alto contraste para botões de ação primária nos cards (`buscar`, `visualizar`, `Nova Pesquisa`, `entrar`, `download`).
  - **Branco** com bordas arredondadas e texto escuro para campos de entrada, seletores, calendário e blocos de resultado.
- **Consistência e performance:**
  - Não fixe anos ou datas estáticas na UI (use o ano corrente/selecionável e bloqueie datas futuras na consulta individual com base em `America/Recife`).
  - Padronize horários exibidos ao usuário em `HH:MM`.
  - Mantenha a otimização de imagens do Next.js habilitada (`avif`/`webp`) e prefira busca de dados paralela no servidor (`Promise.all`) em vez de cascatas no cliente.
- **Responsividade:** priorize boa usabilidade em smartphones, especialmente no fluxo de Acesso Individual.

---

## 7. Protocolo de Atualização Documental e `git push`

Sempre que executar (ou preparar) um `git push` com alterações no repositório, o agente ou desenvolvedor **deve**:

1. **Atualizar o `README.md`:**
   - Atualizar o resumo de **O que já foi feito** e **O que está faltando**, mantendo o texto sintético.
   - Registrar uma entrada objetiva na seção **Histórico de Modificações**.
2. **Validar antes do commit/push:** rodar `npm run lint`, `npm run format:check`, `npm test` (e `npm run test:smoke` quando houver alterações de páginas/build).
3. **Incluir a documentação no commit** antes do `push`.
4. **Preservar o caráter atemporal do `AGENTS.md`:**
   - **Não** registre status temporário, progresso de sessão ou datas de entregas neste arquivo.
   - Atualize o `AGENTS.md` apenas quando houver mudança duradoura de arquitetura, ferramentas, setup ou convenções.
