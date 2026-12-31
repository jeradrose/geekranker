import React, { useEffect, useRef, useState } from 'react';
import { Game } from './models';
import "typeface-open-sans";
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import Clear from '@mui/icons-material/Clear';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import { Button, ClickAwayListener, Paper, Popper, Tooltip, Switch, FormControlLabel, IconButton, Pagination, Select, MenuItem } from '@mui/material';

import styled from "styled-components"
import { getSortLabel, DisplayMode, SortOptions, SortDirection, getDefaultSortDirection, getEffectiveMinAge, getGameUserRating, getBggGameUrl, getGamePlayerCountStats, getIsMobileView, getShowCondensedFooter } from './Utilities';
import { GrIndexFactor } from './domain/scoring';
import { getGamePlaysByUser, getGameStatusBadges, getGameTotalPlays } from './domain/status';

import grMeeple from './images/gr-meeple.png'
import grMeepleInactive from './images/gr-meeple-inactive.png'

const TableScrollViewport = styled.div`
  flex: 1 1 auto;
  min-height: 0;
  width: 100%;
  overflow: auto;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior: contain;

  @media (max-height: 480px) {
    min-height: 260px;
  }
`;

const StickyEmptyWrapper = styled.div`
  position: sticky;
  left: 0;
  width: 100%;
  box-sizing: border-box;
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: calc(100% - 40px);
`;

const MobileTableFlow = styled.div`
  width: max-content;
  min-width: 100%;
`;

const MobileEmptyWrapper = styled.div`
  position: sticky;
  left: 0;
  width: 100vw;
  max-width: 100vw;
  box-sizing: border-box;
  display: flex;
  justify-content: center;
  padding: 24px 0;
`;

const TableRowsInner = styled.div`
  display: inline-flex;
  flex-direction: column;
  min-width: 100%;
`;

const RowBase = styled.div`
  display: inline-flex;
  justify-content: space-between;
  align-items: center;
  height: 40px;
  box-sizing: border-box;
`;

const HeaderRow = styled(RowBase)`
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  width: 100%;
  background-color: #348CE9;
  font-weight: bold;
  color: #fff;
  padding: 0 15px;
  min-width: 100%;
`;

const FooterRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  position: fixed;
  bottom: 0;
  left: 0;
  width: 100%;
  background-color: #eee;
  z-index: 20;
  height: 40px;
  gap: 12px;
  box-sizing: border-box;
  padding: 0 10px;
`;

const GameHorizontally = styled(RowBase)`
  margin: 2px 0;
  padding: 5px 15px;
  background-color: #fcfcfc;
  display: flex;
  width: 100%;
  :hover {
    background-color: #f4f4f4;
  }
`;

const GameVertically = styled.div`
  display: inline-flex;
  box-sizing: border-box;
  flex-direction: column;
  width: 100%;
`;

const CellBase = styled.div`
  display: inline-flex;
  margin: 1px 0;
  flex-grow: 1;
  min-width: 200px;
`;

const HorizontalCell = styled(CellBase)<{ $width?: number; $align?: 'left' | 'right' }>`
  justify-content: ${props => (props.$align === 'right' ? 'flex-end' : 'space-between')};
  padding-right: ${props => (props.$align === 'right' ? '12px' : '0')};
  box-sizing: border-box;
  flex-grow: ${props => (props.$width ? 0 : 1)};
  flex-shrink: ${props => (props.$width ? 0 : 1)};
  flex-basis: ${props => props.$width ?? 200}px;
  min-width: ${props => props.$width ?? 200}px;
`;

const VerticalCell = styled(CellBase)`
  display: flex;
  align-items: center;
  padding: 5px 15px;
  background-color: #fcfcfc;
`;

const VerticalLabel = styled.div`
  flex-grow: 1;
  flex-shrink: 1;
  max-width: 200px;
`;

const ImageAndNameHeader = styled.a`
  box-sizing: border-box;
  align-self: center;
  display: inline-flex;
  flex-direction: row;
  justify-content: left;
  align-items: center;
  flex-grow: 1;
  flex-shrink: 0;
  width: 260px;
  min-width: 260px;
  text-decoration: none;
  cursor: pointer;
  padding-right: 5px;

  @media (max-width: 599px) {
    width: 200px;
    min-width: 200px;
  }
`;

const ThumbnailContainer = styled.div`
  width: 30px;
  min-width: 30px;
  height: 30px;
  display: inline-flex;
  justify-content: center;
  align-items: center;
`;

const RowCell = styled.div`
  align-self: center;
`;

const GameNameCellHorizontal = styled.div`
  box-sizing: border-box;
  align-self: center;
  display: inline-flex;
  align-items: center;
  flex-grow: 1;
  flex-shrink: 0;
  width: 260px;
  min-width: 260px;
  padding-right: 5px;
  gap: 2px;

  @media (max-width: 599px) {
    width: 200px;
    min-width: 200px;
  }
`;

const ImageAndNameHorizontal = styled(ImageAndNameHeader)`
  color: inherit;
  width: auto;
  min-width: 0;
  flex: 1;
  padding-right: 2px;
