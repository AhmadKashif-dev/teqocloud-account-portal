# Design decisions

The important choices in this project and why they were made. Each entry gives the
**decision**, the **reason** and, where useful, the **alternatives** and what would change in
production.

---

## 1. Registration runs through a Lambda, with compensation

- **Decision:** `POST /register` (public route) calls Cognito `SignUp`, then writes the profile
  with DynamoDB `PutItem` and the condition `attribute_not_exists(userId)`. If the DynamoDB
  write fails, the Lambda calls Cognito `AdminDeleteUser` to undo the sign-up, then returns an
  error. If the undo also fails, the orphaned user's `sub` is logged for manual clean-up and the
  original error is still returned.
- **Why:** the task requires that no partial state is left when one of the two writes fails.
  Cognito and DynamoDB share no transaction, so a compensating action (a small saga) is the
  standard pattern. Doing both writes server-side keeps the guarantee in one place, where it is
  unit-tested (`registration-service.test.ts`) and integration-tested (`register.test.ts`).
- **Order:** Cognito first, because it is the write that can fail for user reasons (duplicate
  email, weak password). The DynamoDB write rarely fails, so rollbacks stay rare.
- **Alternatives:** a Cognito Post-Confirmation trigger creating the profile. Simpler, but the
  profile only appears after confirmation, and the names and phone would have to travel as
  Cognito attributes.
- **In production:** a DLQ or alarm on the "rollback failed" log line, or a periodic job that
  removes Cognito users without a profile.

## 2. HTTP API with a Cognito JWT authorizer; the user id comes only from the claims

- **Decision:** API Gateway HTTP API. `GET /profile` and `PUT /profile` use a JWT authorizer
  bound to the User Pool and app client. Handlers read the user id only from
  `requestContext.authorizer.jwt.claims.sub`, never from the path, query or body. The update
  schema is strict, so a body containing `userId` or `email` is rejected with 400.
- **Why:** HTTP API is cheaper and simpler than REST API and has a native JWT authorizer, which
  checks the signature, expiry, issuer and client id before any Lambda runs. Taking the id from
  the verified token makes "edit someone else's profile" impossible by construction, not by a
  check that could be forgotten. Handlers still return 401 when the claims are missing, as
  defence in depth.
- **Token:** the SPA sends the **access token** (the token meant for APIs). The ID token
  identifies the user to the client only.

## 3. Login, confirmation and change password go from the browser straight to Cognito

- **Decision:** the SPA calls the Cognito User Pools API directly with `fetch` (a 150-line
  client in `frontend/src/auth/cognito.ts`), using `USER_PASSWORD_AUTH` for login,
  `REFRESH_TOKEN_AUTH` for refresh, and `ConfirmSignUp`, `ResendConfirmationCode`,
  `ChangePassword` and `GlobalSignOut`. The app client has no secret.
