# Data audit: scenery, wildlife and distances

Audit date: November 25, 2026. Scope: the labels and distances the park recommender
("Find a park") uses. Weather scores were not part of this audit.

## Summary

| Data | Result | Verdict |
|---|---|---|
| Starting-city locations (21 cities) | All within 1.1 miles of OpenStreetMap's city point; median 0.2 miles | Accurate |
| Scenery and wildlife labels that are shown (15 sample parks, 132 labels) | 115 backed by the park's NPS pages; 12 more confirmed on review; 1 wrong, 2 misleading, 2 unconfirmed | About 96% correct |
| Features that should be labelled but aren't | Great Smoky Mountains has no labels at all; Hawaiʻi Volcanoes has no volcano label; bears, moose, mountain goats and bighorn sheep can't be chosen anywhere | The main weakness |

In short: **what is shown is almost always true, but a lot is missing.** Missing labels hurt
a park's ranking when a visitor picks that feature.

**Update, same day:** the fixes in section 4 are now applied. In the 15-park sample, every
label shown is now correct or sourced except two that are still unconfirmed, and only
Gateway Arch has no scenery labels across all 63 parks.

## 1. Starting-city locations

The 21 "Starting from" cities were entered by hand. Each was compared with the city point
returned by OpenStreetMap's Nominatim search.

| Largest differences | Miles |
|---|---|
| San Francisco, CA | 1.1 |
| Miami, FL | 0.9 |
| Washington, DC | 0.8 |
| All other 18 cities | 0.5 or less |

These gaps are far smaller than any park distance, so they never change a ranking.

The distance formula itself (great-circle miles) is covered by a test: Seattle to Mount
Rainier's main visitor area is 63 miles. Distances are straight lines, not driving distances,
and the site says so; driving is longer, especially in mountains.

## 2. Scenery and wildlife labels

### Method

1. Sample: 15 parks covering every region and landscape type, including all three Washington
   parks: mora, olym, noca, yell, yose, grca, zion, glac, ever, acad, deva, grsm, dena, havo, arch.
2. Evidence: each park's NPS description plus up to six of its NPS web pages (nature overview,
   animals, mammals, birds, natural features, things to do), saved on the audit date.
3. `scripts/audit_park_labels.py` counts mentions of every scenery and wildlife feature and saves
   the first mention. Full table: [`label_evidence.csv`](label_evidence.csv).
4. Labels with no mention, and features mentioned four or more times but not labelled, were
   reviewed by hand.

Keyword counts are evidence, not proof, and the hand review below relies partly on
well-known facts about each park. A teammate should double-check the verdicts marked
"general knowledge".

### Labels that are shown (precision)

132 labels across the 15 parks. 115 (87%) are mentioned on the park's own NPS pages.
The other 17 were reviewed:

| Park | Label | Verdict | Basis |
|---|---|---|---|
| Mount Rainier | Hot springs & geysers | **Wrong** for visitors: NPS tags "Geothermal" for summit steam vents, which visitors don't see | NPS pages, general knowledge |
| Acadia | Canyons & rock formations | **Misleading**: granite cliffs and ledges, but no canyons | General knowledge |
| Hawaiʻi Volcanoes | Canyons & rock formations | **Misleading**: lava formations, not canyons | General knowledge |
| Zion | Turtles & tortoises | Unconfirmed: desert tortoises live in the region, but not mentioned on Zion's pages | Needs checking |
| Mount Rainier | Dark night skies | Unconfirmed: no stargazing page found | Needs checking |
| Olympic | Hot springs & geysers | Correct: Sol Duc Hot Springs | General knowledge |
| Yellowstone | Waterfalls; Canyons; Dark night skies; Fossils | Correct: Lower Falls, Grand Canyon of the Yellowstone, petrified trees on Specimen Ridge | General knowledge |
| Yosemite | Canyons & rock formations | Correct: granite domes and cliffs | General knowledge |
| Grand Canyon, Glacier, Everglades, Denali | Dark night skies | Correct: stargazing programs and aurora (Denali) | General knowledge |
| Glacier | Waterfalls | Correct | General knowledge |
| Death Valley | Fossils | Correct: fossil footprints | General knowledge |

Result: 127 of 132 correct (96%), 2 misleading, 1 wrong, 2 unconfirmed.

A related design issue: "Wild cats" is labelled for 9 of the 15 parks. Mountain lions and
bobcats do live there, but visitors almost never see them, so the label promises more than
it delivers.

### Features that are missing (recall)

