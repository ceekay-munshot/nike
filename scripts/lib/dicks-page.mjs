// Reads one Dick's page. One page holds every colour of one shoe model.
//  - only "InStock" counts as buyable online; back-order and in-store-only are kept apart;
//  - the page gives stock for the first 150 size lines only: the rest is "stock not shown", never sold out;
//  - a colour is ours only when the picture names of the open colour carry our exact style code, or when the store's own
//    style number is ours on one single colour of the page (approved by the owner). One number on many colours proves nothing.
import { SIZES } from './sizes.mjs';

const attr = (list, name) => (list || []).find((a) => a.name === name)?.value ?? null;
const plain = (s) => String(s).replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '').toLowerCase();
const flat = (code) => code.replace('-', '').toUpperCase();
const usSize = (label) => { const m = String(label ?? '').match(/^M?(\d+(?:\.\d)?)/); return m ? String(Number(m[1])) : null; };
const block = (html, id) => { const m = html.match(new RegExp(`id="${id}"[^>]*>([\\s\\S]*?)</script>`)); try { return m ? JSON.parse(m[1]) : null; } catch { return null; } };

export function readDicksPage(html) {
  const state = block(html, 'dcsg-ngx-pdp-server-state');
  const product = Object.entries(state || {}).find(([k]) => k.startsWith('product-url'))?.[1]?.productsData?.[0];
  const stock = new Map((block(html, 'pdp-json-ld')?.hasVariant || []).map((v) => [String(v.sku), String(v.offers?.availability || '').split('/').pop()]));
  if (!product?.skus?.length) return { status: 'error', reason: 'The page opened, but the product data was not in it.' };

  const colours = new Map();
  for (const s of product.skus) {
    const name = attr(s.definingAttributes, 'Color');
    if (!name) continue;
    const c = colours.get(name) || colours.set(name, { name, styleNumbers: new Set(), prices: new Set(), originals: new Set(), inCart: false, sizes: [] }).get(name);
    const style = attr(s.descriptiveAttributes, 'PMMSStyleNumber');
    if (style) c.styleNumbers.add(style.toUpperCase());
    if (s.prices?.offerPrice > 0) c.prices.add(s.prices.offerPrice);
    if (s.prices?.listPrice > 0) c.originals.add(s.prices.listPrice);
    if (s.prices?.mapPriceIndicator) c.inCart = true;
    c.sizes.push({ size: usSize(attr(s.definingAttributes, 'Shoe Size')), price: s.prices?.offerPrice > 0 ? s.prices.offerPrice : null, stock: stock.get(String(s.partNumber)) || 'NotShown' });
  }
  const list = [...colours.values()].map((c) => {
    const n = (word) => c.sizes.filter((s) => s.stock === word).length;
    const onlinePrices = c.sizes.filter((s) => s.stock === 'InStock' && s.price).map((s) => s.price);
    const price = onlinePrices.length ? Math.min(...onlinePrices) : c.prices.size ? Math.min(...c.prices) : null;
    return { name: c.name, price, original: c.originals.size === 1 ? [...c.originals][0] : null, inStock: n('InStock'), backOrder: n('BackOrder'), storeOnly: n('InStoreOnly'), notShown: n('NotShown'), styleNumbers: [...c.styleNumbers], priceInCart: c.inCart, sizes: c.sizes };
  });

  // The open colour: its photo set is loaded, and its photos are named {style code}_{colour}_...
  const sets = Object.keys(state).filter((k) => k.startsWith('media-set-')).map((k) => plain(k.replace(/^media-set-[^-]+-/, '').replace(/-GolfGalaxy\/?$/, '')));
  const open = list.filter((c) => sets.includes(plain(c.name)));
  const codes = [...new Set([...html.matchAll(/is\/image\/GolfGalaxy\/([A-Z0-9-]{5,11})_[A-Za-z]/g)].map((m) => m[1].toUpperCase()).filter((c) => /\d{3}/.test(c) && c !== product.style?.partNumber))];
  return { status: 'ok', colours: list, openColour: open.length === 1 ? open[0].name : null, pictureCode: codes.length === 1 ? codes[0] : null };
}

/**
 * Our shoe on the page: when picture names carry our exact code and lead to one clear colour, else when the store's own style
 * number is ours on exactly one colour. `never` lists codes that stay "not confirmed" by style number, with the reason.
 */