- **Why:** Cognito owns credentials and sessions; passwords never pass through our Lambdas or
  logs. These operations are public (authorised by the client id, a password, a code or the
  user's access token), so the browser needs no AWS credentials. A thin `fetch` client keeps the
  bundle small and makes every call easy to mock in MSW and Playwright.
- **Trade-off:** with `USER_PASSWORD_AUTH` the password is sent to Cognito over TLS. SRP
  (`USER_SRP_AUTH`) never sends the password, but needs an SRP library (Amplify or
  `amazon-cognito-identity-js`) and is much harder to mock in tests. Switching later only
  changes `CognitoClient.signIn` and one CDK flag (`authFlows: { userSrp: true }`).

## 4. Layered backend: handler → service → repository / identity client

- **Decision:** handlers parse the API Gateway event and map errors to HTTP responses; services
  hold the business rules (validation, compensation); the repository (DynamoDB) and the identity
  client (Cognito) wrap the AWS SDK behind small interfaces (`ProfileStore`,
  `IdentityProvider`). Input is validated with Zod. Errors are typed (`ValidationError` → 400
  with `fieldErrors`, `UnauthorizedError` → 401, `NotFoundError` → 404, `ConflictError` → 409);
  anything else becomes a generic 500, and the details are only logged.
- **Why:** each layer is tested at the right level: services and adapters with the SDK mocked
  (`aws-sdk-client-mock`), and handlers and repositories against DynamoDB Local. The interfaces
  make a fake identity provider trivial for integration tests, since there is no offline Cognito.
- **Wiring:** each handler module creates its clients lazily, once per Lambda container, so
  connections are reused across invocations and tests can inject their own dependencies.

## 5. Monorepo with npm workspaces

- **Decision:** `infra/` (CDK), `backend/` (Lambda code) and `frontend/` (React SPA) as npm
  workspaces, with root scripts for test, deploy and destroy.
- **Why:** one install, one lockfile and one test command for the reviewer. CDK bundles the
  Lambdas straight from `backend/src` using the root lockfile.

## 6. Runtime config generated at deploy time

- **Decision:** the CDK stack writes `config.json` (region, API URL, User Pool id, app client
  id) into the site bucket at deploy time (`Source.jsonData` in `BucketDeployment`). The SPA
  fetches it on start-up. CloudFront never caches `/config.json`.
- **Why:** nothing environment-specific is baked into the bundle, so the same build works in any
  account or region, and no ids are hardcoded or committed. None of these values are secrets.

## 7. CDK bootstrap with the default execution policy

- **Decision:** the account and region are bootstrapped once with
  `cdk bootstrap aws://<ACCOUNT_ID>/<REGION>`, using the default CloudFormation execution
  policy (`AdministratorAccess`).
- **Why:** bootstrap creates the staging S3 bucket and the IAM roles that `cdk deploy` uses to
  upload assets and run CloudFormation. Admin is acceptable for a single-purpose demo account.
- **In production:** pass `--cloudformation-execution-policies` with a least-privilege policy,
  and let CI assume only the deploy role through GitHub OIDC, so CI holds no long-lived keys.

## 8. One Lambda per route, each with least-privilege IAM

- **Decision:** three functions. Register gets `dynamodb:PutItem` and
  `cognito-idp:AdminDeleteUser` (for the rollback only). Get-profile gets `dynamodb:GetItem`.
  Update-profile gets `dynamodb:UpdateItem`. CDK assertion tests pin these permissions.
- **Why:** a bug or injection in one route cannot touch data another route does not need. The
  functions are small and cold starts stay short.
- **Runtime:** Node.js 26 (current LTS) on arm64 (Graviton, cheaper per ms). esbuild bundles
  each handler; the AWS SDK v3 is not bundled because the runtime provides it. Each bundle is
  about 450 KB, mostly Zod 4. `zod/mini` would shrink that if cold starts ever mattered.

## 9. Tokens in sessionStorage, refreshed before expiry

- **Decision:** after login, the access, ID and refresh tokens are kept in `sessionStorage`. An
  access token that expires within 60 seconds is refreshed first; parallel requests share one
  refresh. If the refresh fails, or the API answers 401, the session is cleared and the user is
  sent to `/login` with "Your session has expired". Logout clears the session and calls
  `GlobalSignOut` to revoke the refresh token.
- **Why:** sessionStorage survives a reload but not closing the tab, and is not sent
  automatically like cookies (no CSRF). Like any browser storage it is readable by injected
  scripts, which is why the CSP (decision 10) matters.
- **In production:** consider a backend-for-frontend with httpOnly cookies, or shorter
  refresh-token lifetimes.

## 10. Hosting: private S3 + CloudFront with OAC and a strict CSP

- **Decision:** the bucket blocks all public access and only CloudFront can read it (Origin
  Access Control). Responses carry HSTS, `X-Content-Type-Options`, `X-Frame-Options: DENY`, a
  referrer policy, and a Content-Security-Policy whose `connect-src` allows only the region's
  API Gateway and Cognito endpoints. Unknown paths return `index.html`, so client-side routes
  such as `/profile` work on reload.
- **Why:** the CSP makes the browser itself enforce "the frontend talks only to our API and
  Cognito", and greatly limits what an XSS bug could do.

## 11. Identity data in Cognito, profile data in DynamoDB

- **Decision:** Cognito stores only the email (immutable) and password. First name, last name
  and phone live only in DynamoDB, keyed by the Cognito `sub`. The email is copied into the
  profile at registration for display.
- **Why:** one source of truth per field, so there is no syncing when the profile changes.
  Email changes are out of scope, so the copy cannot drift.

## 12. Throttling and abuse limits

- **Decision:** the API's default stage is limited to 10 requests per second (burst 20). Cognito
  applies its own limits to sign-in, sign-up and code requests, and the UI shows a clear "too
  many attempts" message for them.
- **In production:** AWS WAF on CloudFront and the API, and a CAPTCHA or bot control on
  registration.

## 13. Everything is removed by one command

- **Decision:** the table, User Pool, bucket (with `autoDeleteObjects`) and every log group use
  `RemovalPolicy.DESTROY`. That includes the log group of CDK's site-deployment helper Lambda,
  which CDK would otherwise create with `Retain`. A CDK test fails if any resource in the
  template is retained.
- **Why:** the task asks for one-command teardown, and this is a demo with no data to keep.
- **Known leftover:** CDK's bucket-cleanup helper (used by `autoDeleteObjects`) is a
  CloudFormation custom-resource provider without an explicit log group, so Lambda creates
  `/aws/lambda/TeqoPortal-CustomS3AutoDeleteObjects…` at runtime, outside the stack. The README's
  Destroy section gives the one-line command to remove it. The shared `CDKToolkit` bootstrap
  stack and the separate CI stack are kept on purpose.
- **In production:** `RETAIN` plus point-in-time recovery on the table, and deletion protection
  on the User Pool.

## 14. Testing strategy

- **Backend unit** (Vitest + `aws-sdk-client-mock`): validation, the Cognito adapter's error
  mapping, the repository's exact DynamoDB commands, the services (including both compensation
  paths), and the handlers' HTTP mapping.
