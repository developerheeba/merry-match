# GIPL Merry Match

Organize multiple Secret Santa exchanges with private invitations, optional wishlists and a timed, animated reveal. The static React site uses Vite, TypeScript, React Router, Tailwind, Framer Motion, Lucide and bundled fonts. Only organizers sign in. Supabase Auth and PostgreSQL provide all server-side functionality.

## Install and run

Use Node 22.19 or newer in the 22 series, npm, a Supabase project and, for publishing, a GitHub repository with Pages enabled.

1. Create a free Supabase project. Keep the database password outside the repository. Under Authentication, enable email/password sign-up and email confirmation.
2. In SQL Editor run the entire file [20261216000000_santa.sql](supabase/migrations/20261216000000_santa.sql) once on a fresh project. For CLI-managed projects use the CLI alternative below instead. Leave the Data API enabled for public. Do not expose the santa schema.
3. Get the project URL and **publishable** key from the project Connect dialog. Copy .env.example to .env.local and fill in VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY. Never put a service key, secret API key or database password in a VITE variable.
4. Under Authentication → URL Configuration, set the Site URL to the local root during development and the production root after publishing. Add the following redirect URLs, replacing OWNER and REPO. Keep the trailing slashes.

       http://localhost:5173/
       http://localhost:5173/?reset=1
       https://OWNER.github.io/REPO/
       https://OWNER.github.io/REPO/?reset=1

5. Run these commands from the repository root.

       npm ci
       npm run dev

Open http://localhost:5173/ and register. Open confirmation and password recovery links in the same browser profile where you requested them. PKCE relies on a browser-held verifier. Keep the default confirmation URL in the email templates. If Vite selects another port, update the redirect list or free port 5173. Without environment variables the landing page renders, but account and event operations require Supabase.

For manual SQL installation, also run [the redraw migration](supabase/migrations/20261217000000_redraw.sql) after the initial schema. For an existing installation with the original schema, run only the redraw migration.

On Participants, choose **Redraw & replace all links** after generating or publishing a draw. Type REDRAW to invalidate every invitation and guest session, including previously revealed matches. The new draw keeps its publication status. Every participant gets a different receiver and a fresh invitation, including anyone whose link had been revoked. Copy each new link and send it privately. If any person cannot switch receivers under the current rules, the entire operation rolls back.

For manual installations, apply [the reusable invitation migration](supabase/migrations/20261217010000_copy_invites.sql) last. A private server secret derives a stable alternative invitation for each active participant. The original stays valid. Only the event owner may request a copy, one participant at a time. Both hashes rotate together.

Finally, apply [organizer recipient lookup](supabase/migrations/20261217020000_organizer_recipient.sql). After a draw, the event owner can select **Show recipient** on one participant card at a time, even before publication. This leaves guest access and reveal counts unchanged.

Apply [the organizer wishlist migration](supabase/migrations/20261217030000_organizer_wishlist.sql) after the recipient migration. Show wishlist displays the selected participant’s saved preferences. Opening either panel closes the other.

Apply [the budget range migration](supabase/migrations/20261217040000_budget_range.sql) last. Existing fixed budgets keep their amount as both bounds. Edit the minimum and maximum in Settings without resetting assignments.

### CLI migration alternative

With the Supabase CLI installed, run the following from the repository root. Replace PROJECT_REF with the project identifier. Initialize only if supabase/config.toml does not already exist.

    supabase init
    supabase login
    supabase link --project-ref PROJECT_REF
    supabase db push

Review the target project and migration list first. Keep subsequent changes in new timestamped migrations. Avoid mixing manual SQL installation with CLI migration history. The backend uses PostgreSQL functions deployed by the migration. No Edge Functions, function secrets, scheduling service or separate API deployment are required.

## Using the app

