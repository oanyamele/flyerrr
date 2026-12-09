# Lab 12 — Performance and UX Optimization

Brian Too · Flyerrr

### Showing a newly published event without a reload

Brian’s event-query change addresses a visible interaction cost. After publishing, a user can open Home or Explore and find the new event without manually refreshing. The mutation invalidates the event queries, and the later implementation also inserts the returned event into the detail cache. The query tests check that publication refreshes the catalog and that read errors reach the view. [Original change](https://github.com/oanyamele/flyerrr/pull/47) · [Query implementation](https://github.com/oanyamele/flyerrr/blob/0eeaba6079d8d9d0003b2a0060c76702b6974754/src/hooks/useEvents.ts)

## Before-and-after experiment

The baseline is the parent of PR 47 (`75a818c`). The comparison is its head (`2839984`). Each checkout ran the same two fixtures with the same installed Vitest and React Testing Library dependencies. The first fixture inserted ten uniquely titled events into the persisted catalog and searched Explore for each exact title. The second mounted Home ten times with a fresh query client and counted reads of the catalog key until a seeded title appeared.

| Observation | Before | After |
| --- | ---: | ---: |
| Persisted titles found using Explore | 0 of 10 | 10 of 10 |
| Catalog reads per cold Home mount | 2 in every run | 2 in every run |

The discovery difference follows directly from the data source. The old screen filtered a static import that could never contain the inserted titles. The revised screen queried the repository and searched the returned catalog. Students gained a working way to locate newly published events. The Home experiment found no reduction in storage reads. Previously the page loaded the catalog in its initializer and effect. In the revised version the adapter first validates the raw value, then loads the database.

### Reproduce and interpret

Place the two linked fixtures under `src/test/` in each checkout and run Vitest on those paths. Home stubs presentation children to isolate its catalog reads. Each test uses jsdom and synthetic data. Neither measures network latency, frame rate or a real student’s task time. Use a browser performance trace before making a speed claim. For this change, discoverability improved and the measured storage cost remained constant. [Home fixture](evidence/home-benchmark.test.tsx) · [Explore fixture](evidence/discovery-benchmark.test.tsx) · [Source comparison](https://github.com/oanyamele/flyerrr/pull/47/files)
