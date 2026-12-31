import { describe, expect, it } from "vitest";
import { defaultQueryValues, QueryParams, SelectedTab } from "../Utilities";
import { buildQueryUrl, getShouldIncludeQueryParam, QueryValue } from "../domain/urlState";

const makeDefaultQueryValues = (
  overrides: Partial<Record<QueryParams, QueryValue>> = {},
): Record<QueryParams, QueryValue> => ({
  ...(defaultQueryValues as Record<QueryParams, QueryValue>),
  ...overrides,
});

describe("domain/urlState", () => {
  it("scopes source-specific query params by active tab and includes all on advanced", () => {
    expect(getShouldIncludeQueryParam("user", QueryParams.Usernames)).toBe(true);
    expect(getShouldIncludeQueryParam("user", QueryParams.ShowStatus)).toBe(true);
    expect(getShouldIncludeQueryParam("user", QueryParams.GameIds)).toBe(false);
    expect(getShouldIncludeQueryParam("user", QueryParams.GameIdFilter)).toBe(false);

    expect(getShouldIncludeQueryParam("game", QueryParams.GameIds)).toBe(true);
    expect(getShouldIncludeQueryParam("game", QueryParams.GameIdFilter)).toBe(true);
    expect(getShouldIncludeQueryParam("game", QueryParams.Usernames)).toBe(false);
    expect(getShouldIncludeQueryParam("game", QueryParams.IncludeOwned)).toBe(false);

    expect(getShouldIncludeQueryParam("thread", QueryParams.ThreadId)).toBe(true);
    expect(getShouldIncludeQueryParam("geeklist", QueryParams.GeekListId)).toBe(true);

    expect(getShouldIncludeQueryParam("advanced", QueryParams.Usernames)).toBe(true);
    expect(getShouldIncludeQueryParam("advanced", QueryParams.GameIds)).toBe(true);
    expect(getShouldIncludeQueryParam("advanced", QueryParams.ThreadId)).toBe(true);
    expect(getShouldIncludeQueryParam("advanced", QueryParams.GeekListId)).toBe(true);
    expect(getShouldIncludeQueryParam("advanced", QueryParams.GameIdFilter)).toBe(true);
  });

  it("returns clean pathname when all values equal defaults", () => {
    expect(buildQueryUrl("/", "user", makeDefaultQueryValues())).toBe("/");
  });

  it("serializes non-default booleans as 1/0, strings, numbers, and strips inactive tab params", () => {
    const url = buildQueryUrl(
      "/",
      "game" as SelectedTab,
      makeDefaultQueryValues({
        [QueryParams.SelectedTab]: "game",
        [QueryParams.GameIds]: "174430 224517",
        [QueryParams.Usernames]: "alice",
        [QueryParams.IncludeOwned]: false,
        [QueryParams.ShowYear]: true,
        [QueryParams.ShowGrIndex]: false,
        [QueryParams.IdealWieght]: 2.5,
      }),
    );

    const parsed = new URL(`https://www.geekranker.com${url}`);
    expect(parsed.searchParams.get("tab")).toBe("game");
    expect(parsed.searchParams.get("g")).toBe("174430 224517");
    expect(parsed.searchParams.get("u")).toBeNull();
    expect(parsed.searchParams.get("own")).toBeNull();
    expect(parsed.searchParams.get("sy")).toBe("1");
    expect(parsed.searchParams.get("sgi")).toBe("0");
    expect(parsed.searchParams.get("iw")).toBe("2.5");
  });
});
