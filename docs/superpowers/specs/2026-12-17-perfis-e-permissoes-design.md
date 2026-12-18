# Perfis e permissões de sub-usuários: desenho

**Data:** 2026-12-17 · **Status:** aprovado em 2026-12-17 · **Branch:** `feature/perfis-permissoes` (a partir da `develop`)

## 1. Intenção

O Nova Agro é um sistema de controle de estoque e financeiro. O dono da conta precisa colocar outras pessoas para trabalhar nele (quem cuida do estoque, quem cuida do financeiro, quem atende pedidos) sem dar a todas acesso a tudo.

Hoje:
- **Isolamento entre contas: já resolvido.** Cada cadastro cria uma empresa; nada de uma empresa aparece para outra. Verificado em 2026-12-17 com duas contas reais (listar, abrir, editar e apagar dados da outra conta → "não encontrado").
- **Sub-usuários: não existe.** Não há tela para cadastrá-los, e qualquer usuário que não seja administrador pode fazer tudo, exceto gerenciar usuários e backup.
- **Perfis são globais.** A tabela `roles` tem `name` único no sistema inteiro; todas as empresas compartilham o mesmo registro `admin`. Não há como uma empresa ter perfis próprios.

## 2. Objetivos

1. O administrador da empresa cadastra sub-usuários (nome, e-mail, senha inicial, perfil).
2. Cada perfil define, por área do sistema, **Nenhum**, **Ver** ou **Ver e editar**.
3. A empresa começa com perfis prontos; o administrador pode criar perfis próprios partindo de um pronto e ajustar.
4. O backend recusa (403) qualquer ação que o perfil não permite. O frontend esconde menus, telas e botões sem permissão.
5. Mudar o perfil de alguém vale na próxima ação dessa pessoa, sem precisar sair e entrar.

## 3. Fora do escopo

- Restrição por registro ("cada vendedor vê só os próprios pedidos").
- Convite por e-mail (não há serviço de e-mail configurado).
- Um usuário em várias empresas.
- Tela de histórico/auditoria.
- Redesenho visual do app (próximo projeto). As telas novas seguem o estilo atual dos componentes `ui/` (Card, Button, Badge).

## 4. Anti-objetivos: falhou mesmo que "funcione"

- O dono perder acesso à própria empresa (ficar sem nenhum administrador ativo).
- Uma permissão que só esconde o botão, mas cuja rota da API continua aberta.
- Usuários que já existem perderem acesso ou ganharem acesso indevido após a migração.
- Qualquer perfil ou usuário de uma empresa ficar visível ou atribuível em outra.

## 5. Abordagens consideradas

| | Abordagem | Troca |
|---|---|---|
| **Escolhida** | **Perfis por empresa com permissão por área** (`roles` ganha `companyId`; permissões em JSON; um guard no backend; o frontend lê as permissões do login) | Corresponde à opção B escolhida pelo usuário ("partir de: Estoque"); reaproveita `roles`/`user_roles`. Exige migração de dados. |
| Descartada | Permissões gravadas em cada usuário, sem perfis nomeados | Banco mais simples, mas o dono remarca tudo a cada pessoa nova; perde o "partir de". |
| Descartada | Biblioteca de autorização (CASL) | Permite regras por registro, que estão fora do escopo; complexidade sem uso. |

O usuário escolheu a opção B (permissão por área com perfis prontos como ponto de partida). A abordagem técnica foi decisão do Claude, porque o usuário delegou o "como".

## 6. Desenho

### 6.1 Áreas e níveis

| Área (chave) | Cobre |
|---|---|
| `produtos` | Produtos e preços |
| `estoque` | Saldos, movimentações, depósitos |
| `parceiros` | Clientes e fornecedores |
| `pedidos` | Pedidos de venda e compra |
| `financeiro` | Pagamentos, saldo, notificações financeiras, notas fiscais (`/invoices`, `/fiscal`) |
| `relatorios` | Relatórios |

Níveis: `none` < `view` < `edit` (`edit` inclui `view`).

**Administração** (usuários, perfis, dados da empresa, backup) não é uma área da grade: é uma marca `isAdmin` do perfil. Só o perfil **Administrador** a tem, e ele tem `edit` em todas as áreas.

### 6.2 Modelo de dados

`roles` passa a pertencer a uma empresa:

```
Role
  id, companyId (obrigatório após a migração), name, description,
  permissions Json   // { produtos: 'edit', estoque: 'view', ... } — área ausente = 'none'
  isAdmin  Boolean @default(false)
  isSystem Boolean @default(false)   // o "Administrador": não pode ser editado nem apagado
  @@unique([companyId, name])        // substitui o @unique global em name
```

- Cada usuário tem **exatamente um** perfil. A tabela `user_roles` é mantida (evita reescrever relações), mas o serviço garante 1 por usuário.
- Toda validação de permissão no backend lê o JSON por um único parser que trata área desconhecida e valor inválido como `none`.

### 6.3 Perfis prontos (criados para cada empresa)

