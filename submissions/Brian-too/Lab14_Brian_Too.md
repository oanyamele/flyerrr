# Lab 14 — Final Demo and Reflection

Brian Too · Flyerrr

### Demo script

1. Open an officer session and publish an event with a distinctive title.
2. In an independent student session, find that title in Explore, open the detail view and save it.
3. Reload Saved. Point out the persisted event. Switch to a second student and show that their list is empty.
4. Demonstrate a failed write in the test environment, then retry. Explain how the button communicates the confirmed state. [Executable demo scenarios](https://github.com/oanyamele/flyerrr/blob/0eeaba6079d8d9d0003b2a0060c76702b6974754/e2e/bookmarks/bookmarks.spec.ts)

## Demonstration evidence

[Watch the captioned walkthrough](evidence/bookmark-walkthrough.mp4). The walkthrough uses six actual Chrome captures from the December 9 run against an isolated PostgreSQL database. It shows the officer’s published event, the student’s selected bookmark after reload, separate Saved lists, a failed write and a successful retry. The two browser tests passed in 14.8 seconds including setup. The recording is an illustrated walkthrough of those states.

[Read the illustrated two-page reflection](Lab14_Reflection.pdf).

## Reflection on the implementation

The original bookmark control made a promise the prototype could not keep. A student could press Save and receive immediate feedback, but the component alone could not answer three questions: would the event survive a reload, would the Saved screen agree, and what would another account see? Those questions changed the unit of work. Delivering the control meant connecting the view, event identity, signed-in user and persisted relation.

The repository boundary introduced in the earlier refactor was valuable because it made the transition incremental. The original browser adapter remained useful for demonstrations. Shared events and private bookmarks required a server that could decide who was signed in. That distinction also changed the tests. A component test could check the button label. A separate session and a database read could check whether the application kept its promise.

One of the most revealing cases was the failed save. A success indicator rendered before confirmation would give the student a false impression. The test interrupts the write, observes the error and unpressed state, restores the endpoint and retries. This case captures a user-visible consequence that a successful build or a coverage percentage alone cannot establish.

The search work produced another instructive result. The old Explore screen returned zero matches for ten valid persisted titles. After the query refactor, all ten appeared. Home still performed two catalog reads on each cold mount in both versions. Reporting both results distinguishes an improvement a student can observe from a performance claim the experiment does not support.

For a future iteration, the technical priority is to define the observable failure cases when writing the story: wrong account, lost write, stale catalog and missing data. A reviewer can then inspect the evidence for each case before deciding whether the feature is ready. The feature also leaves a product question: how long should a student’s private interests remain stored? Account isolation addresses exposure to another student. Retention and use for recommendations require explicit product choices.

[Brian’s feature PR](https://github.com/oanyamele/flyerrr/pull/56) · [Search comparison](Lab12_Brian_Too.md) · [Testing record](Lab09_Brian_Too.md)