export function confirmShoe(page, shoe, never = {}) {
  if (page.status !== 'ok') return null;
  const code = flat(shoe.code);
  const byNumber = page.colours.filter((c) => c.styleNumbers.includes(code));
  const styleNumberColour = byNumber.length === 1 ? byNumber[0].name : null;
  const colour = page.pictureCode && flat(page.pictureCode) === code ? page.colours.find((c) => c.name === page.openColour) : null;
  if (colour && styleNumberColour && styleNumberColour !== colour.name) return { code: shoe.code, confirmed: false, styleNumberColour, reason: 'The picture and the style number point to different colours.' };
  if (colour) return { code: shoe.code, confirmed: true, matchedBy: 'photo name', styleNumberColour, ...shelf(colour, shoe) };
  if (!styleNumberColour) return { code: shoe.code, confirmed: false, styleNumberColour };
  if (never[shoe.code]) return { code: shoe.code, confirmed: false, styleNumberColour, reason: never[shoe.code] };
  // the open colour's own picture carries another code: then the two do not agree and we do not guess
  if (page.pictureCode && page.openColour === styleNumberColour) return { code: shoe.code, confirmed: false, styleNumberColour, reason: 'The picture of this colour carries another style code.' };
  return { code: shoe.code, confirmed: true, matchedBy: 'style number', styleNumberColour, ...shelf(byNumber[0], shoe) };
}

export function shelf(colour, shoe) {
  const at = new Map();
  for (const s of colour.sizes) if (SIZES.includes(s.size)) at.set(s.size, s);
  const of = (word) => SIZES.filter((z) => at.get(z)?.stock === word);
  const sizesIn = of('InStock');
  const notShown = of('NotShown');
  const price = sizesIn.length ? Math.min(...sizesIn.map((z) => at.get(z).price).filter(Boolean)) : null;
  return {
    colour: colour.name,
    status: sizesIn.length ? 'in_stock' : notShown.length ? 'stock_not_shown' : 'sold_out',
    price: Number.isFinite(price) ? price : null,
    discount: Number.isFinite(price) && price !== null ? Math.round(((shoe.originalPrice - price) / shoe.originalPrice) * 10000) / 10000 : null,
    sizes: SIZES.map((z) => ({ InStock: '1', NotShown: '?' }[at.get(z)?.stock] || (at.has(z) ? '0' : '-'))).join(''),
    backOrder: of('BackOrder'), storeOnly: of('InStoreOnly'), priceInCart: colour.priceInCart || undefined,
  };
}

/** Counts for one family. A colour counts as available only with at least one size "InStock". */
export function countDicks(colours) {
  const available = colours.filter((c) => c.inStock > 0);
  const known = available.filter((c) => c.price !== null && c.original !== null);
  return {
    listed: colours.length, available: available.length,
    onSale: known.filter((c) => (c.original - c.price) / c.original >= 0.01).length,
    saleUnknown: available.length - known.length,
    backOrderOnly: colours.filter((c) => !c.inStock && c.backOrder > 0).length,
    storeOnly: colours.filter((c) => !c.inStock && !c.backOrder && c.storeOnly > 0).length,
    stockNotShown: colours.filter((c) => !c.inStock && !c.backOrder && !c.storeOnly && c.notShown > 0).length,
  };
}

const pageId = (url) => String(url || '').split('?')[0].split('/').filter(Boolean).at(-1)?.toLowerCase() || '';
/**
 * The "Top Seller" badges on a list page. Dick's gives the badge to a whole shoe page with all its colours, not to one colour.
 * `pages` are our own family pages: only a badge on one of them counts as ours. A position is saved only when the page itself
 * says that it is sorted by Top Sellers.
 */
export function readTopSellers(html, pages) {
  const state = block(html, 'dcsg-ngx-plp-server-state');
  const list = Object.entries(state || {}).find(([k]) => k.startsWith('PRODUCT_LIST_API_RESPONSE'))?.[1];
  if (!list?.productVOs?.length) return { status: 'error', reason: 'The page opened, but the list of shoes was not in it.' };
  const sorts = [...(html.match(/<select[^>]*>(?:(?!<\/select>)[\s\S])*?Top Sellers[\s\S]*?<\/select>/i)?.[0] || '').matchAll(/<option([^>]*)>\s*([^<]+?)\s*<\/option>/g)];
  const sortedBy = sorts.find((m) => /\bselected\b/.test(m[1]))?.[2] || null;
  const byTopSellers = /^top sellers$/i.test(sortedBy || '');
  const badges = list.productVOs.map((p, i) => ({ p, i })).filter(({ p }) => p.badge === 'TopSeller').map(({ p, i }) => ({
    family: pages.find((x) => pageId(x.url) === pageId(p.dsgSeoUrl || p.assetSeoUrl))?.family ?? null, name: p.name, page: pageId(p.dsgSeoUrl || p.assetSeoUrl), ...(byTopSellers && { position: i + 1 }),
  }));
  return { status: 'ok', sortedBy, shown: list.productVOs.length, total: list.totalCount ?? null, badges };
}