| Problem | Parks affected | Effect |
|---|---|---|
| **No NPS topics at all** | Great Smoky Mountains (and, outside the sample, Gateway Arch) | The most visited national park gets no scenery or wildlife credit, so it ranks low for anyone who picks scenery |
| Volcano park without "Mountains & volcanoes" | Hawaiʻi Volcanoes | Ranks low for volcano seekers |
| Scenery mentioned often but not labelled | Olympic (meadows), Everglades (forests), Death Valley (canyons) | Underrated for those picks |
| **Animals visitors look for can't be chosen** | Mentioned on the NPS pages of: bears 11 of 15 parks, bighorn sheep 8, moose 5, mountain goats 5 (mentions, not confirmed sightings) | No NPS topic exists for them, so the site can't offer them |
| Well-known animals not labelled | North Cascades (no elk), Denali (no bears or moose), Arches (wild cats mentioned) | Underrated for those picks |

Across all 63 parks, 2 have no scenery labels and 7 have no wildlife labels.

## 3. Recommended fixes

1. **Correction file:** a short, reviewed list of per-park additions and removals applied after
   the NPS topics, for example:
   - remove "Hot springs & geysers" from Mount Rainier;
   - add the obvious scenery and wildlife for Great Smoky Mountains;
   - add "Mountains & volcanoes" to Hawaiʻi Volcanoes.
   Corrections survive every data refresh.
2. **Add the animals visitors ask for:** bears, moose, mountain goats and bighorn sheep, taken
   from each park's NPS animals pages or the NPSpecies database rather than topics.
3. **Rename or drop "Wild cats",** or describe it as rarely seen.
4. **Split "Canyons & rock formations"** into "Canyons" and "Rock formations", so Acadia and
   Hawaiʻi Volcanoes aren't shown as canyon parks.
5. **Rerun this audit after each data refresh** and report the precision number.

## 4. Corrections applied

All changes live in `backend/app/data/label_corrections.json`. Every entry names the park,
the change, the reason, and the NPS page (with a quote) it rests on. The recommender applies
them on top of the NPS topics, and a test checks that every entry is a known choice with an
nps.gov source.

| Change | Count | Examples |
|---|---|---|
| New wildlife choices: Bears, Moose, Mountain goats, Bighorn & Dall sheep | 64 park additions | Bears in 29 parks (including Katmai, Yellowstone, Great Smoky Mountains); moose in 12; bighorn or Dall sheep in 16; mountain goats in 7 |
| Scenery added where NPS topics miss it | 11 | Great Smoky Mountains (mountains, forests, waterfalls, rivers); Hawaiʻi Volcanoes (volcanoes); Grand Canyon, New River Gorge, Yellowstone, Death Valley (canyons); Olympic (meadows); Everglades (forests) |
| Wildlife added for Great Smoky Mountains | 3 | Birds, elk, fish |
| Removed | 1 | Mount Rainier: hot springs & geysers |

Rules used for the new animals: added only where the park's NPS pages describe the animal
living there and reasonably likely to be seen. Parks whose pages say an animal is rarely seen,
occasional, extirpated or absent were left out (for example bears at Acadia, Arches and
Theodore Roosevelt; bighorn sheep at Carlsbad Caverns and Olympic).

Two choices also changed:

- "Canyons & rock formations" is now two choices: **Canyons** and **Rock formations & arches**.
  Acadia and Hawaiʻi Volcanoes now show rock formations, not canyons.
- "Wild cats" is now **Wild cats (rarely seen)**.
- "Sea turtles & tortoises" is now **Turtles & tortoises**, since NPS's turtle topic also covers
  freshwater turtles (for example at New River Gorge).

### After the corrections

| Measure | Before | After |
|---|---|---|
| Labels shown in the 15-park sample | 132 | 166 |
| Mentioned on the park's NPS pages | 115 | 151 |
| Wrong or misleading | 3 | 0 |
| Unconfirmed | 2 | 2 (Zion tortoises; Mount Rainier night skies) |
| Parks (of 63) with no scenery labels | 2 | 1 (Gateway Arch, an urban memorial) |
| Parks (of 63) with no wildlife labels | 7 | 3 (Gateway Arch, Gates of the Arctic, Haleakalā) |
| Average labels per park | 4.7 scenery, 2.8 wildlife | 5.0 scenery, 3.9 wildlife |

The remaining unmentioned labels in the rerun are either sourced in the corrections file from
pages outside the audit sample (for example Yellowstone's canyon on its hiking page) or were
confirmed in the review table above.

### Still open

- **Gates of the Arctic and Haleakalā** have notable wildlife (caribou, wolves, bears; the nēnē
  goose), but their NPS animal pages returned no text on the audit date, so nothing was added
  without a source.
- **Left out on purpose:** distant mountain views at Arches, Zion and Grand Canyon; wolves at
  Great Smoky Mountains (the red wolf program there ended); more "wild cats", which visitors
  rarely see.
- The two unconfirmed labels need a check against the parks' NPS pages.

## How to rerun

Save the NPS pages for the sample parks into a folder (file names like
`mora__learn_nature_animals.html`), then from `backend/`:

```bash
python -m scripts.audit_park_labels --pages /path/to/pages --out ../docs/audit/label_evidence.csv
```
