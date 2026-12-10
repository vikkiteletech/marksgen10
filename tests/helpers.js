"use strict";
/* Shared fixtures for the planner/engine tests. Pure Node, no browser, no network. */
const path = require("path");
const E = require(path.join(__dirname, "..", "engine.js"));

const SUBJECTS = ["Mathematics", "Science", "Social Science"];

/* n chapters per subject, stable ids, NCERT-like positions */
function makeChapters(n = 4) {
  const out = []; let id = 1;
  SUBJECTS.forEach(s => { for (let i = 1; i <= n; i++) out.push({ id: id++, subject: s, name: s.slice(0, 3) + " ch" + i, pos: i, marks: 5, level: "Moderate" }); });
  return out;
}

/* Every chapter gets notes + a one-shot video + practice PDFs unless the caller overrides. */
function fullContent(chapters, over) {
  const c = {};
  chapters.forEach(ch => { c[ch.id] = Object.assign({ notes: true, video: true, mindmap: true, pyq: true, sample: true, videos: [{ id: ch.id, mins: 60 }] }, over && over[ch.id]); });
  return c;
}

function makeInput(opts = {}) {
  const chapters = opts.chapters || makeChapters(opts.n || 4);
  const content = opts.content || fullContent(chapters);
  const ticks = opts.ticks || {};
  const attempts = opts.attempts || [];
  const quizzes = opts.quizzes || [], mocks = opts.mocks || [];
  const st = {};
  chapters.forEach(c => { st[c.id] = E.chapterState({ ticks: id => ticks[id] || {}, content: id => content[id] || {}, quizzes, mocks, attempts }, c); });
  return Object.assign({
    today: "2026-12-01", examStart: "2027-02-17", exam: {}, subjects: SUBJECTS.slice(), chapters, st, content, ticks, attempts,
    hours: 4, start: "16:00", feel: {}, prio: {}, vpref: {}, defaultPlaylist: false, done: {}, missed: {}, locked: {}, usedToday: 0,
    mistakes: [], fullMocks: {}, todaySubjects: null, pace: {}
  }, opts.inp || {});
}

const kindOf = t => t.kind || t.type;
const allTasks = res => Object.keys(res.days).sort().flatMap(d => (res.days[d].tasks || []).filter(t => t.type !== "break").map(t => Object.assign({ day: d }, t)));
module.exports = { E, SUBJECTS, makeChapters, fullContent, makeInput, kindOf, allTasks };
