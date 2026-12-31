import { Game } from "../models";
import { getBggGameUrl, getEffectiveMinAge, getGamePlayerCountStats, getGameUserRating, getSortLabel } from "../Utilities";
import { formatStatusBadgesForCsv, getGameTotalPlays } from "./status";

export interface CsvExportOptions {
  games: Game[];
  activeUsernames: string[];
  showGameId: boolean;
  showThreadSequence: boolean;
  showGeekListSequence: boolean;
  showGrIndex: boolean;
  showUserRating: boolean;
  showIndividualUserRatings: boolean;
  showStatus?: boolean;
  showPlays?: boolean;
  showPlayerRating: boolean;
  showGeekRating: boolean;
  showBggRank?: boolean;
  showAge?: boolean;
  showPlayerCount: boolean;
  playerCounts: number[];
  showWeight: boolean;
  showTime: boolean;
  showYear: boolean;
  includeMetadata?: boolean;
}

const escapeCsvField = (value: string): string => `"${value.replaceAll('"', '""')}"`;

export const getCsvFromGames = (options: CsvExportOptions): string => {
  const {
    games,
    activeUsernames,
    showGameId: showIdCol,
    showThreadSequence: showThreadCol,
    showGeekListSequence: showGeekListCol,
    showGrIndex: showGrIndexCol,
    showUserRating,
    showIndividualUserRatings,
    showStatus,
    showPlays,
    showPlayerRating,
    showGeekRating,
    showBggRank = false,
    showAge = false,
    showPlayerCount,
    playerCounts,
    showWeight,
    showTime,
    showYear,
    includeMetadata = false,
  } = options;

  const useIndividualUsers = showIndividualUserRatings || activeUsernames.length < 2;
  const activePlayerCounts = showPlayerCount ? playerCounts : [];

  const header: string[] = [getSortLabel("game"), "BGG Link"];
  if (showIdCol) header.push(getSortLabel("id"));
  if (showThreadCol) header.push(getSortLabel("thread"));
  if (showGeekListCol) header.push(getSortLabel("geek-list"));
  if (showGrIndexCol) header.push(getSortLabel("gr-index"));
  if (showUserRating) {
    if (useIndividualUsers) {
      header.push(...activeUsernames.map(u => u.toUpperCase()));
    } else {
      header.push(getSortLabel("user-rating"));
    }
  }
  if (showStatus) header.push(getSortLabel("status"));
  if (showPlays) header.push(getSortLabel("plays"));
  if (showPlayerRating) header.push(getSortLabel("player-rating"));
  if (showGeekRating) header.push(getSortLabel("geek-rating"));
  if (showBggRank) header.push(getSortLabel("bgg-rank"));
  if (showAge) header.push(getSortLabel("age"));
  if (showPlayerCount) header.push(...activePlayerCounts.map(pc => `${pc}-Player`));
  if (showWeight) header.push(getSortLabel("weight"));
  if (showTime) {
    header.push("Min Playtime", "Max Playtime");
  }
  if (showYear) header.push("Year Published");
  if (includeMetadata) {
    header.push("Categories", "Mechanics", "Designers", "Publishers");
  }

  const rows: string[][] = [header];

  games.forEach(g => {
    const row: string[] = [
      `"${g.name.toString().replaceAll('"', '""')}"`,
      getBggGameUrl(g.gameId),
    ];
    if (showIdCol) row.push(g.gameId.toString());
    if (showThreadCol) row.push(g.threadSequence.toString());
    if (showGeekListCol) row.push(g.geekListSequence.toString());
    if (showGrIndexCol) row.push(g.grIndex.toString());
    if (showUserRating) {
      if (useIndividualUsers) {
        row.push(...activeUsernames.map(u => (getGameUserRating(u, g) ?? "").toString()));
      } else {
        row.push((g.avgUserRating ?? "").toString());
      }
    }
    if (showStatus) {
      row.push(`"${formatStatusBadgesForCsv(g, activeUsernames).replaceAll('"', '""')}"`);
    }
    if (showPlays) {
      const plays = getGameTotalPlays(g, activeUsernames);
      row.push(plays > 0 ? plays.toString() : "");
    }
    if (showPlayerRating) row.push(g.avgPlayerRating.toString());
    if (showGeekRating) row.push(g.geekRating.toString());
    if (showBggRank) row.push(g.bggRank && g.bggRank > 0 ? g.bggRank.toString() : "");
    if (showAge) {
      const age = getEffectiveMinAge(g);
      row.push(age > 0 ? age.toString() : "");
    }
    if (showPlayerCount) {
      row.push(...activePlayerCounts.map(pc => getGamePlayerCountStats(pc, g)?.score.toString() ?? ""));
    }
    if (showWeight) row.push(g.avgWeight.toString());
    if (showTime) {
      row.push(g.minPlayTime.toString(), g.maxPlayTime.toString());
    }
    if (showYear) row.push(g.yearPublished.toString());
    if (includeMetadata) {
      row.push(
        escapeCsvField((g.categories ?? []).join("; ")),
        escapeCsvField((g.mechanics ?? []).join("; ")),
        escapeCsvField((g.designers ?? []).join("; ")),
        escapeCsvField((g.publishers ?? []).join("; ")),
      );
    }
    rows.push(row);
  });

  return rows.map(r => r.join(',')).join('\n');
};

export const downloadCsvFile = (csvContent: string, filename = 'GeekRankerGames.csv'): void => {
  const blob = new Blob([csvContent], { type: 'text/csv' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
};
