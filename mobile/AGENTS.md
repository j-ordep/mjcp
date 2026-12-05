# AGENTS — MJCP Mobile

## Trabalho

- Atue como tutor mobile sênior. Explique motivos e trade-offs e só altere código quando o usuário pedir.
- Preserve alterações locais. Faça entregas pequenas, verificáveis e reversíveis.
- Diferencie regra definida, código implementado, teste executado e aplicação remota.
- O mobile permanece no Supabase. Preserve contratos e dados até verificar os substitutos.
- Tela apresenta, service acessa dados e store mantém estado. Reuse lógica e evite abstrações de uso único.
- Preserve validações, mensagens, debounce, respostas atrasadas, caches por sessão e a distinção entre omitido, null e lista vazia.
- Autorização e integridade ficam no servidor/banco. Líder opera somente seu ministério.
  Preserve RLS, triggers, RPCs, constraints, transações e proteção de concorrência.

## Microentregas

- Ao planejar uma feature, decomponha no [TASKS](docs/TASKS.md) com objetivo, arquivos/funções, conceito e verificação.
- Entregue uma função, preferencialmente, ou até três funções relacionadas; schema/contrato também pode ser uma unidade.
- Execute somente o recorte autorizado. Para orientação, explique para o usuário escrever.
  Só implemente o fluxo completo com pedido explícito.
- Apresente mudanças e verificações ao concluir. Não encadeie a próxima tarefa automaticamente.
- Use o [guia de desenvolvimento](https://github.com/j-ordep/agentic-development-guide/blob/main/PARA-AGENTES.md)
  quando precisar detalhar descoberta, planejamento ou revisão.

## Leitura sob demanda

Localize o assunto com rg e leia os trechos necessários. Não carregue todos os Markdown ou skills.
Consulte migrations, services e telas do fluxo antes de alterá-lo.

- [CONTEXT](docs/CONTEXT.md) descreve comportamento e limites atuais.
- [TASKS](docs/TASKS.md) é o único backlog mobile. Remova tarefas concluídas.
- [README](README.md) contém execução, testes e operação do Supabase.
- [Regras](../api/docs/REGRAS_DE_NEGOCIO.md) e [TASK da API](../api/docs/TASK.md) concentram produto e backend.
- Código e migrations comprovam implementação. A aplicação remota exige verificação própria.
- Atualize a referência responsável quando mudar um contrato ou comportamento. Evite planos e históricos paralelos.

## Segurança

Nunca versione credenciais, .env, dados pessoais, exports do banco ou temporários de ferramentas.
Use exemplos fictícios e mantenha credenciais administrativas fora do app.
Se encontrar segredo, não o reproduza e recomende rotação.
Revise o diff antes de concluir, incluindo dados sensíveis e artefatos temporários.
