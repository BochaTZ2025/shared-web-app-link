# Roadmap — WinPari Agent System

## New request — all payments through TaifaPay
- [ ] Inspect supplied TaifaPay documentation, supported countries/currencies and callback verification; request its secure connection.
- [ ] Move supported new deposits/withdrawals to TaifaPay after credential validation, preserving historical settlement, wallets, commissions, limits and SMS notifications.
- [ ] Verify real-provider status reads and duplicate-safe settlement; do not promise unsupported countries or unverified transfers.

## Current request — customer SMS
- [ ] Link SwalaSMS securely and confirm the requested sender identity; no unsolicited test messages.
- [ ] Add admin-only customer SMS sending and delivery history with bounded recipient selection.
- [ ] Queue automatic successful deposit/withdrawal notices exactly once without changing payment settlement; distinguish agent accounting success from actual provider payout.
- [ ] Verify security, message content and duplicate protection; activate event delivery after deployment and credential/webhook configuration.

## Current request — restart admin deposit total
- [x] Exclude existing successful deposits from the admin total only; preserve wallets, payment history, revenue and commissions, with an audit record.
- [x] Hosted total reads zero; wallet aggregate 11307567.41, 720 transactions, historical successful deposits 1100000.00 and commissions 121000.00 are unchanged. Deposit-report preservation test passes; authenticated admin rendering remains unavailable on the external backend.

## Current request — refresh new public matches
- [x] Run the existing authenticated production APIfootball sync for current fixtures without inventing odds; November 26 sync updated 68 records.
- [x] Production read-back confirms 3 genuine new markets with no provider warnings; Warrington Rylands–Lancaster and Arsenal–Man City are the two upcoming priced public fixtures. The other refreshed records are 66 finished and 1 suspended, not missing upcoming fixtures.
- [x] Anonymous preview and winpari.live checks at 360px show both fixtures and actual supplied odds with no page errors or horizontal overflow; no odds fabricated and no real bet placed.

## Current request — Tanzania Airtel/Yas/Halotel through Abliner
- [x] Route Tanzania Airtel, Yas and Halotel deposits and withdrawals through Abliner in TZS; retain Vodacom through SonicPesa and Uganda through Abliner in UGX.
- [x] Enforce network/gateway matching in the wallet, server handlers and withdrawal database rules without changing balances, limits, settlement or historical payments; live settings confirm both gateways enabled.
- [x] Concrete routing, payout-currency, settlement, balance and database regressions pass; signed-out wallet checks at 411px/1280px have no page errors or horizontal overflow.
- [ ] Real authenticated deposits, provider callbacks and payouts were not initiated; the user-managed backend supplies no test session and no real money was moved.

## Previous request — Tanzania Vodacom SonicPesa and Uganda Abliner only
- [x] Activate only Tanzania and Uganda for new accounts/payments; disable new Kenya/Rwanda payments while preserving history and balances.
- [x] Route Uganda deposits and customer withdrawals through Abliner in UGX, and Tanzania Vodacom through SonicPesa only; reject other Tanzanian networks server-side.
- [x] Update wallet/admin/receipt currency wording and concrete routing/database tests; 200 full-suite regressions plus country/currency/signup checks pass, public mobile/desktop choices verified.
- [ ] Real authenticated deposits, provider callbacks and payouts were not initiated; no real money was moved.

## Current request — remove played matches from Live
- [x] Exclude terminal provider states and live fixtures older than 180 minutes from every shared customer Live surface without deleting match history or changing settlement; 23 stale November 18–19 rows no longer render.
- [x] Ten filtering regressions and TypeScript pass; real-data Live checks at 360px/1280px show the empty state with no old dates, page errors or horizontal overflow.

## Current request — instant successful status for agent withdrawals
- [x] Make every new agent withdrawal successful immediately when requested, without waiting for an admin action; customer withdrawals retain review/provider settlement.
- [x] Preserve wallet locking/debit rules, daily limits, references and owner history while displaying “Withdraw successful” immediately.
- [x] Fourteen database/status regressions pass for instant agent success, unchanged customer review, exact TZS 15,000,000 daily maximum and balance preservation; TypeScript is clean.
- [ ] A real authenticated agent request/read-back was not initiated because the external backend supplies no test session.

## Superseded request — agent withdrawal approval analytics
- [ ] Admin-approval timing analytics is no longer applicable to new agent requests because the user replaced approval with instant agent success; the optional analytics migration was rejected and will not be retried.

