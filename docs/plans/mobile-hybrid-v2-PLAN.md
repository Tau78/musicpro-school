# Mobile v2.0 — Nativi Ibridi (Expo + WebView autenticata)

```
STATUS: ATTIVA
```

Promossa **2026-12-03** — **Onda 1 implementata** (`AuthenticatedWebSheet`, `/api/auth/mobile-session` + `GET /auth/mobile-session`, gating onboarding, link aree web). Gusci `school-shell/` e `school-shell-android/` restano **congelati** finché Play **1.1.0** non è approvata; switch script release in Onda 4.

## Scopo

Sostituire (a Play **1.1.0** approvata e congelamento revocato) i gusci **WKWebView-only** (`school-shell/`, `school-shell-android/`) con **`musicpro/apps/mobile`** (Expo Router ~52, RN 0.76): **schermate natieve** per i flussi ad alta frequenza e **WebView autenticata interna** (`AuthenticatedWebSheet`) per onboarding, pagamenti Nexi, shop e aree web ancora solo SSR.

**Vincoli attuali (2026-12-03)**

| Asset | Stato | Note |
| --- | --- | --- |
| `school-shell/` (iOS WKWebView) | **Congelato** | `npm run testflight` → `school-shell/scripts/xcode-testflight.sh` |
| `school-shell-android/` (Play **1.1.0**, `versionCode` 2) | **Congelato** | Production draft; handoff [`docs/HANDOFF_PLAY_PRODUCTION.md`](../HANDOFF_PLAY_PRODUCTION.md) |
| `musicpro/apps/mobile` | **DRAFT** Expo | `app.json` `1.0.0` build `1`; nessuna `react-native-webview` oggi |
| Web prod | `EXPO_PUBLIC_WEB_URL` default `https://school.musicproeventi.it` | Cookie SSR Supabase; middleware gating onboarding su `/dashboard` |

Policy `#release` / `store-release`: **Expo prebuild locale** ammesso con OK esplicito; **vietato EAS cloud** senza OK Mauro. v2.0 userà `scripts/testflight.sh` (già `testflight:legacy-expo`) e nuovo path Android locale — **non** toccare i gusci finché Play 1.1.0 non è live.

---

## Inventario stato attuale (sola lettura)

### `musicpro/apps/mobile` (Expo)

| Route / modulo | Implementazione | Gap v2.0 |
| --- | --- | --- |
| `login.tsx` | Email/password + biometria (`expo-local-authentication`, SecureStore) | Manca signup, recovery, magic link |
| `(tabs)/dashboard.tsx` | Nativo: home associato/staff, griglia sale, crediti (solo lettura), API Bearer verso web | Shop → `Linking.openURL` browser esterno; nessun gating quota |
| `(tabs)/prenotazioni.tsx` | Nativo: disponibilità, create booking, Nexi/crediti via API + **`Linking.openURL`** | Ritorno Nexi perso; band selection semplificata vs web |
| `mie-prenotazioni.tsx` | Nativo lista/dettaglio/pagamento | Stesso problema Nexi esterno |
| `(tabs)/lezioni.tsx` | Nativo docente + allievo/tutore (`StudentLessonsView`, pacchetti) | `PrepaidPackCheckoutButton` → browser esterno |
| `impostazioni.tsx` | Nativo profilo, password, **elimina account** (`deactivateOwnAccount`) | Manca band, notule, quota panel (sono su web) |
| `calendario-lezioni.tsx` | Nativo calendario | — |
| `contexts/AuthContext.tsx` | Supabase mobile (`createMobileClient` + SecureStore), ruoli/member | Nessun bridge verso cookie web |
| `push-token-registrar.tsx` | Expo Notifications → DB + `POST /api/mobile/expo-push-token` | Android: manca FCM/`google-services.json`, `POST_NOTIFICATIONS` |
| `app.json` | `scheme: musicpro`, `it.musicproeventi.school` | Android senza `versionCode`, senza plugin notifications FCM |

### Web (`school.musicproeventi.it`) — aree rilevanti