| Perfil | produtos | estoque | parceiros | pedidos | financeiro | relatorios | admin |
|---|---|---|---|---|---|---|---|
| Administrador *(sistema)* | edit | edit | edit | edit | edit | edit | sim |
| Financeiro | view | view | view | view | edit | view | — |
| Estoque | edit | edit | view | view | none | view | — |
| Vendas | view | view | edit | edit | none | view | — |
| Somente consulta | view | view | view | view | view | view | — |

São criados no cadastro de uma empresa nova (na mesma transação de hoje) e, para empresas existentes, pela migração. Fora o Administrador, podem ser editados, renomeados ou apagados.

### 6.4 Regras de proteção (sempre no backend)

1. Toda empresa tem pelo menos **um usuário ativo com perfil de administrador**. Recusar (400) qualquer ação que quebre isso: trocar o perfil, desativar ou excluir o último admin.
2. Ninguém altera o próprio perfil nem desativa a si mesmo. Já existe a regra de não excluir a si mesmo.
3. O perfil `isSystem` (Administrador) não pode ser editado nem apagado.
4. Não é possível apagar um perfil em uso: retornar 400 com a quantidade de usuários que o usam.
5. Perfis e usuários são sempre filtrados por `companyId` do token. Atribuir a um usuário um perfil de outra empresa → 404.
6. O e-mail continua único no sistema inteiro (`users.email`). Mensagem clara quando já existe.

### 6.5 Aplicação das permissões na API

- O decorator `@RequirePermission(area, nivel)` é usado nos handlers, com um guard global ou por controller.
- `JwtStrategy.validate` já recarrega o usuário a cada requisição. Passa a carregar também o perfil (`permissions`, `isAdmin`), e por isso mudanças valem imediatamente.
- `@Roles('admin')`, usado hoje, passa a significar "perfil com `isAdmin`".
- **Rotas de leitura exigem `view`; criação, edição e exclusão exigem `edit`.**

| Rotas | Permissão |
|---|---|
| `products/*` | produtos |
| `inventory/*` | estoque |
| `partners/*` | parceiros |
| `orders/*` | pedidos |
| `financial/*`, `invoices/*`, `fiscal/*` | financeiro |
| `reports/sales`, `reports/purchases`, `reports/inventory`, `reports/financial` | relatorios |
| `users/*`, `roles/*`, `PATCH companies/me`, `backup/*` | admin |
| `auth/*`, `GET companies/me`, `GET reports/dashboard`, `warehouses/*` | só autenticação |

**Listas de apoio.** Formulários de uma área precisam escolher itens de outra: o pedido escolhe produtos e clientes; o lançamento financeiro escolhe parceiro. Por isso:
- `GET /products` e `GET /products/:id` são liberados com `view` em produtos **ou** `view` em pedidos ou estoque;
- `GET /partners` é liberado com `view` em parceiros **ou** em pedidos ou financeiro.

**Efeitos automáticos.** Mudar o status de um pedido continua movimentando estoque e criando a conta pendente. Basta `edit` em pedidos, porque o efeito é do sistema e não do usuário.

**Painel (dashboard).** `GET /reports/dashboard` devolve só as seções que o usuário pode ver: totais de produtos e estoque baixo exigem `view` em produtos ou estoque; pedidos recentes exigem `view` em pedidos. O saldo continua vindo de `GET /financial/balance`, que exige `view` em financeiro. A tela esconde cada card sem permissão.

### 6.6 Novos endpoints

- `GET/POST /roles`, `GET/PATCH/DELETE /roles/:id` (admin). O `POST` aceita `basedOn` (id de um perfil) para copiar permissões.
- `/users`: já existe e é admin-only. Ajustes:
  - criar recebe `roleId`;
  - `PATCH /users/:id` aceita `roleId` e `isActive`;
  - novo `POST /users/:id/reset-password` (admin define nova senha);
  - os endpoints antigos `/users/:id/roles/:roleId` são removidos (há um só perfil por usuário).
- `PATCH /auth/me/password`: qualquer usuário troca a própria senha, informando a atual.
- O login e `GET /auth/profile` passam a devolver `role: { id, name, isAdmin, permissions }`, já normalizado com todas as áreas.

### 6.7 Frontend

- **Estado:**
  - `authStore` guarda `role` (permissões) do login;
  - ao abrir o app, `GET /auth/profile` atualiza as permissões, porque o admin pode tê-las mudado;
  - o helper `can(area, nivel)` e `isAdmin` ficam disponíveis por hook.
- **Menu:** esconde as áreas com `none`. Configurações sempre aparece, mas mostra só o que o usuário pode usar.
- **Telas:**
  - rota acessada direto sem permissão → página "Você não tem acesso a esta área";
  - com `view`, os botões de criar/editar/excluir/movimentar somem;
  - no formulário de produto, o campo de estoque inicial só aparece com `edit` em estoque.
