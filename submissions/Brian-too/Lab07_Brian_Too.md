# Lab 7 — Architecture Refactoring Sprint

Brian Too · Flyerrr

### Moving event reads behind one interface

Home, Explore, Saved and Event Detail all need the same catalog. If each page refreshes on its own schedule, publishing an event can leave the next screen showing old data. Brian moved these reads behind shared query hooks and an asynchronous repository. Publishing now invalidates the event queries. The page can show a loading state, retry a failed read or render the refreshed catalog. [Refactor and verification](https://github.com/oanyamele/flyerrr/pull/47)

```mermaid
flowchart LR
  View[Home / Explore / Saved] --> Query[useEvents]
  Query --> Repo[Event repository]
  Repo --> Store[Configured data adapter]
  Publish[Successful publish] --> Refresh[Invalidate event queries]
  Refresh --> Query
```

The original refactor used browser storage. The later API change demonstrates the value of the boundary: PostgreSQL can provide events for multiple accounts while the pages keep the query interface. Refetching inactive lists improves freshness but can add requests. [Follow-up implementation](https://github.com/oanyamele/flyerrr/pull/56) · [Query and invalidation code](https://github.com/oanyamele/flyerrr/blob/0eeaba6079d8d9d0003b2a0060c76702b6974754/src/hooks/useEvents.ts)

## Why the seam belongs at the query boundary

Before PR 47, Home read the catalog in its state initializer and read it again in an effect keyed to navigation. Explore filtered a separate array of seed events. An officer could publish successfully and still receive no results for the event’s exact title. Fixing the search predicate would have left those two sources of truth intact.

The new path separates three decisions. The page decides which state to render. The query hook decides when a result is stale and which subscribers should refresh. The repository decides how to retrieve records and surface read failures. The later bookmark implementation scopes query keys by the authenticated user. That change matters because two accounts can see the same event with different saved states. [Before](https://github.com/oanyamele/flyerrr/blob/75a818c946c11d3d8ac9ecc0aa8aed986958b3e8/src/pages/Explore.tsx) · [Merged refactor](https://github.com/oanyamele/flyerrr/pull/47)

## Failure behavior and regression checks

| Boundary | What can go wrong | Observable check |
| --- | --- | --- |
| Publish → catalog | A successful write leaves an old list in the cache | The hook test checks that a title initially absent becomes the first result after publication. |
| Storage → repository | Malformed persisted data silently becomes an empty feed | A test seeds invalid JSON, waits for the error state and checks that the original value survives. |
| Session → cache | The next student sees the previous student’s saves | The Chrome test switches users in the same browser and checks the second Saved list. |

All three cases passed in the December verification against the bookmark merge. The refactor still pays for validating and parsing the offline database on a cold mount. Lab 12 measures that cost explicitly. [Query tests](https://github.com/oanyamele/flyerrr/blob/0eeaba6/src/hooks/useEvents.test.tsx) · [Browser scenarios](https://github.com/oanyamele/flyerrr/blob/0eeaba6/e2e/bookmarks/bookmarks.spec.ts)
