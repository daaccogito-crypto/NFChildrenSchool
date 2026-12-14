# Especificação Técnica e Plano Arquitetural — MVP Controle de Ponto Escolar

Assuma este documento como a nossa especificação técnica oficial para o MVP. Reduzimos o escopo ao essencial para colocar o sistema na portaria rápido, sem custo de infraestrutura e sem risco de vazamento de dados pessoais.

Abaixo está a arquitetura fechada, as decisões técnicas que você vai seguir e o passo a passo de execução.

---

## 1. Visão Geral da Arquitetura (Por que usamos uma API central)

Respondo logo à sua principal dúvida: **sim, precisamos de uma camada de API entre o ESP32 e o Turso, e também entre o FrontEnd e o Turso.**

Porém, você **não** vai subir um servidor separado para isso. Como vamos hospedar o FrontEnd na **Vercel** usando **Next.js (App Router)**, o próprio projeto na Vercel já nos dá rotas de backend (*Serverless Functions* em `/api/...`) no mesmo repositório e no mesmo deploy gratuito.

O fluxo de dados do nosso MVP fica assim:

```text
[ESP32 + RC522] ──(HTTPS POST + X-API-Key)──┐
                                            ├──► [Backend API na Vercel (/api/*)] ──(Token Secreto)──► [Turso Cloud DB]
[Navegador (Pais / Admin)] ──(HTTPS)────────┘
```

### Observações de Engenharia (Por que essa escolha e não outra?)
* **Por que o FrontEnd não fala direto com o Turso?** Se o navegador conectar direto no banco, o `TURSO_AUTH_TOKEN` precisa ser enviado para o computador do usuário. Qualquer pessoa que abrir o *Inspecionar Elemento (F12)* copia esse token e apaga ou lê o banco inteiro. Mantendo o token apenas nas variáveis de ambiente da Vercel (`/api/...`), o navegador nunca toca no banco diretamente.
* **Por que o ESP32 não fala direto com a API HTTP do Turso?**
  1. **Segurança física:** Se alguém furtar a caixa da portaria e ler a memória flash do ESP32, extrai a chave mestra do banco. Com a nossa API intermediária, o ESP32 guarda apenas uma `X-API-Key` restrita que só tem permissão para bater ponto (`POST /api/ponto`).
  2. **Relógio e Regra de Negócio no Servidor:** Se o ESP32 enviasse data e hora, você teria que configurar sincronização NTP no microcontrolador, tratar fuso horário e fazer múltiplas consultas para saber se é saída ou retorno. Jogando isso para `/api/ponto`, o ESP32 só lê o cartão e manda o `tag_uid`; o servidor na Vercel carimba a data/hora oficial (UTC-3) e decide automaticamente se é saída ou retorno.

---

## 2. Modelagem do Banco de Dados (Turso / libSQL)

Para atender à LGPD por definição (*Privacy by Design*), **não vamos armazenar nome completo nem matrícula de alunos na nuvem**. Caso alguém tenha acesso indevido ao banco no Turso, verá apenas iniciais e códigos sem vínculo direto com a identidade civil do menor. O controle de qual chave pertence a qual aluno ficará apenas na planilha interna da secretaria no ato da entrega do cartão.

Crie o banco no Turso e execute exatamente este schema SQL:

```sql
-- 1. Cadastro anonimizado dos alunos
CREATE TABLE alunos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  iniciais TEXT NOT NULL,              -- Ex: "J.P.S. (2ºA)"
  tag_uid TEXT UNIQUE NOT NULL,        -- UID lido pelo RC522, ex: "A4F1902B"
  chave_acesso TEXT UNIQUE NOT NULL,   -- Chave individual do responsável, ex: "ESC-8492-K7"
  ativo INTEGER NOT NULL DEFAULT 1,
  criado_em TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. Registros de entrada e saída
CREATE TABLE registros_ponto (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  aluno_id INTEGER NOT NULL REFERENCES alunos(id),
  data_registro TEXT NOT NULL,         -- Formato "YYYY-MM-DD" no fuso America/Recife
  hora_registro TEXT NOT NULL,         -- Formato "HH:MM:SS" no fuso America/Recife
  tipo_evento TEXT NOT NULL CHECK (tipo_evento IN ('SAIDA_ALMOCO', 'RETORNO_TARDE')),
  criado_em_utc TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 3. Grupo de administradores com aprovação obrigatória
CREATE TABLE administradores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nome_completo TEXT NOT NULL,
  apelido TEXT UNIQUE NOT NULL,
  senha_hash TEXT NOT NULL,            -- Hash bcrypt (nunca salvar senha em texto puro)
  papel TEXT NOT NULL DEFAULT 'ADMIN' CHECK (papel IN ('ADMIN_PRINCIPAL', 'ADMIN')),
  status TEXT NOT NULL DEFAULT 'PENDENTE' CHECK (status IN ('PENDENTE', 'APROVADO', 'RECUSADO')),
  criado_em TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_alunos_chave ON alunos(chave_acesso);
CREATE INDEX idx_alunos_tag ON alunos(tag_uid);
CREATE INDEX idx_ponto_aluno_data ON registros_ponto(aluno_id, data_registro);
CREATE INDEX idx_ponto_data ON registros_ponto(data_registro);
```

