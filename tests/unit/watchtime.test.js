import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const matchingSource = readFileSync(new URL("../../src/shared/matching.js", import.meta.url), "utf8");
const profilesSource = readFileSync(new URL("../../src/shared/profiles.js", import.meta.url), "utf8");
const watchtimeSource = readFileSync(new URL("../../src/shared/watchtime.js", import.meta.url), "utf8");
const sandbox = { URL };
vm.createContext(sandbox);
vm.runInContext(matchingSource, sandbox, { filename: "matching.js" });
vm.runInContext(profilesSource, sandbox, { filename: "profiles.js" });
vm.runInContext(watchtimeSource, sandbox, { filename: "watchtime.js" });
const wt = sandbox.YCB.watchtime;
const p = sandbox.YCB.profiles;

test("dayKey uses the local date", () => {
  const evening = new Date(2026, 10, 27, 23, 30, 0);
  assert.equal(wt.dayKey(evening), "2026-11-27");
  const justAfterMidnight = new Date(2026, 0, 3, 0, 5, 0);
  assert.equal(wt.dayKey(justAfterMidnight), "2026-01-03");
});

test("addSeconds accumulates total, channel and video on one day", () => {
  const days = {};
  wt.addSeconds(days, "2026-11-27", "UCabc", "vid1", 60, "Example", "Title One");
  wt.addSeconds(days, "2026-11-27", "UCabc", "vid1", 30, "Example", "Title One");
  wt.addSeconds(days, "2026-11-27", "name:other", "vid2", 10, "Other", "Title Two");
  const day = days["2026-11-27"];
  assert.equal(day.total, 100);
  assert.equal(day.channels["UCabc"], 90);
  assert.equal(day.channels["name:other"], 10);
  assert.equal(day.videos.vid1.sec, 90);
  assert.equal(day.videos.vid1.title, "Title One");
  assert.equal(day.names["UCabc"], "Example");
});

test("addSeconds ignores invalid input", () => {
  const days = { "2026-11-27": wt.emptyDay() };
  wt.addSeconds(days, "2026-11-27", "garbage", "UCabc", "vid1", 60, "Example", "");
  wt.addSeconds(days, "2026-11-27", "UCabc", "vid1", 0, "Example", "");
  wt.addSeconds(days, "2026-11-27", "UCabc", "vid1", -5, "Example", "");
  assert.equal(days["2026-11-27"].total, 0);
  assert.equal(Object.keys(days["2026-11-27"].channels).length, 0);
});

test("normalize coerces malformed stored shapes", () => {
  const normalized = wt.normalize({
    days: {
      "2026-11-27": { total: "90", channels: { UCabc: "30", bad: "x" }, videos: { v1: { sec: "25", title: " t " }, broken: 5 } },
      "not-a-key": { total: 999 }
    }
  });
  const day = normalized.days["2026-11-27"];
  assert.equal(day.total, 90);
  assert.equal(day.channels.UCabc, 30);
  assert.equal(day.channels.bad, undefined);
  assert.equal(day.videos.v1.sec, 25);
  assert.equal(day.videos.v1.title, "t");
  assert.equal(normalized.days["not-a-key"], undefined);
});

test("prune keeps only the newest day keys", () => {
  const days = {};
  for (let i = 1; i <= 40; i += 1) {
    days["2026-01-" + String(i).padStart(2, "0")] = wt.emptyDay();
  }
  wt.prune(days, 30);
  assert.equal(Object.keys(days).length, 30);
  assert.equal("2026-01-01" in days, false);
  assert.equal("2026-01-10" in days, false);
  assert.equal("2026-01-11" in days, true);
  assert.equal("2026-01-40" in days, true);
});

test("secondsForDay returns 0 for absent days", () => {
  const days = { "2026-11-27": { total: 125, channels: {}, names: {}, videos: {} } };
  assert.equal(wt.secondsForDay(days, "2026-11-27"), 125);
  assert.equal(wt.secondsForDay(days, "2026-11-26"), 0);
  assert.equal(wt.secondsForDay(null, "2026-11-27"), 0);
});

test("channelTotals aggregates per channel and names them", () => {
  const days = {
    "2026-11-26": { total: 100, channels: { UCabc: 100 }, names: { UCabc: "Example" }, videos: {} },
    "2026-11-27": { total: 50, channels: { UCabc: 30, name: 20 }, names: { UCabc: "Example", name: "Name Only" }, videos: {} }
  };
  const totals = wt.channelTotals(days, "2026-11-27");
  const byKey = Object.fromEntries(totals.map((row) => [row.key, row]));
  assert.equal(byKey.UCabc.today, 30);
  assert.equal(byKey.UCabc.all, 130);
  assert.equal(byKey.UCabc.name, "Example");
  assert.equal(byKey.name.today, 20);
  assert.equal(byKey.name.all, 20);
  assert.equal(byKey.name.name, "Name Only");
});

test("videoTotals lists one day's videos longest first", () => {
  const days = {
    "2026-11-27": {
      total: 30,
      channels: {},
      names: {},
      videos: { v1: { sec: 10, title: "Short watch" }, v2: { sec: 20, title: "Long watch" } }
    },
    "2026-11-26": { total: 99, channels: {}, names: {}, videos: { v0: { sec: 99, title: "Yesterday" } } }
  };
  const totals = wt.videoTotals(days, "2026-11-27");
  assert.equal(totals.length, 2);
  assert.equal(totals[0].id, "v2");
  assert.equal(totals[1].id, "v1");
});

test("formatDuration renders human durations", () => {
  assert.equal(wt.formatDuration(45), "45s");
  assert.equal(wt.formatDuration(60), "1m");
  assert.equal(wt.formatDuration(90), "1m 30s");
  assert.equal(wt.formatDuration(3600), "1h");
  assert.equal(wt.formatDuration(4980), "1h 23m");
  assert.equal(wt.formatDuration(0), "0s");
});

test("channelKeyOf prefers id, then handle, then name", () => {
  assert.equal(wt.channelKeyOf({ id: "UCabc", handle: "@a", name: "A" }), "UCabc");
  assert.equal(wt.channelKeyOf({ id: null, handle: "@a", name: "A" }), "@a");
  assert.equal(wt.channelKeyOf({ id: null, handle: null, name: "  A  B " }), "name:a b");
  assert.equal(wt.channelKeyOf(null), null);
});

test("titleFromDocumentTitle strips the YouTube suffix", () => {
  assert.equal(wt.titleFromDocumentTitle("Some Video - YouTube"), "Some Video");
  assert.equal(wt.titleFromDocumentTitle("Just a title"), "Just a title");
  assert.equal(wt.titleFromDocumentTitle("YouTube"), "");
});

test("profiles carry a non-negative timeLimitMinutes", () => {
  const profiles = p.migrate({
    profiles: [
      { id: "a", name: "Study", channels: [], timeLimitMinutes: 120 },
      { id: "b", name: "None", channels: [] },
      { id: "c", name: "Bad", channels: [], timeLimitMinutes: -5 }
    ]
  });
  assert.equal(profiles[0].timeLimitMinutes, 120);
  assert.equal(profiles[1].timeLimitMinutes, 0);
  assert.equal(profiles[2].timeLimitMinutes, 0);
  const fresh = p.newProfile("Temp");
  assert.equal(fresh.timeLimitMinutes, 0);
});
