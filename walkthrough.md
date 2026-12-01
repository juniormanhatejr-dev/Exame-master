# Security Summary

The Exame Master authentication, registration, teacher invitation, RBAC, and Firestore rules implementation was audited end to end across backend routes, React state/routing, client-to-Firestore synchronization, and database security rules.

## Reviewed Files

- `server.ts` — Administrator authentication endpoints, scrypt password hashing, HMAC-SHA256 Bearer session tokens, brute-force lockout, and invitation dispatch status.
- `firestore.rules` & `firebase-blueprint.json` — Role isolation, invitation single-use/expiry rules, granular teacher permissions, suspension enforcement, and entity schemas.
- `src/services/rbac.ts` — Route guards, effective permission resolution, teacher token generator, invitation expiry parser, and safe URL sanitizer.
- `src/services/firestoreSync.ts` — Cloud synchronization for profiles, exams, manuals, videos, attempts, evaluations, academic messages, invitations, and audit logs.
- `src/contexts/FirebaseContext.tsx`, `src/components/AuthModal.tsx`, `src/components/AdminPanel.tsx`, `src/components/TeacherDashboard.tsx`, `src/App.tsx` — Authentication flows, role portals, and UI download links.
- `tests/auth-rbac.test.ts` & `firestore.rules.test.ts` — Automated RBAC, HTTP endpoint, and Firestore rule invariant tests.

## Issues Resolved

| Area | Finding Summary | Resolution | Status |
| :--- | :--- | :--- | :--- |
| Administrator Identity (`server.ts`) | Backend allowed `ADMIN_EMAIL` env override (observed returning `examemaster@gmail.com` in live runtime), which conflicted with `juniormanhate2@gmail.com` in frontend and Firestore rules. | Locked `AUTHORIZED_ADMIN_EMAIL` in `server.ts` exclusively to `juniormanhate2@gmail.com` so no environment override or secondary email can claim admin login or bootstrap. | Fixed |
| Session Key & Cross-Restart Revocation (`server.ts`, `FirebaseContext.tsx`) | Unset `ADMIN_SESSION_SECRET` wrote `.data/session.key` to disk, and logout/password-change revocations were only stored in memory, allowing previously revoked tokens to remain valid after a restart. | Removed `.data/session.key` persistence (using an ephemeral in-memory random secret when `ADMIN_SESSION_SECRET` is unset), persisted `tokenInvalidBefore` timestamps across restarts on logout and password change, rotated the session token on password change, and removed the stale `.data/session.key` artifact. | Fixed |
| Brute-Force Lockout & Bootstrap Hardening (`server.ts`) | Failed login counter did not reset after a temporary lock expired, and `/api/admin/bootstrap` lacked rate-limiting against unauthorized email attempts. Also added baseline HTTP security headers. | Reset failure count when lock duration elapses, added 5-attempt lockout on `/api/admin/bootstrap`, and added `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin` without breaking iframe preview. | Fixed |
| Teacher Invite Escalation & Granular RBAC (`firestore.rules`, `firestoreSync.ts`) | Non-admin teacher creation via direct Firestore SDK did not bind `institution`, `specialties`, or `permissions` to the invitation or check server-side expiry `Timestamp`, and granular permissions (`publish_exams`, `publish_manuals`, `publish_videos`, `evaluate_students`) were not enforced in rules. | Stored `expiresAtTimestamp` on invitations and `permissions` on teacher activation; enforced exact field binding, server `request.time` expiry check, and `hasTeacherPermission(...)` across all teacher-owned collections in `firestore.rules`. | Fixed |
| Suspended Student Isolation & Draft Exams (`firestore.rules`, `firestoreSync.ts`) | Suspended students could still submit `/attempts` or `/academic_messages` directly to Firestore if verified, and `isPublished` exam status was not enforced on direct document reads. | Added `isNotSuspendedUser()` and role-matched sender checks on `/attempts` and `/academic_messages`; added `isPublished` validation, cloud persistence, and direct-read isolation for unpublished exams. | Fixed |
| Dynamic Link Hygiene (`src/services/rbac.ts`, `src/App.tsx`, `src/components/TeacherDashboard.tsx`) | File download links rendered dynamic `fileMeta.url` directly in `<a href>`. | Added `sanitizeSafeUrl` allowing only `https:`, `http:`, `blob:`, `data:application/pdf`, and `data:video/` URIs and applied it to all download anchors. | Fixed |
| External Firebase Rules & Domain Setup (`firestore.rules`) | Updated `firestore.rules` have not yet been published to Firebase Console for project `exame-master-1c025` (no external publish performed without authorization), and authorized domains / Email-Password provider / SMTP relay depend on console/environment configuration. | Ready for manual publication in Firebase Console; documented exact pre-production checklist for the owner. | Needs Follow-Up |

