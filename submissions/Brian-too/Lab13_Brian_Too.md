# Lab 13 — Final Release Preparation

Brian Too · Flyerrr

### Release candidate for shared bookmarks

Students can save and remove published events, revisit them after reload and keep their list private across account switches. Officers can publish events that other accounts can discover. The backend guide documents how to start PostgreSQL and the API, provision an officer and select the correct data adapter. [Release scope](https://github.com/oanyamele/flyerrr/pull/56) · [Setup and operating guide](https://github.com/oanyamele/flyerrr/blob/0eeaba6079d8d9d0003b2a0060c76702b6974754/docs/bookmarks-backend.md)

**Verification sequence.** Install the frozen dependencies and start the local database using the guide. Run type checking, lint, frontend tests, API tests, browser tests and the production build. Use separate officer and student accounts for the walkthrough. Exercise a failed save before sign-off so the recovery path receives the same attention as publication.

## Candidate verification record

The reproducible candidate for Brian’s feature is merge `0eeaba6`. On December 9 the app, Node and server TypeScript configurations passed, all 18 frontend tests passed, both PostgreSQL API tests passed, both Chrome scenarios passed and Vite produced the production bundle. The instrumented browser run captured six screenshots at the original assertions. The main JavaScript asset measured 658.44 kB minified and 200.51 kB gzip. The build retained its 500 kB chunk warning. [Original CI run](https://github.com/oanyamele/flyerrr/actions/runs/44410689518)

### Release notes for students and officers

- Officers can publish an event that another signed-in account can discover in Explore. After publication, enter a distinctive word from the title to locate the event.
- Students can select Save on the event, open Saved and reload the page. To remove it, use Unsave and verify that it leaves the list.
- If a save fails, the button stays in its prior state and the page offers feedback. Retry after connectivity returns. On a shared device, sign out before switching users.

### Operational handoff

Run database migrations against the intended database before the smoke test. Confirm the health endpoint, then use separate synthetic officer and student sessions. Check publication, search, save, reload, unsave and account switching. If writes fail, stop the rollout, retain server diagnostics without credential values and leave stored bookmarks intact. Revert the application to a known compatible build only after checking that it can read the current schema.

The team later recorded its staging verification in issue 14 and documented its Render and PostgreSQL setup. That is team evidence for a later revision. The checks above reproduce Brian’s merge locally. A production release approval and release tag remain separate decisions. [Team staging record](https://github.com/oanyamele/flyerrr/issues/14) · [Deployment guide](https://github.com/oanyamele/flyerrr/blob/f1e93de/docs/deploy-staging.md)
