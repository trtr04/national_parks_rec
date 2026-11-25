import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

/** Route colours by difficulty; the selected trail is drawn in sun yellow on a dark casing. */
export const LINE_COLORS = { Easy: "#4fa62f", Moderate: "#2d7aa8", Hard: "#14361f" };
const SELECTED = "#ffd84a";
const CASING = "#14361f";

/**
 * Topographic map of a park's trails. Every route line and trailhead dot is clickable.
 *
 *   routes      GeoJSON FeatureCollection; each feature has properties.trail_id
 *   trails      [{trail_id, trail_name, difficulty, latitude, longitude}]
 *   selectedId  trail to highlight and zoom to (optional)
 *   onSelect    called with a trail_id when a line or dot is clicked
 */
export default function TrailMap({ routes, trails, selectedId = null, onSelect, height = 520 }) {
  const box = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  const select = useRef(onSelect);
  select.current = onSelect;

  useEffect(() => {
    const m = L.map(box.current, { scrollWheelZoom: false, zoomControl: true });
    const topo = L.tileLayer("https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 16,
      attribution: "USGS The National Map",
    }).addTo(m);
    const street = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "© OpenStreetMap contributors",
    });
    L.control.layers({ "Topographic map": topo, "Street map": street }, null, { collapsed: true }).addTo(m);
    L.control.scale({ imperial: true, metric: false }).addTo(m);
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    layer.current?.remove();
    const group = L.featureGroup().addTo(m);
    layer.current = group;
    const byId = Object.fromEntries(trails.map((t) => [t.trail_id, t]));
    const open = (id) => () => select.current?.(id);

    // Draw the selected trail last so it sits on top.
    const features = [...(routes?.features ?? [])].sort(
      (a, b) => (a.properties.trail_id === selectedId) - (b.properties.trail_id === selectedId),
    );
    let focus = null;
    features.forEach((feature) => {
      const id = feature.properties.trail_id;
      const trail = byId[id];
      const chosen = id === selectedId;
      const color = chosen ? SELECTED : LINE_COLORS[trail?.difficulty] ?? "#777";
      [
        { color: chosen ? CASING : "#ffffff", weight: chosen ? 10 : 8 },
        { color, weight: chosen ? 6 : 4 },
      ].forEach((style) => {
        const line = L.geoJSON(feature, { style: { ...style, opacity: 1 } })
          .bindTooltip(trail?.trail_name ?? id, { sticky: true })
          .on("click", open(id))
          .addTo(group);
        if (chosen) focus = line;
      });
    });

    trails.forEach((t) => {
      if (t.latitude == null || t.longitude == null) return;
      const chosen = t.trail_id === selectedId;
      L.circleMarker([t.latitude, t.longitude], {
        radius: chosen ? 9 : 6,
        color: chosen ? CASING : "#ffffff",
        weight: 2,
        fillColor: chosen ? SELECTED : LINE_COLORS[t.difficulty] ?? "#777",
        fillOpacity: 1,
      })
        .bindTooltip(t.trail_name)
        .on("click", open(t.trail_id))
        .addTo(group);
    });

    const chosenTrail = byId[selectedId];
    if (focus) m.fitBounds(focus.getBounds(), { padding: [40, 40], maxZoom: 15 });
    else if (chosenTrail?.latitude != null) m.setView([chosenTrail.latitude, chosenTrail.longitude], 13);
    else if (group.getLayers().length) m.fitBounds(group.getBounds(), { padding: [30, 30] });
  }, [routes, trails, selectedId]);

  return (
    <div className="relative isolate overflow-hidden rounded-2xl border border-line">
      <div ref={box} style={{ height }} className="z-0" role="region" aria-label="Trail map" />
      <div className="pointer-events-none absolute bottom-3 left-3 z-[500] rounded-lg bg-paper-raised/95 px-3 py-2 text-xs text-ink shadow">
        <p className="mb-1 font-semibold">Trail difficulty</p>
        {Object.entries(LINE_COLORS).map(([label, color]) => (
          <p key={label} className="flex items-center gap-2">
            <span className="inline-block h-1.5 w-7 rounded" style={{ background: color }} aria-hidden="true" />
            {label}
          </p>
        ))}
        {selectedId && (
          <p className="flex items-center gap-2">
            <span className="inline-block h-1.5 w-7 rounded outline outline-2 outline-spruce-deep" style={{ background: SELECTED }} aria-hidden="true" />
            This trail
          </p>
        )}
      </div>
    </div>
  );
}
