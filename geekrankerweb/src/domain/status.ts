import { Game, UserStats } from "../models";

export interface StatusBadge {
  key: string;
  shortLabel: string;
  label: string;
  users: string[];
}

interface StatusDefinition {
  key: string;
  shortLabel: string;
  label: string;
  sortWeight: number;
  check: (us: UserStats) => boolean;
}

const STATUS_DEFINITIONS: StatusDefinition[] = [
  { key: "own", shortLabel: "Own", label: "Owned", sortWeight: 100, check: (us) => us.isOwned },
  { key: "wtp", shortLabel: "WTP", label: "Want to Play", sortWeight: 1000, check: (us) => Boolean(us.isWantToPlay) },
  { key: "wish", shortLabel: "Wish", label: "Wishlisted", sortWeight: 50, check: (us) => us.isWishlisted },
  { key: "pre", shortLabel: "Pre", label: "Preordered", sortWeight: 30, check: (us) => Boolean(us.isPreordered) },
  { key: "wtb", shortLabel: "WTB", label: "Want to Buy", sortWeight: 20, check: (us) => Boolean(us.isWantToBuy) },
  { key: "ft", shortLabel: "Trade", label: "For Trade", sortWeight: 10, check: (us) => Boolean(us.isForTrade) },
  { key: "wit", shortLabel: "WIT", label: "Want in Trade", sortWeight: 5, check: (us) => Boolean(us.isWantInTrade) },
  { key: "prev", shortLabel: "Prev", label: "Prev. Owned", sortWeight: 1, check: (us) => Boolean(us.isPrevOwned) },
];

export const getGameStatusBadges = (game: Game, activeUsernames: string[]): StatusBadge[] => {
  const relevantStats = game.userStats.filter(us => activeUsernames.includes(us.username));

  return STATUS_DEFINITIONS
    .map(def => ({
      key: def.key,
      shortLabel: def.shortLabel,
      label: def.label,
      users: relevantStats.filter(def.check).map(us => us.username),
    }))
    .filter(badge => badge.users.length > 0);
};

export const getGameStatusSortScore = (game: Game, activeUsernames: string[]): number => {
  const relevantStats = game.userStats.filter(us => activeUsernames.includes(us.username));
  return STATUS_DEFINITIONS.reduce((score, def) => {
    const count = relevantStats.filter(def.check).length;
    return score + count * def.sortWeight;
  }, 0);
};

export const getGamePlaysByUser = (
  game: Game,
  activeUsernames: string[],
): Array<{ username: string; plays: number }> =>
  activeUsernames
    .map(username => ({
      username,
      plays: game.userStats.find(us => us.username === username)?.numPlays ?? 0,
    }))
    .filter(entry => entry.plays > 0);

export const getGameTotalPlays = (game: Game, activeUsernames: string[]): number =>
  getGamePlaysByUser(game, activeUsernames).reduce((sum, entry) => sum + entry.plays, 0);

export const formatStatusBadgesForCsv = (game: Game, activeUsernames: string[]): string => {
  const badges = getGameStatusBadges(game, activeUsernames);
  if (!badges.length) return "";
  if (activeUsernames.length > 1) {
    return badges.map(b => `${b.label} (${b.users.join(", ")})`).join("; ");
  }
  return badges.map(b => b.label).join("; ");
};