| Path | Ruolo | Auth / gating |
| --- | --- | --- |
| `/login`, `/signup`, `/forgot-password`, `/reset-password` | Auth completa | Cookie SSR |
| `/onboarding`, `/onboarding/form`, `/onboarding/quota` | Hub quota + form CF/GDPR | Redirect da middleware se associato incompleto su `/dashboard` |
| `/dashboard` | Home associato/docente/staff | `getMembershipStatus`, banner verso onboarding |
| `/dashboard/shop` | Acquisto crediti Nexi | `dopoPagamento=1` |
| `/dashboard/rette`, `/dashboard/rette/[feeId]` | Pacchetti lezioni / rette | `pagato=1` |
| `/dashboard/market` | Mercatino | — |
| `/dashboard/band`, `/dashboard/band/[id]` | Band e inviti | — |
| `/dashboard/impostazioni` | Profilo esteso, band, notule rimborsi, elimina account | Parità parziale con mobile nativo |
| `/prenotazioni` | Booking pubblico + auth (band, musica insieme, quota alert) | Più ricco del tab mobile |
| `/lezioni/*` (docente) | Calendario, corsi, notule/fatture | Solo docente |
| `/auth/callback` | Scambio code PKCE → cookie session | Usato da magic link / recovery web |

**Supabase Auth:** `additional_redirect_urls` include `musicpro://**` (`supabase/config.toml`) — base per deep link post-recovery / bridge.

---

## Matrice schermo-per-schermo (Web → Mobile v2.0)

Legenda: **N** = Nativo Expo (mantieni/completa) · **W** = WebView autenticata interna · **N→W** = avvio nativo, checkout/pagina pesante in sheet web · **Est** = oggi browser esterno (da eliminare in v2)

| Area utente | Route web | v2.0 Mobile | Note implementative |
| --- | --- | --- | --- |
| **Login** | `/login` | **N** (esiste) | Parità messaggi errore con `LoginForm` web |
| **Biometria sblocco** | — | **N** (esiste) | Solo mobile |
| **Signup** | `/signup` | **N** (da fare) | Form nativo o **W** minimale; link iscrizione FTP opzionale |
| **Recovery password** | `/forgot-password`, `/reset-password` | **N** + deep link | Email → `musicpro://…` → app; reset in **W** o schermata nativa con token |
| **Gating onboarding** | `/onboarding`, `/onboarding/form`, `/onboarding/quota` | **W** (obbligatorio) | Dopo login nativo: se `!membershipStatus.isComplete` → sheet full-screen su `/onboarding/...` finché middleware web non rimanda a `/dashboard` |
| **Dashboard home** | `/dashboard` | **N** (esiste) | Staff/docente: griglia nativa OK; associato: card crediti/prenota |
| **Prenota sala** | `/prenotazioni` | **N** (esiste) | Opzionale **W** per «Musica insieme» / band avanzata finché non portati in nativo |
| **Le mie prenotazioni** | `/prenotazioni/mie` | **N** (`mie-prenotazioni`) | — |
| **Calendario lezioni** | `/lezioni/calendario` (docente web) | **N** (`calendario-lezioni` + tab) | Allievo: tab `lezioni` nativo |
| **Tab Lezioni** | `/dashboard` (widget) + rette | **N** (esiste) | Checkout pacchetto → **N→W** (non Est) |
| **Impostazioni base** | `/dashboard/impostazioni` (anagrafica, password, elimina account) | **N** (esiste) | Store 5.1.1: elimina account resta **nativo** e in evidenza |
| **Shop crediti** | `/dashboard/shop` | **W** | Oggi **Est** da dashboard; Nexi inside sheet |
| **Rette / pacchetti** | `/dashboard/rette` | **W** | Allineare return `pagato=1` |
| **Mercatino** | `/dashboard/market` | **W** | — |
| **Band** | `/dashboard/band` | **W** | Profilo band non presente in `impostazioni` mobile |
| **Notule / fatture associato** | `/dashboard/impostazioni#notule`, rimborsi | **W** | Docente: anche `/lezioni/fatture`, `/lezioni/notule` in **W** |
| **Quota associativa (pay)** | `/onboarding/quota` | **W** (in gating) | Return `dopoPagamento=1` |
| **Pagamento sala Nexi** | return `/dashboard?dopoPagamento=1&bookingId=` | **N→W** | Mint URL via API nativa; apri Nexi in **W**; intercetta return (Onda 2) |
| **Pagamento pacchetto Nexi** | return `/dashboard/rette?pagato=1` | **N→W** | — |
| **Push OS** | `POST /api/mobile/expo-push-token` | **N** (esiste) | Onda 3: FCM Android |

### Ruoli speciali

| Ruolo | Nativo v2.0 | WebView |
| --- | --- | --- |
| **Associato** | Dashboard, prenotazioni, impostazioni, lezioni (se iscritto corso) | Onboarding, shop, rette, market, band, notule |
| **Tutore** | Come associato + ward in dashboard nativa (se già in DB) | Quota/form per sé o link moduli ward in **W** |
| **Docente** | Dashboard staff, lezioni tab, presenze nativo | Notule/fatture, eventuali pagine admin leggere in **W** (fase 2+) |
| **Staff** (admin/segreteria) | Dashboard operativa nativa (calendario sale) | **Fuori scope v2.0 store** — staff usa web; mobile store target = associato/docente/tutore |

