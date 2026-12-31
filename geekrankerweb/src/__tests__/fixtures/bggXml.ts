const escapeXml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');

export interface PlayerCountPollFixture {
  numPlayers: string;
  best: number;
  recommended: number;
  notRecommended: number;
}

export interface ThingGameFixture {
  id: number;
  type?: 'boardgame' | 'boardgameexpansion';
  name: string;
  thumbnail?: string;
  yearPublished?: number;
  minPlayTime?: number;
  maxPlayTime?: number;
  average?: number;
  bayesAverage?: number;
  averageWeight?: number;
  playerCountPolls?: PlayerCountPollFixture[];
  bggRank?: number | 'Not Ranked';
  minAge?: number;
  suggestedPlayerAgeVotes?: Array<{ value: string; numVotes: number }>;
  categories?: string[];
  mechanics?: string[];
  designers?: string[];
  publishers?: string[];
  compilationLinks?: Array<{ id: number; name: string }>;
  implementationLinks?: Array<{ id: number; name: string }>;
  omitPoll?: boolean;
  omitStatistics?: boolean;
  omitYearPublished?: boolean;
}

export interface CollectionItemFixture {
  objectId: number;
  name?: string;
  own?: boolean;
  wishlist?: boolean;
  wantToPlay?: boolean;
  wantToBuy?: boolean;
  wantInTrade?: boolean;
  forTrade?: boolean;
  preordered?: boolean;
  prevOwned?: boolean;
  rating?: number | 'N/A';
  numPlays?: number;
}

export interface GeekListItemFixture {
  objectId: number;
  objectType?: string;
  subType?: string;
}

export const BGG_QUEUED_XML =
  '<?xml version="1.0" encoding="utf-8"?><message>Your request for this collection has been accepted and will be processed. Please try again later for access.</message>';

