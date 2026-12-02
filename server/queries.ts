// SQL fragments that more than one route module reads with.

// The organization as the client's OrgProfile expects it. "Verified" is an approved
// verification; follower counts are not stored yet, so they are fixed at their default.
export const orgJson = (alias: string) => `jsonb_build_object('id', ${alias}.id, 'name', ${alias}.name, 'handle', '@' || ${alias}.handle,
  'avatar', upper(left(${alias}.name, 2)), 'verified', ${alias}.verification_status = 'approved', 'followerCount', 0)`;

// An event as the client expects it, with whether the caller ($1) saved it. Used by events and bookmarks.
export const eventSelect = `SELECT e.payload || jsonb_build_object('saved', s.event_id IS NOT NULL, 'org', ${orgJson("o")}) AS event
    FROM api_events e JOIN api_organizations o ON o.id = e.organization_id
    LEFT JOIN api_event_saves s ON s.event_id=e.id AND s.user_id=$1`;
