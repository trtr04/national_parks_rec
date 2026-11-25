import { useRef } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { activityLabel } from "../components/ActivityPicker.jsx";
import PredictionCard from "../components/PredictionCard.jsx";
import ScoreBadge, { LABEL_STYLES } from "../components/ScoreBadge.jsx";
import { ErrorMessage, Loading, Panel } from "../components/StateMessage.jsx";
import TrailMap from "../components/TrailMap.jsx";
import TripBar from "../components/TripBar.jsx";
import { api } from "../services/api.js";
import {
  HIKE_LEVELS, HIKE_TIMES, hasForecast, readHikePrefs, readPrefs, trailScenery, tripQuery,
} from "../services/trip.js";
import { useApi } from "../services/useApi.js";
import { MONTH_LONG, MONTH_NAMES, formatOneIn, formatPercent, formatTemp } from "../services/units.js";
import { MatchCard } from "./TrailsPage.jsx";

/** [false, false, true, true, true, false, ...] -> "Mar–May"; all true -> "all year". */
export function monthRanges(open) {
  if (!open?.length) return null;
  if (open.every(Boolean)) return "all year";
  if (!open.some(Boolean)) return null;
  const ranges = [];
  // Start just after a closed month so a range like Nov–Feb stays in one piece.
  const start = open.findIndex((isOpen, i) => isOpen && !open[(i + 11) % 12]);
  let i = 0;
  while (i < 12) {
    const m = (start + i) % 12;
    if (!open[m]) { i += 1; continue; }
    let j = i;
    while (j + 1 < 12 && open[(start + j + 1) % 12]) j += 1;
    const end = (start + j) % 12;
    ranges.push(m === end ? MONTH_NAMES[m] : `${MONTH_NAMES[m]}–${MONTH_NAMES[end]}`);
    i = j + 1;
  }
  return ranges.join(", ");
}

function Chip({ children, tone = "sky" }) {
  const tones = { sky: "bg-sky-soft text-sky", green: "bg-[#e6f1dd] text-spruce-deep", plain: "bg-paper/90 text-ink" };
  return <span className={`rounded-full px-2.5 py-0.5 text-sm font-medium ${tones[tone]}`}>{children}</span>;
}

function Header({ park, prefs }) {
  const facts = [
    park.distance_miles != null ? `${park.distance_miles.toLocaleString()} mi from ${park.origin.split(",")[0]}` : null,
    park.vehicle_fee_usd != null ? `$${Math.round(park.vehicle_fee_usd)} per vehicle` : "No vehicle fee listed",
    park.best_months.length ? `Best for ${activityLabel(park.activity).toLowerCase()}: ${park.best_months.map((m) => MONTH_NAMES[m - 1]).join(", ")}` : null,
  ].filter(Boolean);
  return (
    <header
      className="relative bg-spruce-deep bg-cover bg-center px-4 pb-8 pt-24 text-paper sm:px-6"
      style={
        park.photo
          ? { backgroundImage: `linear-gradient(180deg, rgba(20,54,31,.15), rgba(20,54,31,.9)), url("${park.photo.url}")` }
          : undefined
      }
    >
      <div className="mx-auto max-w-6xl">
        <Link to={`/find?${tripQuery(prefs)}`} className="mb-6 inline-block rounded-lg bg-paper/90 px-3 py-1.5 text-sm font-medium text-ink hover:bg-paper">
          ← Back to parks for your trip
        </Link>
        <p className="text-xs font-semibold uppercase tracking-wide text-[#ffd84a]">{park.state.replaceAll(",", ", ")}</p>
        <h1 className="mt-1 text-4xl font-bold sm:text-5xl">{park.park_name}</h1>
        <div className="mt-3 flex flex-wrap gap-2">
          {facts.map((f) => <Chip key={f} tone="plain">{f}</Chip>)}
        </div>
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
          <a href={park.nps_url} target="_blank" rel="noreferrer" className="text-[#ffd84a] hover:underline">Official park website ↗</a>
          <a href={park.conditions_url} target="_blank" rel="noreferrer" className="text-[#ffd84a] hover:underline">Current conditions and alerts ↗</a>
        </div>
      </div>
      {park.photo?.credit && <span className="absolute bottom-2 right-3 text-[11px] text-paper/80">Photo: {park.photo.credit}</span>}
    </header>
  );
}

