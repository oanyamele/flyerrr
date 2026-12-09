# Lab 8 — Mid-Semester Design Review

Brian Too · Flyerrr

### Review outline

1. **Problem.** An officer can create an event that a student never sees if Explore searches a fixed list of sample events. Show the search defect and the runtime catalog that replaced it. [Search report and mobile screenshots](https://github.com/oanyamele/flyerrr/pull/38)
2. **Walkthrough.** Publish a uniquely named event as an officer. In a separate student session, search for it, open the detail view and save it. Reload Saved, then switch accounts to demonstrate that bookmarks are private. [Recorded automated walkthrough](https://github.com/oanyamele/flyerrr/blob/0eeaba6079d8d9d0003b2a0060c76702b6974754/e2e/bookmarks/bookmarks.spec.ts)
3. **Architecture decision.** Put persistence behind a repository. A browser-only adapter serves an offline demo. A server-backed adapter resolves the signed-in user and shares published events across accounts. [Implementation and trade-offs](https://github.com/oanyamele/flyerrr/pull/56)
4. **Question for reviewers.** When a save fails, can a student tell whether the event was saved and how to try again? Ask a reviewer to attempt the retry before explaining the control.

## Design review materials

[Open the illustrated review slides](Lab08_Design_Review.pdf). The search examples come from Brian’s earlier Explore PR. The account-isolation images come from the December verification of the later bookmark implementation. They show how the design developed across the semester.

### Design decisions for discussion

**Discovery.** A student who knows an event title should be able to find it even if the event was published after installation. Search consumes the runtime catalog. A zero-result query gets its own recovery message. A failed data load offers retry because typing another query cannot repair the data source.

**Privacy.** Officers publish to a shared catalog, while a student’s bookmark belongs to their own account. This calls for two demonstrations: opening the same published event from a second browser, then opening Saved in that browser and checking whose choices are visible.

**Failure recovery.** Disabling the button permanently after a failed save would strand the user. Marking it saved immediately would leave a false confirmation. The tested path reports the failure, preserves the unsaved state and lets the student retry.

### Reviewer exercise

Ask a reviewer to find a newly published event and save it during an interrupted request. Before giving instructions, ask what they think happened and what action they would take. Record the words they used, where they hesitated and what changed after the retry. The technical evidence supports the interaction design. An individual peer response still requires an actual reviewer’s observation.
