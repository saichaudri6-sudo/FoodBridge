# Phase 3 authentication handoff

The public landing page is unchanged. The login and registration forms share the existing AuthService types. No credentials are saved locally. With sessionService set to null, valid form submissions stop before any service call. Workspace navigation renders without any feature outlet.

## Member 2

1. Export an authenticated service implementing [AuthService](../src/services/contracts.ts). Keep Firebase initialization and persistence in the backend module. Restore the session on refresh and clear it on logout.
2. Provide a subscription compatible with [SessionService](../src/pages/auth/session.ts). Emit the initial uid or null after restoration, then each sign-in, account change and sign-out. Report observer failures and return an unsubscribe function. Reattach on retry. The observer drives redirects, so successful login and registration must establish a session and logout must emit null.
3. Ensure getUserProfile() returns the current user's complete profile, including the matching uid and role. Coordinate registration writes with the observer so the initial profile read waits for creation. Reject failures and handle partial sign-ups. Missing or mismatched profiles block workspace access.
4. Confirm the proposed NGO units of servings per pickup and kilometres. Restaurant capacity and serviceArea are null. Registration requires a validated E.164 phone number, confirmed coordinates and at least eight characters for new passwords. Validate the complete phone number and coordinate ranges on the server. The user can authorize device location or explicitly confirm a manual map pin. If both fail, registration stays blocked. Member 2 should confirm a supported recovery path before allowing registration without coordinates. Do not substitute zero coordinates. Confirm password policy and validation with Member 1.
5. Enforce roles, immutable ownership and verification in Firebase rules. Test direct unauthorized reads and writes.

## Member 1

Replace the null export in src/pages/auth/session.ts with the compatible service or a thin adapter. Keep the existing service signatures. The URL role only preselects a form option. SessionLayout controls loading, errors, cleanup and stale profile reads. RoleBoundary redirects signed-out visitors to login and mismatched roles to their own overview.

After connection, test both roles on registration, sign-in, reload, direct deep links, wrong-role access, logout across tabs, profile read failure, retry and account switching. No successful backend flows have been tested yet.