---

## Design: ponte sessione (Native Supabase → WebView SSR)

### Problema

- **Mobile:** JWT in SecureStore via `@supabase/supabase-js` (`createMobileClient`).
- **Web:** sessione **cookie** (`@supabase/ssr`) in middleware — la WebView non eredita i token nativi → doppio login o redirect `/login` dentro il sheet.

### Strategia raccomandata (Onda 1)

**A. Bootstrap server one-shot (preferita)**

1. Nuova route web **DRAFT** `GET /auth/mobile-session` (o `POST` con nonce):
   - Input: `Authorization: Bearer <access_token>` dal client nativo (refresh se scaduto lato mobile prima della chiamata).
   - Server: valida JWT con Supabase, emette **cookie session** identici al login web (`createServerClient` setAll), redirect `302` a `?next=/dashboard/shop` (path richiesto).
2. `AuthenticatedWebSheet` carica URL:
   `https://school.musicproeventi.it/auth/mobile-session?next=${encodeURIComponent(path)}`
   con header `Authorization` **non** possibile su WebView iOS → usare **`POST` con body** da `fetch` nativo che ritorna **URL firmato a TTL breve (60s)** con token monouso in query **hash** (non loggato) oppure cookie impostati via risposta e redirect interno `webView.loadUrl(signedUrl)`.

3. **Cookie condivisi:** `WKWebView` / Android WebView su dominio `school.musicproeventi.it` — stessi cookie del browser; nessun secondo login finché refresh token valido.

**B. Iniezione JS (fallback solo dev)**

- Pagina `/auth/mobile-bridge` che esegue `supabase.auth.setSession({ access_token, refresh_token })` via script iniettato da React Native — **sconsigliata in prod** (token in clear nel DOM); usare solo se (A) ritardata.

**C. Refresh coordinato**

- `AuthContext` mobile: su `onAuthStateChange` / refresh, invalidare sheet aperto e rigenerare bootstrap URL.
- Alla chiusura sheet: opzionale `GET /api/auth/session` con Bearer per verificare allineamento (no op su web cookie).

### Sicurezza

- TTL nonce monouso; rate limit; solo `next` path allowlist (`/onboarding`, `/dashboard/shop`, `/dashboard/rette`, …).
- Vietato passare `refresh_token` in query string persistente.
- Log audit senza token.

### Variabili

- `EXPO_PUBLIC_WEB_URL` (già usata per API prenotazioni/pack).
- Nessun secret nel bundle oltre anon key (già presente).

---

## Design: ritorno Nexi + deep link

### Oggi

- Mint pagamento (API web) + `Linking.openURL(nexiUrl)` → Safari/Chrome; return URL punta al **sito web** (`buildRoomBookingReturnUrl`, `buildCreditShopReturnUrl`, `buildQuotaReturnUrl` → query `dopoPagamento=1` / `pagato=1` / `bookingId`).
- L’app nativa **non** riceve l’evento; l’utente resta nel browser.

### Target v2.0

1. **Checkout sempre dentro `AuthenticatedWebSheet`** (o seconda WebView dedicata `PaymentWebSheet`):
   - Flusso nativo continua a chiamare `requestRoomBookingPaymentUrl` / `requestLessonPackCheckoutUrl` con Bearer (come ora).
   - Invece di `Linking.openURL`, aprire sheet su URL Nexi (o su pagina intermedia `/paga-nexi.html` se usata).

2. **Intercettazione navigazione** (`onNavigationStateChange` / `shouldStartLoadWithRequest`):
   - Allowlist host Nexi (`int-ecommerce.nexi.it`, `ecommerce.nexi.it`, … da `nexi-xpay` skill).
   - Quando URL match **return**:
     - `school.musicproeventi.it/dashboard?dopoPagamento=1`
     - `.../dashboard/shop?dopoPagamento=1`
     - `.../dashboard/rette?pagato=1`
     - `.../onboarding/quota?dopoPagamento=1`
     - Opzionale futuro: `musicpro://pay-return?flow=booking&bookingId=…` (registrato in Supabase redirect + `app.json` scheme)

3. **Chiusura sheet + refresh nativo**
   - Emettere evento `paymentReturn` con payload parsato da query.
   - Dashboard: `getMemberCreditBalance`, `listMyBookings`, `getLessonPackProgress`, `listMyEnrollmentWallets` (già usati nei screen).
   - Mostrare toast nativo «Pagamento ricevuto» (parità `BookingPaymentReturnNotice` web).

