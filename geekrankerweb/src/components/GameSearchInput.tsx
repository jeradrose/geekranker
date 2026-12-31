import React, { useEffect, useMemo, useRef, useState } from "react";
import Clear from "@mui/icons-material/Clear";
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
  GameSearchProvider,
  GameSearchSuggestion,
  bggGameSearchProvider,
  getCachedGameMeta,
  parseNumericIdQuery,
  rankAndMergeSearchResults,
  searchLocalGameCache,
  shouldSkipRemoteSearchForNumericQuery,
} from "../domain/gameSearch";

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
}

const formatManualIdsLabel = (ids: number[], knownGames: Record<number, KnownGameMeta>): string => {
  if (ids.length === 1) {
    const id = ids[0];
    const meta = knownGames[id] ?? getCachedGameMeta(id);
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

  const highlightedOptionRef = useRef<GameSearchOption | string | null>(null);

  const trimmedQuery = inputValue.trim();

  const localResults = useMemo(
    () => (trimmedQuery.length >= 2 ? searchLocalGameCache(trimmedQuery) : []),
    [trimmedQuery],
  );

  useEffect(() => {
    const shouldSkip =
      trimmedQuery.length < searchProvider.minQueryLength ||
      shouldSkipRemoteSearchForNumericQuery(trimmedQuery);

    if (shouldSkip) {
      setRemoteState({ query: "", items: [] });
      setIsSearching(false);
      setRateLimited(false);
      setSearchError(undefined);
      setHasCompletedRemoteForQuery(null);
      return;
    }

    const controller = new AbortController();
    let active = true;
    setIsSearching(true);
    setRateLimited(false);
    setSearchError(undefined);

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
    }, searchProvider.debounceMs);

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmedQuery, searchProvider]);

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
    const merged = rankAndMergeSearchResults(trimmedQuery, localResults, effectiveRemoteResults, {
      excludeIds: selectedGameIds,
      limit: 50,
    });

    const parsedIds = parseNumericIdQuery(trimmedQuery);
    const newIds = parsedIds.filter(id => !selectedGameIds.includes(id));

    if (newIds.length > 0) {
      const manualOption: GameSearchOption = {
        gameId: newIds[0],
        name: formatManualIdsLabel(newIds, knownGames),
        source: "manual",
        manualIds: newIds,
      };
      return [manualOption, ...merged];
    }

    return merged;
  }, [trimmedQuery, localResults, effectiveRemoteResults, selectedGameIds, knownGames]);

  const resetSearchState = () => {
    onInputValueChange("");
    setRemoteState({ query: "", items: [] });
    setRateLimited(false);
    setSearchError(undefined);
    setHasCompletedRemoteForQuery(null);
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
      }
      return;
    }

    if (newValue.manualIds?.length) {
      const cached = newValue.manualIds.length === 1 ? getCachedGameMeta(newValue.manualIds[0]) : null;
      const remembered = cached?.name
        ? {
            gameId: newValue.manualIds[0],
            name: cached.name,
            yearPublished: cached.yearPublished,
          }
        : undefined;
      onAddGames(newValue.manualIds, remembered);
      resetSearchState();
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
        value={null}
        inputValue={inputValue}
        options={options}
        loading={isSearching}
        loadingText="Searching BGG..."
        filterOptions={x => x}
        isOptionEqualToValue={(option, value) =>
          option.gameId === value.gameId && Boolean(option.manualIds) === Boolean(value.manualIds)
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
          }
        }}
        onFocus={() => setIsFocused(true)}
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
