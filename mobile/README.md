# MJCP Mobile

Aplicativo interno para organizar o serviço das equipes da igreja.
Comportamento atual em [CONTEXT](docs/CONTEXT.md); ajustes do cliente em [TASKS](docs/TASKS.md).
Regras do produto e trabalho da API ficam na [documentação do backend](../api/README.md).

## Executar

Use Node.js 22.13 ou posterior na série 22 e npm. Na pasta `mobile`:

```sh
npm ci
```

Copie `.env.example` para `.env` e configure somente credenciais públicas:

```env
EXPO_PUBLIC_SUPABASE_URL=https://******.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=******
```

O mobile continua no Supabase para login e acesso a dados. O banco remoto segue o schema
da API, com planos mensais e ocorrências por data. A integração HTTP com o Fastify fica para
depois. As telas que consultam os contratos antigos ainda precisam ser adaptadas.
A view de compatibilidade `profiles` mantém a leitura do próprio perfil para o login.
O cliente consulta os próprios vínculos/ministérios e usa RPCs transacionais para salvar
rascunhos, publicar escalas e operar confirmações/trocas. Admin consulta todos os ministérios;
líder gerencia somente os próprios. Rascunhos são privados do autor. Escritas diretas nas
tabelas de escalas não são concedidas ao cliente. Reservas, catálogo e indisponibilidades
usam permissões específicas, e notificações são restritas ao destinatário.
O comportamento e os limites atuais ficam em [CONTEXT](docs/CONTEXT.md).
Credenciais administrativas e do banco ficam fora do aplicativo e do repositório.

```sh
npm start
```

Também existem `npm run android`, `npm run ios` e `npm run web`; simulador iOS exige macOS.
O Expo Go e a versão web aguardam a restauração da sessão e mostram o login quando não há
sessão válida, tanto em desenvolvimento quanto em produção. Após entrar, abrem em Escalas;
ao sair da conta, retornam ao login.
As versões estão em [package.json](package.json). Sem configuração válida, o app mostra erro.

Em **Escalas → Criar escala**, admin e líderes podem experimentar a montagem mensal:
escolher o ministério (fixo quando há uma única opção), navegar até o mês desejado,
marcar datas ou dias da semana e abrir a prévia de ocorrências com horário opcional.
Essa prévia permanece apenas na tela e é descartada ao sair. A listagem e a edição
antigas continuam pendentes de adaptação; a prévia não depende delas nem da API.

Use uma versão do Expo Go compatível com o SDK 58. Após atualizar o SDK, encerre
o servidor anterior, inicie novamente e escaneie o novo QR Code.
Tente `npx expo start --go --clear`. Para conectar por túnel com Bun instalado:

```sh
bunx expo start --tunnel
```

`@expo/ngrok` está nas dependências de desenvolvimento e é instalado por `npm ci`.
O túnel exige internet no computador e no celular; use o QR Code exibido pelo Expo.

## Componentes de interface

