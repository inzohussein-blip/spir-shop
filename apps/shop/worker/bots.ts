/**
 * Who may call /api. Real browsers and the app send a normal browser User-Agent;
 * scripts, scrapers and unknown bots are refused before any database work.
 * Known search and AI crawlers never need /api (robots.txt keeps them out of it).
 */
const AUTOMATION = /bot|crawl|spider|scrap|slurp|python|curl|wget|httpclient|okhttp|java\/|go-http|axios|node-fetch|undici|headless|phantom|selenium|puppeteer|playwright/i

export function isAutomated(ua: string | null): boolean {
  if (!ua || ua.length < 20) return true
  if (AUTOMATION.test(ua)) return true
  return !/mozilla\/5\.0/i.test(ua)
}
