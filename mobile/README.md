# MJCP Mobile

Cliente Expo/React Native do MJCP, inicialmente para uma igreja e com evolução prevista
para SaaS. O mobile usa Supabase; a integração HTTP com Fastify está adiada.

- [CONTEXT](docs/CONTEXT.md): estado atual, arquitetura e padrão visual.
- [AGENTS](AGENTS.md): orientações para trabalhar no projeto.
- [TASKS](docs/TASKS.md): backlog e validações pendentes.
- [Regras de negócio](../api/docs/REGRAS_DE_NEGOCIO.md): referência do produto.

## Executar

Use Node.js 22.13 ou posterior na série 22 e npm. Dentro de `mobile`:

```sh
npm ci
```

Copie `.env.example` para `.env` e configure somente credenciais públicas:

```env
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
```

Credenciais administrativas e do banco ficam fora do app e do repositório.
Sem configuração válida, o aplicativo mostra erro. Versões em [package.json](package.json).

```sh
npm start
```

Também existem `npm run android`, `npm run ios` e `npm run web`; simulador iOS exige macOS.
Use Expo Go compatível com o SDK 58. Após atualizar o SDK, encerre o servidor anterior,
inicie novamente e escaneie o novo QR Code. Para limpar cache ou usar túnel:

```sh
npx expo start --go --clear
```

```sh
npx expo start --tunnel
```

`@expo/ngrok` é instalado por `npm ci`. O túnel exige internet no computador e no celular.
Sem sessão, o app abre o login; após entrar, abre Escalas. Logout retorna ao login.

## Verificar mudanças

```sh
npx tsc --noEmit
npm test
```

Para testes específicos, execute `npm run test:build` e use
`node --test .tests-dist/tests/nome.test.js`. Se a saída estiver bloqueada por permissões,
escolha uma pasta nova dentro de `.expo`, ignorada pelo Git, sem alterar permissões:

```sh
node node_modules/typescript/bin/tsc -p tsconfig.test.json --outDir .expo/verification-tests
node --test .expo/verification-tests/tests/*.test.js
```

Os testes de tela usam mocks; os helpers não renderizam os filhos nativos.
Teste componentes extraídos diretamente e confira os callbacks no pai. Testes legados
por evento não comprovam o fluxo mensal. Não introduza framework apenas para uma extração.
`selectValue.test.ts` verifica avisos de propriedades HTML com React DOM/Radix reais;
essa renderização não comprova interação no navegador ou em dispositivo.

No dispositivo e no Expo Web, verifique o fluxo alterado com dados fictícios: caminho feliz,
carregamento, vazio, erro/repetição, rede lenta, sair/voltar e troca de conta. Para UI,
inclua temas claro/escuro, fonte ampliada, nomes longos, teclado, área segura e modais
(X, toque fora e Voltar; selects devem fechar antes do modal pai).

Para escalas, confira criar/reabrir rascunho, montar/copiar equipe, publicar, confirmar,
trocar, histórico e abrir notificações. Uma edição desatualizada deve exigir recarregar,
preservando o trabalho até o descarte. A matriz de pendências fica em [TASKS](docs/TASKS.md).

## Percurso de escalas (opção A)

A principal destaca a próxima participação diária. Minhas/Ministérios exibem um card por
mês/ministério, com contagens completas; filtros qualificam quais meses aparecem. O card
abre todos os dias do mês, com destaque pessoal e filtro Com você. A próxima participação
abre diretamente o dia. Rascunhos, filtros de período e atalhos continuam disponíveis.

1. Em **Criar escala**, uma única área aparece como **Escala de Louvor** (com o nome
   real do ministério), sem seletor. Quem gerencia várias áreas escolhe o ministério.
   Marque os dias no calendário ou use **Selecionar todos os domingos**; outros dias e
   exceções são ajustados tocando nas datas. A consulta identifica o planejamento existente;
   datas já incluídas ficam pretas e intocáveis, e novas datas ficam douradas.
