"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { ytParse, ytKind } = require("../ytparse.js");
const V = "dQw4w9WgXcQ";
const videoForms = [
  `https://www.youtube.com/watch?v=${V}`, `https://youtube.com/watch?v=${V}&t=90s`, `https://m.youtube.com/watch?feature=share&v=${V}`,
  `https://youtu.be/${V}`, `https://youtu.be/${V}?si=abc123`, `https://www.youtube.com/embed/${V}`, `https://www.youtube.com/shorts/${V}`,
  `https://www.youtube.com/live/${V}`, `https://youtube.com/live/${V}?feature=share`, `https://www.youtube.com/live/${V}?si=XyZ`,
  `https://music.youtube.com/watch?v=${V}`, `https://www.youtube-nocookie.com/embed/${V}`, `https://www.youtube.com/v/${V}`,
  `https://www.youtube.com/watch?v=${V}&list=PLabcdefghijklmnop&index=3`, `  https://youtu.be/${V}  `, `<https://youtu.be/${V}>`, V
];
test("every common single-video link form, including live and ex-live, gives the video id", () => {
  videoForms.forEach(u => { const p = ytParse(u); assert.deepEqual(p, { id: V, pl: false }, u); assert.equal(ytKind(u), "One shot", u); assert.deepEqual(ytParse(u, "One shot"), { id: V, pl: false }, u); });
});
test("playlist links and ids", () => {
  const L = "PLabcdefghijklmnop12";
  assert.deepEqual(ytParse(`https://www.youtube.com/playlist?list=${L}`), { id: L, pl: true });
  assert.deepEqual(ytParse(`https://www.youtube.com/watch?v=${V}&list=${L}`, "Playlist"), { id: L, pl: true });
  assert.deepEqual(ytParse(L, "Playlist"), { id: L, pl: true });
  assert.deepEqual(ytParse(L), { id: L, pl: true });
  assert.equal(ytKind(`https://www.youtube.com/playlist?list=${L}`), "Playlist");
});
test("a playlist link in a One shot box is still understood so the box check can explain it", () => {
  assert.deepEqual(ytParse("https://www.youtube.com/playlist?list=PLabcdefghijklmnop12", "One shot"), { id: "PLabcdefghijklmnop12", pl: true });
});
test("garbage is rejected", () => {
  ["", "hello", "https://example.com/watch?v=short", "https://www.youtube.com/", "https://www.youtube.com/live/short", null, undefined].forEach(u => assert.equal(ytParse(u), null, String(u)));
  assert.equal(ytParse(V, "Playlist"), null);
});
