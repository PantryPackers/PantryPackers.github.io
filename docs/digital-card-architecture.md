# Pantry Packers — digital card architecture

## Single source of truth

- **Employee records:** `public.cards` in Supabase, filtered to `published=true`, read with the browser-safe publishable key and published-record RLS. Do not hardcode contact information into HTML.
- **Card appearance:** `card-shell.js` is the one and only card HTML component, shared by all eight `<slug>/index.html` entrypoints (each specifying only `data-employee`). Card appearance and behavior are shared through `styles.css`, `script.js` and approved `assets/` artwork.
- **Card behavior:** `script.js` controls flip, contacts, QR destination, Save Contact and quick actions. All changes to the card's visual presentation and behavior belong here or in `styles.css`, not in a Welcome page.
- **Welcome pages:** `employee/welcome/<slug>/index.html` use one `employee/welcome/welcome.css` and one `employee/welcome/welcome-canonical.js`, retaining the originally approved header, help, FAQ, original employee QR files, and sharing actions.

## Exact card reuse

The Welcome page embeds **the employee's actual card URL**, adding only `?view=welcome`. The canonical `script.js` recognizes the query and adds `wallet-welcome-embed` to the root, while shared `styles.css` hides the full card interface and keeps the card and Flip button. **There is no second implementation of card markup, fonts, contact rendering, animation or layout.**

The iframe is same-origin on the published domain. Its container keeps generous space for the original card drop shadow and measures the Flip control to set iframe height. On mobile, the iframe viewport follows the actual device width, so the intrinsic card size matches the standalone route.

Legacy duplicated Welcome renderers `employee/welcome/welcome.js` and `employee/welcome/welcome-20261129.js` are removed. Do not recreate them.

## Controls and their contracts

- **Copy card link** → copies `https://contact.pantrypackers.org/<slug>/`, and shows success only after a successful clipboard operation.
- **Download personal QR** → fetches the original same-origin `employee/welcome/assets/qr-<slug>.png`, creates a downloadable PNG blob and invokes the browser download; it does not navigate to the image.
- **Open Digital Card** → opens the standalone card, with Save Contact and all applicable quick actions intact.
- **Flip** → same canonical animation, click and keyboard behavior on both surfaces.
- **FAQ** → only one disclosure open at a time; the first is open initially.
- **Help / Google Sheet** → preserve the approved original links in the Welcome HTML.

## Testing and release

The PR includes `.github/tests/welcome-card-qa.cjs`, run via `.github/workflows/welcome-card-qa.yml`. It exercises eight employee routes in Chromium at desktop (1280px) and mobile (375px) widths, checks the original card in the iframe, header population, flip behavior, interface hiding, card size equivalence, shadow clearance, and the QR PNG download. The test uses mock **public** records for deterministic assertions and never changes Supabase data. The workflow also publishes visual screenshots for review.

Do not merge to `main` or claim that the live site is verified until browser QA passes and visual screenshots are reviewed.

## Future changes

Change **only** the canonical `styles.css`, `script.js` or the approved artwork for changes to the card. Change only `welcome.css` / `welcome-canonical.js` for changes to the Welcome page around the card. Update employee data in Supabase. Add a new employee by creating the two slug HTML routes without copying card source.
