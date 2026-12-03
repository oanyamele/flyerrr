# Lab 11: Multi-Agent Workflow Design

**Course:** CSCI-492-01 Senior Project II · **Project:** Flyerrr (`oanyamele/flyerrr`)
**Author:** Nicholas Caesar · **Date written:** December 2, 2026 · **Type:** individual

> Lines marked **[CHECK]** are my own judgment calls. I edit them before converting this to PDF.

---

## 1. Purpose and starting point

This lab designs a multi-agent workflow for Flyerrr. It is built from the workflow I actually used
this semester, not an idealized one:
- **Claude Code** in the terminal and in VS Code planned and wrote most of my server, test and refactor work.
- **GitHub Actions CI** (`.github/workflows/ci.yml`) ran typecheck, lint, unit tests, API tests on
  PostgreSQL, Playwright browser tests and a dependency audit on every pull request.
- **I approved every change** before it was made, pushed or merged. That was a written rule in the
  instructions I gave the agent ("ask before any change; never push, post or merge without approval").
- **Other tools the team used:** Lovable (original app), Cursor Composer (PR 42), Codex (Lab 5 report and several `codex/*` branches).

[CHECK] Did I use GitHub Copilot or any other tool for my own work? Add or remove tools here so this is accurate.

The design below turns that informal practice into four agent roles with explicit inputs, outputs,
handoffs and human approval gates.

---

## 2. Workflow diagram

```mermaid
flowchart TD
    H0(["Human: picks a backlog issue<br/>e.g. F5.5 / Lab 12"]) --> P

    subgraph AGENTS["Agents"]
        P["PLANNER<br/>reads issue, code, docs<br/>→ plan.md: steps, files, risks, tests"]
        C["CODER<br/>implements one approved step<br/>on a feature branch"]
        T["TESTER<br/>writes/extends tests<br/>breaks the code on purpose<br/>to prove tests catch it"]
        R["REVIEWER<br/>fresh context, reads only the diff<br/>+ the plan → findings list"]
    end

    P --> G1{{"GATE 1 · Human<br/>approve plan?"}}
    G1 -- "changes requested" --> P
    G1 -- approved --> C
    C --> T
    T --> CI["CI (GitHub Actions)<br/>typecheck · lint · Vitest · API tests on Postgres<br/>Playwright · audit"]
    CI -- red --> C
    CI -- green --> R
    R -- "blocking findings" --> C
    R -- "no blocking findings" --> G2{{"GATE 2 · Human<br/>approve push + PR text?"}}
    G2 -- approved --> PR["Pull request<br/>(draft)"]
    PR --> G3{{"GATE 3 · Human teammate<br/>code review"}}
    G3 -- "changes requested" --> C
    G3 -- approved --> G4{{"GATE 4 · Human owner<br/>merge?"}}
    G4 -- merge --> MAIN["main → CI again → auto-deploy to staging"]
    MAIN --> H1(["Human: checks staging<br/>updates board + handoff notes"])

    HANDOFF[("HANDOFF.md<br/>rules · state · next steps")] -. "read at start of every session" .-> P
    H1 -. "written at end of session" .-> HANDOFF
```

**Key ideas in the design:**
- **Agents never skip a gate.** Gates 1, 2 and 4 are mine; gate 3 is a teammate's.
- **CI is the objective judge.** Agent claims like "tests pass" don't count until CI shows green.
- **The reviewer starts with fresh context**, so it doesn't inherit the coder's assumptions.
- **A handoff file carries state between sessions,** so a new agent session (or a new machine) doesn't
  re-derive or contradict earlier decisions.

---

## 3. Agent roles

### 3.1 Planner

| | |
|---|---|
| **Job** | Turn one backlog issue into a small, ordered plan |
| **Inputs** | The issue text and acceptance criteria; the relevant code (read-only); `docs/architecture.md`; the handoff file |
| **Outputs** | `plan.md`: goal, steps, files to touch, risks, how each step will be tested, and what is explicitly out of scope |
| **Allowed** | Read files, run read-only commands (search, `git log`, the GitHub API) |
| **Not allowed** | Edit files, push, comment, or decide scope on its own |
| **Hands off to** | Gate 1 (me) |

### 3.2 Coder

| | |
|---|---|
| **Job** | Implement one approved plan step at a time |
| **Inputs** | The approved plan; the feature branch |
| **Outputs** | Commits on the feature branch, each with a message that says what and why |
| **Allowed** | Edit files in the repo; run lint, typecheck and unit tests locally |
| **Not allowed** | Push, force-push, rebase a pushed branch, touch `main`, commit secrets or `.claude/` files |
| **Hands off to** | Tester |

