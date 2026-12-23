import { describe, expect, it } from 'vitest';
import {
  detectBggPaste,
  insertTokensAtSelection,
  resolvePasteAction,
} from '../domain/paste';

const emptyValues = {
  user: '',
  game: '',
  thread: '',
  geeklist: '',
};

describe('detectBggPaste', () => {
  it('extracts game IDs from boardgame URLs, expansions, and [thing] tags without slug or year numbers', () => {
    expect(detectBggPaste('https://boardgamegeek.com/boardgame/68448/7-wonders')).toEqual({
      targetTab: 'game',
      tokens: ['68448'],
    });
    expect(detectBggPaste('https://www.boardgamegeek.com/boardgame/174430/gloomhaven-2nd-edition')).toEqual({
      targetTab: 'game',
      tokens: ['174430'],
    });
    expect(detectBggPaste('http://m.boardgamegeek.com/boardgameexpansion/220308/terraforming-mars-hellas')).toEqual({
      targetTab: 'game',
      tokens: ['220308'],
    });
    expect(detectBggPaste('[thing=174430]Gloomhaven (2017)[/thing]')).toEqual({
      targetTab: 'game',
      tokens: ['174430'],
    });
    expect(
      detectBggPaste(
        '[thing=224517]Brass: Birmingham (2018)[/thing] and boardgamegeek.com/boardgame/68448/7-wonders and [thing=224517]Brass[/thing]',
      ),
    ).toEqual({
      targetTab: 'game',
      tokens: ['224517', '68448'],
    });
  });

  it('extracts thread and geeklist IDs across http, https, www, m, bare, and uppercase URLs', () => {
    expect(detectBggPaste('http://boardgamegeek.com/thread/3029809')).toEqual({
      targetTab: 'thread',
      tokens: ['3029809'],
    });
    expect(detectBggPaste('HTTPS://WWW.BOARDGAMEGEEK.COM/THREAD/3029809/example?page=1')).toEqual({
      targetTab: 'thread',
      tokens: ['3029809'],
    });
    expect(detectBggPaste('m.boardgamegeek.com/geeklist/292379')).toEqual({
      targetTab: 'geeklist',
      tokens: ['292379'],
    });
    expect(detectBggPaste('boardgamegeek.com/geeklist/292379#item123')).toEqual({
      targetTab: 'geeklist',
      tokens: ['292379'],
    });
  });

  it('extracts and quotes usernames from user and collection URLs', () => {
    expect(detectBggPaste('https://boardgamegeek.com/user/Team%20Pixie')).toEqual({
      targetTab: 'user',
      tokens: ['"Team Pixie"'],
    });
    expect(detectBggPaste('https://www.boardgamegeek.com/collection/user/Team+Pixie?own=1')).toEqual({
      targetTab: 'user',
      tokens: ['"Team Pixie"'],
    });
    expect(
      detectBggPaste(
        'https://boardgamegeek.com/user/jader201 https://boardgamegeek.com/user/Team%20Pixie https://boardgamegeek.com/user/jader201',
      ),
    ).toEqual({
      targetTab: 'user',
      tokens: ['jader201', '"Team Pixie"'],
    });
  });

  it('returns null for plain text without BGG URLs or [thing] tags', () => {
    expect(detectBggPaste('')).toBeNull();
    expect(detectBggPaste('hello world')).toBeNull();
    expect(detectBggPaste('174430, 224517')).toBeNull();
  });
});

describe('insertTokensAtSelection', () => {
  it('handles empty, append, trailing space, middle insert, partial replace, and full replace', () => {
    expect(insertTokensAtSelection('', ['174430'], 0, 0)).toEqual({
      value: '174430',
      cursorPosition: 6,
    });
    expect(insertTokensAtSelection('174430 224517', ['167791'], 13, 13)).toEqual({
      value: '174430 224517 167791',
      cursorPosition: 20,
    });
    expect(insertTokensAtSelection('174430 224517 ', ['167791'], 14, 14)).toEqual({
      value: '174430 224517 167791',
      cursorPosition: 20,
    });
    expect(insertTokensAtSelection('174430 224517', ['167791'], 6, 7)).toEqual({
      value: '174430 167791 224517',
      cursorPosition: 13,
    });
    expect(insertTokensAtSelection('174430 224517', ['167791'], 7, 13)).toEqual({
      value: '174430 167791',
      cursorPosition: 13,
    });
    expect(insertTokensAtSelection('174430 224517', ['167791'], 0, 13)).toEqual({
      value: '167791',
      cursorPosition: 6,
    });
  });
});

describe('resolvePasteAction', () => {
  it('appends numeric IDs into game field without wiping existing values', () => {
    expect(
      resolvePasteAction({
        text: '167791, 68448',
        activeTab: 'game',
        targetField: 'game',
        currentValues: { ...emptyValues, game: '174430' },
        selectionStart: 6,
        selectionEnd: 6,
      }),
    ).toEqual({
      handled: true,
      targetField: 'game',
      nextValue: '174430 167791 68448',
      cursorPosition: 19,
    });
  });

  it('auto-switches tabs on single-source tabs when pasting a different BGG link type', () => {
    expect(
      resolvePasteAction({
        text: 'https://boardgamegeek.com/geeklist/292379',
        activeTab: 'user',
        targetField: 'user',
        currentValues: { ...emptyValues, user: 'jader201', geeklist: '111' },
        selectionStart: 8,
        selectionEnd: 8,
      }),
    ).toEqual({
      handled: true,
      targetField: 'geeklist',
      nextValue: '292379',
      switchedTab: 'geeklist',
    });

    expect(
      resolvePasteAction({
        text: 'https://boardgamegeek.com/boardgame/68448/7-wonders',
        activeTab: 'user',
        targetField: 'user',
        currentValues: { ...emptyValues, user: 'jader201', game: '999' },
        selectionStart: 8,
        selectionEnd: 8,
      }),
    ).toEqual({
      handled: true,
      targetField: 'game',
      nextValue: '68448',
      switchedTab: 'game',
    });
  });

  it('stays on advanced tab and routes pasted URLs into the matching field', () => {
    expect(
      resolvePasteAction({
        text: 'https://boardgamegeek.com/thread/3029809',
        activeTab: 'advanced',
        targetField: 'user',
        currentValues: { ...emptyValues, user: 'jader201' },
        selectionStart: 8,
        selectionEnd: 8,
      }),
    ).toEqual({
      handled: true,
      targetField: 'thread',
      nextValue: '3029809',
      redirectedOnAdvanced: true,
    });

    expect(
      resolvePasteAction({
        text: 'https://boardgamegeek.com/boardgame/174430/gloomhaven-2nd-edition',
        activeTab: 'advanced',
        targetField: 'user',
        currentValues: { ...emptyValues, user: 'jader201', game: '68448' },
        selectionStart: 8,
        selectionEnd: 8,
      }),
    ).toEqual({
      handled: true,
      targetField: 'game',
      nextValue: '68448 174430',
      redirectedOnAdvanced: true,
    });
  });

  it('lets non-numeric text paste normally in game field and normal text in other fields', () => {
    expect(
      resolvePasteAction({
        text: 'hello world',
        activeTab: 'game',
        targetField: 'game',
        currentValues: emptyValues,
        selectionStart: 0,
        selectionEnd: 0,
      }),
    ).toEqual({ handled: false });

    expect(
      resolvePasteAction({
        text: 'alice bob',
        activeTab: 'user',
        targetField: 'user',
        currentValues: emptyValues,
        selectionStart: 0,
        selectionEnd: 0,
      }),
    ).toEqual({ handled: false });
  });
});
