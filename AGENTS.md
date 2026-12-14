# AGENTS.md — Guia de Desenvolvimento do Projeto TAG

Este arquivo define regras permanentes, convenções arquiteturais e diretrizes operacionais válidas para qualquer sessão, agente ou modelo que trabalhe neste repositório.

---

## 1. Contexto e Fontes de Verdade

Este repositório desenvolve o sistema **TAG — Tecnologia de Acesso e Gestão**, um MVP de controle de ponto escolar desenvolvido pelo **NITE²** para a **ETE Deputado Afonso Ferraz**.

Consulte sempre os documentos de referência antes de propor ou implementar alterações:

- **`README.md`**: visão geral do projeto, **estado atual** (checklist do que já foi concluído e próximos passos) e **histórico de modificações**. Leia-o no início de cada sessão para saber o ponto exato em que o projeto está.
- **`NewProject/plano_arquitetural_mvp_controle_de_ponto_escolar.md`**: especificação técnica oficial (arquitetura, schema SQL do Turso, contratos das rotas de API e regras de negócio).
- **`NewProject/tag tecnologia de acesso e gestão.pdf`**: referência estética oficial das telas (paleta, disposição de elementos, cabeçalho, cards e fluxo visual).
- **`NewProject/`**: assets gráficos originais do projeto (`TAG.jpeg`, `ETE.png`, `MOCKUP NITE².png` e `círculos.png`).

---

## 2. Escopo Arquitetural

- **Stack alvo:** Next.js (App Router) + Tailwind CSS + Vercel Serverless Functions (`src/app/api/*`) + Turso (libSQL).
- **Dependências previstas:** `@libsql/client`, `bcryptjs`, `jose`, `xlsx` e `lucide-react`.
- **Limite de escopo (hardware/ESP32):** o desenvolvimento deste repositório foca no **banco de dados Turso**, nas **APIs na Vercel** e no **FrontEnd web**. Não crie, configure nem modifique código de firmware ou instruções de bancada para ESP32/RC522, salvo quando solicitado explicitamente pelo usuário. No backend, mantenha apenas o contrato HTTP da rota `POST /api/ponto`.

---

## 3. Sequência Estrutural de Execução

Siga esta ordem de dependências ao evoluir o sistema (consultando o `README.md` para saber quais etapas já foram concluídas):

1. **Banco de dados no Turso:** criação do schema (`alunos`, `registros_ponto`, `administradores` e índices) e da conta inicial `ADMIN_PRINCIPAL` aprovada.
2. **Base do projeto Next.js:** estrutura App Router, Tailwind CSS, dependências, cliente compartilhado do Turso, utilitários de autenticação/fuso horário, organização dos assets em `public/` e template de variáveis de ambiente (`.env.example`).
3. **Camada de API (`src/app/api/`):** implementação e validação dos endpoints antes de acoplá-los às telas:
   - `POST /api/ponto`
   - `POST /api/responsavel/consulta`
   - `POST /api/admin/cadastro`
   - `POST /api/admin/login`
   - `GET` / `PATCH /api/admin/aprovacoes`
   - `GET /api/admin/relatorio`
   - Endpoint(s) de apoio ao painel administrativo previstos na especificação (como sessão/logout e cadastro rápido de alunos/tags).
4. **Camada de FrontEnd:** layout compartilhado, Tela Inicial (`/`), Acesso Individual (`/responsavel`), Login/Solicitação Admin (`/admin`) e Painel Administrativo (`/admin/painel`).
5. **Validação e Deploy na Vercel:** verificação de build, variáveis de ambiente, testes ponta a ponta das rotas e publicação.

---

## 4. Regras de Engenharia, Segurança e Privacidade

- **LGPD (*Privacy by Design*):** nunca armazene nome completo, CPF ou número de matrícula de alunos no banco de dados. Armazene apenas `iniciais`, `tag_uid` e `chave_acesso`.
- **Acesso exclusivo pelo servidor:** o FrontEnd nunca deve se conectar diretamente ao Turso nem expor `TURSO_AUTH_TOKEN`, `ESP32_API_KEY` ou `JWT_SECRET` em código client-side (`NEXT_PUBLIC_*` jamais deve carregar segredos).
- **Segredos fora do Git:** nunca commite arquivos `.env.local` ou chaves reais. Documente apenas os nomes das variáveis em `.env.example`.
- **Autenticação e autorização administrativa:**
  - Senhas devem usar hash `bcryptjs`; nunca armazene senha em texto puro.
  - Sessões devem usar JWT (`jose`) armazenado em cookie `HttpOnly`, `Secure` (em produção) e `SameSite` adequado.
  - Contas recém-criadas iniciam sempre com `papel = 'ADMIN'` e `status = 'PENDENTE'` e devem ser bloqueadas no login (HTTP `403`) até aprovação.
  - Somente usuários autenticados com `papel === 'ADMIN_PRINCIPAL'` podem listar, aprovar ou recusar cadastros pendentes.
