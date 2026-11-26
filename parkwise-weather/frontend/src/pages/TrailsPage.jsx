import { Link, useNavigate, useSearchParams } from "react-router-dom";
import PageHeader from "../components/PageHeader.jsx";
import TrailMap from "../components/TrailMap.jsx";
import { PhotoTile, TrailChips } from "../components/TrailBits.jsx";
import { ErrorMessage, Loading, Panel } from "../components/StateMessage.jsx";
import { api } from "../services/api.js";
import { useApi } from "../services/useApi.js";
import { toggle } from "./FindParkPage.jsx";

export const LEVELS = ["Easy", "Moderate", "Hard"];
export const TIMES = ["up_to_2", "2_to_4", "over_4"];
export const SCENERY = ["mountain_views", "waterfalls", "lakes", "forests", "wildflowers"];

// Straight-line distance is shown for context only: every trail is in the same park.
export const START_CITIES = {
  Seattle: [47.6062, -122.3321],
  Tacoma: [47.2529, -122.4443],
  Olympia: [47.0379, -122.9007],
};

/**
 * Choices live in the address bar, like the park finder:
 *   /trails?park=mora&level=Moderate&time=2_to_4&scenery=mountain_views,lakes
 * Defaults match the ParkMatch prototype: Moderate, 2–4 hours, mountain views.
 */
export function readTrailPrefs(params) {
  const level = params.get("level");
  const time = params.get("time");
  const scenery = params.get("scenery");
  return {
    park: (params.get("park") || "mora").toLowerCase(),
    level: LEVELS.includes(level) ? level : "Moderate",
    time: TIMES.includes(time) ? time : "2_to_4",
    scenery: scenery === null ? ["mountain_views"] : scenery.split(",").filter((s) => SCENERY.includes(s)),
    city: START_CITIES[params.get("from")] ? params.get("from") : "Seattle",
  };
}

export function writeTrailPrefs(prefs) {
  const params = new URLSearchParams({ park: prefs.park, level: prefs.level, time: prefs.time });
  params.set("scenery", prefs.scenery.join(","));
  if (prefs.city !== "Seattle") params.set("from", prefs.city);
  return params;
}

/** Great-circle distance in miles between two [lat, lon] points. */
export function milesBetween([lat1, lon1], [lat2, lon2]) {
  const rad = (d) => (d * Math.PI) / 180;
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 2 * 3958.8 * Math.asin(Math.sqrt(a));
}

