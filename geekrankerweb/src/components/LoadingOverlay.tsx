import styled, { keyframes } from "styled-components";
import { Button } from "@mui/material";
import { ApiState } from "../Utilities";
import grMeeple from "../images/gr-meeple.png";

export const EmptyState = styled.div`
  display: inline-flex;
  flex-direction: column;
  box-sizing: border-box;
  position: sticky;
  left: 0;
  justify-content: center;
  align-items: center;
  margin: -5px;
`;

const LoadingState = styled.div`
  display: inline-flex;
  flex-direction: column;
  box-sizing: border-box;
  position: sticky;
  left: 0;
  align-items: center;
  width: 300px;
  min-height: 100px;

  border-radius: 20px;
  background-color: #fcfcfc;
  border-color: #348CE9;
  border-style: solid;
  border-width: 3px;
  padding: 15px;
  margin: 15px;
`;

const GameProgress = styled.div<{ $hasProgress?: boolean }>`
  display: inline-flex;
  align-items: center;
  justify-content: ${props => props.$hasProgress ? 'flex-start' : 'center'};
  width: 250px;
`;

const GameProgressLoaderAnimation = keyframes`
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
`;

const GameProgressLoaderContainer = styled.div`
  position: relative;
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  margin: 10px;
`;

const GameProgressMeeple = styled.div`
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
`;

const GameProgressLoader = styled.div`
  position: absolute;
  top: 0;
  left: 0;
  box-sizing: border-box;
  border: 3px solid #eee;
  border-top: 3px solid #348CE9;
  border-radius: 50%;
  width: 32px;
  height: 32px;
  animation: ${GameProgressLoaderAnimation} 1s linear infinite;
`;

const GameProgressBar = styled.div`
  height: 20px;
  background-color: #F25D07;
  transition: width 0.25s;
`;

const GameProgressScore = styled.div`
  padding-right: 7px;
  padding-left: 2px;
`;

const GameProgressRank = styled.div`
  color: #348CE9;
`;

const LoadingSubtext = styled.div`
  font-size: 12px;
  color: #666;
  text-align: center;
  margin-top: 2px;
`;

const ErrorState = styled.div`
  color: #F25D07;
  display: inline-flex;
  flex-direction: column;
  box-sizing: border-box;
  position: sticky;
  left: 0;
  align-items: center;
  max-width: 500px;

  border-radius: 20px;
  background-color: #fcfcfc;
  border-color: #348CE9;
  border-style: solid;
  border-width: 3px;
  padding: 15px;
  margin: 15px;
`;

interface LoadingOverlayProps {
  apiState: ApiState;
  screenWidth: number;
  onCancel?: () => void;
}

function LoadingOverlay({ apiState, screenWidth, onCancel }: LoadingOverlayProps) {
  const hasProgress = (apiState.maxItem || 0) > 1;

  return (
    <>
      {apiState.isTooManyRetries &&
        <EmptyState style={{ width: screenWidth }}>
          <ErrorState>
            The BGG API responded with "too many requests". Please wait a minute or two and try again.
          </ErrorState>
        </EmptyState>
      }
      {apiState.errorMessage &&
        <EmptyState style={{ width: screenWidth }}>
          <ErrorState>
            {apiState.errorMessage}
          </ErrorState>
        </EmptyState>
      }
      {apiState.currentlyLoading &&
        <EmptyState style={{ width: screenWidth }}>
          <LoadingState>
            Loading {apiState.currentlyLoading === "geeklist" ? "GeekList" : apiState.currentlyLoading}...
            <GameProgress $hasProgress={hasProgress}>
              <GameProgressLoaderContainer>
                <GameProgressLoader />
                <GameProgressMeeple>
                  <img src={grMeeple} style={{ height: 16 }} />
                </GameProgressMeeple>
              </GameProgressLoaderContainer>
              {hasProgress &&
                <>
                  <GameProgressBar style={{ width: (((apiState.currentItem || 0) / (apiState.maxItem || 1)) * 140) }} />
                  <GameProgressScore>{(((apiState.currentItem || 0) / (apiState.maxItem || 1)) * 10).toFixed(2)}</GameProgressScore>
                  <GameProgressRank>#{(apiState.maxItem || 1) - (apiState.currentItem || 0)}</GameProgressRank>
                </>
              }
            </GameProgress>
            {apiState.isRequestPending ? (
              <LoadingSubtext>
                Queued at BGG — waiting for response{apiState.retryAttempt && apiState.maxRetries ? ` (attempt ${apiState.retryAttempt}/${apiState.maxRetries})` : ''}...
              </LoadingSubtext>
            ) : apiState.currentlyLoading === "games" && hasProgress ? (
              <LoadingSubtext>
                Batch {(apiState.currentItem || 0) + 1} of {apiState.maxItem}
              </LoadingSubtext>
            ) : null}
            {onCancel && (
              <Button size="small" onClick={onCancel} sx={{ mt: 0.5, textTransform: 'none' }}>
                Cancel
              </Button>
            )}
          </LoadingState>
        </EmptyState>
      }
    </>
  );
}

export default LoadingOverlay;
