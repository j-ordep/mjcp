# Próximos passos

Revisado em 2026-12-05. Este é o backlog do mobile.
Comportamento atual em [CONTEXT](CONTEXT.md); execução e banco atual no [README](../README.md).

O Supabase recebeu o schema da API, sem os contratos antigos de eventos/escalas/RPCs.
Login, vínculos/ministérios, prévia mensal local, reservas e catálogo de músicas estão no código.
Reservas e catálogo receberam permissões e testes remotos com dados fictícios e rollback;
escalas, equipe, confirmação/trocas, indisponibilidade e repertório ainda precisam de adaptação.
O Supabase continua sendo o backend do mobile e a integração HTTP fica para depois.

## Fluxos completos com o Supabase — implementação autorizada

- [ ] Escalas: substituir consultas legadas por planos mensais e ocorrências; salvar rascunho
  privado, montar equipe com capabilities, publicar atomicamente e consultar participação.
  Verificar concorrência, conflito diário, histórico, confirmações, trocas e notificações.
- [ ] Repertório: adaptar ao vínculo por ocorrência, com ordem, cantor e tom da execução;
  preservar preferências e histórico e conferir autorização por ministério.
- [ ] Importações: adicionar seleção de arquivo e revisão editável antes de persistir.
  PDF da escala aguarda o modelo do usuário para mapear colunas/dados sem adivinhação;
  avaliar extração de texto de TXT/DOCX para cadastro de música sem executar conteúdo.
- [ ] Revisão final: verificar políticas e operações reais com usuários fictícios e rollback,
  testes relevantes, tipos, bundles e análise de segurança; registrar separadamente o que
  foi executado no banco, no cliente e o que ainda exige dispositivo físico.
- [ ] Confirmar reservas por dois pedidos realmente paralelos, além dos testes já executados
  de exclusão, intervalos consecutivos e reativação em transação única. Não persistir fixtures
  fora de transação sem garantir sua remoção.

## Ajustes de navegação e filtros

### Avaliar a prévia mensal antes de ampliar o fluxo

A primeira versão usa ministérios reais e estado local na criação, sem API ou gravação.
Comportamento em [CONTEXT](CONTEXT.md). Tipos, testes da tela e escopos de leitura do banco
foram conferidos; a interação autenticada no navegador e no dispositivo segue pendente.

- [ ] Conferir `CreateScheduleScreen.tsx` na web e no Expo Go, após login: botão somente
  para admin/líder, ministério único fixo, múltiplos ministérios, mês e atalhos semanais,
  exceções, horários opcionais, remoção e aviso de descarte. Conceito: validar uma interação
  antes de persistir seu fluxo. Concluir sem criar planos ou avisos no banco.
- [ ] Definir a próxima pequena entrega para montar equipe por ocorrência e copiar a
  seleção para outros dias. Reaproveitar integrantes e funções reais sem reativar os RPCs
  legados. Conceito: reduzir repetição e revisar exceções. Concluir a definição de como
  pessoa/função são escolhidas e de como substituir uma equipe já preenchida antes de codificar.

Ideias posteriores: reaproveitar o mês anterior e importar CSV com revisão dos dados.

### Outros ajustes

- [ ] Trocar a apresentação do filtro da tela inicial de Escalas por um modal centralizado,
  sem painel inferior nem animação de baixo para cima. Em
  `src/components/schedule/ScheduleMinistryFilter.tsx`, substituir `animationType="slide"`
  e alinhamento inferior por apresentação central com fade. Manter seleção atual,
  “Todos os ministérios”, indicador de filtro ativo, rolagem e fechamento ao selecionar,
  pelo X, toque fora e Voltar do Android. Preservar a combinação com busca e Próximas/Anteriores
  em `src/screens/app/ScheduleScreen.tsx`. **Concluir:** adaptar `tests/scheduleControls.test.ts`
  e `tests/scheduleScreens.test.ts`; conferir nomes longos, fonte ampliada e modal no celular.

## Validação pendente do mobile atual

Os componentes compartilhados, os temas em preto e branco, o layout B de Escalas e o recorte de
simplificação já estão no código. As pendências abaixo são verificações; não implicam
refazer essas implementações. Comandos e alternativa para saída de testes bloqueada
estão no [README](../README.md).

- [ ] Conferir a paleta compartilhada de `src/theme/palette.json` no Expo Go e na web.
  Alterar a aparência do sistema com o app aberto e conferir contraste de texto, ícones,
  calendários, barra de abas, modais e estados de erro nos dois modos. Conferir Arial no iOS/Expo Web
  e sans-serif no Android, incluindo negrito e fonte ampliada.
