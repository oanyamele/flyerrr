# Lab 10 — Security and Ethics Risk Assessment

Brian Too · Flyerrr

| Risk in the event and bookmark flow | Control in Brian’s implementation | Remaining decision or check |
| --- | --- | --- |
| Someone changes a locally stored role to publish as an officer | The API resolves the role from the server session. New registrations receive the student role. | Verify role enforcement for every newly added publishing route. |
| One student sees another student’s saved events on a shared device | Bookmark data and query keys are scoped to the user. Browser tests switch between accounts. | Include account switching in release regression checks. |
| A demo user enters a real password into the offline prototype | Server mode hashes passwords with Argon2id. The original offline prototype stores demo credentials locally. | Label offline mode clearly and use synthetic credentials for demos. |
| A list of saved campus events reveals personal interests | Saves are private to the account in the tested flow. | Define retention and deletion expectations before collecting real student activity. |

Prioritize the demo credential warning before recruiting testers. Verify authorization and account isolation before exposing shared writes. Retention is a product decision that needs an owner even when the access checks pass. [Backend design](https://github.com/oanyamele/flyerrr/blob/0eeaba6079d8d9d0003b2a0060c76702b6974754/docs/bookmarks-backend.md) · [Implementation and validation](https://github.com/oanyamele/flyerrr/pull/56)

## Data flow and priority

A sign-in request crosses from the browser to Express. In server mode the password is checked against its hash, and the browser receives an HttpOnly session cookie. A subsequent bookmark request carries the event ID. The server derives the user from the session and writes a relation keyed by user and event. Only the event is the caller’s choice. That is the distinction on which bookmark privacy depends. [Server design and route contract](https://github.com/oanyamele/flyerrr/blob/0eeaba6/docs/bookmarks-backend.md)

| Priority | Decision | How to tell the control works |
| --- | --- | --- |
| High, before using student accounts | Keep identity and officer authorization on the server | Sign out, try to return to an officer screen, then sign in as a different student. Check the route and private list. |
| High, before a shared demonstration | Separate test accounts and real student data | Use synthetic records, inspect the capture for personal information and clean the fixture database after the run. |
| Medium, before operating multiple API instances | Coordinate credential-attempt limits across replicas | Verify that limits remain effective across instances. The feature snapshot documents a process-local limit. |
| Medium, before using saved events for recommendations | Define consent, retention and deletion behavior | A student can learn what is stored and how removal affects future use. Verify deletion in the bookmark flow and document any separate analytics retention. |

## Ethical judgment

A saved event can reveal an interest in a political meeting, faith community or support group. An officer’s ability to publish an event gives no inherent reason to reveal who privately bookmarked it. An aggregate report would still need a minimum audience size before exposing counts for small groups. That reporting rule is a design proposal. The existing test evidence covers the private student list. [Account-switching evidence](evidence/04-second-account.png)
