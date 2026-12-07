# Mobile: contexto e arquitetura

O objetivo é publicar um aplicativo de manutenção simples e evoluir para SaaS. O recorte
atual atende uma igreja. Este arquivo separa implementação existente de direção de evolução;
as [regras de negócio](../../api/docs/REGRAS_DE_NEGOCIO.md) continuam sendo a fonte do produto.

## Estado atual

O cliente usa Expo, React Native, TypeScript, React Navigation, NativeWind e Zustand.
Autenticação e dados usam Supabase. Fastify está em desenvolvimento separado; sua
integração HTTP está adiada e não é requisito para evoluir a interface atual.

| Fluxo | Implementação e limites |
| --- | --- |
| Acesso e navegação | Aguarda restaurar sessão; login sem sessão e Escalas após entrar. Logout retorna ao login. iOS usa abas nativas/SF Symbols; Android/web usam abas JavaScript. Equipe aparece para admin ou líder com vínculo confirmado. |
| Escalas mensais | `MonthlySchedulesScreen` agrupa cards por mês/ministério e abre `MonthlyOverviewScreen`; próxima participação abre o dia em `MonthlyPlanScreen`. `CreateScheduleScreen` reconhece o mês existente; `AddMonthlyDaysScreen` prepara novas datas de uma publicada. As telas e trocas usam `monthlyScheduleService.ts`. Há rascunho privado, cópia de equipes, publicação, edição por ocorrência, confirmação e histórico. |
| Indisponibilidade e avisos | Dias bloqueados são pessoais; notificações são do destinatário, com assinatura Realtime e destinos mensais. |
| Salas | Agenda e reservas independentes de eventos; criação/edição/cancelamento com propriedade e proteção de sobreposição no banco. |
| Músicas | Catálogo com leitura autenticada e gestão por admin/líder; repertório por ocorrência, preferências de cantor e importação pendentes. |
| Transição | Equipe/funções, edição de perfil e repertório ainda têm contratos antigos a adaptar. A leitura do próprio perfil usa a view de compatibilidade `profiles`. Telas/services de eventos e escalas antigas permanecem no repositório, fora da entrada mensal. |

A opção A reúne meses na principal e mostra dias completos no detalhe mensal, com filtro
Com você e destaque pessoal. Branco predomina; preto apoia e dourado marca ações/seleções.
Criar consulta o contexto autorizado do mês antes de gravar. Rascunho próprio recebe novos
dias com revisão e equipes preservadas; mês publicado encaminha para preparação local de
novas datas em Datas → Equipes → Revisão, sem alterar o mês antes da confirmação final.
Um rascunho privado de outro autor só informa que o mês está ocupado. Rascunhos com dias
encerrados precisam ser abertos e revisados antes de receber novas datas.
O calendário mantém datas existentes intocáveis e oferece apenas o atalho de domingos.
A montagem edita um dia por vez, busca pessoas/funções habilitadas, copia equipes somente
entre os dias novos com confirmação e apresenta avisos do mês antes de publicar.
`monthly_schedule_add_occurrences` inclui o lote em uma transação, reutilizando trava,
revisão, autorização, conflitos e notificações do contrato por ocorrência. Uma falha desfaz
todo o lote. Após erro de escrita, o cliente exige releitura antes de repetir; duplicidade
parcial permite revisar dias faltantes e confirma saída quando há equipes locais pendentes.
O recarregamento manual fica restrito à recuperação de erro. Escalas publicadas abrem em
leitura e exigem ação explícita para editar o dia selecionado.
Tipos, testes e exports locais passaram; validação visual no Expo Go/Expo Web permanece
pendente em [TASKS](TASKS.md).

## Direção arquitetural

Manter um cliente modular por responsabilidades, com componentes de domínio e uma
fronteira explícita para dados. Evoluir a estrutura existente conforme problemas reais;
não fazer reorganização geral para antecipar escala.

### Responsabilidades e dependências

Fluxo esperado: **tela/componente de fluxo → service → Supabase (hoje) ou API (futuro)**.
Stores e hooks apoiam a coordenação quando necessários; não são camadas obrigatórias.

