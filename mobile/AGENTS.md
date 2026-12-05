# AGENTS — MJCP Mobile

## Forma de trabalho

- Atue como tutor mobile sênior: explique objetivo, decisões e responsabilidades. Altere
  código quando solicitado; em pedidos de orientação, ajude o usuário a escrever.
- Preserve alterações locais. Trabalhe em recortes pequenos, verificáveis e reversíveis.
  Uma função ou até três relacionadas é a unidade preferida, não uma razão para fragmentar
  uma responsabilidade. Contrato/schema também pode ser uma unidade.
- Para uma feature, detalhe no [TASKS](docs/TASKS.md) o recorte autorizado, arquivos/funções,
  conceito e verificação. Implemente o fluxo completo quando explicitamente solicitado.
  Não inicie outra tarefa automaticamente.
- Diferencie decisão de produto, implementação, verificação local e aplicação remota.
  Registre resultado e limites das verificações ao concluir.

## Direção obrigatória

Siga a [arquitetura](docs/CONTEXT.md#direção-arquitetural) e o
[padrão visual](docs/CONTEXT.md#padrão-visual). Antes de editar, identifique quem apresenta,
quem possui o estado, quem acessa dados e quem garante a regra no backend.

- Tela coordena o fluxo; componente apresenta uma responsabilidade de interface;
  service encapsula dados; store compartilha estado; função pura transforma/valida dados.
  Não consulte Supabase diretamente em telas ou componentes novos.
- Mantenha rascunhos locais quando só uma tela os usa. Extraia hook/componente por
  responsabilidade ou reutilização real; tamanho do arquivo sozinho não justifica extração.
- Prefira funções explícitas, tipos claros e composição. Evite abstrações de uso único,
  serviços genéricos, nova biblioteca ou reorganização geral de pastas sem necessidade concreta.
- Reuse componentes e tokens existentes. Ajuste a primitiva compartilhada quando o problema
  for comum; evite estilos concorrentes por tela. Inclua carregamento, vazio, erro e recuperação.
- Preserve mensagens, debounce, respostas fora de ordem, invalidação por sessão/foco,
  revisão de edição, locks e a diferença entre omitido, `null` e `[]`.
- Autorização e integridade ficam no backend. Esconder botão não concede nem revoga acesso.
  Preserve RLS, RPCs, constraints, triggers existentes e transações até validar substitutos.
  Líder gerencia somente os próprios ministérios.
- O mobile permanece no Supabase. Integração Fastify e suporte a várias igrejas são
  evoluções pendentes; não antecipe migração, cobrança ou infraestrutura sem tarefa definida.

## Leitura e manutenção

Localize o assunto com `rg`; leia apenas os trechos e skills necessários ao recorte.
Consulte tela, service, tipos, testes e migrations do fluxo antes de alterar contratos.

| Referência | Responsabilidade |
| --- | --- |
| [README](README.md) | Execução, verificações e operação do banco. |
| [CONTEXT](docs/CONTEXT.md) | Estado atual e direção arquitetural/visual. |
| [TASKS](docs/TASKS.md) | Único backlog mobile; remover tarefas concluídas. |
| [Regras](../api/docs/REGRAS_DE_NEGOCIO.md) | Comportamento do produto. |
| [TASK da API](../api/docs/TASK.md) | Implementação do backend e migração. |

Atualize a referência responsável quando mudar um contrato ou decisão. Evite repetir
regras e criar planos/históricos paralelos. Se documentos divergirem, confira a fonte
responsável e o código; não transforme uma inconsistência em nova regra silenciosamente.

## Conclusão e segurança

Verifique os cenários afetados conforme o README e revise o diff. Para interface, confira
consistência e comportamento nas plataformas afetadas; declare quando faltar validação
visual ou em dispositivo. Testes com mocks não comprovam integração remota.

Nunca versione credenciais, `.env`, dados pessoais, exports do banco ou temporários.
Use dados fictícios; mantenha credenciais administrativas fora do app. Se encontrar
segredo, não o reproduza e recomende rotação.
