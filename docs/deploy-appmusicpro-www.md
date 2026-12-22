# Pubblicare la landing appmusicpro su www.musicproeventi.it

Fix badge App Store / Google Play (PR mergiata su `main`). Il deploy **non** passa da `npm run vai` — serve lo script FTP dedicato.

## 1. Dal terminale, vai al repo

```bash
cd "/Users/mauroandreoni/Cursor/MusicPro School"
git checkout main
git pull origin main
```

## 2. Variabili in `.env` (root repo)

Servono almeno:

```env
FTP_HOST_WWW=www.musicproeventi.it
WWW_FTP_USER=…
FTP_PASS_WWW=…
```

Opzionale (default `/`):

```env
WWW_FTP_REMOTE_PATH=/
```

## 3. Deploy FTP landing + badge

```bash
npm run deploy:www-appmusicpro
```

Carica:

- `appmusicpro.html`
- `appmusicpro/index.html`
- `appmusicpro/badge-app-store-it.svg`
- `appmusicpro/badge-google-play-it.png`

## 4. Verifica

Apri https://www.musicproeventi.it/appmusicpro/ (hard refresh o finestra privata).

Nel sorgente pagina devono comparire `badge-app-store-it.svg` e `badge-google-play-it.png`, non più i vecchi pulsanti con SVG inline.

```bash
curl -sL "https://www.musicproeventi.it/appmusicpro/" | grep -E 'badge-app-store|badge-google-play'
```

## Nota su `VAI`

`npm run vai` / `bash scripts/vai.sh` pubblica School (Vercel), iscrizione, Supabase, ecc. **Non** aggiorna `www.musicproeventi.it/appmusicpro/`.

Per un VAI completo serve anche `gh auth login` su quel Mac.