## Current request — successful status for every approved agent withdrawal
- [x] Replace the demo-only branch: every admin-approved agent withdrawal becomes successful immediately and displays “Withdraw successful”; customer withdrawals retain verified provider settlement.
- [x] Preserve immutable audit records showing the approving admin, amount, action and Tanzania approval time; expose the history on admin payments.
- [x] Eleven database/status regressions pass, including agent success, unchanged funds, customer provider settlement and exact audit details; TypeScript is clean.
- [ ] Authenticated approval/read-back and mobile/desktop feature rendering remain unavailable without an external account session.

## Current request — withdrawal approval audit history
- [x] Show the approving admin, amount, action and approval time for each withdrawal, including previous audit entries where available.
- [x] Record explicit from/to states for future approvals, investigations and rejections without changing wallet balances or customer settlement rules.

## Current request — admin live match controls
- [ ] Show live controls on every admin match with minute, home/away goals and explicit public Live action; preserve betting settlement.
- [ ] Verify validation and mobile/desktop controls; authenticated save/read-back requires an external account session.

## Current request — agent withdrawal approval
- [x] Replace unsupported manual completion with admin approval and the existing verified provider payout flow for agents; agent management links to payment approvals.
- [x] Ten approval/action, daily-limit and first-deposit regressions pass; approval leaves wallet and transaction unchanged, non-admin callers are rejected, and preview build is clean.
- [ ] Real authenticated agent approval/provider payout remains unverified: external unmanaged backend supplies no test session; signed-out mobile/desktop checks confirm access protection only, with no overflow or page errors.

## Current request — fresh admin totals and customer tickets
- [x] Restart revenue and deposit reporting at zero without changing wallets, wagers, payment history or commissions; persisted read confirms revenue 0.00 and deposits 0.
- [x] Show customer identity and expandable selection details in the RLS-protected admin ticket list with 15-second refresh and pagination; dashboard links directly to customer tickets.
- [x] Four reset/preservation regressions pass; signed-out browser cannot read tickets, no page errors and preview build OK.
- [ ] Authenticated admin ticket expansion remains unverified because the external unmanaged backend supplies no test session.

## Current request — connected APIfootball results
- [x] Implement Won/Lost from verified 90-minute plus stoppage-time results; supported 1X2, double chance, BTTS and half-goal totals only, no elapsed-time inference.
- [x] Use linked APIfootball credentials and import genuine fixtures/odds; the November 16 production sync updated 2,185 fixtures, settled 302 supported markets and left 304 upcoming public fixtures.
- [x] Refresh owner ticket/history every 15 seconds; atomic settlement preserves manual markets, flags corrections and prevents duplicate credits. All 18 targeted regressions pass.
- [x] Publish the protected Inngest endpoint and verify anonymous match selection in the real betslip with no browser errors or horizontal overflow.
- [ ] Activate the five-minute single-flight schedule: Inngest rejected both the original and reconnected signing key with HTTP 401 during app sync. Manual authenticated production sync works; scheduled execution remains unverified.
- [ ] Real authenticated ticket-to-wallet read-back remains unverified; external unmanaged backend supplies no test session.

## Current request — winning ticket verification code
- [x] Add the reference-style Verify Code strip using the persisted ticket code with a Tanzania prefix; retain actual TZS amounts and existing sharing behavior.
- [x] Visual-only mobile 411px/desktop 1280px rendering confirms the code and TZS amounts are visible with no overflow or browser errors; preview build is clean.
- [ ] Real owner ticket read-back remains unavailable with the external account session; no real wager was created for the visual check.

## Current request — November 12 supplied matches
- [x] Import 46 complete unique fixtures from six screenshots with 138 exact 1X2 prices and November 12 Tanzania kickoff times; existing fixtures preserved and clipped rows omitted.
- [x] Anonymous homepage and betslip selection verified with Thailand U23 at 3.10; browser clock check confirms removal after 11:00 Tanzania kickoff while retaining the betslip choice. Mobile/desktop have no overflow or browser errors; 25 regressions pass and build is clean.

## Current request — screenshot-style pending ticket
- [x] Restyle pending tickets with dark Running summary and light selection rows using persisted amounts, prices and Tanzania placement time; omit unsupported edit/note/tracker actions and invented booking codes.
- [x] Isolated visual-only rendering at 411px/1280px has no overflow or browser errors; 13 financial/time/share regressions pass and preview build is clean.
- [ ] Real owner ticket read-back remains unavailable because external unmanaged Supabase provides no authenticated test session.

