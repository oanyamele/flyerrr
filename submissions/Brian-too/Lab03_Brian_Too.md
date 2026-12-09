# Lab 3 — AI-Assisted Refactoring with Cursor

Brian Too · Flyerrr

Login, the feed and event creation each depended directly on browser storage. Moving the account and event rules behind repository interfaces made it possible to exercise those same rules against an in-memory adapter. One review correction mattered for behavior as well as architecture: memoizing the repository bundle kept renders from triggering unnecessary feed refreshes.

The original PDF, screenshots and validation record are available together. The PR records 12 passing tests and a manual sign-in, publish and reload check. [Original report](Lab03_Brian_Too.pdf) · [Pull request and screenshots](https://github.com/oanyamele/flyerrr/pull/42)

## What changed during review

The repository extraction moved decisions as well as data access. The account repository normalizes email and enforces the existing role check. The event repository preserves the insertion order and default capacity. The storage port lets both repositories run against an in-memory database for tests and browser storage in the prototype. A page can request a use case through the provider without knowing where records live.

Cursor generated the contracts, adapters, provider and page edits. The review caught three defects a successful build alone could miss. Recreating the provider bundle on each render would retrigger feed effects. Reading the clock twice could give the persisted user and the returned user different sign-in times. Returning early before the detail page’s effects could change hook order when an event was missing. The PR records the correction for each. [Implementation and review record](https://github.com/oanyamele/flyerrr/pull/42)

## Acceptance evidence

| Scenario | Evidence and outcome |
| --- | --- |
| Wrong password or wrong role | The sign-in flow rejects access. The manual check preserved the existing error message. |
| Test without browser persistence | The in-memory adapter exercises the same account and event rules without writing the browser database. |
| Officer publishes and reloads | Lab Showcase appears at the top of the feed and persists across a reload. |

![Officer-published event displayed in the feed](evidence/lab3-published-event.png)
