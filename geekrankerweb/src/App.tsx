import React, { useCallback, useDeferredValue, useEffect, useState, useRef, useMemo } from 'react';
import styled, { createGlobalStyle } from "styled-components"

import "typeface-open-sans";

import Clear from '@mui/icons-material/Clear';
import Download from '@mui/icons-material/Download';
import Link from '@mui/icons-material/Link';
import Refresh from '@mui/icons-material/Refresh';
import Search from '@mui/icons-material/Search';
import SettingsIcon from '@mui/icons-material/Settings';
import { TextField, Button, CircularProgress, IconButton, InputAdornment, Tabs, Tab, FormControl, Select, MenuItem, Tooltip, Snackbar } from '@mui/material';
import { createTheme, ThemeProvider } from '@mui/material';

import { Game } from './models';
import { getStringQueryParam, getQueryParam, QueryParams, SelectedTab, getBoolQueryParam, getTypedStringQueryParam, getNumberQueryParam, DisplayMode, ListMatchMode, MetadataMatchMode, StatusMatchMode, SortDirection, getDefaultSortDirection, getUsernamesFromString, getGameIdsFromString, getIdFromString, getIsMobileView, ApiState, CurrentlyLoading, SetApiState, parsePlayerCounts, serializePlayerCounts, parseIdList, serializeIdList, parseStringList, serializeStringList, parseOptionalNumber, formatRangeFilterLabel } from './Utilities';
import GameRanker from './GameRanker';
import { RefreshOptions, getRankings } from './GrApi';
import { FilterOptions, GameIdFilter, getDynamicMetadataFacets, getFilteredGames as filterGames, matchesGameSearch } from './domain/filtering';
import { getTopRankedGameIds, loadStaticGameIndex } from './domain/gameIndex';
import { PasteField, getTabDisplayLabel, resolvePasteAction } from './domain/paste';
import { ScoringOptions, getGrIndexBreakdown, getRatedGameStats, updateAllCalculatedScores as applyCalculatedScores, updateAllRanks as applyRanks } from './domain/scoring';
import { getSortedGames as sortGames } from './domain/sorting';
import { downloadCsvFile, getCsvFromGames } from './domain/csv';
import { buildQueryUrl } from './domain/urlState';
import LoadingOverlay, { EmptyState } from './components/LoadingOverlay';
import IntroCards from './components/IntroCards';
import GameSearchInput, { KnownGameMeta } from './components/GameSearchInput';
import SettingsDrawer from './components/SettingsDrawer';
import GameDetailDrawer from './components/GameDetailDrawer';
import logo from './images/logo.png';

const theme = createTheme({
  typography: {
    fontFamily: 'Open Sans',
    fontWeightRegular: 600,
  },
  components: {
    MuiRadio: {
      styleOverrides: {
        root: {
          paddingLeft: 9,
          paddingRight: 9,
          paddingTop: 5,
          paddingBottom: 5,
        }
      }
    }
  }
});

const GlobalStyle = createGlobalStyle`
  html {
    width: 100%;

    @media (min-width: 600px) {
      overflow-x: clip;
      overflow-y: auto;
    }
  }

  body {
    width: 100%;
    font-family: 'Open Sans';
    font-weight: 600;
    color: #333;
    margin: 0;
    padding: 0;
    background-color: #eee;
  }
`;

const AppShell = styled.div<{ $lockedTableLayout: boolean; $mobileHorizontalTable?: boolean; $hasFooter?: boolean }>`
  display: flex;
  flex-direction: column;
  width: ${props => props.$mobileHorizontalTable ? 'max-content' : '100%'};
  min-width: 100%;
  box-sizing: border-box;
  padding-bottom: ${props => props.$hasFooter ? '40px' : '0px'};
  ${props => props.$lockedTableLayout
    ? `
      height: 100vh;
      height: 100dvh;
      overflow: hidden;

      @media (max-height: 480px) {
        height: auto;
        min-height: 100vh;
        overflow: visible;
      }
    `
    : `
      min-height: 100vh;
    `
  }
`;

const PageHeaderContainer = styled.div<{ $compact?: boolean; $stickyHorizontal?: boolean }>`
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  box-sizing: border-box;
  width: 100%;
  max-width: 100vw;
  padding: 15px 15px 0 15px;

  ${props => props.$stickyHorizontal && `
    position: sticky;
    left: 0;
    width: 100vw;
    max-width: 100vw;
  `}

  ${props => props.$compact && `
    @media (max-width: 599px) {
      padding: 8px 12px 0 12px;
    }
  `}
`;

const PageHeader = styled.div`
  display: inline-flex;
  justify-content: space-between;
  align-items: flex-end;
  flex-grow: 1;
  flex-wrap: wrap-reverse;
  gap: 10px;
  min-width: 0;
  width: 100%;
`;

