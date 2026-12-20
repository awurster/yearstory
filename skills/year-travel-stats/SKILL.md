---
name: year-travel-stats
description: Produce accurate, explainable annual travel statistics (countries, cities, trips, distance in km/miles, travel modes) from confirmed itinerary/calendar/mail/Timeline or user-reported evidence. Use for year-in-review data cards and maps without inventing exact distances.
---

# Compute travel metrics

Read [privacy](../../docs/privacy.md), [integrations](../../docs/integrations.md) for Timeline exports, and [travel schema](../../schemas/travel.schema.json).

1. Build a normalized ledger of person IDs, confirmed physical visits, country codes, city, inclusive dates, evidence IDs, and completed transport legs. Treat tickets and calendar plans as planned until confirmation. A layover is transit unless the user confirms a meaningful visit; exclude transit-only countries. Never infer travel just from an email sender's address.
2. Resolve duplicates across receipts, calendar and approved location export by person/date/route. Count a shared leg once per traveler; distinguish per-person distance from household/person-km. Preserve each genuine return leg. Use city or airport coordinates only when sourced; never equate precise current location with yearly history.
3. Count distinct confirmed countries/cities inside the chosen year. Define whether home and territories are included (default exclude home, use ISO country/territory codes). Count trips only from explicit itinerary IDs, not every flight. For legs spanning New Year, use local departure date by default and disclose it.
4. Prefer measured route length for a verified completed leg. With only endpoints, use great-circle estimate; for surface travel this is a straight-line lower-bound approximation, not odometer or road distance. Unknown legs contribute no distance and are counted as gaps. Do not claim exact yearly km when inputs are incomplete.
5. Run deterministic CLI: `python3 tools/travel_stats.py private/travel.json --person owner`. Show measured km and estimated km separately, combined *estimated/covered* total when mixed, miles converted from km, counts of unknown/planned/excluded legs, and concise method. Round displayed distance sensibly. Do not count unconfirmed visits or double-count overlapping records.
6. Choose only stats with meaningful evidence and clear coverage. A map should show approved coarse locations/generalized routes; never expose precise home coordinates, children's places or recent/live location.

Keep the private ledger and raw sources separate from display. Return approved numbers with calculation definitions/source coverage; if normalized data is absent, show a provisional count or omit distance rather than fabricate.
