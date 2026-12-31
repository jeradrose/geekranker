import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Clear from "@mui/icons-material/Clear";
import Search from "@mui/icons-material/Search";
import Star from "@mui/icons-material/Star";
import {
  Autocomplete,
  Box,
  Button,
  Chip,
  CircularProgress,
  FormHelperText,
  IconButton,
  TextField,
  Typography,
} from "@mui/material";
import { matchesGameSearch } from "../domain/filtering";
import {
  getStaticIndexGameMeta,
  getTopRankedSuggestions,
  isStaticGameIndexLoaded,
  loadStaticGameIndex,
  searchStaticGameIndex,
} from "../domain/gameIndex";
import {
  GameSearchProvider,
  GameSearchSuggestion,
  bggGameSearchProvider,
  getCachedGameMeta,
  parseNumericIdQuery,
  rankAndMergeSearchResults,
  searchLocalGameCache,
  shouldSkipRemoteSearchForNumericQuery,
} from "../domain/gameSearch";

const STATIC_INDEX_FALLBACK_THRESHOLD = 5;

type StaticIndexStatus = "idle" | "loading" | "ready" | "unavailable";

export interface KnownGameMeta {
  name: string;
  yearPublished?: number;
}

export interface GameSearchInputProps {
  selectedGameIds: number[];
  onAddGames: (ids: number[], remembered?: { gameId: number; name: string; yearPublished?: number }) => void;
  onRemoveGame?: (gameId: number) => void;
  onClearSelectedGames?: () => void;
  inputValue: string;
  onInputValueChange: (value: string) => void;
  knownGames: Record<number, KnownGameMeta>;
  onSubmit?: () => void;
  onPaste: (e: React.ClipboardEvent) => void;
  isAdvanced: boolean;
  showChipsBelow?: boolean;
  isLoadingExternal?: boolean;
  inputRef?: React.RefObject<HTMLInputElement>;
  searchProvider?: GameSearchProvider;
}

interface GameSearchOption extends GameSearchSuggestion {
  manualIds?: number[];
  action?: "search-bgg";
  searchAllBggQuery?: string;
}

const formatManualIdsLabel = (ids: number[], knownGames: Record<number, KnownGameMeta>): string => {
  if (ids.length === 1) {
    const id = ids[0];
    const meta = knownGames[id] ?? getCachedGameMeta(id) ?? getStaticIndexGameMeta(id);
    return meta?.name ? `Add #${id} — ${meta.name}` : `Add Game ID #${id}`;
  }
  const preview = ids.slice(0, 3).map(id => `#${id}`).join(", ");
  const suffix = ids.length > 3 ? ", …" : "";
  return `Add ${ids.length} Game IDs (${preview}${suffix})`;
};

