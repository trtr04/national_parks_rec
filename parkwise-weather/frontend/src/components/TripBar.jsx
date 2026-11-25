import { Link } from "react-router-dom";
import { tripSummary, writePrefs } from "../services/trip.js";

/** "July · from Seattle · Hiking · Edit trip", shown at the top of every page of the journey. */
export default function TripBar({ prefs, children }) {
  return (
    <div className="border-b border-line bg-paper-raised">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 text-sm sm:px-6">
        <span className="font-medium text-ink-muted">Your trip</span>
        <span className="font-semibold text-ink">{tripSummary(prefs)}</span>
        <Link to={`/?${writePrefs(prefs)}`} className="font-medium text-sky underline-offset-2 hover:underline">
          Edit trip
        </Link>
        {children && <span className="ml-auto flex items-center gap-3">{children}</span>}
      </div>
    </div>
  );
}
