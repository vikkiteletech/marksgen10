/* ConceptHub YouTube link reader (v8.3).
   Accepts every common way a video or playlist link is written, including live streams and finished
   ("ex-live") streams, which use youtube.com/live/<id>. Pure function, no browser needed, so it is unit tested. */
(function (root) {
"use strict";
const ID = "[A-Za-z0-9_-]{11}";
const VIDEO_PATTERNS = [
  new RegExp("[?&]v=(" + ID + ")(?![\\w-])"),
  new RegExp("youtu\\.be/(" + ID + ")(?![\\w-])", "i"),
  new RegExp("youtube(?:-nocookie)?\\.com/(?:embed|shorts|live|v|e|watch)/(" + ID + ")(?![\\w-])", "i")
];
const BARE_VIDEO = new RegExp("^(" + ID + ")$");
const LIST = /[?&]list=([A-Za-z0-9_-]+)/;
const BARE_LIST = /^(?:PL|UU|OLAK5uy_|RD|FL|LL)[A-Za-z0-9_-]{10,}$/;

function clean(u) { return String(u == null ? "" : u).trim().replace(/^<|>$/g, "").replace(/&amp;/g, "&"); }
function videoId(u) { u = clean(u); for (const re of VIDEO_PATTERNS) { const m = u.match(re); if (m) return m[1]; } const b = u.match(BARE_VIDEO); return b ? b[1] : null; }
function listId(u) { u = clean(u); const m = u.match(LIST); if (m) return m[1]; return BARE_LIST.test(u) ? u : null; }

/* kind: "Playlist" forces a playlist id. Anything else lets the link decide: a link that names a single
   video is a video (even if it also carries &list=), otherwise a link with list= is a playlist.
   Returns { id, pl } or null. */
function ytParse(u, kind) {
  const v = videoId(u), l = listId(u);
  if (kind === "Playlist") return l ? { id: l, pl: true } : null;
  if (v) return { id: v, pl: false };
  return l ? { id: l, pl: true } : null;
}
/* what the link looks like, for choosing a box automatically */
function ytKind(u) { const p = ytParse(u); return p ? (p.pl ? "Playlist" : "One shot") : null; }

const api = { ytParse, ytKind, videoId, listId };
if (typeof module === "object" && module.exports) module.exports = api; else root.CHYT = api;
})(typeof window !== "undefined" ? window : this);