function MonthBars({ months, selected }) {
  return (
    <div>
      <div className="flex h-28 items-end gap-1.5" role="img" aria-label="Weather score for each month">
        {months.map((m) => (
          <div key={m.month} className="flex h-full flex-1 flex-col justify-end">
            <div
              title={`${MONTH_LONG[m.month - 1]}: ${Math.round(m.score)} (${m.label})`}
              className={`w-full rounded-t ${m.month === selected ? "outline outline-2 outline-offset-2 outline-ink" : ""}`}
              style={{ height: `${Math.max(4, m.score)}%`, background: LABEL_STYLES[m.label]?.bar }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1.5 text-center text-[11px] text-ink-muted">
        {months.map((m) => (
          <span key={m.month} className={`flex-1 ${m.month === selected ? "font-bold text-ink" : ""}`}>
            {MONTH_NAMES[m.month - 1].slice(0, 1)}
          </span>
        ))}
      </div>
    </div>
  );
}

function TypicalWeather({ park, prefs }) {
  const m = park.months[prefs.month - 1];
  if (!m) return <Panel title="No weather estimate for this park yet" />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="rounded-full bg-ochre-soft px-2.5 py-0.5 text-xs font-semibold text-ochre">Typical weather</span>
          <h3 className="mt-2 text-2xl font-bold">{MONTH_LONG[prefs.month - 1]} at {park.park_name.replace(" National Park", "")}</h3>
        </div>
        <div className="text-right">
          <ScoreBadge score={m.score} label={m.label} size="lg" />
          <p className="mt-1 text-sm text-ink-muted">for {activityLabel(park.activity).toLowerCase()}</p>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["High", formatTemp(m.temp_max_c)],
          ["Low", formatTemp(m.temp_min_c)],
          ["Wet days", `${formatPercent(m.wet_probability)} · ${formatOneIn(m.wet_probability)}`],
          ["Snow days", formatPercent(m.snow_probability)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-paper px-3 py-2">
            <dt className="text-xs uppercase tracking-wide text-ink-muted">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-ink-muted">
        Going within the next two weeks? <Link to={`/?${tripQuery(prefs)}`} className="font-medium text-sky underline-offset-2 hover:underline">Add your exact start date</Link> for a live forecast.
      </p>
    </div>
  );
}

function Forecast({ park, prefs }) {
  const prediction = useApi(
    (signal) => api.predict({ parkCode: park.park_code, date: prefs.date, activity: prefs.activity }, { signal }),
    [park.park_code, prefs.date, prefs.activity],
  );
  if (prediction.loading) return <Loading label="Getting the forecast…" />;
  if (prediction.error) return <ErrorMessage error={prediction.error} onRetry={prediction.reload} />;
  return <PredictionCard prediction={prediction.data} />;
}

function Hikes({ park, prefs, hike, setHike }) {
  const navigate = useNavigate();
  const scenery = trailScenery(prefs);
  const matches = useApi(
    (signal) =>
      api.recommendTrails(
        { park_code: park.park_code, max_difficulty: hike.level, time_bucket: hike.time, scenery },
        { signal },
      ),
    [park.park_code, hike.level, hike.time, scenery.join(",")],
  );
  const catalog = useApi((signal) => api.parkTrails(park.park_code, { signal }), [park.park_code]);
  const query = tripQuery(prefs, hike);
  const excluded = Object.entries(matches.data?.excluded ?? {});
  const chip = (on) =>
    `rounded-full border px-3 py-1.5 text-sm transition-colors ${on ? "border-spruce bg-spruce text-paper" : "border-line bg-paper-raised text-ink hover:border-lichen"}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-x-8 gap-y-4 rounded-2xl border border-line bg-paper-raised p-4">
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">How many hours do you have?</legend>
          <div className="flex flex-wrap gap-2">
            {HIKE_TIMES.map((t) => (
              <button key={t.key} type="button" aria-pressed={hike.time === t.key} onClick={() => setHike({ time: t.key })} className={chip(hike.time === t.key)}>
                {t.label}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Hardest level you want</legend>
          <div className="flex flex-wrap gap-2">
            {HIKE_LEVELS.map((l) => (
              <button key={l} type="button" aria-pressed={hike.level === l} onClick={() => setHike({ level: l })} className={chip(hike.level === l)}>
                {l}
              </button>
            ))}
          </div>
        </fieldset>
      </div>

      {matches.loading ? (
        <Loading label="Matching hikes…" />
      ) : matches.error ? (
        <ErrorMessage error={matches.error} onRetry={matches.reload} />
      ) : matches.data.results.length ? (
        <div className="grid gap-5 md:grid-cols-3">
          {matches.data.results.map((rec, i) => <MatchCard key={rec.trail_id} rec={rec} rank={i + 1} query={query} />)}
        </div>
      ) : (
        <Panel tone="notice" title="No hike fits these choices">Try more time or a harder level.</Panel>
      )}
      {excluded.length > 0 && (
        <details className="rounded-xl border border-line bg-paper-raised px-4 py-3 text-sm">
          <summary className="cursor-pointer font-medium">Why {excluded.length} hikes were left out</summary>
          <ul className="mt-2 space-y-1 text-ink-muted">
            {excluded.map(([id, e]) => (
              <li key={id}>
                <Link to={`/trails/${id}?${query}`} className="font-semibold text-ink underline decoration-lichen">{e.trail_name}</Link> — {e.reason}
              </li>
            ))}
          </ul>
        </details>
      )}

      <div>
        <h3 className="text-xl font-bold">Trail map</h3>
        <p className="mt-1 text-ink-muted">Every hike we cover in this park. Click a line or a dot to open it.</p>
        <div className="mt-3">
          {catalog.error ? (
            <ErrorMessage error={catalog.error} onRetry={catalog.reload} />
          ) : catalog.data ? (
            <>
              <TrailMap
                routes={catalog.data.routes}
                trails={catalog.data.trails}
                onSelect={(id) => navigate(`/trails/${id}?${query}`)}
                height={480}
              />
              <p className="mt-2 text-xs text-ink-muted">{catalog.data.route_notice}</p>
            </>
          ) : (
            <Loading label="Loading the map…" />
          )}
        </div>
      </div>
    </div>
  );
}

function PlanAhead({ park, prefs }) {
  const monthName = MONTH_LONG[prefs.month - 1];
  const camps = park.campground_open_months;
  const openNow = camps ? camps[prefs.month - 1] : park.campground_count;
  const season = camps ? monthRanges(camps.map((n) => n > 0)) : null;
  const items = [];
  if (park.access_note) items.push(park.access_note);
  if (park.campground_count > 0) {
    items.push(
      `${openNow} of ${park.campground_count} campgrounds are usually open in ${monthName}` +
        (season && season !== "all year" ? ` (campgrounds open ${season}).` : "."),
    );
  } else {
    items.push("NPS lists no campgrounds in this park.");
  }
  items.push(park.vehicle_fee_usd != null ? `Entrance: $${Math.round(park.vehicle_fee_usd)} per private vehicle.` : "NPS lists no private-vehicle entrance fee.");

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="space-y-3">
        <ul className="space-y-2">
          {items.map((t) => (
            <li key={t} className="rounded-lg border-l-4 border-sky bg-sky-soft px-3 py-2 text-sm text-ink">{t}</li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-3 text-sm font-medium">
          <a href={park.conditions_url} target="_blank" rel="noreferrer" className="rounded-lg bg-spruce px-3 py-2 text-paper hover:bg-spruce-deep">
            Check current conditions ↗
          </a>
          <a href={park.plan_visit_url} target="_blank" rel="noreferrer" className="rounded-lg border border-line px-3 py-2 text-ink hover:border-lichen">
            Plan your visit on NPS.gov ↗
          </a>
          <Link
            to={`/compare?${new URLSearchParams({ parks: park.park_code, activity: prefs.activity })}`}
            className="rounded-lg border border-line px-3 py-2 text-ink hover:border-lichen"
          >
            Compare with another park
          </Link>
        </div>
      </div>
      <div className="space-y-3 text-sm">
        {[["Scenery", park.scenery, "sky"], ["Wildlife", park.wildlife, "green"], ["In the park", park.amenities, "plain"]].map(
          ([title, list, tone]) =>
            list.length > 0 && (
              <div key={title}>
                <p className="mb-1.5 font-semibold">{title}</p>
                <div className="flex flex-wrap gap-1.5">{list.map((x) => <Chip key={x} tone={tone}>{x}</Chip>)}</div>
              </div>
            ),
        )}
      </div>
    </div>
  );
}

export const PARK_TABS = [
  { id: "weather", label: "Weather" },
  { id: "hikes", label: "Hikes" },
  { id: "plan", label: "Plan ahead" },
];

/** "#hikes" -> "hikes"; anything unknown -> the first tab. */
export function tabFromHash(hash) {
  const id = (hash || "").replace(/^#/, "");
  return PARK_TABS.some((t) => t.id === id) ? id : PARK_TABS[0].id;
}

function TabPanel({ title, aside, children }) {
  return (
    <div className="py-8">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
        <h2 className="text-2xl font-bold sm:text-3xl">{title}</h2>
        {aside}
      </div>
      {children}
    </div>
  );
}

export default function ParkPage() {
  const { parkCode } = useParams();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const tabBar = useRef(null);
  const tab = tabFromHash(location.hash);
  const prefs = readPrefs(params);
  const hike = readHikePrefs(params);
  const setHike = (change) =>
    setParams(new URLSearchParams(tripQuery(prefs, { ...hike, ...change })), {
      replace: true,
      preventScrollReset: true,
      state: { tabClick: true },
    });
  const park = useApi(
    (signal) => api.parkOverview(parkCode, { activity: prefs.activity, origin: prefs.origin || undefined }, { signal }),
    [parkCode, prefs.activity, prefs.origin],
  );

  // Switch tabs in place. If the tab bar is already pinned, bring the new tab's top into view.
  function openTab(id) {
    navigate({ search: location.search, hash: id }, { replace: true, state: { tabClick: true } });
    const bar = tabBar.current;
    if (!bar) return;
    const navHeight = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 65;
    const pinned = bar.getBoundingClientRect().top <= navHeight + 1;
    if (pinned) window.scrollTo({ top: bar.parentElement.offsetTop + bar.offsetTop - navHeight, behavior: "smooth" });
  }

  if (park.loading) return <><TripBar prefs={prefs} /><div className="mx-auto max-w-6xl px-4 py-12 sm:px-6"><Loading label="Loading the park…" /></div></>;
  if (park.error) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-12 sm:px-6">
        <ErrorMessage error={park.error} onRetry={park.error.status === 404 ? null : park.reload} />
        <Link to={`/find?${tripQuery(prefs)}`} className="inline-block font-medium text-sky underline">← Back to parks for your trip</Link>
      </div>
    );
  }
  const p = park.data;
  const badge = { hikes: p.trail_count > 0 ? String(p.trail_count) : null };

  return (
    <>
      <TripBar prefs={prefs} />
      <Header park={p} prefs={prefs} />
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div
          ref={tabBar}
          id={tab}
          role="tablist"
          aria-label="Park sections"
          className="sticky z-30 -mx-4 flex gap-1 overflow-x-auto border-b border-line bg-paper/95 px-4 pt-2 backdrop-blur sm:-mx-6 sm:px-6"
          style={{ top: "var(--nav-h, 65px)", scrollMarginTop: "var(--nav-h, 65px)" }}
        >
          {PARK_TABS.map((t) => {
            const on = t.id === tab;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={on}
                aria-controls="park-tab-panel"
                onClick={() => openTab(t.id)}
                className={`-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-[3px] px-4 py-2.5 text-[15px] font-semibold transition-colors ${
                  on ? "border-spruce text-spruce-deep" : "border-transparent text-ink-muted hover:text-ink"
                }`}
              >
                {t.label}
                {badge[t.id] && (
                  <span className="rounded-full bg-lichen/60 px-1.5 text-xs font-semibold text-spruce-deep">{badge[t.id]}</span>
                )}
              </button>
            );
          })}
        </div>

        <div id="park-tab-panel" role="tabpanel">
          {tab === "weather" && (
            <TabPanel
              title="Weather for your trip"
              aside={<Link to={`/best-time?park=${p.park_code}&activity=${p.activity}`} className="text-sm font-medium text-sky underline-offset-2 hover:underline">See the full year →</Link>}
            >
              <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
                <div className="rounded-2xl border border-line bg-paper-raised p-5">
                  {hasForecast(prefs) ? <Forecast park={p} prefs={prefs} /> : <TypicalWeather park={p} prefs={prefs} />}
                </div>
                <div className="rounded-2xl border border-line bg-paper-raised p-5">
                  <p className="font-semibold">Month by month for {activityLabel(p.activity).toLowerCase()}</p>
                  <p className="mb-4 text-sm text-ink-muted">Taller is better. Your month is outlined.</p>
                  <MonthBars months={p.months} selected={prefs.month} />
                </div>
              </div>
              <p className="mt-6 text-sm text-ink-muted">
                Next:{" "}
                <button type="button" onClick={() => openTab("hikes")} className="font-medium text-sky underline-offset-2 hover:underline">
                  {p.trail_count > 0 ? "see hikes that fit your trip →" : "find hikes →"}
                </button>
              </p>
            </TabPanel>
          )}

          {tab === "hikes" && (
            <TabPanel title="Top hikes for you">
              {p.trail_count > 0 ? (
                <Hikes park={p} prefs={prefs} hike={hike} setHike={setHike} />
              ) : (
                <Panel
                  title="Hike suggestions for this park are coming"
                  action={
                    <a href={p.plan_visit_url} target="_blank" rel="noreferrer" className="inline-block rounded-lg bg-spruce px-3 py-2 text-sm font-medium text-paper hover:bg-spruce-deep">
                      Find hikes on NPS.gov ↗
                    </a>
                  }
                >
                  We have detailed hikes for Mount Rainier so far. For {p.park_name}, the National Park Service lists trails and
                  current conditions on its website.
                </Panel>
              )}
            </TabPanel>
          )}

          {tab === "plan" && (
            <TabPanel title="Plan ahead">
              <PlanAhead park={p} prefs={prefs} />
            </TabPanel>
          )}
        </div>
      </div>
    </>
  );
}