2. Para mês novo ou rascunho próprio, **Montar equipes** salva o rascunho com os novos dias,
   preservando equipes anteriores. Rascunho de outro autor permanece privado e informa que
   o mês está ocupado. Rascunho com dias encerrados oferece retomada para revisar os dias antigos.
3. Para mês publicado, **Montar equipes** abre preparação local somente dos dias novos.
   Também é possível entrar por **Adicionar dias** na visão mensal ou no detalhe diário.
   Voltar às datas preserva equipes dos dias mantidos. Sair pede confirmação de descarte.
4. Monte um dia por vez, com busca de pessoas/funções e avisos por data. Copiar equipe pede
   confirmação e, na inclusão publicada, afeta somente os dias novos. Detalhes são opcionais;
   a revisão informa quando um dia ainda não tem equipe, sem criar regra de vagas obrigatórias.
5. No rascunho, **Ir para revisão/Revisar escala** salva antes do resumo. Na inclusão publicada,
   **Revisar novos dias** prepara a confirmação; **Publicar novos dias** inclui o lote de forma
   atômica. Um conflito impede todo o lote e as equipes existentes são preservadas.
6. **Rascunho** no cabeçalho salva e sai quando aplicável. Retome pela aba Rascunhos.
   Publicadas abrem em leitura; **Editar equipe e detalhes** habilita edição daquele dia.

Não há ação de recarregamento na tela normal. **Atualizar dados** aparece somente em
caso de erro; se houver edições não salvas, pede confirmação antes de descartá-las.
Criação e inclusão exigem conferir o mês antes de repetir uma escrita com falha. Se a
releitura encontrar datas já incluídas, é possível abrir o mês ou revisar só as faltantes.

Verificação local desta alteração: 464 testes, TypeScript e exports iOS/Android/web.
A conferência visual e com dispositivo físico permanece pendente no TASKS.

## Banco e integração

As [migrations](supabase/migrations) registram o contrato Supabase. Confira o ambiente,
a versão da CLI e a ajuda dos comandos antes de operar; opções de destino variam por versão:

```sh
supabase --version
supabase migration list --help
supabase db push --help
```

Confira o histórico aplicado e faça a simulação de envio (`--dry-run`, quando suportado)
para o destino escolhido antes de aplicar migrations. Preserve migrations já aplicadas.
Não use reset remoto nem reparo de histórico automaticamente. Confirme os comandos na
[referência da CLI](https://supabase.com/docs/reference/cli/introduction).

As suítes SQL usam usuários fictícios e transação revertida:

| Arquivo | Cobertura |
| --- | --- |
| [rooms_and_music.sql](supabase/tests/rooms_and_music.sql) | Papéis, reservas próprias, sobreposição, cancelamento, intervalos consecutivos e catálogo. |
| [monthly_schedules.sql](supabase/tests/monthly_schedules.sql) | Rascunhos, publicação, conflitos, histórico, confirmação, trocas, notificações e revisão de edição. |
| [monthly_days.sql](supabase/tests/monthly_days.sql) | Consulta autorizada do mês, privacidade de outro rascunho, inclusão em lote, rollback integral, revisão e preservação de equipes/confirmações. |

A migration `20261207035000_add_monthly_days_atomically` está aplicada no Supabase de
desenvolvimento. A suíte `monthly_days.sql` passou em 2026-12-07 com rollback, incluindo
preservação de IDs/equipes/confirmação, conflito no segundo dia e permissões das duas RPCs.

Execute em ambiente de desenvolvimento como dono do banco; os scripts precisam criar
usuários temporários do Auth. `npm test` não executa essas suítes. Testes sequenciais não
comprovam concorrência entre conexões nem virada do dia durante espera por trava.
Antes de afirmar estado remoto, confira migrations, permissões e integridade nesse destino.
Constraints `NOT VALID` exigem conferir dados antigos antes de `VALIDATE CONSTRAINT`.

Atualize cada documento conforme sua responsabilidade. Histórico operacional detalhado
pertence às migrations e ao Git; pendências de API/banco ficam no [TASK da API](../api/docs/TASK.md).