- **Chaves de acesso individuais:** gere `chave_acesso` no backend com entropia criptográfica (`crypto.randomBytes`) em formato alfanumérico não sequencial para impedir enumeração.
- **Fuso horário (`America/Recife`):** carimbe `data_registro` (`YYYY-MM-DD`) e `hora_registro` (`HH:MM:SS`) no servidor usando `America/Recife`.
- **Regras de negócio obrigatórias:**
  - `POST /api/ponto`: validar header `X-API-Key`, rejeitar duplicidade no intervalo de 3 minutos com HTTP `429` e alternar `SAIDA_ALMOCO` -> `RETORNO_TARDE` para a data corrente.
  - `GET /api/admin/relatorio`: gerar a planilha `.xlsx` exclusivamente no backend para administradores autenticados, respeitando a divisão fixa de semanas (`Semana 1`: 01–07, `Semana 2`: 08–14, `Semana 3`: 15–21, `Semana 4`: 22–28, `Semana 5`: 29–fim do mês, `Todas`: mês inteiro).

---

## 5. Diretrizes de Interface e Identidade Visual

Toda interface construída deve respeitar o padrão estético definido em `NewProject/tag tecnologia de acesso e gestão.pdf`:

- **Fundo:** preto com `círculos.png` aplicado como elemento decorativo de fundo à direita, sem prejudicar a legibilidade em telas pequenas.
- **Cabeçalho institucional:** logo **TAG** (`TAG.jpeg`) + *"Tecnologia de Acesso e Gestão"* à esquerda; logos do **NITE²** (`MOCKUP NITE².png`) e da **ETE Deputado Afonso Ferraz** (`ETE.png`) à direita.
- **Semântica de cores:**
  - **Verde** para fluxos e componentes de **Acesso Administrador**.
  - **Vermelho** para fluxos e componentes de **Acesso Individual** (responsáveis).
  - **Amarelo** com texto escuro de alto contraste para botões de ação primária nos cards (`buscar`, `visualizar`, `Nova Pesquisa`, `entrar`, `download`).
  - **Branco** com bordas arredondadas e texto escuro para campos de entrada, seletores, calendário e blocos de resultado.
- **Consistência entre protótipo e especificação:**
  - Não fixe anos ou datas estáticas na UI (ex.: use o ano corrente/selecionável nos relatórios e no calendário, bloqueando datas futuras na consulta individual).
  - Padronize a formatação de horários exibidos ao usuário (ex.: `HH:MM`).
  - Incorpore as funcionalidades descritas no plano arquitetural que expandem os mockups (exibição das iniciais do aluno na consulta individual, solicitação de conta administrativa, aprovação de pendentes para `ADMIN_PRINCIPAL` e cadastro rápido de aluno/tag) mantendo a mesma linguagem visual do respectivo perfil.
- **Responsividade:** priorize boa usabilidade em smartphones, especialmente no fluxo de Acesso Individual.

---

## 6. Protocolo de Atualização Documental e `git push`

Sempre que executar (ou preparar) um `git push` com alterações no repositório, o agente **deve**:

1. **Atualizar o `README.md`:**
   - Atualizar a seção **Plano de Execução e Status do Projeto**, marcando como concluídas as tarefas finalizadas e ajustando os próximos passos se necessário.
   - Registrar uma entrada objetiva na seção **Histórico de Modificações**, descrevendo o que foi adicionado, modificado ou corrigido.
2. **Incluir a documentação no commit** antes de realizar o `push`, garantindo que o repositório remoto reflita fielmente o estado real do código.
3. **Preservar o caráter atemporal do `AGENTS.md`:**
   - **Não** registre progresso temporário, status atual do projeto, datas de entregas ou notas efêmeras de sessão neste arquivo.
   - Atualize o `AGENTS.md` apenas quando houver mudança duradoura de arquitetura, escopo, convenção técnica ou padrão visual.
