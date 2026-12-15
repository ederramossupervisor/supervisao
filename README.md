# Supervisão (PWA)

Fase 1: tarefas, agenda (com e-mail de agendamento de veículo) e notas.

## Publicar no GitHub Pages
1. Suba todos os arquivos na raiz do repositório.
2. Settings → Pages → Deploy from a branch → `main` / root.

## Ícones (pasta `icons/`)
- `icon-192.png` — 192×192
- `icon-512.png` — 512×512
- `icon-maskable-512.png` — 512×512, desenho dentro dos ~80% centrais, fundo preenchido
- `apple-touch-icon.png` — 180×180, sem transparência
- `favicon-32.png` — 32×32

## Supabase
- Crie seu usuário em Authentication → Users.
- Desative o cadastro público (Allow new users to sign up).
- Se mudar a URL do site, inclua-a em Authentication → URL Configuration.

## Atualizações
Ao alterar arquivos do app, aumente `VERSAO` em `sw.js` para forçar a atualização do cache.

## Vários supervisores (convites)

- Cada supervisor vê só os próprios dados (agenda, tarefas, notas, roteiros, pareceres, e-docs, lembretes e notificações) e as escolas que escolheu. Cronograma do Circuito, legislações, modelos e links são compartilhados: todos leem, só o administrador altera.
- O administrador convida por e-mail em **Conta → Equipe**. A pessoa recebe o link, cria a senha e marca as escolas que supervisiona.
- Ordem para publicar: (1) desligar o cadastro aberto em Authentication; (2) rodar `supabase/migrations/20261212_multiusuario.sql`; (3) publicar as Edge Functions `lembretes` (atualizada) e `convidar` (nova); (4) publicar o app.
- Novas escolas entram pelo SQL (`insert into escolas (nome) ...`); depois cada supervisor as marca em Conta.
- Para tornar alguém administrador: `update perfis set papel = 'admin' where user_id = '...';`

## CadEJA

Tela `#cadeja` (aberta pelo botão “Abrir CadEJA” nas tarefas com “CadEJA” no título): sobe a planilha “solicitações de vagas”
do portal, mostra quem está com situação “Aguardando contato”, o usuário escolhe a escola de cada cidadão e o app envia um
e-mail por cidadão. Cada envio e cada resposta colada ficam no Registro. Ao enviar todos, a tarefa recorrente de verificação
é concluída (e a próxima ocorrência da série aparece).

- Banco: `supabase/migrations/20261215_cadeja.sql` (não guarda CPF nem data de nascimento).
- Envio automático: `apps-script/Code.gs` (Apps Script completo, já com a ação `email`; publique uma nova versão). Sem ele, o app oferece o envio manual (mailto).
