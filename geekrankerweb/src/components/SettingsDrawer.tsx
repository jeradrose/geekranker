import React from "react";
import styled from "styled-components";
import Cached from "@mui/icons-material/Cached";
import Close from "@mui/icons-material/Close";
import {
  Autocomplete,
  Button,
  Chip,
  Drawer,
  FormControl,
  FormControlLabel,
  IconButton,
  InputLabel,
  MenuItem,
  Radio,
  RadioGroup,
  Select,
  Slider,
  Switch,
  TextField,
} from "@mui/material";
import {
  DisplayMode,
  ListMatchMode,
  MetadataMatchMode,
  SelectedTab,
  StatusMatchMode,
  SortOptions,
  getIsMobileView,
  getSortLabel,
  sanitizeDecimalInput,
  sanitizeIntegerInput,
  sortOptions,
} from "../Utilities";
import { GameIdFilter, MetadataFacetOption } from "../domain/filtering";
import { useMobileDrawerHeight } from "./useMobileDrawerHeight";

const Settings = styled.div`
  max-width: 270px;
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  user-select: none;
`;

const SettingsTopBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  background-color: #1f6fc7;
  color: #fff;
  font-weight: bold;
  padding: 8px 10px 8px 15px;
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

const RangeRow = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 4px;
`;

const RangeDash = styled.span`
  color: #777;
  font-size: 14px;
  flex-shrink: 0;
`;

const PlayerCountChipGrid = styled.div<{ $dimmed?: boolean }>`
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px;
  margin: 4px 0 10px 30px;
  opacity: ${props => props.$dimmed ? 0.5 : 1};
`;

const PlayerCountChip = styled.button<{ $active: boolean; $variant: 'column' | 'score' }>`
  border: 1px solid ${props => props.$active ? (props.$variant === 'score' ? '#F25D07' : '#348CE9') : '#ccc'};
  background-color: ${props => props.$active ? (props.$variant === 'score' ? '#F25D07' : '#348CE9') : '#fff'};
  color: ${props => props.$active ? '#fff' : '#555'};
  border-radius: 12px;
  padding: 4px 0;
  font-family: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 0.15s, border-color 0.15s, color 0.15s;

  &:hover {
    border-color: ${props => props.$variant === 'score' ? '#F25D07' : '#348CE9'};
  }