- [ ] Conferir a abertura no Expo Go com SDK 58 e a barra nativa em `src/components/TabNavigator.tsx`.
  No iOS, verificar troca de abas, área segura, teclado e retorno de Perfil/detalhe, incluindo
  destinos de notificações. No Android e na web, verificar troca de abas e visibilidade de Equipe.
- [ ] Conferir no Expo Go e no navegador a abertura do login sem sessão, restauração de sessão,
  entrada em Escalas após login e retorno ao login após logout, também em desenvolvimento.
  Tipos e testes de navegação/autenticação passaram localmente; falta validar a interação no dispositivo.
- [ ] Validar em Android/iOS, com contas fictícias: login/troca de conta, Minhas/Gerenciadas,
  criação/montagem/confirmação, trocas/histórico/notificações, indisponibilidade, repertório,
  reservas, Equipe e Perfil/logout. Repetir rede lenta, erros e retorno à tela; conferir
  isolamento da sessão e releitura após falha parcial de edição de integrante/capabilities.
- [ ] Conferir foco/teclado, senha e máscaras, erros, campos de leitura e alinhamento vertical;
  nomes longos, listas extensas, fonte ampliada, toque e coerência da identidade visual.
  Em Escalas, conferir destaque da próxima escala e dos atalhos, filtro e criação para gestores.
- [ ] Conferir calendário, selects com muitas opções e rolagem, inclusive dentro de modais.
  Testar fechamento por X, toque fora e Voltar do Android; na reserva, Voltar deve fechar
  primeiro o select e depois o modal. Bundles e testes Node não validam interação nativa.
- [ ] Após a integração HTTP, validar autorização, concorrência e regras devolvidas pela API
  com dados fictícios: liderança no próprio ministério, confirmação/troca até o fim do dia,
  histórico, salas, repertório e notificações/logout. Não recriar o fluxo antigo em SQL.

## Refatorações legadas — reavaliar após adaptação ao schema mensal

Os recortes abaixo foram escritos para os contratos antigos. Reavaliar seus pontos de entrada
e nomes após adaptar escalas/repertório; preservar os cenários de estado e sessão relevantes.
Executar uma tarefa por vez, na ordem abaixo, sem alterar
produto, services, schema ou autenticação. Ler os arquivos indicados e as orientações do AGENTS.
As dependências de eventos/Supabase continuam até a migração; não antecipar contratos HTTP.

**Confirmado no codigo:** os fluxos já foram componentizados, mas `AssignmentPickerModal`
ainda mistura busca/listas com gravação; `MyScheduleParticipationCard` mantém o rascunho do
modal de troca; `MemberEditor` reconcilia quatro estados de edição separadamente;
`EventSetlistScreen` coordena persistência e busca/seleção do catálogo.

Preservar mensagens, estados vazios/erros, confirmações, escopo por ministério, capabilities,
bloqueio no instante de início, atualizações parciais e descarte por sessão/foco/requisição.
Refs de revisão, locks e atualização após escrita confirmada não são sobras. Não criar hooks,
repositories, interfaces ou um componente por linha de JSX para apenas mudar o código de lugar.

### R1 — separar seleção de integrantes e funções da gravação da escala

- [ ] Em `src/components/schedule/AssignmentPickerModal.tsx`, extrair
  `src/components/schedule/AssignmentMemberPicker.tsx` (busca local, lista, seleção e indicação
  de já escalado) e `src/components/schedule/AssignmentRolePicker.tsx` (lista de funções,
  seleção única e indicação de capability incompatível).
  O primeiro recebe `members`, `assignedMemberIds`, `selectedMemberId` e `onSelectMember`;
  o segundo recebe `roles`, `selectedRoleId`, `selectedMemberCapabilityRoleIds`, indicação
  de membro selecionado e `onSelectRole`. Manter `memberSearch` e seu filtro no primeiro.
  O modal mantém carregamento das opções, IDs selecionados, resumo e gravação com avisos.
  Reutilizar `getProfileInitials` de `src/utils/profileAvatar.ts`; remover aliases de setters
  sem comportamento próprio. Não mover permissão, validação de capability ou escrita para os pickers.
  **Concluir:** buscar não perde a seleção, pessoa já escalada não é selecionável, função
  incompatível não dispara seleção e erro de escrita mantém pessoa/função. Preservar o reset
  da busca quando a seleção volta a `null` após sucesso, mesmo se o modal continuar montado;
  fechar manualmente ou falhar não deve introduzir nova limpeza da busca/seleção.
  **Testes:** adaptar `tests/scheduleComponents.test.ts`; criar
  `tests/assignmentPickers.test.ts` para busca, seleção e bloqueios; manter
  `tests/profileAvatar.test.ts`. Cobrir aviso confirmado depois do início e opções atrasadas
  de outra visita/sessão. Sem dependência de outra refatoração.