const Form = styled.div<{ $compact?: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 10px;
  flex-grow: 1;
  max-width: 700px;
  min-width: 0;
  width: 100%;

  ${props => props.$compact && `
    @media (max-width: 599px) {
      gap: 6px;
      margin-bottom: 4px;
    }
  `}
`;

const InputContainer = styled.div`
  position: relative;
`;

const Input = styled(TextField)`
  box-sizing: border-box;
  width: 100%;
  // background-color: #fff;
`;

const BggLink = styled.a`
  position: absolute;
  color: #348CE9;
  text-decoration: none;
  cursor: pointer;
  right: 45px;
  margin-top: 3px;
  max-width: calc(100% - 150px);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  z-index: 20;
`;

const Buttons = styled.div<{ $compact?: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding: 10px 0;

  ${props => props.$compact && `
    @media (max-width: 599px) {
      padding: 4px 0;
    }
  `}
`;

const ButtonsList = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;

  @media (min-width: 600px) {
    gap: 16px;
  }
`;

const Logo = styled.img<{ $compact?: boolean }>`
  max-width: 100%;
  width: 400px;
  object-fit: contain;
  padding: 5px 0;
  cursor: pointer;

  ${props => props.$compact && `
    @media (max-width: 599px) {
      max-height: 40px;
      width: auto;
      padding: 2px 0;
    }
  `}
`;

const TableToolbar = styled.div<{ $compact?: boolean; $stickyHorizontal?: boolean }>`
  box-sizing: border-box;
  flex-shrink: 0;
  width: 100%;
  max-width: 100vw;
  padding: 0 15px 8px 15px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;

  ${props => props.$stickyHorizontal && `
    position: sticky;
    left: 0;
    width: 100vw;
    max-width: 100vw;
  `}

  ${props => props.$compact && `
    @media (max-width: 599px) {
      padding: 0 12px 6px 12px;
      gap: 6px;
    }
  `}
`;

const VALID_TABS: readonly SelectedTab[] = ['user', 'game', 'thread', 'geeklist', 'advanced'];
const VALID_GAMES_PER_PAGE = [25, 50, 100, 200, 500, 1000];

const getInitialTab = (): SelectedTab => {
  const raw = getStringQueryParam(QueryParams.SelectedTab);
  return (VALID_TABS as readonly string[]).includes(raw) ? (raw as SelectedTab) : 'user';
};

const getInitialGamesPerPage = (): number => {
  const parsed = parseInt(localStorage.getItem("gamesPerPage") || "100", 10);
  return VALID_GAMES_PER_PAGE.includes(parsed) ? parsed : 100;
};

const SAVED_USERNAMES_KEY = "savedUsernames";
const EMPTY_STRINGS: string[] = [];
const EMPTY_NUMBERS: number[] = [];

function App() {
  const urlUsernames = getQueryParam(QueryParams.Usernames);
  const [usernamesInput, setUsernamesInput] = useState<string>(() => urlUsernames || localStorage.getItem(SAVED_USERNAMES_KEY) || "");
  const [stagedGameIds, setStagedGameIds] = useState<number[]>(() => getGameIdsFromString(getQueryParam(QueryParams.GameIds)));
  const [gameSearchQuery, setGameSearchQuery] = useState<string>("");
  const [knownGameMeta, setKnownGameMeta] = useState<Record<number, KnownGameMeta>>({});
  const [loadingTopPreset, setLoadingTopPreset] = useState<number | null>(null);
  const [threadIdInput, setThreadIdInput] = useState<string>(getQueryParam(QueryParams.ThreadId) || "");
  const [geekListIdInput, setGeekListIdInput] = useState<string>(getQueryParam(QueryParams.GeekListId) || "");

  const usernamesRef = useRef<HTMLInputElement>(null);
  const gameIdsRef = useRef<HTMLInputElement>(null);
  const threadIdRef = useRef<HTMLInputElement>(null);
  const geekListIdRef = useRef<HTMLInputElement>(null);

  const renderCount = useRef<number>(0);
  const activeAbortControllerRef = useRef<AbortController | null>(null);

  // User option nullable defaults
  const idealTimeDefault = 60;
  const idealWeightDefault = 3;
  const idealYearDefault = new Date().getFullYear();

  const [tab, setTab] = useState<SelectedTab>(getInitialTab);
  const [screenWidth, setScreenWidth] = useState(window.innerWidth);
  const [allGames, setAllGames] = useState<Game[]>([]);

  // Standard options
  const [usernames, setUsernames] = useState<string[]>(getUsernamesFromString(getQueryParam(QueryParams.Usernames)));
  const [gameIds, setGameIds] = useState<number[]>(getGameIdsFromString(getQueryParam(QueryParams.GameIds)));
  const [threadId, setThreadId] = useState<number | undefined>(getIdFromString(getQueryParam(QueryParams.ThreadId)));
  const [geekListId, setGeekListId] = useState<number | undefined>(getIdFromString(getQueryParam(QueryParams.GeekListId)));

  const [threadTitle, setThreadTitle] = useState<string>("");
  const [geekListTitle, setGeekListTitle] = useState<string>("");

  const [showDrawer, setShowDrawer] = useState<boolean>(false);
  const [showAllSettings, setShowAllSettings] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedGameId, setSelectedGameId] = useState<number | null>(null);
  const [hiddenGameIds, setHiddenGameIds] = useState<number[]>(() => parseIdList(getQueryParam(QueryParams.HiddenGameIds)));
  const hiddenGameIdsKey = hiddenGameIds.join(',');

  const handleRestoreHiddenGames = () => {
    setHiddenGameIds([]);
  };

  // Standard options
  const [sort, setSort] = useState<string>(getStringQueryParam(QueryParams.Sort));
  const [sortDirection, setSortDirection] = useState<SortDirection>(() => {
    const param = getQueryParam(QueryParams.SortDirection);
    return (param === 'asc' || param === 'desc') ? param : getDefaultSortDirection(sort);
  });

  const sortRef = useRef<string>(sort);
  sortRef.current = sort;

  const handleSortChange = useCallback((nextSort: string) => {
    if (nextSort === sortRef.current) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSort(nextSort);
      setSortDirection(getDefaultSortDirection(nextSort));
    }
  }, []);

  // Column visibility
  const [showGameId, setShowGameId] = useState<boolean>(getBoolQueryParam(QueryParams.ShowGameId));
  const [showThreadSequence, setShowThreadSequence] = useState<boolean>(getBoolQueryParam(QueryParams.ShowThreadSequence));
  const [showGeekListSequence, setShowGeekListSequence] = useState<boolean>(getBoolQueryParam(QueryParams.ShowGeekListSequence));
  const [showGrIndex, setShowGrIndex] = useState<boolean>(getBoolQueryParam(QueryParams.ShowGrIndex));
  const [showGeekRating, setShowGeekRating] = useState<boolean>(getBoolQueryParam(QueryParams.ShowGeekRating));
  const [showBggRank, setShowBggRank] = useState<boolean>(getBoolQueryParam(QueryParams.ShowBggRank));
  const [showAge, setShowAge] = useState<boolean>(getBoolQueryParam(QueryParams.ShowAge));
  const [showPlayerRating, setShowPlayerRating] = useState<boolean>(getBoolQueryParam(QueryParams.ShowPlayerRating));
  const [showUserRating, setShowUserRating] = useState<boolean>(getBoolQueryParam(QueryParams.ShowUserRating));
  const [showTime, setShowTime] = useState<boolean>(getBoolQueryParam(QueryParams.ShowTime));
  const [showWeight, setShowWeight] = useState<boolean>(getBoolQueryParam(QueryParams.ShowWeight));
  const [showPlayerCount, setShowPlayerCount] = useState<boolean>(getBoolQueryParam(QueryParams.ShowPlayerCount));
  const [showYear, setShowYear] = useState<boolean>(getBoolQueryParam(QueryParams.ShowYear));
  const [showIndividualUserRatings, setShowIndividualUserRatings] = useState<boolean>(getBoolQueryParam(QueryParams.ShowIndividualUserRatings));
  const [showStatus, setShowStatus] = useState<boolean>(getBoolQueryParam(QueryParams.ShowStatus));
  const [showPlays, setShowPlays] = useState<boolean>(getBoolQueryParam(QueryParams.ShowPlays));
  const [playerCounts, setPlayerCounts] = useState<number[]>(() => parsePlayerCounts(getQueryParam(QueryParams.PlayerCountRange), [2, 3, 4]));
  const [excludedScoredPlayerCounts, setExcludedScoredPlayerCounts] = useState<number[]>(() => {
    const rawScored = getQueryParam(QueryParams.ScoredPlayerCounts);
    if (!rawScored) return [];
    const initialVisible = parsePlayerCounts(getQueryParam(QueryParams.PlayerCountRange), [2, 3, 4]);
    const initialScored = parsePlayerCounts(rawScored, initialVisible);
    return initialVisible.filter(pc => !initialScored.includes(pc));
  });

  // Filter options
  const [includeOwned, setIncludeOwned] = useState<boolean>(getBoolQueryParam(QueryParams.IncludeOwned));
  const [includeWishlisted, setIncludeWishlisted] = useState<boolean>(getBoolQueryParam(QueryParams.IncludeWishlisted));
  const [includeRated, setIncludeRated] = useState<boolean>(getBoolQueryParam(QueryParams.IncludeRated));
  const [includeWantToPlay, setIncludeWantToPlay] = useState<boolean>(getBoolQueryParam(QueryParams.IncludeWantToPlay));
  const [includeWantToBuy, setIncludeWantToBuy] = useState<boolean>(getBoolQueryParam(QueryParams.IncludeWantToBuy));
  const [includeWantInTrade, setIncludeWantInTrade] = useState<boolean>(getBoolQueryParam(QueryParams.IncludeWantInTrade));
  const [includeForTrade, setIncludeForTrade] = useState<boolean>(getBoolQueryParam(QueryParams.IncludeForTrade));
  const [includePreordered, setIncludePreordered] = useState<boolean>(getBoolQueryParam(QueryParams.IncludePreordered));
  const [includePrevOwned, setIncludePrevOwned] = useState<boolean>(getBoolQueryParam(QueryParams.IncludePrevOwned));
  const [listMatchMode, setListMatchMode] = useState<ListMatchMode>(getTypedStringQueryParam<ListMatchMode>(QueryParams.ListMatchMode));
  const [statusMatchMode, setStatusMatchMode] = useState<StatusMatchMode>(getTypedStringQueryParam<StatusMatchMode>(QueryParams.StatusMatchMode));
  const [includeBase, setIncludeBase] = useState<boolean>(getBoolQueryParam(QueryParams.IncludeBase));
  const [includeExpansion, setIncludeExpansion] = useState<boolean>(getBoolQueryParam(QueryParams.IncludeExpansion));
  const [gameIdFilter, setGameIdFilter] = useState<GameIdFilter>(getTypedStringQueryParam<GameIdFilter>(QueryParams.GameIdFilter));
  const getInitialRangeInput = (queryParam: QueryParams): string => {
    const parsed = parseOptionalNumber(getQueryParam(queryParam), { min: 0 });
    return parsed === undefined ? "" : String(parsed);
  };
  const [minWeightInput, setMinWeightInput] = useState<string>(() => getInitialRangeInput(QueryParams.MinWeight));
  const [maxWeightInput, setMaxWeightInput] = useState<string>(() => getInitialRangeInput(QueryParams.MaxWeight));
  const [minTimeInput, setMinTimeInput] = useState<string>(() => getInitialRangeInput(QueryParams.MinTime));
  const [maxTimeInput, setMaxTimeInput] = useState<string>(() => getInitialRangeInput(QueryParams.MaxTime));
  const [minYearInput, setMinYearInput] = useState<string>(() => getInitialRangeInput(QueryParams.MinYear));
  const [maxYearInput, setMaxYearInput] = useState<string>(() => getInitialRangeInput(QueryParams.MaxYear));
  const [maxAgeInput, setMaxAgeInput] = useState<string>(() => {
    const parsed = parseOptionalNumber(getQueryParam(QueryParams.MaxAge), { min: 1, max: 99 });
    return parsed === undefined ? "" : String(parsed);
  });
  const getInitialMatchMode = (queryParam: QueryParams): MetadataMatchMode =>
    getQueryParam(queryParam) === "all" ? "all" : "any";
  const [selectedCategories, setSelectedCategories] = useState<string[]>(() => parseStringList(getQueryParam(QueryParams.FilterCategories)));
  const [categoryMatchMode, setCategoryMatchMode] = useState<MetadataMatchMode>(() => getInitialMatchMode(QueryParams.CategoryMatchMode));
  const [selectedMechanics, setSelectedMechanics] = useState<string[]>(() => parseStringList(getQueryParam(QueryParams.FilterMechanics)));
  const [mechanicMatchMode, setMechanicMatchMode] = useState<MetadataMatchMode>(() => getInitialMatchMode(QueryParams.MechanicMatchMode));
  const [selectedDesigners, setSelectedDesigners] = useState<string[]>(() => parseStringList(getQueryParam(QueryParams.FilterDesigners)));
  const [designerMatchMode, setDesignerMatchMode] = useState<MetadataMatchMode>(() => getInitialMatchMode(QueryParams.DesignerMatchMode));
  const [selectedPublishers, setSelectedPublishers] = useState<string[]>(() => parseStringList(getQueryParam(QueryParams.FilterPublishers)));
  const [publisherMatchMode, setPublisherMatchMode] = useState<MetadataMatchMode>(() => getInitialMatchMode(QueryParams.PublisherMatchMode));

  const minWeight = parseOptionalNumber(minWeightInput, { min: 0 });
  const maxWeight = parseOptionalNumber(maxWeightInput, { min: 0 });
  const minTime = parseOptionalNumber(minTimeInput, { min: 0 });
  const maxTime = parseOptionalNumber(maxTimeInput, { min: 0 });
  const minYear = parseOptionalNumber(minYearInput, { min: 0 });
  const maxYear = parseOptionalNumber(maxYearInput, { min: 0 });
  const maxAge = parseOptionalNumber(maxAgeInput, { min: 1, max: 99 });

  const selectedCategoriesKey = serializeStringList(selectedCategories) ?? "";
  const selectedMechanicsKey = serializeStringList(selectedMechanics) ?? "";
  const selectedDesignersKey = serializeStringList(selectedDesigners) ?? "";
  const selectedPublishersKey = serializeStringList(selectedPublishers) ?? "";

  const weightRangeLabel = formatRangeFilterLabel("Weight", minWeight, maxWeight);
  const timeRangeLabel = formatRangeFilterLabel("Time", minTime, maxTime, "m");
  const yearRangeLabel = formatRangeFilterLabel("Year", minYear, maxYear);
  const maxAgeLabel = maxAge !== undefined ? `Age ≤${maxAge}` : null;
  const hasActiveRangeFilters = Boolean(weightRangeLabel || timeRangeLabel || yearRangeLabel || maxAgeLabel);
  const hasActiveMetadataFilters = Boolean(
    selectedCategories.length ||
    selectedMechanics.length ||
    selectedDesigners.length ||
    selectedPublishers.length
  );

  const handleClearRangeFilters = () => {
    setMinWeightInput("");
    setMaxWeightInput("");
    setMinTimeInput("");
    setMaxTimeInput("");
    setMinYearInput("");
    setMaxYearInput("");
    setMaxAgeInput("");
  };

  const handleClearMetadataFilters = () => {
    setSelectedCategories([]);
    setSelectedMechanics([]);
    setSelectedDesigners([]);
    setSelectedPublishers([]);
    setCategoryMatchMode("any");
    setMechanicMatchMode("any");
    setDesignerMatchMode("any");
    setPublisherMatchMode("any");
  };

  // Scoring options
  const [scorePlayerCount, setScorePlayerCount] = useState<boolean>(getBoolQueryParam(QueryParams.ScorePlayerCount));
  const [scoreIdealWeight, setScoreIdealWeight] = useState<boolean>(getBoolQueryParam(QueryParams.IdealWieght));
  const [idealWeight, setIdealWeight] = useState<number>(getNumberQueryParam(QueryParams.IdealWieght) || idealWeightDefault);
  const [scoreIdealTime, setScoreIdealTime] = useState<boolean>(getBoolQueryParam(QueryParams.IdealTime));
  const [idealTime, setIdealTime] = useState<number>(getNumberQueryParam(QueryParams.IdealTime) || idealTimeDefault);
  const [scoreIdealYear, setScoreIdealYear] = useState<boolean>(getBoolQueryParam(QueryParams.IdealYear));
  const [idealYear, setIdealYear] = useState<number>(getNumberQueryParam(QueryParams.IdealYear) || idealYearDefault);
  const [scoreUserRating, setScoreUserRating] = useState<boolean>(getBoolQueryParam(QueryParams.ScoreUserRating));
  const [scorePlayerRating, setScorePlayerRating] = useState<boolean>(getBoolQueryParam(QueryParams.ScorePlayerRating));
  const [scoreGeekRating, setScoreGeekRating] = useState<boolean>(getBoolQueryParam(QueryParams.ScoreGeekRating));

  // UI options
  const [singleColumnView, setSingleColumnView] = useState<boolean>(localStorage.getItem("singleColumnView") === "true");
  const [gamesPerPage, setGamesPerPage] = useState<number>(getInitialGamesPerPage);
  const [page, setPage] = useState<number>(1);
  const [showTips, setShowTips] = useState<boolean>(false);

  const activeScoredPlayerCounts = useMemo(
    () => (scorePlayerCount ? playerCounts.filter(pc => !excludedScoredPlayerCounts.includes(pc)) : EMPTY_NUMBERS),
    [scorePlayerCount, playerCounts, excludedScoredPlayerCounts],
  );

  const playerCountStateRef = useRef({ scorePlayerCount, playerCounts, activeScoredPlayerCounts });
  playerCountStateRef.current = { scorePlayerCount, playerCounts, activeScoredPlayerCounts };

  const handleTogglePlayerCount = useCallback((count: number) => {
    const { playerCounts: currentCounts } = playerCountStateRef.current;
    if (currentCounts.includes(count)) {
      if (currentCounts.length <= 1) return;
      const next = currentCounts.filter(pc => pc !== count);
      setPlayerCounts(next);
      setExcludedScoredPlayerCounts(prev => prev.filter(pc => pc !== count));
    } else {
      setPlayerCounts([...currentCounts, count].sort((a, b) => a - b));
      setExcludedScoredPlayerCounts(prev => prev.filter(pc => pc !== count));
    }
  }, []);

  const handleToggleScoredPlayerCount = useCallback((count: number) => {
    const {
      scorePlayerCount: isScoring,
      playerCounts: currentCounts,
      activeScoredPlayerCounts: currentScored,
    } = playerCountStateRef.current;
    if (!isScoring) {
      if (!currentCounts.includes(count)) {
        setPlayerCounts([...currentCounts, count].sort((a, b) => a - b));
      }
      setScorePlayerCount(true);
      setExcludedScoredPlayerCounts(currentCounts.filter(pc => pc !== count));
      return;
    }

    if (currentScored.includes(count)) {
      const nextScored = currentScored.filter(pc => pc !== count);
      if (nextScored.length === 0) {
        setScorePlayerCount(false);
        setExcludedScoredPlayerCounts([]);
      } else {
        setExcludedScoredPlayerCounts(prev => [...new Set([...prev, count])]);
      }
    } else {
      if (!currentCounts.includes(count)) {
        setPlayerCounts([...currentCounts, count].sort((a, b) => a - b));
      }
      setExcludedScoredPlayerCounts(prev => prev.filter(pc => pc !== count));
    }
  }, []);

  const handleSetScorePlayerCount: React.Dispatch<React.SetStateAction<boolean>> = useCallback((value) => {
    setScorePlayerCount(prev => {
      const next = typeof value === 'function' ? value(prev) : value;
      if (next) {
        setExcludedScoredPlayerCounts([]);
      }
      return next;
    });
  }, []);

  // Tab-scoped active inputs (only Advanced combines all sources)
  const activeUsernames = (tab === 'user' || tab === 'advanced') ? usernames : EMPTY_STRINGS;
  const activeGameIds = (tab === 'game' || tab === 'advanced') ? gameIds : EMPTY_NUMBERS;
  const activeThreadId = (tab === 'thread' || tab === 'advanced') ? threadId : undefined;
  const activeGeekListId = (tab === 'geeklist' || tab === 'advanced') ? geekListId : undefined;
  const playerCountsKey = playerCounts.join(',');
  const excludedScoredPlayerCountsKey = excludedScoredPlayerCounts.join(',');
  const activeUsernamesKey = activeUsernames.join('\0');
  const activeGameIdsKey = activeGameIds.join(',');
  const activeIncludeOwned = (tab === 'user' || tab === 'advanced') ? includeOwned : false;
  const activeIncludeWishlisted = (tab === 'user' || tab === 'advanced') ? includeWishlisted : false;
  const activeIncludeRated = (tab === 'user' || tab === 'advanced') ? includeRated : false;
  const activeIncludeWantToPlay = (tab === 'user' || tab === 'advanced') ? includeWantToPlay : false;
  const activeIncludeWantToBuy = (tab === 'user' || tab === 'advanced') ? includeWantToBuy : false;
  const activeIncludeWantInTrade = (tab === 'user' || tab === 'advanced') ? includeWantInTrade : false;
  const activeIncludeForTrade = (tab === 'user' || tab === 'advanced') ? includeForTrade : false;
  const activeIncludePreordered = (tab === 'user' || tab === 'advanced') ? includePreordered : false;
  const activeIncludePrevOwned = (tab === 'user' || tab === 'advanced') ? includePrevOwned : false;

  // Loading state (seed synchronously on initial URL load to avoid intro flash)
  const [apiState, setApiState] = useState<ApiState>(() => {
    let initialLoading: CurrentlyLoading | undefined;
    if (activeUsernames.length) {
      initialLoading = 'users';
    } else if (activeThreadId) {
      initialLoading = 'thread';
    } else if (activeGeekListId) {
      initialLoading = 'geeklist';
    } else if (activeGameIds.length) {
      initialLoading = 'games';
    }
    return initialLoading ? { currentlyLoading: initialLoading } : {};
  });

  // Track explicit user overrides vs. auto-hide for unrated collections (FEAT-01)
  const userExplicitShowUserRatingRef = useRef<boolean>(getQueryParam(QueryParams.ShowUserRating) !== null);
  const userExplicitScoreUserRatingRef = useRef<boolean>(getQueryParam(QueryParams.ScoreUserRating) !== null);
  const autoDisabledShowUserRatingRef = useRef<boolean>(false);
  const autoDisabledScoreUserRatingRef = useRef<boolean>(false);

  const handleSetShowUserRating: React.Dispatch<React.SetStateAction<boolean>> = useCallback((value) => {
    userExplicitShowUserRatingRef.current = true;
    autoDisabledShowUserRatingRef.current = false;
    setShowUserRating(value);
  }, []);

  const handleSetScoreUserRating: React.Dispatch<React.SetStateAction<boolean>> = useCallback((value) => {
    userExplicitScoreUserRatingRef.current = true;
    autoDisabledScoreUserRatingRef.current = false;
    setScoreUserRating(value);
  }, []);

  // Snackbar states
  const [openSnackbar, setOpenSnackbar] = useState<boolean>(false);
  const [snackbarMessage, setSnackbarMessage] = useState<string>("");
  const [snackbarKey, setSnackbarKey] = useState<number>(0);
  const [lastUndoAction, setLastUndoAction] = useState<{ type: 'hide' | 'remove'; gameId: number; name: string } | null>(null);
  const [isIncrementalGameLoading, setIsIncrementalGameLoading] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [refreshNonce, setRefreshNonce] = useState<number>(0);
  const pendingRefreshRef = useRef<RefreshOptions>({});

  const showSnackbar = useCallback((message: string, undoAction?: { type: 'hide' | 'remove'; gameId: number; name: string }) => {
    setSnackbarMessage(message);
    setLastUndoAction(undoAction ?? null);
    setSnackbarKey(prev => prev + 1);
    setOpenSnackbar(true);
  }, []);

  const tabRef = useRef<SelectedTab>(tab);
  tabRef.current = tab;
  const allGamesRef = useRef<Game[]>(allGames);
  allGamesRef.current = allGames;
  const mergedKnownGameMetaRef = useRef<Record<number, KnownGameMeta>>(knownGameMeta);

  const handleHideGame = useCallback((gameId: number) => {
    const game = allGamesRef.current.find(g => g.gameId === gameId);
    const name = game?.name ?? 'game';
    setHiddenGameIds(prev => prev.includes(gameId) ? prev : [...prev, gameId].sort((a, b) => a - b));
    showSnackbar(`Hid "${name}"`, { type: 'hide', gameId, name });
  }, [showSnackbar]);

  const handleRemoveGame = useCallback((gameId: number) => {
    const game = allGamesRef.current.find(g => g.gameId === gameId);
    const name = game?.name ?? mergedKnownGameMetaRef.current[gameId]?.name ?? `#${gameId}`;
    setGameIds(prev => prev.filter(id => id !== gameId));
    setStagedGameIds(prev => prev.filter(id => id !== gameId));
    setAllGames(prev => prev.filter(g => g.gameId !== gameId));
    showSnackbar(`Removed "${name}"`, { type: 'remove', gameId, name });
  }, [showSnackbar]);

  const handleRowGameAction = useCallback((gameId: number) => {
    if (tabRef.current === 'game') {
      handleRemoveGame(gameId);
    } else {
      handleHideGame(gameId);
    }
  }, [handleHideGame, handleRemoveGame]);

  const handleSelectGame = useCallback((game: Game) => {
    setSelectedGameId(game.gameId);
  }, []);

  const handleUndoAction = () => {
    if (!lastUndoAction) return;
    const { type, gameId } = lastUndoAction;
    if (type === 'hide') {
      setHiddenGameIds(prev => prev.filter(id => id !== gameId));
    } else {
      setGameIds(prev => prev.includes(gameId) ? prev : [...prev, gameId]);
      setStagedGameIds(prev => prev.includes(gameId) ? prev : [...prev, gameId]);
    }
    setLastUndoAction(null);
    setOpenSnackbar(false);
  };

  const handleAddGames = (ids: number[], remembered?: { gameId: number; name: string; yearPublished?: number }) => {
    if (remembered) {
      handleRememberGame(remembered);
    }
    const validIds = ids.filter(id => id > 0);
    if (validIds.length === 0) return;

    if (tab === 'game') {
      const nextIds = [...new Set([...gameIds, ...validIds])];
      if (nextIds.length === gameIds.length) {
        showSnackbar("Game is already in your list");
        return;
      }
      setStagedGameIds(nextIds);
      setGameIds(nextIds);
    } else {
      setStagedGameIds(prev => [...new Set([...prev, ...validIds])]);
    }
  };

  const handleClearGameList = () => {
    setStagedGameIds([]);
    setGameIds([]);
    setGameSearchQuery("");
    setAllGames([]);
  };

  const handleLoadTopGames = async (count: number) => {
    if (loadingTopPreset !== null || Boolean(apiState.currentlyLoading)) {
      return;
    }
    setLoadingTopPreset(count);
    const loaded = await loadStaticGameIndex(true);
    const ids = loaded ? getTopRankedGameIds(count) : [];
    setLoadingTopPreset(null);
    if (ids.length === 0) {
      showSnackbar("Unable to load BGG Top games index right now.");
      return;
    }
    setGameSearchQuery("");
    setStagedGameIds(ids);
    setGameIds(ids);
  };

  const queryValues: { [key in QueryParams]: SelectedTab | string | number | string[] | boolean | undefined } = {
    [QueryParams.SelectedTab]: tab,
    [QueryParams.Usernames]: usernames.length ? usernames.map(u => u.indexOf(' ') >= 0 ? `"${u}"` : u).join(' ') : undefined,
    [QueryParams.GameIds]: gameIds.length ? gameIds.join(' ') : undefined,
    [QueryParams.ThreadId]: threadId,
    [QueryParams.GeekListId]: geekListId,
    [QueryParams.Sort]: sort,
    [QueryParams.SortDirection]: sortDirection === getDefaultSortDirection(sort) ? undefined : sortDirection,
    [QueryParams.ShowGameId]: showGameId,
    [QueryParams.ShowThreadSequence]: showThreadSequence,
    [QueryParams.ShowGeekListSequence]: showGeekListSequence,
    [QueryParams.ShowGrIndex]: showGrIndex,
    [QueryParams.ShowUserRating]: showUserRating,
    [QueryParams.ShowPlayerRating]: showPlayerRating,
    [QueryParams.ShowGeekRating]: showGeekRating,
    [QueryParams.ShowPlayerCount]: showPlayerCount,
    [QueryParams.ShowWeight]: showWeight,
    [QueryParams.ShowTime]: showTime,
    [QueryParams.ShowYear]: showYear,
    [QueryParams.ShowIndividualUserRatings]: showIndividualUserRatings,
    [QueryParams.ShowStatus]: showStatus,
    [QueryParams.ShowPlays]: showPlays,
    [QueryParams.IncludeOwned]: includeOwned,
    [QueryParams.IncludeWishlisted]: includeWishlisted,
    [QueryParams.IncludeRated]: includeRated,
    [QueryParams.IncludeWantToPlay]: includeWantToPlay,
    [QueryParams.IncludeWantToBuy]: includeWantToBuy,
    [QueryParams.IncludeWantInTrade]: includeWantInTrade,
    [QueryParams.IncludeForTrade]: includeForTrade,
    [QueryParams.IncludePreordered]: includePreordered,
    [QueryParams.IncludePrevOwned]: includePrevOwned,
    [QueryParams.ListMatchMode]: listMatchMode,
    [QueryParams.StatusMatchMode]: statusMatchMode,
    [QueryParams.IncludeBase]: includeBase,
    [QueryParams.IncludeExpansion]: includeExpansion,
    [QueryParams.GameIdFilter]: gameIdFilter,
    [QueryParams.ScorePlayerCount]: scorePlayerCount,
    [QueryParams.PlayerCountRange]: serializePlayerCounts(playerCounts),
    [QueryParams.ScoredPlayerCounts]: (scorePlayerCount && excludedScoredPlayerCounts.length > 0 && activeScoredPlayerCounts.length > 0)
      ? serializePlayerCounts(activeScoredPlayerCounts)
      : undefined,
    [QueryParams.IdealWieght]: scoreIdealWeight ? idealWeight : undefined,
    [QueryParams.IdealTime]: scoreIdealTime ? idealTime : undefined,
    [QueryParams.IdealYear]: scoreIdealYear ? idealYear : undefined,
    [QueryParams.ScoreUserRating]: scoreUserRating,
    [QueryParams.ScorePlayerRating]: scorePlayerRating,
    [QueryParams.ScoreGeekRating]: scoreGeekRating,
    [QueryParams.HiddenGameIds]: serializeIdList(hiddenGameIds),
    [QueryParams.MinWeight]: minWeight,
    [QueryParams.MaxWeight]: maxWeight,
    [QueryParams.MinTime]: minTime,
    [QueryParams.MaxTime]: maxTime,
    [QueryParams.MinYear]: minYear,
    [QueryParams.MaxYear]: maxYear,
    [QueryParams.ShowBggRank]: showBggRank,
    [QueryParams.ShowAge]: showAge,
    [QueryParams.MaxAge]: maxAge,
    [QueryParams.FilterCategories]: selectedCategoriesKey || undefined,
    [QueryParams.FilterMechanics]: selectedMechanicsKey || undefined,
    [QueryParams.FilterDesigners]: selectedDesignersKey || undefined,
    [QueryParams.FilterPublishers]: selectedPublishersKey || undefined,
    [QueryParams.CategoryMatchMode]: selectedCategories.length >= 2 ? categoryMatchMode : undefined,
    [QueryParams.MechanicMatchMode]: selectedMechanics.length >= 2 ? mechanicMatchMode : undefined,
    [QueryParams.DesignerMatchMode]: selectedDesigners.length >= 2 ? designerMatchMode : undefined,
    [QueryParams.PublisherMatchMode]: selectedPublishers.length >= 2 ? publisherMatchMode : undefined,
  }

  const getShowGameId = () => showGameId;
  const getShowThreadSequence = () => tab === 'thread' || showThreadSequence;
  const getShowGeekListSequence = () => tab === 'geeklist' || showGeekListSequence;
  const getShowGrIndex = () => showGrIndex;

  const nextUrl = buildQueryUrl(window.location.pathname, tab, queryValues);

  // Update URL query params only when serialized URL changes
  useEffect(() => {
    if (nextUrl !== window.location.pathname + window.location.search) {
      window.history.replaceState({}, '', nextUrl);
    }
  }, [nextUrl]);

  const filterOptions: FilterOptions = {
    tab,
    includeOwned,
    includeWishlisted,
    includeRated,
    includeWantToPlay,
    includeWantToBuy,
    includeWantInTrade,
    includeForTrade,
    includePreordered,
    includePrevOwned,
    statusMatchMode,
    includeBase,
    includeExpansion,
    gameIdFilter,
    gameIds,
    listMatchMode,
    activeUsernames,
    hasThread: Boolean(activeThreadId),
    hasGeekList: Boolean(activeGeekListId),
    hasGameIds: activeGameIds.length > 0,
    searchQuery,
    hiddenGameIds,
    minWeight,
    maxWeight,
    minTime,
    maxTime,
    minYear,
    maxYear,
    maxAge,
    selectedCategories,
    categoryMatchMode,
    selectedMechanics,
    mechanicMatchMode,
    selectedDesigners,
    designerMatchMode,
    selectedPublishers,
    publisherMatchMode,
  };

  const scoringOptions: ScoringOptions = {
    activeUsernames,
    scoreUserRating,
    scorePlayerRating,
    scoreGeekRating,
    scoreIdealYear,
    idealYear,
    scorePlayerCount,
    playerCountRange: [playerCounts[0] ?? 2, playerCounts[playerCounts.length - 1] ?? 4],
    scoredPlayerCounts: activeScoredPlayerCounts,
    scoreIdealWeight,
    idealWeight,
    scoreIdealTime,
    idealTime,
  };
  const scoringOptionsRef = useRef<ScoringOptions>(scoringOptions);
  scoringOptionsRef.current = scoringOptions;

  const handleGetGrIndexBreakdown = useCallback(
    (game: Game) => getGrIndexBreakdown(game, scoringOptionsRef.current),
    [],
  );

  const getFilteredGames = (games: Game[] = allGames) => filterGames(games, filterOptions);

  const updateAllRanks = (games: Game[] = allGames) => applyRanks(games, { ...filterOptions, searchQuery: "" }, activeUsernames);

  const getSortedGames = () => sortGames(getFilteredGames(), sort, activeUsernames, sortDirection);

  const handleGameIdFilterChange = (event: React.ChangeEvent<HTMLInputElement>) =>
    setGameIdFilter((event.target as HTMLInputElement).value as GameIdFilter);

  const isIos = () => {
    return [
      'iPad Simulator',
      'iPhone Simulator',
      'iPod Simulator',
      'iPad',
      'iPhone',
      'iPod'
    ].includes(navigator.platform)
      // iPad on iOS 13 detection
      || (navigator.userAgent.includes("Mac") && "ontouchend" in document)
  }

  const updateMedia = () => {
    setScreenWidth(document.documentElement.clientWidth || document.body.clientWidth);
  };

  const handleSliderChange = (event: Event, callback: () => void) => {
    if (isIos() && event.type === 'mousedown') {
      return;
    }

    callback();
  }

  const getColumnWidth = (width: number, isShown: boolean) =>
    width * (isShown ? 1 : 0);

  const columnWidths =
    getColumnWidth(getIsMobileView(screenWidth) ? 200 : 260, true) // name
    + getColumnWidth(200, showGameId)
    + getColumnWidth(200, showThreadSequence)
    + getColumnWidth(200, showGeekListSequence)
    + getColumnWidth(200, showGrIndex)
    + getColumnWidth(200 * (showIndividualUserRatings ? activeUsernames.length : 1), showUserRating) // user rating(s)
    + getColumnWidth(120, showStatus)
    + getColumnWidth(90, showPlays)
    + getColumnWidth(200, showPlayerRating)
    + getColumnWidth(200, showGeekRating)
    + getColumnWidth(110, showBggRank)
    + getColumnWidth(85, showAge)
    + getColumnWidth(200 * playerCounts.length, showPlayerCount) // player count rating
    + getColumnWidth(200, showWeight)
    + getColumnWidth(200, showTime)
    + getColumnWidth(200, showYear)
    ;

  const displayMode: DisplayMode = columnWidths + 35 > screenWidth && singleColumnView && getIsMobileView(screenWidth) ? "vertical" : "horizontal";
  const lastSourceKeyRef = useRef<string>("");
  const lastBaseSourceKeyRef = useRef<string>("");

  const getApiData = async (signal?: AbortSignal) => {
    const guardedSetApiState: SetApiState = (updater) => {
      if (!signal?.aborted) {
        setApiState(updater);
      }
    };

    const hasAnySource = Boolean(activeUsernames.length || activeGameIds.length || activeThreadId || activeGeekListId);
    const sourceKey = `${tab}|${activeUsernamesKey}|${activeGameIdsKey}|${activeThreadId ?? ""}|${activeGeekListId ?? ""}`;
    const baseSourceKey = `${tab}|${activeUsernamesKey}|${activeThreadId ?? ""}|${activeGeekListId ?? ""}`;
    const isIncrementalGameUpdate = tab === 'game' && hasAnySource && lastSourceKeyRef.current.startsWith('game|') && allGames.length > 0;
    const isSameSource = hasAnySource && (
      sourceKey === lastSourceKeyRef.current ||
      (tab === 'advanced' && baseSourceKey === lastBaseSourceKeyRef.current && allGames.length > 0)
    );
    lastSourceKeyRef.current = sourceKey;
    lastBaseSourceKeyRef.current = baseSourceKey;

    if (!isSameSource && !isIncrementalGameUpdate) {
      setAllGames([]);
      setGeekListTitle("");
      setThreadTitle("");
      setSearchQuery("");
    }

    if (!hasAnySource) {
      setIsIncrementalGameLoading(false);
      guardedSetApiState(prev =>
        prev.currentlyLoading
          ? {
              ...prev,
              currentlyLoading: undefined,
              currentItem: undefined,
              maxItem: undefined,
              isRequestPending: undefined,
              retryAttempt: undefined,
              maxRetries: undefined,
            }
          : prev
      );
      return;
    }

    if (isIncrementalGameUpdate) {
      setIsIncrementalGameLoading(true);
    }

    guardedSetApiState(prev => ({
      ...prev,
      isTooManyRetries: undefined,
      errorMessage: undefined,
    }));

    try {
      const refreshOptions = pendingRefreshRef.current;
      pendingRefreshRef.current = {};

      const rankings = await getRankings(
        activeUsernames,
        activeGameIds,
        activeThreadId,
        activeGeekListId,
        apiState,
        guardedSetApiState,
        activeIncludeOwned,
        activeIncludeRated,
        activeIncludeWishlisted,
        signal,
        {
          includeWantToPlay: activeIncludeWantToPlay,
          includeWantToBuy: activeIncludeWantToBuy,
          includeWantInTrade: activeIncludeWantInTrade,
          includeForTrade: activeIncludeForTrade,
          includePreordered: activeIncludePreordered,
          includePrevOwned: activeIncludePrevOwned,
          statusMatchMode,
        },
        refreshOptions,
      );

      if (signal?.aborted) {
        return;
      }

      let effectiveScoreUserRating = scoreUserRating;

      if (activeUsernames.length > 0 && rankings.games.length > 0) {
        const { ratedCount, ratedRatio } = getRatedGameStats(rankings.games, activeUsernames);
        if (ratedRatio < 0.1) {
          let didAutoDisable = false;
          if (!userExplicitScoreUserRatingRef.current && scoreUserRating) {
            effectiveScoreUserRating = false;
            autoDisabledScoreUserRatingRef.current = true;
            setScoreUserRating(false);
            didAutoDisable = true;
          }
          if (!userExplicitShowUserRatingRef.current && showUserRating) {
            autoDisabledShowUserRatingRef.current = true;
            setShowUserRating(false);
            didAutoDisable = true;
          }
          if (didAutoDisable) {
            showSnackbar(
              ratedCount === 0
                ? "User Rating hidden and excluded from GR Index (no rated games found)."
                : "User Rating hidden and excluded from GR Index (fewer than 10% of games rated)."
            );
          }
        } else {
          if (autoDisabledScoreUserRatingRef.current && !userExplicitScoreUserRatingRef.current) {
            effectiveScoreUserRating = true;
            autoDisabledScoreUserRatingRef.current = false;
            setScoreUserRating(true);
          }
          if (autoDisabledShowUserRatingRef.current && !userExplicitShowUserRatingRef.current) {
            autoDisabledShowUserRatingRef.current = false;
            setShowUserRating(true);
          }
        }
      }

      applyCalculatedScores(rankings.games, { ...scoringOptions, scoreUserRating: effectiveScoreUserRating });
      updateAllRanks(rankings.games);
      setAllGames(rankings.games);
      setGeekListTitle(rankings.geekListTitle);
      setThreadTitle(rankings.threadTitle);
    } catch (ex) {
      if (signal?.aborted || (ex instanceof DOMException && ex.name === "AbortError") || (ex instanceof Error && ex.name === "AbortError")) {
        return;
      }
      console.error("Failed to load Geek Ranker data:", ex);
      guardedSetApiState(prev => {
        if (prev.isTooManyRetries || prev.errorMessage) {
          return prev;
        }
        return {
          ...prev,
          errorMessage: "An unexpected error occurred while loading games. Please try again.",
        };
      });
    } finally {
      if (!signal?.aborted) {
        setIsIncrementalGameLoading(false);
        setIsRefreshing(false);
        setApiState(prev => ({
          ...prev,
          currentlyLoading: undefined,
          currentItem: undefined,
          maxItem: undefined,
          isRequestPending: undefined,
              retryAttempt: undefined,
              maxRetries: undefined,
        }));
      }
    }
  };

  const getPlayerCountArray = () => playerCounts;

  const scoredGames = useMemo<Game[]>(() => {
    if (allGames.length === 0) return allGames;
    const next = allGames.map(g => ({ ...g }));
    applyCalculatedScores(next, scoringOptions);
    return next;
  }, [
    allGames,
    scorePlayerCount,
    scoreIdealWeight,
    scoreIdealTime,
    idealWeight,
    idealTime,
    idealYear,
    playerCountsKey,
    excludedScoredPlayerCountsKey,
    scoreUserRating,
    scorePlayerRating,
    scoreGeekRating,
    scoreIdealYear,
    tab,
    activeUsernamesKey,
  ]);

  const rankedGames = useMemo<Game[]>(() => {
    if (scoredGames.length === 0) return scoredGames;
    const next = scoredGames.map(g => ({
      ...g,
      userStats: g.userStats.map(us => ({ ...us })),
      playerCountStats: g.playerCountStats.map(pc => ({ ...pc })),
    }));
    applyRanks(next, { ...filterOptions, searchQuery: "" }, activeUsernames);
    return next;
  }, [
    scoredGames,
    tab,
    includeOwned,
    includeWishlisted,
    includeRated,
    includeWantToPlay,
    includeWantToBuy,
    includeWantInTrade,
    includeForTrade,
    includePreordered,
    includePrevOwned,
    statusMatchMode,
    includeBase,
    includeExpansion,
    gameIdFilter,
    activeGameIdsKey,
    listMatchMode,
    activeUsernamesKey,
    activeThreadId,
    activeGeekListId,
    hiddenGameIdsKey,
    minWeight,
    maxWeight,
    minTime,
    maxTime,
    minYear,
    maxYear,
    maxAge,
    selectedCategoriesKey,
    categoryMatchMode,
    selectedMechanicsKey,
    mechanicMatchMode,
    selectedDesignersKey,
    designerMatchMode,
    selectedPublishersKey,
    publisherMatchMode,
  ]);

  const unsearchedGames = useMemo(
    () => filterGames(rankedGames, { ...filterOptions, searchQuery: "" }),
    [
      rankedGames,
      tab,
      includeOwned,
      includeWishlisted,
      includeRated,
      includeWantToPlay,
      includeWantToBuy,
      includeWantInTrade,
      includeForTrade,
      includePreordered,
      includePrevOwned,
      statusMatchMode,
      includeBase,
      includeExpansion,
      gameIdFilter,
      activeGameIdsKey,
      listMatchMode,
      activeUsernamesKey,
      activeThreadId,
      activeGeekListId,
      hiddenGameIdsKey,
      minWeight,
      maxWeight,
      minTime,
      maxTime,
      minYear,
      maxYear,
      maxAge,
      selectedCategoriesKey,
      categoryMatchMode,
      selectedMechanicsKey,
      mechanicMatchMode,
      selectedDesignersKey,
      designerMatchMode,
      selectedPublishersKey,
      publisherMatchMode,
    ]
  );

  const facetDeps = [
    rankedGames,
    tab,
    includeOwned,
    includeWishlisted,
    includeRated,
    includeWantToPlay,
    includeWantToBuy,
    includeWantInTrade,
    includeForTrade,
    includePreordered,
    includePrevOwned,
    statusMatchMode,
    includeBase,
    includeExpansion,
    gameIdFilter,
    activeGameIdsKey,
    listMatchMode,
    activeUsernamesKey,
    activeThreadId,
    activeGeekListId,
    hiddenGameIdsKey,
    minWeight,
    maxWeight,
    minTime,
    maxTime,
    minYear,
    maxYear,
    maxAge,
    selectedCategoriesKey,
    categoryMatchMode,
    selectedMechanicsKey,
    mechanicMatchMode,
    selectedDesignersKey,
    designerMatchMode,
    selectedPublishersKey,
    publisherMatchMode,
  ];
  const categoryFacets = useMemo(() => getDynamicMetadataFacets(rankedGames, filterOptions, 'categories'), facetDeps);
  const mechanicFacets = useMemo(() => getDynamicMetadataFacets(rankedGames, filterOptions, 'mechanics'), facetDeps);
  const designerFacets = useMemo(() => getDynamicMetadataFacets(rankedGames, filterOptions, 'designers'), facetDeps);
  const publisherFacets = useMemo(() => getDynamicMetadataFacets(rankedGames, filterOptions, 'publishers'), facetDeps);

  const deferredSearchQuery = useDeferredValue(searchQuery);

  const filteredGames = useMemo(
    () => {
      if (!deferredSearchQuery.trim()) return unsearchedGames;
      return unsearchedGames.filter(g => matchesGameSearch(g.name, deferredSearchQuery));
    },
    [unsearchedGames, deferredSearchQuery]
  );

  const sortedGames = useMemo(
    () => sortGames(filteredGames, sort, activeUsernames, sortDirection),
    [
      filteredGames,
      sort,
      sortDirection,
      activeUsernamesKey,
      scorePlayerCount,
      scoreIdealWeight,
      scoreIdealTime,
      scoreIdealYear,
      idealWeight,
      idealTime,
      idealYear,
      playerCountsKey,
      excludedScoredPlayerCountsKey,
      scoreUserRating,
      scorePlayerRating,
      scoreGeekRating,
    ]
  );

  const downloadCsv = () => {
    const csvContent = getCsvFromGames({
      games: sortedGames,
      activeUsernames,
      showGameId: getShowGameId(),
      showThreadSequence: getShowThreadSequence(),
      showGeekListSequence: getShowGeekListSequence(),
      showGrIndex: getShowGrIndex(),
      showUserRating,
      showIndividualUserRatings,
      showStatus,
      showPlays,
      showPlayerRating,
      showGeekRating,
      showBggRank,
      showAge,
      showPlayerCount,
      playerCounts: getPlayerCountArray(),
      showWeight,
      showTime,
      showYear,
      includeMetadata: sortedGames.some(g =>
        Boolean(g.categories?.length || g.mechanics?.length || g.designers?.length || g.publishers?.length)
      ),
    });
    downloadCsvFile(csvContent);
  };

  const copyUrlToClipboard = () => {
    showSnackbar("Link to your Geek Ranker view copied to clipboard");
    navigator.clipboard.writeText(window.location.toString());
  }

  const copyThingLinkListToClipboard = () => {
    showSnackbar("BGG Thing links copied to clipboard");
    const bggThingLinks = sortedGames.map(g => `[thing=${g.gameId}]${g.name}[/thing]`).join('\n');
    navigator.clipboard.writeText(bggThingLinks);
  }

  const clearCache = () => {
    const savedUsernames = localStorage.getItem(SAVED_USERNAMES_KEY);
    const preservedKeys = (savedUsernames !== null ? 1 : 0) + 2;
    showSnackbar(`${Math.max(0, localStorage.length - preservedKeys)} items have been removed from cache`);
    localStorage.clear();

    localStorage.setItem("singleColumnView", singleColumnView.toString());
    localStorage.setItem("gamesPerPage", gamesPerPage.toString());
    if (savedUsernames !== null) {
      localStorage.setItem(SAVED_USERNAMES_KEY, savedUsernames);
    }
  }

  const prevUsernamesRef = useRef<string[]>(usernames);
  useEffect(() => {
    const formatted = usernames.map(u => u.indexOf(' ') >= 0 ? `"${u}"` : u).join(' ');
    if (usernames.length) {
      localStorage.setItem(SAVED_USERNAMES_KEY, formatted);
    }
    if (prevUsernamesRef.current !== usernames) {
      prevUsernamesRef.current = usernames;
      setUsernamesInput(formatted);
    }
  }, [usernames]);

  const prevGameIdsRef = useRef<number[]>(gameIds);
  useEffect(() => {
    if (prevGameIdsRef.current !== gameIds) {
      prevGameIdsRef.current = gameIds;
      setStagedGameIds(gameIds);
    }
  }, [gameIds]);

  const mergedKnownGameMeta = useMemo<Record<number, KnownGameMeta>>(() => {
    if (allGames.length === 0) return knownGameMeta;
    const next = { ...knownGameMeta };
    for (const g of allGames) {
      if (g.name) {
        next[g.gameId] = {
          name: g.name,
          yearPublished: g.yearPublished > 0 ? g.yearPublished : next[g.gameId]?.yearPublished,
        };
      }
    }
    return next;
  }, [knownGameMeta, allGames]);
  mergedKnownGameMetaRef.current = mergedKnownGameMeta;

  const handleRememberGame = (game: { gameId: number; name: string; yearPublished?: number }) => {
    setKnownGameMeta(prev => {
      const existing = prev[game.gameId];
      if (existing && existing.name === game.name && existing.yearPublished === game.yearPublished) {
        return prev;
      }
      return {
        ...prev,
        [game.gameId]: {
          name: game.name,
          yearPublished: game.yearPublished,
        },
      };
    });
  };

  useEffect(() => {
    setThreadIdInput(threadId?.toString() || "");
  }, [threadId]);

  useEffect(() => {
    setGeekListIdInput(geekListId?.toString() || "");
  }, [geekListId]);

  useEffect(() => {
    updateMedia();
    window.addEventListener("resize", updateMedia);
    return () => window.removeEventListener("resize", updateMedia);
  }, []);

  const cancelLoading = () => {
    activeAbortControllerRef.current?.abort();
    activeAbortControllerRef.current = null;
    setIsRefreshing(false);
    setApiState(prev => ({
      ...prev,
      currentlyLoading: undefined,
      currentItem: undefined,
      maxItem: undefined,
      isRequestPending: undefined,
      retryAttempt: undefined,
      maxRetries: undefined,
    }));
    showSnackbar("Loading cancelled.");
  };

  const handleRefresh = () => {
    const options: RefreshOptions =
      tab === 'user' || (tab === 'advanced' && activeUsernames.length > 0)
        ? { forceRefreshUsers: true, forceRefreshGames: false }
        : tab === 'game'
          ? { forceRefreshGames: true }
          : { forceRefreshUsers: false, forceRefreshGames: false };
    pendingRefreshRef.current = options;
    setIsRefreshing(true);
    setRefreshNonce(n => n + 1);
  };

  const refreshTooltip =
    tab === 'user' || (tab === 'advanced' && activeUsernames.length > 0)
      ? "Refresh user collection(s) from BGG — pulls new games, ratings, statuses, and plays without clearing cached games"
      : tab === 'game'
        ? "Refresh game details and ratings from BGG"
        : "Reload list from BGG and fetch any newly added games";

  useEffect(() => {
    const controller = new AbortController();
    activeAbortControllerRef.current = controller;
    getApiData(controller.signal);
    return () => {
      if (activeAbortControllerRef.current === controller) {
        activeAbortControllerRef.current = null;
      }
      controller.abort();
    };
  }, [tab, activeUsernamesKey, activeGameIdsKey, activeThreadId, activeGeekListId, activeIncludeOwned, activeIncludeWishlisted, activeIncludeRated, activeIncludeWantToPlay, activeIncludeWantToBuy, activeIncludeWantInTrade, activeIncludeForTrade, activeIncludePreordered, activeIncludePrevOwned, statusMatchMode, refreshNonce]);

  const selectedGame = useMemo(
    () => rankedGames.find(g => g.gameId === selectedGameId) ?? null,
    [rankedGames, selectedGameId]
  );

  const filteredGamesCount = filteredGames.length;

  useEffect(() => {
    const maxPage = Math.max(1, Math.ceil(filteredGamesCount / gamesPerPage));
    if (page > maxPage) {
      setPage(maxPage);
    }
  }, [gamesPerPage, filteredGamesCount, page]);

  useEffect(() => {
    localStorage.setItem("singleColumnView", singleColumnView.toString());
  }, [singleColumnView])

  useEffect(() => {
    localStorage.setItem("gamesPerPage", gamesPerPage.toString());
  }, [gamesPerPage])

  const prevUsernamesInputRef = useRef<string>(usernamesInput);
  useEffect(() => {
    if (prevUsernamesInputRef.current && !usernamesInput) {
      localStorage.removeItem(SAVED_USERNAMES_KEY);
    }
    prevUsernamesInputRef.current = usernamesInput;
    if (!usernamesInput && usernames.length) setUsernames([]);
    if (tab === 'advanced' && stagedGameIds.length === 0 && !gameSearchQuery.trim() && gameIds.length) setGameIds([]);
    if (!threadIdInput && threadId) setThreadId(undefined);
    if (!geekListIdInput && geekListId) setGeekListId(undefined);
  }, [tab, usernamesInput, stagedGameIds, gameSearchQuery, threadIdInput, geekListIdInput])

  useEffect(() => {
    if (apiState.usernamesNotFound) {
      showSnackbar(`Could not find user${apiState.usernamesNotFound.length > 1 ? "s" : ""} ${apiState.usernamesNotFound.map(u => `"${u}"`).join(', ')}, or no games were found.`);
      setApiState(prev => ({ ...prev, usernamesNotFound: undefined }));
    }
  }, [apiState])

  const setTextFieldStateValues = () => {
    const pendingGameIds = getGameIdsFromString(gameSearchQuery);
    const nextGameIds = [...new Set([...stagedGameIds, ...pendingGameIds])];
    setUsernames(getUsernamesFromString(usernamesInput));
    setStagedGameIds(nextGameIds);
    if (pendingGameIds.length > 0) {
      setGameSearchQuery("");
    }
    setGameIds(nextGameIds);
    setThreadId(getIdFromString(threadIdInput));
    setGeekListId(getIdFromString(geekListIdInput));
  };

  const resetInputs = () => {
    setTab('user');
    setUsernamesInput("");
    setStagedGameIds([]);
    setGameSearchQuery("");
    setThreadIdInput("");
    setGeekListIdInput("");
    localStorage.removeItem(SAVED_USERNAMES_KEY);
  }

  const inputKeyPress = (e: React.KeyboardEvent, ref: React.RefObject<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      ref.current?.blur();
      setTextFieldStateValues();
    }
  }

  const filterPaste = (e: React.ClipboardEvent, ref: React.RefObject<HTMLInputElement>) => {
    const targetField: PasteField | undefined =
      ref === usernamesRef ? 'user'
        : ref === gameIdsRef ? 'game'
          : ref === threadIdRef ? 'thread'
            : ref === geekListIdRef ? 'geeklist'
              : undefined;

    if (!targetField) {
      return;
    }

    const text = e.clipboardData.getData('text/plain') || e.clipboardData.getData('Text');
    const result = resolvePasteAction({
      text,
      activeTab: tab,
      targetField,
      currentValues: {
        user: usernamesInput,
        game: stagedGameIds.join(' '),
        thread: threadIdInput,
        geeklist: geekListIdInput,
      },
      selectionStart: ref.current?.selectionStart ?? null,
      selectionEnd: ref.current?.selectionEnd ?? null,
    });

    if (!result.handled) {
      return;
    }

    e.preventDefault();

    if (result.targetField === 'game') {
      const pastedIds = getGameIdsFromString(result.nextValue);
      if (result.switchedTab === 'game') {
        const deduped = [...new Set(pastedIds)];
        setStagedGameIds(deduped);
        setGameIds(deduped);
        setGameSearchQuery("");
        setTab('game');
        showSnackbar(`Switched to ${getTabDisplayLabel('game')} for pasted link`);
      } else if (result.redirectedOnAdvanced) {
        setStagedGameIds(prev => [...new Set([...prev, ...pastedIds])]);
        showSnackbar(`Pasted link into ${getTabDisplayLabel('game').replace(/^By /, '')} field`);
      } else {
        const baseIds = tab === 'game' ? gameIds : stagedGameIds;
        const pendingIds = getGameIdsFromString(gameSearchQuery);
        const merged = [...new Set([...baseIds, ...pendingIds, ...pastedIds])];
        setStagedGameIds(merged);
        if (tab === 'game') {
          setGameIds(merged);
        }
        setGameSearchQuery("");
      }
      return;
    }

    const setters: Record<Exclude<PasteField, 'game'>, React.Dispatch<React.SetStateAction<string>>> = {
      user: setUsernamesInput,
      thread: setThreadIdInput,
      geeklist: setGeekListIdInput,
    };

    setters[result.targetField](result.nextValue);

    if (result.switchedTab) {
      setTab(result.switchedTab);
      showSnackbar(`Switched to ${getTabDisplayLabel(result.switchedTab)} for pasted link`);
    } else if (result.redirectedOnAdvanced) {
      showSnackbar(`Pasted link into ${getTabDisplayLabel(result.targetField).replace(/^By /, '')} field`);
    } else if (result.cursorPosition !== undefined && ref.current) {
      const nextPos = result.cursorPosition;
      requestAnimationFrame(() => {
        if (ref.current === document.activeElement) {
          ref.current?.setSelectionRange(nextPos, nextPos);
        }
      });
    }
  };

  const input = (
    inputTab: SelectedTab,
    placeholder: string,
    value: string | undefined,
    setValue: (value: any) => void,
    ref: React.RefObject<HTMLInputElement>,
    linkUrl?: string,
    linkText?: string,
    isNumber?: boolean,
  ) => {
    return (tab === inputTab || tab === 'advanced') && (
      <InputContainer>
        <Input
          id={`input-${inputTab}`}
          name={inputTab}
          type="text"
          size='small'
          variant='standard'
          label={tab === 'advanced' ? placeholder : undefined}
          placeholder={tab !== 'advanced' ? placeholder : undefined}
          onKeyDown={e => inputKeyPress(e, ref)}
          onChange={e => setValue(e.target.value)}
          value={value}
          inputRef={ref}
          onPaste={e => filterPaste(e, ref)}
          InputProps={{
            inputProps: {
              autoCapitalize: 'none',
              inputMode: isNumber ? 'numeric' : 'text',
            },
            style: { paddingRight: 0 },
            endAdornment: (
              <IconButton aria-label={`Clear ${inputTab} input`} disabled={!value} onClick={() => setValue && setValue("")}>
                <Clear />
              </IconButton>
            )
          }}
        />
        {linkText && <BggLink href={linkUrl} target="_blank" rel="noopener noreferrer" style={{ top: tab === 'advanced' ? 22.5 : 6.5 }}>{linkText}</BggLink>}
      </InputContainer>
    );
  }

  renderCount.current++;
  const hasLoadedGames = allGames.length > 0;
  const isMobile = getIsMobileView(screenWidth);
  const lockedTableLayout = !isMobile && displayMode === "horizontal" && hasLoadedGames;
  const mobileHorizontalTable = isMobile && displayMode === "horizontal" && hasLoadedGames;
  const emptyFilterContent =
    hasLoadedGames &&
    sortedGames.length === 0 &&
    !apiState.currentlyLoading &&
    !apiState.isTooManyRetries &&
    !apiState.errorMessage ? (
      <div style={{
        margin: 15,
        padding: 15,
        maxWidth: 500,
        borderRadius: 20,
        backgroundColor: '#fcfcfc',
        border: '3px solid #348CE9',
        textAlign: 'center',
      }}>
        <div>No games match your current filters. Adjust Filters in Settings to see more games.</div>
        {(searchQuery.trim() || hiddenGameIds.length > 0 || hasActiveRangeFilters || hasActiveMetadataFilters) && (
          <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            {searchQuery.trim() && (
              <Button
                size="small"
                variant="outlined"
                onClick={() => setSearchQuery("")}
              >
                Clear search
              </Button>
            )}
            {(hasActiveRangeFilters || hasActiveMetadataFilters) && (
              <Button
                size="small"
                variant="outlined"
                onClick={() => {
                  handleClearRangeFilters();
                  handleClearMetadataFilters();
                }}
              >
                {hasActiveMetadataFilters ? "Clear filters" : "Clear range filters"}
              </Button>
            )}
            {hiddenGameIds.length > 0 && (
              <Button
                size="small"
                variant="outlined"
                onClick={handleRestoreHiddenGames}
              >
                Show hidden games
              </Button>
            )}
          </div>
        )}
      </div>
    ) : undefined;

  return (
    <>
      <GlobalStyle />
      <ThemeProvider theme={theme}>
        <AppShell $lockedTableLayout={lockedTableLayout} $mobileHorizontalTable={mobileHorizontalTable} $hasFooter={sortedGames.length > 0}>
          <PageHeaderContainer $compact={hasLoadedGames} $stickyHorizontal={mobileHorizontalTable}>
            <PageHeader>
              <Form $compact={hasLoadedGames}>
              {getIsMobileView(screenWidth) ?
                <FormControl variant="standard">
                  <Select
                    name="selectedTab"
                    value={tab}
                    onChange={e => setTab(e.target.value as SelectedTab)}
                    inputProps={{ id: 'mobile-tab-input', 'aria-label': 'Select mode' }}
                    MenuProps={{ disableScrollLock: true }}
                  >
                    <MenuItem value="user">By Username</MenuItem>
                    <MenuItem value="thread">By Thread</MenuItem>
                    <MenuItem value="geeklist">By GeekList</MenuItem>
                    <MenuItem value="game">By Game</MenuItem>
                    <MenuItem value="advanced">Advanced</MenuItem>
                  </Select>
                </FormControl>
                :
                <Tabs value={tab} onChange={(_, value) => setTab(value)} scrollButtons="auto">
                  <Tab value="user" label="By Username" />
                  <Tab value="thread" label="By Thread" />
                  <Tab value="geeklist" label="By GeekList" />
                  <Tab value="game" label="By Game" />
                  <Tab value="advanced" label="Advanced" />
                </Tabs>
              }
              {input('user', "BGG Username(s)", usernamesInput, setUsernamesInput, usernamesRef)}
              {(tab === 'game' || tab === 'advanced') && (
                <GameSearchInput
                  selectedGameIds={tab === 'game' ? gameIds : stagedGameIds}
                  onAddGames={handleAddGames}
                  onRemoveGame={(id) => setStagedGameIds(prev => prev.filter(x => x !== id))}
                  onClearSelectedGames={() => setStagedGameIds([])}
                  inputValue={gameSearchQuery}
                  onInputValueChange={setGameSearchQuery}
                  knownGames={mergedKnownGameMeta}
                  onSubmit={tab === 'advanced' ? setTextFieldStateValues : undefined}
                  onPaste={e => filterPaste(e, gameIdsRef)}
                  isAdvanced={tab === 'advanced'}
                  showChipsBelow={tab === 'advanced'}
                  isLoadingExternal={tab === 'game' && isIncrementalGameLoading}
                  inputRef={gameIdsRef}
                />
              )}
              {tab === 'game' && !hasLoadedGames && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 6,
                    marginTop: 2,
                    marginBottom: 4,
                  }}
                >
                  <span style={{ fontSize: 12, color: '#666' }}>Quick load:</span>
                  {[25, 50, 100].map(count => (
                    <Button
                      key={`top-preset-${count}`}
                      size="small"
                      variant="outlined"
                      disabled={loadingTopPreset !== null || Boolean(apiState.currentlyLoading)}
                      onClick={() => void handleLoadTopGames(count)}
                      sx={{
                        textTransform: 'none',
                        fontSize: 12,
                        py: 0.25,
                        px: 1,
                        minWidth: 'auto',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {loadingTopPreset === count ? `Loading Top ${count}...` : `BGG Top ${count}`}
                    </Button>
                  ))}
                </div>
              )}
              {input(
                'thread',
                "BGG Thread - Enter the ID, or paste a link!",
                threadIdInput,
                setThreadIdInput,
                threadIdRef,
                `https://boardgamegeek.com/thread/${threadId}`,
                threadTitle,
                true,
              )}
              {input(
                'geeklist',
                "BGG GeekList - Enter the ID, or paste a link!",
                geekListIdInput,
                setGeekListIdInput,
                geekListIdRef,
                `https://boardgamegeek.com/geeklist/${geekListId}`,
                geekListTitle,
                true,
              )}
              <Buttons $compact={hasLoadedGames}>
                <ButtonsList>
                  {tab !== 'game' ? (
                    <Button
                      size='small'
                      variant='contained'
                      onClick={() => setTextFieldStateValues()}
                      disabled={!!apiState.currentlyLoading}
                      sx={{ minWidth: 136, whiteSpace: 'nowrap' }}
                    >
                      {apiState.currentlyLoading ? "Loading Games..." : "Load Games"}
                    </Button>
                  ) : gameIds.length > 0 ? (
                    <Button
                      size='small'
                      variant='outlined'
                      onClick={handleClearGameList}
                      sx={{ whiteSpace: 'nowrap' }}
                    >
                      Clear List
                    </Button>
                  ) : null}
                  {hasLoadedGames && (
                    <Tooltip title={refreshTooltip}>
                      <span>
                        <IconButton
                          aria-label="Refresh from BGG"
                          size="small"
                          onClick={handleRefresh}
                          disabled={Boolean(apiState.currentlyLoading)}
                          style={{ color: '#348CE9' }}
                        >
                          {isRefreshing && apiState.currentlyLoading ? (
                            <span style={{ width: 24, height: 24, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                              <CircularProgress size={18} color="inherit" />
                            </span>
                          ) : (
                            <Refresh />
                          )}
                        </IconButton>
                      </span>
                    </Tooltip>
                  )}
                  <Tooltip title="Change column visibility, game filters, scoring options, and other settings">
                    <IconButton aria-label="Open settings" size="small" onClick={() => setShowDrawer(true)} style={{ color: '#348CE9' }}>
                      <SettingsIcon />
                    </IconButton>
                  </Tooltip>
                </ButtonsList>
                <ButtonsList>
                  <Tooltip title="Copy a list of thing links to the games below to share on BGG forums">
                    <Button aria-label="Copy BGG thing links" size="small" onClick={() => copyThingLinkListToClipboard()} style={{ color: '#348CE9', textTransform: 'none', fontFamily: 'monospace', minWidth: 'auto' }}>[thing]</Button>
                  </Tooltip>
                  <Tooltip title="Copy a link to this view to share with others">
                    <IconButton aria-label="Copy shareable link" size="small" onClick={() => copyUrlToClipboard()} style={{ color: '#348CE9' }}>
                      <Link />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Download a CSV of the current view">
                    <IconButton aria-label="Download CSV" size="small" onClick={() => downloadCsv()} style={{ color: '#348CE9' }}>
                      <Download />
                    </IconButton>
                  </Tooltip>
                </ButtonsList>
              </Buttons>
            </Form>
            <Logo $compact={hasLoadedGames} src={logo} alt="logo" onClick={() => resetInputs()} />
          </PageHeader>
        </PageHeaderContainer>
        {hasLoadedGames && (
          <TableToolbar $compact={hasLoadedGames} $stickyHorizontal={mobileHorizontalTable}>
            <TextField
              id="input-quick-search"
              name="quick-search"
              size="small"
              variant="outlined"
              placeholder="Find game..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              sx={{ flex: { xs: '1 1 150px', sm: '0 0 280px' }, minWidth: 0, maxWidth: 280, backgroundColor: '#fff' }}
              InputProps={{
                sx: { fontSize: '16px' },
                startAdornment: (
                  <InputAdornment position="start">
                    <Search fontSize="small" />
                  </InputAdornment>
                ),
                endAdornment: searchQuery ? (
                  <InputAdornment position="end">
                    <IconButton
                      aria-label="Clear search"
                      size="small"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setSearchQuery("")}
                    >
                      <Clear fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ) : undefined,
              }}
            />
            <span style={{ fontSize: 13, color: '#555', whiteSpace: 'nowrap' }}>
              Showing {filteredGames.length} of {unsearchedGames.length}
            </span>
            {weightRangeLabel && (
              <Button
                size="small"
                variant="outlined"
                aria-label="Clear weight range filter"
                endIcon={<Clear fontSize="small" />}
                onClick={() => {
                  setMinWeightInput("");
                  setMaxWeightInput("");
                }}
                sx={{ textTransform: 'none' }}
              >
                {weightRangeLabel}
              </Button>
            )}
            {timeRangeLabel && (
              <Button
                size="small"
                variant="outlined"
                aria-label="Clear playtime range filter"
                endIcon={<Clear fontSize="small" />}
                onClick={() => {
                  setMinTimeInput("");
                  setMaxTimeInput("");
                }}
                sx={{ textTransform: 'none' }}
              >
                {timeRangeLabel}
              </Button>
            )}
            {yearRangeLabel && (
              <Button
                size="small"
                variant="outlined"
                aria-label="Clear year range filter"
                endIcon={<Clear fontSize="small" />}
                onClick={() => {
                  setMinYearInput("");
                  setMaxYearInput("");
                }}
                sx={{ textTransform: 'none' }}
              >
                {yearRangeLabel}
              </Button>
            )}
            {maxAgeLabel && (
              <Button
                size="small"
                variant="outlined"
                aria-label="Clear max age filter"
                endIcon={<Clear fontSize="small" />}
                onClick={() => setMaxAgeInput("")}
                sx={{ textTransform: 'none' }}
              >
                {maxAgeLabel}
              </Button>
            )}
            {selectedCategories.map(cat => (
              <Button
                key={`chip-cat-${cat}`}
                size="small"
                variant="outlined"
                aria-label={`Remove category filter ${cat}`}
                endIcon={<Clear fontSize="small" />}
                onClick={() => setSelectedCategories(prev => prev.filter(x => x !== cat))}
                sx={{ textTransform: 'none' }}
              >
                Category: {cat}
              </Button>
            ))}
            {selectedMechanics.map(mech => (
              <Button
                key={`chip-mech-${mech}`}
                size="small"
                variant="outlined"
                aria-label={`Remove mechanic filter ${mech}`}
                endIcon={<Clear fontSize="small" />}
                onClick={() => setSelectedMechanics(prev => prev.filter(x => x !== mech))}
                sx={{ textTransform: 'none' }}
              >
                Mechanic: {mech}
              </Button>
            ))}
            {selectedDesigners.map(des => (
              <Button
                key={`chip-des-${des}`}
                size="small"
                variant="outlined"
                aria-label={`Remove designer filter ${des}`}
                endIcon={<Clear fontSize="small" />}
                onClick={() => setSelectedDesigners(prev => prev.filter(x => x !== des))}
                sx={{ textTransform: 'none' }}
              >
                Designer: {des}
              </Button>
            ))}
            {selectedPublishers.map(pub => (
              <Button
                key={`chip-pub-${pub}`}
                size="small"
                variant="outlined"
                aria-label={`Remove publisher filter ${pub}`}
                endIcon={<Clear fontSize="small" />}
                onClick={() => setSelectedPublishers(prev => prev.filter(x => x !== pub))}
                sx={{ textTransform: 'none' }}
              >
                Publisher: {pub}
              </Button>
            ))}
            {hiddenGameIds.length > 0 && (
              <Button
                size="small"
                variant="outlined"
                onClick={handleRestoreHiddenGames}
                sx={{ textTransform: 'none' }}
              >
                {hiddenGameIds.length} hidden · Show all
              </Button>
            )}
          </TableToolbar>
        )}
        <GameRanker
          usernames={activeUsernames}
          gameIds={gameIds}
          setGameIds={setGameIds}
          displayMode={displayMode}
          screenWidth={screenWidth}
          games={sortedGames}
          scoreIdealTime={scoreIdealTime}
          setScoreIdealTime={setScoreIdealTime}
          idealTime={idealTime}
          scorePlayerCount={scorePlayerCount}
          setScorePlayerCount={handleSetScorePlayerCount}
          scoredPlayerCounts={activeScoredPlayerCounts}
          onToggleScoredPlayerCount={handleToggleScoredPlayerCount}
          scoreUserRating={scoreUserRating}
          setScoreUserRating={handleSetScoreUserRating}
          scorePlayerRating={scorePlayerRating}
          setScorePlayerRating={setScorePlayerRating}
          scoreGeekRating={scoreGeekRating}
          setScoreGeekRating={setScoreGeekRating}
          sort={sort}
          sortDirection={sortDirection}
          setSort={handleSortChange}
          showGameId={getShowGameId()}
          showThreadSequence={getShowThreadSequence()}
          showGeekListSequence={getShowGeekListSequence()}
          showGrIndex={getShowGrIndex()}
          showUserRating={showUserRating}
          showStatus={showStatus}
          showPlays={showPlays}
          showPlayerRating={showPlayerRating}
          showGeekRating={showGeekRating}
          showBggRank={showBggRank}
          showAge={showAge}
          showPlayerCount={showPlayerCount}
          showWeight={showWeight}
          showTime={showTime}
          showYear={showYear}
          showIndividualUserRatings={showIndividualUserRatings}
          idealWeight={idealWeight}
          scoreIdealWeight={scoreIdealWeight}
          setScoreIdealWeight={setScoreIdealWeight}
          scoreIdealYear={scoreIdealYear}
          setScoreIdealYear={setScoreIdealYear}
          playerCountArray={playerCounts}
          gamesPerPage={gamesPerPage}
          setGamesPerPage={setGamesPerPage}
          page={page}
          setPage={setPage}
          onHideGame={handleRowGameAction}
          gameActionMode={tab === 'game' ? 'remove' : 'hide'}
          onSelectGame={handleSelectGame}
          getGrIndexBreakdown={handleGetGrIndexBreakdown}
          hasLoadedGames={allGames.length > 0}
          emptyContent={emptyFilterContent}
        />
        <LoadingOverlay
          apiState={apiState}
          screenWidth={screenWidth}
          onCancel={cancelLoading}
          hideLoadingSpinner={
            isIncrementalGameLoading ||
            (isRefreshing && !apiState.isRequestPending && (apiState.maxItem ?? 0) <= 1)
          }
        />
        {allGames.length === 0 && sortedGames.length === 0 && !apiState.currentlyLoading && !apiState.isTooManyRetries && !apiState.errorMessage && (
          (tab === 'thread' && threadTitle) || (tab === 'geeklist' && geekListTitle) ? (
            <EmptyState style={{ width: '100%' }}>
              <div style={{
                margin: 15,
                padding: 15,
                maxWidth: 500,
                borderRadius: 20,
                backgroundColor: '#fcfcfc',
                border: '3px solid #348CE9',
                textAlign: 'center',
              }}>
                {tab === 'thread'
                  ? "No linked board games were found in this thread."
                  : "No board games were found in this GeekList."}
              </div>
            </EmptyState>
          ) : (
            <IntroCards
              tab={tab}
              screenWidth={screenWidth}
              showTips={showTips}
              setShowTips={setShowTips}
              onCopyThingLinks={() => copyThingLinkListToClipboard()}
            />
          )
        )}
        </AppShell>
      </ThemeProvider>
      <Snackbar
        key={snackbarKey}
        message={snackbarMessage}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
        autoHideDuration={lastUndoAction ? 5000 : 3000}
        onClose={(_, reason) => {
          if (reason === 'clickaway') {
            return;
          }
          setOpenSnackbar(false);
          setLastUndoAction(null);
        }}
        open={openSnackbar}
        action={lastUndoAction ? (
          <Button color="inherit" size="small" onClick={handleUndoAction}>
            UNDO
          </Button>
        ) : undefined}
      />
      <SettingsDrawer
        open={showDrawer}
        onClose={() => setShowDrawer(false)}
        tab={tab}
        displayMode={displayMode}
        screenWidth={screenWidth}
        activeUsernames={activeUsernames}
        sort={sort}
        setSort={(nextSort) => {
          setSort(nextSort);
          setSortDirection(getDefaultSortDirection(nextSort));
        }}
        showGameId={showGameId}
        setShowGameId={setShowGameId}
        showThreadSequence={showThreadSequence}
        setShowThreadSequence={setShowThreadSequence}
        showGeekListSequence={showGeekListSequence}
        setShowGeekListSequence={setShowGeekListSequence}
        showGrIndex={showGrIndex}
        setShowGrIndex={setShowGrIndex}
        showUserRating={showUserRating}
        setShowUserRating={handleSetShowUserRating}
        showPlayerRating={showPlayerRating}
        setShowPlayerRating={setShowPlayerRating}
        showGeekRating={showGeekRating}
        setShowGeekRating={setShowGeekRating}
        showBggRank={showBggRank}
        setShowBggRank={setShowBggRank}
        showAge={showAge}
        setShowAge={setShowAge}
        showPlayerCount={showPlayerCount}
        setShowPlayerCount={setShowPlayerCount}
        playerCounts={playerCounts}
        onTogglePlayerCount={handleTogglePlayerCount}
        scoredPlayerCounts={activeScoredPlayerCounts}
        onToggleScoredPlayerCount={handleToggleScoredPlayerCount}
        showWeight={showWeight}
        setShowWeight={setShowWeight}
        showTime={showTime}
        setShowTime={setShowTime}
        showYear={showYear}
        setShowYear={setShowYear}
        showIndividualUserRatings={showIndividualUserRatings}
        setShowIndividualUserRatings={setShowIndividualUserRatings}
        showStatus={showStatus}
        setShowStatus={setShowStatus}
        showPlays={showPlays}
        setShowPlays={setShowPlays}
        includeOwned={includeOwned}
        setIncludeOwned={setIncludeOwned}
        includeWishlisted={includeWishlisted}
        setIncludeWishlisted={setIncludeWishlisted}
        includeRated={includeRated}
        setIncludeRated={setIncludeRated}
        includeWantToPlay={includeWantToPlay}
        setIncludeWantToPlay={setIncludeWantToPlay}
        includeWantToBuy={includeWantToBuy}
        setIncludeWantToBuy={setIncludeWantToBuy}
        includeWantInTrade={includeWantInTrade}
        setIncludeWantInTrade={setIncludeWantInTrade}
        includeForTrade={includeForTrade}
        setIncludeForTrade={setIncludeForTrade}
        includePreordered={includePreordered}
        setIncludePreordered={setIncludePreordered}
        includePrevOwned={includePrevOwned}
        setIncludePrevOwned={setIncludePrevOwned}
        listMatchMode={listMatchMode}
        onListMatchModeChange={setListMatchMode}
        statusMatchMode={statusMatchMode}
        onStatusMatchModeChange={setStatusMatchMode}
        includeBase={includeBase}
        setIncludeBase={setIncludeBase}
        includeExpansion={includeExpansion}
        setIncludeExpansion={setIncludeExpansion}
        gameIdFilter={gameIdFilter}
        handleGameIdFilterChange={handleGameIdFilterChange}
        scoreUserRating={scoreUserRating}
        setScoreUserRating={handleSetScoreUserRating}
        scorePlayerRating={scorePlayerRating}
        setScorePlayerRating={setScorePlayerRating}
        scoreGeekRating={scoreGeekRating}
        setScoreGeekRating={setScoreGeekRating}
        scorePlayerCount={scorePlayerCount}
        setScorePlayerCount={handleSetScorePlayerCount}
        scoreIdealWeight={scoreIdealWeight}
        setScoreIdealWeight={setScoreIdealWeight}
        idealWeight={idealWeight}
        setIdealWeight={setIdealWeight}
        scoreIdealTime={scoreIdealTime}
        setScoreIdealTime={setScoreIdealTime}
        idealTime={idealTime}
        setIdealTime={setIdealTime}
        scoreIdealYear={scoreIdealYear}
        setScoreIdealYear={setScoreIdealYear}
        idealYear={idealYear}
        setIdealYear={setIdealYear}
        idealYearDefault={idealYearDefault}
        singleColumnView={singleColumnView}
        setSingleColumnView={setSingleColumnView}
        handleSliderChange={handleSliderChange}
        onClearCache={() => clearCache()}
        showAllSettings={showAllSettings}
        setShowAllSettings={setShowAllSettings}
        minWeightInput={minWeightInput}
        setMinWeightInput={setMinWeightInput}
        maxWeightInput={maxWeightInput}
        setMaxWeightInput={setMaxWeightInput}
        minTimeInput={minTimeInput}
        setMinTimeInput={setMinTimeInput}
        maxTimeInput={maxTimeInput}
        setMaxTimeInput={setMaxTimeInput}
        minYearInput={minYearInput}
        setMinYearInput={setMinYearInput}
        maxYearInput={maxYearInput}
        setMaxYearInput={setMaxYearInput}
        maxAgeInput={maxAgeInput}
        setMaxAgeInput={setMaxAgeInput}
        onClearRangeFilters={handleClearRangeFilters}
        categoryFacets={categoryFacets}
        selectedCategories={selectedCategories}
        setSelectedCategories={setSelectedCategories}
        categoryMatchMode={categoryMatchMode}
        setCategoryMatchMode={setCategoryMatchMode}
        mechanicFacets={mechanicFacets}
        selectedMechanics={selectedMechanics}
        setSelectedMechanics={setSelectedMechanics}
        mechanicMatchMode={mechanicMatchMode}
        setMechanicMatchMode={setMechanicMatchMode}
        designerFacets={designerFacets}
        selectedDesigners={selectedDesigners}
        setSelectedDesigners={setSelectedDesigners}
        designerMatchMode={designerMatchMode}
        setDesignerMatchMode={setDesignerMatchMode}
        publisherFacets={publisherFacets}
        selectedPublishers={selectedPublishers}
        setSelectedPublishers={setSelectedPublishers}
        publisherMatchMode={publisherMatchMode}
        setPublisherMatchMode={setPublisherMatchMode}
        onClearMetadataFilters={handleClearMetadataFilters}
      />
      <GameDetailDrawer
        game={selectedGame}
        onClose={() => setSelectedGameId(null)}
        activeUsernames={activeUsernames}
        scoringOptions={scoringOptions}
        onHideGame={(id) => {
          if (tab === 'game') {
            handleRemoveGame(id);
          } else {
            handleHideGame(id);
          }
          setSelectedGameId(null);
        }}
        gameActionMode={tab === 'game' ? 'remove' : 'hide'}
      />
    </>
  );
}

export default App;
