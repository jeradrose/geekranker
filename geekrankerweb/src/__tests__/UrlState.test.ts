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

  it("includes and serializes FEAT-08 rank, age, and metadata params across tabs", () => {
    const url = buildQueryUrl(
      "/",
      "user",
      makeDefaultQueryValues({
        [QueryParams.ShowBggRank]: true,
        [QueryParams.ShowAge]: true,
        [QueryParams.MaxAge]: 10,
        [QueryParams.FilterCategories]: "Animals|Economic",
        [QueryParams.FilterMechanics]: "Hand Management|Tile Placement",
        [QueryParams.MechanicMatchMode]: "all",
        [QueryParams.FilterDesigners]: "Martin Wallace",
        [QueryParams.FilterPublishers]: "Roxley",
      }),
    );

    const parsed = new URL(`https://www.geekranker.com${url}`);
    expect(parsed.searchParams.get("sbr")).toBe("1");
    expect(parsed.searchParams.get("sage")).toBe("1");
    expect(parsed.searchParams.get("amax")).toBe("10");
    expect(parsed.searchParams.get("cat")).toBe("Animals|Economic");
    expect(parsed.searchParams.get("catm")).toBeNull();
    expect(parsed.searchParams.get("mech")).toBe("Hand Management|Tile Placement");
    expect(parsed.searchParams.get("mechm")).toBe("all");
    expect(parsed.searchParams.get("des")).toBe("Martin Wallace");
    expect(parsed.searchParams.get("pub")).toBe("Roxley");
  });
});
