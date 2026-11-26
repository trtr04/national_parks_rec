/**
 * The visitor's trip: chosen once on the home page, then carried in the address bar
 * to every page, so a refresh keeps it and a shared link opens the same view.
 *
 *   ?month=7&from=Seattle%2C+WA&activity=hiking&date=2027-07-10&scenery=lakes_rivers
 *
 * Anything missing or unrecognised falls back to the default.
 */
import { ACTIVITIES } from "../components/ActivityPicker.jsx";
import { daysFromToday, isoDate } from "./dates.js";
import { MONTH_LONG } from "./units.js";

// Must match START_CITIES in backend/app/services/park_recommender.py. Kept here so the
// home page works instantly, before the API has woken up.
export const START_CITIES = [
  "Seattle, WA", "Spokane, WA", "Portland, OR", "San Francisco, CA", "Los Angeles, CA", "San Diego, CA",
  "Las Vegas, NV", "Phoenix, AZ", "Salt Lake City, UT", "Denver, CO", "Dallas, TX", "Houston, TX",
  "Minneapolis, MN", "Chicago, IL", "Atlanta, GA", "Miami, FL", "Washington, DC", "New York, NY",
  "Boston, MA", "Anchorage, AK", "Honolulu, HI",
];

export const DISTANCES = [
  { value: "", label: "Any distance" },
  { value: "250", label: "Within 250 miles" },
  { value: "500", label: "Within 500 miles" },
  { value: "1000", label: "Within 1,000 miles" },
  { value: "2000", label: "Within 2,000 miles" },
];

export const FORECAST_DAYS = 16;
const ACTIVITY_KEYS = ACTIVITIES.map((a) => a.value);
export const nextMonth = () => (new Date().getMonth() + 1) % 12 + 1;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Toggle `key` in a list. */
export function toggle(list, key) {
  return list.includes(key) ? list.filter((k) => k !== key) : [...list, key];
}

export function readPrefs(params, defaultMonth = nextMonth()) {
  const list = (key) => (params.get(key) || "").split(",").filter(Boolean);
  const rawDate = params.get("date");
  const date = rawDate && ISO_DATE.test(rawDate) && !Number.isNaN(Date.parse(rawDate)) ? rawDate : "";
  const month = date ? Number(date.slice(5, 7)) : Number(params.get("month"));
  const activity = params.get("activity");
  return {
    month: month >= 1 && month <= 12 ? month : defaultMonth,
    date,
    activity: ACTIVITY_KEYS.includes(activity) ? activity : "hiking",
    origin: params.get("from") || "",
    maxMiles: DISTANCES.some((d) => d.value === params.get("within")) ? params.get("within") : "",
    temperature: params.get("temp") || "",
    scenery: list("scenery"),
    wildlife: list("wildlife"),
    amenities: list("need"),
    includePoor: params.get("poor") === "1",
  };
}

/** The inverse of readPrefs: only non-default choices go in the address bar. */
export function writePrefs(prefs) {
  const params = new URLSearchParams();
  params.set("month", String(prefs.month));
  if (prefs.date) params.set("date", prefs.date);
  if (prefs.activity !== "hiking") params.set("activity", prefs.activity);
  if (prefs.origin) params.set("from", prefs.origin);
  if (prefs.origin && prefs.maxMiles) params.set("within", prefs.maxMiles);
  if (prefs.temperature) params.set("temp", prefs.temperature);
  if (prefs.scenery.length) params.set("scenery", prefs.scenery.join(","));
  if (prefs.wildlife.length) params.set("wildlife", prefs.wildlife.join(","));
  if (prefs.amenities.length) params.set("need", prefs.amenities.join(","));
  if (prefs.includePoor) params.set("poor", "1");
  return params;
}

