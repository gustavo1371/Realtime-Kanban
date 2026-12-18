# Realtime Kanban

Quadro de tarefas (estilo Kanban) colaborativo **em tempo real**. Várias pessoas abrem o mesmo quadro pelo link, criam colunas e cartões, arrastam cartões entre colunas e veem as mudanças umas das outras na hora, sem recarregar a página.

Projeto de portfólio feito para praticar o que aparece em quase todo app moderno: estado no front, eventos no back via WebSockets e o que acontece quando duas pessoas mexem na mesma coisa ao mesmo tempo.

## Funcionalidades

- Criar quadros e compartilhar pelo link (`/b/<id>`), sem login: cada pessoa escolhe um nome e ganha uma cor.
- Colunas: criar, renomear (duplo clique no título) e apagar.
- Cartões: criar, editar título e descrição, apagar e **arrastar** dentro da coluna ou para outra (mouse, toque ou teclado).
- **Tempo real**: tudo o que uma pessoa faz aparece para as outras na hora.
- **Presença**: avatares de quem está no quadro e aviso "Fulano está editando" no cartão aberto por outra pessoa.
- **Conflitos de edição**: se duas pessoas editam o mesmo cartão, quem salvar por último é avisado e escolhe entre ver a versão nova ou manter a sua.
- **Reconexão**: se a internet cair, o app reconecta sozinho e recarrega o estado do quadro.
- Tudo salvo em banco (SQLite); quem abre o quadro depois vê o estado atual.

## Stack e por que cada escolha

| Camada | Tecnologia | Por quê |
| --- | --- | --- |
| Linguagem | **TypeScript** (front e back) | Os tipos dos eventos ficam num pacote compartilhado, então front e back não conseguem "discordar" sobre o formato das mensagens. |
| Tempo real | **Socket.IO 4** | WebSocket com salas (uma por quadro), confirmação de recebimento (*ack*) e reconexão automática prontas. Com `ws` puro, tudo isso teria que ser feito à mão. |
| Servidor | **Node.js 22 + Fastify 5** | Rápido, leve e com bom suporte a TypeScript. Serve a API REST, o WebSocket e o front compilado na mesma porta. |
| Banco | **SQLite + Drizzle ORM** | SQLite não precisa de instalação, ideal para rodar o projeto em um comando. Drizzle é um ORM tipado e próximo do SQL, com *migrations* versionadas. Trocar para PostgreSQL é mudar o driver. |
| Validação | **Zod** | Valida tudo o que chega pelo socket antes de tocar no banco. Os mesmos esquemas são usados no front. |
| Front | **React 19 + Vite** | Padrão de mercado. Vite deixa o desenvolvimento instantâneo e faz proxy do WebSocket. |
| Estado | **Zustand** | Store simples e sem boilerplate. Cada evento do servidor vira um "substituir item" no estado. |
| Arrastar | **dnd-kit** | Biblioteca moderna de drag and drop para React, com suporte a teclado e leitores de tela. |
| Estilo | **Tailwind CSS 4** | Rápido de escrever e consistente. |
| Testes | **Vitest + Testing Library** | Testes do servidor com duas conexões reais e teste do front com a tela de verdade conversando com o servidor. |

## Como rodar

Precisa de **Node.js 22 ou mais novo**.

```bash
npm install
npm run dev
```

Abra http://localhost:5173, crie um quadro e **abra o mesmo link em outra aba** (ou em outro navegador). Mexa numa aba e veja a outra mudar.

O `npm run dev` sobe dois processos: o servidor em `localhost:3001` e o Vite em `localhost:5173` (que repassa `/api` e `/socket.io` para o servidor).

### Versão de produção

```bash
npm run build
npm start
```

Tudo fica em http://localhost:3001 (o servidor entrega o front já compilado). O banco fica em `apps/server/data/realtime-kanban.db`. Variáveis em [`.env.example`](.env.example).

### Docker

```bash
docker build -t realtime-kanban .
docker run -p 3001:3001 -v realtime-kanban-data:/data realtime-kanban
```

### Deploy no Render (grátis)

