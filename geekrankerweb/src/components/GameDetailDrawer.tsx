import React, { useEffect, useState } from "react";
import styled from "styled-components";
import Close from "@mui/icons-material/Close";
import Clear from "@mui/icons-material/Clear";
import OpenInNew from "@mui/icons-material/OpenInNew";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import { Button, Drawer, IconButton } from "@mui/material";
import { Game } from "../models";
import { getBggGameUrl } from "../Utilities";
import { ScoringOptions, getGrIndexBreakdown } from "../domain/scoring";
import { getGamePlaysByUser, getGameStatusBadges, getGameTotalPlays } from "../domain/status";
import { useMobileDrawerHeight } from "./useMobileDrawerHeight";

const DrawerContainer = styled.div`
  width: 340px;
  max-width: 100vw;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  font-weight: 400;
`;

const DrawerHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  background-color: #348CE9;
  color: #fff;
  padding: 10px 12px 10px 15px;
  font-weight: 700;
`;

const SectionHeader = styled.div`
  background-color: #f0f4f8;
  color: #1f3b5c;
  font-size: 13px;
  font-weight: 700;
  padding: 6px 15px;
  border-top: 1px solid #e0e6ed;
  border-bottom: 1px solid #e0e6ed;
`;

const SectionBody = styled.div`
  padding: 12px 15px;
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const OverviewRow = styled.div`
  display: flex;
  gap: 12px;
  align-items: flex-start;
`;

const Thumbnail = styled.img`
  width: 64px;
  height: 64px;
  object-fit: contain;
  flex-shrink: 0;
  background: #f5f5f5;
  border-radius: 6px;
`;

const MetaGrid = styled.div`
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 3px 10px;
  font-size: 13px;
`;

const MetaLabel = styled.span`
  color: #666;
  font-weight: 600;
`;

const StatusPill = styled.span<{ $variant: string }>`
  display: inline-block;
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
  padding: 3px 7px;
  border-radius: 10px;
  color: #fff;
  background-color: ${props =>
    props.$variant === 'wtp' ? '#F25D07'
    : props.$variant === 'own' ? '#348CE9'
    : props.$variant === 'wish' ? '#7B61FF'
    : props.$variant === 'pre' ? '#0F9D58'
    : '#607D8B'};
`;

const FactorRow = styled.div`
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 13px;
`;

const FactorTop = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
`;

const BarTrack = styled.div`
  width: 100%;
  height: 8px;
  background-color: #ececec;
  border-radius: 4px;
  overflow: hidden;
`;

const BarFill = styled.div<{ $percent: number }>`
  height: 100%;
  width: ${props => Math.max(0, Math.min(100, props.$percent))}%;
  background-color: #F25D07;
  border-radius: 4px;
`;

const PollRow = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12px;
  padding-bottom: 6px;
  border-bottom: 1px solid #f0f0f0;

  &:last-child {
    border-bottom: none;
    padding-bottom: 0;
  }
`;

const PollLegend = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 11px;
  color: #555;
  padding-bottom: 2px;
`;

const LegendItem = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
`;

const LegendSwatch = styled.span<{ $color: string }>`
  width: 9px;
  height: 9px;
  border-radius: 2px;
  background-color: ${props => props.$color};
  display: inline-block;
`;

const StackedBarTrack = styled.div`
  display: flex;
  width: 100%;
  height: 10px;
  background-color: #ececec;
  border-radius: 5px;
  overflow: hidden;
  margin: 2px 0;
`;

const StackedBarSegment = styled.div<{ $percent: number; $color: string }>`
  height: 100%;
  width: ${props => Math.max(0, Math.min(100, props.$percent))}%;
  background-color: ${props => props.$color};
`;

const PollStatsGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 4px;
  color: #555;
`;

const ActionsRow = styled.div`
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
`;

const MetadataGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 5px;
`;

const MetadataGroupLabel = styled.span`
  font-size: 12px;
  font-weight: 700;
  color: #555;
`;