## Safeguards Verified

- **Administrator-only portal:** Only `juniormanhate2@gmail.com` can authenticate via `/api/admin/login` or `/api/admin/bootstrap`; passwords are verified exclusively server-side with `scrypt` + `crypto.timingSafeEqual`; initial passcode is never stored in frontend code, Android `app/`, Git, logs, or API responses.
- **Public registration isolation:** Student sign-up always creates a `student` profile; role spoofing in client requests is ignored by `FirebaseContext` / `firestoreSync` and rejected by `firestore.rules` (`allow create` only permits `student` unless `isAdmin()` or atomic valid teacher activation).
- **Single-use expiring teacher invitations:** Cryptographically random `MZ-PROF-*` tokens are consumed atomically via `writeBatch` transitioning `status` to `USED` with `usedByUid`; revoked, used, or expired tokens are rejected both in UI and `firestore.rules`.
- **PII & result isolation:** `/users/{uid}` and `/attempts/{attemptId}` are readable only by the owning verified UID or administrator; teachers see non-PII `/student_enrollments/{studentId}` only when `ACTIVE`.
- **Dependency hygiene:** `npm audit --audit-level=moderate` reported `0` known vulnerabilities.

## PoC Verification

All checks below ran after the final edits on the compiled and restarted application:

1. **Firestore Rules Static & Syntax Validation (`npx eslint firestore.rules`)**
   - Result: Passed with 0 errors and 0 warnings.

2. **Automated RBAC, Adversarial Endpoint & Rules Invariant Suite (`npx tsx --test tests/auth-rbac.test.ts firestore.rules.test.ts`)**
   - Result: `10/10` passing (`pass 10, fail 0`), including:
     - All 17 Firestore security invariants verified in `firestore.rules`.
     - Visitor, active/suspended student, active/suspended/pending teacher granular permissions, and admin portal isolation.
     - Single-use invitation token uniqueness & expiry checks.
     - Admin bootstrap rejection for unauthorized emails (`403`), duplicate bootstrap (`409`), legacy email rejection (`403`), Bearer verification (`401` vs `200`), password change & token rotation invalidating pre-change tokens (`401`), logout invalidation persisting across server restart (`401`), ephemeral session invalidation on restart (`401`), brute-force 5-attempt lockout (`429`) on both `/api/admin/login` and `/api/admin/bootstrap`, and unsafe URL rejection.

3. **Build & Type Check (`compile_applet` + `lint_applet`)**
   - `npm run build` / `tsc --noEmit`: Passed with 0 errors.

4. **Live Server Endpoint & Secret Leak Checks (`http://localhost:3000`)**
   - `GET /api/admin/auth-status`: Returned `200 OK` with `{"configured":true,"authorizedEmail":"juniormanhate2@gmail.com","lockRemainingSeconds":0,"smtpConfigured":false}`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and no `X-Frame-Options` header blocking preview framing.
   - `GET /api/admin/session` (unauthenticated & forged signature): Returned `401`.
   - `POST /api/admin/change-password` (unauthenticated): Returned `401`.
   - `POST /api/invitations/send-email` (unauthenticated): Returned `401`.
   - Source, Android `app/`, `.env*`, `dist/`, and `npm audit`: Clean (`0` secret leaks, `0` npm vulnerabilities).