O repositório já tem um [`render.yaml`](render.yaml). No [Render](https://render.com), clique em **New > Blueprint**, escolha este repositório e confirme. O Render roda `npm ci && npm run build`, sobe com `npm start` e dá um endereço `https://realtime-kanban-xxxx.onrender.com`.

No plano gratuito:

- O serviço dorme depois de 15 minutos sem acesso e leva cerca de 1 minuto para acordar no próximo acesso.
- O disco não é permanente, então os quadros somem quando o serviço dorme ou reinicia. Para guardar de verdade, o caminho é trocar o SQLite por PostgreSQL (veja Próximos passos).

### Testes

```bash
npm test          # servidor + front
npm run typecheck # checagem de tipos em todos os pacotes
```

## Como funciona

```
 Aba da Ana                       Servidor                         Aba do Bruno
 ──────────                       ────────                         ────────────
 arrasta cartão ──► move na tela na hora (otimista)
                ──► "card:move" ─► valida (zod)
                                   grava no SQLite
                                   ◄── ack { ok, card } ──
                                   envia para a sala ──► "card:upserted" ─► atualiza a tela
```

- **O servidor é a fonte da verdade.** O cliente pede, o servidor valida, grava e só então avisa todo mundo da sala (`board:<id>`). Quem entra no quadro recebe uma "foto" completa e, depois disso, só os eventos de mudança.
- **Atualização otimista.** Ao arrastar, o cartão muda de lugar na hora na sua tela. Se o servidor recusar, a tela pede a foto do quadro de novo e volta ao estado certo.
- **Ordem com posição fracionária.** Cada cartão tem um número `position`. Para pôr um cartão entre dois outros, usa-se a média das posições deles, então mover um cartão altera uma linha no banco, não a coluna inteira. Quando os números ficam próximos demais, a coluna é renumerada automaticamente.
- **Controle otimista de concorrência.** Cada cartão tem uma `version`. Quem edita manda a versão que viu; se outra pessoa salvou antes, a versão no banco já mudou, o servidor recusa e devolve o cartão atual. Assim ninguém sobrescreve o trabalho de outra pessoa sem saber.
- **Presença é efêmera.** Quem está online e quem está editando não vai para o banco: vem dos sockets conectados na sala.
- **Um contrato só.** `packages/shared` define os tipos de todos os eventos (`ClientToServerEvents` e `ServerToClientEvents`) e os esquemas Zod. O TypeScript reclama se o front mandar algo que o back não espera.

## Estrutura

```
realtime-kanban/
├── packages/shared/      # tipos dos eventos, esquemas zod e cálculo de posição
├── apps/server/          # Fastify + Socket.IO + Drizzle/SQLite
│   ├── src/repo.ts       # regras de banco: ordem, versão, renumeração
│   ├── src/realtime.ts   # eventos do socket, salas e presença
│   ├── drizzle/          # migrations do banco
│   └── test/             # testes com duas conexões reais
└── apps/web/             # React + Vite + Zustand + dnd-kit + Tailwind
    ├── src/lib/socket.ts # conexão, reconexão e envio com ack
    ├── src/store/        # estado do quadro
    └── test/             # teste da tela com outra pessoa conectada
```

## O que este projeto demonstra

- Comunicação bidirecional com WebSockets, salas e confirmação de entrega.
- Sincronizar estado entre vários clientes sem perder dados quando a conexão cai.
- Tratar edição simultânea (conflitos) de um jeito que a pessoa entende.
- Ordenação eficiente de itens arrastáveis.
- Contrato tipado entre front e back num monorepo (npm workspaces).
- Validação de entrada no servidor e isolamento entre quadros (um quadro não mexe nos dados de outro).
- Testes automatizados que simulam duas pessoas usando o app ao mesmo tempo.

## Próximos passos

- Login e permissões por quadro.
- PostgreSQL e o adaptador Redis do Socket.IO para rodar vários servidores ao mesmo tempo.
- Limite de requisições por conexão.
- Desfazer (Ctrl+Z) e histórico de alterações do cartão.
- Testes de ponta a ponta no navegador com Playwright (incluindo o arrastar com mouse).

## Licença

[MIT](LICENSE)
