import { describe, expect, it } from "vitest";
import { formatHours } from "../components/TrailBits.jsx";
import { routeNotes } from "./TrailPage.jsx";
import { milesBetween, readTrailPrefs, writeTrailPrefs } from "./TrailsPage.jsx";

describe("trail finder address bar", () => {
  it("starts from the prototype's defaults", () => {
    expect(readTrailPrefs(new URLSearchParams())).toEqual({
      park: "mora", level: "Moderate", time: "2_to_4", scenery: ["mountain_views"], city: "Seattle",
    });
  });

  it("round-trips choices, including no scenery at all", () => {
    const prefs = { park: "mora", level: "Hard", time: "over_4", scenery: [], city: "Tacoma" };
    expect(readTrailPrefs(writeTrailPrefs(prefs))).toEqual(prefs);
  });

  it("ignores values it doesn't know", () => {
    const prefs = readTrailPrefs(new URLSearchParams("level=Extreme&time=all_day&scenery=lakes,volcanoes&from=Paris"));
    expect(prefs).toMatchObject({ level: "Moderate", time: "2_to_4", scenery: ["lakes"], city: "Seattle" });
  });
});

describe("helpers", () => {
  it("measures straight-line miles", () => {
    // Seattle to Mount Rainier's centre is about 63 miles.
    expect(Math.round(milesBetween([47.6062, -122.3321], [46.78586, -121.73671]))).toBe(63);
  });

  it("formats hiking time", () => {
    expect(formatHours(0.9)).toBe("54 min");
    expect(formatHours(1)).toBe("1 hour");
    expect(formatHours(2.5)).toBe("2.5 hours");
  });
});

describe("routeNotes", () => {
  it("says when a trail has no route line", () => {
    expect(routeNotes({ route: null, attribute_note: null })[0]).toMatch(/not mapped yet/);
  });

  it("warns that unverified lines are not for navigation, and keeps extra notes", () => {
    const notes = routeNotes({
      route: { properties: { geometry_verified: false, geometry_source: "WA trails", route_note: "Two pieces." } },
      attribute_note: "Distance from NPS.",
    });
    expect(notes).toHaveLength(3);
    expect(notes[0]).toMatch(/WA trails.*Do not use it for navigation/);
  });

  it("has nothing to say about a verified line", () => {
    expect(routeNotes({ route: { properties: { geometry_verified: true } }, attribute_note: null })).toEqual([]);
  });
});
