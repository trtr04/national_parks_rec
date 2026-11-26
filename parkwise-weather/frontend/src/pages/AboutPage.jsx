import { Link } from "react-router-dom";
import PageHeader from "../components/PageHeader.jsx";

const TOOLS = [
  { to: "/weather", title: "Weather by date", text: "Pick any park and dates for a forecast or a climate estimate, day by day." },
  { to: "/history", title: "Weather history", text: "Daily weather observed at each park from 2015 to 2025." },
  { to: "/best-time", title: "Best time to visit", text: "Twelve months side by side for one park, scored for each activity." },
  { to: "/model-insights", title: "How the estimates are made", text: "The climate models behind ParkWise and how accurate they are." },
];

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <PageHeader title="About ParkWise">
        ParkWise helps you choose a U.S. national park and a hike for your trip. Tell us when you're going, where you're
        starting from and what you want to do, and we rank all 63 national parks for you.
      </PageHeader>

      <section className="mt-10">
        <h2 className="text-2xl font-bold">How parks are ranked</h2>
        <ul className="mt-3 max-w-3xl list-disc space-y-2 pl-5 leading-relaxed text-ink-muted">
          <li>Every park gets a weather score for your month and activity, from eleven years of daily weather.</li>
          <li>Scenery, wildlife, temperature and distance count only if you pick them. The match score (0–100) blends the parts you chose.</li>
          <li>Parks that can't work for your trip are left out, for example when no campground is open that month or the weather is poor. You can always see why.</li>
          <li>Distances are straight-line miles from the city centre, not driving distances.</li>
        </ul>
      </section>

      <section className="mt-10">
        <h2 className="text-2xl font-bold">More weather tools</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {TOOLS.map((tool) => (
            <Link key={tool.to} to={tool.to} className="rounded-2xl border border-line bg-paper-raised p-5 transition-colors hover:border-lichen">
              <h3 className="text-lg font-bold">{tool.title} →</h3>
              <p className="mt-1 text-[15px] text-ink-muted">{tool.text}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-10 max-w-3xl">
        <h2 className="text-2xl font-bold">Data sources</h2>
        <p className="mt-3 leading-relaxed text-ink-muted">
          Park information, photos, campgrounds and trail descriptions come from the National Park Service Data API.
          Weather comes from Open-Meteo. Mount Rainier route lines come from the Washington State Trails Database
          (Recreation and Conservation Office); they are provisional and for information only, not navigation. Base maps:
          USGS The National Map and © OpenStreetMap contributors. Hike difficulty is a project rule, not an NPS rating.
          Always check current conditions with the National Park Service before you go. ParkWise is a student project and
          is not affiliated with the National Park Service.
        </p>
      </section>
    </div>
  );
}