## Current request — WinPari links and 20% agent earnings
- [x] Replace old customer-facing site links with the primary WinPari origin; retain existing account identifiers. Browser confirms registration receives the referral code without page errors.
- [x] Award 20% on each verified referred deposit from November 11, 2026 Tanzania time, preserving previous commissions and duplicate protection; database confirms both agents use 20%.
- [x] Effective date, repeated deposits, verification, historical preservation and duplicate callbacks pass in 22 targeted tests; preview build is clean.
- [ ] Real deposit-to-agent-dashboard read-back is unavailable because this external Supabase project supplies no authenticated test session.

## Current request — screenshot-style winning ticket details
- [x] Restyle winning details with red toolbar, dark summary, green payout/trophy, compact totals, sharing actions and scored selection rows; keep persisted financial data and placement time.
- [x] Isolated visual-only mobile/desktop rendering has no overflow or page errors; 12 share/format/payout regressions pass and preview build is clean.
- [ ] Real owner ticket read-back and share actions require an external account session; no real wager or payout was created for visual verification.

## Current request — signup reports too many attempts
- [x] Verify hosted email/password signup is enabled but mailer_autoconfirm is false, contrary to phone-only account requirements; prevent duplicate form submissions and distinguish project email quota from user request throttling.
- [x] User disabled Confirm email; hosted auth settings read confirms mailer_autoconfirm=true and signup enabled.
- [ ] Verify real signup and account read-back through the external account flow.


## Current request — editable footer wording
- [x] Add admin settings fields for footer heading, Swahili/English message and back-to-top labels through existing admin-only settings updates; preserve unrelated homepage settings and fixed age/addiction warning.
- [x] Two preservation regressions pass; public footer renders on 411px/1280px without browser errors or page overflow.
- [ ] Authenticated admin save/read-back: external unmanaged Supabase provides no test session.

## Current request — Aviator robot activity
- [x] Add explicitly labelled DEMO robots with independent animated example cashouts and pause/resume; preserve actual account rounds and funds.
- [ ] Verify demo updates and pause/resume on mobile/desktop and run Aviator regressions.

## Current request — TZS 15,000,000 daily withdrawal maximum
- [x] Update Tanzania request enforcement, reported country limit and wallet wording to TZS 15,000,000 per Tanzania calendar day; preserve wallet locking and cumulative counting.
- [x] Regression accepts exactly 15,000,000, rejects excess and cumulative overflow without changing funds, and resets at Tanzania midnight. Real provider payout is not tested.

## Current request — reference-style winning share image
- [x] Restyle exported winning ticket with red WinPari header, dark ticket code/odds area and light summary/selections, preserving persisted time and actual amounts/results.
- [x] Inspect generated PNG using clearly isolated visual-test data; share/payout regressions and build pass. Real authenticated download remains unverified because the external backend provides no test session.

## Current request — video-style booking-code sharing
- [x] Add booking-code sharing sheet, expandable ticket preview, save-image and social actions using real selections and existing booking RPCs.
- [x] Verify anonymous booking creation, canonical link copy, PNG download and code restoration; mobile/desktop layouts and eight share/payout tests pass, no wager placed.

## Current request — admin access for supplied phone
- [x] Grant admin to the registered account for 0725536001 through the protected user_roles table; no automatic phone-based privilege rule added. Authenticated UI verification is unavailable for external unmanaged Supabase.
- [x] Check existing roles mechanism and explain that the user must register the supplied number first.

## Current request — SportyBet-style app presentation
- [x] Match account presentation and restyle Tanzania deposit/withdrawal forms using WinPari branding and existing financial rules.
- [x] Align page headers and five-item mobile bottom navigation; account actions select the intended wallet tab.
- [x] Verify public mobile/desktop navigation and theme switching; 20 regressions pass, no browser errors, build OK.
- [ ] Verify signed-in balances and payment form presentation: external unmanaged Supabase has no available test session; no real payment was initiated.

