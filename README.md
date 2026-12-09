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
