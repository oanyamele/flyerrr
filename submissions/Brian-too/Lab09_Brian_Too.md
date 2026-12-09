# Lab 9 — Testing AI-Generated Code

Brian Too · Flyerrr

The risky assumption in a generated persistence flow is that a filled bookmark icon proves a successful save. The verification needs an independent observation after a reload, a failed request or a change of account.

| Case | Observable result |
| --- | --- |
| Student saves an officer-published event | It appears in Saved after reload. |
| A second student opens Saved | The first student’s bookmark is absent. |
| A save request fails | An error appears, the button remains unpressed and retry succeeds. |

Brian’s PR reports 18 frontend tests, two PostgreSQL API integration tests and two Chromium browser tests. The browser cases exercise several assertions each. The PR’s verify and dependency-audit checks passed. These are historical results for this change. [Browser assertions](https://github.com/oanyamele/flyerrr/blob/0eeaba6079d8d9d0003b2a0060c76702b6974754/e2e/bookmarks/bookmarks.spec.ts) · [API tests](https://github.com/oanyamele/flyerrr/blob/0eeaba6079d8d9d0003b2a0060c76702b6974754/server/api.test.ts) · [Verification record](https://github.com/oanyamele/flyerrr/pull/56)

## Measured coverage at the bookmark merge

At commit `0eeaba6`, a fresh Vitest 3.2.4 run passed 18 tests in five files. V8 instrumentation was restricted to the two modules below. The API integration suite separately passed both PostgreSQL tests, and Chrome passed both end-to-end scenarios. Browser activity is outside these Vitest coverage percentages.

| Module | Statements | Branches | Functions | Lines |
| --- | ---: | ---: | ---: | ---: |
| Offline bookmark adapter | 92.30% | 89.65% | 100% | 92.30% |
| Event query hooks | 80.00% | 100% | 80.00% | 80.00% |
| Combined measured scope | 85.71% | 90.90% | 87.50% | 85.71% |

The uncovered bookmark lines reject valid JSON with the wrong shape. An invalid JSON string throws earlier during parsing, so the existing corrupt-storage case cannot exercise that guard. A specific follow-up fixture is an object whose user maps to an array containing a number. The missing query-hook lines implement the individual event read. A useful test would request a known ID and a missing ID through that hook and assert the returned record or empty result.

## What a passing assertion means

The offline adapter test saves the same event twice and checks that the account has exactly one result. The browser test adds a stronger observation: a second account opens Saved and sees an empty list. A separate test makes a bookmark write fail, checks the error and unpressed button, restores the endpoint and retries successfully. An assertion that only counted clicks would pass even if every write failed.

**Reproduction.** Check out the merge, install its frozen dependencies, add the matching coverage provider in a temporary checkout and run `bunx vitest run --coverage --coverage.include=src/data/bookmarks.ts --coverage.include=src/hooks/useEvents.ts`. The recorded CI run and operating guide document the isolated database configuration. [CI run](https://github.com/oanyamele/flyerrr/actions/runs/44410689518) · [API and browser setup](https://github.com/oanyamele/flyerrr/blob/0eeaba6/docs/bookmarks-backend.md)