export const buildThingXml = (games: ThingGameFixture[]): string => {
  const itemsXml = games
    .map((game) => {
      const type = game.type ?? 'boardgame';
      const thumbnail = game.thumbnail ?? `https://cf.geekdo-images.com/${game.id}.jpg`;
      const minPlayTime = game.minPlayTime ?? 30;
      const maxPlayTime = game.maxPlayTime ?? 60;
      const yearPublishedXml = game.omitYearPublished
        ? ''
        : `<yearpublished value="${game.yearPublished ?? 2020}" />`;

      const polls = game.playerCountPolls ?? [
        { numPlayers: '2', best: 8, recommended: 2, notRecommended: 0 },
        { numPlayers: '3', best: 5, recommended: 5, notRecommended: 0 },
        { numPlayers: '4', best: 2, recommended: 4, notRecommended: 4 },
      ];

      const pollXml = game.omitPoll
        ? ''
        : `<poll name="suggested_numplayers" title="User Suggested Number of Players" totalvotes="10">
            ${polls
              .map(
                (poll) => `<results numplayers="${escapeXml(poll.numPlayers)}">
                  <result value="Best" numvotes="${poll.best}" />
                  <result value="Recommended" numvotes="${poll.recommended}" />
                  <result value="Not Recommended" numvotes="${poll.notRecommended}" />
                </results>`,
              )
              .join('')}
          </poll>`;

      const agePollXml = game.suggestedPlayerAgeVotes?.length
        ? `<poll name="suggested_playerage" title="User Suggested Player Age" totalvotes="${game.suggestedPlayerAgeVotes.reduce((sum, v) => sum + v.numVotes, 0)}">
            <results>
              ${game.suggestedPlayerAgeVotes
                .map(v => `<result value="${escapeXml(v.value)}" numvotes="${v.numVotes}" />`)
                .join('')}
            </results>
          </poll>`
        : '';

      const ranksXml = game.bggRank !== undefined
        ? `<ranks><rank type="subtype" id="1" name="boardgame" friendlyname="Board Game Rank" value="${game.bggRank}" /></ranks>`
        : '';

      const statsXml = game.omitStatistics
        ? ''
        : `<statistics page="1">
            <ratings>
              <average value="${game.average ?? 7.5}" />
              <bayesaverage value="${game.bayesAverage ?? 7.0}" />
              <averageweight value="${game.averageWeight ?? 2.5}" />
              ${ranksXml}
            </ratings>
          </statistics>`;

      const minAgeXml = game.minAge !== undefined ? `<minage value="${game.minAge}" />` : '';
      let linkId = 1000;
      const buildLinks = (type: string, values?: string[]) =>
        (values ?? [])
          .map(value => `<link type="${type}" id="${linkId++}" value="${escapeXml(value)}" />`)
          .join('');
      const inboundLinksXml = [
        ...(game.compilationLinks ?? []).map(
          l => `<link type="boardgamecompilation" id="${l.id}" value="${escapeXml(l.name)}" inbound="true" />`,
        ),
        ...(game.implementationLinks ?? []).map(
          l => `<link type="boardgameimplementation" id="${l.id}" value="${escapeXml(l.name)}" inbound="true" />`,
        ),
      ].join('');
      const linksXml = [
        buildLinks('boardgamecategory', game.categories),
        buildLinks('boardgamemechanic', game.mechanics),
        buildLinks('boardgamedesigner', game.designers),
        buildLinks('boardgamepublisher', game.publishers),
        inboundLinksXml,
      ].join('');

      return `<item type="${type}" id="${game.id}">
        <thumbnail>${escapeXml(thumbnail)}</thumbnail>
        <name type="primary" sortindex="1" value="${escapeXml(game.name)}" />
        ${yearPublishedXml}
        <minplaytime value="${minPlayTime}" />
        <maxplaytime value="${maxPlayTime}" />
        ${minAgeXml}
        ${linksXml}
        ${pollXml}
        ${agePollXml}
        ${statsXml}
      </item>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="utf-8"?><items termsofuse="https://boardgamegeek.com/xmlapi/termsofuse">${itemsXml}</items>`;
};

export const buildCollectionXml = (items: CollectionItemFixture[]): string => {
  const itemsXml = items
    .map((item) => {
      const ratingValue = item.rating === undefined ? 'N/A' : String(item.rating);
      return `<item objecttype="thing" objectid="${item.objectId}" subtype="boardgame">
        <name>${escapeXml(item.name ?? `Game ${item.objectId}`)}</name>
        <stats>
          <rating value="${ratingValue}" />
        </stats>
        <status own="${item.own ? '1' : '0'}" wishlist="${item.wishlist ? '1' : '0'}" wanttoplay="${item.wantToPlay ? '1' : '0'}" wanttobuy="${item.wantToBuy ? '1' : '0'}" want="${item.wantInTrade ? '1' : '0'}" fortrade="${item.forTrade ? '1' : '0'}" preordered="${item.preordered ? '1' : '0'}" prevowned="${item.prevOwned ? '1' : '0'}" />
        <numplays>${item.numPlays ?? 0}</numplays>
      </item>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="utf-8"?><items totalitems="${items.length}">${itemsXml}</items>`;
};

export const buildBggErrorXml = (message: string): string =>
  `<?xml version="1.0" encoding="utf-8"?><errors><error><message>${escapeXml(message)}</message></error></errors>`;

export const buildThreadXml = (subject: string, articleBodies: string[]): string => {
  const articlesXml = articleBodies
    .map((body, index) => `<article id="${index + 1}"><body>${escapeXml(body)}</body></article>`)
    .join('');

  return `<?xml version="1.0" encoding="utf-8"?><thread id="1">
    <subject>${escapeXml(subject)}</subject>
    <articles>${articlesXml}</articles>
  </thread>`;
};

export const buildGeekListXml = (
  id: number,
  title: string,
  items: GeekListItemFixture[],
): string => {
  const itemsXml = items
    .map(
      (item, index) =>
        `<item id="${index + 1}" objecttype="${item.objectType ?? 'thing'}" subtype="${item.subType ?? 'boardgame'}" objectid="${item.objectId}" />`,
    )
    .join('');

  return `<?xml version="1.0" encoding="utf-8"?><geeklist id="${id}">
    <title>${escapeXml(title)}</title>
    ${itemsXml}
  </geeklist>`;
};

export const createFetchResponse = (
  body: string,
  status = 200,
  statusText = 'OK',
): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
    statusText,
    text: async () => body,
  }) as Response;
