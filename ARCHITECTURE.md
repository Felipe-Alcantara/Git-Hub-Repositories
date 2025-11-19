# Arquitetura — GitHub Projects Dashboard

Este documento descreve a arquitetura interna do projeto, fluxos de dados e responsabilidades dos principais módulos. É um complemento técnico ao `README.md` para quem vai desenvolver ou estender funcionalidades.

## Visão geral

- Client-only single page application (SPA) em React 18 + Vite.
- Dados dos projetos são persistidos no `localStorage` e opcionalmente sincronizados via GitHub Gist.
- Integração com GitHub REST API para importação de repositórios, README e estatísticas de linguagem.

## Principais camadas

1. UI (src/components, src/pages): componentes React reusáveis e páginas.
2. Hooks (src/hooks): gerenciamento de estado e lógica compartilhada (ex: `useProjects`).
3. Utils (src/utils): integração com APIs, armazenamento e manipulação de dados (github.js, gist.js, storage.js).

## Fluxo de dados

1. Carregamento inicial: `useProjects` lê do `localStorage` via `getProjects()`.
2. Importação: o usuário solicita importação; `ImportProfileModal` ou `NewProjectModal` chama `fetchCompleteGitHubInfo(url)` que retorna `readme`, `languagesData`, e meta.
3. Persistência: após criação/edição, `saveProjects()` escreve no `localStorage` e `syncToGist` é opcional para backup remoto.
4. Visualização: `Home.jsx` e `ProjectPage.jsx` renderizam dados em `ProjectCard` e `DrawingCanvas`.

## Keys e Schema de localStorage

- Chaves principais:
  - `github_api_token` — token do usuário
  - `github_gist_id` — gist usado para sincronização
  - `github_projects_data` — JSON com lista de `projects`

- Estrutura de `project` (resumida):
  - id: string (uuid)
  - name: string
  - description: string
  - languages: [string]
  - languagesData: { [language]: bytes }
  - repoUrl: string
  - owner: string
  - details: { readme: string, ideas: string, improvements: string, structure: Array }
  - sketches: base64

## Requisitos de segurança e performance

- Retry/backoff exponencial implementado em `retryableFetch` para reduzir impacto de erros temporários.
- Limitação de backups grandes via Gist (10MB) para evitar falhas de upload.
- Carregamento preguiçoso de heavy components (evitar carregar canvas desnecessariamente na tela inicial quando não usado).

## Extensões futuras

- Adicionar Redux/Context para colaboração multi-usuário (se surge necessidade de backend).
- Mover persitência para IndexedDB para suportar datasets maiores.

---

Para detalhes adicionais, consulte `src/utils/github.js`, `src/utils/gist.js`, e `_docs/ESTRUTURA.md`.