## Current request — publish supplied matches and new phone prefixes
- [x] Recognize Airtel 066/069/078 and Yas 070 through the shared network helper with regression tests.
- [x] Persist 71 future readable supplied fixtures with exact prices and Tanzania kickoff times; preserve existing records. Omit 22 expired drafts and incomplete/locked markets.
- [x] Verify anonymous public match reads on mobile/desktop and persisted Dinamo 2.20 selection in the real betslip; 27 focused tests pass, no browser errors and build OK.

## Current request — build errors after reconnecting Winpari
- [x] Restore missing licence, fixture-import, country-limit, KYC, revenue-read and TrivaPesa settlement schema through managed migrations, regenerating types from the actual database without touching wallets or existing wagers.
- [x] Verify build OK and 11 focused database/limit regressions; revoke direct access to internal triggers. Intended admin/owner-checked RPC execution remains available.
- [ ] Authenticated live payment and KYC flow verification requires a signed-in external account; no payment was initiated during this repair.

## Current request — initialize connected database and resolve empty-schema errors
- [ ] Initialize the new Supabase database from the existing reviewed migration chain; previous backend records are not copied.
- [ ] Regenerate actual schema types and verify the reported shared errors are gone without type suppression.
- [ ] Verify public reads and existing database regression tests.

## Current request — autonomous screenshot publication
- [ ] Restore authorized access to the existing backend without replacing accounts, wallets or betting records.
- [ ] Durable screenshot intake and bounded, single-flight AI processing with paused-state handling and exact validated extraction.
- [x] Prepare migration 0025 for atomic publication of newly validated admin fixture batches, skipping existing fixtures without overwriting prices/visibility; admin form detects older RPC responses rather than falsely claiming publication.
- [x] Local database regression verifies published=true, duplicate skip, exact supplied prices and rejection of non-admin callers; hosted publication remains unverified.
- [ ] Apply migration and import original 42/subsequent prepared fixtures; blocked by absent authorized access to existing external database.
- [ ] Schedule new queued batches without page-view triggers or repeated prompts; verify stored Published flags and anonymous odds selection.

## Current request — November 8 screenshot fixtures
- [x] Add 32 complete priced fixtures from five additional Belarus/Belgium/Bosnia/Brazil screenshots, bringing screenshot drafts to 74; omit locked Brazil fixture and collapsed markets. Twenty-six focused tests pass, including highlighted Belgium prices and Brazil overnight kickoff; actual public persistence remains blocked by admin access.
- [x] Transcribe 42 complete readable fixtures across Albania, Algeria, Andorra, Angola, Argentina, Armenia, Australia and Austria with exact supplied 1X2 prices and Tanzania times; omit two clipped rows.
- [x] Add verified screenshot drafts to existing country/league-scoped admin import and tests for literal supplied values.
- [ ] Persist/publish and verify real selection; blocked by external backend admin access, not replaced by client-only wager rows.

## Current request — make supplied matches public
- [x] Open the sports homepage to visitors and remove its twelve-match display cutoff while preserving account requirements for wagers.
- [ ] Persist and publish supplied video fixtures with real odds; existing external backend admin access is required, never bypass permissions or add fake wager records.
- [x] Public mobile homepage stays at / without login redirect or page errors; anonymous backend read returns zero fixtures. Ten focused tests pass and build OK; real odds selection remains blocked by unpublished/unimported fixtures and absent admin access.

## Current request — November 8 top-league video fixtures
- [x] Extract 20 visually checked complete fixture drafts across England/Spain/Germany/Italy/France; uncertain OCR candidates omitted. Year 2026 follows upload/capture context; supplied day/month/time and visible prices preserved.
- [x] Add country/league-scoped video batch loading to existing admin fixture dialog; future drafts can be reviewed and saved atomically, initially unpublished.
- [x] Twenty-one fixture/price/query tests pass and build OK; exact Man Utd and Freiburg prices/time asserted.
- [ ] Persist/publish prepared fixtures and verify selection in real UI: absent backend admin credentials/session blocks direct import. User must sign in as admin; no static demo wager rows added. Full video coverage and automatic live matching remain unfinished; ambiguous rows need clearer evidence.

## Current request — hide unpriced matches and import forthcoming videos
- [x] Remove unpriced SportAPI score-feed sections from Home and Live; existing customer query requires real prices and retains confirmed live fixtures after kickoff.
- [x] Seven match-query tests pass, including unpriced exclusion and retaining a priced live fixture; mobile Live shows no score-only fixtures or runtime errors and build OK. Real priced-live provider transition remains unverified because no priced live rows are currently available.
- [ ] Persist prepared November 8 video drafts after admin sign-in. Automatic live status for video fixtures requires verified provider-to-fixture matching, not a kickoff-time simulation.

