# TeqoCloud Account Portal

A small serverless account portal on AWS. A visitor can register (with email verification),
log in and out, change their password, and view and edit their own profile.

- **Frontend:** React 19 + TypeScript SPA (Vite) with shadcn/ui, Tailwind CSS and light/dark themes, served from S3 behind CloudFront
- **Backend:** TypeScript on AWS Lambda (Node.js 26, arm64) behind an API Gateway HTTP API
- **Identity:** Amazon Cognito User Pool; protected routes use a Cognito JWT authorizer
- **Data:** Amazon DynamoDB, one profile item per user, keyed by the Cognito `sub`
- **Infrastructure:** AWS CDK v2 (TypeScript); one command deploys, one destroys
- **Tests:** 158 tests (unit, integration, component, E2E) that run offline with one command
- **CI/CD:** GitHub Actions tests every change and deploys every push to `main`, using OIDC (no stored AWS keys)

---

## Contents

- [Architecture](#architecture)
- [Repository layout](#repository-layout)
- [Prerequisites](#prerequisites)
- [Install](#install)
- [Test](#test)
- [User interface](#user-interface)
- [Deploy](#deploy)
- [Destroy](#destroy)
- [CI/CD](#cicd)
- [Configuration and environment variables](#configuration-and-environment-variables)
- [Trying each feature](#trying-each-feature)
- [Local development](#local-development)
- [Security](#security)
- [Design choices](#design-choices)
- [Limitations and next steps](#limitations-and-next-steps)

---

## Architecture

```mermaid
flowchart LR
    Browser["Browser<br/>React SPA"]
    CF["CloudFront<br/>HTTPS, security headers, CSP"]
    S3[("S3 bucket (private)<br/>SPA + config.json")]
    Cognito["Cognito User Pool<br/>+ app client (no secret)"]
    API["API Gateway HTTP API<br/>JWT authorizer on /profile"]
    Reg["Lambda<br/>register"]
    Get["Lambda<br/>get-profile"]
    Upd["Lambda<br/>update-profile"]
    DDB[("DynamoDB<br/>profiles (PK = sub)")]

    Browser -- "static files" --> CF -- "OAC" --> S3
    Browser -- "login, confirm, change password,<br/>refresh, sign-out" --> Cognito
    Browser -- "Bearer access token" --> API
    API -- "POST /register (public)" --> Reg
    API -- "GET /profile" --> Get
    API -- "PUT /profile" --> Upd
    Reg -- "SignUp / AdminDeleteUser (rollback)" --> Cognito
    Reg -- "PutItem (conditional)" --> DDB
    Get -- "GetItem" --> DDB
    Upd -- "UpdateItem (conditional)" --> DDB
```

The browser talks only to CloudFront, the portal API and Cognito. The Content-Security-Policy
enforces this in the browser.

### Request flows

| Feature           | Flow                                                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Register          | SPA → `POST /register` → Lambda validates the input (Zod) → Cognito `SignUp` → DynamoDB `PutItem` with `attribute_not_exists(userId)`. If the put fails, the Lambda calls `AdminDeleteUser` to roll back, so either both records exist or neither does. Cognito emails a 6-digit code.                                                                                                                  |
| Confirm email     | SPA → Cognito `ConfirmSignUp` (6-digit code, entered within a 5-minute UI countdown) or `ResendConfirmationCode`.                                                                                                                                                                                                                                                                                       |
| Log in / out      | SPA → Cognito `InitiateAuth` (`USER_PASSWORD_AUTH`) → tokens kept in `sessionStorage`. Access tokens are refreshed (`REFRESH_TOKEN_AUTH`) shortly before they expire. Logout clears the session and calls `GlobalSignOut` to revoke the refresh token.                                                                                                                                                  |
| Change password   | SPA → Cognito `ChangePassword` with the user's access token, current password and new password.                                                                                                                                                                                                                                                                                                         |
| View/edit profile | SPA → `GET`/`PUT /profile` with `Authorization: Bearer <access token>`. API Gateway's JWT authorizer verifies the token first (signature, expiry, issuer, client id). The Lambda takes the user id only from the verified `sub` claim. The update is strict (`userId` and `email` in the body are rejected), conditional on the profile existing, and returns the saved item (`ReturnValues: ALL_NEW`). |

## Repository layout

```
.
├── .github/workflows/       CI (tests on pull requests) and Deploy (tests + deploy on main)
├── backend/                 Lambda code (TypeScript)
│   ├── src/handlers/        register, get-profile, update-profile (API Gateway ↔ service)
│   ├── src/services/        business rules: registration with rollback, profile read/update
│   ├── src/repositories/    DynamoDB access (ProfileRepository)
│   ├── src/identity/        Cognito access (CognitoIdentity)
│   ├── src/lib/             validation (Zod), errors, HTTP helpers, auth claims, logging
│   └── test/                unit/ (SDK mocked), integration/ (DynamoDB Local), support/
├── frontend/                React SPA
│   ├── src/pages/           Home, Register (+ confirm with OTP), Login, Profile, Change password, Not found
│   ├── src/auth/            Cognito client, session, AuthContext
│   ├── src/api/             API client
│   ├── src/components/      fields (text, password with show/hide, phone with country picker), alerts,
│   │                        cards, layout + mobile drawer, route guards
│   ├── src/content/         Home page content (about + sample articles)
│   ├── src/components/ui/   shadcn/ui primitives (generated by the shadcn CLI)
│   ├── src/theme/           light/dark/system theme provider and switcher
│   ├── src/index.css        Tailwind, the colour tokens for both themes, drawer animations
│   ├── public/theme-init.js applies the saved theme before React renders (no flash)
│   └── e2e/                 Playwright tests + in-memory Cognito/API fake
└── infra/                   CDK app
    ├── bin/app.ts           entry point
    ├── lib/portal-stack.ts  the app stack: wires the constructs, deploys the SPA and config.json
    ├── lib/ci-stack.ts      the CI stack: GitHub OIDC provider + deploy role (deployed once)
    ├── lib/constructs/      data (DynamoDB), auth (Cognito), api (Lambdas + HTTP API), hosting
    └── test/                template assertions for both stacks
```

npm workspaces: one `npm install` and one lockfile at the root.

## Prerequisites

| Tool                                       | Needed for                           | Notes                                                                              |
| ------------------------------------------ | ------------------------------------ | ---------------------------------------------------------------------------------- |
| Node.js 22.12+ (26 recommended) and npm    | everything                           | `.nvmrc` pins 26; with nvm run `nvm install`                                       |
| Docker (Docker Desktop, Colima, …)         | backend integration tests            | Runs DynamoDB Local via Testcontainers. Colima's socket is detected automatically. |
| AWS account + AWS CLI v2 with a profile    | deploy / destroy only                | Not needed for tests                                                               |
| CDK bootstrap in the target account/region | deploy only, once per account/region | `npx cdk bootstrap aws://<ACCOUNT_ID>/<REGION> --profile <profile>`                |

## Install

```bash
npm install
npx playwright install chromium   # once: the browser for the E2E tests
```

## Test

Every suite runs **offline, without AWS credentials**: AWS SDK calls are mocked, DynamoDB runs
locally in Docker, and Cognito and the API are mocked in the browser tests.

```bash
npm test                 # everything: unit → integration → E2E (Docker must be running)
```

| Command                                                       | What runs                                                                                   | Tools                                                 |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `npm run test:unit`                                           | backend unit (52), frontend component (64), CDK templates (22)                              | Vitest, aws-sdk-client-mock, RTL, MSW, CDK assertions |
| `npm run test:integration`                                    | backend handlers + repository against DynamoDB Local (13)                                   | Vitest, Testcontainers                                |
| `npm run test:e2e`                                            | production build in Chromium against a mocked Cognito and API, under the production CSP (7) | Playwright                                            |
| `npm run coverage`                                            | coverage, with an 80% line threshold on the backend service layer and frontend forms        | Vitest + v8                                           |
| `npm run lint` / `npm run typecheck` / `npm run format:check` | static checks                                                                               | ESLint, TypeScript, Prettier                          |

Current coverage: backend service layer (services, repository, Cognito adapter) 100% lines;
frontend pages, components and theme about 96% lines (the generated shadcn primitives in
`components/ui/` are excluded).

**Negative tests required by the task**

| Case                           | Where it is tested                                                                                                                                                                        |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Duplicate registration         | `registration-service.test.ts`, `cognito-identity.test.ts`, `integration/register.test.ts`, `RegisterPage.test.tsx`, E2E                                                                  |
| Wrong password                 | `LoginPage.test.tsx`, `ChangePasswordPage.test.tsx` (wrong current password), E2E                                                                                                         |
| Expired token                  | `ProfilePage.test.tsx` (API 401; refresh fails; refresh succeeds), `ChangePasswordPage.test.tsx`, E2E; the API itself returns 401 without verified claims (`integration/profile.test.ts`) |
| Editing someone else's profile | `integration/profile.test.ts` (`userId` in the body rejected, path and query ids ignored; the other user's record is unchanged), `profile-service.test.ts`, `handlers.test.ts`            |
| Partial registration state     | `registration-service.test.ts` (rollback, and rollback failure), `integration/register.test.ts` (a real DynamoDB failure triggers the rollback)                                           |

## User interface

- **Components:** [shadcn/ui](https://ui.shadcn.com) (Radix primitives + Tailwind CSS). Every
  screen is a shadcn `Card`. The navbar shows "Account Portal" with **Home**, plus **Log in** /
  **Register** as buttons when signed out, or **Profile**, **Change password** and **Log out**
  when signed in.
- **Forms:** React Hook Form + Zod with **live validation** (`mode: 'onChange'`): each field
  shows or clears its error as you type. Required fields are marked `*`, explained by a "Fields
  marked * are required" note, and announced as required to screen readers via
  `aria-required`. The password fields show a live checklist of the policy.
- **Registration order:** first name, last name, email, password, phone, each on its own line.
- **Passwords:** every password field (register, login, and all three on change password) has
  an eye button to show or hide the text. It is a real button with `aria-pressed` and a label
  that says what it will do ("Show password" / "Hide password").
- **Email confirmation:** shadcn's InputOTP, six one-digit boxes that accept digits only, with
  one-time-code autofill. A **5-minute countdown** runs from when the code was sent; when it
  reaches zero the boxes lock and the user must send a new code. This is enforced in the UI
  because Cognito's own code lifetime is a fixed 24 hours (see Limitations and next steps).
- **Home page** (`/`, public): an introduction to Kashif Ahmad with skills, and an "AI &
  technology" section of **sample articles** (labelled as sample content) and trending topics.
- **Navigation:** Home, Log in and Register (or Home, Profile, Change password and Log out) on
  desktop. On small screens a **burger button opens a side drawer** with the same links. The
  drawer is a native modal `<dialog>` that slides in from the right over a fading backdrop
  (CSS keyframes; disabled when the OS asks for reduced motion): focus starts on the close
  button and is trapped inside, Escape or the backdrop closes it, and focus returns to the burger
  button.
- **Phone:** an international phone input (`react-phone-number-input`, built on Google's
  libphonenumber) with a searchable shadcn country picker (flag + calling code). The number is
  validated against the selected country's numbering plan and sent in E.164
  (`+358401234567`).
- **Themes:** light, dark or system (follows the OS), chosen from the sun/moon menu in the
  navbar and remembered in `localStorage`. All colours are CSS variables (design tokens) in
  [`frontend/src/index.css`](frontend/src/index.css), defined once for light and once for dark,
  and used everywhere through Tailwind classes (`bg-primary`, `text-muted-foreground`,
  `border-destructive`, `text-success`, …). Changing the palette, for example the brand colour
  `--primary`, means editing one variable.
- **CSP-safe:** no inline scripts or styles, flag icons bundled as SVG, Radix menus used in
  non-modal mode, the drawer on a native `<dialog>`, input-otp's CSS shipped in our stylesheet
  instead of injected, and Zod in `jitless` mode. The E2E suite serves the production CSP and fails
  on any violation.

## Deploy

One command builds the SPA, bundles the Lambdas and deploys the whole stack (`TeqoPortal`):

```bash
AWS_PROFILE=<your-profile> npm run deploy
```

- The account and region come from the profile (the default region is `eu-west-1` if the
  profile has none).
- CDK shows the IAM and security-group changes and asks for confirmation the first time.
- The first deploy takes about 5–10 minutes, mostly creating the CloudFront distribution.
- When it finishes, the outputs are printed and saved to `infra/cdk-outputs.json`:

| Output              | Meaning                            |
| ------------------- | ---------------------------------- |
| `SiteUrl`           | the portal: open this in a browser |
| `ApiUrl`            | the HTTP API endpoint              |
| `UserPoolId`        | Cognito User Pool                  |
| `UserPoolClientId`  | the SPA's app client (no secret)   |
| `ProfilesTableName` | DynamoDB table                     |
| `Region`            | deployment region                  |

Other useful commands: `npm run synth` (generate the CloudFormation template without
deploying) and `AWS_PROFILE=<your-profile> npm run diff -w infra` (show what a deploy would
change). After the one-time CI setup below, every push to `main` deploys automatically.

**Cost:** with light use, everything stays within the AWS free tier or costs cents: on-demand
DynamoDB, Lambda, HTTP API, CloudFront, S3, and Cognito Lite (free up to 10,000 monthly active
users).

## Destroy

```bash
AWS_PROFILE=<your-profile> npm run destroy
```

This deletes the `TeqoPortal` stack and **all of its data**: the DynamoDB table (every profile),
the Cognito User Pool (every account), the site bucket and its files, CloudFront, the API, the
Lambdas and their log groups. Nothing in the template is retained; a CDK test enforces that.

What stays, by design or because CloudFormation does not own it:

- **One small log group** created by Lambda itself (not CloudFormation) the first time CDK's
  bucket-cleanup helper runs: `/aws/lambda/TeqoPortal-CustomS3AutoDeleteObjects…`. Remove it, and
  any other leftover `TeqoPortal` Lambda log groups, with:

  ```bash
  AWS_PROFILE=<your-profile> aws logs describe-log-groups --log-group-name-prefix /aws/lambda/TeqoPortal- \
    --query 'logGroups[].logGroupName' --output text | xargs -n1 -r \
    env AWS_PROFILE=<your-profile> aws logs delete-log-group --log-group-name
  ```

- **The CI stack** (`TeqoPortalCi`), if you set up CI/CD: remove it with `npm run ci:destroy`.
- **The CDK bootstrap stack** (`CDKToolkit`): shared by every CDK app in the account and region.

## CI/CD

GitHub Actions tests every change and deploys every push to `main` (including merged pull
requests). **No AWS keys are stored in GitHub**: each run gets temporary credentials through
OpenID Connect (OIDC).

| Workflow                                     | Runs on                                 | Does                                                                                     |
| -------------------------------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------- |
| [`ci.yml`](.github/workflows/ci.yml)         | pull requests, pushes to other branches | lint, format check, typecheck, `npm test` (all tests), coverage thresholds               |
| [`deploy.yml`](.github/workflows/deploy.yml) | pushes to `main`, or run by hand        | the same tests, then `cdk deploy TeqoPortal`, then a smoke test of the live site and API |
| [`test.yml`](.github/workflows/test.yml)     | called by both                          | the shared test job                                                                      |

```mermaid
sequenceDiagram
    participant GH as GitHub Actions (main)
    participant STS as AWS STS
    participant CDK as CDK bootstrap roles
    participant CFN as CloudFormation
    GH->>GH: tests pass
    GH->>STS: AssumeRoleWithWebIdentity (OIDC token: repo + branch)
    STS-->>GH: 1-hour credentials for the GitHub deploy role
    GH->>CDK: sts:AssumeRole (deploy / file-publishing roles)
    CDK->>CFN: update the TeqoPortal stack
```

**How access is limited**

- The `TeqoPortalCi` stack ([infra/lib/ci-stack.ts](infra/lib/ci-stack.ts)) creates the GitHub
  OIDC identity provider and a deploy role. The role's trust policy accepts only tokens whose
  subject is this repository's `main` branch
  (`repo:<owner>@<owner-id>/<repo>@<repo-id>:ref:refs/heads/main` with GitHub's immutable
  subjects, which also pin the IDs), so forks, other branches, pull requests and look-alike
  repositories cannot use it.
- The role's only permission is `sts:AssumeRole` on the CDK bootstrap roles
  (`cdk-hnb659fds-*`). It can deploy through CDK and do nothing else directly. Sessions last at
  most 1 hour.
- Actions are pinned to full commit SHAs. Deploys run one at a time (`concurrency`).

**One-time setup** (already done for the original repository)

```bash
AWS_PROFILE=<your-profile> npm run ci:diff     # review what will be created
AWS_PROFILE=<your-profile> npm run ci:deploy   # creates the OIDC provider + deploy role
gh variable set AWS_DEPLOY_ROLE_ARN --body "<DeployRoleArn output>"
```

For a fork or another repository, pass `-c githubRepository=<owner>/<repo>` to the `cdk`
commands (or change the defaults in `infra/bin/app.ts`). If the repository uses GitHub's
**immutable OIDC subjects** (which contain the owner and repository IDs), also pass
`-c githubSubjectPrefix=<prefix>`, taking the prefix from
`gh api repos/<owner>/<repo>/actions/oidc/customization/sub --jq .sub_claim_prefix`. Otherwise
AWS rejects the token with "Not authorized to perform sts:AssumeRoleWithWebIdentity". An AWS
account can have only one GitHub OIDC provider; if one already exists, remove it from the stack
and pass its ARN instead.
To remove CI access: `AWS_PROFILE=<your-profile> npm run ci:destroy`.

## Configuration and environment variables

No secrets or AWS keys are stored in the repository, the bundle or any config file.

**Deploy time** (your shell)

| Variable                  | Purpose                                                               |
| ------------------------- | --------------------------------------------------------------------- |
| `AWS_PROFILE`             | which AWS CLI profile (account and region) to deploy with             |
| `AWS_REGION` _(optional)_ | override the region; otherwise the profile's region, else `eu-west-1` |

**Lambda** (set by the CDK stack, not by hand)

| Variable              | Used by       | Value                                                       |
| --------------------- | ------------- | ----------------------------------------------------------- |
| `TABLE_NAME`          | all functions | profiles table                                              |
| `USER_POOL_ID`        | register      | for `AdminDeleteUser` during rollback                       |
| `USER_POOL_CLIENT_ID` | register      | for `SignUp`                                                |
| `NODE_OPTIONS`        | all functions | `--enable-source-maps`, so stack traces point at TypeScript |

Lambda functions get AWS credentials from their execution roles; nothing is configured by hand.

**Frontend runtime config** (`/config.json`, generated at deploy time)

```json
{
  "region": "eu-west-1",
  "apiUrl": "https://…",
  "userPoolId": "eu-west-1_…",
  "userPoolClientId": "…"
}
```

These values are public identifiers, not secrets. They are written to the site bucket by the
stack and never committed, so the same build works in any account or region.

## Trying each feature

Open the `SiteUrl` output in a browser.

1. **Home:** the landing page introduces Kashif Ahmad and shows sample AI and technology content.
   Try the burger menu on a narrow window and the theme switcher (sun/moon icon).
2. **Register:** go to **Register** and fill in your first name, last name, email and a password
   (at least 8 characters with upper and lower case letters, a number and a symbol; the checklist
   ticks off each rule and the eye button shows what you typed). Optionally add a phone number:
   pick the country in the picker (Finland is preselected), then type the number.
   - Try an invalid email or a weak password: each field shows its own error as you type.
   - Register the same email twice: the second attempt shows "An account with this email
     already exists" on the email field.
3. **Confirm email:** Cognito emails a 6-digit code. Enter it in the six boxes within 5 minutes
   (the countdown shows the time left), or use **Send a new code**. A wrong code is rejected with
   a clear message, and an expired one locks the boxes until you send a new code. Check your spam
   folder too; Cognito's default sender is limited to 50 emails a day, which is enough for a demo.
4. **Log in:** after confirmation you land on **Log in** with your email filled in. A wrong
   password shows "Incorrect email or password." Logging in before confirming offers a link back
   to the code step.
5. **View and edit your profile:** **Profile** shows your details, with the email read-only.
   Change your name or phone and press **Save changes**; the saved profile is shown again.
   Clearing the phone number removes it.
6. **Change password:** enter your current password and the new one twice. The new password must
   meet the policy and differ from the current one; a wrong current password is rejected. Log out
   and back in with the new password to check.
7. **Log out:** the session is cleared and the refresh token revoked. Opening `/profile` now
   redirects to **Log in**.

To see the authorizer working, call the API without a token:

```bash
curl -i "$(jq -r .TeqoPortal.ApiUrl infra/cdk-outputs.json)/profile"   # 401 Unauthorized
```

## Local development

Run the SPA locally against a deployed backend:

```bash
AWS_PROFILE=<your-profile> npm run deploy   # once
npm run config:local                         # writes frontend/config.local.json from the outputs
npm run dev                                  # http://localhost:5173
```

The API allows CORS from `http://localhost:5173` for this purpose.

## Security

- **No passwords or tokens in DynamoDB:** the profile item holds only `userId`, `email`,
  `firstName`, `lastName`, `phone`, `createdAt` and `updatedAt`. A unit test checks this.
- **No long-lived AWS keys** in the repo, the bundle or CI. Lambdas use execution roles, CI uses
  GitHub OIDC with a 1-hour, deploy-only role, and the frontend needs no AWS credentials at all.
- **App client without a secret**, `preventUserExistenceErrors` on, token revocation on, access
  and ID tokens valid for 1 hour, refresh tokens for 7 days.
- **Least-privilege IAM per function**, pinned by CDK tests.
- **Private S3 bucket** (Origin Access Control), HTTPS only, HSTS, CSP (`connect-src` limited to
  the API and Cognito), `X-Frame-Options: DENY`, no MIME sniffing.
- **API throttling:** 10 requests per second, burst 20.
- **Errors:** unexpected errors return a generic 500, and details only go to CloudWatch Logs.
  Logs never include passwords, tokens or request bodies.

## Design choices

The main choices and why:

| Choice                                                         | Why                                                                                                                |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Registration in a Lambda with compensation                     | Cognito and DynamoDB share no transaction; `AdminDeleteUser` rolls back a sign-up whose profile write failed       |
| User id only from verified JWT claims; strict update schema    | makes editing another user's profile impossible by construction                                                    |
| HTTP API + JWT authorizer                                      | cheaper and simpler than REST API; invalid or expired tokens never reach a Lambda                                  |
| Login, confirmation and password change straight to Cognito    | passwords never pass through our code; no AWS credentials in the browser                                           |
| `USER_PASSWORD_AUTH` over SRP                                  | simple and fully testable; the password goes only to Cognito over TLS. SRP is a small, isolated change if required |
| Handler → service → repository / identity layers               | business rules testable with mocked SDKs; adapters testable against DynamoDB Local                                 |
| Profile fields in DynamoDB only; email and password in Cognito | one source of truth per field                                                                                      |
| Runtime `config.json` from CDK                                 | one build for any account or region; nothing hardcoded                                                             |
| One Lambda per route, least privilege                          | smallest possible blast radius                                                                                     |
| sessionStorage + refresh before expiry; CSP                    | survives reloads, ends with the tab; the CSP limits XSS impact                                                     |
| `RemovalPolicy.DESTROY`                                        | one-command teardown for a demo (would be `RETAIN` + PITR in production)                                           |
| shadcn/ui + Tailwind tokens, light/dark/system themes          | accessible primitives, one place to change every colour                                                            |
| Strict CSP kept; CSP-safe component choices                    | the main defence for tokens in sessionStorage; E2E fails on any CSP violation                                      |
| 5-minute code expiry in the UI                                 | Cognito's 24-hour code lifetime is fixed; server-side expiry would need our own codes via SES                      |
| GitHub Actions + OIDC                                          | no AWS keys in CI; the role only works for this repo's `main` and can only deploy through CDK                      |

## Limitations and next steps

- **Email delivery:** Cognito's built-in sender (50 emails a day). Production would use Amazon
  SES with a verified domain, which would also allow server-enforced 5-minute codes (our own
  codes, stored hashed with an expiry and confirmed through the API).
- **Custom domain:** the site uses the `*.cloudfront.net` URL. A Route 53 domain and an ACM
  certificate would be added in production.
- **CI/CD:** in place (see [CI/CD](#cicd)). Next: a staging stage that deploys first, a manual
  approval for production (GitHub environment protection), and post-deploy E2E against the real
  stack with a dedicated test user.
- **Roles:** add Cognito groups (for example `admin`), which appear in the token as
  `cognito:groups`. Check them in the authorizer (scopes) or the service layer, and add admin
  routes such as `GET /users`.
- **Multi-tenant:** add a `tenantId` (a custom Cognito attribute or group, copied into the
  token). Use a partition key such as `TENANT#<id>` with sort key `USER#<sub>`, and IAM
  `dynamodb:LeadingKeys` conditions or per-tenant checks in the service layer, so a tenant can
  only reach its own items.
- **Observability:** structured JSON logs are in place. Next would be CloudWatch alarms on
  5xx responses and on "rollback failed", and AWS X-Ray tracing.
- **Hardening:** AWS WAF (rate-based rules, bot control) on CloudFront and the API, MFA in
  Cognito, and point-in-time recovery on the table.
