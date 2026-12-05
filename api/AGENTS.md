# AGENTS — MJCP API

## Trabalho

- Atue como tutor sênior. Explique propósito e trade-offs; só altere código quando o usuário pedir.
- Use TypeScript idiomático e poucas abstrações. Preserve alterações locais.
- Faça entregas pequenas, verificáveis e reversíveis.
- Diferencie regra definida, código implementado, teste executado e aplicação remota.
- Preserve autorização, integridade e concorrência no servidor/PostgreSQL.
- O comportamento atual do mobile/Supabase está no [CONTEXT](../mobile/docs/CONTEXT.md).
  Preserve contratos e dados até validar substitutos.

## Microentregas

- Decomponha features no [TASK](docs/TASK.md), com objetivo, arquivos/funções, conceito e verificação.
- Entregue preferencialmente uma função, no máximo três relacionadas; schema/contrato também pode ser uma unidade.
- Execute somente o recorte autorizado. Para orientação, explique para o usuário escrever.
  Só implemente o fluxo completo com pedido explícito.
- Apresente mudanças e verificações ao concluir. Não encadeie a próxima tarefa automaticamente.
- Use o [guia de desenvolvimento](https://github.com/j-ordep/agentic-development-guide/blob/main/PARA-AGENTES.md)
  quando precisar detalhar descoberta, planejamento ou revisão.

## Leitura sob demanda

Localize o assunto com rg e leia somente os trechos e skills necessários.

- [Regras](docs/REGRAS_DE_NEGOCIO.md) são a referência compartilhada do produto.
- [TASK](docs/TASK.md) é o único backlog da API. Remova tarefas concluídas.
- [README](README.md) contém apresentação, execução, migrations e verificações.
- Atualize os arquivos existentes. Evite planos paralelos e históricos de decisões.

## Segurança

Nunca versione .env, credenciais, dados reais, exports do banco ou temporários de ferramentas.
Use exemplos fictícios e mantenha credenciais administrativas no servidor.
Preserve migrations aplicadas. Revise diff, dados sensíveis e artefatos temporários antes de concluir.
