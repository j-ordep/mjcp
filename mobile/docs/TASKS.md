# Backlog mobile

Revisado em 2026-12-07. Apenas trabalho pendente; estado/arquitetura em
[CONTEXT](CONTEXT.md), comandos e matriz básica de verificação no [README](../README.md).
Detalhar arquivos/funções, conceito e verificação do recorte ao iniciá-lo; remover concluídos.
Itens adiados ou para reavaliar não autorizam sua execução automática.

## Opção A — aceite visual pendente

- [ ] Conferir no iPhone o fundo dourado e o ícone de adicionar do botão Criar escala
  e a borda de Ver escala e confirmar. Ambos usam estilos estáticos/modificadores
  `active:`, pois a camada nativa do NativeWind v4 não preserva callbacks em `style`.
  Arquivos: `MonthlySchedulesScreen` e teste `monthlySchedulesHome`; validar toque,
  contraste e navegação no iOS/Android e no Expo Web.

- [ ] Conferir o percurso Principal → Criar → Datas → Equipes → Revisão → Publicar no
  Expo Go e no Expo Web, incluindo retomada de rascunho, troca de dia, busca de pessoas,
  cópia de equipe e avisos por data. Conferir principal com cards mensais, visão completa do
  mês/Com você, Criar reconhecendo mês existente, inclusão de quintas com revisão e preservação
  dos domingos/equipes, rascunho privado de outro autor e retomada de rascunho envelhecido.
  Conferir calendário/domingo e recuperação de erro/resposta perdida/duplicidade parcial,
  com confirmação antes de descartar edições. Tipos, 464 testes e exports iOS/Android/web passaram
  localmente; isso não comprova interação visual/nativa. Comparar com a opção A aprovada,
  branco/preto/dourado `#E6AD24`, claro/escuro, teclado e fonte ampliada. iOS mantém a barra
  nativa e sua aparência do sistema; Android/web usam barra preta com destaque dourado.

## Fluxos com Supabase

- [ ] Adaptar gestão de equipe/funções e edição de perfil aos contratos atuais. Preservar
  liderança por vínculo, capabilities, histórico e reconciliação após falhas parciais.
- [ ] Adaptar repertório ao vínculo por ocorrência, com ordem, cantor e tom da execução;
  preservar preferências/histórico e autorização por ministério.
- [ ] Testar publicação, inclusão em lote de novos dias, edição e aceite de troca em conexões realmente paralelas e a
  virada do dia após espera pela trava. Cobertura sequencial não comprova esses cenários.
- [ ] Testar reservas por dois pedidos paralelos, além da cobertura SQL de sobreposição,
  reativação e intervalos consecutivos. Garantir rollback/remoção de fixtures fictícias.
