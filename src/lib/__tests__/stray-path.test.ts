import assert from "node:assert/strict";
import { test } from "node:test";

import { strayPathTarget } from "../stray-path";

test("install links with a stray character still open the install guide", () => {
  for (const path of [
    "/install.",
    "/install)",
    "/install**",
    "/install%2A%2A",
    "/INSTALL",
    "/install/",
    "/install,",
    "//install",
    "/install%E2%80%A6",
  ]) {
    assert.equal(strayPathTarget(path), "/install", path);
  }
});

test("any other unknown link opens the app", () => {
  for (const path of ["/", "", "/hello", "/beans", "/%E0%A4%A", "/settings."]) {
    assert.equal(strayPathTarget(path), "/", path);
  }
});
