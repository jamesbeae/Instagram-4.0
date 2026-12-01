# Workbook QA — 2026-12-01

Local QA fixes based on dev `612b69e` (includes split recommendation service).
This is a partial acceptance report: BLOCKED includes incomplete browser execution,
missing environments/providers, and obsolete acceptance criteria. It is not a claim
that all workbook scenarios have been executed end to end.

| Workbook | PASS | FAIL after fixes | BLOCKED | Total |
| --- | ---: | ---: | ---: | ---: |
| System_Test | 87 | 0 | 19 | 106 |
| Unit_Test | 60 | 0 | 5 | 65 |
| UI_Test | 6 | 0 | 27 | 33 |
| Security_Test | 27 | 0 | 2 | 29 |

Results and limitations were written into the original workbooks and read back.
Original steps and expected outcomes were preserved. A PASS may cite an API or
component test where appropriate; browser-only cases without complete browser
evidence remain BLOCKED. Counts are workbook rows, not automated assertions.

## Fixes

- QA-001: `updateProfile` now filters allowed fields at the service boundary.
  HTTP Joi already rejected role/status injection; direct service calls did not.
- QA-002: the owner confirmed that messaging requires mutual following.
  Recipient lookup, typing and sending now enforce it, including retries after
  an unfollow. Existing conversation history remains available to participants.
- QA-003: logout now atomically increments tokenVersion, clears refresh state,
  and disconnects sockets. Disabled accounts cannot refresh their sessions.
- QA-004: the first For you page falls back to Latest on an unavailable or empty
  recommendation source. Mid-feed failures retain their snapshot and retry;
  fallback pagination continues on Latest. Both-source failure shows an error.

## Execution

- Disposable PostgreSQL 16 databases only; local mail sink; Cloudinary credentials
  cleared; no production data or mail used. Each API suite drops its own database.
- Node 22.23.5 Docker, backend API plus workbook tests: 115 PASS, 0 FAIL, 5 SKIP.
- Unit workbook: 60 PASS and 5 explicitly skipped cases. Three reference the
  removed heuristic rank function; another describes validation owned by the
  HTTP route; the socket event unit is covered by real Socket.IO integration.
- Frontend: 57 component tests PASS and production build PASS.
- Actual E5/ALS integration also ran; see model evidence.
- Chrome and Edge local browser sessions exercised authentication, profile,
  interactions and selected Admin/Creator screens. Viewport checks included
  profile at 390x844 and groups at 768x1024, not a complete device matrix.

To run the added suites: set TEST_DATABASE_URL to a disposable PostgreSQL server
with CREATE DATABASE permission and configure test-only ACCESS_TOKEN_CODE and
REFRESH_TOKEN_CODE; install frontend/backend dependencies, then run
`npm run test:workbook` in Source_Code/backend. It creates/drops dedicated DBs.
The existing `npm test` and frontend build/tests remain separate required checks.

## Remaining work

Browser file upload is blocked by the extension's file URL access setting.
Firefox, real Safari/iOS/Android touch, full focus/zoom matrix, production-like
HTTPS cookie verification, provider timeout scenarios and several complete UI
flows have not been accepted. Script-like bio was verified as escaped browser
text, but caption/comment/notification rendering still requires browser coverage.
The workbook recommendation score/decay cases need alignment with E5 + ALS.

Live health observed at 2026-12-01 15:58 UTC: status ok, database connected,
recommendation external_not_configured. These QA fixes were not live at that check.
Do not interpret local PASS as live acceptance or a model service deployment.
