# Phase 5 Firebase handoff

## Release gate

This isolated branch implements listings. Do not publish firestore.rules as supplied. The local users block permits only the authenticated user's own document get. It deliberately denies profile writes, so registration will fail under these standalone rules. Member 2 and the auth session must supply the approved users block. Preserve other reviewed project rules, remove overlapping broad grants, and test the combined file before requesting deployment approval. No remote changes have been made.

The expected users/{uid} shape is the one written by src/services/auth.ts. Require uid equal to the document ID, immutable restaurant or ngo role, name, email, phone, address, valid latitude and longitude, nullable capacity and serviceArea, and verified false on creation. Prevent self-verification, cross-user reads, profile enumeration and role changes. Listing rules rely on trusted profile creation and require a stored uid. Reconcile legacy profiles missing uid before rollout. Profile editing stays disabled.

## Contract for Members 1 and 2

- getAvailableListings returns DiscoveryListing[] instead of FoodListing[]. The two approximate coordinate fields replace the exact point and address. All other listing calls return authorized FoodListing records. The optional watchChanges callback returns an unsubscribe function. Adapters bind to the validated session and check Firebase Auth identity. The rules independently authorize every operation.
- listings/{id} has schema 2, restaurantId, restaurantName, foodName, description, category, quantity, quantityUnit, isVegetarian, allergens, preparedAt, bestBefore, pickupStart, pickupEnd, approximateLatitude, approximateLongitude, status, claimedBy, claimedAt, createdAt and updatedAt. All dates are Firestore timestamps mapped to UTC ISO strings. Coordinates are rounded to 0.01 degrees. Matching uses the coarse point and can differ from actual distance near the radius boundary. Capacity applies only to servings. Public text must exclude private details. Rules restrict fields but cannot detect sensitive content pasted into prose.
- privatePickups/{id} holds restaurantId, pickupAddress, latitude, longitude and updatedAt. Only the owner and winning NGO can get it, including after completion or a missed pickup. Queries over this collection are denied. Creation uses a batch and edits use a transaction. Both documents must carry the same server update time, with a matching coarse point. A changed address requires both coordinates in the service patch and a changed point. No geocoding verification is performed.
- Rules validate up to 16 allergen strings individually and cap quantities at Number.MAX_SAFE_INTEGER. Servings and packets must be integers. No scheduling service is required. The effective deadline is the earlier of pickupEnd and bestBefore, exclusive. Claiming before pickupStart is allowed. Restaurant confirmation requires pickupStart through the effective deadline, excluding the endpoint. Expired records retain their stored state. Available records disappear from discovery and missed claims appear closed, retain ownership and cannot be reopened or counted. Only picked_up counts, separately by unit.
- Discovery queries filter schema and status. Owner and claimant queries filter schema and the relevant UID. Standard single-field index merging supports these equality queries. No custom index file is required with default indexing. Legacy listings without schema 2 stay inaccessible. Audit and migrate any legacy data privately before rollout. Never label old documents schema 2 while private fields remain.
- Server snapshots trigger fresh authorized reads. Views unsubscribe on unmount and UID changes. Focus refresh, NGO manual refresh and 30-second polling after listener errors provide recovery. Server reads include one private get per authorized record, so paginate before scaling. An interrupted post-commit read can leave the outcome uncertain. Check history or My claims before retrying.

## Local verification

Use Node 24 and Java 21. With Firebase CLI available at the repository root run:

    firebase emulators:exec --only firestore --project demo-foodbridge "node --test tests/listings.emulator.mjs"
    npm run build
    npm run lint
    node --test src/pages/ngo/matching.test.mjs
    node --test src/pages/auth/integration.test.mjs

Alternatively start the Firestore emulator JAR with --host 127.0.0.1 --port 18086 --project_id demo-foodbridge --rules firestore.rules and run the Node test separately. The test binds only to loopback, seeds synthetic profiles via the emulator admin endpoint and uses distinct SDK clients with emulator tokens. It exercises the actual listing module through Node import hooks. It does not test registration. No new npm dependency is needed.

A separate local browser smoke check used Auth and Firestore emulators, synthetic preseeded profiles, empty-form rejection, creation through the review and publish form, persistence after reload, keyboard activation of the mobile claim dialog, desktop confirmation and mobile history. Repeat after combining auth rules, including registration, sign-out and account switching.

## Human release steps

1. Integrate PR #9 and PR #8 with their owners, reconciling the duplicated cherry-picked auth change. Once both are integrated, rebase this branch on the agreed integration base. Retain final auth code and merge the approved profile rules into the local rules file. Have Members 1 and 2 review the discovery contract and combined permissions. Repeat all checks and auth registration tests. Obtain approval before pushing, opening a PR or merging.
2. In Firebase Console select the intended project. Open Project settings > General > Your apps > the web app > SDK setup and configuration > Config. Put the six matching web values from docs/auth-integration.md in untracked .env.local. Leave both mock flags unset. Restart Vite. Never use service account credentials.
3. Under Authentication > Sign-in method check Email/Password. Enable and save only if approved. Under Authentication > Settings > Authorized domains check localhost and the intended app host. Add missing approved hosts.
4. Under Build > Firestore Database select (default). If absent, obtain approval for the region and create the database in production mode. Check Data for legacy listings and confirm migration planning. In Rules save a copy of the currently published rules and compare with the approved combined file. Do not replace unrelated policies.
5. Only after explicit deployment approval, apply the reviewed combined rules under Firestore Database > Rules and select Publish. Verify the selected project and published version. With separate approval for live writes use synthetic accounts and donations only. Check two NGO sessions competing, owner confirmation, reload, unit totals and denied private access before releasing the frontend.
