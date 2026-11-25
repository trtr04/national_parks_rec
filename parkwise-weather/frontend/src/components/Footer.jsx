import { Link } from "react-router-dom";
import BackendStatus from "./BackendStatus.jsx";

const FOOTER_LINKS = [
  { to: "/about", label: "About ParkWise" },
  { to: "/weather", label: "Weather by date" },
  { to: "/history", label: "Weather history" },
];

export default function Footer() {
  return (
    <footer className="border-t border-line bg-paper-raised">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 sm:px-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-xl space-y-2">
          <BackendStatus />
          <p className="text-sm text-ink-muted">
            Weather data from Open-Meteo. Park information from the National Park Service.
            Suitability scores are planning guidance, not safety advice: check NPS alerts and
            trail conditions before you go.
          </p>
        </div>
        <div className="space-y-2 text-sm md:text-right">
          <nav aria-label="More" className="flex flex-wrap gap-x-4 gap-y-1 md:justify-end">
            {FOOTER_LINKS.map((link) => (
              <Link key={link.to} to={link.to} className="font-medium text-sky underline-offset-2 hover:underline">
                {link.label}
              </Link>
            ))}
          </nav>
          <p className="text-ink-muted">ParkWise, an AI Collective project</p>
        </div>
      </div>
    </footer>
  );
}
