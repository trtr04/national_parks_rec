import { Route, Routes } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import FindParkPage from "./pages/FindParkPage.jsx";
import TrailsPage from "./pages/TrailsPage.jsx";
import TrailPage from "./pages/TrailPage.jsx";
import WeatherExplorer from "./pages/WeatherExplorer.jsx";
import HistoryDashboard from "./pages/HistoryDashboard.jsx";
import ComparePage from "./pages/ComparePage.jsx";
import BestTimePage from "./pages/BestTimePage.jsx";
import ModelInsightsPage from "./pages/ModelInsightsPage.jsx";
import NotFoundPage from "./pages/NotFoundPage.jsx";

// One route per page in the brief. Layout wraps them with the navbar and footer.
export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<WeatherExplorer />} />
        <Route path="find" element={<FindParkPage />} />
        <Route path="trails" element={<TrailsPage />} />
        <Route path="trails/:trailId" element={<TrailPage />} />
        <Route path="history" element={<HistoryDashboard />} />
        <Route path="compare" element={<ComparePage />} />
        <Route path="best-time" element={<BestTimePage />} />
        <Route path="model-insights" element={<ModelInsightsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
