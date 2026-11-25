import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ACTIVITIES } from "../components/ActivityPicker.jsx";
import HeroLandscape from "../components/HeroLandscape.jsx";
import ParkPicker from "../components/ParkPicker.jsx";
import { ErrorMessage } from "../components/StateMessage.jsx";
import { api } from "../services/api.js";
import { isoDate } from "../services/dates.js";
import { START_CITIES, readPrefs, writePrefs } from "../services/trip.js";
import { useApi } from "../services/useApi.js";
import { MONTH_LONG } from "../services/units.js";

const STEPS = [
  { title: "Tell us about your trip", text: "When you're going, where you're starting from, and what you want to do." },
  { title: "Compare matching parks", text: "All 63 national parks, ranked by typical weather, scenery, distance and more." },
  { title: "Pick a park and a hike", text: "See the weather for your trip, the best months, and hikes that fit." },
];

/** "Already know your park?" — a park search that opens the park page with the same trip. */
function ParkSearch({ prefs }) {
  const navigate = useNavigate();
  const parks = useApi((signal) => api.listParks(null, { signal }), []);
  if (parks.error) return <ErrorMessage error={parks.error} onRetry={parks.reload} />;
  return (
    <ParkPicker
      parks={parks.data?.parks ?? []}
      value=""
      onChange={(code) => navigate(`/parks/${code}?${writePrefs(prefs)}`)}
      label="Search parks"
      disabled={parks.loading}
    />
  );
}

export default function HomePage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [trip, setTrip] = useState(() => readPrefs(params)); // "Edit trip" links back here with the trip filled in
  const [searching, setSearching] = useState(false);
  const set = (change) => setTrip((t) => ({ ...t, ...change }));

  function submit(event) {
    event.preventDefault();
    navigate(`/find?${writePrefs(trip)}`);
  }

  return (
    <>
      <section className="relative isolate overflow-hidden">
        <HeroLandscape />
        <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-14 sm:px-6 sm:pt-20 lg:pb-24">
          <h1 className="max-w-3xl text-5xl font-bold leading-[1.05] text-paper drop-shadow-sm sm:text-6xl">
            Find the right national park for your trip.
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-paper/90">
            Answer three quick questions. We'll rank all 63 national parks by weather, scenery and distance, and
            suggest hikes that fit.
          </p>

          <form
            onSubmit={submit}
            className="mt-10 max-w-3xl space-y-5 rounded-3xl border border-white/40 bg-paper/95 p-5 shadow-2xl shadow-spruce-deep/30 backdrop-blur sm:p-7"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-ink">When are you going?</span>
                <select
                  value={trip.month}
                  onChange={(e) => set({ month: Number(e.target.value), date: "" })}
                  className="w-full rounded-xl border border-line bg-paper-raised px-3 py-3 text-[15px]"
                >
                  {MONTH_LONG.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-ink">
                  Exact start date <span className="font-normal text-ink-muted">(optional)</span>
                </span>
                <input
                  type="date"
                  min={isoDate(new Date())}
                  value={trip.date}
                  onChange={(e) => {
                    const date = e.target.value;
                    set(date ? { date, month: Number(date.slice(5, 7)) } : { date: "" });
                  }}
                  className="w-full rounded-xl border border-line bg-paper-raised px-3 py-2.5 text-[15px]"
                />
              </label>
            </div>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-ink">Where are you starting from?</span>
              <select
                value={trip.origin}
                onChange={(e) => set({ origin: e.target.value })}
                className="w-full rounded-xl border border-line bg-paper-raised px-3 py-3 text-[15px]"
              >
                <option value="">Anywhere — distance doesn't matter</option>
                {START_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium text-ink">What do you want to do?</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {ACTIVITIES.map((a) => (
                  <button
                    key={a.value}
                    type="button"
                    aria-pressed={trip.activity === a.value}
                    onClick={() => set({ activity: a.value })}
                    className={`rounded-xl border px-3 py-2.5 text-[15px] transition-colors ${
                      trip.activity === a.value
                        ? "border-spruce bg-spruce text-paper"
                        : "border-line bg-paper-raised text-ink hover:border-lichen"
                    }`}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="submit"
                className="rounded-xl bg-spruce px-6 py-3.5 font-display text-lg font-bold text-paper transition-colors hover:bg-spruce-deep"
              >
                Find my parks
              </button>
              {!searching && (
                <button
                  type="button"
                  onClick={() => setSearching(true)}
                  className="text-sm font-medium text-sky underline-offset-2 hover:underline"
                >
                  Already know your park? Search parks
                </button>
              )}
            </div>
            {searching && <ParkSearch prefs={trip} />}
          </form>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6" aria-label="How it works">
        <h2 className="text-3xl font-bold">How ParkWise works</h2>
        <ol className="mt-6 grid gap-5 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step.title} className="rounded-2xl border border-line bg-paper-raised p-5">
              <span className="font-display text-3xl font-bold text-lichen">{i + 1}</span>
              <h3 className="mt-2 text-lg font-bold">{step.title}</h3>
              <p className="mt-1 text-[15px] leading-relaxed text-ink-muted">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
