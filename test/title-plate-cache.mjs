import assert from "node:assert/strict";
// The test runs the actual painter with a controlled font-set lifecycle.
const fonts = new EventTarget();
fonts.status = "loaded";
globalThis.document = { fonts, createElement: () => ({ getContext: () => ({}) }) };
const { drawTitlePlate, titleFontStamp } = await import("../web/js/titles.js");
const calls = [], ops = [];
let measured = 18.25;
const g = {
  measureText(name) { calls.push(name); return { width: measured }; },
  save(){}, restore(){},
  fillRect(...args){ ops.push(args); },
  fillText(...args){ ops.push(args); },
};
drawTitlePlate(g, "novice", 100, 50, 0);
const first = ops.splice(0);
drawTitlePlate(g, "novice", 100, 50, 1);
assert.deepEqual(ops.splice(0), first, "cached width preserves all static edges and text anchors");
assert.equal(calls.length, 1, "warm static title measures only once");
const before = titleFontStamp();
fonts.status = "loading";
fonts.dispatchEvent(new Event("loading"));
measured = 25.25;
drawTitlePlate(g, "novice", 100, 50, 0);
const fallback = ops.splice(0);
assert.notDeepEqual(fallback, first);
drawTitlePlate(g, "novice", 100, 50, 0);
assert.deepEqual(ops.splice(0), fallback);
assert.equal(calls.length, 3, "falling back during font load is not cached");
fonts.status = "loaded";
fonts.dispatchEvent(new Event("loadingdone"));
measured = 33.25;
drawTitlePlate(g, "novice", 100, 50, 0);
const loaded = ops.splice(0);
assert.notDeepEqual(loaded, fallback);
drawTitlePlate(g, "novice", 100, 50, 1);
assert.deepEqual(ops.splice(0), loaded);
assert.equal(calls.length, 4);
assert.equal(titleFontStamp(), before + 2);
fonts.dispatchEvent(new Event("loadingerror"));
drawTitlePlate(g, "novice", 100, 50, 2);
assert.deepEqual(ops.splice(0), loaded);
assert.equal(calls.length, 5, "font errors also invalidate previously cached metrics");
console.log("PASS static pixel plate geometry, width caching, font loading and fallback invalidation");
