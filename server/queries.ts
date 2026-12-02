// SQL fragments that more than one route module reads with.

// The organization as the client's OrgProfile expects it. "Verified" is an approved
// verification; follower counts are not stored yet, so they are fixed at their default.
export const orgJson = (alias: string) => `jsonb_build_object('id', ${alias}.id, 'name', ${alias}.name, 'handle', '@' || ${alias}.handle,
  'avatar', upper(left(${alias}.name, 2)), 'verified', ${alias}.verification_status = 'approved', 'followerCount', 0)`;

// An uploaded photo is stored inline as a base64 data URL of up to 11 MB. Responses carry a short link
// to GET /api/events/:id/image instead, so a feed of photo flyers is kilobytes, not megabytes.
// The ?v= hash changes whenever the photo does, which lets browsers cache the image itself.
// Images that are already URLs (https://… or /flyers/…) pass through unchanged.
const eventImage = `CASE WHEN e.payload->>'image' LIKE 'data:%'
      THEN to_jsonb('/api/events/' || e.id::text || '/image?v=' || left(md5(e.payload->>'image'), 12))
      ELSE e.payload->'image' END`;

// An event as the client expects it, with whether the caller ($1) saved it. Used by events and bookmarks.
export const eventSelect = `SELECT (e.payload - 'image') || jsonb_strip_nulls(jsonb_build_object('image', ${eventImage}))
      || jsonb_build_object('saved', s.event_id IS NOT NULL, 'org', ${orgJson("o")}) AS event
    FROM api_events e JOIN api_organizations o ON o.id = e.organization_id
    LEFT JOIN api_event_saves s ON s.event_id=e.id AND s.user_id=$1`;
