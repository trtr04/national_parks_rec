import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation, useSearchParams } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import AboutPage from "./pages/AboutPage.jsx";
import BestTimePage from "./pages/BestTimePage.jsx";
import ComparePage from "./pages/ComparePage.jsx";
import FindParkPage from "./pages/FindParkPage.jsx";
import HistoryDashboard from "./pages/HistoryDashboard.jsx";
import HomePage from "./pages/HomePage.jsx";
import ModelInsightsPage from "./pages/ModelInsightsPage.jsx";
import NotFoundPage from "./pages/NotFoundPage.jsx";
import ParkPage from "./pages/ParkPage.jsx";
import TrailPage from "./pages/TrailPage.jsx";
import WeatherExplorer from "./pages/WeatherExplorer.jsx";

/** New page: start at the top. A link with #section (e.g. a park tab): scroll to it once it exists. */
function ScrollManager() {
  const { pathname, hash, state } = useLocation();
  useEffect(() => {
    if (state?.tabClick) return undefined; // switching tabs on the same page: the page handles scrolling
    if (!hash) {
      window.scrollTo(0, 0);
      return undefined;
    }
    let tries = 0;
    const timer = setInterval(() => {
      const target = document.getElementById(hash.slice(1));
      if (target || ++tries > 40) {
        clearInterval(timer);
        target?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 100);
    return () => clearInterval(timer);
  }, [pathname, hash]);
  return null;
}

/** The old trail finder lived at /trails?park=mora; its content is now on the park page. */
function OldTrailsRedirect() {
  const [params] = useSearchParams();
  const park = (params.get("park") || "mora").toLowerCase();
  return <Navigate to={`/parks/${encodeURIComponent(park)}#hikes`} replace />;
}

// The journey: Home -> Parks for your trip -> Park -> Hike, with Compare on the side.
export default function App() {
  return (
    <>
      <ScrollManager />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="find" element={<FindParkPage />} />
          <Route path="parks/:parkCode" element={<ParkPage />} />
          <Route path="trails" element={<OldTrailsRedirect />} />
          <Route path="trails/:trailId" element={<TrailPage />} />
          <Route path="compare" element={<ComparePage />} />
          <Route path="best-time" element={<BestTimePage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="weather" element={<WeatherExplorer />} />
          <Route path="history" element={<HistoryDashboard />} />
          <Route path="model-insights" element={<ModelInsightsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </>
  );
}
