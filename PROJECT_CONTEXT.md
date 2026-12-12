# FoodBridge

FoodBridge connects restaurants with nearby NGOs so surplus food can be collected before expiry. The 12-hour MVP follows one donation from publication to measurable impact.

## Journey and scope

1. Register and sign in with a restaurant or NGO profile.
2. A restaurant publishes quantity, dietary information, location, pickup window and best-before time.
3. An NGO discovers eligible donations. Filter unavailable or expired listings and impossible pickups. Rank matches by distance, capacity fit, pickup availability and expiry.
4. One NGO claims a listing atomically. Both parties see live status updates.
5. Confirm collection and count only picked_up donations toward impact. Keep different quantity units separate.

The MVP also includes restaurant history and cancellation. Stretch goals include Gemini-assisted suggestions, map views and richer impact trends. Phase 1 covers only shared infrastructure, contracts and public placeholders.

## Architecture and ownership

Use React 19, TypeScript, Vite 8, React Router 7 and Tailwind 4 via the Vite plugin. Lucide provides icons. Framer Motion is available for more complex interactions. Firebase Auth and Firestore integration belongs to Member 2.

| Owner | Files and responsibilities |
| --- | --- |
| 1 | src/main.tsx, App.tsx, layouts, pages/Landing.tsx, pages/KineticHero.tsx, pages/auth, components/ui, components/shared, styles, shared hooks and utils, build configuration, shared docs, landing page, integration and deployment |
| 2 | src/services, Firebase configuration and rules, auth state, transactions, matching and Gemini. Review shared types with Member 1 |
| 3 | src/pages/restaurant including routes.tsx, dashboard, creation, management and history |
| 4 | src/pages/ngo including routes.tsx, dashboard, discovery, filters, claims and collection tracking |

Paths under src are relative to that directory. Coordinate changes to src/types and shared interfaces with Members 1 and 2. Keep local components in the owning feature. Use docs/ for supporting notes.

App.tsx mounts the browser router and shared layout. Member 1 owns /, /login and /register. Member 3 replaces placeholder elements at /restaurant, /restaurant/create and /restaurant/donations. Member 4 does the same at /ngo, /ngo/discover and /ngo/claims. Keep child paths relative and use index routes for dashboards. Use Link for internal navigation. Configure production hosting to return index.html for client routes.

## Proposed contracts for Member 2 review

[src/types/contracts.ts](src/types/contracts.ts) defines every agreed field of FoodListing and UserProfile. These are client types only. Member 2 owns persistence and timestamp conversion. Review the following proposals before wiring forms.

- Times are UTC ISO 8601 strings. Coordinates are decimal degrees. Require positive quantity in servings, kg or packets. Validate preparedAt <= pickupStart < pickupEnd <= bestBefore.
- claimedBy is an NGO uid. Both claim fields start null. Normal flow is available to claimed to picked_up. Propose cancellation and expiry from available only. Agree on missed claimed pickups and who confirms pickup before implementation.
- NGO capacity is proposed in servings per pickup and serviceArea in km. Both are null for restaurants. Agree on handling kg and packets before capacity comparisons.
- An empty allergens list cannot establish absence of allergens. Separately proposed for approval only are storageConditions (text), allergenDeclarationComplete (boolean) and donorSafetyConfirmed (boolean). Keep these outside the agreed contracts pending review.

[src/services/contracts.ts](src/services/contracts.ts) defines proposed asynchronous interfaces. All results below are wrapped in Promise. Failures reject. Derive actor identity from the session.

| Call | Result |
| --- | --- |
| registerUser(profile: Registration, password: string) | UserProfile |
| loginUser(email: string, password: string) | UserProfile |
| logoutUser() | void |
| getUserProfile() | UserProfile or null |
| createFoodListing(input: ListingInput) | FoodListing |
| getAvailableListings() | FoodListing[] eligible for the current NGO |
| getRestaurantListings() | FoodListing[] owned by the current restaurant |
| getClaimedListings() | FoodListing[] claimed by the current NGO |
| updateFoodListing(id: string, patch: Partial&lt;ListingInput&gt;) | FoodListing |
| claimFoodListing(id: string) | FoodListing |
| markAsPickedUp(id: string) | FoodListing |
| cancelFoodListing(id: string) | FoodListing |

Registration excludes uid and verified. ListingInput excludes identity, restaurant details, status, claim metadata and creation time. Members 3 and 4 can import types now. Wait for Member 2's implementations before connecting actions. These reads return snapshots. Member 2 should agree on subscriptions, unsubscribe cleanup, auth readiness and error handling with Member 1 before integration.

## Phase 4B — NGO workflow

The lazy NGO routes use the shared workspace and existing role guard. The signed-in NGO profile comes from the validated SessionLayout outlet. See [auth setup and adapter handoff](docs/auth-integration.md) for the auth-only dependency, read-only restaurant profile and pending listing services. No NGO route provides a development login. The landing page, restaurant feature and auth implementation are independent of the NGO view code.