4. **Onda 2 — deep link cold start**
   - Se Nexi apre browser di sistema in edge case: intent Android + Universal Link iOS su path `/dashboard` con query nota → `Linking.addEventListener` in `_layout.tsx` → stesso handler refresh.

5. **Allineamento mint return URL**
   - Parametro opzionale `returnChannel=mobile` nelle API mint → return URL include `&mobile=1` per logica sheet (senza cambiare esito pagamento server).

---

## Componente `AuthenticatedWebSheet` (specifica)

File previsto: `musicpro/apps/mobile/components/authenticated-web-sheet.tsx` (Onda 1).

| Requisito | Dettaglio |
| --- | --- |
| UI | Modal full-screen (safe area), header nativo «Chiudi», progress bar caricamento |
| WebView | `react-native-webview`; `sharedCookiesEnabled` (iOS); DOM storage on |
| Entry | `openAuthenticatedPath(path: string)` — costruisce bootstrap sessione |
| Gating | Se path target è sotto `/dashboard` e middleware web reindirizzerebbe a `/onboarding`, aprire direttamente `/onboarding` |
| Logout web in sheet | Se WebView naviga a `/login`, chiudere sheet e `signOut()` nativo |
| Links esterni | PDF, `iscrizione.musicproeventi.it`, privacy → `Linking.openURL` (fuori sheet) |
| Accessibilità | Stay-on-screen: niente overflow orizzontale documento (già regola web) |

Dipendenza nuova: `react-native-webview` (compat Expo 52).

---

## Piano a ONDE

### Onda 1 — Sheet + Gating + collegamenti

| # | Deliverable | File / area (indicativo) |
| --- | --- | --- |
| 1.1 | `AuthenticatedWebSheet` + hook `useAuthenticatedWeb` | `apps/mobile/components/` |
| 1.2 | Route web bootstrap sessione mobile | `apps/web/src/app/auth/mobile-session/` (nuovo) |
| 1.3 | Post-login gating: `getMembershipStatus` in `AuthContext` o `index.tsx` → sheet onboarding | `apps/mobile/contexts/AuthContext.tsx` |
| 1.4 | Sostituire **Est** shop/dashboard → `openAuthenticatedPath('/dashboard/shop')` | `dashboard.tsx` |
| 1.5 | Entry rette/market/band da dashboard/impostazioni → **W** | `dashboard.tsx`, `impostazioni.tsx` |
| 1.6 | Signup + forgot password (nativo minimo o **W** su `/signup`, `/forgot-password`) | `login.tsx` + stack routes |
| 1.7 | Smoke: login → onboarding sheet → quota (sandbox Nexi) → dashboard nativa | Manuale + estensione `e2e` opzionale |

**Gate uscita Onda 1:** associato senza quota non vede tab prenotazioni finché onboarding web non completa (parità middleware).

### Onda 2 — Nexi return + refresh dati

| # | Deliverable |
| --- | --- |
| 2.1 | `PaymentWebSheet` o estensione sheet con intercettazione return |
| 2.2 | Prenotazioni + mie-prenotazioni + `PrepaidPackCheckoutButton`: no `Linking.openURL` per Nexi |
| 2.3 | `Linking` handler `musicpro://` + URL universali (iOS Associated Domains / Android intent-filter) |
| 2.4 | Refresh coordinato dashboard + lezioni su `paymentReturn` |
| 2.5 | API mint: parametro return mobile (opzionale) documentato in `school-api` |

**Gate:** pagamento sala sandbox → sheet si chiude → crediti/prenotazione visibili in nativo senza kill app.

### Onda 3 — Android build & FCM

| # | Deliverable |
| --- | --- |
| 3.1 | `app.json`: `android.versionCode` ≥ **3**, `version` semver allineata (es. `2.0.0`) |
| 3.2 | `expo-notifications` + `@react-native-firebase/messaging` **oppure** config plugin Expo FCM — `google-services.json` (non committare secrets; path locale + EAS **no**) |
| 3.3 | Permesso `POST_NOTIFICATIONS` (Android 13+) |
| 3.4 | `expo prebuild` **locale** + `gradle` assembleRelease / AAB script repo (nuovo `scripts/android-aab-expo.sh` o estensione `play-submit` per path `apps/mobile/android`) |
| 3.5 | iOS: `scripts/testflight.sh` resta fonte; bump `ios.buildNumber` in `app.json` |

**Gate:** push token su device fisico Android + TestFlight Expo iOS interno.

### Onda 4 — QA checklist & switch release