| Local | Responsabilidade |
| --- | --- |
| `src/screens` | Coordenar navegação, carregamento, ações e estados do fluxo. Não conhecer tabelas, RPCs ou detalhes de transporte. |
| `src/components/ui` | Primitivas visuais reutilizáveis, sem consulta de dados ou regra de ministério/escala. |
| `src/components/schedule`, `rooms`, `music`, `ministry` | Componentes do domínio. Preferir props/callbacks; componentes que coordenam dados usam services e tornam essa responsabilidade explícita. |
| `src/services` | Encapsular SDK/HTTP, payloads, mapeamentos e erros de acesso a dados. Oferecer operações nomeadas pelo fluxo. |
| `src/stores` | Estado compartilhado entre telas, como sessão, vínculos e notificações; cache com proprietário e invalidação definidos. |
| `src/hooks` | Ciclo de vida React reutilizado ou coordenação complexa com responsabilidade própria, sem apenas esconder setters. |
| `src/utils` | Funções puras de datas, apresentação, transformação e validação local, sem I/O. |
| `src/types`, `src/theme`, `src/navigation` | Contratos compartilhados, identidade visual e rotas tipadas, respectivamente. |

Essa é a direção para código novo e para o trecho alterado; arquivos legados podem divergir.
Tipos usados só por uma operação podem permanecer no service, como no fluxo mensal.
Promova-os para `types` quando houver responsabilidade compartilhada; não crie DTO/model/viewmodel
idênticos apenas para formar camadas.

### Legibilidade e estado

- Cada função deve expressar uma intenção; use nomes do domínio, retorno explícito na
  fronteira e tipos para entradas/saídas. Evite `any`, casts sem validação de dados externos,
  booleanos ambíguos e múltiplas operações comprimidas na mesma linha no código novo.
- Derive filtros, contagens e permissões de apresentação dos dados existentes. Não mantenha
  cópias sincronizadas sem necessidade. Edição local, rascunho salvo e publicação são estados distintos.
- Mantenha o formulário no menor dono possível. Extraia componente quando houver bloco
  com propósito próprio; hook quando houver ciclo de vida próprio. Uma função pura basta
  para cálculo; store global não é destino padrão de formulário.
- Preserve rascunho em erro/refoco; confirme descarte. Diferencie falha na escrita de
  escrita concluída cuja releitura falhou. Não repita uma escrita sem reconciliar o estado.
- Descarte respostas de sessão, visita ou requisição antiga. Logout invalida cache e
  subscriptions; uma resposta tardia não pode repovoar dados de outra conta. Preserve
  debounce, seleção e busca na duração prevista pelo fluxo.
- UI impede envio duplicado; backend garante revisão, autorização e atomicidade. `null`,
  campo omitido e `[]` têm significados próprios e devem sobreviver aos mapeamentos.
- Data civil `YYYY-MM-DD` e horário local opcional `HH:mm` não são instantes UTC.
  Centralize conversões; hoje os limites diários usam `America/Sao_Paulo`. Reservas e
  timestamps técnicos preservam instantes. Não aplique uma conversão genérica aos dois casos.

### Backend e crescimento