- **Backend integration** (Vitest + Testcontainers + DynamoDB Local 3.3.2): the real handlers,
  services and repository driven by realistic HTTP API v2 events, with a fake identity provider.
  This covers rejection without verified claims, cross-user edits, the read-only email, and a
  rollback caused by a real DynamoDB failure.
- **Infrastructure** (Vitest + `aws-cdk-lib/assertions`): the security-relevant template:
  authorizer placement, IAM actions, private bucket, OAC, CSP, password policy, client secret,
  nothing retained on destroy, and the CI role's trust policy and permissions.
- **Frontend component** (Vitest + React Testing Library + MSW): every screen through the real
  router and providers, with Cognito and the API mocked at the network level. Tests query by
  accessible role and label, so they also check accessibility.
- **E2E** (Playwright): the production build against an in-memory Cognito and API fake
  (`e2e/support/mock-backend.ts`), covering the full journey plus negative and keyboard tests,
  the theme switch, and the mobile drawer on a phone-sized viewport.
- **Negative tests required by the task:** duplicate registration (unit, integration, component,
  E2E), wrong password (component, E2E), expired token (component: 401 and failed refresh; E2E),
  editing someone else's profile (unit, integration).
- **Coverage:** an 80% line threshold, enforced on the backend services, repositories and
  identity adapter, and on the frontend pages, components and theme (currently 100% and about 96%).
  shadcn's generated primitives (`components/ui/`) are excluded as vendored code.
- **CSP in E2E:** Playwright serves every page with the production Content-Security-Policy and
  fails a test on any `securitypolicyviolation`. This is how the Zod eval probe (decision 16)
  was found.

## 15. Library choices

- **shadcn/ui** (Radix + Tailwind CSS v4) for the UI. The components are copied into the repo
  (`components/ui/`, generated by the shadcn CLI), so they can be read and changed. Radix
  provides keyboard and screen-reader behaviour for the menu and popover; the form fields
  are native inputs with our own ARIA wiring (`TextField`, `PhoneField`, `FieldShell`).
- **Zod** on both sides: one validation style, with readable field messages. The password policy
  is defined once as data (`PASSWORD_RULES`) and drives both the schema and the live checklist.
- **React Hook Form** with the Zod resolver, `mode: 'onChange'` for live validation, and
  `deps` so related fields (new / repeat password) re-validate together.
- **react-phone-number-input** for the phone field: libphonenumber formatting and validation,
  with a shadcn Popover + Command country picker. It returns E.164, the format the backend
  stores.
