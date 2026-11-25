import { describe, expect, it } from "vitest";
import { readCompareParams } from "../pages/ComparePage.jsx";
import { mainReason } from "../pages/FindParkPage.jsx";
import { monthRanges } from "../pages/ParkPage.jsx";
import { readHikePrefs, readPrefs, trailScenery, tripDate, tripQuery, tripSummary, writePrefs } from "./trip.js";

describe("trip in the address bar", () => {
  it("takes the month from an exact date and keeps the date", () => {
    const prefs = readPrefs(new URLSearchParams("month=3&date=2027-07-10"));
    expect(prefs).toMatchObject({ month: 7, date: "2027-07-10" });
    expect(readPrefs(writePrefs(prefs))).toEqual(prefs);
  });

  it("ignores a malformed date", () => {
    expect(readPrefs(new URLSearchParams("month=5&date=next-week"))).toMatchObject({ month: 5, date: "" });
  });

  it("summarises the trip for the trip bar", () => {
    expect(tripSummary(readPrefs(new URLSearchParams("month=7&from=Seattle%2C+WA")))).toBe("July · from Seattle · Hiking");
    expect(tripSummary(readPrefs(new URLSearchParams("month=1&activity=camping")))).toBe("January · Camping");
  });

  it("carries hike choices only when given", () => {
    const prefs = readPrefs(new URLSearchParams("month=7"));
    expect(tripQuery(prefs)).toBe("month=7");
    expect(tripQuery(prefs, { level: "Easy", time: "up_to_2" })).toBe("month=7&level=Easy&time=up_to_2");
    expect(readHikePrefs(new URLSearchParams("level=Brutal"))).toEqual({ level: "Moderate", time: "2_to_4" });
  });
});

describe("tripDate", () => {
  const prefs = (month, date = "") => ({ month, date });
  it("uses the chosen date when it hasn't passed", () => {
    expect(tripDate(prefs(7, "2027-07-10"), "2027-06-01")).toBe("2027-07-10");
  });
  it("otherwise picks the 15th of the next occurrence of the month", () => {
    expect(tripDate(prefs(7), "2027-03-01")).toBe("2027-07-15");
    expect(tripDate(prefs(2), "2027-03-01")).toBe("2028-02-15");
    expect(tripDate(prefs(3), "2027-03-20")).toBe("2027-03-20");
  });
});

describe("helpers", () => {
  it("maps park scenery to trail scenery, with a default", () => {
    expect(trailScenery({ scenery: ["lakes_rivers", "meadows", "glaciers", "mountains", "caves"] })).toEqual([
      "lakes", "wildflowers", "mountain_views",
    ]);
    expect(trailScenery({ scenery: [] })).toEqual(["mountain_views"]);
  });

  it("leads a park card with the scenery reason when there is one", () => {
    const park = { reasons: ["July weather is excellent.", "Has the scenery you picked: Lakes.", "About 63 miles."] };
    expect(mainReason(park)).toBe("Has the scenery you picked: Lakes.");
    expect(mainReason({ reasons: ["July weather is good."], scenery: ["Lakes & rivers", "Forests"] })).toBe("Lakes & rivers · Forests");
    expect(mainReason({ reasons: ["July weather is good."], scenery: [] })).toBeNull();
  });

  it("describes open months as ranges", () => {
    const summer = [0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0].map(Boolean);
    expect(monthRanges(summer)).toBe("Jun–Sep");
    expect(monthRanges(Array(12).fill(true))).toBe("all year");
    expect(monthRanges([1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1].map(Boolean))).toBe("Nov–Feb");
    expect(monthRanges(Array(12).fill(false))).toBeNull();
  });

  it("reads compare links from the park finder", () => {
    const start = readCompareParams(new URLSearchParams("parks=MORA,olym,mora&date=2027-07-15&activity=camping"), "2027-01-01");
    expect(start).toEqual({ codes: ["mora", "olym"], date: "2027-07-15", activity: "camping" });
    expect(readCompareParams(new URLSearchParams("date=2020-01-01"), "2027-01-01").date).toBe("");
  });
});

describe("park page tabs", async () => {
  const { tabFromHash } = await import("../pages/ParkPage.jsx");
  it("opens the tab named in the address, else Weather", () => {
    expect(tabFromHash("#hikes")).toBe("hikes");
    expect(tabFromHash("#plan")).toBe("plan");
    expect(tabFromHash("")).toBe("weather");
    expect(tabFromHash("#nonsense")).toBe("weather");
  });
});