### R2 — fazer o formulário de troca cuidar do próprio rascunho

- [ ] Em `src/components/schedule/RequestSwapModal.tsx`, colocar o rascunho
  `{ assignmentId, reason }`, candidatos e sua consulta/revisão. Receber atribuições e contexto
  de abertura; enviar os valores ao callback de submissão, sem repassar setters ao pai.
  Em `src/components/schedule/MyScheduleParticipationCard.tsx`, manter confirmação,
  consulta do pedido pendente, criação/cancelamento persistidos, estado de gravação e `onChanged`.
  Abrir inicia pela primeira atribuição e motivo vazio; trocar função invalida a consulta
  anterior imediatamente; erro de escrita mantém o formulário; apenas sucesso fecha e atualiza
  o pedido pendente. Invalidar candidatos ao fechar, perder foco ou trocar sessão.
  **Concluir:** pai apresenta participação e coordena operações persistidas; modal possui o
  formulário, sem uma nova camada de hook/service. Preservar aviso de troca pendente,
  histórico somente leitura, bloqueio no início e releitura de escrita concluída após refoco
  na mesma sessão; resposta de outra sessão não atualiza o pai.
  **Testes:** adaptar `tests/scheduleComponents.test.ts` e
  `tests/scheduleScreens.test.ts`; criar `tests/requestSwapModal.test.ts` para rascunho,
  reabertura, candidatos fora de ordem e invalidação. Manter `tests/scheduleParticipation.test.ts`
  e `tests/notificationPayload.test.ts`. Independente de R1; executar depois para limitar o diff.

### R3 — reunir o rascunho e a reconciliação do editor de integrante

- [ ] Em `src/components/ministry/MemberEditor.tsx`, reunir `selectedMember`, `selectedUser`,
  `selectedRoleIds` e `isLeader` em um único estado de rascunho. Inicialização, inclusão
  persistida e `reconcileEditor` substituem esse objeto juntos; edição de liderança/funções
  usa atualização funcional sem apagar os outros campos. Loading/erro e refs de lock/foco
  continuam separados. Não criar componente ou reducer genérico só para encapsular setters.
  **Concluir:** falha parcial relê e mostra exatamente o integrante persistido, sem manter
  simultaneamente modo de inclusão e edição; capability vazia continua sendo `[]`.
  Manter revalidação de liderança, remoção por RPC, confirmação expirada, histórico e lock
  compartilhado com `src/screens/app/ManageMinistryMembersScreen.tsx` até terminar a releitura.
  **Testes:** `tests/memberComponents.test.ts`, `tests/teamScreen.test.ts`,
  `tests/ministryService.test.ts`. Cobrir inclusão com falha de capabilities, releitura que
  falha e conclusão após refoco/troca de conta. Sem dependência de banco ou de R1/R2.

### R4 — tirar busca e seleção do catálogo da coordenação do repertório

- [ ] Criar `src/components/music/SetlistSongPicker.tsx` com busca local, filtro por
  música/artista e lista para adicionar. Receber `songs`, IDs já selecionados, `disabled`
  e `onAddSong`; manter busca/filtro no componente, sem consultar ou salvar dados.
  Em `src/screens/app/EventSetlistScreen.tsx`, conservar evento autorizado, catálogo carregado,
  persistido/rascunho, assinatura de alterações, gravação, releitura e proteção de saída.
  Reutilizar `src/components/music/SetlistEditor.tsx` para a lista ordenada existente.
  **Concluir:** selecionar música já incluída não duplica; busca não altera o rascunho;
  refresh/refoco/erro não o substituem. Preservar ordem, `song_key`, `null`, repertório vazio,
  descarte confirmado e diferença entre escrita falha e escrita salva sem releitura.
  A busca atual dura enquanto a tela está montada, inclusive ao cancelar/reabrir a edição.
  Preservar essa duração: o ramo `isLoading` atual desmonta o conteúdo, então manter o picker
  montado e oculto durante carregamento/consulta, mostrando-o somente na edição. Não limpar
  a busca ao cancelar ou iniciar outra edição da mesma tela.
  **Testes:** `tests/eventSetlistScreen.test.ts`, `tests/musicService.test.ts` e novo
  `tests/setlistSongPicker.test.ts` (busca, duplicidade e disabled). Independente das anteriores;
  manter o contrato por evento neste passo.