- **React Router** with `RequireAuth` and `GuestOnly` route guards. After login, the user returns
  to the page they first asked for. Pages are lazy-loaded, so the login page does not download
  the phone picker (country flags and numbering data, about 60 KB gzipped).
- **TypeScript 6.0**, not 7: `typescript-eslint` does not support TypeScript 7 yet.

## 16. Theming and the Content-Security-Policy

- **Decision:** light, dark and system themes. Colours are CSS variables in `index.css` (light
  values on `:root`, dark values on `.dark`), exposed to Tailwind with `@theme inline`, so
  components only use semantic classes (`bg-primary`, `text-success`, …). The choice is saved
  in `localStorage`; `public/theme-init.js` applies it before React renders, so the page never
  flashes the wrong theme.
- **CSP constraints this respects:**
  - The theme script is a file, not inline, because `script-src 'self'` forbids inline scripts.
  - Radix menus are non-modal: the modal variant injects a `<style>` tag for scroll locking,
    which `style-src 'self'` blocks. The CLI-added Dialog and ScrollArea were not used for the
    same reason.
  - Flags are bundled SVG components, not images from a CDN (`img-src 'self' data:`).
  - The mobile drawer is a native `<dialog>` opened with `showModal()` rather than shadcn's
    Sheet (a Radix modal Dialog, whose scroll lock injects a `<style>` tag). The browser provides
    the focus trap, inert background, Escape handling and `::backdrop`; scroll is locked by setting
    `overflow` through the CSSOM, which the CSP allows.
  - input-otp (behind shadcn's InputOTP) creates a `<style id="input-otp-style">` at runtime.
    `index.html` contains a `<template>` with that id, so the library skips the step, and its five
    rules live in `index.css`.
  - Zod runs in `jitless` mode: its default `new Function` probe made the browser report a CSP
    violation on every page load. It was caught and harmless, but noisy.
- **Why keep the strict CSP instead of loosening it:** it is the main defence for tokens in
  sessionStorage (decision 9). The E2E suite now proves the UI works under it.

## 17. CI/CD with GitHub Actions and OIDC

- **Decision:** `ci.yml` tests every pull request; `deploy.yml` tests and then deploys every push
  to `main`. AWS access comes from GitHub's OIDC tokens exchanged for a 1-hour session of a
  deploy role. The role trusts only `repo:<owner>/<repo>:ref:refs/heads/main` and may only
  assume the CDK bootstrap roles.
- **Why:** the task forbids long-lived AWS keys in CI. With OIDC there is nothing to leak or
  rotate, and the trust policy, not a secret, decides who can deploy. Delegating to the
  bootstrap roles keeps the CI role tiny: what CloudFormation may change is governed by the
  bootstrap execution policy (decision 7).
- **The CI stack is separate** (`TeqoPortalCi`) and deployed by hand once. CI deploys only
  `TeqoPortal`, so a workflow can never widen its own permissions.
- **Safety:** actions pinned to commit SHAs, one deploy at a time, tests must pass first, and a
  smoke test (site 200, `config.json` 200, API 401 without a token) after each deploy.
- **In production:** a staging stage, a required reviewer on the production environment (the
  trust condition would then use `environment:production`), and a narrower bootstrap execution
  policy.

## 18. Verification codes expire after 5 minutes in the UI

- **Decision:** the confirmation step shows a 5-minute countdown from when the code was sent
  (stored per email in `sessionStorage`). At zero the code boxes lock and only **Send a new code**
  remains; sending one restarts the countdown.
- **Why in the UI:** Cognito accepts a sign-up confirmation code for 24 hours, and that lifetime
  cannot be configured. A user who bypasses the UI could still submit an older code straight to
  Cognito within those 24 hours.
- **Server-enforced alternative:** issue our own codes: generate one in the register Lambda,
  store its hash with `expiresAt` (and a DynamoDB TTL), email it through Amazon SES, and confirm
  through a `POST /confirm` Lambda that checks expiry and attempts before calling
  `AdminConfirmSignUp`. This needs SES with a verified domain (out of sandbox), so it was left as a
  documented next step.