/** How many optional choices are active (shown on the phone "Filters" button). */
export function activeCount(prefs) {
  return (
    (prefs.origin ? 1 : 0) + (prefs.maxMiles && prefs.origin ? 1 : 0) + (prefs.temperature ? 1 : 0) +
    prefs.scenery.length + prefs.wildlife.length + prefs.amenities.length + (prefs.includePoor ? 1 : 0)
  );
}

/** The request body for /api/recommend/parks; leaves out anything the user skipped. */
export function buildRequest(prefs) {
  const body = { month: prefs.month, activity: prefs.activity, limit: 9 };
  if (prefs.origin) {
    body.origin = prefs.origin;
    if (prefs.maxMiles) body.max_miles = Number(prefs.maxMiles);
  }
  if (prefs.temperature) body.temperature = prefs.temperature;
  ["scenery", "wildlife", "amenities"].forEach((key) => {
    if (prefs[key].length) body[key] = prefs[key];
  });
  if (prefs.includePoor) body.include_poor_weather = true;
  return body;
}

/** The smallest distance choice that reaches `miles`, or "" (any) if none does. */
export function distanceToReach(miles) {
  return DISTANCES.find((d) => d.value && Number(d.value) >= miles)?.value ?? "";
}

/** "July · from Seattle · Hiking", for the trip bar. */
export function tripSummary(prefs) {
  const when = prefs.date
    ? new Date(`${prefs.date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
    : MONTH_LONG[prefs.month - 1];
  const activity = ACTIVITIES.find((a) => a.value === prefs.activity)?.label ?? prefs.activity;
  return [when, prefs.origin ? `from ${prefs.origin.split(",")[0]}` : null, activity].filter(Boolean).join(" · ");
}

/** True when the trip date is close enough for a real forecast (today to 15 days out). */
export function hasForecast(prefs) {
  if (!prefs.date) return false;
  const days = daysFromToday(prefs.date);
  return days >= 0 && days < FORECAST_DAYS;
}

/**
 * One date to stand for the trip: the chosen date, or the 15th of the trip month at its
 * next occurrence (today, if that month is under way and the 15th has passed).
 */
export function tripDate(prefs, today = isoDate(new Date())) {
  if (prefs.date && prefs.date >= today) return prefs.date;
  const year = Number(today.slice(0, 4));
  const month = String(prefs.month).padStart(2, "0");
  const candidate = `${year}-${month}-15`;
  if (candidate >= today) return candidate;
  if (Number(today.slice(5, 7)) === prefs.month) return today;
  return `${year + 1}-${month}-15`;
}

// Park scenery choices -> the closest trail scenery tag, so hikes use what the visitor already picked.
const TRAIL_SCENERY = {
  mountains: "mountain_views",
  glaciers: "mountain_views",
  lakes_rivers: "lakes",
  waterfalls: "waterfalls",
  forests: "forests",
  meadows: "wildflowers",
};

export function trailScenery(prefs) {
  const tags = prefs.scenery.map((s) => TRAIL_SCENERY[s]).filter(Boolean);
  return tags.length ? [...new Set(tags)] : ["mountain_views"];
}

export const HIKE_LEVELS = ["Easy", "Moderate", "Hard"];
export const HIKE_TIMES = [
  { key: "up_to_2", label: "Up to 2 hours" },
  { key: "2_to_4", label: "2–4 hours" },
  { key: "over_4", label: "More than 4 hours" },
];

/** Hike-only choices, asked on the park page: hardest level and time available. */
export function readHikePrefs(params) {
  const level = params.get("level");
  const time = params.get("time");
  return {
    level: HIKE_LEVELS.includes(level) ? level : "Moderate",
    time: HIKE_TIMES.some((t) => t.key === time) ? time : "2_to_4",
  };
}

/** Trip plus hike choices, as a query string for links between pages. */
export function tripQuery(prefs, hike = null) {
  const params = writePrefs(prefs);
  if (hike) {
    params.set("level", hike.level);
    params.set("time", hike.time);
  }
  return params.toString();
}
