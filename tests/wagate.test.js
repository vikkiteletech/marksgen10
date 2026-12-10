const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const src = fs.readFileSync(path.join(root, "wagate.js"), "utf8");
const html = fs.readFileSync(path.join(root, "app.html"), "utf8");

test("wagate takes every app helper from window.CH instead of assuming globals", () => {
  assert.match(src, /const \{[^}]*\bmodal\b[^}]*\bcloseModal\b[^}]*\} = CH;/);
  assert.doesNotMatch(src, /\bwaGet\(|\bwaSet\(/, "waGet/waSet are private to planner.js");
});
test("wagate covers every download action and is loaded with a fresh cache key", () => {
  for (const a of ["dl", "bndl", "dlres", "dlplan"]) assert.ok(src.includes(`[data-act="${a}"]`), a);
  assert.match(html, /wagate\.js\?v=wg3/);
});
test("the pop-up cannot be dismissed by Escape", () => {
  assert.match(src, /class="wag onb"/);
});

test("admin has a WhatsApp tab wired to adminwa.js", () => {
  const adm = fs.readFileSync(path.join(root, "admin.js"), "utf8");
  assert.match(adm, /"Students","WhatsApp"/);
  assert.match(html, /adminwa\.js\?v=wa1/);
  assert.match(fs.readFileSync(path.join(root, "adminwa.js"), "utf8"), /AX\.WhatsApp\s*=/);
});
