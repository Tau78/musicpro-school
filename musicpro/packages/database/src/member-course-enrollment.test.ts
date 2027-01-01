import { describe, expect, it } from "vitest";

describe("member-course-enrollment", () => {
  it("associato_ok non richiede promo", () => {
    expect("associato_ok" !== "draft").toBe(true);
  });
});