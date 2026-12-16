import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isErr, normalizeUrl } from "../../lib/validate.js";

describe("normalizeUrl — tel: destinations", () => {
  it("strips spaces from a phone number", () => {
    assert.deepEqual(normalizeUrl("tel:+49 6195 677 2200"), { value: "tel:+4961956772200" });
  });

  it("strips parentheses, dots and dashes", () => {
    assert.deepEqual(normalizeUrl("tel:+49 (69) 12-34"), { value: "tel:+49691234" });
  });

  it("rejects a non-numeric phone number", () => {
    assert.ok(isErr(normalizeUrl("tel:abc")));
  });

  it("keeps the https:// default for ordinary URLs", () => {
    assert.deepEqual(normalizeUrl("example.com"), { value: "https://example.com" });
  });
});
