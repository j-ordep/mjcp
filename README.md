# MJCP

Aplicativo para organizar equipes e escalas de serviço da igreja: planejamento mensal,
confirmações, trocas, indisponibilidades, reservas de salas e músicas.

O desenvolvimento atende inicialmente uma igreja. O objetivo é publicar o aplicativo e
evoluir para um SaaS para várias igrejas. O modelo atual ainda não oferece isolamento
entre organizações; publicação e operação comercial dependem de validações próprias.

## Estrutura e direção

| Pasta | Papel |
| --- | --- |
| [mobile](mobile/README.md) | Aplicativo Expo/React Native; usa Supabase para autenticação e dados. |
| [api](api/README.md) | API Fastify/TypeScript em desenvolvimento; integração HTTP com o mobile adiada. |
| `backend-legacy`, `web` | Implementações anteriores; consultar antes de reutilizar, sem assumir contratos atuais. |

A evolução deve preservar um aplicativo modular e simples: interface consistente,
responsabilidades claras, contratos tipados e garantias de acesso e concorrência no
backend. A [direção arquitetural do mobile](mobile/docs/CONTEXT.md#direção-arquitetural)
orienta essas decisões e os limites da preparação para SaaS.

## Documentação

- [README mobile](mobile/README.md): instalação, execução e verificações.
- [AGENTS mobile](mobile/AGENTS.md): como o agente deve trabalhar e revisar mudanças.
- [Contexto e arquitetura](mobile/docs/CONTEXT.md): estado atual, responsabilidades e evolução.
- [Backlog mobile](mobile/docs/TASKS.md): trabalho pendente e critérios de conclusão.
- [Regras de negócio](api/docs/REGRAS_DE_NEGOCIO.md): referência compartilhada do produto.

Código e migrations comprovam implementação; o estado de ambientes e a prontidão para
publicação precisam de verificação específica. Planos no backlog não comprovam entrega.