- Create an event, choose dates (UTC), currency and budget. INR is the default. Reciprocal blocking needs at least three people. Up to 150 people per event are supported by the application.
- Add participants individually, paste one name per line, or upload UTF-8 CSV with optional name,email header. Quote names containing commas. Distinguish people with the same name using unique display names. Email is optional and does not send an invitation.
- Use Copy link whenever needed, including after refreshing. Send them individually in a trusted channel. Replace a compromised link to invalidate every version. Replacing or revoking it terminates existing guest sessions. Registered means the private link has been exchanged at least once.
- In Restrictions, block one direction or both. A mutual block creates two rows which can be removed separately. Draw, regenerate if needed, then publish. Participants can reveal from midnight UTC on the reveal day. Wishlist submissions remain open through the deadline day. Completion closes submissions and keeps reveals available. Archiving suspends guest access until restored.
- To edit a locked event, reset the draw first. A published or completed reset requires typing RESET. It deletes the draw and reveal timestamps and keeps wishlists and invitations. Notify everyone who may already have seen a name. The server cannot erase memories, screenshots or content already displayed on another device.
- To demo, create a test login in a disposable project, substitute its email in [demo/seed.sql](demo/seed.sql) and run it manually. Open Snowdrop Studio and issue links for the ten fictional guests. The demo is excluded from migration and deployment.

## Architecture and privacy

The client entry and protected routes are in src/main.tsx. src/auth handles accounts, src/pages holds the event and guest workflows, src/components contains shared controls and artwork, and src/services/api.ts handles RPCs and private link exchange.

All tables live in an unexposed schema with RLS enabled and no client policies. Two public security-definer functions have fixed search paths. organize checks auth.uid() and event ownership. visit validates an invitation or a scoped guest session. No client endpoint returns all matches. Event row locks serialize changes and reveals. The randomized depth-first matcher visits constrained givers first, skips occupied and forbidden receivers and checks reverse edges when enabled. It backtracks up to 100,000 candidate steps. A search limit is inconclusive. Retry or simplify restrictions. Event-scoped foreign keys and unique indexes check the result inside the transaction. A failed regeneration rolls back.

Invitation secrets combine two random UUIDs and are stored only as SHA-256 digests. URL fragments stay out of HTTP requests. The app removes the fragment secret before exchange, sends credentials in POST bodies and stores only a 12-hour scoped guest credential in sessionStorage. Reopen the original link after expiry. Keep links private, avoid shared browser profiles and never enable request-body logging or session replay. Use a trusted hosting origin. GitHub Pages projects on the same hostname share browser storage, so isolate unrelated or untrusted sites on separate origins.

An organizer who possesses or replaces a link can act as its participant. Database owners and privileged backend administrators can technically inspect stored assignments and wishlists. This design protects ordinary guest access and keeps matches out of the dashboard. It does not provide end-to-end secrecy against privileged operators.

The database counts requests per forwarded address and action per minute (60 exchanges, saves or reveals each, 240 reads). Failed token attempts return ordinary errors so counters commit. Verify trusted proxy header behavior on the deployed project. Shared addresses can share a limit and absent headers use a shared bucket. This is basic throttling, not DDoS protection. Limit organizer sign-ups to the intended audience if needed. Monitor database size, Auth email quotas, bandwidth and inactive-project pauses. Built-in Auth mail may be restricted to team addresses. For public registration configure an appropriate free SMTP provider within its sending limits. No paid services are required by the application.

## Verification

    npm run lint
    npm test
    npm run build
    npx vite preview

Tests run the real migration on fresh embedded PostgreSQL using PGlite with stand-ins for Supabase roles and auth.uid(). They exercise odd/even draws, constraints, access control, link exchange, wishlist isolation, reveal timing, locking and invalidation. They do not exercise hosted Auth, email delivery, PostgREST headers or concurrent network traffic.

Before inviting real guests, test registration and recovery, two different organizer accounts, and private links in separate browser profiles. Check a wishlist, publish, reveal and reload, revoke a link, then reset. Confirm phone layouts and reduced motion. Check the browser network panel for expected RPC responses without recording or sharing credentials.

## GitHub Pages

1. Push the source including package-lock.json and .github/workflows/pages.yml to the main branch. Leave .env.local untracked.
2. In Settings → Pages, choose GitHub Actions as the source. Under Settings → Secrets and variables → Actions, create repository variable VITE_SUPABASE_URL and repository secret VITE_SUPABASE_PUBLISHABLE_KEY. The publishable key is visible in the browser bundle by design.
3. Run Deploy GIPL Merry Match from Actions or push to main. The job installs pinned dependencies, lints, tests, builds and deploys dist using GitHub's deployment token. Database migrations are separate. Apply them before deploying dependent frontend changes.
4. Confirm the Pages root and recovery redirect in Supabase, then visit https://OWNER.github.io/REPO/. Relative assets and HashRouter support repository subpaths without rewrite rules. Redeploy after changing build variables. Generate real invites from the production URL.
