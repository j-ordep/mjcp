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

A principal destaca a próxima participação própria e oferece Minhas, Ministérios e
Rascunhos, filtros de período e atalhos para trocas/indisponibilidade. Criar aparece
somente para quem gerencia ministérios.

1. Em **Criar escala**, uma única área aparece como **Escala de Louvor** (com o nome
   real do ministério), sem seletor. Quem gerencia várias áreas escolhe o ministério.
   Marque os dias no calendário ou use **Selecionar todos os domingos**; outros dias e
   exceções são ajustados tocando nas datas. **Montar equipes** salva um rascunho privado
   e abre a etapa seguinte; a equipe ainda não é notificada.
2. Em **Equipes**, monte um dia por vez, busque integrantes e suas funções habilitadas.
   Copiar equipe pede confirmação; título, horário e observações são opcionais.
3. **Ir para revisão/Revisar escala** salva as alterações antes de mostrar o resumo,
   incluindo avisos por data. **Publicar escala** pede confirmação e usa a revisão atual.
4. **Rascunho** no cabeçalho salva e sai. Retome pela aba Rascunhos. Publicadas abrem
   no dia escolhido; **Editar equipe e detalhes** habilita edição explícita daquele dia.

Não há ação de recarregamento na tela normal. **Atualizar dados** aparece somente em
caso de erro; se houver edições não salvas, pede confirmação antes de descartá-las.

Verificação local desta alteração: 439 testes, TypeScript e exports iOS/Android/web.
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

Execute em ambiente de desenvolvimento como dono do banco; os scripts precisam criar
usuários temporários do Auth. `npm test` não executa essas suítes. Testes sequenciais não
comprovam concorrência entre conexões nem virada do dia durante espera por trava.
Antes de afirmar estado remoto, confira migrations, permissões e integridade nesse destino.
Constraints `NOT VALID` exigem conferir dados antigos antes de `VALIDATE CONSTRAINT`.

Atualize cada documento conforme sua responsabilidade. Histórico operacional detalhado
pertence às migrations e ao Git; pendências de API/banco ficam no [TASK da API](../api/docs/TASK.md).
