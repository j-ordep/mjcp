# Contexto do mobile

Aplicativo interno para organizar escalas, equipe, salas e músicas de uma igreja.
As regras do produto ficam em [REGRAS_DE_NEGOCIO](../../api/docs/REGRAS_DE_NEGOCIO.md).
Este arquivo descreve o código do cliente e a estrutura remota que ele usa.

## Confirmado no código

O cliente usa o SDK Supabase para autenticação e acesso direto aos dados.
A integração com a API Fastify está adiada.
A navegação aguarda a restauração da sessão no Expo Go e na web. Sem sessão válida,
mostra o login em desenvolvimento e produção; após entrar, abre em Escalas. Sair retorna ao login.
O login usa componentes locais de `src/components/ui`; no navegador, o formulário não
intercepta os cliques para executar `Keyboard.dismiss`.

O iOS usa a barra de abas do sistema com símbolos SF. Android e web usam a barra do
React Navigation renderizada em JavaScript. As três plataformas abrem em Escalas,
compartilham Salas e Músicas e mostram Equipe apenas para admin ou líder com vínculo
confirmado. Perfil e notificações ficam no cabeçalho.

A interface usa preto, branco e cinza nos dois temas e segue a preferência visual
do sistema. A tipografia usa Arial no iOS e no Expo Web e sans-serif no Android.

Em Escalas, o botão de criação aparece para admin ou para quem lidera algum ministério,
conforme os vínculos do usuário da sessão. A criação abre uma prévia mensal:
admin escolhe qualquer ministério; líder escolhe entre os que lidera. Uma única opção
fica selecionada e fixa. O calendário permite marcar dias e usar atalhos por dia da semana;
a prévia mostra uma ocorrência por data, em ordem, com horário informativo opcional.
Datas anteriores a hoje, no fuso da igreja, ficam desabilitadas. Trocar mês ou ministério
limpa a seleção. Salvar cria um rascunho privado e abre a montagem da equipe por ocorrência.
O autor pode reabrir, editar, remover datas do rascunho e copiar equipes entre dias.
As opções respeitam funções habilitadas e conflitos por data; indisponibilidades geram avisos.
A publicação é atômica e idempotente. Ocorrências publicadas podem ser adicionadas/editadas
até o fim do seu dia na igreja. Alterações e publicações notificam os envolvidos.
O banco compara a revisão carregada antes de gravar: um editor desatualizado não desfaz
uma troca aceita ou outra edição. A tela preserva o rascunho e permite descartar/recarregar.

A aba usa `MonthlySchedulesScreen`, com participações próprias, visão do ministério e gestão,
além de consultas por dia, sete dias e mês sobre os mesmos registros. `MonthlyPlanScreen`
permite confirmar participação, pedir/cancelar troca; `MonthlySwapsScreen` permite assumir
uma participação elegível. O banco serializa as escritas e preserva a autoria das trocas.
Notificações abrem o plano ou os pedidos correspondentes. Indisponibilidades são pessoais.

Salas consulta a agenda diária, cria, edita e cancela reservas independentes de eventos.
O formulário possui datas inicial/final explícitas e preserva os instantes ao gravar.
O banco impede intervalos ativos sobrepostos e aplica propriedade por usuário; horários
consecutivos são permitidos e cancelar libera o período. O cliente apresenta conflitos,
evita submissões duplicadas e reconcilia a agenda após concluir uma escrita em outra visita.

O catálogo de músicas permite leitura a usuários autenticados e cadastro/edição por admin
ou líder. O formulário registra título, artista, tom, BPM, categoria e link HTTP(S) validado.
Repertório, preferências de cantor e importação de arquivos ainda estão pendentes.

As telas/services legados de eventos e escalas continuam no repositório para transição,
mas a aba de Escalas usa somente o contrato mensal. Gestão de equipe/funções, perfil e
repertório ainda possuem contratos antigos a adaptar. Seus testes com mocks não comprovam
integração remota; preservar caches e invalidação por sessão durante a adaptação.

## Banco remoto alinhado à API

Em 2026-11-16 foi aplicada a migration `20261116031253_align_api_daily_schema`:

- As 16 tabelas de domínio correspondem ao schema exportado de `api/src/modules/**/*.tables.ts`.
- `users`, `ministry_positions` e `ministry_member_capabilities` substituem os nomes antigos.
- `schedule_plans`, `schedule_occurrences` e `schedule_occurrence_assignments` representam o fluxo mensal.
- Contas do Auth, usuários, ministérios, funções, vínculos, capabilities, indisponibilidade,
  salas, reservas e músicas foram mantidos. Eventos, escalas, trocas e avisos antigos de teste
  foram descartados com autorização do usuário; planos e ocorrências iniciam vazios.
- O banco mantém tipos, FKs, unicidades e checks simples. Não há triggers de negócio de escalas.
  No cliente Supabase, as operações mensais agora ficam em funções transacionais privadas;
  a API TypeScript terá sua implementação própria quando sua integração for retomada.
- As tabelas novas têm RLS habilitado. A view `profiles` permite apenas ler o próprio perfil,
  mantendo o login atual; o trigger do Auth somente cria o correspondente registro em `users`.
- A migration `20261116033652_read_monthly_preview_ministries` libera somente leitura
  dos próprios vínculos e dos ministérios dos quais a pessoa participa; admin lê todos
  os ministérios. O service restringe as opções de criação aos vínculos de liderança.
  Essa migration não concede escrita nem adiciona funções/triggers de negócio.
- Em 2026-12-05, `20261205052341_enable_rooms_and_song_catalog` liberou leitura autenticada
  de salas, reservas e músicas, escrita de reservas próprias e gestão do catálogo por admin
  ou líder. RLS e privilégios por coluna protegem dono, IDs e timestamps de criação.
  Os testes `supabase/tests/rooms_and_music.sql` foram executados no remoto com usuários
  fictícios e rollback: acesso anônimo, escrita de terceiros, sobreposição, reativação,
  intervalos consecutivos, cancelamento, papéis do catálogo e validações.
- `20261205163142_enable_monthly_schedule_workflows` habilita as nove RPCs mensais,
  leitura com RLS, bloqueios pessoais e notificações do destinatário. Escritas de escalas
  passam exclusivamente pelas operações autorizadas, com trava transacional compartilhada
  e revisão otimista. O teste `supabase/tests/monthly_schedules.sql` passou localmente em
  PostgreSQL/WASM e no Supabase, com usuários fictícios e rollback. Corridas entre conexões
  simultâneas e passagem da meia-noite durante espera ainda exigem teste específico.

## Transição e pendências

O contrato de ocorrência usa `date` civil e `time` informativo opcional, sem evento nem
intervalo de horário. As regras completas ficam na referência de negócio, sem duplicação aqui.
A API ainda cria somente o rascunho mensal vazio; autenticação por token, persistência das
ocorrências, publicação e consultas continuam pendentes no backend.

Enquanto o mobile permanece no Supabase, evoluir os services e as permissões sobre o schema
atual, por fluxo. A escala manual já grava pelo contrato mensal. Importação foi adiada:
poderá partir de PDF, Excel, Google Sheets ou outra fonte. As tarefas de integração futura
com a API continuam em [TASKS](TASKS.md).
Tipos e testes locais não comprovam integração nem interação nativa após a troca de schema.

- [TASK do backend](../../api/docs/TASK.md): banco, API e definições.
- [README](../README.md): execução e verificações do cliente.
