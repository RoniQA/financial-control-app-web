# Sem cadastro público e perfis de administrador — design

Status: aprovado em 2026-12-18.

## Intenção
O app passa a ser de uma única empresa (Nova Agro). Ninguém cria conta sozinho: o sistema nasce com um administrador, e os administradores criam as pessoas, cada uma com um perfil, em Configurações. Hoje qualquer pessoa que abre a tela de login pode criar uma conta, e o dono não quer isso.

## Objetivos
- A tela de login só serve para entrar: sem o link "Criar conta" e sem a página de cadastro.
- O servidor recusa cadastros: `POST /auth/register` deixa de existir. Esconder o link na tela não basta.
- Perfis prontos (Financeiro, Estoque, Vendas, Somente consulta) continuam e podem ser editados, renomeados e excluídos, como hoje.
- Ao criar um perfil, o administrador pode marcá-lo como **perfil de administrador**.
- As abas Usuários e Perfis continuam em Configurações, só para administradores, como hoje.

## Fora do escopo
- Permissões direto em cada usuário (a "opção A"). Ela foi descartada: cada pessoa recebe um perfil, e editar o perfil muda todos que o usam.
- Apagar as empresas de teste do banco local (Testadores, Empresa ana, Empresa beto). Elas continuam no banco, só não se criam mais empresas pelo app.
- Recuperação de senha por e-mail.

## O que não pode acontecer
- O sistema ficar sem nenhum administrador ativo.
- Alguém que não é administrador conseguir criar, editar ou receber um perfil de administrador.

## Decisões
- **Primeiro administrador:** vem do seed (`admin@novaagro.com`), como hoje. Em produção, a senha vem de `SEED_ADMIN_PASSWORD`.
- **Perfil de administrador = acesso total.** Todas as áreas ficam em "Ver e editar", e o perfil gerencia usuários e perfis. A grade aparece travada no formulário.
- **Quem cria:** o controller de perfis já é `@RequireAdmin()`, então só administradores criam perfis de administrador. Nenhuma regra nova é necessária para isso.
- **O perfil "Administrador" original** (`isSystem`) continua travado: não pode ser editado nem excluído.

## Abordagens consideradas
1. **Permissões por usuário (A):** grade em cada pessoa, sem perfis. Descartada pelo dono: ele quer perfis prontos e reaproveitáveis.
2. **Perfis vazios (B):** só o perfil Administrador; o dono monta todos os outros. Descartada: os perfis prontos ajudam.
3. **Escolhida:** manter o sistema de perfis atual, tirar o cadastro público e permitir perfis de administrador.

## Como fica (para quem vai construir)
**Backend**
- Remover `POST /auth/register`: rota, `RegisterDto`, `AuthService.register` e os testes dela. Manter `login`, `refresh`, `profile` e `me/password`. Atualizar `route-coverage.spec.ts` se necessário.
- `CreateRoleDto` ganha `isAdmin?: boolean` (padrão `false`). Com `isAdmin: true`, `permissions` é ignorado e o perfil é salvo com todas as áreas em `edit`.
- Decisão do construtor: `isAdmin` só é definido na criação e não muda depois (`UpdateRoleDto` não aceita esse campo). Em perfis de administrador, `update` aceita nome e descrição e ignora `permissions`. Assim, rebaixar um perfil nunca deixa o sistema sem administrador.
- `remove` continua bloqueando a exclusão de perfis em uso. Então um perfil de administrador com usuários não some.
- A proteção do último administrador em `users.service` já usa `role.isAdmin`, então vale para perfis novos sem mudança. Basta um teste que prove isso.

**Frontend**
- Remover `RegisterPage`, a rota `/register`, o link na `LoginPage` e `authService.register`.
- `RolesTab`: no formulário de novo perfil, a caixa "Perfil de administrador (acesso total)". Marcada, a grade mostra tudo em "Ver e editar" e fica travada. Na lista, perfis de administrador ganham um selo "Admin".
- `UsersTab` não muda: o seletor de perfil já lista todos os perfis.

## Testes esperados
- `POST /auth/register` responde 404.
- Criar perfil com `isAdmin: true` gera um perfil admin com todas as áreas em `edit`, mesmo se o pedido mandar outra grade.
- `update` de perfil admin ignora `permissions` e não aceita `isAdmin`.
- Um usuário com perfil admin novo conta como administrador: o último administrador ativo continua protegido.
- Frontend: o login não mostra o link de cadastro, `/register` não existe e o formulário de perfil trava a grade quando "admin" está marcado.