`;

const PLAYER_COUNT_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

const toggle = (
  value: boolean,
  setter: (value: React.SetStateAction<boolean>) => void,
  label: string,
  disabled?: boolean,
) => (
  <FormControlLabel
    style={{ userSelect: 'none', font: 'inherit' }}
    control={
      <Switch
        checked={Boolean(value)}
        disabled={disabled}
        onChange={() => setter(!value)}
      />
    }
    label={label}
  />
);

export interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  tab: SelectedTab;
  displayMode: DisplayMode;
  screenWidth: number;
  activeUsernames: string[];
  sort: string;
  setSort: (value: string) => void;
  showGameId: boolean;
  setShowGameId: React.Dispatch<React.SetStateAction<boolean>>;
  showThreadSequence: boolean;
  setShowThreadSequence: React.Dispatch<React.SetStateAction<boolean>>;
  showGeekListSequence: boolean;
  setShowGeekListSequence: React.Dispatch<React.SetStateAction<boolean>>;
  showGrIndex: boolean;
  setShowGrIndex: React.Dispatch<React.SetStateAction<boolean>>;
  showUserRating: boolean;
  setShowUserRating: React.Dispatch<React.SetStateAction<boolean>>;
  showPlayerRating: boolean;
  setShowPlayerRating: React.Dispatch<React.SetStateAction<boolean>>;
  showGeekRating: boolean;
  setShowGeekRating: React.Dispatch<React.SetStateAction<boolean>>;
  showBggRank?: boolean;
  setShowBggRank?: React.Dispatch<React.SetStateAction<boolean>>;
  showAge?: boolean;
  setShowAge?: React.Dispatch<React.SetStateAction<boolean>>;
  showPlayerCount: boolean;
  setShowPlayerCount: React.Dispatch<React.SetStateAction<boolean>>;
  playerCounts: number[];
  onTogglePlayerCount: (count: number) => void;
  scoredPlayerCounts: number[];
  onToggleScoredPlayerCount: (count: number) => void;
  showWeight: boolean;
  setShowWeight: React.Dispatch<React.SetStateAction<boolean>>;
  showTime: boolean;
  setShowTime: React.Dispatch<React.SetStateAction<boolean>>;
  showYear: boolean;
  setShowYear: React.Dispatch<React.SetStateAction<boolean>>;
  showIndividualUserRatings: boolean;
  setShowIndividualUserRatings: React.Dispatch<React.SetStateAction<boolean>>;
  showStatus?: boolean;
  setShowStatus?: React.Dispatch<React.SetStateAction<boolean>>;
  showPlays?: boolean;
  setShowPlays?: React.Dispatch<React.SetStateAction<boolean>>;
  includeOwned: boolean;
  setIncludeOwned: React.Dispatch<React.SetStateAction<boolean>>;
  includeWishlisted: boolean;
  setIncludeWishlisted: React.Dispatch<React.SetStateAction<boolean>>;
  includeRated: boolean;
  setIncludeRated: React.Dispatch<React.SetStateAction<boolean>>;
  includeWantToPlay?: boolean;
  setIncludeWantToPlay?: React.Dispatch<React.SetStateAction<boolean>>;
  includeWantToBuy?: boolean;
  setIncludeWantToBuy?: React.Dispatch<React.SetStateAction<boolean>>;
  includeWantInTrade?: boolean;
  setIncludeWantInTrade?: React.Dispatch<React.SetStateAction<boolean>>;
  includeForTrade?: boolean;
  setIncludeForTrade?: React.Dispatch<React.SetStateAction<boolean>>;
  includePreordered?: boolean;
  setIncludePreordered?: React.Dispatch<React.SetStateAction<boolean>>;
  includePrevOwned?: boolean;
  setIncludePrevOwned?: React.Dispatch<React.SetStateAction<boolean>>;
  listMatchMode?: ListMatchMode;
  onListMatchModeChange?: (mode: ListMatchMode) => void;
  statusMatchMode?: StatusMatchMode;
  onStatusMatchModeChange?: (mode: StatusMatchMode) => void;
  includeBase: boolean;
  setIncludeBase: React.Dispatch<React.SetStateAction<boolean>>;
  includeExpansion: boolean;
  setIncludeExpansion: React.Dispatch<React.SetStateAction<boolean>>;
  gameIdFilter: GameIdFilter;
  handleGameIdFilterChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  scoreUserRating: boolean;
  setScoreUserRating: React.Dispatch<React.SetStateAction<boolean>>;
  scorePlayerRating: boolean;
  setScorePlayerRating: React.Dispatch<React.SetStateAction<boolean>>;
  scoreGeekRating: boolean;
  setScoreGeekRating: React.Dispatch<React.SetStateAction<boolean>>;
  scorePlayerCount: boolean;
  setScorePlayerCount: React.Dispatch<React.SetStateAction<boolean>>;
  scoreIdealWeight: boolean;
  setScoreIdealWeight: React.Dispatch<React.SetStateAction<boolean>>;
  idealWeight: number;
  setIdealWeight: React.Dispatch<React.SetStateAction<number>>;
  scoreIdealTime: boolean;
  setScoreIdealTime: React.Dispatch<React.SetStateAction<boolean>>;
  idealTime: number;
  setIdealTime: React.Dispatch<React.SetStateAction<number>>;
  scoreIdealYear: boolean;
  setScoreIdealYear: React.Dispatch<React.SetStateAction<boolean>>;
  idealYear: number;
  setIdealYear: React.Dispatch<React.SetStateAction<number>>;
  idealYearDefault: number;
  singleColumnView: boolean;
  setSingleColumnView: React.Dispatch<React.SetStateAction<boolean>>;
  handleSliderChange: (event: Event, callback: () => void) => void;
  onClearCache: () => void;
  showAllSettings?: boolean;
  setShowAllSettings?: React.Dispatch<React.SetStateAction<boolean>>;
  minWeightInput?: string;
  setMinWeightInput?: (value: string) => void;
  maxWeightInput?: string;
  setMaxWeightInput?: (value: string) => void;
  minTimeInput?: string;
  setMinTimeInput?: (value: string) => void;
  maxTimeInput?: string;
  setMaxTimeInput?: (value: string) => void;
  minYearInput?: string;
  setMinYearInput?: (value: string) => void;
  maxYearInput?: string;
  setMaxYearInput?: (value: string) => void;
  maxAgeInput?: string;
  setMaxAgeInput?: (value: string) => void;
  onClearRangeFilters?: () => void;
  categoryFacets?: MetadataFacetOption[];
  selectedCategories?: string[];
  setSelectedCategories?: (values: string[]) => void;
  categoryMatchMode?: MetadataMatchMode;
  setCategoryMatchMode?: (mode: MetadataMatchMode) => void;
  mechanicFacets?: MetadataFacetOption[];
  selectedMechanics?: string[];
  setSelectedMechanics?: (values: string[]) => void;
  mechanicMatchMode?: MetadataMatchMode;
  setMechanicMatchMode?: (mode: MetadataMatchMode) => void;
  designerFacets?: MetadataFacetOption[];
  selectedDesigners?: string[];
  setSelectedDesigners?: (values: string[]) => void;
  designerMatchMode?: MetadataMatchMode;
  setDesignerMatchMode?: (mode: MetadataMatchMode) => void;
  publisherFacets?: MetadataFacetOption[];
  selectedPublishers?: string[];
  setSelectedPublishers?: (values: string[]) => void;
  publisherMatchMode?: MetadataMatchMode;
  setPublisherMatchMode?: (mode: MetadataMatchMode) => void;
  onClearMetadataFilters?: () => void;
}

function SettingsDrawer({
  open,
  onClose,
  tab,
  displayMode,
  screenWidth,
  activeUsernames,
  sort,
  setSort,
  showGameId,
  setShowGameId,
  showThreadSequence,
  setShowThreadSequence,
  showGeekListSequence,
  setShowGeekListSequence,
  showGrIndex,
  setShowGrIndex,
  showUserRating,
  setShowUserRating,
  showPlayerRating,
  setShowPlayerRating,
  showGeekRating,
  setShowGeekRating,
  showBggRank = false,
  setShowBggRank,
  showAge = false,
  setShowAge,
  showPlayerCount,
  setShowPlayerCount,
  playerCounts,
  onTogglePlayerCount,
  scoredPlayerCounts,
  onToggleScoredPlayerCount,
  showWeight,
  setShowWeight,
  showTime,
  setShowTime,
  showYear,
  setShowYear,
  showIndividualUserRatings,
  setShowIndividualUserRatings,
  showStatus = false,
  setShowStatus,
  showPlays = false,
  setShowPlays,
  includeOwned,
  setIncludeOwned,
  includeWishlisted,
  setIncludeWishlisted,
  includeRated,
  setIncludeRated,
  includeWantToPlay = false,
  setIncludeWantToPlay,
  includeWantToBuy = false,
  setIncludeWantToBuy,
  includeWantInTrade = false,
  setIncludeWantInTrade,
  includeForTrade = false,
  setIncludeForTrade,
  includePreordered = false,
  setIncludePreordered,
  includePrevOwned = false,
  setIncludePrevOwned,
  listMatchMode = "any",
  onListMatchModeChange,
  statusMatchMode = "any",
  onStatusMatchModeChange,
  includeBase,
  setIncludeBase,
  includeExpansion,
  setIncludeExpansion,
  gameIdFilter,
  handleGameIdFilterChange,
  scoreUserRating,
  setScoreUserRating,
  scorePlayerRating,
  setScorePlayerRating,
  scoreGeekRating,
  setScoreGeekRating,
  scorePlayerCount,
  setScorePlayerCount,
  scoreIdealWeight,
  setScoreIdealWeight,
  idealWeight,
  setIdealWeight,
  scoreIdealTime,
  setScoreIdealTime,
  idealTime,
  setIdealTime,
  scoreIdealYear,
  setScoreIdealYear,
  idealYear,
  setIdealYear,
  idealYearDefault,
  singleColumnView,
  setSingleColumnView,
  handleSliderChange,
  onClearCache,
  showAllSettings = false,
  setShowAllSettings,
  minWeightInput = "",
  setMinWeightInput,
  maxWeightInput = "",
  setMaxWeightInput,
  minTimeInput = "",
  setMinTimeInput,
  maxTimeInput = "",
  setMaxTimeInput,
  minYearInput = "",
  setMinYearInput,
  maxYearInput = "",
  setMaxYearInput,
  maxAgeInput = "",
  setMaxAgeInput,
  onClearRangeFilters,
  categoryFacets = [],
  selectedCategories = [],
  setSelectedCategories,
  categoryMatchMode = "any",
  setCategoryMatchMode,
  mechanicFacets = [],
  selectedMechanics = [],
  setSelectedMechanics,
  mechanicMatchMode = "any",
  setMechanicMatchMode,
  designerFacets = [],
  selectedDesigners = [],
  setSelectedDesigners,
  designerMatchMode = "any",
  setDesignerMatchMode,
  publisherFacets = [],
  selectedPublishers = [],
  setSelectedPublishers,
  publisherMatchMode = "any",
  setPublisherMatchMode,
  onClearMetadataFilters,
}: SettingsDrawerProps) {
  const isAdvancedSettings = tab === 'advanced' || Boolean(showAllSettings);
  const mobileDrawerHeight = useMobileDrawerHeight(open);
  const enabledStatusCount = [
    includeOwned,
    includeWantToPlay,
    includeWishlisted,
    includeRated,
    includeWantToBuy,
    includePreordered,
    includeForTrade,
    includeWantInTrade,
    includePrevOwned,
  ].filter(Boolean).length;
  const hasRangeFilterControls = Boolean(
    setMinWeightInput &&
    setMaxWeightInput &&
    setMinTimeInput &&
    setMaxTimeInput &&
    setMinYearInput &&
    setMaxYearInput
  );
  const hasAnyRangeInput = Boolean(
    minWeightInput.trim() ||
    maxWeightInput.trim() ||
    minTimeInput.trim() ||
    maxTimeInput.trim() ||
    minYearInput.trim() ||
    maxYearInput.trim() ||
    maxAgeInput.trim()
  );
  const hasAnyMetadataSelection = Boolean(
    selectedCategories.length ||
    selectedMechanics.length ||
    selectedDesigners.length ||
    selectedPublishers.length
  );

  const renderMetadataFilter = (
    id: string,
    name: string,
    label: string,
    facets: MetadataFacetOption[],
    selected: string[],
    setSelected: ((values: string[]) => void) | undefined,
    matchMode: MetadataMatchMode,
    setMatchMode: ((mode: MetadataMatchMode) => void) | undefined,
  ) => {
    if (!setSelected || (facets.length === 0 && selected.length === 0)) {
      return null;
    }
    const countMap = new Map(facets.map(f => [f.value, f.count]));
    const options = [...new Set([...facets.map(f => f.value), ...selected])];

    return (
      <div style={{ marginTop: 10 }}>
        <FilterLabel style={{ marginTop: 0 }}>{label}:</FilterLabel>
        <Autocomplete
          multiple
          disableCloseOnSelect
          size="small"
          options={options}
          value={selected}
          onChange={(_, newValues) => setSelected(newValues)}
          getOptionLabel={(option) => option}
          renderTags={() => null}
          renderOption={(props, option) => {
            const { key: _muiKey, ...restProps } = props as React.HTMLAttributes<HTMLLIElement> & { key?: React.Key };
            const count = countMap.get(option);
            return (
              <li
                key={option}
                {...restProps}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 8,
                  width: '100%',
                  fontSize: 13,
                }}
              >
                <span style={{ flex: '1 1 auto', minWidth: 0, lineHeight: 1.35 }}>{option}</span>
                {count !== undefined && (
                  <span style={{ color: '#777', flexShrink: 0, fontVariantNumeric: 'tabular-nums', lineHeight: 1.35 }}>
                    ({count})
                  </span>
                )}
              </li>
            );
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              id={id}
              name={name}
              placeholder={selected.length ? "Add another..." : `Select ${label.toLowerCase()}...`}
              sx={{ backgroundColor: '#fff' }}
              inputProps={{
                ...params.inputProps,
                'aria-label': label,
                style: { fontSize: 16 },
              }}
            />
          )}
        />
        {selected.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
            {selected.map(item => (
              <Chip
                key={item}
                label={item}
                size="small"
                onDelete={() => setSelected(selected.filter(x => x !== item))}
                sx={{ maxWidth: '100%' }}
              />
            ))}
          </div>
        )}
        {selected.length >= 2 && setMatchMode && (
          <RadioGroup
            row
            aria-label={`${label} match mode`}
            value={matchMode}
            onChange={(event) => setMatchMode(event.target.value as MetadataMatchMode)}
            sx={{ mt: 0.5 }}
          >
            <FormControlLabel
              value="any"
              control={<Radio size="small" />}
              label={<span style={{ fontSize: 12 }}>Match ANY (OR)</span>}
            />
            <FormControlLabel
              value="all"
              control={<Radio size="small" />}
              label={<span style={{ fontSize: 12 }}>Match ALL (AND)</span>}
            />
          </RadioGroup>
        )}
      </div>
    );
  };

  return (
    <Drawer
      anchor='right'
      open={open}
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
      <Settings>
        <SettingsTopBar>
          <span>Settings</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {tab !== 'advanced' && setShowAllSettings && (
              <FormControlLabel
                sx={{
                  m: 0,
                  color: '#fff',
                  '& .MuiFormControlLabel-label': { fontSize: 13, fontWeight: 600 },
                }}
                control={
                  <Switch
                    size="small"
                    checked={Boolean(showAllSettings)}
                    onChange={() => setShowAllSettings(!showAllSettings)}
                    inputProps={{ 'aria-label': 'Show all settings' }}
                    sx={{
                      '& .MuiSwitch-switchBase': { color: '#d8dde3' },
                      '& .MuiSwitch-track': { backgroundColor: 'rgba(0, 0, 0, 0.38)', opacity: 1 },
                      '& .MuiSwitch-switchBase.Mui-checked': { color: '#fff' },
                      '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': { backgroundColor: '#F25D07', opacity: 1 },
                    }}
                  />
                }
                label="All"
                labelPlacement="start"
              />
            )}
            <IconButton
              aria-label="Close settings"
              size="small"
              onClick={onClose}
              sx={{ color: '#fff' }}
            >
              <Close fontSize="small" />
            </IconButton>
          </div>
        </SettingsTopBar>
        <SettingsHeader>
          Columns
        </SettingsHeader>
        <SettingsContent>
          {(isAdvancedSettings || displayMode === 'vertical') && (() => {
            const dynamicPlayerOptions = playerCounts.map(pc => ({ value: `playercount-${pc}`, label: `${pc}-Player` }));
            const dynamicUserOptions = activeUsernames.map(u => ({ value: `user-${u}`, label: u.toUpperCase() }));
            const knownValues = new Set<string>([
              ...sortOptions,
              ...dynamicPlayerOptions.map(o => o.value),
              ...dynamicUserOptions.map(o => o.value),
            ]);
            return (
              <FormControl variant='standard' sx={{ mb: 2 }}>
                <InputLabel>Sort</InputLabel>
                <Select
                  value={sort}
                  onChange={event => setSort(event.target.value)}
                  size="small"
                  inputProps={{ id: 'settings-sort-input', 'aria-label': 'Sort' }}
                  MenuProps={{ disableScrollLock: true }}
                >
                  {sortOptions.map((sortOption: SortOptions) => (
                    <MenuItem key={`sort-select-${sortOption}`} value={sortOption}>
                      {getSortLabel(sortOption)}
                    </MenuItem>
                  ))}
                  {dynamicPlayerOptions.map(option => (
                    <MenuItem key={`sort-select-${option.value}`} value={option.value}>
                      {option.label}
                    </MenuItem>
                  ))}
                  {dynamicUserOptions.map(option => (
                    <MenuItem key={`sort-select-${option.value}`} value={option.value}>
                      {option.label}
                    </MenuItem>
                  ))}
                  {!knownValues.has(sort) && (
                    <MenuItem key={`sort-select-fallback-${sort}`} value={sort}>
                      {sort.startsWith('playercount-')
                        ? `${sort.slice('playercount-'.length)}-Player`
                        : sort.startsWith('user-')
                          ? sort.slice('user-'.length).toUpperCase()
                          : sort}
                    </MenuItem>
                  )}
                </Select>
              </FormControl>
            );
          })()}
          {isAdvancedSettings && <>
            {toggle(showGameId, setShowGameId, "Game ID")}
            {toggle(showThreadSequence, setShowThreadSequence, "Thread #")}
            {toggle(showGeekListSequence, setShowGeekListSequence, "GeekList #")}
            {toggle(showGrIndex, setShowGrIndex, "GR Index")}
          </>}
          {toggle(showUserRating, setShowUserRating, "User Rating")}
          {toggle(showPlayerRating, setShowPlayerRating, "Average Rating")}
          {toggle(showGeekRating, setShowGeekRating, "Geek Rating")}
          {setShowBggRank && toggle(showBggRank, setShowBggRank, "BGG Rank")}
          {setShowAge && toggle(showAge, setShowAge, "Age")}
          {toggle(showPlayerCount, setShowPlayerCount, `Player Count Rating(s)`)}
          <PlayerCountChipGrid role="group" aria-label="Visible player counts" $dimmed={!showPlayerCount}>
            {PLAYER_COUNT_OPTIONS.map(count => {
              const isSelected = playerCounts.includes(count);
              return (
                <PlayerCountChip
                  key={`col-pc-${count}`}
                  type="button"
                  $active={isSelected}
                  $variant="column"
                  aria-pressed={isSelected}
                  aria-label={`Column ${count} player`}
                  onClick={() => onTogglePlayerCount(count)}
                >
                  {count}p
                </PlayerCountChip>
              );
            })}
          </PlayerCountChipGrid>
          {toggle(showWeight, setShowWeight, "Weight")}
          {toggle(showTime, setShowTime, "Time")}
          {toggle(showYear, setShowYear, "Year Published")}
          {(isAdvancedSettings || tab === 'user') && toggle(showIndividualUserRatings, setShowIndividualUserRatings, "Individual Users Ratings", activeUsernames.length < 2)}
          {(isAdvancedSettings || tab === 'user') && setShowStatus && toggle(showStatus, setShowStatus, "Status")}
          {(isAdvancedSettings || tab === 'user') && setShowPlays && toggle(showPlays, setShowPlays, "Plays")}
        </SettingsContent>
        <SettingsHeader>
          Filters
        </SettingsHeader>
        <SettingsContent>
          {(isAdvancedSettings || tab === 'user') &&
            <>
              <FilterLabel>Status:</FilterLabel>
              {toggle(includeOwned, setIncludeOwned, "Owned")}
              {setIncludeWantToPlay && toggle(includeWantToPlay, setIncludeWantToPlay, "Want to Play")}
              {toggle(includeWishlisted, setIncludeWishlisted, "Wishlisted")}
              {toggle(includeRated, setIncludeRated, "Rated")}
              {setIncludeWantToBuy && toggle(includeWantToBuy, setIncludeWantToBuy, "Want to Buy")}
              {setIncludePreordered && toggle(includePreordered, setIncludePreordered, "Preordered")}
              {setIncludeForTrade && toggle(includeForTrade, setIncludeForTrade, "For Trade")}
              {setIncludeWantInTrade && toggle(includeWantInTrade, setIncludeWantInTrade, "Want in Trade")}
              {setIncludePrevOwned && toggle(includePrevOwned, setIncludePrevOwned, "Prev. Owned")}
              {enabledStatusCount >= 2 && onStatusMatchModeChange && (
                <>
                  <FilterLabel>Status Matching:</FilterLabel>
                  <RadioGroup
                    aria-label="Status matching"
                    value={statusMatchMode}
                    onChange={(event) => onStatusMatchModeChange(event.target.value as StatusMatchMode)}
                  >
                    <FormControlLabel value="any" control={<Radio />} label="Match ANY status (OR)" />
                    <FormControlLabel value="all" control={<Radio />} label="Match ALL statuses (AND)" />
                  </RadioGroup>
                </>
              )}
              {(isAdvancedSettings || (tab === 'user' && activeUsernames.length >= 2)) && onListMatchModeChange && (
                <>
                  <FilterLabel>User / List Matching:</FilterLabel>
                  <RadioGroup
                    value={listMatchMode}
                    onChange={(event) => onListMatchModeChange(event.target.value as ListMatchMode)}
                  >
                    <FormControlLabel value="any" control={<Radio />} label="Match ANY (Union)" />
                    <FormControlLabel value="all" control={<Radio />} label="Match ALL (Intersection)" />
                  </RadioGroup>
                </>
              )}
              {isAdvancedSettings &&
                <>
                  <FilterLabel>Type:</FilterLabel>
                  {toggle(includeBase, setIncludeBase, "Base Games")}
                  {toggle(includeExpansion, setIncludeExpansion, "Expansions")}
                </>
              }
              {(isAdvancedSettings &&
                <>
                  <FilterLabel>Filter Game IDs:</FilterLabel>
                  <RadioGroup value={gameIdFilter} onChange={handleGameIdFilterChange}>
                    <FormControlLabel value="all" control={<Radio />} label="All" />
                    <FormControlLabel value="only-selected" control={<Radio />} label="Only Selected" />
                    <FormControlLabel value="hide-selected" control={<Radio />} label="Hide Selected" />
                  </RadioGroup>
                </>
              )}
            </>
          }
          {hasRangeFilterControls && (
            <>
              <FilterLabel>Weight (1–5):</FilterLabel>
              <RangeRow>
                <TextField
                  id="min-weight"
                  name="minWeight"
                  size="small"
                  variant="outlined"
                  placeholder="Min"
                  value={minWeightInput}
                  onChange={event => setMinWeightInput!(sanitizeDecimalInput(event.target.value))}
                  sx={{ flex: 1, minWidth: 0, backgroundColor: '#fff' }}
                  inputProps={{
                    'aria-label': 'Min weight',
                    inputMode: 'decimal',
                    style: { fontSize: 16, padding: '6px 8px' },
                  }}
                />
                <RangeDash>–</RangeDash>
                <TextField
                  id="max-weight"
                  name="maxWeight"
                  size="small"
                  variant="outlined"
                  placeholder="Max"
                  value={maxWeightInput}
                  onChange={event => setMaxWeightInput!(sanitizeDecimalInput(event.target.value))}
                  sx={{ flex: 1, minWidth: 0, backgroundColor: '#fff' }}
                  inputProps={{
                    'aria-label': 'Max weight',
                    inputMode: 'decimal',
                    style: { fontSize: 16, padding: '6px 8px' },
                  }}
                />
              </RangeRow>
              <FilterLabel>Playtime (min):</FilterLabel>
              <RangeRow>
                <TextField
                  id="min-time"
                  name="minTime"
                  size="small"
                  variant="outlined"
                  placeholder="Min"
                  value={minTimeInput}
                  onChange={event => setMinTimeInput!(sanitizeIntegerInput(event.target.value))}
                  sx={{ flex: 1, minWidth: 0, backgroundColor: '#fff' }}
                  inputProps={{
                    'aria-label': 'Min playtime',
                    inputMode: 'numeric',
                    style: { fontSize: 16, padding: '6px 8px' },
                  }}
                />
                <RangeDash>–</RangeDash>
                <TextField
                  id="max-time"
                  name="maxTime"
                  size="small"
                  variant="outlined"
                  placeholder="Max"
                  value={maxTimeInput}
                  onChange={event => setMaxTimeInput!(sanitizeIntegerInput(event.target.value))}
                  sx={{ flex: 1, minWidth: 0, backgroundColor: '#fff' }}
                  inputProps={{
                    'aria-label': 'Max playtime',
                    inputMode: 'numeric',
                    style: { fontSize: 16, padding: '6px 8px' },
                  }}
                />
              </RangeRow>
              <FilterLabel>Year:</FilterLabel>
              <RangeRow>
                <TextField
                  id="min-year"
                  name="minYear"
                  size="small"
                  variant="outlined"
                  placeholder="Min"
                  value={minYearInput}
                  onChange={event => setMinYearInput!(sanitizeIntegerInput(event.target.value))}
                  sx={{ flex: 1, minWidth: 0, backgroundColor: '#fff' }}
                  inputProps={{
                    'aria-label': 'Min year',
                    inputMode: 'numeric',
                    style: { fontSize: 16, padding: '6px 8px' },
                  }}
                />
                <RangeDash>–</RangeDash>
                <TextField
                  id="max-year"
                  name="maxYear"
                  size="small"
                  variant="outlined"
                  placeholder="Max"
                  value={maxYearInput}
                  onChange={event => setMaxYearInput!(sanitizeIntegerInput(event.target.value))}
                  sx={{ flex: 1, minWidth: 0, backgroundColor: '#fff' }}
                  inputProps={{
                    'aria-label': 'Max year',
                    inputMode: 'numeric',
                    style: { fontSize: 16, padding: '6px 8px' },
                  }}
                />
              </RangeRow>
              {setMaxAgeInput && (
                <>
                  <FilterLabel>Max Age:</FilterLabel>
                  <RangeRow>
                    <TextField
                      id="max-age"
                      name="maxAge"
                      size="small"
                      variant="outlined"
                      placeholder="Max (e.g. 10)"
                      value={maxAgeInput}
                      onChange={event => setMaxAgeInput(sanitizeIntegerInput(event.target.value))}
                      sx={{ flex: 1, minWidth: 0, backgroundColor: '#fff' }}
                      inputProps={{
                        'aria-label': 'Max age',
                        inputMode: 'numeric',
                        style: { fontSize: 16, padding: '6px 8px' },
                      }}
                    />
                  </RangeRow>
                </>
              )}
              {hasAnyRangeInput && onClearRangeFilters && (
                <Button
                  size="small"
                  onClick={onClearRangeFilters}
                  sx={{ mt: 1, alignSelf: 'flex-start', textTransform: 'none' }}
                >
                  Clear range filters
                </Button>
              )}
            </>
          )}
          {renderMetadataFilter(
            "filter-categories",
            "filterCategories",
            "Categories",
            categoryFacets,
            selectedCategories,
            setSelectedCategories,
            categoryMatchMode,
            setCategoryMatchMode,
          )}
          {renderMetadataFilter(
            "filter-mechanics",
            "filterMechanics",
            "Mechanics",
            mechanicFacets,
            selectedMechanics,
            setSelectedMechanics,
            mechanicMatchMode,
            setMechanicMatchMode,
          )}
          {renderMetadataFilter(
            "filter-designers",
            "filterDesigners",
            "Designers",
            designerFacets,
            selectedDesigners,
            setSelectedDesigners,
            designerMatchMode,
            setDesignerMatchMode,
          )}
          {(isAdvancedSettings || selectedPublishers.length > 0) &&
            renderMetadataFilter(
              "filter-publishers",
              "filterPublishers",
              "Publishers",
              publisherFacets,
              selectedPublishers,
              setSelectedPublishers,
              publisherMatchMode,
              setPublisherMatchMode,
            )}
          {hasAnyMetadataSelection && onClearMetadataFilters && (
            <Button
              size="small"
              onClick={onClearMetadataFilters}
              sx={{ mt: 1, alignSelf: 'flex-start', textTransform: 'none' }}
            >
              Clear metadata filters
            </Button>
          )}
        </SettingsContent>
        <SettingsHeader>
          Scoring
        </SettingsHeader>
        <SettingsContent>
          {toggle(scoreUserRating, setScoreUserRating, "User Rating")}
          {toggle(scorePlayerRating, setScorePlayerRating, "Avg. Player Rating")}
          {toggle(scoreGeekRating, setScoreGeekRating, "Geek Rating")}
          {toggle(scorePlayerCount, setScorePlayerCount, "Player Count")}
          <PlayerCountChipGrid role="group" aria-label="Scored player counts" $dimmed={!scorePlayerCount}>
            {PLAYER_COUNT_OPTIONS.map(count => {
              const isScored = scorePlayerCount && scoredPlayerCounts.includes(count);
              return (
                <PlayerCountChip
                  key={`score-pc-${count}`}
                  type="button"
                  $active={isScored}
                  $variant="score"
                  aria-pressed={isScored}
                  aria-label={`Score ${count} player`}
                  onClick={() => onToggleScoredPlayerCount(count)}
                >
                  {count}p
                </PlayerCountChip>
              );
            })}
          </PlayerCountChipGrid>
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
              {toggle(singleColumnView, setSingleColumnView, "Single column view")}
            </SettingsContent>
          </>
        }
        {isAdvancedSettings &&
          <>
            <SettingsHeader>
              Cache
            </SettingsHeader>
            <SettingsContent>
              <SettingsRow style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 14 }}>Clearing cache can refresh out-of-date game & user data.</div>
              </SettingsRow>
              <SettingsRow>
                <Button onClick={onClearCache}><Cached sx={{ mr: 1 }} /> Clear Cache</Button>
              </SettingsRow>
            </SettingsContent>
          </>
        }
      </Settings>
    </Drawer>
  );
}

export default SettingsDrawer;
