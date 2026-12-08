<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Payment providers are accessed only by authenticated server functions or signature-verified webhooks; wallet changes use atomic service-only settlement functions to prevent duplicate credits.
- SonicPesa pending orders are reconciled in bounded authenticated owner/admin batches against provider order ID, amount, currency and reference; this recovers missed callbacks without crediting unverified orders or duplicating commissions.
- Public match queries exclude expired upcoming fixtures before applying row limits; shared query options keep homepage and match lists on the same refresh cycle.
- Kickoff display uses the sportsbook timezone explicitly rather than the browser timezone, so imported fixtures retain their scheduled local time.
- Ticket placement displays the persisted placed_at instant in Tanzania time with seconds across history, details and receipts; never substitute fixture kickoff or device time.
- Winning receipt links use unguessable persisted tokens created only by the winning bet owner; public lookup explicitly projects receipt fields without account identifiers or wallet data.
- Shared receipt URLs use the primary published origin rather than the editor preview origin so recipients can open them.
- Mobile network (Vodacom/Yas/Airtel/Halotel) is derived from the phone prefix in one shared helper, so signup and wallet forms never ask the user to pick it.
- Accounts use phone-derived synthetic emails, so email auto-confirm stays on and leaked-password checks stay off (PIN-based passwords).
- Keep the shared scroll-down footer in one site component mounted in the root layout so support, app downloads and navigation stay consistent on every page; never fabricate licensing, legal policies or store links.
- Reuse the shared Aviator feature and bundled cover across discovery surfaces; keep flight presentation independent from the existing server wagering and settlement logic.
- Aviator shows only account-owned server rounds and restores unfinished rounds from history; do not simulate shared rounds, provider affiliations or unsupported automatic wagers.
- Aviator's two stake panels keep separate amounts but share a single active-round lock; only the owning panel can cash out because the existing server supports one ongoing wager per account.
- Admin fixture entry uses a combined team-name field and one admin-only atomic batch RPC, reusing teams and rejecting duplicates before commit; this path bypasses generated market odds to preserve supplied prices and prevent partial fixtures.
- Agent reports use authenticated security-definer RPCs with caller-scoped reads; appointment and commission review stay admin-only, and payable status requires a verified transaction and recorded evidence.
- Shared agent period summaries read paginated RLS-scoped commission rows by immutable creation time and Tanzania calendar boundaries, independently of report filters; this keeps admin and agent earnings consistent without changing commission awards.
- Auth triggers store validated referrals once; commission triggers lock referrals, verify provider evidence and deduplicate by transaction under the dated policy. Preserve history and first-deposit markers; referral links reuse the published-origin helper.
- Sports discovery uses shared country/league grouping and a reusable league drawer; group by league IDs and preserve fetched odds and kickoff times so navigation and match lists remain consistent.
- Discovery cards share supplied-price previews and searchable full-market dialogs; Upcoming keeps shared queries, favourites and betslip actions without inventing missing markets.
- Admin deposit-total resets use a reporting-only exclusion flag on existing successful deposits; never reset the ledger, wallets, payment history or agent reports.
- Admin revenue uses an admin-only reporting baseline against aggregate stakes and payouts; resetting revenue never mutates wagers, ledger or wallets. Customer/admin statements share read-only filters and CSV export over scoped recent rows.
- KYC unlock is a permanent transaction/payment-record trigger marker requiring a successful provider-confirmed deposit; reporting exclusions and wallet adjustments never decide eligibility.
- KYC document writes go through authenticated server validation into private storage; application submission and admin review are atomic RPCs with immutable submissions, owner/admin reads and audit events.
- User-detail balance controls use the existing atomic admin_wallet_adjust RPC with explicit direction, reason and unique reference; this preserves ledger auditing and prevents negative balances without rewriting deposits or bet results.
- Deposit gateway selection uses a shared phone-derived helper enforced by both authenticated provider handlers; never silently fall back to another gateway when credentials are unavailable.
- SonicPesa customer payloads accept phone-only account profiles, using the existing account email and a generic customer label when no name is supplied; this avoids requiring extra signup fields without inventing a personal identity.
- Independent gateway enable flags live in site_settings.payment_settings under existing admin-only UPDATE policies; deposit handlers enforce them before creating transactions, while status checks and webhooks keep settling pending payments.
- APIfootball imports use separate IDs and supplied odds; service-only locked settlement uses verified regular-time results for whitelisted markets, preserves manual markets and flags corrections to avoid duplicate credits.
- Country navigation reads the active league catalogue independently of available fixtures and selects by league ID; absent provider odds stay absent.
- Licence evidence is private, server-validated and admin-reviewed with source/discrepancy records; internal review never publishes Board authorization. Payment receipts read RLS-scoped transactions; approval and provider settlement remain separate, with wallet-locked Tanzania daily withdrawal checks.
- Country limits: user_limits() in RPCs.
