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

const ICONS = {Winter: '❄️', Summer: '☀️', Monsoon: '🌧️', Festive: '✨'};
const tag = t => '#' + t.toLowerCase().replace(/[^\p{L}\p{M}\p{N}_]/gu, '');

/** Instagram allows 5 hashtags on a reel. */
export const MOST_TAGS = 5;
export const countTags = text => (String(text).match(/#[\p{L}\p{N}_]/gu) ?? []).length;
const SAME = {tee: 'tshirt', tees: 'tshirt', dresses: 'dress', kurtis: 'kurti', coord: 'coordset', coords: 'coordset', jewelry: 'jewellery', purse: 'bag'};
const PLURAL = new Set(['jeans', 'pants', 'trousers', 'heels', 'flats', 'sandals', 'shoes', 'leggings', 'earrings', 'dress']);
/** The plain word people search for: "Ribbed Sweaters" gives "sweater". */
export function itemType(text) {
  const all = [...String(text || '').matchAll(new RegExp(TYPES.source, 'gi'))], word = all.at(-1)?.[0].toLowerCase().replaceAll('-', '') ?? '';
  return SAME[word] ?? (PLURAL.has(word) ? word : word.replace(/s$/, ''));
}
/** The product decides first (a sweater is winter wear in July too), then the calendar. */
export function seasonOf(text, month) {
  const t = String(text || '').toLowerCase().replace(/[-_/]/g, ' ');
  if (/\b(winter|woollen|woolen|wool|fleece|thermal|sweaters?|sweatshirts?|hoodies?|jackets?|coats?|cardigans?)\b/.test(t)) return 'Winter';
  if (/\b(summer|linen|sleeveless|shorts)\b/.test(t)) return 'Summer';
  return season(month);
}

/** Caption, hashtags and YouTube text. Price is mentioned only when the creator ticks Budget find. */
export function writeCopy({product, kind, name, affiliate, budget = false, month = new Date().getMonth()}) {
  const read = readProduct(product), about = `${product || ''} ${name || ''}`, when = seasonOf(about, month), icon = ICONS[when], shop = read.shop, low = when.toLowerCase();
  const item = (read.name || name || `${when} outfit`).replace(/[<>]/g, '').trim(), find = shop ? `${shop} find` : 'New find';
  const type = itemType(read.name) || itemType(name), who = /\b(men|mens|men's)\b/i.test(about.replace(/[-_/]/g, ' ')) ? 'men' : 'women';
  const hook = pickOne(kind === 'mirror'
    ? [`POV: you found your next ${low} outfit ${icon}`, `Would you wear this? ${icon}`, `Outfit check: ${item} ${icon}`, `This ${find} deserved its own reel ${icon}`]
    : [`Which one are you picking? ${icon}`, `${find}s you should see ${icon}`, `Save this before you shop ${icon}`, `My ${low} picks are here ${icon}`]);
  const ask = pickOne(kind === 'mirror' ? ['Yes or no? Tell me below 👇', 'How would you style it? 👇', 'Rate this look out of 10 👇'] : ['Which one did you love the most? 👇', 'Pick your favourite below 👇', 'Which one should I style next? 👇']);
  const end = pickOne(['Save this for your next order 🔖', 'Send this to your shopping partner 💌', 'Save it for later 🔖']);
  const searched = [shop, type || 'outfit', `for ${who}`].filter(Boolean).join(' '), line = `${searched[0].toUpperCase()}${searched.slice(1)} | ${low} wear${budget ? ' | under budget' : ''}`;
  // Most useful first, because only a few fit.
  const words = [type && `${shop}${type}`, `${low}wear`, budget && 'underbudget', type && `${type}for${who}`, `${shop || 'shopping'}finds`, `${low}outfit`, 'outfitinspo', `${low}fashion`, 'indianfashion'];
  const tags = [...new Set([...(affiliate ? ['#affiliate'] : []), ...words.filter(Boolean).map(tag)])];
  return {
    caption: `${hook}\n\n${find}: ${item}\n${line}\n\n${ask}\n${end}`, hashtags: tags.slice(0, MOST_TAGS).join(' '),
    ytTitle: `${find}: ${item} | ${when} wear${budget ? ' under budget' : ''} ${icon} #shorts`.slice(0, 100),
    ytDescription: `${item}${shop ? ` from ${shop}` : ''}.\n${line}\n\nThe product is tagged in this Short.${affiliate ? '\nThis video uses affiliate links.' : ''}\n\n${tags.join(' ')}`,
  };
}
export const linkIn = text => ((text || '').match(/https?:\/\/[^\s<>"']+/)?.[0] ?? '').replace(/[).,]+$/, '');