### Observações de Engenharia sobre o Banco
* **Separação de `data_registro` e `hora_registro` em horário local (`America/Recife`):** Evita o bug clássico de fuso horário onde um registro feito às 21h30 no Brasil vira o dia seguinte em UTC. Além disso, torna as consultas do calendário dos pais (`WHERE aluno_id = ? AND data_registro = ?`) e os filtros semanais/mensais da administração muito mais simples e rápidos.
* **Formato da `chave_acesso`:** Não use sequências numéricas simples como `1001`, `1002`, senão um responsável pode digitar o número vizinho e ver o horário de outro aluno. Gere chaves alfanuméricas aleatórias de 8 a 10 caracteres (ex.: `ESC-9X4M-2P`) usando `crypto.randomBytes` no backend.

---

## 3. Especificação das Rotas da API (Next.js App Router)

Você vai construir **6 endpoints** dentro de `src/app/api/`:

| Rota | Método | Quem chama | O que deve fazer |
| :--- | :--- | :--- | :--- |
| `/api/ponto` | `POST` | ESP32 | Valida o header `X-API-Key`. Busca o aluno pelo `tag_uid`. Verifica se houve batida nos últimos **3 minutos** (se sim, retorna HTTP `429` para evitar leitura dupla acidental). Consulta o último registro do aluno na `data_registro` de hoje: se não houver nenhum, grava `SAIDA_ALMOCO`; se o último foi `SAIDA_ALMOCO`, grava `RETORNO_TARDE`. Retorna HTTP `201`. |
| `/api/responsavel/consulta` | `POST` | FrontEnd (Pais) | Recebe `{ chave_acesso, data }`. Se `data` vier vazia na primeira busca, apenas valida a `chave_acesso` e retorna `{ aluno_id, iniciais }`. Quando o pai clica no dia do calendário, envia `{ chave_acesso, data: "YYYY-MM-DD" }` e a API retorna os horários de `SAIDA_ALMOCO` e `RETORNO_TARDE` daquele dia. |
| `/api/admin/cadastro` | `POST` | FrontEnd (Admin) | Recebe `{ nome_completo, apelido, senha }`. Gera o hash da senha com `bcryptjs` e insere na tabela `administradores` com `papel = 'ADMIN'` e `status = 'PENDENTE'`. Retorna mensagem avisando que o acesso aguarda liberação do administrador principal. |
| `/api/admin/login` | `POST` | FrontEnd (Admin) | Recebe `{ apelido, senha }`. Verifica se o usuário existe, compara o `senha_hash` e **checa se `status === 'APROVADO'`**. Se estiver `PENDENTE`, bloqueia o login (HTTP `403`). Se aprovado, gera um token JWT (`jose`) e grava em um cookie `HttpOnly` e `Secure`. |
| `/api/admin/aprovacoes` | `GET` / `PATCH` | FrontEnd (Admin Principal) | Protegido pelo cookie JWT e restrito a `papel === 'ADMIN_PRINCIPAL'`. Lista contas com `status = 'PENDENTE'` e permite alterar para `'APROVADO'` ou `'RECUSADO'`. |
| `/api/admin/relatorio` | `GET` | FrontEnd (Admin) | Protegido pelo cookie JWT. Recebe query params `?mes=2026-12&semana=1` (ou `semana=todas`). Calcula o intervalo exato de datas daquela semana no mês escolhido, faz o `JOIN` entre `registros_ponto` e `alunos`, gera o arquivo `.xlsx` (usando a biblioteca `xlsx` / SheetJS) no servidor e devolve como download direto (`Content-Disposition: attachment`). |

### Observações de Engenharia sobre a API
* **Por que gerar a planilha no Backend (`/api/admin/relatorio`)?** Você garante que apenas um administrador autenticado consiga extrair os dados em lote, centraliza o cálculo das semanas do mês em um único lugar e entrega o arquivo `.xlsx` pronto para o navegador baixar.
* **Cálculo das semanas no `select`:** Defina uma regra clara no backend para as semanas do mês escolhido (`YYYY-MM`):
  * `Semana 1`: dias `01` a `07`
  * `Semana 2`: dias `08` a `14`
  * `Semana 3`: dias `15` a `21`
  * `Semana 4`: dias `22` a `28`
  * `Semana 5`: dias `29` até o último dia do mês (se houver)
  * `Todas`: dia `01` até o último dia do mês.

---

## 4. Fluxo do FrontEnd (Telas e UX)

Use **Next.js + Tailwind CSS** (e `lucide-react` para ícones). Mantenha a interface limpa, responsiva (pais vão acessar muito pelo celular) e dividida em 3 visões claras:

1. **Tela Inicial (`/`):**
   * Título do sistema e dois botões grandes e bem destacados no centro: **"Área dos Responsáveis"** e **"Administração"**.
