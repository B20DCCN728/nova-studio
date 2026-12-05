import { describe, expect, it } from "vitest";

import en from "./en.json";
import vi from "./vi.json";

const keys = (node: object, prefix = ""): string[] =>
  Object.entries(node).flatMap(([key, value]) =>
    typeof value === "object" ? keys(value as object, `${prefix}${key}.`) : [`${prefix}${key}`],
  );

describe("i18n", () => {
  it("tiếng Anh có đủ khóa như tiếng Việt", () => {
    expect(keys(en).sort()).toEqual(keys(vi).sort());
  });
});
