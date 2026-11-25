import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ACTIVITIES, activityLabel } from "../components/ActivityPicker.jsx";
import TripBar from "../components/TripBar.jsx";
import { LABEL_STYLES } from "../components/ScoreBadge.jsx";
import { ErrorMessage, Loading, Panel } from "../components/StateMessage.jsx";
import { api } from "../services/api.js";
import { useApi } from "../services/useApi.js";
import { MONTH_LONG, MONTH_NAMES, formatTemp } from "../services/units.js";
import {
  DISTANCES, activeCount, buildRequest, distanceToReach, readPrefs, toggle, tripDate, writePrefs,
} from "../services/trip.js";

const PART_LABELS = {
  weather: "Weather",
  temperature: "Temperature",
  scenery: "Scenery",
  wildlife: "Wildlife",
  distance: "Distance",
};

export {
  DISTANCES, activeCount, buildRequest, distanceToReach, readPrefs, toggle, writePrefs,
} from "../services/trip.js";
function Chips({ legend, hint, options, selected, onChange, single = false }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-ink">
        {legend} {hint && <span className="font-normal text-ink-muted">{hint}</span>}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = single ? selected === o.key : selected.includes(o.key);
          return (
            <button
              key={o.key}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(single ? (on ? "" : o.key) : toggle(selected, o.key))}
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

function Select({ label, value, onChange, children, disabled, hint }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span>
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-line bg-paper-raised px-3 py-2.5 text-[15px] text-ink disabled:opacity-50"
      >
        {children}
      </select>
      {hint && <span className="mt-1 block text-xs text-ink-muted">{hint}</span>}
    </label>
  );
}