const ChipList = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
`;

const MetadataChip = styled.span`
  display: inline-block;
  font-size: 11px;
  line-height: 1.2;
  padding: 3px 8px;
  border-radius: 12px;
  background-color: #eef3f8;
  color: #1f3b5c;
  border: 1px solid #d7e2ee;
`;

const formatAgeLabel = (game: Game): string => {
  const community = game.communityMinAge && game.communityMinAge > 0 ? game.communityMinAge : undefined;
  const published = game.minAge && game.minAge > 0 ? game.minAge : undefined;
  if (community && published) {
    return community === published
      ? `${community}+ (Community & Publisher)`
      : `${community}+ (Community) / ${published}+ (Publisher)`;
  }
  if (community) return `${community}+ (Community)`;
  if (published) return `${published}+ (Publisher)`;
  return "Unknown";
};

const formatPlaytime = (min: number, max: number): string => {
  if (min <= 0 && max <= 0) return "Unknown";
  if (max <= 0 || min === max) return `${min > 0 ? min : max} min`;
  return `${min} - ${max} min`;
};

export interface GameDetailDrawerProps {
  game: Game | null;
  onClose: () => void;
  activeUsernames: string[];
  scoringOptions: ScoringOptions;
  onHideGame: (gameId: number) => void;
  gameActionMode?: 'hide' | 'remove';
}

function GameDetailDrawer({
  game,
  onClose,
  activeUsernames,
  scoringOptions,
  onHideGame,
  gameActionMode = 'hide',
}: GameDetailDrawerProps) {
  const factors = game ? getGrIndexBreakdown(game, scoringOptions) : [];
  const overallScore = factors.length
    ? factors.reduce((sum, f) => sum + f.score, 0) / factors.length
    : 0;
  const badges = game ? getGameStatusBadges(game, activeUsernames) : [];
  const totalPlays = game ? getGameTotalPlays(game, activeUsernames) : 0;
  const playsByUser = game ? getGamePlaysByUser(game, activeUsernames) : [];
  const sortedPolls = game
    ? [...game.playerCountStats].sort((a, b) => a.playerCount - b.playerCount)
    : [];
  const mobileDrawerHeight = useMobileDrawerHeight(Boolean(game));
  const [showAllPublishers, setShowAllPublishers] = useState(false);

  useEffect(() => {
    setShowAllPublishers(false);
  }, [game?.gameId]);

  const designers = game?.designers ?? [];
  const categories = game?.categories ?? [];
  const mechanics = game?.mechanics ?? [];
  const publishers = game?.publishers ?? [];
  const hasMetadata = Boolean(designers.length || categories.length || mechanics.length || publishers.length);
  const PUBLISHER_COLLAPSE_LIMIT = 8;
  const visiblePublishers = showAllPublishers ? publishers : publishers.slice(0, PUBLISHER_COLLAPSE_LIMIT);
  const hiddenPublisherCount = Math.max(0, publishers.length - PUBLISHER_COLLAPSE_LIMIT);

  return (
    <Drawer
      anchor="right"
      open={Boolean(game)}
      onClose={onClose}
      ModalProps={{ disableScrollLock: true }}
      PaperProps={{
        sx: {
          overscrollBehavior: 'contain',
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
          touchAction: 'pan-y',
          ...(mobileDrawerHeight
            ? { height: `${mobileDrawerHeight}px`, maxHeight: `${mobileDrawerHeight}px` }
            : { maxHeight: '100dvh' }),
        },
      }}
    >
      {game && (
        <DrawerContainer role="dialog" aria-label={`Details for ${game.name}`}>
          <DrawerHeader>
            <span style={{ lineHeight: 1.3, wordBreak: 'break-word' }}>
              {game.name}
            </span>
            <IconButton
              aria-label="Close game details"
              size="small"
              onClick={onClose}
              sx={{ color: '#fff', flexShrink: 0 }}
            >
              <Close fontSize="small" />
            </IconButton>
          </DrawerHeader>

          <SectionBody>
            <OverviewRow>
              {game.imageUrl && <Thumbnail src={game.imageUrl} alt={game.name} />}
              <MetaGrid>
                <MetaLabel>Type</MetaLabel>
                <span>{game.isExpansion ? "Expansion" : "Base Game"}</span>
                <MetaLabel>Year</MetaLabel>
                <span>{game.yearPublished > 0 ? game.yearPublished : "Unknown"}</span>
                <MetaLabel>Playtime</MetaLabel>
                <span>{formatPlaytime(game.minPlayTime, game.maxPlayTime)}</span>
                <MetaLabel>Weight</MetaLabel>
                <span>{game.avgWeight > 0 ? `${game.avgWeight.toFixed(2)} / 5` : "Unweighted"}</span>
                <MetaLabel>Avg Rating</MetaLabel>
                <span>{game.avgPlayerRating > 0 ? game.avgPlayerRating.toFixed(2) : "—"}</span>
                <MetaLabel>Geek Rating</MetaLabel>
                <span>{game.geekRating > 0 ? game.geekRating.toFixed(2) : "—"}</span>
                <MetaLabel>BGG Rank</MetaLabel>
                <span>
                  {game.bggRank && game.bggRank > 0
                    ? (game.bggRankSourceName ? `#${game.bggRank} (base game: ${game.bggRankSourceName})` : `#${game.bggRank}`)
                    : "Unranked"}
                </span>
                <MetaLabel>Age</MetaLabel>
                <span>{formatAgeLabel(game)}</span>
                {totalPlays > 0 && (
                  <>
                    <MetaLabel>Plays</MetaLabel>
                    <span>
                      {activeUsernames.length > 1 && playsByUser.length > 0
                        ? `${totalPlays} (${playsByUser.map(e => `${e.username}: ${e.plays}`).join(', ')})`
                        : totalPlays}
                    </span>
                  </>
                )}
              </MetaGrid>
            </OverviewRow>

            {badges.length > 0 && (
              activeUsernames.length > 1 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {badges.map(badge => (
                    <div key={badge.key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                      <StatusPill $variant={badge.key}>{badge.label}</StatusPill>
                      <span style={{ color: '#444', fontWeight: 600 }}>{badge.users.join(', ')}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {badges.map(badge => (
                    <StatusPill key={badge.key} $variant={badge.key}>
                      {badge.label}
                    </StatusPill>
                  ))}
                </div>
              )
            )}

            <ActionsRow>
              <Button
                variant="contained"
                size="small"
                href={getBggGameUrl(game.gameId)}
                target="_blank"
                rel="noopener noreferrer"
                endIcon={<OpenInNew fontSize="small" />}
              >
                Open on BGG
              </Button>
              <Button
                variant="outlined"
                size="small"
                startIcon={gameActionMode === 'remove' ? <Clear fontSize="small" /> : <VisibilityOff fontSize="small" />}
                onClick={() => onHideGame(game.gameId)}
              >
                {gameActionMode === 'remove' ? "Remove from list" : "Hide from list"}
              </Button>
            </ActionsRow>
          </SectionBody>

          <SectionHeader>
            GR Index Breakdown — {overallScore.toFixed(2)}
          </SectionHeader>
          <SectionBody>
            {factors.length === 0 ? (
              <span style={{ fontSize: 13, color: '#666' }}>
                No GR Index scoring factors are currently enabled.
              </span>
            ) : (
              factors.map(factor => (
                <FactorRow key={factor.key}>
                  <FactorTop>
                    <span>
                      <strong>{factor.label}</strong>{" "}
                      <span style={{ color: '#666', fontSize: 12 }}>({factor.rawValue})</span>
                    </span>
                    <strong style={{ color: '#F25D07' }}>{factor.score.toFixed(2)}</strong>
                  </FactorTop>
                  <BarTrack>
                    <BarFill $percent={factor.score * 10} />
                  </BarTrack>
                </FactorRow>
              ))
            )}
          </SectionBody>

          <SectionHeader>Player Count Poll Breakdown</SectionHeader>
          <SectionBody>
            {sortedPolls.length === 0 ? (
              <span style={{ fontSize: 13, color: '#666' }}>
                No player-count poll data available.
              </span>
            ) : (
              <>
                <PollLegend>
                  <LegendItem><LegendSwatch $color="#F25D07" />Best</LegendItem>
                  <LegendItem><LegendSwatch $color="#348CE9" />Rec</LegendItem>
                  <LegendItem><LegendSwatch $color="#ccc" />Not Rec</LegendItem>
                </PollLegend>
                {sortedPolls.map(poll => (
                  <PollRow key={poll.playerCount}>
                    <FactorTop>
                      <strong>{poll.playerCount}p</strong>
                      <span style={{ color: '#F25D07', fontWeight: 700 }}>
                        Score: {poll.score.toFixed(2)}
                      </span>
                    </FactorTop>
                    <StackedBarTrack aria-label={`${poll.playerCount}p vote distribution`}>
                      <StackedBarSegment $percent={poll.bestPercent * 100} $color="#F25D07" />
                      <StackedBarSegment $percent={poll.recommendedPercent * 100} $color="#348CE9" />
                      <StackedBarSegment $percent={poll.notRecommendedPercent * 100} $color="#ccc" />
                    </StackedBarTrack>
                    <PollStatsGrid>
                      <span style={{ textAlign: 'left' }}>
                        Best {Math.round(poll.bestPercent * 100)}% ({poll.bestVotes})
                      </span>
                      <span style={{ textAlign: 'center' }}>
                        Rec {Math.round(poll.recommendedPercent * 100)}% ({poll.recommendedVotes})
                      </span>
                      <span style={{ textAlign: 'right' }}>
                        Not {Math.round(poll.notRecommendedPercent * 100)}% ({poll.notRecommendedVotes})
                      </span>
                    </PollStatsGrid>
                  </PollRow>
                ))}
              </>
            )}
          </SectionBody>

          {hasMetadata && (
            <>
              <SectionHeader>Metadata</SectionHeader>
              <SectionBody>
                {designers.length > 0 && (
                  <MetadataGroup>
                    <MetadataGroupLabel>Designers</MetadataGroupLabel>
                    <ChipList>
                      {designers.map(d => <MetadataChip key={`des-${d}`}>{d}</MetadataChip>)}
                    </ChipList>
                  </MetadataGroup>
                )}
                {categories.length > 0 && (
                  <MetadataGroup>
                    <MetadataGroupLabel>Categories</MetadataGroupLabel>
                    <ChipList>
                      {categories.map(c => <MetadataChip key={`cat-${c}`}>{c}</MetadataChip>)}
                    </ChipList>
                  </MetadataGroup>
                )}
                {mechanics.length > 0 && (
                  <MetadataGroup>
                    <MetadataGroupLabel>Mechanics</MetadataGroupLabel>
                    <ChipList>
                      {mechanics.map(m => <MetadataChip key={`mech-${m}`}>{m}</MetadataChip>)}
                    </ChipList>
                  </MetadataGroup>
                )}
                {publishers.length > 0 && (
                  <MetadataGroup>
                    <MetadataGroupLabel>Publishers</MetadataGroupLabel>
                    <ChipList>
                      {visiblePublishers.map(p => <MetadataChip key={`pub-${p}`}>{p}</MetadataChip>)}
                      {hiddenPublisherCount > 0 && (
                        <Button
                          size="small"
                          variant="text"
                          onClick={() => setShowAllPublishers(prev => !prev)}
                          sx={{ fontSize: 11, minWidth: 'auto', p: '2px 6px', textTransform: 'none' }}
                        >
                          {showAllPublishers ? "Show less" : `+${hiddenPublisherCount} more`}
                        </Button>
                      )}
                    </ChipList>
                  </MetadataGroup>
                )}
              </SectionBody>
            </>
          )}
        </DrawerContainer>
      )}
    </Drawer>
  );
}

export default React.memo(GameDetailDrawer, (prev, next) => !prev.game && !next.game);
