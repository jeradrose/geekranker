import React, { useEffect, useRef, useState } from 'react';
import { Game } from './models';
import "typeface-open-sans";
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import { Button, ClickAwayListener, Paper, Popper, Tooltip, Switch, FormControlLabel, Pagination, Select, MenuItem } from '@mui/material';

import styled, { createGlobalStyle } from "styled-components"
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

  .gr-row-h {
    display: flex;
    justify-content: space-between;
    align-items: center;
    height: 40px;
    box-sizing: border-box;
    margin: 2px 0;
    padding: 5px 15px;
    background-color: #fcfcfc;
    width: 100%;
  }
  .gr-row-h:hover {
    background-color: #f4f4f4;
  }
  .gr-name-cell-h {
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
  }
  @media (max-width: 599px) {
    .gr-name-cell-h {
      width: 200px;
      min-width: 200px;
    }
  }
  .gr-name-link-h {
    box-sizing: border-box;
    align-self: center;
    display: inline-flex;
    flex-direction: row;
    justify-content: flex-start;
    align-items: center;
    color: inherit;
    text-decoration: none;
    cursor: pointer;
    width: auto;
    min-width: 0;
    flex: 1;
    padding-right: 2px;
  }
  .gr-cell-h {
    display: inline-flex;
    margin: 1px 0;
    justify-content: space-between;
    align-items: center;
    flex-grow: 1;
    flex-shrink: 1;
    flex-basis: 200px;
    min-width: 200px;
    box-sizing: border-box;
  }
  .gr-cell-h--w120 {
    flex-grow: 0;
    flex-shrink: 0;
    flex-basis: 120px;
    min-width: 120px;
  }
  .gr-cell-h--w110 {
    flex-grow: 0;
    flex-shrink: 0;
    flex-basis: 110px;
    min-width: 110px;
  }
  .gr-cell-h--w90 {
    flex-grow: 0;
    flex-shrink: 0;
    flex-basis: 90px;
    min-width: 90px;
  }
  .gr-cell-h--w85 {
    flex-grow: 0;
    flex-shrink: 0;
    flex-basis: 85px;
    min-width: 85px;
  }
  .gr-cell-h--right {
    justify-content: flex-end;
    padding-right: 12px;
  }
  .gr-bar-box-h {
    align-self: center;
    height: 20px;
    display: flex;
    flex-grow: 1;
    flex-basis: 200px;
    min-width: 200px;
  }
`;

const GameRankerRowStyles = createGlobalStyle`
  .gr-row-v {
    display: inline-flex;
    box-sizing: border-box;
    flex-direction: column;
    width: 100%;
  }
  .gr-name-bar-v {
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
  }
  .gr-name-link-v {
    box-sizing: border-box;
    align-self: center;
    display: inline-flex;
    flex-direction: row;
    justify-content: flex-start;
    align-items: center;
    color: inherit;
    text-decoration: none;
    cursor: pointer;
    font-weight: bold;
    width: auto;
    min-width: 0;
    flex: 1;
  }
  .gr-thumb-box {
    width: 30px;
    min-width: 30px;
    height: 30px;
    display: inline-flex;
    justify-content: center;
    align-items: center;
  }
  .gr-thumb {
    max-width: 30px;
    max-height: 30px;
  }
  .gr-game-name {
    align-self: center;
    margin-left: 5px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .gr-row-actions {
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
    gap: 1px;
  }
  .gr-row-action-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    border: none;
    border-radius: 50%;
    cursor: pointer;
    padding: 3px;
    color: #888;
    line-height: 1;
  }
  .gr-row-action-btn:hover {
    color: #333;
    background-color: rgba(0, 0, 0, 0.04);
  }
  .gr-row-action-btn--v {
    padding: 4px;
    color: #fff;
  }
  .gr-row-action-btn--v:hover {
    color: #fff;
    background-color: rgba(255, 255, 255, 0.14);
  }
  .gr-cell-v {
    display: flex;
    align-items: center;
    margin: 1px 0;
    flex-grow: 1;
    min-width: 200px;
    padding: 5px 15px;
    background-color: #fcfcfc;
  }
  .gr-label-v {
    flex-grow: 1;
    flex-shrink: 1;
    max-width: 200px;
  }
  .gr-bar-box-v {
    align-self: center;
    height: 20px;
    display: flex;
    width: 200px;
  }
  .gr-bar {
    width: 150px;
    height: 20px;
    display: inline-flex;
    background-color: #F25D07;
  }
  .gr-bar-plus {
    width: 0;
    height: 0;
    border-top: 10px solid transparent;
    border-bottom: 10px solid transparent;
    border-left: 10px solid #F25D07;
  }
  .gr-bar-text {
    align-self: center;
    padding-left: 2px;
    line-height: 20px;
  }
  .gr-bar-rank {
    color: #348CE9;
    opacity: 0.75;
    padding-left: 6px;
  }
  .gr-status-list {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 4px;
    align-items: center;
  }
  .gr-status-pill {
    display: inline-block;
    font-size: 11px;
    font-weight: 700;
    line-height: 1;
    padding: 3px 6px;
    border-radius: 10px;
    color: #fff;
    background-color: #607D8B;
  }
  .gr-status-pill--wtp {
    background-color: #F25D07;
  }
  .gr-status-pill--own {
    background-color: #348CE9;
  }
  .gr-status-pill--wish {
    background-color: #7B61FF;
  }
  .gr-status-pill--pre {
    background-color: #0F9D58;
  }