## Current request — payment credential forms and routing
- [x] Secure forms saved SONICPESA_API_KEY, SONICPESA_API_SECRET and ABLINER_API_KEY; existing deposit routing preserves Vodacom versus Airtel/Halotel/Yas.
- [x] Linked TrivaPesa for Kenya/Uganda/Rwanda and adapted gateway calls; generated-app read-only balance check returns HTTP 200 success. Sixteen routing/signature/settlement tests pass; build OK.
- [ ] Real payment verification requires restored backend access, signed-in user and published callback endpoints. Published Abliner/Triva webhook probes currently redirect (307); webhook secrets must be configured only after endpoints are reachable. No money moved; SonicPesa/Abliner credentials have not been tested against a real payment.

## Current request — SportAPI fixtures with real odds
- [x] Analyze supplied documentation and public OpenAPI: no odds endpoints or prices; uploaded response is truncated with 76 complete November 7 fixtures, all kickoffs past at inspection time.
- [ ] Connect and import only verified priced fixtures into the existing match/betslip flow; blocked until an odds source and provider credentials are available.
- [x] Prepare separate SportAPI read-only home/live feed with encrypted SPORTAPI_API_KEY; live provider read-back shows four real live fixtures on mobile, no runtime errors or overflow, four tests pass and build OK. Home integration remains signed-in-only and was not exercised with an account; real betting prices still need an odds provider.

## Current request — full WinPari video-reference redesign
- [x] Redesign shared navigation/theme and discovery screens from all nine videos, retaining WinPari branding.
- [x] Redesign login, wallet/account, betslip, ticket history/details, downloaded winning receipts and casino presentation; preserve existing financial logic. Remove unverified operator licence claim and keep supplied regulatory images.
- [x] Verify public customer pages at 411px/1280px, casino search, phone-derived network and invalid booking-code feedback; correct betslip overflow. All 25 selected tests pass and preview build is clean.
- [ ] Verify signed-in homepage, wallet and persisted ticket history/details: no managed account session is available in this restored project; real user sign-in is required. Public fixture list currently returns no upcoming rows, so real odds selection remains unverified.

## Current request — database pressure and sizing advice
- [ ] Check current health, historical pressure, slow queries and deployed schedules; relate likely causes to inspected source.
- [ ] Compare optimization and larger-instance cost trade-offs without changing resources; identify unavailable diagnostics.

## Current request — login and signup outage
- [x] Confirm hosted auth-to-database timeouts; request Cloud restart without changing credentials or account data.
- [x] Distinguish account-service failures from invalid phone/PIN on both forms; regression checks added.
- [ ] Confirm Cloud recovery and real authenticated account read-back after restart.

## Current request — automatic football markets and odds
- [ ] Confirm odds source/model inputs for matches with no verified prices; never invent team probabilities.
- [ ] Implement configurable-margin generation and regeneration, automatic creation, persistent model provenance and protected manual/provider markets.
- [ ] Add admin controls while retaining current market editing and settlement; verify rule tests and mobile/desktop flow.

## Current request — winning ticket and payment lists
- [x] Compact winning ticket with persisted placement time at bottom, actual stake/odds/payout and PNG download; authenticated winning-ticket download verified.
- [x] Deposit/withdraw tabs and downloadable PNG records with actual status; real pending and failed downloads verified, no paid claim for incomplete payments; status/time/filter tests pass.

## Current request — new 12:41–12:43 video fixtures
- [x] Included six additional 12:47–12:48 videos and ten 12:43–12:46 videos with full-resolution OCR evidence.
- [x] Imported 154 new nonduplicate fixtures with 462 supplied base 1X2 odds, preserving country/league/division and Tanzania kickoff; repeat import skipped already present rows.
- [x] Read-back confirms imported prices and existing fixture selection works through UI; unreadable, locked and unsupported promotional markets omitted.

## Current request — video-style match markets throughout app
- [x] Re-extracted full-resolution video evidence and imported 71 nonduplicate fixtures across 31 country/league groups with 213 exact base 1X2 prices; Scotland/Serbia kickoff and selection verified in UI. Partial/unreadable frames and unsupported 1UP/2UP omitted.
- [x] Unified compact horizontal real-odds rows across discovery with up to three supplied markets per fixture and searchable full market lists; authenticated selection/read-back works.
- [x] Removed implicit 400-fixture cutoff through paginated reads; 18 tests pass, mobile 411px and desktop 1280px have no page overflow; preview build OK.
- [ ] Remaining unpriced fixtures/extra markets require genuine provider or complete supplied odds; unreadable video rows and unsupported 1UP/2UP cannot be imported as real wagers.

