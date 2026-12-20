import React, { useEffect, useState, useRef, useMemo } from 'react';
import styled, { createGlobalStyle } from "styled-components"

import "typeface-open-sans";

import Cached from '@mui/icons-material/Cached';
import Clear from '@mui/icons-material/Clear';
import Close from '@mui/icons-material/Close';
import Download from '@mui/icons-material/Download';
import Link from '@mui/icons-material/Link';
import SettingsIcon from '@mui/icons-material/Settings';
import { TextField, Button, IconButton, Tabs, Tab, FormControl, Select, MenuItem, Drawer, Slider, InputLabel, FormControlLabel, Switch, RadioGroup, Radio, Tooltip, Snackbar } from '@mui/material';
import { createTheme, ThemeProvider } from '@mui/material';

import { Game } from './models';
import { getStringQueryParam, getQueryParam, QueryParams, SelectedTab, getBoolQueryParam, getNumberArrayQueryParam, getTypedStringQueryParam, getNumberQueryParam, defaultQueryValues, sortOptions, getSortLabel, DisplayMode, SortOptions, getUsernamesFromString, getGameIdsFromString, getIdFromString, getIsMobileView, ApiState, CurrentlyLoading, SetApiState } from './Utilities';
import GameRanker from './GameRanker';
import { getRankings } from './GrApi';
import { FilterOptions, GameIdFilter, getFilteredGames as filterGames } from './domain/filtering';
import { ScoringOptions, updateAllCalculatedScores as applyCalculatedScores, updateAllRanks as applyRanks } from './domain/scoring';
import { getSortedGames as sortGames } from './domain/sorting';
import { downloadCsvFile, getCsvFromGames } from './domain/csv';
import LoadingOverlay from './components/LoadingOverlay';
import IntroCards from './components/IntroCards';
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
  body {
    font-family: 'Open Sans';
    font-size: '1.2rem';
    font-weight: 600;
    color: #333;
    margin: 0;
    padding: 0;
    background-color: #eee;
    display: inline-flex;
    margin-bottom: 40px;
    overflow-y: scroll;
  }
`;

const PageHeaderContainer = styled.div`
  display: inline-flex;
  flex-direction: column;
  box-sizing: border-box;
  padding: 15px 15px 0 15px;
  position: sticky;
  left: 0;
`;

const PageHeader = styled.div`
  display: inline-flex;
  justify-content: space-between;
  align-items: flex-end;
  flex-grow: 1;
  flex-wrap: wrap-reverse;
  gap: 10px;
`;

const Form = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 10px;
  flex-grow: 1;
  max-width: 700px;
`;

const InputContainer = styled.div`
  position: relative;
`;

const Input = styled(TextField)`
  box-sizing: border-box;
  width: 100%;
  // background-color: #fff;
`;

const SpinButtonCover = styled.div`
  height: 20px;
  width: 20px;
  background-color: #eee;
  position: absolute;
  z-index: 10;
  right: 40px;
`;

const ClearIcon = styled(Clear)`
  padding-right: -120px;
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

const Buttons = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 10px 0;
  padding-right: 8px;  
`;

const ButtonsList = styled.div`
  display: flex;
  align-items: center;
  gap: 20px;
`;

const Logo = styled.img`
  max-width: 100%;
  width: 400px;
  object-fit: contain;
  padding: 5px 0;
  cursor: pointer;
`;

const Settings = styled.div`
  max-width: 270px;
  display: flex;
  flex-direction: column;
  user-select: none;
`;

const SettingsHeaderContainer = styled.div`
  display: flex;
  justify-content: space-between;
  background-color: #348CE9;
`;

const SettingsHeader = styled.div`
  font-weight: bold;
  background-color: #348CE9;
  color: #fff;
  padding: 10px 15px;
`;

const SettingsContent = styled.div`
  margin: 15px;
  display: flex;
  flex-direction: column;
  font-weight: 400;
`;

const SettingsRow = styled.div`
  display: flex;
`;

const FilterLabel = styled.div`
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 5px;
  font-weight: bold;
  padding-bottom: 5px;
  :not(:first-child) {
    padding-top: 15px;
  } 
`;

const SliderContainer = styled.div`
  display: flex;
  align-items: center;
  margin-left: 30px;
`;

const StyledSlider = styled(Slider)`
  flex-basis: 100px;
`;

const SliderValue = styled.div`
  text-align: center;
  flex-basis: 50px;
  padding-right: 5px;
  font-weight: bold;
  color: #348CE9;
`;