function GameSearchInput({
  selectedGameIds,
  onAddGames,
  onRemoveGame,
  onClearSelectedGames,
  inputValue,
  onInputValueChange,
  knownGames,
  onSubmit,
  onPaste,
  isAdvanced,
  showChipsBelow = false,
  isLoadingExternal = false,
  inputRef,
  searchProvider = bggGameSearchProvider,
}: GameSearchInputProps) {
  const [remoteState, setRemoteState] = useState<{ query: string; items: GameSearchSuggestion[] }>({
    query: "",
    items: [],
  });
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [rateLimited, setRateLimited] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | undefined>(undefined);
  const [hasCompletedRemoteForQuery, setHasCompletedRemoteForQuery] = useState<string | null>(null);
  const [isFocused, setIsFocused] = useState<boolean>(false);
  const [isPopupOpen, setIsPopupOpen] = useState<boolean>(false);
  const [indexStatus, setIndexStatus] = useState<StaticIndexStatus>(() =>
    isStaticGameIndexLoaded() ? "ready" : "idle",
  );
  const [forceLiveQuery, setForceLiveQuery] = useState<string | null>(null);

  const highlightedOptionRef = useRef<GameSearchOption | string | null>(null);
  const keepOpenOnSelectRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const ensureStaticIndexLoaded = useCallback(() => {
    if (isStaticGameIndexLoaded()) {
      setIndexStatus("ready");
      return;
    }
    setIndexStatus((prev) => {
      if (prev !== "idle") return prev;
      void loadStaticGameIndex().then((loaded) => {
        if (!mountedRef.current) return;
        setIndexStatus(loaded ? "ready" : "unavailable");
      });
      return "loading";
    });
  }, []);

  const trimmedQuery = inputValue.trim();

  useEffect(() => {
    if (trimmedQuery.length > 0 && indexStatus === "idle") {
      ensureStaticIndexLoaded();
    }
  }, [trimmedQuery, indexStatus, ensureStaticIndexLoaded]);

  useEffect(() => {
    if (forceLiveQuery && forceLiveQuery !== trimmedQuery) {
      setForceLiveQuery(null);
    }
  }, [forceLiveQuery, trimmedQuery]);

  const localResults = useMemo(
    () => (trimmedQuery.length >= 1 ? searchLocalGameCache(trimmedQuery) : []),
    [trimmedQuery],
  );

  const indexResults = useMemo(() => {
    if (indexStatus !== "ready") return [];
    if (trimmedQuery.length === 0) {
      return getTopRankedSuggestions(25, selectedGameIds);
    }
    return searchStaticGameIndex(trimmedQuery, 50);
  }, [indexStatus, trimmedQuery, selectedGameIds]);

  const isForcedLive = forceLiveQuery !== null && forceLiveQuery === trimmedQuery;
  const hasEnoughStaticMatches =
    indexStatus === "ready" && indexResults.length >= STATIC_INDEX_FALLBACK_THRESHOLD;

  useEffect(() => {
    const shouldSkipForQuery =
      trimmedQuery.length < searchProvider.minQueryLength ||
      shouldSkipRemoteSearchForNumericQuery(trimmedQuery);

    if (shouldSkipForQuery) {
      setRemoteState({ query: "", items: [] });
      setIsSearching(false);
      setRateLimited(false);
      setSearchError(undefined);
      setHasCompletedRemoteForQuery(null);
      return;
    }

    if (indexStatus === "idle" || indexStatus === "loading") {
      setRateLimited(false);
      setSearchError(undefined);
      return;
    }

    if (hasEnoughStaticMatches && !isForcedLive) {
      setIsSearching(false);
      setRateLimited(false);
      setSearchError(undefined);
      return;
    }

    const controller = new AbortController();
    let active = true;
    setIsSearching(true);
    setRateLimited(false);
    setSearchError(undefined);

    const delay = isForcedLive ? 0 : searchProvider.debounceMs;

    const timer = setTimeout(async () => {
      try {
        const result = await searchProvider.search(trimmedQuery, controller.signal);
        if (!active || controller.signal.aborted) return;
        setRemoteState({ query: trimmedQuery, items: result.items });
        setRateLimited(Boolean(result.rateLimited));
        setSearchError(result.error);
        setHasCompletedRemoteForQuery(trimmedQuery);
      } catch {
        // Ignore aborted requests
      } finally {
        if (active && !controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, delay);

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmedQuery, searchProvider, indexStatus, hasEnoughStaticMatches, isForcedLive]);

  const effectiveRemoteResults = useMemo<GameSearchSuggestion[]>(() => {
    if (!remoteState.query || remoteState.items.length === 0) {
      return [];
    }
    const prevLower = remoteState.query.toLowerCase();
    const currLower = trimmedQuery.toLowerCase();
    if (prevLower === currLower) {
      return remoteState.items;
    }
    if (currLower.startsWith(prevLower)) {
      return remoteState.items.filter(item => matchesGameSearch(item.name, trimmedQuery));
    }
    return [];
  }, [remoteState, trimmedQuery]);

  const options = useMemo<GameSearchOption[]>(() => {
    const merged: GameSearchOption[] = rankAndMergeSearchResults(
      trimmedQuery,
      [...localResults, ...indexResults],
      effectiveRemoteResults,
      {
        excludeIds: selectedGameIds,
        limit: 50,
      },
    );

    const parsedIds = parseNumericIdQuery(trimmedQuery);
    const newIds = parsedIds.filter(id => !selectedGameIds.includes(id));

    const resultOptions: GameSearchOption[] =
      newIds.length > 0
        ? [
            {
              gameId: newIds[0],
              name: formatManualIdsLabel(newIds, knownGames),
              source: "manual",
              manualIds: newIds,
            },
            ...merged,
          ]
        : merged;

    const showSearchAllBggOption =
      hasEnoughStaticMatches &&
      trimmedQuery.length >= searchProvider.minQueryLength &&
      !shouldSkipRemoteSearchForNumericQuery(trimmedQuery) &&
      !isSearching &&
      hasCompletedRemoteForQuery !== trimmedQuery;

    if (showSearchAllBggOption) {
      resultOptions.push({
        gameId: -1,
        name: `Search all of BGG for "${trimmedQuery}"`,
        source: "manual",
        action: "search-bgg",
        searchAllBggQuery: trimmedQuery,
      });
    }

    return resultOptions;
  }, [
    trimmedQuery,
    localResults,
    indexResults,
    effectiveRemoteResults,
    selectedGameIds,
    knownGames,
    hasEnoughStaticMatches,
    searchProvider.minQueryLength,
    isSearching,
    hasCompletedRemoteForQuery,
  ]);

  const resetSearchState = () => {
    onInputValueChange("");
    setRemoteState({ query: "", items: [] });
    setRateLimited(false);
    setSearchError(undefined);
    setHasCompletedRemoteForQuery(null);
    setForceLiveQuery(null);
    setIsPopupOpen(false);
  };

  const handleAutocompleteChange = (
    _: React.SyntheticEvent,
    newValue: GameSearchOption | string | null,
  ) => {
    if (newValue === null) {
      return;
    }

    if (typeof newValue === "string") {
      const parsed = parseNumericIdQuery(newValue);
      if (parsed.length > 0) {
        onAddGames(parsed);
        resetSearchState();
        setIsPopupOpen(false);
      }
      return;
    }

    if (newValue.action === "search-bgg") {
      keepOpenOnSelectRef.current = true;
      setForceLiveQuery(newValue.searchAllBggQuery ?? trimmedQuery);
      setIsPopupOpen(true);
      return;
    }

    if (newValue.manualIds?.length) {
      const cached =
        newValue.manualIds.length === 1
          ? getCachedGameMeta(newValue.manualIds[0]) ?? getStaticIndexGameMeta(newValue.manualIds[0])
          : null;
      const remembered = cached?.name
        ? {
            gameId: newValue.manualIds[0],
            name: cached.name,
            yearPublished: cached.yearPublished,
          }
        : undefined;
      onAddGames(newValue.manualIds, remembered);
      resetSearchState();
      setIsPopupOpen(false);
      return;
    }

    const remembered =
      newValue.source !== "manual" && newValue.name && newValue.name !== `#${newValue.gameId}`
        ? {
            gameId: newValue.gameId,
            name: newValue.name,
            yearPublished: newValue.yearPublished,
          }
        : undefined;
    onAddGames([newValue.gameId], remembered);
    resetSearchState();
    setIsPopupOpen(false);
  };

  const statusHelperText = useMemo(() => {
    if (rateLimited) {
      return "BGG search is temporarily rate-limited — enter Game IDs directly or pick cached games.";
    }
    if (searchError) {
      return "Unable to reach BGG search right now — enter Game IDs directly.";
    }
    if (!isFocused || !trimmedQuery || isSearching) {
      return null;
    }
    if (
      options.length === 0 &&
      hasCompletedRemoteForQuery === trimmedQuery &&
      !shouldSkipRemoteSearchForNumericQuery(trimmedQuery)
    ) {
      return "No matching games found — you can also enter a BGG Game ID.";
    }
    if (
      options.length === 0 &&
      trimmedQuery.length > 0 &&
      trimmedQuery.length < searchProvider.minQueryLength &&
      parseNumericIdQuery(trimmedQuery).length === 0
    ) {
      if (indexStatus === "loading") {
        return null;
      }
      if (indexStatus === "ready") {
        return `No ranked matches — type at least ${searchProvider.minQueryLength} letters to search all of BGG, or enter Game ID(s).`;
      }
      return `Type at least ${searchProvider.minQueryLength} letters to search BGG, or enter Game ID(s).`;
    }
    return null;
  }, [
    rateLimited,
    searchError,
    isFocused,
    trimmedQuery,
    isSearching,
    options.length,
    hasCompletedRemoteForQuery,
    searchProvider.minQueryLength,
    indexStatus,
  ]);

  const showSpinner = isSearching || isLoadingExternal;
  const placeholder = isAdvanced ? "Search by name or enter ID(s)" : "Search BGG games or enter ID(s)";

  return (
    <Box sx={{ width: "100%" }}>
      <Autocomplete<GameSearchOption, false, false, true>
        id="input-game"
        freeSolo
        clearOnBlur={false}
        size="small"
        open={isPopupOpen && (options.length > 0 || isSearching)}
        onOpen={() => {
          setIsPopupOpen(true);
          ensureStaticIndexLoaded();
        }}
        onClose={(_, reason) => {
          if (reason === "selectOption" && keepOpenOnSelectRef.current) {
            keepOpenOnSelectRef.current = false;
            return;
          }
          setIsPopupOpen(false);
        }}
        value={null}
        inputValue={inputValue}
        options={options}
        loading={isSearching}
        loadingText="Searching BGG..."
        filterOptions={x => x}
        isOptionEqualToValue={(option, value) =>
          option.gameId === value.gameId &&
          option.action === value.action &&
          Boolean(option.manualIds) === Boolean(value.manualIds)
        }
        getOptionLabel={option => {
          if (typeof option === "string") return option;
          return option.name;
        }}
        onChange={handleAutocompleteChange}
        onHighlightChange={(_, option) => {
          highlightedOptionRef.current = option;
        }}
        onInputChange={(_, newInputValue, reason) => {
          if (reason === "input" || reason === "clear") {
            onInputValueChange(newInputValue);
            if (reason === "input" && newInputValue.trim().length > 0) {
              setIsPopupOpen(true);
              ensureStaticIndexLoaded();
            }
          }
        }}
        onFocus={() => {
          setIsFocused(true);
          setIsPopupOpen(true);
          ensureStaticIndexLoaded();
        }}
        onBlur={() => setIsFocused(false)}
        ListboxProps={{ style: { maxHeight: 280 } }}
        sx={{
          width: "100%",
          "& .MuiInputBase-input": {
            fontSize: "16px",
          },
          "& .MuiAutocomplete-inputRoot": {
            paddingRight: "0 !important",
          },
        }}
        renderOption={(props, option) => {
          const { key: _muiKey, ...liProps } = props as React.HTMLAttributes<HTMLLIElement> & { key?: React.Key };
          if (option.action === "search-bgg") {
            return (
              <li
                key={`search-bgg-${option.searchAllBggQuery}`}
                {...liProps}
                style={{
                  ...(liProps.style ?? {}),
                  borderTop: "1px solid #e5e7eb",
                  marginTop: 4,
                  paddingTop: 8,
                  paddingBottom: 8,
                }}
              >
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, width: "100%", minWidth: 0 }}>
                  <Search sx={{ fontSize: 16, color: "#348CE9", flexShrink: 0 }} />
                  <Box sx={{ minWidth: 0, display: "flex", flexWrap: "wrap", alignItems: "baseline", columnGap: 0.75 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600, color: "#348CE9" }}>
                      {option.name}
                    </Typography>
                    <Typography variant="caption" sx={{ color: "#6b7280" }}>
                      (includes expansions &amp; unranked games)
                    </Typography>
                  </Box>
                </Box>
              </li>
            );
          }

          if (option.source === "manual") {
            return (
              <li key={`manual-${option.manualIds?.join("-") ?? option.gameId}`} {...liProps}>
                <Typography variant="body2" sx={{ fontWeight: 600, color: "#348CE9" }}>
                  {option.name}
                </Typography>
              </li>
            );
          }

          return (
            <li key={`game-${option.gameId}`} {...liProps}>
              <Box
                sx={{
                  display: "flex",
                  alignItems: "baseline",
                  justifyContent: "space-between",
                  width: "100%",
                  gap: 1.5,
                  minWidth: 0,
                }}
              >
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography
                    variant="body2"
                    component="span"
                    sx={{
                      fontWeight: option.source === "cache" || option.source === "index" ? 700 : 600,
                      color: "#222",
                    }}
                  >
                    {option.name}
                  </Typography>
                  {option.yearPublished && (
                    <>
                      {" "}
                      <Typography variant="caption" component="span" sx={{ color: "#666", ml: 0.75 }}>
                        ({option.yearPublished})
                      </Typography>
                    </>
                  )}
                  {option.isExpansion && (
                    <>
                      {" "}
                      <Typography variant="caption" component="span" sx={{ color: "#888", ml: 0.75 }}>
                        Exp
                      </Typography>
                    </>
                  )}
                </Box>
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                    flexShrink: 0,
                    color: "#666",
                  }}
                >
                  {option.bggRank !== undefined && option.bggRank > 0 && (
                    <Typography variant="caption" sx={{ color: "#348CE9", fontWeight: 600 }}>
                      Rank #{option.bggRank}
                    </Typography>
                  )}
                  {option.avgPlayerRating !== undefined && option.avgPlayerRating > 0 && (
                    <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.25, color: "#e67e22" }}>
                      <Star sx={{ fontSize: 13 }} />
                      <Typography variant="caption" sx={{ fontWeight: 600 }}>
                        {option.avgPlayerRating.toFixed(1)}
                      </Typography>
                    </Box>
                  )}
                  <Typography variant="caption" sx={{ color: "#888", fontFamily: "monospace" }}>
                    #{option.gameId}
                  </Typography>
                </Box>
              </Box>
            </li>
          );
        }}
        renderInput={params => {
          const { ref: muiInputRef, ...restInputProps } =
            params.inputProps as React.InputHTMLAttributes<HTMLInputElement> & {
              ref?: React.Ref<HTMLInputElement>;
            };
          const handleMergedInputRef = (el: HTMLInputElement | null) => {
            if (typeof muiInputRef === "function") {
              muiInputRef(el);
            } else if (muiInputRef && "current" in muiInputRef) {
              (muiInputRef as React.MutableRefObject<HTMLInputElement | null>).current = el;
            }
            if (inputRef) {
              (inputRef as React.MutableRefObject<HTMLInputElement | null>).current = el;
            }
          };

          return (
            <TextField
              {...params}
              name="game"
              variant="standard"
              size="small"
              fullWidth
              label={isAdvanced ? "BGG Game(s)" : undefined}
              placeholder={placeholder}
              inputRef={handleMergedInputRef}
              onClick={() => {
                setIsPopupOpen(true);
                ensureStaticIndexLoaded();
              }}
              onPaste={onPaste}
              onKeyDown={e => {
                if (
                  e.key === "Enter" &&
                  inputValue.trim() === "" &&
                  !highlightedOptionRef.current &&
                  onSubmit
                ) {
                  e.preventDefault();
                  (e.target as HTMLElement)?.blur();
                  onSubmit();
                }
              }}
              inputProps={{
                ...restInputProps,
                autoCapitalize: "none",
                autoCorrect: "off",
                spellCheck: false,
              }}
              InputProps={{
                ...params.InputProps,
                style: { paddingRight: 0 },
                endAdornment: (
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      gap: "2px",
                      flexShrink: 0,
                    }}
                  >
                    {showSpinner && (
                      <CircularProgress size={16} aria-label="Searching BGG" />
                    )}
                    <IconButton
                      aria-label="Clear game search"
                      disabled={!inputValue}
                      onClick={resetSearchState}
                    >
                      <Clear />
                    </IconButton>
                  </Box>
                ),
              }}
            />
          );
        }}
      />
      {statusHelperText && (
        <FormHelperText sx={{ marginTop: "2px", color: rateLimited || searchError ? "#b45309" : "#666" }}>
          {statusHelperText}
        </FormHelperText>
      )}
      {showChipsBelow && selectedGameIds.length > 0 && (
        <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px", mt: "6px" }}>
          {selectedGameIds.map(id => {
            const meta = knownGames[id] ?? getCachedGameMeta(id);
            const displayLabel = meta?.name ?? `#${id}`;
            const tooltip =
              displayLabel !== `#${id}`
                ? `${displayLabel}${meta?.yearPublished ? ` (${meta.yearPublished})` : ""} — #${id}`
                : `Game ID #${id}`;
            return (
              <Chip
                key={id}
                size="small"
                label={displayLabel}
                title={tooltip}
                onDelete={() => onRemoveGame?.(id)}
                sx={{
                  maxWidth: 220,
                  height: 24,
                  "& .MuiChip-label": {
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    fontSize: "12px",
                    paddingLeft: "8px",
                    paddingRight: "6px",
                  },
                }}
              />
            );
          })}
          {selectedGameIds.length >= 2 && onClearSelectedGames && (
            <Button
              size="small"
              onClick={onClearSelectedGames}
              sx={{ textTransform: "none", minWidth: "auto", fontSize: "12px", py: 0, px: 0.75 }}
            >
              Clear
            </Button>
          )}
        </Box>
      )}
    </Box>
  );
}

export default GameSearchInput;