/** Collapsible group so the long chip lists don't push results off a phone screen. */
function Group({ title, count, defaultOpen, children }) {
  return (
    <details open={defaultOpen} className="group border-t border-line pt-4">
      <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-ink">
        <span>
          {title}
          {count > 0 && <span className="ml-2 rounded-full bg-spruce px-2 py-0.5 text-xs text-paper">{count}</span>}
        </span>
        <span className="text-ink-muted transition-transform group-open:rotate-180" aria-hidden="true">▾</span>
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}

function ScoreHelp({ weights }) {
  return (
    <p className="text-sm text-ink-muted">
      <span className="font-medium text-ink">Match</span> (0–100) blends{" "}
      {Object.entries(weights)
        .map(([key, w]) => `${PART_LABELS[key].toLowerCase()} ${Math.round(w * 100)}%`)
        .join(", ")}
      . Parts you skip don't count.
    </p>
  );
}

function PartBars({ parts, weights }) {
  return (
    <dl className="grid grid-cols-[auto_1fr_auto] items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
      {Object.entries(weights).map(([key, w]) => (
        <div key={key} className="contents">
          <dt>
            {PART_LABELS[key]} <span className="opacity-70">{Math.round(w * 100)}%</span>
          </dt>
          <dd className="h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
            <div className="h-full rounded-full bg-sky" style={{ width: `${parts[key]}%` }} />
          </dd>
          <dd className="tabular-nums">{Math.round(parts[key])}</dd>
        </div>
      ))}
    </dl>
  );
}

function feeText(fee) {
  if (fee === null || fee === undefined) return "No vehicle entrance fee listed";
  return `Entrance $${Number(fee).toFixed(0)} per vehicle`;
}

/**
 * The line to lead a card with: the scenery or wildlife the visitor picked, else the park's
 * top scenery. The weather already has its own badge, so it isn't repeated here.
 */
export function mainReason(park) {
  const picked =
    park.reasons.find((r) => r.startsWith("Has the scenery")) ?? park.reasons.find((r) => r.startsWith("NPS lists"));
  if (picked) return picked;
  return park.scenery?.length ? park.scenery.slice(0, 3).join(" · ") : null;
}

const MAX_COMPARE = 5;

function ParkCard({ park, rank, weights, activity, prefs, compared, onCompare, compareFull }) {
  const weatherStyle = LABEL_STYLES[park.weather.label] ?? LABEL_STYLES.Fair;
  const facts = [
    `${formatTemp(park.weather.temp_max_c)} / ${formatTemp(park.weather.temp_min_c)}`,
    park.distance_miles !== null ? `${park.distance_miles.toLocaleString()} mi` : null,
    park.best_months?.length ? `Best: ${park.best_months.map((m) => MONTH_NAMES[m - 1]).join(", ")}` : null,
  ].filter(Boolean);
  const [firstWarning, ...otherWarnings] = park.warnings;
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-line bg-paper-raised">
      <div className="relative h-40 bg-gradient-to-br from-spruce to-sky">
        {park.photo ? (
          <img src={park.photo.url} alt={park.photo.alt || park.park_name} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <svg viewBox="0 0 320 160" className="h-full w-full" aria-hidden="true" preserveAspectRatio="none">
            <path d="M0 160 L80 70 L130 115 L190 45 L260 110 L320 80 L320 160 Z" fill="var(--color-spruce-deep)" opacity="0.6" />
          </svg>
        )}
        <span className="absolute left-3 top-3 rounded-full bg-paper/95 px-2.5 py-1 text-sm text-spruce-deep">
          <span className="font-display font-bold">#{rank}</span> · Match{" "}
          <span className="font-display font-bold tabular-nums">{Math.round(park.score)}</span>
        </span>
        {park.trail_guide && (
          <span className="absolute bottom-2 left-3 rounded-full bg-[#ffd84a] px-2.5 py-1 text-xs font-semibold text-spruce-deep">
            Hikes &amp; trail map
          </span>
        )}
        {park.photo && (
          <span className="absolute bottom-1 right-2 text-[10px] text-paper/90 drop-shadow">{park.photo.credit}</span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <div>
          <h3 className="text-xl font-bold leading-snug">{park.park_name}</h3>
          <p className="text-sm text-ink-muted">{park.state.replaceAll(",", ", ")}</p>
        </div>

        {mainReason(park) && <p className="text-[15px] leading-snug text-ink">{mainReason(park)}</p>}

        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span className={`rounded-full px-2.5 py-0.5 font-semibold ${weatherStyle.badge}`}>
            {park.weather.label} for {activityLabel(activity).toLowerCase()}
          </span>
          <span className="tabular-nums text-ink-muted">{facts.join(" · ")}</span>
        </p>

        {firstWarning && (
          <p className="flex gap-2 rounded-xl border border-ochre/30 bg-ochre-soft px-3 py-2 text-sm text-ink">
            <span aria-hidden="true" className="text-ochre">⚠</span>
            <span>{firstWarning}</span>
          </p>
        )}

        <details className="text-sm">
          <summary className="cursor-pointer font-medium text-sky">Details</summary>
          <div className="mt-2 space-y-3">
            <ul className="list-disc space-y-1 pl-5 leading-relaxed text-ink-muted">
              {park.reasons.map((r) => <li key={r}>{r}</li>)}
              {otherWarnings.map((w) => <li key={w}>{w}</li>)}
              <li>{feeText(park.vehicle_fee_usd)}.</li>
            </ul>
            {park.scenery.length > 0 && (
              <ul className="flex flex-wrap gap-1.5" aria-label="Scenery">
                {park.scenery.map((sc) => (
                  <li key={sc} className="rounded-md bg-sky-soft px-2 py-0.5 text-xs text-sky">{sc}</li>
                ))}
              </ul>
            )}
            <PartBars parts={park.parts} weights={weights} />
          </div>
        </details>

        <div className="mt-auto flex items-center justify-between gap-3 pt-1">
          <Link
            to={`/parks/${park.park_code}?${writePrefs(prefs)}`}
            className="whitespace-nowrap rounded-lg bg-spruce px-4 py-2 text-sm font-medium text-paper hover:bg-spruce-deep"
          >
            View park
          </Link>
          <label className={`flex items-center gap-2 text-sm ${!compared && compareFull ? "opacity-50" : ""}`}>
            <input
              type="checkbox"
              checked={compared}
              disabled={!compared && compareFull}
              onChange={() => onCompare(park.park_code)}
              className="h-4 w-4 accent-[var(--color-spruce)]"
            />
            Compare
          </label>
        </div>
      </div>
    </article>
  );
}

function CompareTray({ codes, names, prefs, onClear }) {
  const navigate = useNavigate();
  if (!codes.length) return null;
  const query = new URLSearchParams({ parks: codes.join(","), date: tripDate(prefs), activity: prefs.activity });
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper-raised/95 shadow-[0_-8px_24px_rgba(0,0,0,.08)] backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
        <p className="text-sm text-ink">
          <span className="font-semibold">Compare:</span> {codes.map((c) => names[c] ?? c).join(", ")}
        </p>
        <div className="ml-auto flex items-center gap-3">
          <button type="button" onClick={onClear} className="text-sm font-medium text-ink-muted hover:text-ink">
            Clear
          </button>
          <button
            type="button"
            disabled={codes.length < 2}
            onClick={() => navigate(`/compare?${query}`)}
            className="rounded-lg bg-spruce px-4 py-2 text-sm font-medium text-paper hover:bg-spruce-deep disabled:opacity-50"
          >
            {codes.length < 2 ? "Pick one more park" : `Compare ${codes.length} parks`}
          </button>
        </div>
      </div>
    </div>
  );
}

function NoMatch({ data, prefs, update }) {
  const nearest = data.nearest_beyond_limit;
  const reach = nearest ? distanceToReach(nearest.distance_miles) : null;
  return (
    <Panel
      title="No park matches all of that"
      action={
        <div className="flex flex-wrap gap-2">
          {nearest && (
            <button
              type="button"
              onClick={() => update({ maxMiles: reach })}
              className="rounded-lg bg-spruce px-3 py-1.5 text-sm font-medium text-paper"
            >
              {reach ? `Show parks within ${Number(reach).toLocaleString()} miles` : "Show parks at any distance"}
            </button>
          )}
          {data.poor_weather_hidden > 0 && !prefs.includePoor && (
            <button
              type="button"
              onClick={() => update({ includePoor: true })}
              className="rounded-lg border border-line px-3 py-1.5 text-sm font-medium text-ink"
            >
              Include {data.poor_weather_hidden} parks with poor weather
            </button>
          )}
        </div>
      }
    >
      {nearest ? (
        <>
          The closest park that fits everything else is <strong className="text-ink">{nearest.park_name}</strong>, about{" "}
          {nearest.distance_miles.toLocaleString()} miles from {prefs.origin}.
        </>
      ) : (
        "Try fewer must-haves, another month, or include parks with poor weather."
      )}
    </Panel>
  );
}

export default function FindParkPage() {
  const options = useApi((signal) => api.recommendOptions({ signal }), []);
  const [searchParams, setSearchParams] = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [compare, setCompare] = useState([]);
  const prefs = useMemo(() => readPrefs(searchParams), [searchParams]);
  const update = (changes) => setSearchParams(writePrefs({ ...prefs, ...changes }), { replace: true });
  const set = (key) => (value) => update({ [key]: value });
  const reset = () => setSearchParams(writePrefs(readPrefs(new URLSearchParams(), prefs.month)), { replace: true });

  const body = useMemo(() => buildRequest(prefs), [prefs]);
  const result = useApi((signal) => api.recommendParks(body, { signal }), [JSON.stringify(body)]);
  const opts = options.data;
  const data = result.data;
  const active = activeCount(prefs);
  const names = Object.fromEntries((data?.results ?? []).map((p) => [p.park_code, p.park_name]));
  const hidden = data?.poor_weather_hidden ?? 0;

  return (
    <>
    <TripBar prefs={prefs} />
    <div className={`mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 ${compare.length ? "pb-28" : ""}`}>
      <h1 className="text-3xl font-bold sm:text-4xl">Parks for your trip</h1>
      <p className="mt-2 max-w-2xl text-ink-muted">
        Ranked by typical {MONTH_LONG[prefs.month - 1]} weather for your activity, plus anything you pick in the filters.
      </p>

      {options.error ? (
        <div className="mt-8"><ErrorMessage error={options.error} onRetry={options.reload} /></div>
      ) : !opts ? (
        <Loading label="Loading choices…" />
      ) : (
        <div className="mt-6 grid gap-6 lg:mt-8 lg:grid-cols-[22rem_1fr] lg:gap-8">
          {/* Phones: the two basics stay visible, everything else sits behind "Filters". */}
          <div className="flex items-end gap-2 lg:hidden">
            <div className="flex-1">
              <Select label="Month" value={prefs.month} onChange={(v) => set("month")(Number(v))}>
                {MONTH_LONG.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
              </Select>
            </div>
            <div className="flex-1">
              <Select label="Activity" value={prefs.activity} onChange={set("activity")}>
                {ACTIVITIES.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
              </Select>
            </div>
            <button
              type="button"
              aria-expanded={filtersOpen}
              aria-controls="find-filters"
              onClick={() => setFiltersOpen((v) => !v)}
              className="rounded-xl border border-spruce bg-paper-raised px-3 py-2.5 text-[15px] font-medium text-spruce"
            >
              Filters{active > 0 && ` (${active})`}
            </button>
          </div>

          <form
            id="find-filters"
            className={`${filtersOpen ? "block" : "hidden"} space-y-4 self-start rounded-2xl border border-line bg-paper-raised p-5 lg:sticky lg:top-20 lg:block lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto`}
            onSubmit={(e) => e.preventDefault()}
          >
            <div className="hidden space-y-4 lg:block">
              <Select label="Travel month" value={prefs.month} onChange={(v) => set("month")(Number(v))}>
                {MONTH_LONG.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
              </Select>
              <Chips
                legend="Activity"
                options={ACTIVITIES.map((a) => ({ key: a.value, label: a.label }))}
                selected={prefs.activity}
                onChange={(v) => v && set("activity")(v)}
                single
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Select label="Starting from" value={prefs.origin} onChange={set("origin")}>
                <option value="">Anywhere</option>
                {opts.origins.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
              <Select
                label="Distance"
                value={prefs.maxMiles}
                onChange={set("maxMiles")}
                disabled={!prefs.origin}
                hint={!prefs.origin ? "Pick a city first" : null}
              >
                {DISTANCES.map((d) => <option key={d.label} value={d.value}>{d.label}</option>)}
              </Select>
            </div>
            <Chips legend="Daytime temperature" hint="(optional)" options={opts.temperatures} selected={prefs.temperature} onChange={set("temperature")} single />
            <Group title="Scenery" count={prefs.scenery.length} defaultOpen>
              <Chips legend="" options={opts.scenery} selected={prefs.scenery} onChange={set("scenery")} />
            </Group>
            <Group title="Wildlife" count={prefs.wildlife.length} defaultOpen={prefs.wildlife.length > 0}>
              <Chips legend="" options={opts.wildlife} selected={prefs.wildlife} onChange={set("wildlife")} />
            </Group>
            <Group title="Must have" count={prefs.amenities.length} defaultOpen={prefs.amenities.length > 0}>
              <Chips legend="" options={opts.amenities} selected={prefs.amenities} onChange={set("amenities")} />
            </Group>
            <label className="flex items-start gap-2 border-t border-line pt-4 text-sm text-ink">
              <input
                type="checkbox"
                checked={prefs.includePoor}
                onChange={(e) => set("includePoor")(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--color-spruce)]"
              />
              <span>Include parks with poor weather that month</span>
            </label>
            <div className="flex items-center justify-between border-t border-line pt-4">
              <button type="button" onClick={reset} className="text-sm font-medium text-sky underline-offset-2 hover:underline">
                Reset choices
              </button>
              <button type="button" onClick={() => setFiltersOpen(false)} className="rounded-lg bg-spruce px-3 py-1.5 text-sm font-medium text-paper lg:hidden">
                Show results
              </button>
            </div>
            <p className="text-xs leading-relaxed text-ink-muted">
              {opts.notes.distance} {opts.notes.scenery} {opts.notes.campgrounds}
            </p>
          </form>

          <section aria-live="polite" className="min-w-0">
            {result.loading && !data ? (
              <Loading label="Ranking parks…" />
            ) : result.error ? (
              <ErrorMessage error={result.error} onRetry={result.reload} />
            ) : data && data.results.length === 0 ? (
              <NoMatch data={data} prefs={prefs} update={update} />
            ) : data && (
              <>
                <div className="mb-4 space-y-1">
                  <p className="text-ink-muted">
                    <span className="font-semibold text-ink">{data.matched}</span> of {data.considered} parks fit your choices
                    for {MONTH_LONG[data.month - 1]}. Showing the top {data.results.length}.
                    {hidden > 0 && !prefs.includePoor && (
                      <>
                        {" "}{hidden} {hidden === 1 ? "park" : "parks"} with poor weather {hidden === 1 ? "is" : "are"} hidden.{" "}
                        <button type="button" onClick={() => update({ includePoor: true })} className="font-medium text-sky underline-offset-2 hover:underline">
                          Show them
                        </button>
                      </>
                    )}
                  </p>
                  <ScoreHelp weights={data.weights} />
                </div>
                <div className={`grid gap-5 sm:grid-cols-2 xl:grid-cols-3 ${result.loading ? "opacity-60" : ""}`}>
                  {data.results.map((park, i) => (
                    <ParkCard
                      key={park.park_code}
                      park={park}
                      rank={i + 1}
                      weights={data.weights}
                      activity={data.activity}
                      prefs={prefs}
                      compared={compare.includes(park.park_code)}
                      compareFull={compare.length >= MAX_COMPARE}
                      onCompare={(code) => setCompare((c) => toggle(c, code))}
                    />
                  ))}
                </div>
              </>
            )}
            {data && Object.keys(data.excluded).length > 0 && (
              <details className="mt-6 rounded-2xl border border-line bg-paper-raised px-5 py-3 text-sm">
                <summary className="cursor-pointer font-medium">
                  Why {Object.keys(data.excluded).length} parks were left out
                </summary>
                <ul className="mt-2 space-y-1 text-ink-muted">
                  {Object.entries(data.excluded).map(([code, e]) => (
                    <li key={code}><span className="font-medium text-ink">{e.park_name}</span>: {e.reason}</li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        </div>
      )}
    </div>
    <CompareTray codes={compare} names={names} prefs={prefs} onClear={() => setCompare([])} />
    </>
  );
}