| # | Deliverable |
| --- | --- |
| 4.1 | QA matrix (sotto) firmata |
| 4.2 | Aggiornare root `package.json`: `testflight` → `scripts/testflight.sh` (Expo); documentare `testflight:webview-shell` per legacy |
| 4.3 | Play: `PLAY_AAB` da build Expo; `versionCode` 3+ |
| 4.4 | ASC / Play copy: demo login, elimina account (nativo impostazioni), screenshot da build **Expo** |
| 4.5 | Promuovere stato **ATTIVA** in `school-web/MAP_REPO.md` + `store-release` changelog |

---

## QA checklist (Onda 4)

### iOS TestFlight (Expo)

- [ ] Install fresh → login → Face ID opt-in
- [ ] Signup nuovo associato (se abilitato) o istruzioni segreteria
- [ ] Onboarding form + quota in sheet senza secondo login
- [ ] Shop crediti Nexi (sandbox) → sheet chiude → saldo dashboard aggiornato
- [ ] Prenotazione sala Nexi → return → «Le mie prenotazioni» confermata
- [ ] Pacchetto lezioni → rette sheet → saldo pacchetti in tab Lezioni
- [ ] Elimina account (impostazioni nativo) → 5.1.1
- [ ] Push notifica ricevuta (se configurata su iOS)
- [ ] Tester obbligatorio `andreoni.mauro@gmail.com` sul gruppo TestFlight

### Android (internal / production)

- [ ] `POST_NOTIFICATIONS` grant → token registrato
- [ ] Stessi flussi onboarding / shop / prenotazioni
- [ ] Back gesture chiude sheet senza logout indesiderato
- [ ] Deep link `musicpro://` dopo pagamento (se implementato)

### Regressione web

- [ ] Bootstrap sessione mobile non rompe login cookie desktop
- [ ] Middleware onboarding invariato per accesso browser normale

---

## Switch script release (post-approvazione Play 1.1.0)

| Script oggi | Target v2.0 |
| --- | --- |
| `npm run testflight` → `school-shell/...` | `npm run testflight` → `scripts/testflight.sh` (Expo) |
| `npm run testflight:legacy-expo` | Rinominare / alias documentato |
| `npm run android:aab` → `school-shell-android/...` | Nuovo comando Expo local AAB (`apps/mobile`) |
| `play:submit` | `PLAY_AAB` da dist Expo; `versionCode` ≥ 3 |

**Non eseguire lo switch** finché production **1.1.0** non è approvata (evitare due binari concorrenti in review).

---

## Rischi e mitigazioni

| Rischio | Mitigazione |
| --- | --- |
| Doppia sessione / logout fantasma | Bootstrap monouso + refresh coordinato |
| Nexi apre sistema esterno | `shouldStartLoadWithRequest` + test dispositivo reale |
| Associato usa nativo saltando quota | Gating obbligatorio Onda 1 (RPC `member_quota_ok` lato mobile) |
| Policy store (Expo vs nativo) | OK esplicito Mauro prima Onda 3; niente EAS cloud |
| WKWebView shell ancora in review | Congelamento fino ad approvazione Play 1.1.0 |

---

## Fuori scope v2.0

- Riscrivere admin `/admin/**` in nativo
- Tabellone PIN, iscrizione FTP HTML (resta web/FTP)
- Sostituire `school-shell` sorgenti Swift/Kotlin (restano archivio fino a deprecazione formale)
- EAS Build cloud / Expo Go come distribuzione production

---

## Riferimenti codice (baseline)

- Mobile auth: `musicpro/apps/mobile/contexts/AuthContext.tsx`, `lib/supabase.ts`
- Pagamenti esterni attuali: `prepaid-pack-checkout-button.tsx`, `(tabs)/prenotazioni.tsx` (`Linking.openURL`)
- Web gating: `musicpro/apps/web/src/lib/supabase/middleware.ts` (quota/form)
- Return Nexi: `musicpro/apps/web/src/lib/nexi/return-urls.ts`
- Push: `musicpro/apps/mobile/components/push-token-registrar.tsx`
- Deep link auth config: `supabase/config.toml` → `musicpro://**`

---

## Promozione ad ATTIVA (checklist futura)

1. Approvazione scritta Mauro + Play 1.1.0 live  
2. Aggiornare `school-web/MAP_REPO.md` (entry point mobile v2, route bootstrap)  
3. Aggiornare `school-api/MAP_REPO.md` se aggiunta `auth/mobile-session`  
4. `store-release/RELEASE.md` — lezioni learned Nexi in WebView  
5. Rimuovere header DRAFT da questo file e sostituire con `STATUS: ATTIVA`