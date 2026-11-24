import { Link, useNavigate, useParams } from "react-router-dom";
import TrailMap from "../components/TrailMap.jsx";
import { PhotoTile, TrailChips, formatHours, npsConditionsUrl } from "../components/TrailBits.jsx";
import { ErrorMessage, Loading, Panel } from "../components/StateMessage.jsx";
import { api } from "../services/api.js";
import { useApi } from "../services/useApi.js";
import { ParkPanel } from "./TrailsPage.jsx";

const SCENERY_LABELS = {
  mountain_views: "Mountain views",
  waterfalls: "Waterfalls",
  lakes: "Lakes",
  forests: "Forests",
  wildflowers: "Wildflowers",
};

/** Warnings about the route line and the trail's numbers, in the prototype's words. */
export function routeNotes(trail) {
  const notes = [];
  const route = trail.route;
  if (!route) {
    notes.push("The route line for this trail is not mapped yet. The marker shows the location NPS lists for this hike.");
  } else {
    const p = route.properties;
    if (!p.geometry_verified) {
      notes.push(
        `The route line is provisional. It was assembled from ${p.geometry_source || "public trail data"} and has not been checked against the official NPS map. Do not use it for navigation.`,
      );
    }
    if (p.route_note) notes.push(p.route_note);
  }
  if (trail.attribute_note) notes.push(trail.attribute_note);
  return notes;
}

function Stat({ label, value }) {
  return (
    <div className="rounded-lg bg-sky-soft/70 px-3 py-2">
      <p className="text-[11px] uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="font-semibold text-spruce-deep">{value || "Unknown"}</p>
    </div>
  );
}

export default function TrailPage() {
  const { trailId } = useParams();
  const navigate = useNavigate();
  const trail = useApi((signal) => api.getTrail(trailId, { signal }), [trailId]);
  const parkCode = trail.data?.park_code;
  const catalog = useApi((signal) => api.parkTrails(parkCode, { signal }), [parkCode], Boolean(parkCode));
  const park = useApi((signal) => api.getPark(parkCode, { signal }), [parkCode], Boolean(parkCode));

  if (trail.loading) return <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6"><Loading label="Loading the trail…" /></div>;
  if (trail.error) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-12 sm:px-6">
        <ErrorMessage error={trail.error} onRetry={trail.error.status === 404 ? null : trail.reload} />
        <Link to="/trails" className="inline-block font-medium text-sky underline">← Back to all trails</Link>
      </div>
    );
  }

  const t = trail.data;
  const [cover, ...more] = t.photos.length ? t.photos : [t.cover_photo].filter(Boolean);
  // The map needs every trail for context; until that loads, show just this one.
  const mapRoutes = catalog.data?.routes ?? { type: "FeatureCollection", features: t.route ? [t.route] : [] };
  const mapTrails = catalog.data?.trails ?? [t];

  return (
    <div>
      <header
        className="relative bg-spruce-deep bg-cover bg-center px-4 pb-8 pt-28 text-paper sm:px-6"
        style={
          cover
            ? { backgroundImage: `linear-gradient(180deg, rgba(20,54,31,.1), rgba(20,54,31,.9)), url("${cover.url}")` }
            : undefined
        }
      >
        <div className="mx-auto max-w-6xl">
          <Link to="/trails" className="mb-6 inline-block rounded-lg bg-paper/90 px-3 py-1.5 text-sm font-medium text-ink hover:bg-paper">
            ← Back to all trails and the map
          </Link>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#ffd84a]">
            {t.area} · {t.park_name}
          </p>
          <h1 className="mt-1 text-4xl font-bold sm:text-5xl">{t.trail_name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <TrailChips trail={t} timeText={t.nps_duration_text} />
            {t.designation && (
              <span className="rounded-full bg-ochre-soft px-2.5 py-0.5 text-xs font-semibold text-ochre">{t.designation}</span>
            )}
          </div>
        </div>
        {cover?.credit && <span className="absolute bottom-2 right-3 text-[11px] text-paper/80">Photo: {cover.credit}</span>}
      </header>

      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[3fr_2fr]">
        <section aria-label="Route map">
          <h2 className="text-2xl font-bold">Route map</h2>
          <p className="mt-1 text-ink-muted">The highlighted line is this trail. Click another line to open it.</p>
          <div className="mt-4">
            <TrailMap
              routes={mapRoutes}
              trails={mapTrails}
              selectedId={t.trail_id}
              onSelect={(id) => id !== t.trail_id && navigate(`/trails/${id}`)}
              height={520}
            />
          </div>
          <div className="mt-3 space-y-2">
            {routeNotes(t).map((n) => (
              <p key={n} className="rounded-lg border-l-4 border-sky bg-sky-soft px-3 py-2 text-sm text-ink">{n}</p>
            ))}
          </div>
        </section>

        <section aria-label="About this trail" className="space-y-4">
          {t.alert && (
            <Panel tone="notice" title="NPS notice">{t.alert}</Panel>
          )}
          {t.summary && <p className="text-lg leading-relaxed">{t.summary}</p>}
          {t.scenery_tags.length > 0 && (
            <ul className="flex flex-wrap gap-1.5" aria-label="Scenery">
              {t.scenery_tags.map((s) => (
                <li key={s} className="rounded-full bg-[#e6f1dd] px-2.5 py-0.5 text-sm font-medium text-spruce-deep">
                  {SCENERY_LABELS[s] ?? s}
                </li>
              ))}
            </ul>
          )}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Stat label="Distance" value={t.distance_miles != null && `${t.distance_miles} mi`} />
            <Stat label="Elevation gain" value={t.elevation_gain_ft != null && `${Math.round(t.elevation_gain_ft).toLocaleString("en-US")} ft`} />
            <Stat label="Hiking time" value={t.nps_duration_text || (t.estimated_hours != null && formatHours(t.estimated_hours))} />
            <Stat label="Difficulty" value={t.difficulty} />
            <Stat label="Route type" value={t.route_type} />
            <Stat label="Seasons" value={t.seasons?.join(", ")} />
          </div>
          {more.length > 0 && (
            <div className="grid grid-cols-2 gap-2">
              {more.map((p) => <PhotoTile key={p.url} photo={p} className="h-28 rounded-lg" />)}
            </div>
          )}
          {t.description && (
            <details open className="rounded-xl border border-line bg-paper-raised px-4 py-3">
              <summary className="cursor-pointer font-medium">More about this trail (from NPS)</summary>
              <p className="mt-2 leading-relaxed text-ink-muted">{t.description}</p>
            </details>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            <a
              href={npsConditionsUrl(t.park_code)}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg bg-spruce px-3 py-2 text-center text-sm font-medium text-paper hover:bg-spruce-deep"
            >
              Check current NPS conditions ↗
            </a>
            {t.source_url && (
              <a
                href={t.source_url}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg border border-line px-3 py-2 text-center text-sm font-medium text-ink hover:border-lichen"
              >
                Official NPS trail page ↗
              </a>
            )}
            <Link
              to={`/best-time?park=${t.park_code}&activity=hiking`}
              className="rounded-lg border border-line px-3 py-2 text-center text-sm font-medium text-ink hover:border-lichen sm:col-span-2"
            >
              Best months to hike at {t.park_name.replace(" National Park", "")}
            </Link>
          </div>
          {t.last_verified && <p className="text-xs text-ink-muted">Trail details last checked {t.last_verified}.</p>}
        </section>
      </div>

      {park.data && (
        <div className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
          <ParkPanel park={park.data} />
        </div>
      )}
    </div>
  );
}
