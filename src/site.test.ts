import home from '../index.html?raw';
import guide from '../public/guide/index.html?raw';
import sitemap from '../public/sitemap.xml?raw';
import { expect, it } from 'vitest';
import { analyzeShef } from './analyze';

const parse = (source: string, mime: DOMParserSupportedType = 'text/html') => new DOMParser().parseFromString(source, mime);
const pages = [parse(home), parse(guide)];

it('lists both crawlable pages in the sitemap using their canonical Pages URLs', () => {
  const locations = Array.from(parse(sitemap, 'application/xml').querySelectorAll('loc'), el => el.textContent);
  expect(locations).toEqual(['https://cosine-software.github.io/shef/', 'https://cosine-software.github.io/shef/guide/']);
  pages.forEach((doc, i) => {
    expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(locations[i]);
    expect(doc.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe(locations[i]);
    expect(doc.querySelector('meta[name="description"]')?.getAttribute('content')).toBeTruthy();
    expect(doc.querySelector('main h1')).not.toBeNull();
    const links = Array.from(doc.querySelectorAll('main a[href]'), a => new URL(a.getAttribute('href')!, locations[i]!).href);
    expect(links).toContain(locations[1 - i]);
  });
});

it('decodes the published field guide examples as described', () => {
  const examples = Array.from(pages[1]!.querySelectorAll('pre code'), el => {
    const { findings, readings } = analyzeShef(el.textContent!, new Date('2026-10-20T12:00:00Z'));
    expect(findings).toEqual([]);
    return readings.map(r => [r.station, r.code, r.time, r.value]);
  });
  expect(examples).toEqual([
    [['DLRT2', 'HG', '12:00', '2.41'], ['DLRT2', 'HI', '12:00', '1']],
    [['GUNI2', 'HG', '08:00', '1.9'], ['GUNI2', 'PP', '08:00', '.20'], ['RVRI2', 'PP', '08:00', 'Missing']],
    [['KIDW1', 'HG', '03:00', '17.2'], ['KIDW1', 'HG', '04:00', '17.4'], ['KIDW1', 'HG', '05:00', '17.6']],
  ]);
});
