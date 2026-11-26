import { useEffect, useRef } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";

export const LINKS = [
  // "Find a park" stays highlighted along the whole journey: results, park pages and hikes.
  { to: "/", label: "Find a park", end: true, also: ["/find", "/parks/", "/trails"] },
  { to: "/compare", label: "Compare" },
  { to: "/best-time", label: "Best time" },
  { to: "/model-insights", label: "Model insights" },
];

function Wordmark() {
  return (
    <Link to="/" className="flex shrink-0 items-center gap-2.5 text-ink" aria-label="ParkWise home">
      <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="var(--color-spruce)" />
        <circle cx="22" cy="10" r="4" fill="#E8C77E" />
        <path d="M3 26 L12 13 L17 19 L21 15 L29 26 Z" fill="var(--color-paper)" />
      </svg>
      <span className="font-display text-xl font-bold leading-none">ParkWise</span>
    </Link>
  );
}

/**
 * The tabs are always on screen: beside the wordmark on wide screens, in their own row
 * on phones. The bar's height is published as --nav-h so pinned page tabs sit just below it.
 */
export default function Navbar() {
  const location = useLocation();
  const header = useRef(null);

  useEffect(() => {
    const el = header.current;
    const publish = () => document.documentElement.style.setProperty("--nav-h", `${el.offsetHeight}px`);
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const isOn = (link, isActive) => isActive || (link.also ?? []).some((path) => location.pathname.startsWith(path));
  const tabClass = (on) =>
    `block whitespace-nowrap rounded-lg px-1.5 py-1.5 text-[13px] font-medium transition-colors min-[400px]:px-2.5 min-[400px]:text-sm sm:px-3 sm:py-2 sm:text-[15px] ${
      on ? "bg-spruce text-paper" : "text-ink-muted hover:bg-line/60 hover:text-ink"
    }`;

  return (
    <header ref={header} className="sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur">
      <nav
        className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-2.5 sm:px-6 md:flex-row md:items-center md:justify-between md:gap-4 md:py-3"
        aria-label="Main"
      >
        <Wordmark />
        <ul className="flex justify-between gap-0.5 overflow-x-auto md:justify-end md:gap-1">
          {LINKS.map((link) => (
            <li key={link.to} className="shrink-0">
              <NavLink to={link.to} end={link.end} className={({ isActive }) => tabClass(isOn(link, isActive))}>
                {link.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