- **Resposta 403 da API:** aviso "Seu perfil não permite esta ação" e recarga das permissões.
- **Configurações, abas novas:**
  - **Usuários** (admin): lista com nome, e-mail, perfil e situação. Ações: Adicionar (nome, sobrenome, e-mail, senha inicial, perfil), Trocar perfil, Desativar/Reativar, Redefinir senha. O próprio usuário aparece sem as ações que a regra 6.4.2 proíbe.
  - **Perfis** (admin): lista com contagem de usuários. Novo perfil "partir de" um existente. Edição com a grade Nenhum/Ver/Ver e editar por área (como no esboço abaixo). Excluir.
  - **Minha conta** (todos): trocar a própria senha.

```
Perfil: Estoquista            [ partir de: Estoque ▾ ]
                 Nenhum   Ver   Ver e editar
Produtos           ○       ○        ●
Estoque            ○       ○        ●
Pedidos            ○       ●        ○
Financeiro         ●       ○        ○
Relatórios         ○       ●        ○
```

### 6.8 Migração dos dados existentes

Roda via `prisma migrate deploy`, em SQL, numa migração. Ordem:

1. Adiciona `companyId` (temporariamente nulo), `isAdmin` e `isSystem` em `roles`; remove o único global em `name`.
2. Cria os 5 perfis prontos (6.3) para **cada empresa**.
3. Reatribui cada usuário ao perfil da própria empresa:
   - tinha `admin`/`ADMIN` → Administrador;
   - tinha `FINANCEIRO` → Financeiro; `ESTOQUISTA` → Estoque; `VENDAS` → Vendas;
   - sem perfil → Somente consulta;
   - se depois disso a empresa ficar sem admin ativo, o usuário ativo mais antigo vira Administrador.
4. Apaga os perfis globais antigos e suas ligações.
5. Torna `companyId` obrigatório; cria `@@unique([companyId, name])`.

Hoje, todo usuário criado pelo cadastro tem `admin`, então ninguém perde acesso. O seed (`prisma/seed.ts`) é atualizado para o modelo novo.

## 7. Testes

- **Unitários:**
  - parser de permissões (área ausente, valor inválido, `edit` ⊇ `view`);
  - guard;
  - regras 6.4 (último admin, auto-alteração, perfil de sistema, perfil em uso);
  - `RolesService` com `basedOn`.
- **e2e** (AppModule real, Prisma simulado, como o existente):
  - para cada área, um usuário com `none`, `view` e `edit` chama uma leitura e uma escrita → 403/200 esperados;
  - listas de apoio;
  - dashboard filtrado;
  - não-admin em `/users`, `/roles`, `/backup` → 403;
  - perfil de outra empresa → 404.
- **Migração em PostgreSQL real** (já instalado na máquina do usuário): aplicar sobre uma cópia do banco atual com o seed e conferir que cada usuário caiu no perfil certo e que toda empresa tem um admin.
- **Manual, no navegador:**
  - logar como sub-usuário de cada perfil pronto e conferir menu, botões e a página "sem acesso";
  - mudar o perfil enquanto o sub-usuário está logado e conferir que vale na ação seguinte.

## 8. Restrições

- Stack existente: NestJS 10 + Prisma 5 + PostgreSQL; React 18 + TanStack Query + Zustand + Tailwind.
- Nada pode depender só do frontend para segurança.
- Seguir o fluxo de branches do `GIT_WORKFLOW.md` (feature → develop → main).

## 9. Decisões do Claude (o usuário pode revisar)

1. Sub-usuário recebe senha inicial definida pelo admin (sem convite por e-mail) e pode trocá-la em "Minha conta".
2. Um perfil por usuário.
3. Administração é uma marca do perfil Administrador, não uma linha da grade, e não pode ser dada a perfis personalizados.
4. Notas fiscais e fiscal ficam dentro de **Financeiro**; depósitos ficam liberados a qualquer usuário autenticado (só leitura, usados em formulários).
5. Perfis prontos e suas permissões como na tabela 6.3.
6. "Listas de apoio" liberadas por permissões vizinhas (6.5).
7. O admin pode criar outros administradores, atribuindo o perfil Administrador. Pode também redefinir a senha de qualquer usuário da empresa.
8. Desativar um usuário bloqueia o acesso na próxima requisição dele (`findActiveForAuth` já filtra inativos); não é preciso esperar o token expirar.
9. Em Configurações, as abas existentes Aparência e Notificações continuam visíveis a todos; Backup passa a aparecer só para admin (a API já exige admin).
10. Quem acessa produtos via "lista de apoio" vê os mesmos campos de quem tem `view` em produtos, incluindo preço de custo. Esconder custo de perfis de vendas fica para depois, se for pedido.

## 10. Deixado para quem construir

- Nomes de arquivos, divisão em módulos (`roles` como módulo próprio) e o formato exato do JSON, desde que sigam 6.1–6.2.
- Layout fino das abas novas, dentro do estilo atual.
- Tratamento de concorrência na regra do último admin (transação simples é suficiente).
