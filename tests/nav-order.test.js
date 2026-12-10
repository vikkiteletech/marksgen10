const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
test("sidebar order: Home, Study materials, Bundles, Plan and track, Analyze, then the rest", () => {
  const line = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8").split("\n").find(l => l.startsWith("const NAV="));
  const order = [...line.matchAll(/\{(?:r:"([^"]+)"|g:"([^"]+)")/g)].map(m => m[1] || m[2]);
  assert.deepStrictEqual(order.slice(0, 5), ["home", "Study materials", "Bundles", "Plan and track", "Analyze"]);
  assert.deepStrictEqual(order.slice(5), ["CBSE", "Subjects", "AI tools", "Help"]);
});