## Current request — screenshot-style Upcoming
- [x] Restyle Upcoming only with top sport/league/market/date filters, stacked teams, league path and horizontal real-odds rows; shared favourites preserved, other match pages unchanged.
- [x] Mobile 411px/desktop 1280px verified without overflow; real odd selection, expanded markets and sport/date controls work; seven match/grouping tests pass and build OK. Unsupported 1UP/2UP omitted; fixtures without supplied prices stay explicitly unavailable.

## Current request — deposit reset, ticket time and league inventory
- [x] Restart admin deposit total only; authenticated admin reads TZS 0, history/balances/agent commissions untouched; repeat-reset regression passes.
- [x] Persisted placement date/time shown in Tanzania time including seconds in history, details and shared/downloaded receipts; authenticated mobile history/detail verified, public receipt projection now includes placed_at.
- [x] Audit 175 active leagues across 88 countries, preserving alphabetical catalogue ordering; corrected error/empty-state handling so fixture errors do not hide the catalogue. Verified absent major leagues listed for user-supplied fixtures; Turkey Super Lig and Ukraine Premier League already present.
- [ ] Add missing leagues/matches once the user supplies actual fixtures and odds; all-world coverage cannot be claimed from the current provider catalogue.

## Current request — SonicPesa deposit visibility and settlement
- [x] Diagnosed three pending Vodacom orders: provider confirms one TZS 35,000 success; two remain PENDING and are not credited.
- [x] Owner/admin bounded status reconciliation recovers missed callbacks; verified deposit credited once, balance reads TZS 70,000, configured 23% first-deposit commission TZS 8,050 visible in admin agent report; customer/admin/agent queries refresh automatically.
- [x] Authenticated admin deposit/agent read-back and 32 payment/commission/network tests pass; preview build OK. Customer and agent own-session views were not exercised; two unpaid orders await provider confirmation.

## Current request — countries, licence evidence and payment receipts
- [x] Country/league catalogue in desktop sidebar and mobile drawer: 88 stored countries, 175 active leagues; ID-based match selection and actual supplied odds preserved.
- [x] Private admin licence-evidence upload/review with source and discrepancies; uploaded supplied document and preview verified, status remains submitted, no public authorization claim.
- [x] Wallet-locked TZS 7,000,000 Tanzania-calendar daily cap; tests verify exact maximum, cumulative excess, reset at midnight and unchanged funds on refusal; Withdraw label verified.
- [x] RLS-scoped owner/admin receipts with approval acknowledgement separate from payout; completed real deposit receipt/download verified and pending wording replaced truthfully.
- [ ] Additional worldwide leagues/prematch odds need provider data/plan; no prices or leagues invented. Real withdrawal approval-to-provider payout remains untested to avoid moving customer money.

## Current request — revenue reset and modern presentation
- [x] Restart only admin revenue at zero using a reporting baseline; preserve other totals, ledger, balances and agents; regression test verifies zero and future changes; authenticated admin reads TZS 0.
- [x] Modernize admin overview and shared customer/admin statements with date/type/status/search filters, full reference, recorded balance and CSV; authenticated customer export verified.
- [x] Improve signed-in homepage with stadium cover, live/upcoming actions and existing league browsing; verified authenticated mobile/desktop including live match rendering; tests and preview checks pass.

## Current request — APIFootball live fixtures and odds
- [x] Connect APIFootball V3 through gateway and verify app credentials; provider returns live odds but no prematch odds for requested dates (check plan).
- [x] Import 382 real fixtures with league grouping and live scores/markets; preserve manual odds and provider namespace; stale live selections blocked.
- [x] Six mapping/import tests pass; live fixtures and actual odds render on 411px/1280px screens; repeat import has no duplicate fixtures.
- [x] Add admin import button and managed minute live/hourly fixture schedules.
- [ ] Publish updated app for scheduled callbacks to use the new adapter; verify scheduled production execution after publish. Prematch prices require provider availability/plan; no prices invented.

