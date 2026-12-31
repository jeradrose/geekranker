import React from "react";
import styled from "styled-components";
import Download from "@mui/icons-material/Download";
import Link from "@mui/icons-material/Link";
import SettingsIcon from "@mui/icons-material/Settings";
import { SelectedTab } from "../Utilities";
import grMeeple from "../images/gr-meeple.png";
import { EmptyState } from "./LoadingOverlay";

const Intro = styled.div`
  font-weight: 400;
  max-width: 700px;
  margin: 15px;
`;

const IntroHeader = styled.div`
  background-color: #348CE9;
  color: #fff;
  font-weight: 400;
  border-color: #348CE9;
  border-style: solid;
  border-width: 3px;
  border-radius: 17px 17px 0 0;
  padding: 15px 15px 0 15px;
`;

const IntroHeaderParagraph = styled.div`
  font-weight: bold;
`;

const IntroParagraph = styled.div`
  margin-bottom: 10px;
`;

const IntroEmphasis = styled.div`
  display: inline;
  font-weight: bold;
`;

const IntroContentBase = styled.div`
  background-color: #fcfcfc;
  border-color: #348CE9;
  border-style: solid;
  border-width: 3px;
  padding: 15px;
`;

const IntroContent = styled(IntroContentBase)`
  border-radius: 0 0 20px 20px;
`;

const IntroContentOnly = styled(IntroContentBase)`
  border-radius: 20px;
`;

const IntroList = styled.ul`

`;

const IntroListItem = styled.li`
  margin: 10px 15px 10px 0;
`;

const IntroTip = styled.div`
  padding-top: 4px;
  color: #348CE9;
`;

const IntroTipLink = styled(IntroTip)`
  cursor: pointer;
`;

interface IntroCardsProps {
  tab: SelectedTab;
  screenWidth: number;
  showTips: boolean;
  setShowTips: (show: boolean) => void;
  onCopyThingLinks: () => void;
}