`;

const getStatusPillClass = (variant: string): string =>
  variant === 'wtp' ? 'gr-status-pill gr-status-pill--wtp'
    : variant === 'own' ? 'gr-status-pill gr-status-pill--own'
      : variant === 'wish' ? 'gr-status-pill gr-status-pill--wish'
        : variant === 'pre' ? 'gr-status-pill gr-status-pill--pre'
          : 'gr-status-pill';

const CLEAR_ICON_PATH = "M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z";
const VISIBILITY_OFF_ICON_PATH = "M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7M2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2m4.31-.78 3.15 3.15.02-.16c0-1.66-1.34-3-3-3z";

const RowActionIcon = ({ mode }: { mode: 'hide' | 'remove' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
    <path d={mode === 'remove' ? CLEAR_ICON_PATH : VISIBILITY_OFF_ICON_PATH} />
  </svg>
);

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

const RowCell = styled.div`
  align-self: center;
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
          <div className="gr-bar" style={{ width: (Math.min(value, idealValue) * (100 / maxValue)), opacity: (value / maxValue) }} />
          <div className="gr-bar" style={{ width: (Math.abs(idealValue - value) * (100 / maxValue)), opacity: (value / maxValue), backgroundColor: idealValue < value ? "#f00" : "#aaa" }} />
        </>
      }
      {!idealValue &&
        <div className="gr-bar" style={{ width: (value * (100 / maxValue)), opacity: (value / maxValue) }} />
      }
      <div className="gr-bar-text">{value.toFixed(2)}{rank > 0 && <span className="gr-bar-rank">#{rank}</span>}</div>
    </>

  const bar = (value: number, maxValue: number, rank: number, idealValue?: number | false) => {
    const cls = displayMode === "horizontal" ? "gr-bar-box-h" : "gr-bar-box-v";
    return value === 0 ? <div className={cls} /> : (
      <div className={cls}>
        {innerBar(value, maxValue, rank, idealValue)}
      </div>
    );
  };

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
        <div className="gr-bar" style={{ opacity: minOpacity, width: Math.min(min, idealValue) * scale }} />
        <div className="gr-bar" style={{ opacity: minOpacity, width: Math.max(min - idealValue, 0) * scale, backgroundColor: "#f00" }} />
        <div className="gr-bar" style={{ opacity: maxOpacity, width: Math.max(Math.min(idealValue, effectiveMax, timeBarMax) - min, 0) * scale }} />
        <div className="gr-bar" style={{ opacity: maxOpacity, width: Math.max(Math.min(effectiveMax, timeBarMax) - Math.max(min, idealValue), 0) * scale, backgroundColor: "#f00" }} />
        <div className="gr-bar" style={{ opacity: maxOpacity, width: Math.max((hasIdealValue ? idealValue : 0) - Math.min(effectiveMax, timeBarMax), 0) * scale, backgroundColor: "#aaa" }} />
        {effectiveMax > timeBarMax && <div className="gr-bar-plus" style={{ borderLeftColor: hasIdealValue && idealValue < effectiveMax ? "#f00" : undefined }} />}
        <div className="gr-bar-text">
          {min}
          {max > 0 && min !== max && (
            <> - {max}</>
          )}
        </div>
      </>);
  }

  const timeBar = (min: number, max: number) => (
    <div className={displayMode === "horizontal" ? "gr-bar-box-h" : "gr-bar-box-v"}>
      {innerTimeBar(min, max, scoreIdealTime && idealTime)}
    </div>
  );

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
      return <div className={displayMode === "horizontal" ? "gr-bar-box-h" : "gr-bar-box-v"} />;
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
      <div className="gr-status-list">
        {badges.map(badge => (
          <span key={badge.key} className={getStatusPillClass(badge.key)}>
            {usernames.length > 1 ? `${badge.shortLabel} (${badge.users.length})` : badge.shortLabel}
          </span>
        ))}
      </div>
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
    <div key={`${slugify(label)}-${id ?? 0}`} className="gr-cell-v">
      <div className="gr-label-v">{label}</div>
      {component}
    </div>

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
    <div key={`game-horizontal-${g.gameId}`} className="gr-row-h">
      <div className="gr-name-cell-h">
        <a
          className="gr-name-link-h"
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
          <div className="gr-thumb-box">
            <img className="gr-thumb" src={g.imageUrl} alt="" loading="lazy" decoding="async" />
          </div>
          <div className="gr-game-name" title={g.name}>{g.name}</div>
        </a>
        {onHideGame && (
          <div className="gr-row-actions">
            <button
              type="button"
              className="gr-row-action-btn"
              aria-label={gameActionMode === 'remove' ? `Remove ${g.name}` : `Hide ${g.name}`}
              title={gameActionMode === 'remove' ? "Remove from list" : "Hide from list"}
              onClick={() => onHideGame(g.gameId)}
            >
              <RowActionIcon mode={gameActionMode} />
            </button>
          </div>
        )}
      </div>

      {showGameId && <div className="gr-cell-h">{toggleGameId(g.gameId)}</div>}
      {showThreadSequence && <div className="gr-cell-h">{g.threadSequence ? g.threadSequence : ""}</div>}
      {showGeekListSequence && <div className="gr-cell-h">{g.geekListSequence ? g.geekListSequence : ""}</div>}
      {showGrIndex && (
        <div
          className="gr-cell-h"
          {...(getGrIndexBreakdown
            ? getInteractiveCellProps('gr-index', g, `GR Index breakdown for ${g.name}`)
            : {})}
        >
          {bar(g.grIndex ?? 0, 10, g.grIndexRank ?? 0)}
        </div>
      )}
      {showUserRating && (showIndividualUserRatings || usernames.length < 2 ?
        usernames.map(u => <div key={`userRating-${g.gameId}-${u}`} className="gr-cell-h">{userRatingBar(u, g)}</div>) :
        <div className="gr-cell-h">{userRatingBar("", g)}</div>
      )}
      {showStatus && (
        <div
          className="gr-cell-h gr-cell-h--w120"
          {...(getGameStatusBadges(g, usernames).length > 0
            ? getInteractiveCellProps('status', g, `Collection status breakdown for ${g.name}`)
            : {})}
        >
          {statusBadgesCell(g)}
        </div>
      )}
      {showPlays && (
        <div
          className="gr-cell-h gr-cell-h--w90"
          {...(usernames.length > 1 && getGameTotalPlays(g, usernames) > 0
            ? getInteractiveCellProps('plays', g, `Plays breakdown for ${g.name}`)
            : {})}
        >
          {playsCell(g)}
        </div>
      )}
      {showPlayerRating && <div className="gr-cell-h">{bar(g.avgPlayerRating, 10, g.avgPlayerRatingRank)}</div>}
      {showGeekRating && <div className="gr-cell-h">{bar(g.geekRating, 10, g.geekRatingRank)}</div>}
      {showBggRank && <div className="gr-cell-h gr-cell-h--w110 gr-cell-h--right">{renderBggRankCell(g)}</div>}
      {showAge && <div className="gr-cell-h gr-cell-h--w85 gr-cell-h--right">{getEffectiveMinAge(g) > 0 ? `${getEffectiveMinAge(g)}+` : "—"}</div>}
      {showPlayerCount && playerCountArray.map(pc => <div key={`h-pc-${pc}`} className="gr-cell-h">{playerCountBar(pc, g)}</div>)}
      {showWeight && <div className="gr-cell-h">{bar(g.avgWeight, 5, g.avgWeightRank, scoreIdealWeight && idealWeight)}</div>}
      {showTime && <div className="gr-cell-h">{timeBar(g.minPlayTime, g.maxPlayTime)}</div>}
      {showYear && <div className="gr-cell-h">{g.yearPublished}</div>}
    </div>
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
      <GameRankerRowStyles />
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
          <div key={`game-vertical-${g.gameId}`} className="gr-row-v">
            <div className="gr-name-bar-v">
              <a
                className="gr-name-link-v"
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
                <div className="gr-thumb-box">
                  <img className="gr-thumb" src={g.imageUrl} alt="" loading="lazy" decoding="async" />
                </div>
                <div className="gr-game-name" title={g.name}>{g.name}</div>
              </a>
              {onHideGame && (
                <div className="gr-row-actions">
                  <button
                    type="button"
                    className="gr-row-action-btn gr-row-action-btn--v"
                    aria-label={gameActionMode === 'remove' ? `Remove ${g.name}` : `Hide ${g.name}`}
                    title={gameActionMode === 'remove' ? "Remove from list" : "Hide from list"}
                    onClick={() => onHideGame(g.gameId)}
                  >
                    <RowActionIcon mode={gameActionMode} />
                  </button>
                </div>
              )}
            </div>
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
          </div>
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
                              <span className={getStatusPillClass(badge.key)}>{badge.label}</span>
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
