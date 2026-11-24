/** Small pieces shared by the trail finder and the trail pages. */

const DIFFICULTY_STYLES = {
  Easy: "bg-[#7cc15a] text-spruce-deep",
  Moderate: "bg-sky text-paper",
  Hard: "bg-spruce-deep text-paper",
};

export const npsConditionsUrl = (parkCode) => `https://www.nps.gov/${parkCode}/planyourvisit/conditions.htm`;

/** "2.5 mi", "700 ft gain", time and difficulty, for a trail card or header. */
export function TrailChips({ trail, timeText }) {
  const chip = "rounded-full bg-sky-soft px-2.5 py-0.5 text-xs font-semibold text-spruce-deep";
  const time = timeText ?? (trail.estimated_hours != null ? `about ${formatHours(trail.estimated_hours)}` : null);
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Trail facts">
      {trail.distance_miles != null && <li className={chip}>{trail.distance_miles} mi</li>}
      {trail.elevation_gain_ft != null && (
        <li className={chip}>{Math.round(trail.elevation_gain_ft).toLocaleString("en-US")} ft gain</li>
      )}
      {time && <li className={chip}>{time.toLowerCase()}</li>}
      {trail.difficulty && (
        <li className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${DIFFICULTY_STYLES[trail.difficulty] ?? chip}`}>
          {trail.difficulty}
        </li>
      )}
    </ul>
  );
}

/** 0.9 -> "55 min", 2.5 -> "2.5 hours". */
export function formatHours(hours) {
  if (hours < 1) return `${Math.round(hours * 60)} min`;
  const rounded = Math.round(hours * 10) / 10;
  return `${rounded} ${rounded === 1 ? "hour" : "hours"}`;
}

/** A photo with its credit, or a plain placeholder when NPS has none we can show. */
export function PhotoTile({ photo, className = "h-48", children }) {
  if (!photo) {
    return (
      <div className={`relative flex items-center justify-center bg-lichen/40 text-sm text-ink-muted ${className}`}>
        No photo available yet
        {children}
      </div>
    );
  }
  return (
    <div className={`relative overflow-hidden bg-lichen/40 ${className}`}>
      <img src={photo.url} alt={photo.alt || ""} loading="lazy" className="h-full w-full object-cover" />
      {children}
      {photo.credit && (
        <span className="absolute bottom-1.5 right-1.5 rounded bg-spruce-deep/70 px-1.5 py-0.5 text-[11px] text-paper">
          {photo.credit}
        </span>
      )}
    </div>
  );
}