- Member 2 should supply the session-scoped ListingService in src/pages/ngo/adapter.ts. Set live to the compatible implementation. The UI calls getAvailableListings(), getClaimedListings() and claimFoodListing(id) with the agreed signatures. Leave live null until ready. Production shows an unavailable state when disconnected.
- getClaimedListings() must return the current NGO's claimed AND picked_up listings with claimedBy preserved and one record per ID. Only picked_up entries contribute to totals. Units stay separate. Completion history is sorted by pickup window end because the contract has no collection timestamp. Restaurant confirmation remains authoritative.
- Views request snapshots on mount, on focus and every 30 seconds while visible. Discovery and claims also have manual refresh. Replace polling when Member 2 provides a subscription and cleanup contract.
- Matching uses Haversine distance in km, valid locations, the NGO service radius when set, and per-pickup capacity for servings only. Null limits impose no threshold. Never convert kg or packets to servings. The earliest of pickupEnd and bestBefore is the effective deadline for eligibility and urgency. Distances are straight-line estimates, not travel times.
- Member 2 must enforce NGO identity and eligibility, unclaimed status and trusted deadlines in an atomic transaction. Exactly one concurrent claimant may succeed. Return the committed listing with status claimed and claimedBy set to the authenticated UID. Reject conflicts. The client blocks repeated submits and refreshes after ambiguous failures. It cannot enforce cross-client exclusivity. Confirm the conflict error format and address disclosure rules before release.
- For authenticated local development only, set VITE_NGO_MOCK=true and restart Vite. The explicitly labelled adapter reads existing restaurant fixtures and keeps reservations in memory. It never writes to the restaurant store or Firebase. Reload clears local reservations. The adapter is excluded from production builds. Simulated NGO claims cannot drive a cross-client restaurant handover.
- Run node --test src/pages/ngo/matching.test.mjs with Node 24. Screenshots in docs/phase-4b show isolated development components, not authenticated sessions. The test harness uses the existing claimed listing's coordinates as the distance origin and its claimant ID for ownership checks. The zero distance in the screenshots is specific to that test setup.

## Security

Phase 3 removes the preview bypass. With no session service, only workspace navigation and an unavailable notice are public. Feature outlets require an observed session with a matching profile and role. Client redirects only assist navigation. See [authentication handoff](docs/auth-integration.md).

Member 2 must enforce authentication, role, ownership, field allowlists and valid transitions in rules or trusted services. Prevent self-verification and role escalation. Check availability and deadlines against trusted time inside atomic claims. Test concurrent claims and unauthorized reads and writes. Limit contact and precise address disclosure to authorized users. Never store passwords in profiles or log credentials. Keep privileged keys off the client, including VITE_ variables.

## Design

Phase 2 replaces the directory at / with the landing page. Registration links can pass ?role=restaurant or ?role=ngo as a form preference only. Registration validates role and account information. Account creation requires the session adapter.

Use src/styles/theme.css for the default dark palette. Use bg-canvas (#122620) for the page, bg-surface (#1B332B) for elevated surfaces, text-ink (#F6F7F4) for primary text and text-muted (#A6C6B5) for secondary text. Use bg-accent (#2A7B5C) with text-ink, and bg-highlight (#E8A838) with text-canvas. Use border-line (#426054) for dividers and border-control for interactive edges. The landing page uses a light Impact section for contrast. There is no theme toggle. Existing text-forest, bg-ivory and text-herb aliases map to ink, canvas and muted text.

Use locally bundled Inter Tight 900 for uppercase display headlines, Inter 400/600 for body and controls and IBM Plex Mono 500 for short labels. Align to twelve columns on desktop. Use square corners, visible rules, ample whitespace and restrained accents. Landing.tsx shares page scroll with EditorialSequence.tsx. Its overlapping section ranges drive the workflow, network, impact, registration and footer. KineticHero.tsx also follows the workflow entrance. Keep motion on the landing page and preserve native scrolling, the mobile simplifications and the static reduced-motion layout. Use ordinary scrolling and readable form sizes in dashboards.

Import Button, Input, Select, Textarea, StatusBadge, SectionLabel, GridContainer and Divider from src/components/ui. Pair native fields with visible labels and associated instructions or errors. Button defaults to type button. Use type submit explicitly. Keep focus visible and targets at least 44px tall. Check light and dark sections, keyboard navigation, small screens and reduced motion.

## Collaboration and definition of done

Read AGENTS.md first. Branch from the agreed integration base into feature/<scope>. Member 1 works on feature/auth-shell for Phase 3. Never push directly to main. Obtain explicit user approval before pushing or merging. Review changes with affected owners via pull request. Member 1 coordinates integration. Avoid unrelated edits, secrets and unjustified dependencies.

Run npm ci on a fresh checkout and npm run dev locally. Before handoff run npm run build and npm run lint, verify affected routes on mobile and desktop, check keyboard access, document contract changes and report blockers. Connected features also require loading, empty and error states, role checks and real service testing. The MVP is complete when the full journey works across two accounts, concurrent claims have one winner and impact counts each pickup once.
