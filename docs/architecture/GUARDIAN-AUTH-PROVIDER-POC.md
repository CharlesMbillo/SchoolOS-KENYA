# SchoolOS Guardian Authentication Provider PoC

**Status:** implementation harness and test plan; provider decision remains OPEN.  
**Branch:** `feat/guardian-auth-provider-poc`  
**Related tracker:** GH blocker #13 (Identity/OIDC/guardian verification). This is not ADR D-2.

## 1. Objective

Compare two real authentication journeys without changing SchoolOS's authority over internal users, tenant membership, roles, guardian-to-learner relationships or authorization:

- **Profile A — Microsoft Entra External ID:** email OTP/email-based sign-in, with SMS as an additional verification factor where supported and enabled for the tenant.
- **Profile B — Auth0 Passwordless SMS:** phone-number-first SMS OTP using an Auth0 Passwordless SMS connection, federated into SchoolOS through OIDC Authorization Code + PKCE.

The Auth0 profile is a candidate for the phone-first journey, not an assertion that Kenyan SMS delivery, sender identity, route quality, price or regulatory requirements have passed. Verify the current Auth0 connection/Universal Login configuration and SMS provider requirements in the target tenant before live testing.

## 2. Existing SchoolOS OIDC integration

The repository already contains a generic OIDC Authorization Code + PKCE adapter at `server/security/oidc-adapter.ts`. It:
- discovers the issuer and JWKS;
- creates state, nonce and PKCE S256 values;
- signs the transaction cookie;
- exchanges the authorization code;
- validates ID-token signature, issuer, audience, expiry, nonce and subject;
- resolves the resulting `(issuer, subject)` against an active SchoolOS tenant membership.

This PoC adds an optional `OIDC_CONNECTION` authorization parameter. It is intended for provider-specific connections such as Auth0's `sms`. Entra should leave it unset. The connection value is validated against a conservative identifier allowlist.

**Important existing gap:** current membership resolution expects a provisioned OIDC membership and selects one active membership. Do not treat it as a complete guardian multi-school membership selector. A production guardian flow must resolve an identity to an internal user, then present/select only authorized tenant memberships, and enforce guardian-learner relationships per tenant.

## 3. Environment profiles

Keep provider secrets in local environment variables or the deployment secret manager. Never commit credentials.

### Profile A — Entra External ID email-first

Configure a customer tenant, an application registration, the web redirect URI:

`https://<schoolos-host>/api/v1/auth/oidc/callback`

Set:

```dotenv
NODE_ENV=development
ENABLE_DEMO_AUTH=false
SESSION_SECRET=<random-secret-at-least-32-characters>
DATABASE_URL=<non-production-postgres-connection>
OIDC_ISSUER_URL=<exact-issuer-from-discovery-document>
OIDC_CLIENT_ID=<application-client-id>
OIDC_CLIENT_SECRET=<server-side-client-secret>
OIDC_REDIRECT_URI=https://<schoolos-host>/api/v1/auth/oidc/callback
OIDC_SCOPES="openid profile email"
OIDC_CONNECTION=
```

Use the exact issuer value published by the tenant's OpenID Connect discovery document. Do not guess the tenant issuer URL. Configure email OTP as the primary journey. If testing SMS as MFA, enable the relevant method and confirm Kenya region availability and delivery separately. This profile is not phone-only sign-in.

### Profile B — Auth0 Passwordless SMS

Configure an Auth0 tenant and a Passwordless SMS connection, configure its SMS delivery provider and sender, enable the connection for the application, and confirm Universal Login supports the intended phone-first prompt in the selected tenant/configuration.

Set:

```dotenv
NODE_ENV=development
ENABLE_DEMO_AUTH=false
SESSION_SECRET=<random-secret-at-least-32-characters>
DATABASE_URL=<non-production-postgres-connection>
OIDC_ISSUER_URL=https://<auth0-domain>/
OIDC_CLIENT_ID=<auth0-application-client-id>
OIDC_CLIENT_SECRET=<auth0-application-client-secret>
OIDC_REDIRECT_URI=https://<schoolos-host>/api/v1/auth/oidc/callback
OIDC_SCOPES="openid profile email"
OIDC_CONNECTION=sms
```

The Auth0 domain and issuer must match the issuer in its discovery document exactly after trailing-slash normalization. The `sms` connection is provider configuration, not an SMS gateway implemented by SchoolOS. Confirm the selected Auth0 flow is compatible with Authorization Code + PKCE and the application's callback. Do not put Twilio credentials or Auth0 management credentials in browser code.

## 4. Kenyan phone normalization

`server/security/kenyan-phone.ts` normalizes common Kenyan mobile inputs to E.164:
- `0712 345 678` → `+254712345678`
- `0112 345 678` → `+254112345678`
- `+254 712 345 678` → `+254712345678`

This is syntax validation only. It does not validate subscriber ownership, network reachability, number allocation, roaming or SMS delivery. Always let the identity provider perform its own phone validation and OTP challenge. Do not use a normalized phone number as a stable identity key.

