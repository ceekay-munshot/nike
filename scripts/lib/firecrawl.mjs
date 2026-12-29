// One page through Firecrawl v2: raw HTML, basic proxy only. No stealth, no second try.
const LOOKS_REFUSED = /access denied|captcha|are you (a )?(human|robot)|pardon our interruption/i;

export async function scrapePage(url, { key, fetchImpl = fetch }) {
  try {
    const res = await fetchImpl('https://api.firecrawl.dev/v2/scrape', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ url, formats: ['rawHtml'], proxy: 'basic', maxAge: 0, timeout: 60000 }),
      signal: AbortSignal.timeout(90000),
    });
    const json = await res.json().catch(() => ({}));
    const credits = json.data?.metadata?.creditsUsed ?? 1;
    const code = json.data?.metadata?.statusCode ?? res.status;
    const html = json.data?.rawHtml || '';
    if (code === 404 || code === 410) return { kind: 'not_found', credits, reason: 'The store says this page does not exist.' };
    if (!json.success || code >= 400) return { kind: 'refused', credits, reason: `The page could not be opened (code ${code}).` };
    if (html.length < 5000 || LOOKS_REFUSED.test(html.slice(0, 20000))) return { kind: 'refused', credits, reason: 'The store showed an empty or "prove you are human" page.' };
    return { kind: 'ok', credits, html };
  } catch (e) {
    return { kind: 'refused', credits: 1, reason: `No answer (${e.name === 'TimeoutError' ? 'too slow' : 'connection problem'}).` };
  }
}
