import { defaultQueryValues, QueryParams, SelectedTab } from "../Utilities";

export type QueryValue = SelectedTab | string | number | string[] | boolean | undefined;

export const getShouldIncludeQueryParam = (tab: SelectedTab, queryParam: QueryParams): boolean => {
  if (tab === "advanced") return true;

  switch (queryParam) {
    case QueryParams.SelectedTab: return true;
    case QueryParams.Usernames: return tab === "user";
    case QueryParams.GameIds: return tab === "game";
    case QueryParams.ThreadId: return tab === "thread";
    case QueryParams.GeekListId: return tab === "geeklist";
    case QueryParams.Sort: return true;
    case QueryParams.SortDirection: return true;
    case QueryParams.ShowGameId: return true;
    case QueryParams.ShowThreadSequence: return true;
    case QueryParams.ShowGeekListSequence: return true;
    case QueryParams.ShowGrIndex: return true;
    case QueryParams.ShowUserRating: return true;
    case QueryParams.ShowPlayerRating: return true;
    case QueryParams.ShowGeekRating: return true;
    case QueryParams.ShowPlayerCount: return true;
    case QueryParams.ShowWeight: return true;
    case QueryParams.ShowTime: return true;
    case QueryParams.ShowYear: return true;
    case QueryParams.ShowIndividualUserRatings: return tab === "user";
    case QueryParams.ShowStatus: return tab === "user";
    case QueryParams.ShowPlays: return tab === "user";
    case QueryParams.IncludeOwned: return tab === "user";
    case QueryParams.IncludeWishlisted: return tab === "user";
    case QueryParams.IncludeRated: return tab === "user";
    case QueryParams.IncludeWantToPlay: return tab === "user";
    case QueryParams.IncludeWantToBuy: return tab === "user";
    case QueryParams.IncludeWantInTrade: return tab === "user";
    case QueryParams.IncludeForTrade: return tab === "user";
    case QueryParams.IncludePreordered: return tab === "user";
    case QueryParams.IncludePrevOwned: return tab === "user";
    case QueryParams.ListMatchMode: return tab === "user";
    case QueryParams.StatusMatchMode: return tab === "user";
    case QueryParams.IncludeBase: return tab === "user";
    case QueryParams.IncludeExpansion: return tab === "user";
    case QueryParams.GameIdFilter: return tab === "game";
    case QueryParams.ScorePlayerCount: return true;
    case QueryParams.PlayerCountRange: return true;
    case QueryParams.ScoredPlayerCounts: return true;
    case QueryParams.IdealWieght: return true;
    case QueryParams.IdealTime: return true;
    case QueryParams.IdealYear: return true;
    case QueryParams.ScoreUserRating: return true;
    case QueryParams.ScorePlayerRating: return true;
    case QueryParams.ScoreGeekRating: return true;
    case QueryParams.HiddenGameIds: return true;
    case QueryParams.MinWeight: return true;
    case QueryParams.MaxWeight: return true;
    case QueryParams.MinTime: return true;
    case QueryParams.MaxTime: return true;
    case QueryParams.MinYear: return true;
    case QueryParams.MaxYear: return true;
    case QueryParams.ShowBggRank: return true;
    case QueryParams.ShowAge: return true;
    case QueryParams.MaxAge: return true;
    case QueryParams.FilterCategories: return true;
    case QueryParams.FilterMechanics: return true;
    case QueryParams.FilterDesigners: return true;
    case QueryParams.FilterPublishers: return true;
    case QueryParams.CategoryMatchMode: return true;
    case QueryParams.MechanicMatchMode: return true;
    case QueryParams.DesignerMatchMode: return true;
    case QueryParams.PublisherMatchMode: return true;
  }
};

export const buildQueryUrl = (
  pathname: string,
  tab: SelectedTab,
  queryValues: Record<QueryParams, QueryValue>,
): string => {
  const params = new URLSearchParams();

  Object.values(QueryParams).forEach((queryParam) => {
    const value = queryValues[queryParam];
    if (
      value === undefined ||
      JSON.stringify(value) === JSON.stringify(defaultQueryValues[queryParam]) ||
      !getShouldIncludeQueryParam(tab, queryParam)
    ) {
      params.delete(queryParam);
      return;
    }

    if (typeof value === "boolean") {
      params.set(queryParam, value ? "1" : "0");
    } else {
      params.set(queryParam, value as string);
    }
  });

  const search = params.toString();
  return search ? `${pathname}?${search}` : pathname;
};