### 3.3 Tester

| | |
|---|---|
| **Job** | Prove the change works and that the tests would catch it breaking |
| **Inputs** | The diff; the plan's "how it will be tested" section |
| **Outputs** | New or updated tests; a **mutation report**: each deliberate break, and which tests failed |
| **Allowed** | Edit test files; temporarily break code locally (always restored) |
| **Not allowed** | Weaken or delete an existing test to make it pass; mark a failing test as skipped |
| **Hands off to** | CI, then Reviewer |

### 3.4 Reviewer

| | |
|---|---|
| **Job** | Find bugs, security problems and mismatches with the plan |
| **Inputs** | **Only** the diff, the plan and the CI result. A fresh session, not the coder's conversation |
| **Outputs** | A findings list ranked by severity, each with file:line and a concrete failure scenario |
| **Allowed** | Read; run tests |
| **Not allowed** | Fix the code itself (it sends findings back to the coder), or approve a merge |
| **Hands off to** | Coder (blocking findings) or Gate 2 (none) |

---

## 4. Human oversight gates

| Gate | Who | Decides | Why it's human |
|---|---|---|---|
| **1. Plan** | Me | Scope, approach, what's out of scope | Scope is a product decision; agents over-build |
| **2. Push and PR text** | Me | Whether the work goes public under my name, and the exact PR description | Anything posted under my name must be text I approved |
| **3. Code review** | A teammate | Whether the change is correct and fits the team's design | A second human catches what one person and their agents share as blind spots |
| **4. Merge** | Me (repo rules permit merge after CI) | Whether it goes to `main` and staging | Merge auto-deploys to staging; it's the point of no easy return |

**Standing rules every agent follows** (taken from my handoff file):
- Never fabricate evidence, test results or approvals; mark anything unknown as `[NEEDED]`.
- Never backdate; label late work honestly.
- Never force-push; update a branch by merging `main` into it.
- Lines marked `[CHECK]` in lab documents are mine to write.

---

## 5. Worked example: Lab 12 (PR 88) through this workflow

| Step | What actually happened |
|---|---|
| Planner | Found that `GET /api/events` and `/api/bookmarks` sent every uploaded photo inline. Plan: commit 1 adds only a benchmark (to get "before" numbers from CI), commit 2 adds the fix |
| Gate 1 | I approved the two-commit plan as written |
| Coder | Commit `390cee9` (benchmark), then the fix as a patch file, applied as commit `bed51ff` |
| Tester | New API test: link format, bytes and headers, 401/404/400, edit keeps the photo. The benchmark now asserts both lists are under 100,000 bytes |
| CI | Before: run `46942716595` passed (lists about 10.5 MB). After: run `46960016665` passed |
| Gate 2 | I approved the commit message, then pushed it myself from GitHub Desktop |
| Gates 3 and 4 | Still open at time of writing: PR 88 is a draft |

**Where the workflow caught problems this semester:**
- **CI caught a combination bug no single agent saw.** PR 59 renamed a button and PR 81 added a
  test that clicked the old name. Each passed alone; `main` failed after both merged (fixed in PR 83).
  *Design response:* CI runs again on `main` after every merge, as shown in the diagram.
- **The handoff file prevented lost context** when I moved to a new laptop mid-lab. It was also
  out of date in one place (it said `main` had no branch protection; the GitHub API showed a ruleset),
  so *agents verify handoff claims against the live system before relying on them.*
- **A human check changed the AI's answer:** the AI's first proxy fix guessed "1 hop" for Render.
  I checked, found Render doesn't document it, and we chose a design that doesn't depend on the guess
  (Lab 9).

---

## 6. Risks of the multi-agent approach, and controls

| Risk | Control in this design |
|---|---|
| An agent reports success that didn't happen | Only CI output and real files count as evidence; the no-fabrication rule |
| Agents working in parallel make conflicting changes | One branch per issue; CI on `main` after every merge |
| The reviewer shares the coder's blind spots | Reviewer runs in a fresh session with only the diff and plan |
| Tests that pass but don't test anything | Tester's mutation report is required |
| Over-automation: merging without a human | Gates 3 and 4 can't be done by an agent; `main`'s ruleset requires a PR and CI |
| Cost and noise from too many agents | Agents are started only for a specific issue, not run continuously |

**Gap:** the `main` ruleset currently requires **0** approving reviews, so Gate 3 is a team practice,
not something GitHub enforces. Requiring 1 review would make it enforced (see Lab 10, S7).

[CHECK] 2 to 4 sentences: which gate mattered most in my own work this semester, and what I'd automate further or less.
