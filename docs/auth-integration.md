# Authentication and listing integration

This branch depends on Member 2's auth-only commit `b85e227`, cherry-picked from `feature/firebase-backend` onto `8a15d86`. No auth PR was open at review time. Coordinate that change with Member 2 before merging and reconcile the duplicate commit if it lands separately. No listing implementation or security rules are included.

## Local setup

1. Use Node 24, check out `feature/auth-integration` and run `npm ci`.
2. At the repository root run `if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }` in PowerShell. Keep the local file private and untracked.
3. Obtain the team's Firebase Web app settings from Member 2. Replace all six placeholders in `.env.local` with the matching values from that one app.

| Vite variable | Firebase web setting |
| --- | --- |
| VITE_FIREBASE_API_KEY | apiKey |
| VITE_FIREBASE_AUTH_DOMAIN | authDomain |
| VITE_FIREBASE_PROJECT_ID | projectId |
| VITE_FIREBASE_STORAGE_BUCKET | storageBucket |
| VITE_FIREBASE_MESSAGING_SENDER_ID | messagingSenderId |
| VITE_FIREBASE_APP_ID | appId |

4. Confirm Email/Password authentication, authorized local hostname, Firestore and user-profile rules with Member 2. Never use service account credentials or privileged keys in Vite variables.
5. Leave both mock flags unset for live checks. Run `npm run dev` and restart after environment changes. Missing configuration keeps the landing page public and protected outlets closed. Syntactically valid but incorrect project settings may only fail during sign-in.
6. Test registration and login with approved accounts for both roles. Verify reload, deep links, wrong-role redirects, logout across tabs, account switching, profile failure, retry and sign-out. Confirm failures never enter a workspace. Test with the team before enabling production access.

## Session and failures

The session route lazily loads Member 2's authService. Its subscription emits the restored UID. getUserProfile waits for pending registration writes. SessionLayout rejects stale reads and missing or mismatched profiles. RoleBoundary forwards this profile and remounts child content on UID changes. NGO pages never fetch a second profile.

A failed profile write triggers best-effort Auth account deletion and then sign-out if deletion fails. If cleanup fails, Member 2 must reconcile the partial account. A missing profile during login triggers sign-out. Other read failures block access and offer retry or sign-out. Rules must protect user documents, roles, verification and ownership. Test failures and concurrent sessions in a configured project.

## Pending profile agreement (FB-02)

Proposed only, pending Member 2 approval. Derive the caller from Auth and allow only the current restaurant's editable fields.

```ts
updateOwnProfile(input: Pick<UserProfile, 'name' | 'phone' | 'address' | 'latitude' | 'longitude'>): Promise<UserProfile>
```

Validate the complete replacement values, E.164 phone and coordinate ranges. Require confirmation of coordinates after address changes. Reject extra fields including uid, email, role, verified and ownership. Refresh the shared profile after a successful write. Profile editing stays read-only pending agreement.

## Adapter handoff

- `src/pages/restaurant/adapter.ts` needs createFoodListing, getRestaurantListings, updateFoodListing, cancelFoodListing and markAsPickedUp. Scope all operations to the authenticated owner.
- `src/pages/ngo/adapter.ts` needs getAvailableListings, getClaimedListings and claimFoodListing. Return only the current NGO's claims and completed pickups, with claimedBy preserved. Enforce a single winner transactionally. Only the owning restaurant confirms handover.
- Keep both live adapters disconnected until Member 2 confirms the privacy contract. Never send exact pickup addresses, precise coordinates or private contacts to unclaimed NGOs. UI masking alone cannot enforce privacy. Adapt matching.ts and Listings.tsx to the approved approximate discovery projection and fetch restricted pickup details only for authorized claims. No client-side rounding of live private data.
- Validate deadlines using server time and the earlier of pickupEnd and bestBefore. Require preparedAt at or before now and pickupStart, pickupStart before pickupEnd, and pickupEnd at or before bestBefore. Reject invalid timestamps and closed windows. Require positive quantities and whole servings or packets, allowing fractional kg. Enforce status transitions and validate again transactionally.
- Replace snapshot effects in RestaurantDashboard, DonationsHistoryPage and NgoPage with agreed subscriptions when available. Unsubscribe on identity or route changes and reject stale results. Restaurant timers update local deadlines only.
- For authenticated development only, explicitly set `VITE_RESTAURANT_MOCK=true` or `VITE_NGO_MOCK=true` and restart. Restaurant sessions start empty. NGO discovery uses separate synthetic fixtures. Both reset on reload and cannot simulate end-to-end pickup. Neither is a fallback for live errors.

Run `npm run build`, `npm run lint`, `node --test src/pages/ngo/matching.test.mjs` and `node --test src/pages/auth/integration.test.mjs`. These local checks do not verify Firebase persistence, authorization rules or concurrent claims.
