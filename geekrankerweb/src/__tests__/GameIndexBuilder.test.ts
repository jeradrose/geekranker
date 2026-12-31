import { describe, expect, it } from 'vitest';
import { buildGameIndexFromCsv, parseCsvRows } from '../../scripts/game-index-builder.mjs';

describe('game-index-builder', () => {
  it('parses RFC-4180 CSV rows with BOM, CRLF, quoted commas, and escaped quotes', () => {
    const csv =
      '\uFEFFID,Name,Year,Rank,Average\r\n' +
      '224517,"Brass: Birmingham",2018,1,8.5841\r\n' +
      '12345,"Hello, ""World""",2022,2,7.123\r\n' +
      '\r\n';

    expect(parseCsvRows(csv)).toEqual([
      ['ID', 'Name', 'Year', 'Rank', 'Average'],
      ['224517', 'Brass: Birmingham', '2018', '1', '8.5841'],
      ['12345', 'Hello, "World"', '2022', '2', '7.123'],
    ]);
  });

  it('builds a rank-sorted, deduplicated index from beefsack CSV schema', () => {
    const csv = [
      'ID,Name,Year,Rank,Average,Bayes average,Users rated,URL,Thumbnail',
      '161936,"Pandemic Legacy: Season 1",2015,2,8.524,8.37,50000,/boardgame/161936,https://example.com/p.jpg',
      '224517,"Brass: Birmingham",2018,1,8.589,8.41,45000,/boardgame/224517,https://example.com/b.jpg',
      '224517,"Brass: Birmingham (dup)",2018,5,8.50,8.30,45000,/boardgame/224517,https://example.com/b.jpg',
      '999999,"Unranked Promo",2026,0,7.5,0,10,/boardgame/999999,',
      '888888,"No Rank Empty",2026,,0,0,0,/boardgame/888888,',
    ].join('\n');

    const payload = buildGameIndexFromCsv(csv, {
      generatedAt: '2026-12-31',
      source: 'beefsack/bgg-ranking-historicals/2026-12-31.csv',
      minGames: 1,
    });

    expect(payload).toEqual({
      v: 1,
      generatedAt: '2026-12-31',
      source: 'beefsack/bgg-ranking-historicals/2026-12-31.csv',
      games: [
        [224517, 'Brass: Birmingham', 2018, 1, 8.59],
        [161936, 'Pandemic Legacy: Season 1', 2015, 2, 8.52],
      ],
    });
  });

  it('supports official BGG boardgames_ranks.csv header schema', () => {
    const csv = [
      'id,name,yearpublished,rank,bayesaverage,average,usersrated,is_expansion',
      '174430,"Gloomhaven",2017,3,8.34,8.586,60000,0',
      '250337,"Forgotten Circles",2019,0,0,7.4,5000,1',
      '123,"Zero Year Game",0,10,7.0,7.1,1000,0',
    ].join('\n');

    const payload = buildGameIndexFromCsv(csv, {
      generatedAt: '2026-12-31',
      source: 'boardgames_ranks.csv',
      minGames: 1,
    });

    expect(payload.games).toEqual([
      [174430, 'Gloomhaven', 2017, 3, 8.59],
      [123, 'Zero Year Game', 0, 10, 7.1],
    ]);
  });

  it('throws when parsed game count is below minGames safety threshold', () => {
    const csv = 'ID,Name,Year,Rank,Average\n1,"Only Game",2020,1,7.5\n';
    expect(() =>
      buildGameIndexFromCsv(csv, {
        generatedAt: '2026-12-31',
        source: 'tiny.csv',
      }),
    ).toThrow(/below the safety minimum of 10000/i);
  });
});
