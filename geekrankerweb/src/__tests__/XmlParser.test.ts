import { describe, expect, it } from 'vitest';
import { parseXmlToJson } from '../xmlParser';

describe('parseXmlToJson (TECH-06B)', () => {
  it('parses an empty root element to an empty string', () => {
    expect(parseXmlToJson('<items></items>')).toEqual({ items: '' });
    expect(parseXmlToJson('<items>   \n  </items>')).toEqual({ items: '' });
  });

  it('parses attributes-only elements with $ map', () => {
    expect(parseXmlToJson('<items totalitems="0" />')).toEqual({
      items: { $: { totalitems: '0' } },
    });
  });

  it('groups repeated nested child elements into arrays matching xml2js shape', () => {
    const xml = `
      <items>
        <item id="174430" type="boardgame">
          <name type="primary" value="Gloomhaven" />
          <name type="alternate" value="GH" />
          <thumbnail>https://example.com/gh.jpg</thumbnail>
        </item>
        <item id="224517" type="boardgame">
          <name type="primary" value="Brass: Birmingham" />
        </item>
      </items>
    `;

    expect(parseXmlToJson(xml)).toEqual({
      items: {
        item: [
          {
            $: { id: '174430', type: 'boardgame' },
            name: [
              { $: { type: 'primary', value: 'Gloomhaven' } },
              { $: { type: 'alternate', value: 'GH' } },
            ],
            thumbnail: ['https://example.com/gh.jpg'],
          },
          {
            $: { id: '224517', type: 'boardgame' },
            name: [{ $: { type: 'primary', value: 'Brass: Birmingham' } }],
          },
        ],
      },
    });
  });

  it('preserves leaf text arrays for thread/geeklist/collection fields', () => {
    const xml = `
      <thread id="1">
        <subject>Best &amp; Brightest</subject>
        <articles>
          <article><body>Check "Gloomhaven" &amp; &quot;Brass&quot;</body></article>
        </articles>
      </thread>
    `;

    expect(parseXmlToJson(xml)).toEqual({
      thread: {
        $: { id: '1' },
        subject: ['Best & Brightest'],
        articles: [
          {
            article: [
              {
                body: ['Check "Gloomhaven" & "Brass"'],
              },
            ],
          },
        ],
      },
    });
  });

  it('stores text content in _ when combined with attributes', () => {
    expect(parseXmlToJson('<root><entry code="ok">Hello</entry></root>')).toEqual({
      root: {
        entry: [{ $: { code: 'ok' }, _: 'Hello' }],
      },
    });
  });

  it('throws on malformed XML', () => {
    expect(() => parseXmlToJson('<items><unclosed></items>')).toThrow('Failed to parse BGG XML response');
  });
});