Textos, campos e controles de formulário ficam em `src/components/ui`, com código local
adaptado do [React Native Reusables](https://reactnativereusables.com/) e licença MIT preservada.
Use `Text`, `Input`, `Textarea`, `SelectField`, `Button`, `Checkbox`, `Switch` e `Separator`.
`Input` aceita rótulo, erro, ajuda e ícones; `containerStyle` controla espaçamento externo,
`fieldClassName` aplica fundo/borda à caixa (sem pintar o rótulo) e `style` estiliza o campo nativo.
Buscas usam placeholder e ícone em `left`, sem outra caixa externa. Refs e callbacks nativos
continuam disponíveis.

O app segue a aparência clara ou escura do sistema. A tipografia usa Arial no iOS e no Expo Web
e sans-serif no Android, definida em `src/theme/fontFamilies.json` para NativeWind, Paper e navegação.
As paletas em preto, branco e cinza ficam em `src/theme/palette.json`. Os estilos nativos, ícones,
Paper e navegação usam essas cores, e `tailwind.config.js` gera os mesmos tokens para NativeWind 4.
Use tokens semânticos (`bg-background`, `bg-card`, `text-foreground`, `bg-primary`,
`text-muted-foreground`, `border-border`) em vez de cores por tela.
Erros, avisos e confirmações usam texto e ícones para comunicar o estado.
`Card` padroniza superfícies e `Badge` apresenta metadados/situações. Reutilize-os quando houver
esse papel visual, mantendo ações e estado no componente do fluxo. `DefaultButton` mantém a
API existente sobre `Button`; ambos permitem rótulos em múltiplas linhas e altura mínima de toque.
Seletores em modais nativos precisam de um PortalHost local e ajuste de posicionamento;
`RoomReservationModal` contém o exemplo. Buscas e seleções múltiplas mantêm seus componentes.
Paper permanece nos cartões, avatares, chips e modal de notificações ainda utilizados.

## Validar alterações

```sh
npx tsc --noEmit
npm test
```

Se a saída `.tests-dist` estiver bloqueada por permissões, use uma pasta nova dentro de `.expo`
(ignorada pelo Git), sem alterar permissões dos arquivos:

```sh
node node_modules/typescript/bin/tsc -p tsconfig.test.json --outDir .expo/verification-tests
node --test .expo/verification-tests/tests/*.test.js
```

Os testes de coordenação de telas não renderizam componentes nativos. No celular, confira
login e troca de conta, Minhas/Gerenciadas, criação/montagem/confirmação, trocas e histórico,
notificações, indisponibilidade, repertório, reservas, Equipe e Perfil/logout. Repita os fluxos
com rede lenta, erro e retorno à tela; confira teclado, cabeçalhos e modais.
Os testes de repertório ainda cobrem o código antigo por evento; não comprovam integração com o schema mensal.

O fluxo manual mensal usa `monthlyScheduleService.ts` e as telas `Monthly*`. Na aba Escalas,
“Criar escala mensal” permite selecionar dias e salvar o rascunho; “Gerenciar e rascunhos”
permite reabri-lo. Monte/copie equipes, salve e publique o mês. Integrantes confirmam pelo
plano ou solicitam uma troca, assumida por outro integrante elegível em “Pedidos de troca”.
Edições concorrentes desatualizadas são recusadas; descarte/recarregue antes de tentar novamente.
Importação foi adiada e não está limitada a PDF: poderá usar Excel, Google Sheets ou outra fonte.
Falhas parciais de edição de integrante/capabilities exigem conferir o estado relido antes de repetir.

Os testes Node usam mocks e dados fictícios. Também confira os fluxos afetados no celular
e as permissões no banco. Compilar ou passar testes locais não confirma o ambiente remoto.

## Operação do banco atual

As migrations locais registram a evolução do schema. A migration
`20261116031253_align_api_daily_schema` foi aplicada ao remoto em 2026-11-16 e alinha
as tabelas ao schema da API. Ela mantém contas e catálogos e reinicia o histórico de teste
de eventos, escalas, trocas e avisos, com autorização do responsável.
Com Supabase CLI instalado, selecione o ambiente correto:

```sh
supabase login
supabase link --project-ref YOUR_SUPABASE_PROJECT_REF
supabase migration list
supabase db push --dry-run
```

Revise a lista antes de `supabase db push`. `--dry-run` lista o que seria aplicado sem aplicar,
conforme a [referência do CLI](https://supabase.com/docs/reference/cli/supabase-db-push).
Não use reset remoto nem reparo de histórico automaticamente. Preserve migrations já aplicadas.

`npm test` não executa operações no banco. Ao adaptar um fluxo para o Supabase atual,
verifique com dados fictícios as permissões por papel e vínculo, além das regras de gravação.
O acesso direto pelo SDK inclui perfil/vínculos/ministérios autorizados e os fluxos de salas
e catálogo. A migration `20261205052341_enable_rooms_and_song_catalog`, aplicada em 2026-12-05,
habilita RLS e permissões por coluna nesses dois fluxos sem restaurar os eventos antigos.
`supabase/tests/rooms_and_music.sql` verifica permissões e integridade com usuários fictícios
dentro de uma transação revertida. Execute-o como dono do banco em ambiente de desenvolvimento;
ele precisa criar temporariamente usuários do Auth para exercitar as políticas autenticadas.
Os demais fluxos ainda precisam de adaptação; detalhes no [CONTEXT](docs/CONTEXT.md).

As migrations `20261205163142_enable_monthly_schedule_workflows` e
`20261205163449_enable_schedule_notifications_realtime` foram aplicadas em 2026-12-05.
`supabase/tests/monthly_schedules.sql` verifica rascunhos, publicação, conflitos, histórico,
confirmações, trocas, avisos e proteção contra sobrescrita de edição antiga. Foi executado
em PostgreSQL local descartável e no Supabase, com dados fictícios e rollback.
O teste ainda não cobre conexões realmente simultâneas nem a virada do dia durante uma espera.

Para conferir histórico e integridade sem exportar dados pessoais:

```sql
select version from supabase_migrations.schema_migrations order by version;

select conname, convalidated from pg_constraint
where conrelid in ('public.schedule_occurrences'::regclass, 'public.room_reservations'::regclass)
  and conname in ('occurrences_ministry_date_unique', 'room_reservations_end_after_start');

select count(*) from public.room_reservations where end_at <= start_at;
select count(*) from (
  select ministry_id, date from public.schedule_occurrences
  group by ministry_id, date having count(*) > 1
) duplicates;
```

Constraints `NOT VALID` protegem novas escritas, mas dados antigos precisam de saneamento
antes de `VALIDATE CONSTRAINT`. Registre pendências de migração no [TASK do backend](../api/docs/TASK.md),
sem tokens, identificadores internos ou payloads reais.

## Manter a documentação

CONTEXT descreve o cliente atual; TASKS é o backlog do mobile.
As regras do produto ficam em [REGRAS_DE_NEGOCIO](../api/docs/REGRAS_DE_NEGOCIO.md).
Banco, API e migração ficam no [TASK do backend](../api/docs/TASK.md).
[AGENTS](AGENTS.md) contém as orientações de trabalho.
Atualize esses documentos existentes e remova tarefas concluídas; evite novos planos Markdown.
