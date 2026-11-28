/*
 * Watch-time bookkeeping shared by the content script, the options page and
 * the unit tests. No chrome.* access here so it stays trivially testable.
 *
 * Storage shape (chrome.storage.local.watchTime):
 *   {
 *     days: {
 *       "2026-11-27": {
 *         total: 3600,                    // seconds watched this day
 *         channels: { "<key>": 1234 },    // seconds per channel key
 *         names:    { "<key>": "Name" },  // best-known display name
 *         videos:   { "<videoId>": { sec: 1234, title: "Title" } }
 *       }
 *     }
 *   }
 *
 * A channel key is the channel id when known, else the handle, else
 * "name:<lowercased name>" so name-only identities still aggregate.
 */
(function (root) {
  "use strict";

  if (root.YCB && root.YCB.watchtime) return;

  var KEEP_DAYS = 30;

  function text(value) {
    return value == null ? "" : String(value);
  }

  function squash(value) {
    return text(value).replace(/\s+/g, " ").trim();
  }

  /** Local-date key, not UTC: watching at 23:00 local must land on today. */
  function dayKey(now) {
    var date = now instanceof Date ? now : new Date(now || Date.now());
    var month = String(date.getMonth() + 1).padStart(2, "0");
    var day = String(date.getDate()).padStart(2, "0");
    return date.getFullYear() + "-" + month + "-" + day;
  }

  /** Stable identity for a live channel object {id, handle, name}. */
  function channelKeyOf(channel) {
    if (!channel || typeof channel !== "object") return null;
    if (channel.id) return text(channel.id);
    if (channel.handle) return text(channel.handle);
    var name = squash(channel.name).toLowerCase();
    return name ? "name:" + name : null;
  }

  /** Video title from the watch page's document title ("<t> - YouTube"). */
  function titleFromDocumentTitle(rawTitle) {
    var title = squash(rawTitle);
    if (!title) return "";
    var suffix = title.replace(/\s+-\s+YouTube\s*$/i, "");
    return suffix === title ? (title === "YouTube" ? "" : title) : squash(suffix);
  }

  function emptyDay() {
    return { total: 0, channels: {}, names: {}, videos: {} };
  }

  function normalizeDay(raw) {
    var day = emptyDay();
    if (!raw || typeof raw !== "object") return day;
    day.total = Number(raw.total) > 0 ? Math.floor(Number(raw.total)) : 0;
    if (raw.channels && typeof raw.channels === "object") {
      for (var key in raw.channels) {
        var seconds = Number(raw.channels[key]);
        if (key && seconds > 0) day.channels[key] = Math.floor(seconds);
      }
    }
    if (raw.names && typeof raw.names === "object") {
      for (var nameKey in raw.names) {
        var name = squash(raw.names[nameKey]);
        if (nameKey && name) day.names[nameKey] = name;
      }
    }
    if (raw.videos && typeof raw.videos === "object") {
      for (var videoId in raw.videos) {
        var video = raw.videos[videoId];
        if (!videoId || !video || typeof video !== "object") continue;
        var videoSeconds = Number(video.sec);
        if (!(videoSeconds > 0)) continue;
        day.videos[videoId] = { sec: Math.floor(videoSeconds), title: squash(video.title) };
      }
    }
    return day;
  }

  /** Coerce any stored value into the canonical shape. */
  function normalize(raw) {
    var out = { days: {} };
    var days = raw && typeof raw === "object" && raw.days && typeof raw.days === "object"
      ? raw.days
      : {};
    for (var key in days) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(key)) out.days[key] = normalizeDay(days[key]);
    }
    return out;
  }

  /** Add watched seconds to one day, in place. Returns the day. */
  function addSeconds(days, key, channelKey, videoId, seconds, channelName, videoTitle) {
    var add = Number(seconds);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text(key)) || !(add > 0)) return days || {};
    var day = days[key] || emptyDay();
    add = Math.floor(add);
    day.total += add;
    if (channelKey) {
      day.channels[channelKey] = (Number(day.channels[channelKey]) || 0) + add;
      var name = squash(channelName);
      if (name) day.names[channelKey] = name;
    }
    if (videoId) {
      var video = day.videos[videoId] || { sec: 0, title: "" };
      video.sec += add;
      var title = squash(videoTitle);
      if (title) video.title = title;
      day.videos[videoId] = video;
    }
    days[key] = day;
    return days;
  }

  /** Keep only the newest keepDays day keys. Mutates and returns days. */
  function prune(days, keepDays) {
    if (!days || typeof days !== "object") return days || {};
    var limit = keepDays > 0 ? keepDays : KEEP_DAYS;
    var keys = Object.keys(days).sort();
    while (keys.length > limit) {
      delete days[keys.shift()];
    }
    return days;
  }

  /** Total seconds watched on one day (0 when absent). */
  function secondsForDay(days, key) {
    var day = days && typeof days === "object" ? days[key] : null;
    return day && Number(day.total) > 0 ? Math.floor(day.total) : 0;
  }

  /** Per-channel totals across every stored day: [{key, name, today, all}]. */
  function channelTotals(days, todayKey) {
    var out = {};
    var keys = Object.keys(days || {}).sort();
    for (var i = 0; i < keys.length; i += 1) {
      var day = days[keys[i]];
      var isToday = keys[i] === todayKey;
      for (var key in day.channels) {
        var row = out[key] || (out[key] = { key: key, name: key, today: 0, all: 0 });
        row.all += day.channels[key];
        if (isToday) row.today += day.channels[key];
        var name = day.names && day.names[key];
        if (name) row.name = name;
      }
    }
    return Object.keys(out).map(function (key) { return out[key]; });
  }

  /** Per-video totals for one day, newest list first: [{id, title, sec}]. */
  function videoTotals(days, dayKeyToUse) {
    var day = days && typeof days === "object" ? days[dayKeyToUse] : null;
    var out = [];
    if (!day || !day.videos) return out;
    for (var id in day.videos) {
      out.push({ id: id, title: day.videos[id].title || "", sec: day.videos[id].sec });
    }
    out.sort(function (a, b) { return b.sec - a.sec; });
    return out;
  }

  /** Human duration: 1h 23m, 12m 30s, 45s. */
  function formatDuration(totalSeconds) {
    var seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    var hours = Math.floor(seconds / 3600);
    var minutes = Math.floor((seconds % 3600) / 60);
    var rest = seconds % 60;
    if (hours > 0) return minutes ? hours + "h " + minutes + "m" : hours + "h";
    if (minutes > 0) return rest ? minutes + "m " + rest + "s" : minutes + "m";
    return seconds + "s";
  }

  root.YCB = root.YCB || {};
  root.YCB.watchtime = {
    KEEP_DAYS: KEEP_DAYS,
    dayKey: dayKey,
    channelKeyOf: channelKeyOf,
    titleFromDocumentTitle: titleFromDocumentTitle,
    emptyDay: emptyDay,
    normalize: normalize,
    normalizeDay: normalizeDay,
    addSeconds: addSeconds,
    prune: prune,
    secondsForDay: secondsForDay,
    channelTotals: channelTotals,
    videoTotals: videoTotals,
    formatDuration: formatDuration
  };
})(typeof globalThis !== "undefined" ? globalThis : self);