function IntroCards({ tab, screenWidth, showTips, setShowTips, onCopyThingLinks }: IntroCardsProps) {
  const tipIconStyle: React.CSSProperties = {
    marginBottom: -6,
  };

  const inlineMeeple = <img src={grMeeple} alt="" height="15px" style={{ marginBottom: -1, marginRight: 2, marginLeft: 2 }} />;

  return (
    <EmptyState style={{ width: screenWidth }}>
      {tab === 'user' &&
        <Intro>
          <IntroHeader>
            <IntroHeaderParagraph>Welcome to Geek Ranker --</IntroHeaderParagraph>
            <IntroParagraph>A new way to view, filter, sort -- and rank! -- collections and lists of BGG board games.</IntroParagraph>
          </IntroHeader>
          <IntroContent>
            <IntroParagraph>This is the <IntroEmphasis>Username tab</IntroEmphasis>, where you can load games from your collection -- or any other user's collection.</IntroParagraph>
            <IntroList>
              <IntroListItem>
                Easily load games from <IntroEmphasis>your own collection</IntroEmphasis>.
                {showTips && <IntroTip>Just type your BGG username above and click "Load Games". You can sort by any column simply by clicking the column header.</IntroTip>}
              </IntroListItem>
              <IntroListItem>
                View your collection merged with <IntroEmphasis>other BGG users' collections</IntroEmphasis> -- see how your games stack against others that share your interests.
                {showTips && <IntroTip>Enter yours and others' BGG usernames (separated by space, or anything really) and click "Load Games".</IntroTip>}
              </IntroListItem>
              <IntroListItem>
                <IntroEmphasis>Rank your games using the Geek Ranker Index</IntroEmphasis> ({inlineMeeple}GR Index) that combines many stats into one score.
                {showTips && <IntroTip>After loading your games, click the <SettingsIcon style={tipIconStyle} />Settings button to toggle columns, and play around with different filters and scoring options.</IntroTip>}
              </IntroListItem>
              <IntroListItem>
                Use the {inlineMeeple}GR Index to <IntroEmphasis>rank your wishlist</IntroEmphasis> and figure out which games are best in different scenarios (e.g. 2 player, mid-light weight, 30 minutes), to help narrow down the next game to add to your collection.
                {showTips && <IntroTip>Under <SettingsIcon style={tipIconStyle} />Settings, toggle "Wishlisted Games" and try different scenarios to find the best fit for the games you have your eye on.</IntroTip>}
              </IntroListItem>
              <IntroListItem>
                <IntroEmphasis>Share your list</IntroEmphasis> with others on BGG or social media.
                {showTips && <IntroTip>Click the <Link style={tipIconStyle} />Link button to copy the URL, then simply paste it to any platform to share with others.</IntroTip>}
              </IntroListItem>
              <IntroListItem>
                <IntroTipLink onClick={() => setShowTips(!showTips)}><IntroEmphasis>Click here to toggle tips for each of the above!</IntroEmphasis></IntroTipLink>
              </IntroListItem>
            </IntroList>
          </IntroContent>
        </Intro>
      }
      {tab === 'thread' &&
        <Intro>
          <IntroContentOnly>
            <IntroParagraph>This is the <IntroEmphasis>Thread tab</IntroEmphasis>, a great place to compare games mentioned in a BGG thread.</IntroParagraph>
            <IntroList>
              <IntroListItem>
                <IntroEmphasis>Load all games mentioned in a thread</IntroEmphasis>, as long as they are linked in the thread (sorry, games mentioned by name without a link won't be loaded).
                {showTips && <IntroTip>Enter the thread ID above -- or just copy and paste the URL of the thread -- and click "Load Games".</IntroTip>}
              </IntroListItem>
              <IntroListItem>
                A great way to <IntroEmphasis>compare games in a Recommendations thread</IntroEmphasis>. Especially if someone has provided specific criteria, such as player count, weight, time.
                {showTips && <IntroTip>After you've loaded games, click the <SettingsIcon style={tipIconStyle} />Settings button, and tweak any of the various settings. The {inlineMeeple}GR Index will calculate the best games based on the scoring settings entered.</IntroTip>}
              </IntroListItem>
              <IntroListItem>
                <IntroEmphasis>Share a link in a recommendations thread!</IntroEmphasis> BGG users can click the BGG link, and instantly see all the games and the various stats to see which games fit their playstyle the best.
                {showTips && <IntroTip>After tweaking the settings for the recommendation, click the <Link style={tipIconStyle} />Link button to copy the URL, then paste it into the BGG thread.</IntroTip>}
              </IntroListItem>
              <IntroListItem>
                <IntroEmphasis>Also great for looking for recommendations.</IntroEmphasis> Just figure out what type of game you're looking for, by player count, weight, and time, and share the link when you start a recommendation thread.
                {showTips && <IntroTip>After tweaking the settings for what you're looking for, click the <Link style={tipIconStyle} />Link button to copy the URL, then paste it into the BGG thread.</IntroTip>}
              </IntroListItem>
              <IntroListItem>
                <IntroTipLink onClick={() => setShowTips(!showTips)}><IntroEmphasis>Click here to toggle tips for each of the above!</IntroEmphasis></IntroTipLink>
              </IntroListItem>
            </IntroList>
          </IntroContentOnly>
        </Intro>
      }
      {tab === 'geeklist' &&
        <Intro>
          <IntroContentOnly>
            <IntroParagraph>This is the <IntroEmphasis>GeekList tab</IntroEmphasis>, where you can finally view all games in a GeekList alongside data like ratings, weight, and player count recommendations.</IntroParagraph>
            <IntroList>
              <IntroListItem>
                <IntroEmphasis>Load all games from a GeekList</IntroEmphasis> just by knowing the ID or URL.
                {showTips && <IntroTip>Enter the GeekList ID above -- or just copy and paste the URL of the GeekList -- and click "Load Games".</IntroTip>}
              </IntroListItem>
              <IntroListItem>
                A great way to <IntroEmphasis>compare games in a GeekList</IntroEmphasis>. Some GeekLists are even tailored to certain playstyles, so you can now see exactly how they score across the various scoring criteria.
                {showTips && <IntroTip>After you've loaded games, click the <SettingsIcon style={tipIconStyle} />Settings button, and tweak any of the various settings. The {inlineMeeple}GR Index will calculate the best games based on the scoring settings entered.</IntroTip>}
              </IntroListItem>
              <IntroListItem>
                <IntroEmphasis>Provide the GR link when creating a GeekList</IntroEmphasis> to give viewers a great way to view and score the games on your GeekList.
                {showTips && <IntroTip>Use the <SettingsIcon style={tipIconStyle} />Settings to enable any specific stats, filters, or scoring criteria you want to highlight in your GeekList, then click the <pre onClick={onCopyThingLinks} style={{ color: '#348CE9', cursor: 'pointer' }} >[thing]</pre> button which will copy Thing links into the clipboard. Then just paste these into your GeekList or BGG post to link directly to each game.</IntroTip>}
              </IntroListItem>
              <IntroListItem>
                <IntroTipLink onClick={() => setShowTips(!showTips)}><IntroEmphasis>Click here to toggle tips for each of the above!</IntroEmphasis></IntroTipLink>
              </IntroListItem>
            </IntroList>
          </IntroContentOnly>
        </Intro>
      }
      {tab === 'game' &&
        <Intro>
          <IntroContentOnly>
            <IntroParagraph>This is the <IntroEmphasis>Game tab</IntroEmphasis>, where you can search for any BGG game by name or enter its ID.</IntroParagraph>
            <IntroList>
              <IntroListItem>
                <IntroEmphasis>Load any game</IntroEmphasis>, it doesn't have to be in your collection or a list.
                {showTips && <IntroTip>Start typing a game name for instant rank-sorted search (with live BGG fallback for new releases &amp; expansions), or enter a Game ID above.</IntroTip>}
              </IntroListItem>
              <IntroListItem>
                <IntroEmphasis>Quick-load the BGG Top 25, 50, or 100</IntroEmphasis> ranked games in one click.
                {showTips && <IntroTip>Use the BGG Top 25 / 50 / 100 buttons above to compare and filter BGG's highest-ranked games without building a list manually.</IntroTip>}
              </IntroListItem>
              <IntroListItem>
                Useful if you're looking at a <IntroEmphasis>list of game IDs or BGG links</IntroEmphasis> (e.g. from a spreadsheet or forum post), and want to compare them on Geek Ranker.
                {showTips && <IntroTip>Paste BGG game URLs, [thing] tags, or a list of IDs into the box above -- Geek Ranker will load them into your list automatically.</IntroTip>}
              </IntroListItem>
              <IntroListItem>
                <IntroEmphasis>Rank games using the {inlineMeeple}GR Index</IntroEmphasis>, just like you can with any other list.
                {showTips && <IntroTip>After loading your games, click the <SettingsIcon style={tipIconStyle} />Settings button to toggle columns, and play around with different filters and scoring options.</IntroTip>}
              </IntroListItem>
              <IntroListItem>
                <IntroTipLink onClick={() => setShowTips(!showTips)}><IntroEmphasis>Click here to toggle tips for each of the above!</IntroEmphasis></IntroTipLink>
              </IntroListItem>
            </IntroList>
          </IntroContentOnly>
        </Intro>
      }
      {tab === 'advanced' &&
        <Intro>
          <IntroContentOnly>
            <IntroParagraph>This is the <IntroEmphasis>Advanced tab</IntroEmphasis>: basically everything you can do on Geek Ranker can be done here</IntroParagraph>
            <IntroParagraph><IntroEmphasis>Warning:</IntroEmphasis> this tab may be a bit overwhelming for new members -- play around with the other tabs until you get more familiar with how Geek Ranker works before exploring the Advanced tab.</IntroParagraph>
            <IntroList>
              <IntroListItem>
                <IntroEmphasis>Combine multiple lists</IntroEmphasis> to see games from many lists merged into one big Geek Ranker list.
                {showTips && <IntroTip>Enter any combination of username(s), a thread, a GeekList, and/or any game IDs, then click "Load Games". Warning: Geek Ranker has to load data from BGG, so be aware that loading too many games at once may take a while and/or cause other issues.</IntroTip>}
              </IntroListItem>
              <IntroListItem>
                <IntroEmphasis>Experiment with the many settings</IntroEmphasis> that are all unlocked on the advanced tab.
                {showTips && <IntroTip>Click the <SettingsIcon style={tipIconStyle} />Settings button and you'll see all of the columns you can enable, and the various filters and scoring criteria you can use.</IntroTip>}
              </IntroListItem>
              <IntroListItem>
                Use Geek Ranker to look for games and <IntroEmphasis>share them in recommendation threads</IntroEmphasis>.
                {showTips && <IntroTip>Click the <SettingsIcon style={tipIconStyle} />Settings button to make sure the "Game ID" column is visible. Use the toggle on the Game ID column to select any games you'd like to share. Then click the <Link style={tipIconStyle} />Link button to copy the URL, then paste it into the BGG thread.</IntroTip>}
              </IntroListItem>
              <IntroListItem>
                <IntroEmphasis>Download a CSV of your Geek Ranker list!</IntroEmphasis>
                {showTips && <IntroTip>Click the <Download style={tipIconStyle} />Download button to download all games in the current Geek Ranker list. Great for playing with all the different bits of data, or even sharing with friends (e.g. import it as a Google Sheets doc).</IntroTip>}
              </IntroListItem>
              <IntroListItem>
                <IntroEmphasis>Having trouble?</IntroEmphasis> Try clearing the cache.
                {showTips && <IntroTip>If you run into any issues, the first thing to try is clearing the cache. Click the <SettingsIcon style={tipIconStyle} />Settings button from the Advanced tab (this is not available on the other tabs), and scroll all the way to the bottom of the list, and click the <IntroEmphasis>"Clear Cache" button</IntroEmphasis>. Cache is used to make Geek Ranker super speedy, but if it gets out of sorts, you may experience issues. Clearing it should get you going again.</IntroTip>}
              </IntroListItem>
              <IntroListItem>
                <IntroTipLink onClick={() => setShowTips(!showTips)}><IntroEmphasis>Click here to toggle tips for each of the above!</IntroEmphasis></IntroTipLink>
              </IntroListItem>
            </IntroList>
          </IntroContentOnly>
        </Intro>
      }
    </EmptyState>
  );
}

export default IntroCards;
