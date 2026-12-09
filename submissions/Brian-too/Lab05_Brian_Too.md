# Lab 5 — Sprint Execution

Brian Too · Flyerrr

The team board had 30 items. A ticket marked Done answered a planning question, but the group still needed to know whether the implementation was integrated and its acceptance criteria had been checked. Brian’s sprint documentation connects the board items to nine original user stories and 22 feature IDs, and records the evidence available for each.

The sprint summary is a group artifact. Brian’s individual contribution is documented in the pull request that added the summary and acceptance register. [Sprint summary](SPRINT_SUMMARY_LAB5.md) · [Requirements traceability matrix](RTM.md) · [Brian’s documentation PR](https://github.com/oanyamele/flyerrr/pull/45)

## Reading the sprint board

At the November 1 review the team had 30 assigned items. Six were Done, three were In Progress and 21 were in the backlog. Brian owned nine items. Five were marked Done, one In Progress and three Backlog. Those counts describe the sprint snapshot. They should not be used as a count of merged changes.

Issue 43 illustrates the distinction. The account and event repository refactor had two working storage adapters, a passing 12-test run at its recorded head and evidence from the sign-in and publish flows. The PR was still open at the review. The team could inspect that implementation while carrying integration work into the next sprint. The accessibility ticket had different evidence: its PR had merged, and the Profile audit addressed one screen. Neither result establishes application-wide accessibility.

## From a board item to a user outcome

The bookmark story depended on an event catalog students could actually search. Query refresh in PR 47 made published records appear in the views. Form validation in PR 48 constrained the input, and PR 56 joined the officer and student experiences through a shared database. The acceptance test used two accounts because one browser retaining a selected icon would have satisfied a visual check while missing the story’s privacy and persistence requirements. These later merges document what happened after the sprint snapshot. [Query refresh](https://github.com/oanyamele/flyerrr/pull/47) · [Form validation](https://github.com/oanyamele/flyerrr/pull/48) · [Persistence](https://github.com/oanyamele/flyerrr/pull/56)
