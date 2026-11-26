import test from "node:test";
import assert from "node:assert/strict";
import "../src/format/format-controls.js";

const { normalize, collect, merge, limit } = globalThis.EdukorsFormat.colors;

test("custom colors: normalize accepts opaque hex and rgb only", () => {
  assert.equal(normalize("#ABC"), "#aabbcc");
  assert.equal(normalize("#12345678"), "");
  assert.equal(normalize("#123456ff"), "#123456");
  assert.equal(normalize("rgb(18, 52, 86)"), "#123456");
  assert.equal(normalize("rgba(18,52,86,0.5)"), "");
  assert.equal(normalize("rgb(18 52 86 / 100%)"), "#123456");
  assert.equal(normalize("red"), "");
});

test("custom colors: collect finds text, border, line and background colors, not the palette or shadows", () => {
  const html = `<p style="color:#123456;background-color:rgb(1,2,3)">a</p><div style="border:2px solid #abcdef;box-shadow:0 0 4px #999999"></div>
    <svg><path fill="#00ff00" stroke="#0000ff"/></svg><style>.a{background:linear-gradient(#111111,#222222)} .b{color:#ff0000} .c{border-top-color:#0a0a0a;color:#123456}</style>
    <span style="font-family:&quot;Arial&quot;;color:#fedcba"></span>`;
  const found = collect(html);
  assert.equal(found[0], "#123456", "the most used color comes first");
  assert.deepEqual([...found].sort(), ["#0000ff", "#00ff00", "#010203", "#0a0a0a", "#123456", "#abcdef", "#fedcba"]);
});

test("custom colors: merge keeps the saved order, adds new ones and drops unused ones past the limit", () => {
  assert.deepEqual(merge(["#111111", "#ffffff", "#222222"], ["#333333", "#111111"]), ["#111111", "#222222", "#333333"]);
  const saved = Array.from({ length: limit }, (_, i) => `#0000${String(i).padStart(2, "0")}`);
  const result = merge(saved, ["#abcdef", "#000001"]);
  assert.equal(result.length, limit);
  assert.ok(result.includes("#abcdef") && result.includes("#000001") && !result.includes("#000000"));
});
