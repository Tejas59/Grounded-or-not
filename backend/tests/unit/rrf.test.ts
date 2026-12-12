import { test } from "node:test";
import assert from "node:assert/strict";
import { rrf } from "../../src/modules/rag/rrf";

test("matches the worked example in the architecture doc", () => {
  const dense = ["A", "B", "C"];
  const sparse = ["B", "D", "A"];
  assert.deepEqual(rrf([dense, sparse]).map((r) => r.id), ["B", "A", "D", "C"]);
});

test("duplicate ids within one list count once, at their best rank", () => {
  const [only] = rrf([["A", "A"]]);
  assert.equal(only?.score, 1 / 61);
});

test("ties break deterministically by id", () => {
  assert.deepEqual(rrf([["B"], ["A"]]).map((r) => r.id), ["A", "B"]);
});
