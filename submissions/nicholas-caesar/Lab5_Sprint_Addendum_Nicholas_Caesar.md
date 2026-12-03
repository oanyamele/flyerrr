# Lab 5: Sprint Execution, individual addendum (December 2, 2026)

**Course:** CSCI-492-01 Senior Project II · **Project:** Flyerrr (`oanyamele/flyerrr`)
**Author:** Nicholas Caesar · **Date written:** December 2, 2026

> **What this is:** the team's Lab 5 Sprint Summary (`SPRINT_SUMMARY_LAB5.pdf`) is a snapshot
> from November 1, 2026. At that point my assigned issues were 0 done, 2 in progress and 5 in
> backlog. This addendum records, **as of December 2**, the pull request for each of my backlog
> items and the board as it stands today. It is dated honestly and does not replace the team's report.

---

## 1. My backlog items and their pull requests

All are merged into `main`, and `main`'s CI passed after each merge.

| Backlog item | Issue | Pull request(s) | Merged (UTC, from GitHub) |
|---|---|---|---|
| F4.3: Add `.nvmrc`, engines field and a real README | [#8](https://github.com/oanyamele/flyerrr/issues/8) | [PR 57](https://github.com/oanyamele/flyerrr/pull/57) | Dec 1 |
| F5.2: Remove dead code | [#12](https://github.com/oanyamele/flyerrr/issues/12) | [PR 54](https://github.com/oanyamele/flyerrr/pull/54) | Dec 1 |
| F1.5: Move authentication server-side with hashed passwords | [#16](https://github.com/oanyamele/flyerrr/issues/16) | [PR 39](https://github.com/oanyamele/flyerrr/pull/39) (plan), [PR 58](https://github.com/oanyamele/flyerrr/pull/58) | Dec 1, Dec 2 |
| F2.3: Rewire Reports, History, Rewards and Resume Builder to live data | [#20](https://github.com/oanyamele/flyerrr/issues/20) | [PR 82](https://github.com/oanyamele/flyerrr/pull/82), [PR 60](https://github.com/oanyamele/flyerrr/pull/60) | Dec 1, Dec 2 |
| F3.4: End-to-end test, login through check-in through points | [#24](https://github.com/oanyamele/flyerrr/issues/24) | [PR 61](https://github.com/oanyamele/flyerrr/pull/61) | Dec 1 |
| F5.4: Unify storage key naming and add versioning | [#28](https://github.com/oanyamele/flyerrr/issues/28) | [PR 55](https://github.com/oanyamele/flyerrr/pull/55) | Dec 2 |
| F6.1: Empty, loading and error states on every screen | [#30](https://github.com/oanyamele/flyerrr/issues/30) | [PR 46](https://github.com/oanyamele/flyerrr/pull/46) | Dec 2 |
| F6.3: Replace the simulated NFC button | [#32](https://github.com/oanyamele/flyerrr/issues/32) | [PR 59](https://github.com/oanyamele/flyerrr/pull/59), [PR 81](https://github.com/oanyamele/flyerrr/pull/81) | Dec 1 |

Supporting fixes found while integrating: [PR 83](https://github.com/oanyamele/flyerrr/pull/83)
(fixed `main` after PRs 59 and 81 conflicted), [PR 86](https://github.com/oanyamele/flyerrr/pull/86)
(sign-in lockout behind the hosting proxy), [PR 87](https://github.com/oanyamele/flyerrr/pull/87)
(a test that could not fail).

## 2. Completed vs. incomplete

- **Completed:** all 8 issues above are closed.
- **Incomplete:** in F3.4's browser test, two steps are still marked `test.fixme` (RSVP → reminders;
  points/history after check-in). The issue is closed, but those two steps don't run yet.
- **Blockers that were resolved:** the semantic conflict between PRs 59 and 81 (fixed in PR 83);
  the staging sign-in lockout (fixed in PR 86).

## 3. Board screenshots (taken December 2, 2026)

- `Lab5_Board_nadcaesar_View_2026-12-02.png`: my view (`assignee:nadcaesar`): 0 Backlog, 0 In Progress, 0 In Review, **8 Done**.
- `Lab5_Board_Team_View_2026-12-02.png`: the whole team's board: 0 Backlog, 0 In Progress, 0 In Review, **30 Done**.

**Note:** issue #11 (F4.2, branch protection) shows as Done. `main` does have a protection ruleset
(PR and CI required), but it requires 0 approving reviews, so the issue's "≥ 1 approving review"
criterion isn't met (see Lab 10, finding S7).

[CHECK] Whether to submit this addendum at all. Lab 5 is a group assignment that was due November 2; confirm with the team and Canvas before adding anything late.