Hoje as operações mensais usam RPCs transacionais, revisão otimista e RLS. O cliente
apresenta avisos e erros; publicação, conflito por pessoa/data e aceite de troca precisam
continuar garantidos no backend. Preserve a proteção de reservas simultâneas.
Grants e RLS têm responsabilidades distintas no acesso direto pelo SDK; consulte a
[documentação de segurança da Data API](https://supabase.com/docs/guides/api/securing-your-api).

Na futura API Fastify, a direção registrada é regra de negócio em service TypeScript e
persistência/transação em repository, com constraints simples no banco. A presença atual
de RPCs no Supabase não muda essa decisão da API. Migre um fluxo de cada vez, validando
contratos e autorização antes de retirar sua implementação anterior.

Para crescer, limitar consultas ao período e aos dados necessários, paginar listas que
possam crescer e evitar buscar o detalhe de todos os registros para montar um resumo.
A listagem mensal hoje faz uma consulta de detalhes por plano: é um ponto a medir e
evoluir, não um padrão a copiar. Use listas virtualizadas quando o volume justificar.
Adicionar cache exige definir chave, validade e invalidação; otimizar a partir de medidas.

Evolução para SaaS, ainda pendente:

- Definir organização/igreja e vínculos como contexto explícito. Antes de atender várias
  igrejas, garantir isolamento nas consultas, escritas, permissões, arquivos, notificações
  e testes de acesso cruzado; filtro na tela não resolve isolamento.
- Quando houver organização ativa, incluí-la nas chaves de cache e invalidar dados ao trocá-la.
  Até lá, preservar isolamento por sessão/ministério e evitar IDs ou nomes fixos de igreja
  espalhados no cliente. Não adicionar `tenant_id` isoladamente como suposta preparação completa.
- Publicar para uma igreja também exige build de produção, configuração de ambiente,
  diagnóstico sem dados sensíveis e validação dos fluxos reais. Cobrança, planos, modo offline,
  filas ou serviços separados entram por necessidade definida; não são requisitos desta revisão.

## Padrão visual

Use `src/theme/palette.json` como fonte de cores e `fontFamilies.json` para fontes.
`tailwind.config.js` deriva tokens NativeWind; estilos nativos usam `useColors`; Paper e
navegação recebem os mesmos temas em `theme.ts`. A aparência acompanha o sistema.

- Identidade aprovada: base clara com branco/cinza, preto nas áreas de apoio e dourado
  `#E6AD24` para destaque de ações/seleção, com equivalente escuro. Use os tokens
  `background`, `surface`/`card`, `foreground`, `muted`, `border`, `highlight` e respectivos
  contrastes; não replique hexadecimais nas telas nem use dourado como texto pouco legível.
- Arial no iOS/web e sans-serif no Android. Reuse a hierarquia de títulos, textos e metadados,
  espaçamentos, bordas e raios das primitivas e telas do fluxo. Uma mudança global pertence
  ao tema/componente compartilhado, não a exceções espalhadas.
- Prefira `Text`, `Input`, `Textarea`, `SelectField`, `Button`/`DefaultButton`, `Checkbox`,
  `Switch`, `Separator`, `Card` e `Badge` locais. Preserve a licença MIT do código adaptado
  do React Native Reusables. Paper ainda é usado; não introduza outra biblioteca visual.
- `Input`: rótulo/erro/ajuda na primitiva; `containerStyle` espaça o conjunto,
  `fieldClassName` estiliza a caixa e `style` o campo nativo. Busca usa placeholder/ícone
  `left`, sem outra caixa. Select em modal nativo precisa de PortalHost local; consulte
  `RoomReservationModal` antes de alterar posicionamento/fechamento.
- `SelectValue` adapta propriedades por plataforma: `numberOfLines`/`ellipsizeMode`
  seguem para o texto nativo e não para o `span` HTML do Radix no web. Preserve as classes
  de truncamento e faça a adaptação na primitiva compartilhada.
- Cada tela deve ter ação principal clara e estados de carregamento, vazio, erro e sucesso
  recuperável. Em `Pressable` com NativeWind v4, use estilos estáticos e modificadores
  `active:`; callbacks em `style` podem perder suas declarações no runtime nativo.
  Use texto/ícone além de cor para situações e erros. Preserve rótulos acessíveis,
  foco, fonte ampliada e alvos de toque das primitivas; evite altura fixa que corte texto.
- Reutilize cabeçalhos, navegação e padrões de formulário. Adapte à plataforma quando houver
  motivo concreto, como abas nativas no iOS, mantendo o mesmo fluxo e vocabulário do produto.

## Evidências e manutenção

As migrations de novembro alinham o schema mensal e a leitura de vínculos; as de dezembro
habilitam salas/catálogo, operações mensais e Realtime. Arquivos em
[`supabase/migrations`](../supabase/migrations); suítes SQL e comandos no [README](../README.md).
Os documentos anteriores registram testes remotos com dados fictícios/rollback em 2026-12-05.
Esse registro não comprova o estado remoto atual, concorrência real ou prontidão de produção.

Atualize esta referência quando mudar arquitetura, padrão visual ou capacidade do cliente.
Pendências ficam em [TASKS](TASKS.md); regras de produto e trabalho da API em suas referências.