### Verificação e limite da refatoração

Após cada tarefa, executar `npx tsc --noEmit`, compilar pelo runner existente e rodar apenas
os testes indicados; ao terminar o conjunto, executar `npm test`. Exemplo para R1:

```sh
npm run test:build
node --test .tests-dist/tests/scheduleComponents.test.js .tests-dist/tests/assignmentPickers.test.js .tests-dist/tests/profileAvatar.test.js
```

Se houver `EPERM`, usar a alternativa do README com uma saída nova em `.expo` e os mesmos
nomes de testes. `tests/screenTestHelpers.ts` não renderiza os filhos: testar cada componente
extraído diretamente e, no pai, verificar props/callbacks; não apagar cenários para acomodar
a extração. Não introduzir framework. No celular, repetir os fluxos afetados com rede lenta,
voltar/refocar, erro, teclado e fonte ampliada, conforme a validação acima. Revisar diff/imports;
sem dados reais, mudanças de mensagens/tema ou código morto. Testes ainda não executados nesta rodada.

Não refatorar agora `CreateEventScreen`, `EventAudienceSection` ou `EventRoomSection`:
audência/sala já possuem estado próprio, e a migração retirará esse módulo. Salas já separa
`RoomReservationModal`/`CalendarModal`; manter consulta e revisão da data juntas em
`RoomsScreen`, sem outra extração motivada apenas pelo número de hooks.

## Integração futura com a API

Banco, API e migração dos dados ficam no [TASK do backend](../../api/docs/TASK.md).
As [regras de negócio](../../api/docs/REGRAS_DE_NEGOCIO.md) são a referência única do produto.
Esta etapa está adiada. Retomar a integração quando a API estiver pronta para assumir os fluxos.

- [ ] Adaptar os services para HTTP por fluxo, preservando sessão, logout, tratamento de erros,
  falhas de SecureStore, descarte de respostas atrasadas e invalidação dos caches.
- [ ] Implementar o fluxo principal de criação mensal: ministério/mês, dias e horário informativo opcional,
  geração com exceções, edição de pessoas/funções e gravação em lote com IDs preservados.
- [ ] Integrar rascunho persistido e publicação pela API; mostrar ao autor avisos de conflito,
  preservar o trabalho em erro e só atualizar a equipe após confirmação do servidor.
- [ ] Oferecer edição individual e acréscimo de ocorrências conforme o contrato da API;
  após ajuste publicado, invalidar as consultas afetadas e apresentar os avisos correspondentes.
- [ ] Integrar presets de agenda e cópia de equipes, sem controle de vagas ou quantidades
  obrigatórias; tratar integrantes indisponíveis ou sem habilitação retornados pela API.
- [ ] Manter os cards pessoais e oferecer consulta mensal do ministério com os dados autorizados
  pela API; adaptar filtros e navegação sem duplicar registros entre visualizações.
- [ ] Validar a apresentação mensal no celular e a edição com recorte semanal; o layout exato
  e a escolha entre agenda/calendário permanecem abertos. O PDF é referência, não um layout obrigatório.
- [ ] Tratar repetição de requisições após falha de rede conforme o contrato de idempotência,
  preservando a intenção do comando; impedir toque repetido na UI não substitui a garantia da API.
- [ ] Adaptar os avisos e sugestões de integrantes, distinguindo rascunho, conflito bloqueante
  na publicação e avisos de dia indisponível conforme as regras compartilhadas.
- [ ] Retirar telas, services, audiência e vínculos de eventos depois de adaptar repertórios,
  reservas, notificações e bloqueios ao novo domínio.
- [ ] Retirar o SDK e a configuração do Supabase somente após validar autenticação, dados
  e notificações substitutos nos fluxos do cliente.

## Aprendizado aplicado ao mobile

- [ ] Contratos HTTP e DTOs: apresentar erros de autorização, conflito e publicação sem
  reproduzir as garantias de integridade do servidor em checks locais.
- [ ] Separar estado de edição, rascunho persistido e publicação; tratar respostas atrasadas,
  troca de sessão, caches e reenvios conforme o contrato da API.
- [ ] Entender acesso à API por celular/emulador: loopback depende do dispositivo;
  conferir rede, endereço do servidor e tratamento de falhas.

## Verificações pendentes

- [ ] Confirmar a execução dos testes do mobile no CI.
- [ ] Validar build de produção e variáveis públicas do Expo.
