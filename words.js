// Fills in the on-screen words from a product link or name. It never claims a price or quality.
const SHOPS = [['myntra', 'Myntra'], ['myntr.', 'Myntra'], ['meesho', 'Meesho'], ['amazon', 'Amazon'], ['amzn', 'Amazon'], ['flipkart', 'Flipkart'], ['fkrt', 'Flipkart'], ['ajio', 'AJIO'], ['nykaa', 'Nykaa']];
const SKIP = new Set(['women', 'womens', "women's", 'with', 'for', 'and', '&', 'the', 'of']);
const TYPES = /\b(kurtas?|kurtis?|sarees?|dress(es)?|shirts?|tops?|t-?shirts?|tees?|trousers?|pants?|jeans|palazzos?|skirts?|sweaters?|sweatshirts?|hoodies?|jackets?|coats?|cardigans?|co-?ords?|lehengas?|dupattas?|suits?|leggings?|shrugs?|jumpsuits?|gowns?|heels|flats|sandals?|shoes|bags?|handbags?|earrings?|jewell?ery)\b/i;
export const pickOne = list => list[Math.floor(Math.random() * list.length)];

export function season(month) { return month >= 10 || month <= 1 ? 'Winter' : month <= 5 ? 'Summer' : month <= 8 ? 'Monsoon' : 'Festive'; }

export function readProduct(text) {
  const found = (text || '').match(/https?:\/\/[^\s<>"']+/), url = found ? found[0].replace(/[).,]+$/, '') : '';
  let shop = '', name = '';
  if (url) try {
    const u = new URL(url); shop = SHOPS.find(([k]) => u.hostname.toLowerCase().includes(k))?.[1] ?? '';
    const named = u.pathname.split('/').map(p => { try { return decodeURIComponent(p); } catch { return p; } }).filter(p => (p.match(/-/g) || []).length >= 2 && /[a-z]/i.test(p));
    name = named.sort((a, b) => b.length - a.length)[0]?.replaceAll('-', ' ') ?? '';
  } catch {}
  else { name = (text || '').trim(); shop = SHOPS.find(([k]) => name.toLowerCase().includes(k))?.[1] ?? ''; if (shop) name = name.replace(new RegExp(shop, 'i'), '').trim(); }
  const words = name.split(/\s+/).filter(w => w && !SKIP.has(w.toLowerCase())).map(w => w[0].toUpperCase() + w.slice(1));
  let short = words.slice(0, 3);
  if (words.length > 3) { const at = words.findLastIndex(w => TYPES.test(w)); short = at >= 0 ? words.slice(Math.max(0, at - 1), at + 1) : words.slice(-2); }
  return {shop, name: short.join(' ')};
}

export function writeWords(text, kind, month = new Date().getMonth()) {
  const {shop, name} = readProduct(text), when = season(month);
  const main = name || pickOne([`${when} wardrobe`, `${when} finds`, `${when} outfits`]);
  const tops = shop ? [shop, `${shop} find`] : ['Pretty', 'Current fave', 'New in'];
  const ends = kind === 'mirror' ? ['outfit check', 'to wear now', 'yes or no?', 'styled by me', 'save this look'] : ['to shop', 'which one?', 'save for later', 'my picks', `for ${when.toLowerCase()}`];
  return {top: pickOne(tops), main, small: pickOne(ends.filter(e => !main.toLowerCase().includes(e.replace('for ', ''))))};
}
