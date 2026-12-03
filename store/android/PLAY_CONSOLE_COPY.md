# Google Play Console — testi pronti (v1.1.0)

Package: `it.musicproeventi.school`  
AAB stabile: `~/.config/musicpro-school/dist/musicpro-school-1.1.0-2.aab` (versionCode **2**)

Sostituire `[EMAIL_DEMO]` / `[PASSWORD_DEMO]` prima dell’invio (password **non** in git).

---

## Account deletion URL (policy 5.1.1)

```
https://school.musicproeventi.it/login?redirect=%2Fdashboard%2Fimpostazioni
```

Dopo il login: **Impostazioni → Elimina account** (disattiva accesso app; anagrafica associativa gestita da segreteria).

---

## App access / Review notes — English

```
MusicPro School is the official Android client for enrolled members, teachers, and families of the MusicPro School association. It is not a public brochure site: most features require sign-in.

- Home URL loaded in the WebView: https://school.musicproeventi.it/dashboard
- Unauthenticated users are redirected to the login page on the same domain.

Sign-in required — test account:
  Email: [EMAIL_DEMO]
  Password: [PASSWORD_DEMO]

After login you can use: personal area, room bookings, lesson packages, shop credits, marketplace, and (for teachers) the Lessons area. Payments open on Nexi XPay (ecommerce.nexi.it) inside the WebView or external browser as configured by the payment page.

Account deletion (Play policy 5.1.1): https://school.musicproeventi.it/login?redirect=%2Fdashboard%2Fimpostazioni — sign in, open Settings, use “Elimina account” to deactivate app access.

Privacy: https://www.musicproeventi.it/privacy.html
Support: https://school.musicproeventi.it
```

---

## App access / Note revisori — Italiano

```
MusicPro School è il client Android ufficiale per associati, docenti e famiglie dell’associazione scuola di musica. Non è un sito vetrina pubblico: la maggior parte delle funzioni richiede accesso.

- URL iniziale nel WebView: https://school.musicproeventi.it/dashboard
- Senza sessione l’utente viene reindirizzato al login sullo stesso dominio.

Accesso richiesto — account dimostrazione:
  Email: [EMAIL_DEMO]
  Password: [PASSWORD_DEMO]

Dopo l’accesso: area personale, prenotazioni sale, pacchetti lezioni, shop crediti, mercatino, area Lezioni (docenti). I pagamenti passano da Nexi XPay (domini *.nexi.it) nel WebView o nel browser.

Eliminazione account (policy Play 5.1.1): https://school.musicproeventi.it/login?redirect=%2Fdashboard%2Fimpostazioni — accedi, vai in Impostazioni, «Elimina account» per disattivare l’accesso all’app.

Privacy: https://www.musicproeventi.it/privacy.html
Supporto: https://school.musicproeventi.it
```

---

## Data safety — English (questionnaire helper)

- **Collected:** email, name, phone (profile); user IDs / session tokens; bookings, lessons, attendance, marketplace posts.
- **Not collected by the shell:** precise location, contacts, calendar, photo gallery, payment card numbers (checkout on **Nexi XPay** only).
- **Shared:** Supabase hosting (auth/API); Nexi sees payment fields only on their pages.
- **Encrypted in transit:** HTTPS; Android app disables cleartext.
- **Deletion:** Settings → Elimina account (see URL above).
- **Android permission:** `INTERNET` only — load `https://school.musicproeventi.it`, Supabase, Nexi.

---

## Sicurezza dati — Italiano (helper questionario)

- **Raccolti:** email, nome, telefono; ID utente / token; prenotazioni, lezioni, presenze, annunci mercatino.
- **Non raccolti dal guscio:** posizione precisa, rubrica, calendario, galleria, numeri carta (pagamento solo su **Nexi XPay**).
- **Condivisi:** hosting Supabase; Nexi vede solo i campi di pagamento sulla propria pagina.
- **Crittografia:** HTTPS; cleartext disabilitato nell’app.
- **Eliminazione:** Impostazioni → Elimina account (URL sopra).
- **Permesso Android:** solo `INTERNET`.

---

## Verifica tecnica (guscio) — riepilogo

| Controllo | Esito |
| --- | --- |
| applicationId / versionName / versionCode | OK — `it.musicproeventi.school`, `1.1.0`, **2** |
| targetSdk / compileSdk 36 | OK |
| Permessi | OK — solo INTERNET |
| Cleartext | OK — off |
| WebView allowlist + link esterni | OK — school, `*.nexi.it`, `*.supabase.co`; altri host → browser |
| AAB firmato locale | OK — `musicpro-school-1.1.0-2.aab` (`jarsigner -verify`, JDK 17) |
| Account deletion web | OK — login redirect → Impostazioni |

Checklist estesa: `PLAY_FIRST_PUBLISH.md`, `docs/HANDOFF_PLAY_PRODUCTION.md`.