`;

const GameNameBarVertical = styled.div`
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  background-color: #348CE9;
  font-weight: bold;
  color: #fff;
  padding: 5px 10px 5px 15px;
  width: 100%;
  box-sizing: border-box;
  gap: 4px;
`;

const ImageAndNameVertical = styled(ImageAndNameHeader)`
  position: static;
  color: inherit;
  align-self: center;
  background-color: transparent;
  font-weight: bold;
  padding: 0;
  width: auto;
  min-width: 0;
  flex: 1;
`;

const RowActions = styled.div`
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  gap: 1px;
`;

const Thumbnail = styled.img`
  max-width: 30px;
  max-height: 30px;
`;

const GameName = styled(RowCell)`
  margin-left: 5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const BarHeader = styled(RowCell)<{ $width?: number; $align?: 'left' | 'right' }>`
  display: inline-flex;
  align-items: center;
  justify-content: ${props => (props.$align === 'right' ? 'flex-end' : 'left')};
  padding-right: ${props => (props.$align === 'right' ? '12px' : '0')};
  box-sizing: border-box;
  flex-grow: ${props => (props.$width ? 0 : 1)};
  flex-shrink: ${props => (props.$width ? 0 : 1)};
  flex-basis: ${props => props.$width ?? 200}px;
  min-width: ${props => props.$width ?? 200}px;
  white-space: nowrap;
`;

const BarHeaderSort = styled.div`
  cursor: pointer;
  display: flex;
  align-items: center;
`;

const BarContainerBase = styled(RowCell)`
  height: 20px;
  display: flex;
`;

const BarContainerHorizontal = styled(BarContainerBase)`
  flex-grow: 1;
  flex-basis: 200px;
  min-width: 200px;
`;

const BarContainerVertical = styled(BarContainerBase)`
  width: 200px;
`;

const Bar = styled.div`
  width: 150px;
  height: 20px;
  display: inline-flex;
  background-color: #F25D07;
`;

const BarPlus = styled.div`
  width: 0; 
  height: 0; 
  border-top: 10px solid transparent;
  border-bottom: 10px solid transparent;
  
  border-left: 10px solid #F25D07;
`;

const BarText = styled.div`
  padding-left: 2px;
  line-height: 20px;
`;

const BarRank = styled.span`
  color: #348CE9;
  opacity: 75%;
  padding-left: 6px;
`;

const StatusBadgeList = styled.div`
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
`;

const StatusPill = styled.span<{ $variant: string }>`
  display: inline-block;
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
  padding: 3px 6px;
  border-radius: 10px;
  color: #fff;
  background-color: ${props =>
    props.$variant === 'wtp' ? '#F25D07'
    : props.$variant === 'own' ? '#348CE9'
    : props.$variant === 'wish' ? '#7B61FF'
    : props.$variant === 'pre' ? '#0F9D58'
    : '#607D8B'};
`;

interface GameRankerProps {
  usernames: string[],
  gameIds: number[],
  setGameIds: (gameId: number[]) => void,
  games: Game[],
  scoreIdealTime: boolean,
  setScoreIdealTime: (value: boolean) => void,
  idealTime: number,
  scoreIdealWeight: boolean,
  setScoreIdealWeight: (value: boolean) => void,
  idealWeight: number,
  scoreIdealYear: boolean,
  setScoreIdealYear: (value: boolean) => void,
  scorePlayerCount: boolean,
  setScorePlayerCount: (value: boolean) => void,
  playerCountArray: number[],
  scoredPlayerCounts?: number[],
  onToggleScoredPlayerCount?: (count: number) => void,
  scoreUserRating: boolean,
  setScoreUserRating: (value: boolean) => void,
  scorePlayerRating: boolean,
  setScorePlayerRating: (value: boolean) => void,
  scoreGeekRating: boolean,
  setScoreGeekRating: (value: boolean) => void,
  sort: string,
  sortDirection?: SortDirection,
  setSort: (value: string) => void,
  showGameId: boolean,
  showThreadSequence: boolean,
  showGeekListSequence: boolean,
  showGrIndex: boolean,
  showUserRating: boolean,
  showStatus?: boolean,
  showPlays?: boolean,
  showPlayerRating: boolean,
  showGeekRating: boolean,
  showBggRank?: boolean,
  showAge?: boolean,
  showPlayerCount: boolean,
  showWeight: boolean,
  showTime: boolean,
  showYear: boolean,
  showIndividualUserRatings: boolean,
  displayMode: DisplayMode,
  screenWidth: number,
  gamesPerPage: number,
  setGamesPerPage: (value: number) => void,
  page: number,
  setPage: (value: number) => void,
  onHideGame?: (gameId: number) => void,
  gameActionMode?: 'hide' | 'remove',
  onSelectGame?: (game: Game) => void,
  getGrIndexBreakdown?: (game: Game) => GrIndexFactor[],
  hasLoadedGames?: boolean,
  emptyContent?: React.ReactNode,
}

