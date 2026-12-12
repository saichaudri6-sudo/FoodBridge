# Phase 5 Firebase handoff

## Release gate

The users block from the team-approved docs/profile-rules.md is integrated with the listing rules. Only the signed-in owner can create or get a profile. Creation requires a matching UID and token email, all eleven fields, verified false and a valid role. Restaurants require null capacity and serviceArea. NGOs require positive integer capacity and a radius of at least 0.01 km. Client listing of profiles, updates and deletes are denied. Server-side verification and profile editing remain outside this release.

Before publication compare the combined rules with the existing database policies and check for overlapping grants. No remote rules were changed during this integration.

## Contract for Members 1 and 2

- getAvailableListings returns DiscoveryListing[] instead of FoodListing[]. The two approximate coordinate fields replace the exact point and address. All other listing calls return authorized FoodListing records. The optional watchChanges callback returns an unsubscribe function. Adapters bind to the validated session and check Firebase Auth identity. The rules independently authorize every operation.
- listings/{id} has schema 2, restaurantId, restaurantName, foodName, description, category, quantity, quantityUnit, isVegetarian, allergens, preparedAt, bestBefore, pickupStart, pickupEnd, approximateLatitude, approximateLongitude, status, claimedBy, claimedAt, createdAt and updatedAt. All dates are Firestore timestamps mapped to UTC ISO strings. Coordinates are rounded to 0.01 degrees. Matching uses the coarse point and can differ from actual distance near the radius boundary. Capacity applies only to servings. Public text must exclude private details. Rules restrict fields but cannot detect sensitive content pasted into prose.
- privatePickups/{id} holds restaurantId, pickupAddress, latitude, longitude and updatedAt. Only the owner and winning NGO can get it, including after completion or a missed pickup. Queries over this collection are denied. Creation uses a batch and edits use a transaction. Both documents must carry the same server update time, with a matching coarse point. A changed address requires both coordinates in the service patch and a changed point. No geocoding verification is performed.
- Rules validate up to 16 allergen strings individually and cap quantities at Number.MAX_SAFE_INTEGER. Servings and packets must be integers. No scheduling service is required. The effective deadline is the earlier of pickupEnd and bestBefore, exclusive. Claiming before pickupStart is allowed. Restaurant confirmation requires pickupStart through the effective deadline, excluding the endpoint. Expired records retain their stored state. Available records disappear from discovery and missed claims appear closed, retain ownership and cannot be reopened or counted. Only picked_up counts, separately by unit.
- Discovery queries filter schema and status. Owner and claimant queries filter schema and the relevant UID. Standard single-field index merging supports these equality queries. No custom index file is required with default indexing. Legacy listings without schema 2 stay inaccessible. Audit and migrate any legacy data privately before rollout. Never label old documents schema 2 while private fields remain.
- Server snapshots trigger fresh authorized reads. Views unsubscribe on unmount and UID changes. Focus refresh, NGO manual refresh and 30-second polling after listener errors provide recovery. Server reads include one private get per authorized record, so paginate before scaling. An interrupted post-commit read can leave the outcome uncertain. Check history or My claims before retrying.

## Local verification

Use Node 24 and Java 21. With Firebase CLI available at the repository root run:

    firebase emulators:exec --only auth,firestore --project demo-foodbridge "node --test tests/listings.emulator.mjs"
    npm run build
    npm run lint
    node --test src/pages/ngo/matching.test.mjs
    node --test src/pages/auth/integration.test.mjs

The test connects only to loopback on Auth port 19097 and Firestore port 18086. Node import hooks supply isolated SDK instances to the real auth and listing services. Synthetic accounts register through registerUser and write profiles under the combined rules. The test uses no privileged profile seeding and adds no npm dependency.

A separate local browser check registered both roles through the auth service and exercised empty-form rejection, donation review and publication, persistence after reload, mobile discovery, keyboard activation of the claim dialog, address disclosure after claiming, desktop confirmation and mobile history after reload. The browser used local emulators. The registration form itself was outside this check.

## Human release steps

1. PRs #9 and #8 are integrated. Review the Phase 5 PR against main, confirm the production rules comparison and obtain approval before merging or deploying.
2. In Firebase Console select the intended project. Open Project settings > General > Your apps > the web app > SDK setup and configuration > Config. Put the six matching web values from docs/auth-integration.md in untracked .env.local. Leave both mock flags unset. Restart Vite. Never use service account credentials.
3. Under Authentication > Sign-in method check Email/Password. Enable and save only if approved. Under Authentication > Settings > Authorized domains check localhost and the intended app host. Add missing approved hosts.
4. Under Build > Firestore Database select (default). If absent, obtain approval for the region and create the database in production mode. Check Data for legacy listings and confirm migration planning. In Rules save a copy of the currently published rules and compare with the approved combined file. Do not replace unrelated policies.
5. Only after explicit deployment approval, apply the reviewed combined rules under Firestore Database > Rules and select Publish. Verify the selected project and published version. With separate approval for live writes use synthetic accounts and donations only. Check two NGO sessions competing, owner confirmation, reload, unit totals and denied private access before releasing the frontend.