2. **Fluxo dos Responsáveis (`/responsavel`):**
   * **Passo 1:** Card central com input para a `chave_acesso` e botão **"Buscar"**. Se a chave não existir, exibe alerta discreto ("Chave não encontrada").
   * **Passo 2:** Ao validar a chave, exibe as iniciais do aluno no topo (ex.: *"Aluno: J.P.S."*) para o pai ter certeza de que digitou a chave certa, e abre um **componente de calendário mensal** para ele clicar no dia desejado (bloqueando datas futuras).
   * **Passo 3:** Ao clicar em um dia no calendário, abre um card centralizado destacando:
     * **Data selecionada**
     * **Saída para o almoço:** `12:04` (ou *"Sem registro"* se não saiu)
     * **Retorno para a escola:** `13:28` (ou *"Sem registro"* se ainda não voltou)
3. **Fluxo da Administração (`/admin` e `/admin/painel`):**
   * **Login (`/admin`):** Card com inputs `Apelido` e `Senha`, botão **"Entrar"** e, logo abaixo, um link/botão discreto **"Solicitar conta de administrador"** que alterna o card para o formulário de cadastro (`Nome completo`, `Apelido`, `Senha`).
   * **Painel Administrativo (`/admin/painel`):**
     * Card principal de **Exportação de Frequência**: Select 1 (`Mês`), Select 2 (`Semana`: *Todas*, *Semana 1* a *Semana 5*) e botão **"Baixar Planilha (.xlsx)"**.
     * **Bloco exclusivo do Administrador Principal:** Se o usuário logado tiver `papel === 'ADMIN_PRINCIPAL'`, exiba logo abaixo um pequeno painel listando os administradores com `status = 'PENDENTE'` e dois botões ao lado de cada nome: **Aprovar** e **Recusar**.
     * **Bônus operacional (Cadastro rápido de tag):** Inclua também um formulário simples nesse painel para cadastrar um novo aluno (`Iniciais`, `UID do Cartão` e geração automática da `Chave de Acesso`), assim a secretaria não precisa abrir o terminal do banco para cada aluno novo.

---

## 5. Firmware do ESP32 (O que mudar na bancada)

No código C++ (Arduino IDE ou PlatformIO), mantenha o firmware o mais enxuto possível:

* **Correção obrigatória de pino:** No diagrama anterior, o pino `RST` do RC522 estava ligado ao `GPIO0`. **Mude o `RST` para o `GPIO22` (ou `GPIO27`)** e mantenha o `VCC` do RC522 exclusivamente no pino **3.3V** do ESP32.
* **Comunicação HTTPS:** Use `WiFiClientSecure` com `client.setInsecure()` (necessário para conectar no domínio `*.vercel.app` sem precisar embutir certificados raiz que expiram) + `HTTPClient`.
* **Payload mínimo:** Envie apenas `{"tag_uid": "A4F1902B"}` com o header `X-API-Key: SUA_CHAVE_SECRETA`.
* **Feedback imediato na portaria (LED + Buzzer):**
  * **HTTP `201` (Sucesso):** 1 bipe curto + LED Verde aceso por 1,5s.
  * **HTTP `429` (Cartão encostado duas vezes seguidas em menos de 3 min):** 2 bipes rápidos + pisca LED Verde/Vermelho (informa ao aluno que o ponto já foi computado).
  * **HTTP `404` (Cartão não cadastrado):** 1 bipe longo + LED Vermelho aceso por 2s.
  * **Falha de Wi-Fi ou HTTP `500`:** 3 bipes curtos + LED Vermelho piscando (avisa o porteiro que o leitor está sem rede).

---

## 6. Ordem de Execução (Suas Tarefas)

Siga exatamente esta sequência para não travar dependências:

1. **Subir o Banco no Turso:** Crie a conta gratuita, crie o banco `escola-ponto-mvp`, rode o script SQL da Seção 2 e faça um `INSERT` manual criando a sua conta como `ADMIN_PRINCIPAL` com `status = 'APROVADO'` (gere o hash bcrypt da sua senha antes). Guarde a `TURSO_DATABASE_URL` e o `TURSO_AUTH_TOKEN`.
2. **Criar o Projeto Next.js e configurar o `.env.local`:** Instale `@libsql/client`, `bcryptjs`, `jose` e `xlsx`. Configure as variáveis `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `ESP32_API_KEY` e `JWT_SECRET`.
3. **Implementar e testar as APIs primeiro:** Construa as 6 rotas da Seção 3 e valide cada uma usando o Postman, Insomnia ou `curl` antes de desenhar as telas.
4. **Construir as Telas e fazer Deploy na Vercel:** Crie a Home, a área dos Responsáveis (com o calendário) e o painel Admin. Suba no GitHub, importe na Vercel, cadastre as mesmas variáveis de ambiente no painel da Vercel e publique.
5. **Gravar o Firmware no ESP32 e testar ponta a ponta:** Aponte a URL do firmware para `https://seu-projeto.vercel.app/api/ponto`, passe 3 cartões de teste na bancada, confira o registro no calendário do responsável e baixe a planilha `.xlsx` no painel administrativo.