function App() {
  const [usernamesInput, setUsernamesInput] = useState<string>(getQueryParam(QueryParams.Usernames) || "");
  const [gameIdsInput, setGameIdsInput] = useState<string>(getQueryParam(QueryParams.GameIds) || "");
  const [threadIdInput, setThreadIdInput] = useState<string>(getQueryParam(QueryParams.ThreadId) || "");
  const [geekListIdInput, setGeekListIdInput] = useState<string>(getQueryParam(QueryParams.GeekListId) || "");

  const usernamesRef = useRef<HTMLInputElement>(null);
  const gameIdsRef = useRef<HTMLInputElement>(null);
  const threadIdRef = useRef<HTMLInputElement>(null);
  const geekListIdRef = useRef<HTMLInputElement>(null);

  const renderCount = useRef<number>(0);

  // User option nullable defaults
  const idealTimeDefault = 60;
  const idealWeightDefault = 3;
  const idealYearDefault = new Date().getFullYear();

  const [tab, setTab] = useState<SelectedTab>(getStringQueryParam(QueryParams.SelectedTab) as SelectedTab);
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

  // Standard options
  const [sort, setSort] = useState<string>(getStringQueryParam(QueryParams.Sort));

  // Column visibility
  const [showGameId, setShowGameId] = useState<boolean>(getBoolQueryParam(QueryParams.ShowGameId));
  const [showThreadSequence, setShowThreadSequence] = useState<boolean>(getBoolQueryParam(QueryParams.ShowThreadSequence));
  const [showGeekListSequence, setShowGeekListSequence] = useState<boolean>(getBoolQueryParam(QueryParams.ShowGeekListSequence));
  const [showGrIndex, setShowGrIndex] = useState<boolean>(getBoolQueryParam(QueryParams.ShowGrIndex));
  const [showGeekRating, setShowGeekRating] = useState<boolean>(getBoolQueryParam(QueryParams.ShowGeekRating));
  const [showPlayerRating, setShowPlayerRating] = useState<boolean>(getBoolQueryParam(QueryParams.ShowPlayerRating));
  const [showUserRating, setShowUserRating] = useState<boolean>(getBoolQueryParam(QueryParams.ShowUserRating));
  const [showTime, setShowTime] = useState<boolean>(getBoolQueryParam(QueryParams.ShowTime));
  const [showWeight, setShowWeight] = useState<boolean>(getBoolQueryParam(QueryParams.ShowWeight));
  const [showPlayerCount, setShowPlayerCount] = useState<boolean>(getBoolQueryParam(QueryParams.ShowPlayerCount));
  const [showYear, setShowYear] = useState<boolean>(getBoolQueryParam(QueryParams.ShowYear));
  const [showIndividualUserRatings, setShowIndividualUserRatings] = useState<boolean>(getBoolQueryParam(QueryParams.ShowIndividualUserRatings));
  const [playerCountRange, setPlayerCountRange] = useState<number[]>(getNumberArrayQueryParam(QueryParams.PlayerCountRange));

  // Filter options
  const [includeOwned, setIncludeOwned] = useState<boolean>(getBoolQueryParam(QueryParams.IncludeOwned));
  const [includeWishlisted, setIncludeWishlisted] = useState<boolean>(getBoolQueryParam(QueryParams.IncludeWishlisted));
  const [includeRated, setIncludeRated] = useState<boolean>(getBoolQueryParam(QueryParams.IncludeRated));
  const [includeBase, setIncludeBase] = useState<boolean>(getBoolQueryParam(QueryParams.IncludeBase));
  const [includeExpansion, setIncludeExpansion] = useState<boolean>(getBoolQueryParam(QueryParams.IncludeExpansion));
  const [gameIdFilter, setGameIdFilter] = useState<GameIdFilter>(getTypedStringQueryParam<GameIdFilter>(QueryParams.GameIdFilter));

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
  const [gamesPerPage, setGamesPerPage] = useState<number>(parseInt(localStorage.getItem("gamesPerPage") || "100"));
  const [page, setPage] = useState<number>(1);
  const [showTips, setShowTips] = useState<boolean>(false);

  // Tab-scoped active inputs (only Advanced combines all sources)
  const activeUsernames = (tab === 'user' || tab === 'advanced') ? usernames : [];
  const activeGameIds = (tab === 'game' || tab === 'advanced') ? gameIds : [];
  const activeThreadId = (tab === 'thread' || tab === 'advanced') ? threadId : undefined;
  const activeGeekListId = (tab === 'geeklist' || tab === 'advanced') ? geekListId : undefined;
  const activeUsernamesKey = activeUsernames.join('\0');
  const activeGameIdsKey = activeGameIds.join(',');
  const activeIncludeOwned = (tab === 'user' || tab === 'advanced') ? includeOwned : false;
  const activeIncludeWishlisted = (tab === 'user' || tab === 'advanced') ? includeWishlisted : false;
  const activeIncludeRated = (tab === 'user' || tab === 'advanced') ? includeRated : false;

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

  // Snackbar states
  const [openSnackbar, setOpenSnackbar] = useState<boolean>(false);
  const [snackbarMessage, setSnackbarMessage] = useState<string>("");

  const queryValues: { [key in QueryParams]: SelectedTab | string | number | string[] | boolean | undefined } = {
    [QueryParams.SelectedTab]: tab,
    [QueryParams.Usernames]: usernames.length ? usernames.map(u => u.indexOf(' ') >= 0 ? `"${u}"` : u).join(' ') : undefined,
    [QueryParams.GameIds]: gameIds.length ? gameIds.join(' ') : undefined,
    [QueryParams.ThreadId]: threadId,
    [QueryParams.GeekListId]: geekListId,
    [QueryParams.Sort]: sort,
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
    [QueryParams.IncludeOwned]: includeOwned,
    [QueryParams.IncludeWishlisted]: includeWishlisted,
    [QueryParams.IncludeRated]: includeRated,
    [QueryParams.IncludeBase]: includeBase,
    [QueryParams.IncludeExpansion]: includeExpansion,
    [QueryParams.GameIdFilter]: gameIdFilter,
    [QueryParams.ScorePlayerCount]: scorePlayerCount,
    [QueryParams.PlayerCountRange]: `${playerCountRange[0]} ${playerCountRange[1]}`,
    [QueryParams.IdealWieght]: scoreIdealWeight ? idealWeight : undefined,
    [QueryParams.IdealTime]: scoreIdealTime ? idealTime : undefined,
    [QueryParams.IdealYear]: scoreIdealYear ? idealYear : undefined,
    [QueryParams.ScoreUserRating]: scoreUserRating,
    [QueryParams.ScorePlayerRating]: scorePlayerRating,
    [QueryParams.ScoreGeekRating]: scoreGeekRating,
  }

  const getShowGameId = () => (tab === 'advanced' && showGameId);
  const getShowThreadSequence = () => ((tab === 'advanced' && showThreadSequence) || tab === 'thread');
  const getShowGeekListSequence = () => ((tab === 'advanced' && showGeekListSequence) || tab === 'geeklist');
  const getShowGrIndex = () => (tab !== 'advanced' || showGrIndex);

  const getShouldIncludeQueryParam = (queryParam: QueryParams): boolean => {
    if (tab === 'advanced') return true;

    switch (queryParam) {
      case QueryParams.SelectedTab: return true;
      case QueryParams.Usernames: return tab === 'user';
      case QueryParams.GameIds: return tab === 'game';
      case QueryParams.ThreadId: return tab === 'thread';
      case QueryParams.GeekListId: return tab === 'geeklist';
      case QueryParams.Sort: return true;
      case QueryParams.ShowGameId: return false;
      case QueryParams.ShowThreadSequence: return false;
      case QueryParams.ShowGeekListSequence: return false;
      case QueryParams.ShowGrIndex: return false;
      case QueryParams.ShowUserRating: return true;
      case QueryParams.ShowPlayerRating: return true;
      case QueryParams.ShowGeekRating: return true;
      case QueryParams.ShowPlayerCount: return true;
      case QueryParams.ShowWeight: return true;
      case QueryParams.ShowTime: return true;
      case QueryParams.ShowYear: return true;
      case QueryParams.ShowIndividualUserRatings: return tab === 'user';
      case QueryParams.IncludeOwned: return tab === 'user';
      case QueryParams.IncludeWishlisted: return tab === 'user';
      case QueryParams.IncludeRated: return tab === 'user';
      case QueryParams.IncludeBase: return tab === 'user';
      case QueryParams.IncludeExpansion: return tab === 'user';
      case QueryParams.GameIdFilter: return tab === 'game';
      case QueryParams.ScorePlayerCount: return true;
      case QueryParams.PlayerCountRange: return true;
      case QueryParams.IdealWieght: return true;
      case QueryParams.IdealTime: return true;
      case QueryParams.IdealYear: return true;
      case QueryParams.ScoreUserRating: return true;
      case QueryParams.ScorePlayerRating: return true;
      case QueryParams.ScoreGeekRating: return true;
    }
  }

  // Update URL query params
  useEffect(() => {
    const params = new URLSearchParams();

    Object.values(QueryParams).forEach(queryParam => {
      if (JSON.stringify(queryValues[queryParam]) === JSON.stringify(defaultQueryValues[queryParam]) || queryValues[queryParam] === undefined || !getShouldIncludeQueryParam(queryParam)) {
        params.delete(queryParam);
      } else {
        if (typeof queryValues[queryParam] === "boolean") {
          params.set(queryParam, queryValues[queryParam] ? "1" : "0");
        } else {
          params.set(queryParam, queryValues[queryParam] as string);
        }
      }
    });

    let url = location.pathname;

    if (params.toString()) {
      url += `?${params}`;
    }

    window.history.replaceState({}, '', url);
  });

  const filterOptions: FilterOptions = {
    tab,
    includeOwned,
    includeWishlisted,
    includeRated,
    includeBase,
    includeExpansion,
    gameIdFilter,
    gameIds,
  };

  const scoringOptions: ScoringOptions = {
    activeUsernames,
    scoreUserRating,
    scorePlayerRating,
    scoreGeekRating,
    scoreIdealYear,
    idealYear,
    scorePlayerCount,
    playerCountRange,
    scoreIdealWeight,
    idealWeight,
    scoreIdealTime,
    idealTime,
  };

  const getFilteredGames = (games: Game[] = allGames) => filterGames(games, filterOptions);

  const updateAllRanks = (games: Game[] = allGames) => applyRanks(games, filterOptions, activeUsernames);

  const getSortedGames = () => sortGames(getFilteredGames(), sort, activeUsernames);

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
    getColumnWidth(200, true) // name
    + getColumnWidth(200, showGameId)
    + getColumnWidth(200, showThreadSequence)
    + getColumnWidth(200, showGeekListSequence)
    + getColumnWidth(200, showGrIndex)
    + getColumnWidth(200 * (showIndividualUserRatings ? activeUsernames.length : 1), showUserRating) // user rating(s)
    + getColumnWidth(200, showPlayerRating)
    + getColumnWidth(200, showGeekRating)
    + getColumnWidth(200 * (playerCountRange[1] - playerCountRange[0] + 1), showPlayerCount) // player count rating
    + getColumnWidth(200, showWeight)
    + getColumnWidth(200, showTime)
    ;

  const displayMode: DisplayMode = columnWidths + 35 > screenWidth && singleColumnView && getIsMobileView(screenWidth) ? "vertical" : "horizontal";

  const getApiData = async (signal?: AbortSignal) => {
    const guardedSetApiState: SetApiState = (updater) => {
      if (!signal?.aborted) {
        setApiState(updater);
      }
    };

    setAllGames([]);
    setGeekListTitle("");
    setThreadTitle("");

    if (!activeUsernames.length && !activeGameIds.length && !activeThreadId && !activeGeekListId) {
      guardedSetApiState(prev =>
        prev.currentlyLoading
          ? {
              ...prev,
              currentlyLoading: undefined,
              currentItem: undefined,
              maxItem: undefined,
              isRequestPending: undefined,
            }
          : prev
      );
      return;
    }

    guardedSetApiState(prev => ({
      ...prev,
      isTooManyRetries: undefined,
      errorMessage: undefined,
    }));

    try {
      const rankings = await getRankings(activeUsernames, activeGameIds, activeThreadId, activeGeekListId, apiState, guardedSetApiState, activeIncludeOwned, activeIncludeRated, activeIncludeWishlisted, signal);

      if (signal?.aborted) {
        return;
      }

      updateAllCalculatedScores(rankings.games);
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
        setApiState(prev => ({
          ...prev,
          currentlyLoading: undefined,
          currentItem: undefined,
          maxItem: undefined,
          isRequestPending: undefined,
        }));
      }
    }
  };

  const updateAllCalculatedScores = (games: Game[] = allGames) => applyCalculatedScores(games, scoringOptions);

  const getPlayerCountArray = () => Array.from({ length: playerCountRange[1] - playerCountRange[0] + 1 }, (v, k) => k + playerCountRange[0]);

  const downloadCsv = () => {
    const csvContent = getCsvFromGames({
      games: getSortedGames(),
      activeUsernames,
      showGameId: getShowGameId(),
      showThreadSequence: getShowThreadSequence(),
      showGeekListSequence: getShowGeekListSequence(),
      showGrIndex: getShowGrIndex(),
      showUserRating,
      showIndividualUserRatings,
      showPlayerRating,
      showGeekRating,
      showPlayerCount,
      playerCounts: getPlayerCountArray(),
      showWeight,
      showTime,
      showYear,
    });
    downloadCsvFile(csvContent);
  };

  const copyUrlToClipboard = () => {
    setSnackbarMessage("Link to your Geek Ranker view copied to clipboard");
    setOpenSnackbar(true);
    navigator.clipboard.writeText(window.location.toString());
  }

  const copyThingLinkListToClipboard = () => {
    setSnackbarMessage("BGG Thing links copied to clipboard");
    setOpenSnackbar(true);
    const bggThingLinks = getFilteredGames().map(g => `[thing=${g.gameId}]${g.name}[/thing]`).join('\n');
    navigator.clipboard.writeText(bggThingLinks);
  }

  const clearCache = () => {
    setSnackbarMessage(`${localStorage.length - 2} items have been removed from cache`);
    setOpenSnackbar(true);
    localStorage.clear();

    localStorage.setItem("singleColumnView", singleColumnView.toString());
    localStorage.setItem("gamesPerPage", gamesPerPage.toString());
  }

  useMemo(() => {
    updateAllCalculatedScores();
    updateAllRanks();
  }, [
    scorePlayerCount,
    scoreIdealWeight,
    scoreIdealTime,
    idealWeight,
    idealTime,
    idealYear,
    playerCountRange,
    scoreUserRating,
    scorePlayerRating,
    scoreGeekRating,
    scoreIdealYear,
    tab,
    activeUsernamesKey,
  ])

  useMemo(() => {
    updateAllRanks();
  }, [tab, includeOwned, includeWishlisted, includeRated, includeBase, includeExpansion, gameIdFilter])

  useEffect(() => {
    setUsernamesInput(usernames.map(u => u.indexOf(' ') >= 0 ? `"${u}"` : u).join(' '));
  }, [usernames]);

  useEffect(() => {
    setGameIdsInput(gameIds.join(' '));
  }, [gameIds]);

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
  });

  useEffect(() => {
    const controller = new AbortController();
    getApiData(controller.signal);
    return () => {
      controller.abort();
    };
  }, [tab, activeUsernamesKey, activeGameIdsKey, activeThreadId, activeGeekListId, activeIncludeOwned, activeIncludeWishlisted, activeIncludeRated]);

  const filteredGamesCount = getFilteredGames().length;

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

  useEffect(() => {
    if (!usernamesInput && usernames.length) setUsernames([]);
    if (!gameIdsInput && gameIds.length) setGameIds([]);
    if (!threadIdInput && threadId) setThreadId(undefined);
    if (!geekListIdInput && geekListId) setGeekListId(undefined);
  }, [usernamesInput, gameIdsInput, threadIdInput, geekListIdInput])

  useEffect(() => {
    if (apiState.usernamesNotFound) {
      setSnackbarMessage(`Could not find user${apiState.usernamesNotFound.length > 1 ? "s" : ""} ${apiState.usernamesNotFound.map(u => `"${u}"`).join(', ')}, or no games were found.`);
      setOpenSnackbar(true);
      setApiState(prev => ({ ...prev, usernamesNotFound: undefined }));
    }
  }, [apiState])

  const setTextFieldStateValues = () => {
    setUsernames(getUsernamesFromString(usernamesInput));
    setGameIds(getGameIdsFromString(gameIdsInput));
    setThreadId(getIdFromString(threadIdInput));
    setGeekListId(getIdFromString(geekListIdInput));
  };

  const resetInputs = () => {
    setTab('user');
    setUsernamesInput("");
    setGameIdsInput("");
    setThreadIdInput("");
    setGeekListIdInput("");
  }

  const inputKeyPress = (e: React.KeyboardEvent, ref: React.RefObject<HTMLInputElement>) => {
    if (e.key === "Enter") {
      ref.current?.blur();
      setTextFieldStateValues();
    }
  }

  const filterPaste = (e: React.ClipboardEvent, ref: React.RefObject<HTMLInputElement>) => {
    const text = e.clipboardData.getData('Text');

    const threadRegexp = /https:\/\/boardgamegeek.com\/thread\/([0-9]*)\//;
    const geeklistRegexp = /https:\/\/boardgamegeek.com\/geeklist\/([0-9]*)\//;
    const gameIdRegexp = /[0-9]*/g;

    if (ref === threadIdRef && text.match(threadRegexp) != null) {
      setThreadIdInput(text.match(threadRegexp)![1]);
      e.preventDefault();
    }

    if (ref === geekListIdRef && text.match(geeklistRegexp)) {
      setGeekListIdInput(text.match(geeklistRegexp)![1]);
      e.preventDefault();
    }

    if (ref === gameIdsRef && text.match(gameIdRegexp)) {
      setGameIdsInput(text.match(gameIdRegexp)!.filter(m => m).join(' '));
      e.preventDefault();
    }
  }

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
          type={isNumber ? "number" : "text"}
          size='small'
          variant='standard'
          label={tab === 'advanced' ? placeholder : undefined}
          placeholder={tab !== 'advanced' ? placeholder : undefined}
          inputProps={{ autoCapitalize: "none" }}
          onKeyDown={e => inputKeyPress(e, ref)}
          onChange={e => setValue(e.target.value)}
          value={value}
          inputRef={ref}
          onPaste={e => filterPaste(e, ref)}
          multiline
          InputProps={{
            inputProps: {
              autoCapitalize: 'none',
              inputMode: isNumber ? 'numeric' : 'text'
            },
            style: { paddingRight: 0 },
            endAdornment: (
              <IconButton disabled={!value} onClick={() => setValue && setValue("")}>
                <ClearIcon />
              </IconButton>
            )
          }}
        />
        {linkText && <BggLink href={linkUrl} target="_blank" style={{ top: tab === 'advanced' ? 22.5 : 6.5 }}>{linkText}</BggLink>}
        {isNumber && <SpinButtonCover style={{ top: tab === 'advanced' ? 25 : 10 }} />}
      </InputContainer>
    );
  }

  const toggle = (value: boolean, setter: (value: React.SetStateAction<boolean>) => void, label: string, disabled?: boolean) =>
    <FormControlLabel
      style={{ userSelect: 'none', font: 'inherit' }}
      control={
        <Switch
          checked={value}
          disabled={disabled}
          onChange={() => setter(!value)} />
      }
      label={label} />

  renderCount.current++;

  return (
    <>
      <GlobalStyle />
      <ThemeProvider theme={theme}>
        <PageHeaderContainer style={{ width: screenWidth }}>
          <PageHeader>
            <Form>
              {getIsMobileView(screenWidth) ?
                <FormControl variant="standard">
                  <Select value={tab} onChange={e => setTab(e.target.value as SelectedTab)}>
                    <MenuItem value="user">By Username</MenuItem>
                    <MenuItem value="thread">By Thread</MenuItem>
                    <MenuItem value="geeklist">By GeekList</MenuItem>
                    <MenuItem value="game">By Game ID</MenuItem>
                    <MenuItem value="advanced">Advanced</MenuItem>
                  </Select>
                </FormControl>
                :
                <Tabs value={tab} onChange={(_, value) => setTab(value)} scrollButtons="auto">
                  <Tab value="user" label="By Username" />
                  <Tab value="thread" label="By Thread" />
                  <Tab value="geeklist" label="By GeekList" />
                  <Tab value="game" label="By Game ID" />
                  <Tab value="advanced" label="Advanced" />
                </Tabs>
              }
              {input('user', "BGG Username(s)", usernamesInput, setUsernamesInput, usernamesRef)}
              {input('game', "BGG Game ID(s)", gameIdsInput, setGameIdsInput, gameIdsRef)}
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
              <Buttons>
                <ButtonsList>
                  <Button
                    size='small'
                    variant='contained'
                    onClick={() => setTextFieldStateValues()}
                    disabled={!!apiState.currentlyLoading}
                    sx={{ width: 160 }}
                  >
                    {apiState.currentlyLoading ? "Loading Games..." : "Load Games"}
                  </Button>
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
            <Logo src={logo} alt="logo" onClick={() => resetInputs()} />
          </PageHeader>
        </PageHeaderContainer>
        <GameRanker
          usernames={activeUsernames}
          gameIds={gameIds}
          setGameIds={setGameIds}
          displayMode={displayMode}
          screenWidth={screenWidth}
          games={getSortedGames()}
          scoreIdealTime={scoreIdealTime}
          setScoreIdealTime={setScoreIdealTime}
          idealTime={idealTime}
          scorePlayerCount={scorePlayerCount}
          setScorePlayerCount={setScorePlayerCount}
          scoreUserRating={scoreUserRating}
          setScoreUserRating={setScoreUserRating}
          scorePlayerRating={scorePlayerRating}
          setScorePlayerRating={setScorePlayerRating}
          scoreGeekRating={scoreGeekRating}
          setScoreGeekRating={setScoreGeekRating}
          sort={sort}
          setSort={setSort}
          showGameId={getShowGameId()}
          showThreadSequence={getShowThreadSequence()}
          showGeekListSequence={getShowGeekListSequence()}
          showGrIndex={getShowGrIndex()}
          showUserRating={showUserRating}
          showPlayerRating={showPlayerRating}
          showGeekRating={showGeekRating}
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
          playerCountArray={getPlayerCountArray()}
          gamesPerPage={gamesPerPage}
          setGamesPerPage={setGamesPerPage}
          page={page}
          setPage={setPage}
        />
        <LoadingOverlay apiState={apiState} screenWidth={screenWidth} />
        {getSortedGames().length === 0 && !apiState.currentlyLoading && !apiState.isTooManyRetries && !apiState.errorMessage &&
          <IntroCards
            tab={tab}
            screenWidth={screenWidth}
            showTips={showTips}
            setShowTips={setShowTips}
            onCopyThingLinks={() => copyThingLinkListToClipboard()}
          />
        }
      </ThemeProvider>
      <Snackbar
        message={snackbarMessage}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
        autoHideDuration={3000}
        onClose={() => setOpenSnackbar(false)}
        open={openSnackbar}
      />
      <React.Fragment>
        <Drawer
          anchor='right'
          open={showDrawer}
          onClose={() => setShowDrawer(false)}
        >
          <Settings>
            <SettingsHeaderContainer>
              <SettingsHeader>
                Columns
              </SettingsHeader>
              <SettingsHeader>
                <Close fontSize='small' style={{ cursor: "pointer" }} onClick={() => setShowDrawer(false)} />
              </SettingsHeader>
            </SettingsHeaderContainer>
            <SettingsContent>
              {(tab === 'advanced' || displayMode === 'vertical') &&
                <FormControl variant='standard' sx={{ mb: 2 }}>
                  <InputLabel>Sort</InputLabel>
                  <Select
                    value={sort}
                    onChange={event => setSort(event.target.value)}
                    size="small"
                  >
                    {sortOptions.map((sort: SortOptions) => <MenuItem key={`sort-select-${sort}`} value={sort}>{getSortLabel(sort)}</MenuItem>)}
                  </Select>
                </FormControl>
              }
              {tab === 'advanced' && <>
                {toggle(showGameId, setShowGameId, "Game ID")}
                {toggle(showThreadSequence, setShowThreadSequence, "Thread #")}
                {toggle(showGeekListSequence, setShowGeekListSequence, "GeekList #")}
                {toggle(showGrIndex, setShowGrIndex, "GR Index")}
              </>}
              {toggle(showUserRating, setShowUserRating, "User Rating")}
              {toggle(showPlayerRating, setShowPlayerRating, "Average Rating")}
              {toggle(showGeekRating, setShowGeekRating, "Geek Rating")}
              {toggle(showPlayerCount, setShowPlayerCount, `Player Count Rating(s)`)}
              <SliderContainer>
                <SliderValue style={{ color: (showPlayerCount ? "" : "#000"), opacity: (showPlayerCount ? 1 : .38) }}>{playerCountRange[0]}</SliderValue>
                <StyledSlider min={1} max={10} step={1} value={playerCountRange} onChange={(event, value) => handleSliderChange(event, () => setPlayerCountRange(value as number[]))} />
                <SliderValue style={{ color: (showPlayerCount ? "" : "#000"), opacity: (showPlayerCount ? 1 : .38) }}>{playerCountRange[1]}</SliderValue>
              </SliderContainer>
              {toggle(showWeight, setShowWeight, "Weight")}
              {toggle(showTime, setShowTime, "Time")}
              {toggle(showYear, setShowYear, "Year Published")}
              {(tab === 'advanced' || tab === 'user') && toggle(showIndividualUserRatings, setShowIndividualUserRatings, "Individual Users Ratings", activeUsernames.length < 2)}
            </SettingsContent>
            {(tab === 'advanced' || tab === 'user') &&
              <>
                <SettingsHeader>
                  Filters
                </SettingsHeader>
                <SettingsContent>
                  <FilterLabel>Status:</FilterLabel>
                  {toggle(includeOwned, setIncludeOwned, "Owned")}
                  {toggle(includeWishlisted, setIncludeWishlisted, "Wishlisted")}
                  {toggle(includeRated, setIncludeRated, "Rated")}
                  {tab === 'advanced' &&
                    <>
                      <FilterLabel>Type:</FilterLabel>
                      {toggle(includeBase, setIncludeBase, "Base Games")}
                      {toggle(includeExpansion, setIncludeExpansion, "Expansions")}
                    </>
                  }
                  {(tab === 'advanced' &&
                    <>
                      <FilterLabel>Filter Game IDs:</FilterLabel>
                      <RadioGroup value={gameIdFilter} onChange={handleGameIdFilterChange}>
                        <FormControlLabel value="all" control={<Radio />} label="All" />
                        <FormControlLabel value="only-selected" control={<Radio />} label="Only Selected" />
                        <FormControlLabel value="hide-selected" control={<Radio />} label="Hide Selected" />
                      </RadioGroup>
                    </>
                  )}
                </SettingsContent>
              </>
            }
            <SettingsHeader>
              Scoring
            </SettingsHeader>
            <SettingsContent>
              {toggle(scoreUserRating, setScoreUserRating, "User Rating")}
              {toggle(scorePlayerRating, setScorePlayerRating, "Avg. Player Rating")}
              {toggle(scoreGeekRating, setScoreGeekRating, "Geek Rating")}
              {toggle(scorePlayerCount, setScorePlayerCount, "Player Count")}
              {toggle(scoreIdealWeight, setScoreIdealWeight, "Ideal Weight")}
              <SliderContainer>
                <SliderValue style={{ color: (scoreIdealWeight ? "" : "#000"), opacity: (scoreIdealWeight ? 1 : .38) }}>{idealWeight}</SliderValue>
                <StyledSlider disabled={!scoreIdealWeight} min={1} max={5} step={0.5} value={idealWeight} onChange={(event, value) => handleSliderChange(event, () => setIdealWeight(Number(value)))} />
              </SliderContainer>
              {toggle(scoreIdealTime, setScoreIdealTime, "Ideal Time")}
              <SliderContainer>
                <SliderValue style={{ color: (scoreIdealTime ? "" : "#000"), opacity: (scoreIdealTime ? 1 : .38) }}>{idealTime}</SliderValue>
                <StyledSlider disabled={!scoreIdealTime} min={30} max={240} step={30} value={idealTime} onChange={(event, value) => handleSliderChange(event, () => setIdealTime(Number(value)))} />
              </SliderContainer>
              {toggle(scoreIdealYear, setScoreIdealYear, "Ideal Year Published")}
              <SliderContainer>
                <SliderValue style={{ color: (scoreIdealYear ? "" : "#000"), opacity: (scoreIdealYear ? 1 : .38) }}>{idealYear}</SliderValue>
                <StyledSlider disabled={!scoreIdealYear} min={1980} max={idealYearDefault} step={1} value={idealYear} onChange={(event, value) => handleSliderChange(event, () => setIdealYear(Number(value)))} />
              </SliderContainer>
            </SettingsContent>
            {getIsMobileView(screenWidth) &&
              <>
                <SettingsHeader>
                  UI
                </SettingsHeader>
                <SettingsContent>
                  <SettingsRow>
                    <Select
                      variant='standard'
                      fullWidth={false}
                      value={gamesPerPage.toString()}
                      onChange={event => setGamesPerPage(parseInt(event.target.value))}
                      size="small"
                      sx={{ mr: 1, mb: 1 }}
                      label="Games per page"
                      MenuProps={{ disableScrollLock: true }}
                    >
                      {["25", "50", "100", "200", "500", "1000"].map(x => <MenuItem key={`games-per-page-select-${x}`} value={x}>{x}</MenuItem>)}
                    </Select>
                    games per page
                  </SettingsRow>
                  {toggle(singleColumnView, setSingleColumnView, "Single column view")}
                </SettingsContent>
              </>
            }
            {(tab === 'advanced') &&
              <>
                <SettingsHeader>
                  Cache
                </SettingsHeader>
                <SettingsContent>
                  <SettingsRow style={{ marginBottom: 10 }}>
                    <div style={{ fontSize: 14 }}>Clearing cache can refresh out-of-date game & user data.</div>
                  </SettingsRow>
                  <SettingsRow>
                    <Button onClick={() => clearCache()}><Cached sx={{ mr: 1 }} /> Clear Cache</Button>
                  </SettingsRow>
                </SettingsContent>
              </>
            }
          </Settings>
        </Drawer>
      </React.Fragment>
    </>
  );
}

export default App;
