/* OnlyBoards Bundles: the one catalog shared by the browser (window.BCAT) and the AI endpoint (require("../bundlecat.js")).
   Subjects, the sections inside each subject bundle, and the five answer-writing templates with their built-in rules. */
(function (root) {
"use strict";
const SUBJECTS = ["Mathematics", "Science", "Social Science"];
const SHORT = { Mathematics: "Maths", Science: "Science", "Social Science": "SST" };

/* every section a file can be uploaded into. s = subjects it applies to, ch = usually one file per chapter */
const SECTIONS = [
  { k: "short_notes", n: "1-2 page chapter notes", d: "Every chapter on 1 or 2 pages. Perfect for last-minute revision.", s: SUBJECTS, ch: true },
  { k: "topper_notes", n: "Topper handwritten notes", d: "Notes written the way a board topper writes them.", s: SUBJECTS, ch: true },
  { k: "formula_sheet", n: "Formula sheet", d: "Every formula in one place.", s: ["Mathematics", "Science"] },
  { k: "theorems", n: "Theorem and proof sheet", d: "All NCERT theorems with proofs in board format.", s: ["Mathematics"] },
  { k: "diagram_sheet", n: "Biology diagram sheet", d: "Every diagram with the labels examiners look for.", s: ["Science"] },
  { k: "reactions", n: "Chemical reactions and compound names", d: "Balanced equations with compound names, grouped by type.", s: ["Science"] },
  { k: "dates_terms", n: "Important dates, terms and names", d: "The facts that fetch direct marks.", s: ["Social Science"] },
  { k: "mapwork", n: "Map work sheet", d: "All map items with locations to practise.", s: ["Social Science"] },
  { k: "unskippable", n: "Unskippable topics with weightage and priority", d: "What to study first and what you cannot afford to skip.", s: SUBJECTS },
  { k: "top_questions", n: "Top questions", d: "The questions that keep coming back.", s: SUBJECTS, ch: true },
  { k: "top_competency", n: "Top competency-based questions", d: "Case-based and application questions most likely to appear.", s: SUBJECTS, ch: true },
  { k: "sample_papers", n: "Sample papers with strict CBSE marking scheme", d: "Solved the way CBSE marks, step by step.", s: SUBJECTS },
  { k: "pyq", n: "Previous year question papers", d: "Board papers to practise on.", s: SUBJECTS },
  { k: "common_mistakes", n: "Common mistakes per chapter", d: "Where students lose marks, chapter by chapter.", s: SUBJECTS, ch: true },
  { k: "approach", n: "Solution building and thinking approach", d: "How to think through a question, chapter by chapter.", s: SUBJECTS, ch: true },
  { k: "mocks", n: "5 mock tests", d: "Five full mock papers.", s: SUBJECTS },
  { k: "tpl_numerical", n: "Answer template: numerical style", d: "The Given, Formula, Substitution, Answer layout. Includes the AI answer checker.", s: ["Mathematics", "Science"], tpl: "numerical" },
  { k: "tpl_maths", n: "Answer template: maths answers", d: "How to lay out maths answers for full marks. Includes the AI answer checker.", s: ["Mathematics"], tpl: "maths" },
  { k: "tpl_biology", n: "Answer template: biology answers", d: "Definition, labelled diagram, points, example. Includes the AI answer checker.", s: ["Science"], tpl: "biology" },
  { k: "tpl_chemistry", n: "Answer template: chemistry answers", d: "Equation, observation, reason, conclusion. Includes the AI answer checker.", s: ["Science"], tpl: "chemistry" },
  { k: "tpl_sst", n: "Answer template: SST answers", d: "Intro, points with keywords, conclusion. Includes the AI answer checker.", s: ["Social Science"], tpl: "sst" }
];

/* Built-in rules for the AI answer checker. The admin can paste their own text for any template; that text is used instead. */
const TEMPLATES = {
  numerical: {
    title: "Numerical style",
    layout: ["Given", "To find", "Formula", "Substitution", "Calculation", "Final answer with unit"],
    rules: "Write the answer in the standard numerical layout: 1) Given: list every value with its symbol and unit, converted to SI where needed. 2) To find: name the unknown. 3) Formula: write the formula first, before any numbers. 4) Substitution: put the values into the formula. 5) Calculation: show each line of working. 6) Final answer: state the number with the correct unit, underlined or boxed, and end with a one-line conclusion. A mark is given for the formula, for correct substitution, for the calculation and for the final answer with the unit."
  },
  maths: {
    title: "Maths answers",
    layout: ["Given / Assumption", "Formula or theorem used", "Step-by-step working", "Final answer", "Conclusion"],
    rules: "Write the answer in the CBSE maths layout: state what is given or assumed, name the formula, identity or theorem used, then show each step of working on its own line (one idea per line, with the reason in brackets for geometry and proofs). Draw and label a neat figure whenever the question involves geometry, constructions, heights and distances or graphs. End with the final answer stated clearly (with units where relevant) and a closing line such as 'Hence proved' or 'Hence, the required value is ...'. Method marks are given for every correct step, even if the final answer is wrong."
  },
  biology: {
    title: "Biology answers",
    layout: ["Definition or introduction", "Labelled diagram (if asked or useful)", "Points with biological keywords", "Example or function", "One-line conclusion"],
    rules: "Write the answer in the CBSE biology layout: start with a one-line definition or introduction, then give the answer in separate numbered points (as many points as the marks, usually one point per mark), each containing the key biological term from the NCERT text. Draw a neat, pencil, fully labelled diagram when the question asks for one or when it helps, with a heading and labels drawn with straight lines. Add an example where relevant and finish with a short conclusion. Marks are given for correct keywords, the diagram and its labels, and for matching the number of points to the marks."
  },
  chemistry: {
    title: "Chemistry answers",
    layout: ["Statement or definition", "Balanced chemical equation with state symbols", "Observation", "Reason / explanation", "Conclusion"],
    rules: "Write the answer in the CBSE chemistry layout: state the idea or definition, write the balanced chemical equation with state symbols and the conditions above the arrow, then the observation (colour, gas, precipitate, temperature change), then the reason with the name of the reaction type, and a one-line conclusion. Write formulae and compound names correctly (subscripts, charges). For numericals and for naming questions follow the same step-by-step discipline. Marks are given for the correct equation, balancing, state symbols, observation and reason."
  },
  sst: {
    title: "SST answers",
    layout: ["Introduction", "Points with keywords (headings underlined)", "Example, date or data", "Conclusion"],
    rules: "Write the answer in the CBSE social science layout: a one-line introduction, then separate points (as many points as the marks, about one point per mark) each beginning with an underlined keyword or sub-heading, with an example, date, name or data wherever possible, and a one-line conclusion. For map questions name and mark the places correctly. For long answers keep a clear order such as cause, event, effect. Marks are given for relevant points, keywords, facts and examples, not for length."
  }
};

const C = { SUBJECTS, SHORT, SECTIONS, TEMPLATES,
  sectionsFor: s => SECTIONS.filter(x => x.s.includes(s)),
  section: k => SECTIONS.find(x => x.k === k) || null,
  tplSubjects: t => SECTIONS.filter(x => x.tpl === t).flatMap(x => x.s)
};
if (typeof module !== "undefined" && module.exports) module.exports = C; else root.BCAT = C;
})(typeof window !== "undefined" ? window : globalThis);
