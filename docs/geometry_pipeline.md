# Mount Rainier route geometry workflow

Route lines are built from a raw source download, a hand-curated segment list,
and a validation report. Raw downloads are retained unchanged.

## Route lines for the app (Washington State Trails Database)

```bash
python3 scripts/fetch_wa_trails.py
python3 scripts/build_routes.py
python3 scripts/build_catalog.py
```

The app's `data/processed/trail_routes.geojson` is now built from the
Washington State Trails Database v2.0 (Recreation and Conservation Office),
which has named lines for every hike in the catalog. Each hike's segments are
listed by `OBJECTID` under `route` in `config/trail_catalog.json`. They were
chosen by hand from trail names and shared endpoints. A segment can carry a
clip box to keep only part of a longer trail.

`build_routes.py` joins the listed segments as an unordered MultiLineString.
It does not add connectors or store a walking order. It writes
`data/processed/route_checks.csv`, which reports the line length, the walked
length (doubled for out-and-back routes), the official distance, and how many
connected pieces the line has.

Every route is written with `validation_status = provisional_name_match` and
`geometry_verified = false`. Known differences as of the first build:

- Silver Falls has a gap through the Ohanapecosh Campground.
- Gobblers Knob covers only the trail section, not the Westside Road walk.
- Emmons Moraine is longer than the official distance (3.8 vs 3.0 miles walked).
- The `segment_length_mi` field in the source is about 46% too long at this
  latitude, which is what a Web Mercator measurement would give. Lengths here
  are measured on the sphere from the coordinates instead.

## Earlier NPS geometry pipeline

The first pipeline used the NPS public FeatureServer and the NPMap overlay. It
was replaced by the Washington State data above and removed from the working
tree. Its scripts, configuration, candidate maps, and raw data remain in Git
history at commit `f1193ad`.
