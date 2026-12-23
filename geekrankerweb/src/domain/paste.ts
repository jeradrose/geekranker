import { SelectedTab } from "../Utilities";

export type PasteField = Exclude<SelectedTab, "advanced">;

export interface DetectedBggPaste {
  targetTab: PasteField;
  tokens: string[];
}

export interface ResolvePasteParams {
  text: string;
  activeTab: SelectedTab;
  targetField: PasteField;
  currentValues: Record<PasteField, string>;
  selectionStart: number | null;
  selectionEnd: number | null;
}

export type ResolvePasteResult =
  | { handled: false }
  | {
      handled: true;
      targetField: PasteField;
      nextValue: string;
      cursorPosition?: number;
      switchedTab?: PasteField;
      redirectedOnAdvanced?: boolean;
    };

const HOST_PATTERN = "(?:https?:\\/\\/)?(?:(?:www|m)\\.)?boardgamegeek\\.com";

const GEEKLIST_URL_REGEX = new RegExp(`${HOST_PATTERN}\\/geeklist\\/([0-9]+)(?:\\/|$|\\?|#|\\s)`, "i");
const THREAD_URL_REGEX = new RegExp(`${HOST_PATTERN}\\/thread\\/([0-9]+)(?:\\/|$|\\?|#|\\s)`, "i");
const USER_URL_REGEX = new RegExp(`${HOST_PATTERN}\\/(?:collection\\/)?user\\/([^/?#\\s]+)`, "gi");
const GAME_URL_REGEX = new RegExp(`${HOST_PATTERN}\\/boardgame(?:expansion)?\\/([0-9]+)(?:\\/|$|\\?|#|\\s)`, "gi");
const THING_TAG_REGEX = /\[thing=([0-9]+)\]/gi;

const safeDecode = (raw: string): string => {
  const withSpaces = raw.replace(/\+/g, " ");
  try {
    return decodeURIComponent(withSpaces);
  } catch {
    return withSpaces;
  }
};

const dedupeInOrder = (values: string[]): string[] => [...new Set(values)];

export const formatUsernameToken = (name: string): string =>
  /\s/.test(name) ? `"${name}"` : name;

export const getTabDisplayLabel = (tab: PasteField): string => {
  switch (tab) {
    case "user":
      return "By Username";
    case "game":
      return "By Game ID";
    case "thread":
      return "By Thread";
    case "geeklist":
      return "By GeekList";
  }
};

export const detectBggPaste = (text: string): DetectedBggPaste | null => {
  if (!text || !text.trim()) {
    return null;
  }

  const geekListMatch = text.match(GEEKLIST_URL_REGEX);
  if (geekListMatch) {
    return { targetTab: "geeklist", tokens: [geekListMatch[1]] };
  }

  const threadMatch = text.match(THREAD_URL_REGEX);
  if (threadMatch) {
    return { targetTab: "thread", tokens: [threadMatch[1]] };
  }

  const userMatches = [...text.matchAll(USER_URL_REGEX)];
  if (userMatches.length > 0) {
    const usernames = dedupeInOrder(
      userMatches
        .map((match) => safeDecode(match[1]).trim())
        .filter((name) => name.length > 0)
        .map(formatUsernameToken),
    );
    if (usernames.length > 0) {
      return { targetTab: "user", tokens: usernames };
    }
  }

  const gameHits: Array<{ index: number; id: string }> = [];
  for (const match of text.matchAll(GAME_URL_REGEX)) {
    gameHits.push({ index: match.index ?? 0, id: match[1] });
  }
  for (const match of text.matchAll(THING_TAG_REGEX)) {
    gameHits.push({ index: match.index ?? 0, id: match[1] });
  }

  if (gameHits.length > 0) {
    gameHits.sort((a, b) => a.index - b.index);
    const ids = dedupeInOrder(gameHits.map((hit) => hit.id));
    return { targetTab: "game", tokens: ids };
  }

  return null;
};

export const extractNumericIds = (text: string): string[] => {
  const matches = text.match(/[0-9]+/g);
  return matches ? dedupeInOrder(matches) : [];
};

export const insertTokensAtSelection = (
  currentValue: string,
  tokens: string[],
  selectionStart: number | null,
  selectionEnd: number | null,
): { value: string; cursorPosition: number } => {
  const inserted = tokens.join(" ");
  const rawStart = selectionStart ?? currentValue.length;
  const rawEnd = selectionEnd ?? rawStart;
  const start = Math.max(0, Math.min(currentValue.length, Math.min(rawStart, rawEnd)));
  const end = Math.max(0, Math.min(currentValue.length, Math.max(rawStart, rawEnd)));

  const before = currentValue.slice(0, start);
  const after = currentValue.slice(end);
  const leadingSpace = before.length > 0 && !/\s$/.test(before) ? " " : "";
  const trailingSpace = after.length > 0 && !/^\s/.test(after) ? " " : "";

  const value = `${before}${leadingSpace}${inserted}${trailingSpace}${after}`;
  const cursorPosition = before.length + leadingSpace.length + inserted.length;
  return { value, cursorPosition };
};

export const resolvePasteAction = ({
  text,
  activeTab,
  targetField,
  currentValues,
  selectionStart,
  selectionEnd,
}: ResolvePasteParams): ResolvePasteResult => {
  const detected = detectBggPaste(text);

  if (detected) {
    const isSameField = detected.targetTab === targetField;

    if (isSameField) {
      if (targetField === "thread" || targetField === "geeklist") {
        return {
          handled: true,
          targetField,
          nextValue: detected.tokens[0],
        };
      }

      const { value, cursorPosition } = insertTokensAtSelection(
        currentValues[targetField],
        detected.tokens,
        selectionStart,
        selectionEnd,
      );
      return {
        handled: true,
        targetField,
        nextValue: value,
        cursorPosition,
      };
    }

    if (activeTab === "advanced") {
      if (detected.targetTab === "thread" || detected.targetTab === "geeklist") {
        return {
          handled: true,
          targetField: detected.targetTab,
          nextValue: detected.tokens[0],
          redirectedOnAdvanced: true,
        };
      }

      const { value } = insertTokensAtSelection(
        currentValues[detected.targetTab],
        detected.tokens,
        null,
        null,
      );
      return {
        handled: true,
        targetField: detected.targetTab,
        nextValue: value,
        redirectedOnAdvanced: true,
      };
    }

    return {
      handled: true,
      targetField: detected.targetTab,
      nextValue: detected.tokens.join(" "),
      switchedTab: detected.targetTab,
    };
  }

  if (targetField === "game") {
    const ids = extractNumericIds(text);
    if (ids.length === 0) {
      return { handled: false };
    }

    const { value, cursorPosition } = insertTokensAtSelection(
      currentValues.game,
      ids,
      selectionStart,
      selectionEnd,
    );
    return {
      handled: true,
      targetField: "game",
      nextValue: value,
      cursorPosition,
    };
  }

  return { handled: false };
};
