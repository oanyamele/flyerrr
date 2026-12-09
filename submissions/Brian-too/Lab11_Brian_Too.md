# Lab 11 — Multi-Agent Workflow Design

Brian Too · Flyerrr

### Proposed workflow for changing bookmark behavior

| Role | Input | Handoff |
| --- | --- | --- |
| Planner | Student story and current save flow | Define reload persistence, account isolation and retry acceptance cases. |
| Implementer | Acceptance cases and repository contract | Change the adapter and UI. Describe which writes can fail. |
| Tester | Acceptance cases and a clean database | Run two independent accounts through publish, save, reload, switch and failed-save recovery. Attach assertions and failures. |
| Reviewer | Patch, test output and API contract | Trace identity from the session to the database operation. Check that UI state follows the confirmed write. |

The tester can prepare fixtures while the implementer changes the adapter. Both use the planner’s acceptance cases. If the retry case fails, the tester returns the smallest failing scenario to the implementer. A human reviewer resolves disagreements about intended behavior and signs off before merge.

This is a proposed division of work for a real feature. PR 56 supplies the feature and acceptance examples. A transcript or run log would be needed to document an actual multi-agent execution. [Feature and test evidence](https://github.com/oanyamele/flyerrr/pull/56)

## Handoffs and decision rights

```mermaid
flowchart TD
 P[Planner writes acceptance cases] --> H[Human approves scope]
 H --> I[Implementer changes repository and UI]
 H --> T[Tester prepares fixtures and expected outcomes]
 I --> V[Tester runs acceptance cases]
 T --> V
 V -->|failure with reproduction| I
 V -->|passing evidence| R[Reviewer traces authorization and cache keys]
 R -->|changes requested| I
 R --> A[Human reviews diff and decides whether to merge]
```

### Worked example and review packet

The user story is “save an event and find it later.” The planner adds a second account and a reload to make “later” testable. The implementer provides the idempotent bookmark write, selected-state update and user-scoped query. The tester prepares synthetic officer and student accounts in a disposable schema. The reviewer receives the commit ID, changed paths, an assertion for each acceptance case and the command that produced the result.

A passing single-account demo leaves account isolation undecided. The reviewer can ask for a second student session before accepting the change. A failed database write creates a different decision: allow retry, keep the previous state, and report the error to the student. The two failure modes belong in separate test cases because one concerns privacy and the other concerns the integrity of feedback.

### When agents disagree

If the implementer says the visual state is correct and the tester finds the event missing after reload, preserve the test fixture and return the reproduction to the implementer. A passing screenshot cannot overrule an unsuccessful write. A human decides whether a change in behavior is a bug or a product decision. Agents receive synthetic accounts and a disposable database for this workflow. Production credentials and release permissions stay with the operator.

This design can be evaluated against the two working Chrome scenarios and the resulting screenshots. The diagram describes proposed responsibilities and does not attribute an unrecorded agent run to the team.