- [ ] Revalidar avisos de segurança registrados no Supabase: extensão `btree_gist` em
  `public` e proteção de senhas vazadas no Auth. Diagnosticar o ambiente antes de alterar.
  Referências: [extensões](https://supabase.com/docs/guides/database/database-linter?lint=0014_extension_in_public)
  e [senhas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

## Validações para publicação

Executar nos fluxos adaptados; contratos antigos pendentes não contam como validados.

- [ ] Expo Go SDK 58 e Expo Web: restaurar sessão, login, troca de conta, logout e
  isolamento de caches/respostas. iOS: abas nativas, área segura e retorno de detalhes;
  Android/web: abas e visibilidade de Equipe. Incluir destinos de notificações.
- [ ] Escalas: participações/ministérios/rascunhos, filtros, criação, montagem, cópia,
  publicação, confirmação, trocas, histórico e avisos. Repetir com erro/rede lenta/refoco,
  concorrência e descarte/releitura após edição antiga, preservando rascunhos.
- [ ] Salas, catálogo, indisponibilidade, equipe, perfil e repertório: conferir conforme
  adaptação, incluindo releitura após falha parcial de integrante/capabilities.
- [ ] Padrão visual: claro/escuro com mudança do sistema em execução, contraste do dourado,
  Arial/sans-serif e negrito, fonte ampliada, nomes longos, listas extensas, toque, foco,
  teclado e campos de senha/leitura. Conferir calendários/selects/modais conforme README.
- [ ] Confirmar testes no CI, tipos, exports/bundles das plataformas e build de produção
  com variáveis públicas corretas. Fazer revisão de segurança dos fluxos reais; registrar
  separadamente evidência local, remota e em dispositivo físico.

## Manutenção legada — reavaliar após adaptar contratos

As propostas R1–R4 abaixo preservam pendências anteriores; não são uma fila obrigatória
de extrações. Conferir os pontos de entrada atuais antes de executar. Priorizar o fluxo
mensal, sem copiar bloqueio antigo por horário de início: hoje vale o fim do dia da ocorrência.
Aplicar as fronteiras e os cuidados de estado do CONTEXT. Não criar novas dependências.

| Recorte | Intenção e arquivos | Verificação existente |
| --- | --- | --- |
| R1 | `AssignmentPickerModal`: separar busca/seleção de pessoas e funções da gravação, se o componente continuar necessário. Reusar `getProfileInitials`. | `scheduleComponents.test.ts`, `profileAvatar.test.ts`; testar seletores diretamente se extraídos. |
| R2 | `RequestSwapModal` possui formulário/candidatos; `MyScheduleParticipationCard` coordena confirmação e operações persistidas. | `scheduleComponents.test.ts`, `scheduleScreens.test.ts`, `scheduleParticipation.test.ts`, `notificationPayload.test.ts`. |
| R3 | `MemberEditor`: reunir rascunho de integrante/usuário/funções/liderança e reconciliar após escrita parcial. | `memberComponents.test.ts`, `teamScreen.test.ts`, `ministryService.test.ts`. |
| R4 | Repertório: separar busca/seleção de músicas da coordenação de persistência, depois de definir o destino do legado `EventSetlistScreen`; reusar `SetlistEditor`. | `eventSetlistScreen.test.ts`, `musicService.test.ts`; adaptar ao contrato por ocorrência. |

Critérios a preservar em cada recorte:

- R1: busca mantém seleção; já escalado e função incompatível não são selecionáveis.
  Erro mantém pessoa/função; apenas reset por sucesso limpa busca conforme o fluxo atual.
  Cobrir opções atrasadas, outra sessão/visita e confirmação expirada.
- R2: abrir inicia atribuição/motivo; trocar atribuição invalida candidatos imediatamente.
  Fechar/perder foco/trocar conta invalida consultas. Erro preserva formulário; sucesso
  fecha/atualiza. Escrita concluída após refoco exige releitura na mesma sessão.
- R3: rascunho coerente após inclusão parcial; `[]` continua capability vazia. Preservar
  revalidação de liderança, remoção autorizada, confirmação expirada e lock compartilhado
  com `ManageMinistryMembersScreen` até concluir releitura, inclusive quando ela falhar.
- R4: preservar busca enquanto a tela permanecer montada, inclusive ao cancelar/reabrir,
  e rascunho em refresh/refoco/erro. Não duplicar música nem perder ordem/tom/`null`/lista
  vazia; distinguir escrita falha de escrita salva sem releitura. Se extrair picker,
  o carregamento não deve desmontá-lo e apagar sua busca.

Evitar refatoração cosmética de `CreateEventScreen`, `EventAudienceSection` e
`EventRoomSection`: o domínio de eventos está em retirada. Salas já separa formulário
e calendário; consulta/revisão da data podem continuar juntas em `RoomsScreen`.
O antigo filtro modal de `ScheduleScreen`/`ScheduleMinistryFilter` exige reavaliar uso
antes de mudar apresentação; se ainda necessário, preservar seleção, busca, indicador
ativo e fechamento acessível, cobrindo `scheduleControls` e `scheduleScreens`.

## Evoluções adiadas

- [ ] Importação com seleção de arquivo e revisão editável antes de gravar; aguarda modelo
  de dados. Pode ser PDF, Excel, Google Sheets ou outra fonte, sem restrição a PDF.
  Avaliar TXT/DOCX para cadastro de músicas sem executar conteúdo do arquivo.
- [ ] Reaproveitar mês anterior, presets de agenda e modelos de equipe, revalidando
  vínculos/disponibilidade. Não introduzir vagas/quantidades obrigatórias por função.
- [ ] Medir a listagem mensal e substituir a carga de detalhes por plano por consulta
  de resumo/período e paginação quando necessário, preservando permissões e filtros.

## Integração futura com Fastify e SaaS

A integração HTTP está adiada até a API assumir os fluxos. Banco, autenticação do servidor,
migração e suporte a várias igrejas ficam no [TASK da API](../../api/docs/TASK.md).
As [regras de negócio](../../api/docs/REGRAS_DE_NEGOCIO.md) continuam compartilhadas.

- [ ] Trocar o transporte dos services por fluxo, preservando erros, sessão/logout,
  falhas de SecureStore, respostas atrasadas e invalidação de cache.
- [ ] Integrar os fluxos mensais já existentes ao contrato HTTP: rascunho, publicação,
  edição individual, participações e avisos. Preservar IDs, intenção em reenvios e
  idempotência conforme contrato, sem criar outra experiência mensal concorrente.
- [ ] Validar autorização/concorrência do servidor e consultas diária/semanal/mensal
  sobre os mesmos registros; não reproduzir garantias do backend apenas no cliente.
- [ ] Retirar dependências legadas de eventos após adaptar repertório, notificações e
  demais consumidores. Retirar SDK/configuração Supabase somente se autenticação,
  dados e notificações tiverem substitutos validados.
- [ ] Quando o modelo de organizações estiver definido no backend, integrar contexto
  de igreja ativa, caches por organização e testes de troca/acesso cruzado. Não marcar
  o cliente como SaaS apenas por adicionar um seletor de igreja.

Aprendizado em cada recorte: contratos/DTOs e erros; estado local versus persistido;
sessão, concorrência e reenvio; acesso ao servidor por dispositivo (loopback/rede/WSL).