function Choice({ legend, options, isOn, onPick }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-ink">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = isOn(o.key);
          return (
            <button
              key={o.key}
              type="button"
              aria-pressed={on}
              onClick={() => onPick(o.key)}
              className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${
                on ? "border-spruce bg-spruce text-paper" : "border-line bg-paper-raised text-ink hover:border-lichen"
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function MatchCard({ rec, rank, query = "" }) {
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-line bg-paper-raised">
      <PhotoTile photo={rec.cover_photo} className="h-48">
        <span className="absolute left-3 top-3 rounded-full bg-[#ffd84a] px-2.5 py-0.5 text-sm font-bold text-spruce-deep">
          Match {Math.round(rec.score)}
        </span>
        <span className="absolute right-3 top-3 rounded-full bg-spruce-deep px-2.5 py-0.5 text-sm font-semibold text-paper">
          #{rank}
        </span>
      </PhotoTile>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-sky">{rec.area}</p>
          <h3 className="text-lg font-bold leading-snug">{rec.trail_name}</h3>
        </div>
        <TrailChips trail={rec} />
        <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-ink-muted">
          {rec.reasons.map((r) => <li key={r}>{r}</li>)}
        </ul>
        <Link
          to={`/trails/${rec.trail_id}${query ? `?${query}` : ""}`}
          className="mt-auto rounded-lg bg-spruce px-3 py-2 text-center text-sm font-medium text-paper hover:bg-spruce-deep"
        >
          Open hike
        </Link>
      </div>
    </article>
  );
}

function TrailTile({ trail }) {
  return (
    <Link
      to={`/trails/${trail.trail_id}`}
      className="flex flex-col overflow-hidden rounded-xl border border-line bg-paper-raised transition-colors hover:border-lichen"
    >
      <PhotoTile photo={trail.cover_photo} className="h-28" />
      <div className="space-y-2 p-3">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-sky">{trail.area}</p>
        <p className="font-semibold leading-snug">{trail.trail_name}</p>
        <TrailChips trail={trail} />
      </div>
    </Link>
  );
}

export default function TrailsPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const prefs = readTrailPrefs(params);
  const update = (change) => setParams(writeTrailPrefs({ ...prefs, ...change }), { replace: true });

  const options = useApi((signal) => api.trailOptions({ signal }), []);
  const catalog = useApi((signal) => api.parkTrails(prefs.park, { signal }), [prefs.park]);
  const park = useApi((signal) => api.getPark(prefs.park, { signal }), [prefs.park]);
  const matches = useApi(
    (signal) =>
      api.recommendTrails(
        { park_code: prefs.park, max_difficulty: prefs.level, time_bucket: prefs.time, scenery: prefs.scenery },
        { signal },
      ),
    [prefs.park, prefs.level, prefs.time, prefs.scenery.join(",")],
  );

  const parkName = catalog.data?.park_name ?? "Mount Rainier National Park";
  const miles =
    park.data && Math.round(milesBetween(START_CITIES[prefs.city], [park.data.latitude, park.data.longitude]));
  const excluded = Object.entries(matches.data?.excluded ?? {});

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <PageHeader title={`Find your trail at ${parkName.replace(" National Park", "")}`}>
        Tell us how hard, how long and what you want to see. We match you with up to three hikes, explain why, and show
        them on the map.
      </PageHeader>

      <section className="mt-8 rounded-2xl border border-line bg-paper-raised p-5" aria-label="Your hike">
        <h2 className="text-xl font-bold">1 · Plan your hike</h2>
        {options.error ? (
          <div className="mt-4"><ErrorMessage error={options.error} onRetry={options.reload} /></div>
        ) : !options.data ? (
          <Loading label="Loading choices…" />
        ) : (
          <div className="mt-4 grid gap-5 lg:grid-cols-[auto_auto_1fr]">
            <Choice
              legend="Hardest level you want"
              options={options.data.difficulties.map((d) => ({ key: d, label: d }))}
              isOn={(k) => prefs.level === k}
              onPick={(k) => update({ level: k })}
            />
            <Choice
              legend="Time you have to hike"
              options={options.data.time_buckets}
              isOn={(k) => prefs.time === k}
              onPick={(k) => update({ time: k })}
            />
            <Choice
              legend="What you want to see"
              options={options.data.scenery}
              isOn={(k) => prefs.scenery.includes(k)}
              onPick={(k) => update({ scenery: toggle(prefs.scenery, k) })}
            />
            <label className="block text-sm font-medium text-ink lg:col-span-3">
              Starting from{" "}
              <select
                value={prefs.city}
                onChange={(e) => update({ city: e.target.value })}
                className="ml-1 rounded-lg border border-line bg-paper px-2 py-1"
              >
                {Object.keys(START_CITIES).map((c) => <option key={c}>{c}</option>)}
              </select>
              {miles != null && (
                <span className="ml-2 font-normal text-ink-muted">
                  {prefs.city} is about {miles} miles from the park in a straight line (driving is longer). Every trail
                  here is in the same park, so your starting city doesn't change the ranking.
                </span>
              )}
            </label>
            <p className="text-xs text-ink-muted lg:col-span-3">{options.data.difficulty_rule}</p>
          </div>
        )}
      </section>

      <section className="mt-10" aria-label="Your top matches">
        <h2 className="text-2xl font-bold">2 · Your top matches</h2>
        <p className="mt-1 text-ink-muted">Trails that are too hard or too long for your choices are left out.</p>
        <div className="mt-5">
          {matches.loading ? (
            <Loading label="Matching trails…" />
          ) : matches.error ? (
            <ErrorMessage error={matches.error} onRetry={matches.reload} />
          ) : matches.data?.results.length ? (
            <div className="grid gap-5 md:grid-cols-3">
              {matches.data.results.map((rec, i) => <MatchCard key={rec.trail_id} rec={rec} rank={i + 1} />)}
            </div>
          ) : (
            <Panel tone="notice" title="No trail fits these choices">Try a harder level or more time.</Panel>
          )}
        </div>
        {excluded.length > 0 && (
          <details className="mt-4 rounded-xl border border-line bg-paper-raised px-4 py-3 text-sm">
            <summary className="cursor-pointer font-medium">Why {excluded.length} trails were left out</summary>
            <ul className="mt-2 space-y-1 text-ink-muted">
              {excluded.map(([id, e]) => (
                <li key={id}>
                  <Link to={`/trails/${id}`} className="font-semibold text-ink underline decoration-lichen">{e.trail_name}</Link>{" "}
                  — {e.reason}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section className="mt-10" aria-label="Trail map">
        <h2 className="text-2xl font-bold">3 · Trail map</h2>
        <p className="mt-1 text-ink-muted">
          Every trail in the park catalog. Click a line or a dot to open that trail's page.
        </p>
        <div className="mt-5">
          {catalog.error ? (
            <ErrorMessage error={catalog.error} onRetry={catalog.reload} />
          ) : catalog.data ? (
            <>
              <TrailMap
                routes={catalog.data.routes}
                trails={catalog.data.trails}
                onSelect={(id) => navigate(`/trails/${id}`)}
                height={560}
              />
              <p className="mt-2 text-xs text-ink-muted">{catalog.data.route_notice}</p>
            </>
          ) : (
            <Loading label="Loading the map…" />
          )}
        </div>
      </section>

      {catalog.data && (
        <section className="mt-10" aria-label="All trails">
          <h2 className="text-2xl font-bold">All {catalog.data.count} trails</h2>
          <p className="mt-1 text-ink-muted">Every hike in the {parkName} pilot catalog.</p>
          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {catalog.data.trails.map((t) => <TrailTile key={t.trail_id} trail={t} />)}
          </div>
        </section>
      )}

      {park.data && <ParkPanel park={park.data} />}
    </div>
  );
}

export function ParkPanel({ park }) {
  return (
    <section className="mt-12 rounded-2xl bg-spruce-deep p-6 text-paper sm:p-8">
      <h2 className="text-2xl font-bold">{park.park_name}</h2>
      {park.description && <p className="mt-2 max-w-3xl leading-relaxed text-paper/85">{park.description}</p>}
      <p className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold">
        <a href={`https://www.nps.gov/${park.park_code}/index.htm`} target="_blank" rel="noreferrer" className="text-[#ffd84a] hover:underline">
          Official park website ↗
        </a>
        <a href={`https://www.nps.gov/${park.park_code}/planyourvisit/conditions.htm`} target="_blank" rel="noreferrer" className="text-[#ffd84a] hover:underline">
          Current conditions and alerts ↗
        </a>
        <Link to={`/best-time?park=${park.park_code}&activity=hiking`} className="text-[#ffd84a] hover:underline">
          Best months to hike here
        </Link>
      </p>
      <p className="mt-5 text-xs leading-relaxed text-paper/70">
        Trail text, locations and photos come from the NPS Data API. Route lines come from the Washington State Trails
        Database (Recreation and Conservation Office); they are provisional and for information only, not navigation.
        Base maps: USGS The National Map and © OpenStreetMap contributors. Difficulty is a project rule, not an NPS
        rating. Always check current conditions with NPS before you go. Not affiliated with the National Park Service.
      </p>
    </section>
  );
}