function GameRanker({
  usernames,
  gameIds,
  setGameIds,
  games,
  scoreIdealTime,
  setScoreIdealTime,
  idealTime,
  scoreIdealWeight,
  setScoreIdealWeight,
  idealWeight,
  scorePlayerCount,
  scoreIdealYear,
  setScoreIdealYear,
  setScorePlayerCount,
  playerCountArray,
  scoredPlayerCounts,
  onToggleScoredPlayerCount,
  scoreUserRating,
  setScoreUserRating,
  scorePlayerRating,
  setScorePlayerRating,
  scoreGeekRating,
  setScoreGeekRating,
  sort,
  sortDirection,
  setSort,
  showGameId,
  showThreadSequence,
  showGeekListSequence,
  showGrIndex,
  showUserRating,
  showStatus = false,
  showPlays = false,
  showPlayerRating,
  showGeekRating,
  showBggRank = false,
  showAge = false,
  showPlayerCount,
  showWeight,
  showTime,
  showYear,
  showIndividualUserRatings,
  displayMode,
  screenWidth,
  gamesPerPage,
  setGamesPerPage,
  page,
  setPage,
  onHideGame,
  gameActionMode = 'hide',
  onSelectGame,
  getGrIndexBreakdown,
  hasLoadedGames = false,
  emptyContent,
}: GameRankerProps) {
  const renderCount = useRef<number>(0);
  const isMobile = getIsMobileView(screenWidth);
  type BreakdownPopper = { kind: 'gr-index' | 'status' | 'plays'; anchorEl: HTMLElement; game: Game };
  const [activePopper, setActivePopper] = useState<BreakdownPopper | null>(null);
  const [isMobileKeyboardOpen, setIsMobileKeyboardOpen] = useState(false);

  useEffect(() => {
    if (!isMobile || typeof window === 'undefined' || !window.visualViewport) {
      setIsMobileKeyboardOpen(false);
      return;
    }
    const vv = window.visualViewport;
    const updateKeyboardOpen = () => {
      const isKeyboard = vv.scale <= 1.05 && (window.innerHeight - vv.height) > 150;
      setIsMobileKeyboardOpen(isKeyboard);
    };
    updateKeyboardOpen();
    vv.addEventListener('resize', updateKeyboardOpen);
    return () => vv.removeEventListener('resize', updateKeyboardOpen);
  }, [isMobile]);

  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelOpenTimer = () => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
  };

  const cancelCloseTimer = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const cancelTimers = () => {
    cancelOpenTimer();
    cancelCloseTimer();
  };

  const closePopper = () => {
    cancelTimers();
    setActivePopper(null);
  };

  const togglePopperImmediate = (kind: BreakdownPopper['kind'], anchorEl: HTMLElement, game: Game) => {
    if (kind === 'gr-index' && !getGrIndexBreakdown) return;
    cancelTimers();
    setActivePopper(prev =>
      prev && prev.anchorEl === anchorEl && prev.kind === kind && prev.game.gameId === game.gameId
        ? null
        : { kind, anchorEl, game }
    );
  };

  const scheduleHoverOpen = (kind: BreakdownPopper['kind'], anchorEl: HTMLElement, game: Game) => {
    if (kind === 'gr-index' && !getGrIndexBreakdown) return;
    cancelTimers();
    openTimerRef.current = setTimeout(() => {
      openTimerRef.current = null;
      setActivePopper({ kind, anchorEl, game });
    }, 120);
  };

  const scheduleHoverClose = () => {
    cancelOpenTimer();
    cancelCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      setActivePopper(null);
    }, 150);
  };

  const getInteractiveCellProps = (kind: BreakdownPopper['kind'], game: Game, ariaLabel: string) => ({
    role: 'button' as const,
    tabIndex: 0,
    'aria-label': ariaLabel,
    style: { cursor: 'pointer' },
    onPointerEnter: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse') scheduleHoverOpen(kind, e.currentTarget, game);
    },
    onPointerLeave: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse') scheduleHoverClose();
    },
    onClick: (e: React.MouseEvent<HTMLElement>) => togglePopperImmediate(kind, e.currentTarget, game),
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        togglePopperImmediate(kind, e.currentTarget, game);
      } else if (e.key === 'Escape') {
        closePopper();
      }
    },
  });

  useEffect(() => () => cancelTimers(), []);

  const grPopoverFactors = activePopper?.kind === 'gr-index' && getGrIndexBreakdown
    ? getGrIndexBreakdown(activePopper.game)
    : [];
  const grPopoverAvg = grPopoverFactors.length
    ? grPopoverFactors.reduce((sum, f) => sum + f.score, 0) / grPopoverFactors.length
    : 0;
  const statusPopperBadges = activePopper?.kind === 'status'
    ? getGameStatusBadges(activePopper.game, usernames)
    : [];
  const playsPopperBreakdown = activePopper?.kind === 'plays'
    ? getGamePlaysByUser(activePopper.game, usernames)
    : [];
  const playsPopperTotal = activePopper?.kind === 'plays'
    ? getGameTotalPlays(activePopper.game, usernames)
    : 0;

  const innerBar = (value: number, maxValue: number, rank: number, idealValue?: number | false) =>
    value > 0 &&
    <>
      {idealValue &&
        <>
          <Bar style={{ width: (Math.min(value, idealValue) * (100 / maxValue)), opacity: (value / maxValue) }} />
          <Bar style={{ width: (Math.abs(idealValue - value) * (100 / maxValue)), opacity: (value / maxValue), backgroundColor: idealValue < value ? "#f00" : "#aaa" }} />
        </>
      }
      {!idealValue &&
        <Bar style={{ width: (value * (100 / maxValue)), opacity: (value / maxValue) }} />
      }
      <BarText>{value.toFixed(2)}{rank > 0 && <BarRank>#{rank}</BarRank>}</BarText>
    </>

  const bar = (value: number, maxValue: number, rank: number, idealValue?: number | false) =>
    value === 0 ? displayMode === "horizontal" ? <BarContainerHorizontal /> : <BarContainerVertical /> :
      (displayMode === "horizontal" ?
        <BarContainerHorizontal>
          {innerBar(value, maxValue, rank, idealValue)}
        </BarContainerHorizontal> :
        <BarContainerVertical>
          {innerBar(value, maxValue, rank, idealValue)}
        </BarContainerVertical>
      )

  const timeBarMax = 240;
  const innerTimeBar = (min: number, max: number, idealValue: number | false) => {
    if (min <= 0 && max <= 0) {
      return null;
    }
    const effectiveMax = max > 0 ? max : min;
    const minOpacity = 0.2 + ((Math.min(min, timeBarMax) / timeBarMax) * 0.8);
    const maxOpacity = 0.2 + ((Math.min(effectiveMax, timeBarMax) / timeBarMax) * 0.8);
    const scale = 100 / timeBarMax;
    const hasIdealValue = !!idealValue;
    idealValue = idealValue || timeBarMax;

    return (
      <>
        <Bar style={{ opacity: minOpacity, width: Math.min(min, idealValue) * scale }} />
        <Bar style={{ opacity: minOpacity, width: Math.max(min - idealValue, 0) * scale, backgroundColor: "#f00" }} />
        <Bar style={{ opacity: maxOpacity, width: Math.max(Math.min(idealValue, effectiveMax, timeBarMax) - min, 0) * scale }} />
        <Bar style={{ opacity: maxOpacity, width: Math.max(Math.min(effectiveMax, timeBarMax) - Math.max(min, idealValue), 0) * scale, backgroundColor: "#f00" }} />
        <Bar style={{ opacity: maxOpacity, width: Math.max((hasIdealValue ? idealValue : 0) - Math.min(effectiveMax, timeBarMax), 0) * scale, backgroundColor: "#aaa" }} />
        {effectiveMax > timeBarMax && <BarPlus style={{ borderLeftColor: hasIdealValue && idealValue < effectiveMax ? "#f00" : undefined }} />}
        <BarText>
          {min}
          {max > 0 && min !== max && (
            <> - {max}</>
          )}
        </BarText>
      </>);
  }

  const timeBar = (min: number, max: number) =>
    displayMode === "horizontal" ?
      <BarContainerHorizontal>
        {innerTimeBar(min, max, scoreIdealTime && idealTime)}
      </BarContainerHorizontal> :
      <BarContainerVertical>
        {innerTimeBar(min, max, scoreIdealTime && idealTime)}
      </BarContainerVertical>

  const sortArrow = (thisSort: string) => {
    const effectiveDirection = sort === thisSort
      ? (sortDirection ?? getDefaultSortDirection(thisSort))
      : getDefaultSortDirection(thisSort);
    const arrowStyle = { color: sort === thisSort ? '#fff' : '#0475BB', paddingLeft: 2 };
    return effectiveDirection === 'asc'
      ? <ArrowUpward key={`arrow-${thisSort}`} style={arrowStyle} />
      : <ArrowDownward key={`arrow-${thisSort}`} style={arrowStyle} />;
  };

  const barHeader = (thisSort: SortOptions, width?: number, align?: 'left' | 'right') => barHeaderDynamic(thisSort, undefined, width, align);

  const meeple = (isScored: boolean, setScore?: () => void) => {
    const label = setScore ? `${isScored ? "Included in" : "Excluded from"} the GR Index` : "";
    const img = (
      <img
        src={isScored ? grMeeple : grMeepleInactive}
        alt={label}
        style={{
          height: 16,
          paddingRight: 5,
          cursor: setScore ? "pointer" : undefined,
        }}
        onClick={setScore && (() => setScore())}
      />
    );
    return setScore ? <Tooltip title={label}>{img}</Tooltip> : img;
  };

  const barHeaderDynamic = (thisSort: string, label?: string, width?: number, align?: 'left' | 'right') =>
    <BarHeader key={`header-${thisSort}`} $width={width} $align={align}>
      <BarHeaderSort onClick={() => setSort(thisSort)}>
        {thisSort === 'gr-index' && meeple(true)}
        {(label || getSortLabel(thisSort as SortOptions))}{sortArrow(thisSort)}
      </BarHeaderSort>
      {thisSort.startsWith('playercount-') && (() => {
        const pc = parseInt(thisSort.split('-')[1]);
        const isCountScored = scorePlayerCount && (scoredPlayerCounts ? scoredPlayerCounts.includes(pc) : true);
        return meeple(
          isCountScored,
          onToggleScoredPlayerCount
            ? () => onToggleScoredPlayerCount(pc)
            : () => setScorePlayerCount(!scorePlayerCount),
        );
      })()}
      {thisSort === 'time' && meeple(scoreIdealTime, () => setScoreIdealTime(!scoreIdealTime))}
      {thisSort === 'weight' && meeple(scoreIdealWeight, () => setScoreIdealWeight(!scoreIdealWeight))}
      {thisSort === 'year' && meeple(scoreIdealYear, () => setScoreIdealYear(!scoreIdealYear))}
      {thisSort.startsWith('user-') && meeple(scoreUserRating, () => setScoreUserRating(!scoreUserRating))}
      {thisSort === 'geek-rating' && meeple(scoreGeekRating, () => setScoreGeekRating(!scoreGeekRating))}
      {thisSort === 'player-rating' && meeple(scorePlayerRating, () => setScorePlayerRating(!scorePlayerRating))}
    </BarHeader>;

  const playerCountBar = (count: number, game: Game) => {
    const pcStats = getGamePlayerCountStats(count, game);
    if (pcStats) {
      return bar(pcStats.score, 10, pcStats.rank);
    } else {
      return displayMode === "horizontal" ? <BarContainerHorizontal /> : <BarContainerVertical />;
    }
  }

  const userRatingBar = (username: string, game: Game) => {
    if (!username) {
      return bar(game.avgUserRating || 0, 10, game.avgUserRatingRank);
    }

    const rating = getGameUserRating(username, game);
    const ratings = game.userStats.filter(r => r.username === username);

    return bar(rating || 0, 10, rating ? ratings[0].rank ?? 0 : 0);
  }

  const toggleGameId = (gameId: number) => {
    const isSelected = gameIds.filter(id => id === gameId).length > 0;
    return (
      <FormControlLabel
        style={{ userSelect: 'none', font: 'inherit' }}
        control={
          <Switch
            checked={isSelected}
            onChange={() => isSelected ? setGameIds(gameIds.filter(id => id !== gameId)) : setGameIds(gameIds.concat([gameId]))} />
        }
        label={gameId} />
    );
  }

  const statusBadgesCell = (game: Game) => {
    const badges = getGameStatusBadges(game, usernames);
    if (!badges.length) return null;

    return (
      <StatusBadgeList>
        {badges.map(badge => (
          <StatusPill key={badge.key} $variant={badge.key}>
            {usernames.length > 1 ? `${badge.shortLabel} (${badge.users.length})` : badge.shortLabel}
          </StatusPill>
        ))}
      </StatusBadgeList>
    );
  };

  const playsCell = (game: Game) => {
    const totalPlays = getGameTotalPlays(game, usernames);
    if (totalPlays <= 0) return null;

    return <span>{totalPlays}</span>;
  };

  const slugify = (str: string) =>
    str
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');

  const verticalCell = (label: string, component: React.ReactNode, id?: number) =>
    <VerticalCell key={`${slugify(label)}-${id ?? 0}`}>
      <VerticalLabel>{label}</VerticalLabel>
      {component}
    </VerticalCell>

  renderCount.current++;

  const startGame = ((page - 1) * gamesPerPage) + 1;
  const endGame = Math.min(page * gamesPerPage, games.length);
  const pageGames = games.slice(startGame - 1, endGame);

  const renderBggRankCell = (g: Game) => {
    if (g.bggRank && g.bggRank > 0) {
      if (g.bggRankSourceName) {
        return (
          <Tooltip title={`Base game rank: ${g.bggRankSourceName} (#${g.bggRank})`}>
            <span>#{g.bggRank}*</span>
          </Tooltip>
        );
      }
      return `#${g.bggRank}`;
    }
    return "—";
  };

  const renderHorizontalRow = (g: Game) => (
    <GameHorizontally key={`game-horizontal-${g.gameId}`}>
      <GameNameCellHorizontal>
        <ImageAndNameHorizontal
          href={getBggGameUrl(g.gameId)}
          target="_blank"
          rel="noopener noreferrer"
          title={g.name}
          onClick={onSelectGame ? (e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            onSelectGame(g);
          } : undefined}
        >
          <ThumbnailContainer>
            <Thumbnail src={g.imageUrl} alt="" />
          </ThumbnailContainer>
          <GameName title={g.name}>{g.name}</GameName>
        </ImageAndNameHorizontal>
        {onHideGame && (
          <RowActions>
            <IconButton
              size="small"
              aria-label={gameActionMode === 'remove' ? `Remove ${g.name}` : `Hide ${g.name}`}
              title={gameActionMode === 'remove' ? "Remove from list" : "Hide from list"}
              onClick={() => onHideGame(g.gameId)}
              sx={{ p: '3px', color: '#888', '&:hover': { color: '#333' } }}
            >
              {gameActionMode === 'remove' ? <Clear fontSize="inherit" /> : <VisibilityOff fontSize="inherit" />}
            </IconButton>
          </RowActions>
        )}
      </GameNameCellHorizontal>

      {showGameId && <HorizontalCell>{toggleGameId(g.gameId)}</HorizontalCell>}
      {showThreadSequence && <HorizontalCell>{g.threadSequence ? g.threadSequence : ""}</HorizontalCell>}
      {showGeekListSequence && <HorizontalCell>{g.geekListSequence ? g.geekListSequence : ""}</HorizontalCell>}
      {showGrIndex && (
        <HorizontalCell
          {...(getGrIndexBreakdown
            ? getInteractiveCellProps('gr-index', g, `GR Index breakdown for ${g.name}`)
            : {})}
        >
          {bar(g.grIndex ?? 0, 10, g.grIndexRank ?? 0)}
        </HorizontalCell>
      )}
      {showUserRating && (showIndividualUserRatings || usernames.length < 2 ?
        usernames.map(u => <HorizontalCell key={`userRating-${g.gameId}-${u}`}>{userRatingBar(u, g)}</HorizontalCell>) :
        <HorizontalCell>{userRatingBar("", g)}</HorizontalCell>
      )}
      {showStatus && (
        <HorizontalCell
          $width={120}
          {...(getGameStatusBadges(g, usernames).length > 0
            ? getInteractiveCellProps('status', g, `Collection status breakdown for ${g.name}`)
            : {})}
        >
          {statusBadgesCell(g)}
        </HorizontalCell>
      )}
      {showPlays && (
        <HorizontalCell
          $width={90}
          {...(usernames.length > 1 && getGameTotalPlays(g, usernames) > 0
            ? getInteractiveCellProps('plays', g, `Plays breakdown for ${g.name}`)
            : {})}
        >
          {playsCell(g)}
        </HorizontalCell>
      )}
      {showPlayerRating && <HorizontalCell>{bar(g.avgPlayerRating, 10, g.avgPlayerRatingRank)}</HorizontalCell>}
      {showGeekRating && <HorizontalCell>{bar(g.geekRating, 10, g.geekRatingRank)}</HorizontalCell>}
      {showBggRank && <HorizontalCell $width={110} $align="right">{renderBggRankCell(g)}</HorizontalCell>}
      {showAge && <HorizontalCell $width={85} $align="right">{getEffectiveMinAge(g) > 0 ? `${getEffectiveMinAge(g)}+` : "—"}</HorizontalCell>}
      {showPlayerCount && playerCountArray.map(pc => <HorizontalCell key={`h-pc-${pc}`}>{playerCountBar(pc, g)}</HorizontalCell>)}
      {showWeight && <HorizontalCell>{bar(g.avgWeight, 5, g.avgWeightRank, scoreIdealWeight && idealWeight)}</HorizontalCell>}
      {showTime && <HorizontalCell>{timeBar(g.minPlayTime, g.maxPlayTime)}</HorizontalCell>}
      {showYear && <HorizontalCell>{g.yearPublished}</HorizontalCell>}
    </GameHorizontally>
  );

  const horizontalTableInner = (
    <TableRowsInner data-render-count={renderCount.current}>
      <HeaderRow>
        <ImageAndNameHeader onClick={() => setSort("game")}>
          Game{sortArrow("game")}
        </ImageAndNameHeader>
        {showGameId && barHeader("id")}
        {showThreadSequence && barHeader("thread")}
        {showGeekListSequence && barHeader("geek-list")}
        {showGrIndex && <Tooltip title="The score of all columns with orange meeples">{barHeader("gr-index")}</Tooltip>}
        {showUserRating && (showIndividualUserRatings || usernames.length < 2 ? usernames.map(u => barHeaderDynamic(`user-${u}`, u.toUpperCase())) : barHeader(`user-rating`))}
        {showStatus && barHeader("status", 120)}
        {showPlays && barHeader("plays", 90)}
        {showPlayerRating && barHeader("player-rating")}
        {showGeekRating && barHeader("geek-rating")}
        {showBggRank && barHeader("bgg-rank", 110, "right")}
        {showAge && barHeader("age", 85, "right")}
        {showPlayerCount && playerCountArray.map(pc => barHeaderDynamic(`playercount-${pc}`, `${pc}-Player`))}
        {showWeight && barHeader("weight")}
        {showTime && barHeader("time")}
        {showYear && barHeader("year")}
      </HeaderRow>
      {pageGames.map(renderHorizontalRow)}
    </TableRowsInner>
  );

  return (
    <>
      {displayMode === "horizontal" ? (
        (games.length > 0 || hasLoadedGames) && (
          isMobile ? (
            <MobileTableFlow data-testid="mobile-table-flow">
              {horizontalTableInner}
              {pageGames.length === 0 && emptyContent && (
                <MobileEmptyWrapper>{emptyContent}</MobileEmptyWrapper>
              )}
            </MobileTableFlow>
          ) : (
            <TableScrollViewport
              data-testid="table-scroll-viewport"
              onScroll={() => {
                if (activePopper) closePopper();
              }}
            >
              {horizontalTableInner}
              {pageGames.length === 0 && emptyContent && (
                <StickyEmptyWrapper>{emptyContent}</StickyEmptyWrapper>
              )}
            </TableScrollViewport>
          )
        )
      ) : (
        pageGames.length === 0 && emptyContent ? emptyContent : pageGames.map(g =>
          <GameVertically key={`game-vertical-${g.gameId}`}>
            <GameNameBarVertical>
              <ImageAndNameVertical
                href={getBggGameUrl(g.gameId)}
                target="_blank"
                rel="noopener noreferrer"
                title={g.name}
                onClick={onSelectGame ? (e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  onSelectGame(g);
                } : undefined}
              >
                <ThumbnailContainer>
                  <Thumbnail src={g.imageUrl} alt="" />
                </ThumbnailContainer>
                <GameName title={g.name}>{g.name}</GameName>
              </ImageAndNameVertical>
              {onHideGame && (
                <RowActions>
                  <IconButton
                    size="small"
                    aria-label={gameActionMode === 'remove' ? `Remove ${g.name}` : `Hide ${g.name}`}
                    title={gameActionMode === 'remove' ? "Remove from list" : "Hide from list"}
                    onClick={() => onHideGame(g.gameId)}
                    sx={{ p: '4px', color: '#fff' }}
                  >
                    {gameActionMode === 'remove' ? <Clear fontSize="inherit" /> : <VisibilityOff fontSize="inherit" />}
                  </IconButton>
                </RowActions>
              )}
            </GameNameBarVertical>
            {showGameId && verticalCell(getSortLabel("id"), toggleGameId(g.gameId))}
            {showThreadSequence && showThreadSequence && verticalCell(getSortLabel("thread"), g.threadSequence)}
            {showGeekListSequence && showGeekListSequence && verticalCell(getSortLabel("geek-list"), g.geekListSequence)}
            {showGrIndex && (
              <div
                {...(getGrIndexBreakdown
                  ? getInteractiveCellProps('gr-index', g, `GR Index breakdown for ${g.name}`)
                  : {})}
              >
                {verticalCell(getSortLabel("gr-index"), bar(g.grIndex ?? 0, 10, g.grIndexRank ?? 0))}
              </div>
            )}
            {showUserRating && showUserRating && (showIndividualUserRatings || usernames.length < 2 ?
              usernames.map(u => verticalCell(u, userRatingBar(u, g), g.gameId)) :
              verticalCell(getSortLabel("user-rating"), userRatingBar("", g))
            )}
            {showStatus && (
              <div
                {...(getGameStatusBadges(g, usernames).length > 0
                  ? getInteractiveCellProps('status', g, `Collection status breakdown for ${g.name}`)
                  : {})}
              >
                {verticalCell(getSortLabel("status"), statusBadgesCell(g))}
              </div>
            )}
            {showPlays && (
              <div
                {...(usernames.length > 1 && getGameTotalPlays(g, usernames) > 0
                  ? getInteractiveCellProps('plays', g, `Plays breakdown for ${g.name}`)
                  : {})}
              >
                {verticalCell(getSortLabel("plays"), playsCell(g))}
              </div>
            )}
            {showPlayerRating && verticalCell(getSortLabel("player-rating"), bar(g.avgPlayerRating, 10, g.avgPlayerRatingRank))}
            {showGeekRating && verticalCell(getSortLabel("geek-rating"), bar(g.geekRating, 10, g.geekRatingRank))}
            {showBggRank && verticalCell(getSortLabel("bgg-rank"), renderBggRankCell(g))}
            {showAge && verticalCell(getSortLabel("age"), getEffectiveMinAge(g) > 0 ? `${getEffectiveMinAge(g)}+` : "—")}
            {showPlayerCount && playerCountArray.map(pc => verticalCell(`${pc}-Player Rating`, playerCountBar(pc, g), pc))}
            {showWeight && verticalCell(getSortLabel("weight"), bar(g.avgWeight, 5, g.avgWeightRank, scoreIdealWeight && idealWeight))}
            {showTime && verticalCell(getSortLabel("time"), timeBar(g.minPlayTime, g.maxPlayTime))}
            {showYear && verticalCell(getSortLabel("year"), g.yearPublished)}
          </GameVertically>
        )
      )}
      <Popper
        open={Boolean(activePopper)}
        anchorEl={activePopper?.anchorEl ?? null}
        placement="bottom-start"
        style={{ zIndex: 1300 }}
      >
        <ClickAwayListener
          onClickAway={(event) => {
            if (activePopper?.anchorEl && event.target instanceof Node && activePopper.anchorEl.contains(event.target)) {
              return;
            }
            closePopper();
          }}
        >
          <Paper
            elevation={4}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') cancelCloseTimer();
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse') scheduleHoverClose();
            }}
            sx={{ p: 1.5, maxWidth: 'calc(100vw - 24px)', minWidth: 220 }}
          >
            {activePopper && (
              <div style={{ fontSize: 13 }}>
                {activePopper.kind === 'gr-index' && (
                  <>
                    <div style={{ fontWeight: 700, color: '#1f3b5c', marginBottom: 8 }}>
                      GR Index Breakdown — {grPopoverAvg.toFixed(2)}
                    </div>
                    {grPopoverFactors.length === 0 ? (
                      <div style={{ color: '#666' }}>No GR Index scoring factors are currently enabled.</div>
                    ) : (
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                        <thead>
                          <tr style={{ borderBottom: '1px solid #e0e6ed', color: '#666' }}>
                            <th style={{ textAlign: 'left', padding: '2px 8px 4px 0', fontWeight: 600 }}>Factor</th>
                            <th style={{ textAlign: 'left', padding: '2px 8px 4px 0', fontWeight: 600 }}>Value</th>
                            <th style={{ textAlign: 'right', padding: '2px 0 4px 0', fontWeight: 600 }}>Score</th>
                          </tr>
                        </thead>
                        <tbody>
                          {grPopoverFactors.map(factor => (
                            <tr key={factor.key} style={{ borderBottom: '1px solid #f4f4f4' }}>
                              <td style={{ padding: '4px 8px 4px 0', fontWeight: 600 }}>{factor.label}</td>
                              <td style={{ padding: '4px 8px 4px 0', color: '#555' }}>{factor.rawValue}</td>
                              <td style={{ padding: '4px 0', textAlign: 'right', color: '#F25D07', fontWeight: 700 }}>
                                {factor.score.toFixed(2)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </>
                )}
                {activePopper.kind === 'status' && (
                  <>
                    <div style={{ fontWeight: 700, color: '#1f3b5c', marginBottom: 8 }}>
                      Collection Status
                    </div>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                      <tbody>
                        {statusPopperBadges.map(badge => (
                          <tr key={badge.key} style={{ borderBottom: '1px solid #f4f4f4' }}>
                            <td style={{ padding: '4px 8px 4px 0', whiteSpace: 'nowrap' }}>
                              <StatusPill $variant={badge.key}>{badge.label}</StatusPill>
                            </td>
                            {usernames.length > 1 && (
                              <td style={{ padding: '4px 0', textAlign: 'right', color: '#333', fontWeight: 600 }}>
                                {badge.users.join(', ')}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )}
                {activePopper.kind === 'plays' && (
                  <>
                    <div style={{ fontWeight: 700, color: '#1f3b5c', marginBottom: 8 }}>
                      Plays — {playsPopperTotal} total
                    </div>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                      <tbody>
                        {playsPopperBreakdown.map(entry => (
                          <tr key={entry.username} style={{ borderBottom: '1px solid #f4f4f4' }}>
                            <td style={{ padding: '4px 12px 4px 0', fontWeight: 600 }}>{entry.username}</td>
                            <td style={{ padding: '4px 0', textAlign: 'right', color: '#F25D07', fontWeight: 700 }}>
                              {entry.plays}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )}
                {onSelectGame && (
                  <div style={{ marginTop: 8, textAlign: 'right' }}>
                    <Button
                      size="small"
                      onClick={() => {
                        const game = activePopper.game;
                        closePopper();
                        onSelectGame(game);
                      }}
                      sx={{ textTransform: 'none', p: '2px 6px' }}
                    >
                      Game details →
                    </Button>
                  </div>
                )}
              </div>
            )}
          </Paper>
        </ClickAwayListener>
      </Popper>
      {games.length > 0 && !isMobileKeyboardOpen && (() => {
        const isCondensedFooter = getShowCondensedFooter(screenWidth);
        const perPageSelect = (
          <Select
            variant='standard'
            name='gamesPerPage'
            value={gamesPerPage.toString()}
            onChange={event => setGamesPerPage(parseInt(event.target.value))}
            size="small"
            sx={{ mr: isCondensedFooter ? 0.5 : 1 }}
            inputProps={{ id: 'games-per-page-input', 'aria-label': 'Games per page' }}
            MenuProps={{ disableScrollLock: true }}
          >
            {["25", "50", "100", "200", "500", "1000"].map(x => <MenuItem key={`games-per-page-select-${x}`} value={x}>{x}</MenuItem>)}
          </Select>
        );
        const pageCount = Math.max(1, Math.ceil(games.length / gamesPerPage));
        const clampedPage = Math.min(Math.max(1, page), pageCount);
        return (
          <FooterRow style={{ fontSize: 13 }}>
            {!isCondensedFooter ? (
              <>
                <div style={{ width: 200, textAlign: "left" }}>
                  {startGame} - {endGame} (of {games.length})
                </div>
                <Pagination
                  count={pageCount}
                  color="primary"
                  page={clampedPage}
                  onChange={(_, value) => setPage(value)}
                  size="small"
                />
                <div style={{ width: 200, textAlign: "right" }}>
                  {perPageSelect}
                  per page
                </div>
              </>
            ) : (
              <>
                <div style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
                  {perPageSelect}
                  / page
                </div>
                <Pagination
                  count={pageCount}
                  color="primary"
                  page={clampedPage}
                  onChange={(_, value) => setPage(value)}
                  size="small"
                  siblingCount={0}
                  boundaryCount={1}
                />
              </>
            )}
          </FooterRow>
        );
      })()}
    </>
  );
}

export default React.memo(GameRanker);