## 5. Acceptance test protocol

Run both profiles against the same synthetic test accounts and controlled consenting testers. Use a balanced sample across intended Kenyan mobile networks and handset types. Record timestamps, delivery outcomes, error codes, retries and cost; do not record OTP values, full phone numbers, learner details or message contents in application logs.

| ID | Acceptance test | Entra email + SMS | Auth0 phone-first SMS |
|---|---|---|---|
| A01 | Email-less guardian can start sign-in using only Kenyan mobile number | Expected fail for native first factor | Must pass |
| A02 | Email OTP sign-in | Must pass | Not required for phone-first profile |
| A03 | SMS additional verification where enabled | Must pass if configured | SMS OTP is primary challenge |
| A04 | Delivery to tested Kenyan mobile networks | Measure; confirm region enablement | Measure actual configured SMS route |
| A05 | Correct OTP accepted; incorrect OTP rejected | Must pass | Must pass |
| A06 | OTP expiry, resend cooldown and retry limits | Must pass | Must pass |
| A07 | Rate limits / OTP bombing resistance | Must pass | Must pass |
| A08 | Duplicate requests and delayed SMS | No duplicate sessions; usable recovery | No duplicate sessions; usable recovery |
| A09 | Lost/replaced SIM recovery | Documented, supportable process | Documented, supportable process |
| A10 | OIDC issuer/audience/signature/expiry/nonce checks | Must pass | Must pass |
| A11 | Unknown subject has no SchoolOS access | Must pass | Must pass |
| A12 | Cross-tenant and unlinked learner access denied | Must pass | Must pass |
| A13 | Revoked guardian relationship blocks access | Must pass | Must pass |
| A14 | Cost per successful authentication | Measure | Measure |
| A15 | Production support, data processing and regional/legal review | Evidence required | Evidence required |

### Evidence to capture

For each profile, capture:
- configuration export/screenshots with secrets redacted;
- exact issuer and discovery metadata;
- test case ID, timestamp, masked destination, network/operator as volunteered, handset class;
- send/receive latency and delivery result;
- challenge result, resend count, lockout behaviour;
- provider error category and cost evidence;
- SchoolOS audit correlation ID and authorization outcome;
- known limitations and unresolved vendor/support questions.

Never store OTPs, full phone numbers in logs, or learner PII in the provider-comparison evidence pack.

## 6. Decision rule

A provider is **not eligible** if any critical condition fails:
1. guardian phone-only first-factor journey works end-to-end (mandatory for guardian CIAM);
2. production-grade OIDC flow works and tokens are validated;
3. Kenyan SMS delivery and sender requirements are demonstrated on target networks;
4. rate limiting, abuse prevention, expiry and recovery are acceptable;
5. SchoolOS tenant and guardian-learner authorization tests all pass;
6. legal/privacy, vendor terms, data-processing and operational support review are approved.

If Entra passes email/MFA tests but fails A01, it may still be retained for staff/email-enabled users, but it cannot be the sole guardian identity provider. If Auth0 passes the phone-first technical tests, it becomes the leading guardian CIAM candidate only after cost, delivery, support and privacy review. If neither passes, keep the provider decision OPEN and evaluate another phone-first CIAM provider; do not create a custom OTP authentication system as a shortcut.

## 7. Current decision status

**No production identity provider is selected by this PoC code.** The repository change provides a configurable OIDC connection parameter and Kenyan number syntax helper. Automated unit tests do not prove live SMS delivery, provider configuration, production security, cost, or guardian authority. Those remain explicit pilot gates.

## 8. Run tests

```powershell
npm test
npm run typecheck
npm run build
```

The repository test script includes `server/security/*.test.ts`, so the Kenyan phone normalization tests and OIDC connection tests are included.


## 9. Provider documentation checked

Use the current documentation for the tenant and authentication approach actually selected; provider capabilities can vary by integration:

- Microsoft Entra External ID identity providers and local email OTP: https://learn.microsoft.com/en-us/entra/external-id/customers/concept-authentication-methods-customers
- Microsoft Entra External ID SMS as an MFA method (not a first factor): https://learn.microsoft.com/en-us/entra/external-id/customers/how-to-multifactor-authentication-customers
- Auth0 Universal Login and the optional `connection` authorize parameter: https://dev.auth0.com/docs/authenticate/login/auth0-universal-login
- Auth0 Passwordless SMS start API and required `connection: sms` / `phone_number` fields: https://auth0.com/docs/api/authentication#passwordless
- Auth0 New Universal Login passwordless identifier-first notes: https://support.auth0.com/center/s/article/Passwordless-login-Not-Triggered-using-the-New-Universal-Login-with-Identifier-First-Profile

**Do not confuse Microsoft Entra workforce SMS sign-in with Entra External ID customer authentication.** The workforce SMS first-factor feature is a different product surface and Microsoft's current documentation says Microsoft-provided SMS/voice authentication is retiring on 1 February 2027: https://learn.microsoft.com/en-us/entra/identity/authentication/howto-authentication-sms-signin
