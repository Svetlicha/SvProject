# Hotel reviews

Deploy `hotel-reviews` as a Supabase Edge Function with JWT verification enabled.
The function also checks the authenticated user against `REVIEWS_OWNER_ID`.
Configure only in Supabase secrets, never in the browser or a tracked file.

- `REVIEWS_OWNER_ID`: the owner's Supabase Auth user UUID.
- Google: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` for Business Profile access with the business.manage scope.
- Booking.com: `BOOKING_CLIENT_ID`, `BOOKING_CLIENT_SECRET` for a Connectivity machine account with review-api permission.
- For each of ALG, GRV, STM, AZR and MLN, set `REVIEWS_GOOGLE_<code>` to the verified accounts/<account>/locations/<location> path and/or `REVIEWS_BOOKING_<code>` to the numeric property ID. Leave absent sources unset. MLN is shared across seasons.

The function returns official overall scores and comments created in the last 30 days, without guest names or reservation IDs. The browser checks every five minutes while visible. Unread markers are local to the account and browser. The first successful load establishes the baseline.

References: [Google reviews](https://developers.google.com/my-business/reference/rest/v4/accounts.locations.reviews/list), [Booking.com reviews](https://developers.booking.com/connectivity/docs/review-api), [Booking.com scoring](https://developers.booking.com/connectivity/docs/review-api/review-api-self-assessment-tutorial).