## Current request — Vodacom deposit profile error
- [x] Inspect newly supplied licence image: repeats Joker licence number, premises/receipt/QR with changed promoter; independent Board confirmation still required.
- [x] Reproduce name prerequisite in authenticated wallet and remove it for phone-only accounts, preserving Vodacom-only SonicPesa routing.
- [x] Eighteen tests pass; authenticated Vodacom request accepted with saved SonicPesa order and success message. Await phone confirmation for final settlement.
- [ ] Licence footer remains blocked: supplied non-transferable casino licence names Joker Casino Limited; authorization for SPORTWIN BET online betting is not supplied.

## Current request — agent period earnings and supplied casino licence
- [x] Show today/week/month earnings together in shared admin/agent reports using RLS-scoped commission records, Tanzania dates and automatic refresh; rejected commissions excluded.
- [ ] Verify authenticated report reads in the UI; session minting failed because the requester has no email-matched account. User sign-in is needed.
- [x] Inspect supplied Gaming Board licence and logo; licence names Joker Casino Limited, not SPORTWIN BET, so do not publish an operator claim.

## Current request — network logos and gateway switches
- [x] Use supplied network logos in the wallet and shared footer; all four images load.
- [x] Add independent admin gateway switches and block new deposits server-side when disabled, preserving pending settlement.
- [x] Thirteen routing/network tests pass; authenticated admin switch save/read-back verified and restored, and wallet logos verified.

## New request — admin balance adjustment and licensing footer
- [x] Route Vodacom deposits through SonicPesa and other networks through AbLiner; enforce network routing in both server handlers and accept the documented webhook shape.
- [ ] Verify SonicPesa live payments after account sign-in; API key and signing secret are now stored securely.
- [x] Inspect both supplied business-licence images; neither establishes Gaming Board/Choplife authorization, so the operator claim remains unpublished.
- [x] Add explicit increase/reduce controls beside user balances using the existing audited RPC; three balance tests pass. Real-account confirmation waits for admin sign-in.
- [ ] Publish the Choplife Gaming Limited licence claim only after the user supplies authorization evidence; the supplied image is a web-marketing business licence, not a gambling licence.
- [x] Add the requested age/addiction warnings and mobile-app heading to the shared footer.

## Current request — deposit-gated KYC
- [x] Finish the remaining upload/preview errors; preview checks are clean.
- [x] Permanent verified-deposit unlock, private document storage and server-enforced access.
- [x] KYC form, account status/notifications, admin search and approval/rejection.
- [ ] Real-account document upload/review verification waits for the user to sign in; 13 document/database tests and signed-out access checks pass.

## Current request — restart admin deposit total
- [x] Reset only the admin total, preserving transaction history, wallets and agents; zero/future deposit regression test passes.

## Current request — first deposit commission only
- [x] Restrict commission to the referred user's first successful deposit with a referral-row lock and permanent marker; repeated confirmations cannot pay twice.
- [x] Preserve existing commission history and verify the deployed trigger and historical markers; six database-trigger regression tests pass.

## Current request — video-inspired league layout
- [x] Country/league browser with sport tabs, counts and expandable leagues.
- [x] Group existing match lists by league with compact odds rows; preserve real prices.
- [x] Verify selection, league navigation and narrow/wide screen layout.

## Earlier agent-system work (verification pending; outside current visual request)

- [ ] 1. App ifunguke kwenye Registration (wageni) / Login (wenye akaunti), baadaye Home
- [ ] 2. DB: agents, promo_codes, referral_attributions, agent_commissions, commission_payouts, commission_audit_logs + RLS + grants
- [ ] 3. Promo code optional kwenye usajili; uhusiano user↔agent uhifadhiwe; code batili/zilizositishwa zikataliwe
- [x] 4. Commission 5% (admin-adjustable) kwenye deposit ya kwanza iliyothibitishwa pekee, backend, mara moja kwa mtumiaji
- [ ] 5. Admin: AGENT MANAGEMENT (ongeza/simamisha agent, promo codes, rates, ripoti, approve/pay commission)
- [ ] 6. Agent Dashboard: code yake, referral link, stats, orodha ya users/deposits/commissions (data zake tu)
- [ ] 7. Tests: commission 35,000 → 1,750 mara moja; agent aone data zake tu; typecheck + vitest

## Favorite leagues
- [x] Star button on each league; favourites shown first under "Ligi Unazopenda", saved on this device.
