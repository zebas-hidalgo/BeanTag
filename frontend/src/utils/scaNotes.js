// What each flavour note is: its drawing, its family on the SCA wheel and its colour.
const FAMILY_COLOR = {
  floral: '#9333EA', herbal: '#059669', berries: '#E11D48', citrus: '#D97706', fruit: '#EA580C',
  sweet: '#B45309', nuts: '#92400E', chocolate: '#78350F', spices: '#DC2626', cereals: '#A16207',
  roasted: '#78716C', tobacco: '#78716C', vegetal: '#059669', fermented: '#BE123C', acidity: '#0284C7',
  defect: '#64748B', default: '#64748B',
};

// Read in order, over lower-case text without accents: the first match wins, so a
// name that contains another one ("nuez moscada", "licor de cacao") goes before it.
const RULES = [
  ['defect', [
    ['cardboard', /\bcarton/], ['paperFilter', /\bpapel/], ['rancidWood', /\brancia?/], ['medicine', /medicament|medicin|fenol/],
    ['rubber', /caucho|\bgoma\b/], ['petrol', /petroleo|queroseno|gasolina/], ['mould', /\bmoho|enmohecid/], ['drySoil', /tierra seca/],
    ['dust', /\bsuci[oa]|^polvo/], ['defect', /defecto/],
  ]],
  ['acidity', [
    ['citricAcid', /acido citrico/], ['malicAcid', /malico/], ['vinegar', /acetico|vinagre/], ['lacticAcid', /lactic|yogur|\bqueso/],
    ['phosphoricAcid', /fosforico/],
  ]],
  ['chocolate', [
    ['bonbon', /chocolate con leche|chocolate blanco|bombon/], ['cocoaPowder', /cacao en polvo|cocoa/], ['nibs', /\bnibs?\b/],
    ['cocoaMelt', /licor de cacao|chocolate caliente|\bmoc?ka\b/], ['cacaoPod', /manteca de cacao/], ['chocolate', /chocolate|\bcacao/],
  ]],
  ['spices', [
    ['cinnamon', /\bcanela/], ['clove', /\bclavo/], ['nutmeg', /moscada/], ['starAnise', /\banis|\bespecia/], ['cardamom', /cardamomo/],
    ['whitePepper', /pimienta (blanca|rosa)/], ['blackPepper', /pimienta/], ['ginger', /jengibre/], ['curry', /\bcurr[iy]|curcuma/],
  ]],
  ['floral', [
    ['chamomile', /manzanilla|camomila/], ['jasmine', /jazmin|azahar|flor(es)? blanca/], ['coffeeBlossom', /flor de cafe/],
    ['lavender', /lavanda|violeta/], ['hibiscus', /hibisco|jamaica/],
  ]],
  ['herbal', [
    ['teabag', /earl grey/], ['teaLeaf', /\bte (verde|blanco|oolong)|matcha/], ['teacup', /\btes?\b/],
    ['hay', /\bheno/], ['mint', /\bmenta|hierbabuena/], ['eucalyptus', /eucalipto/], ['rosemary', /romero|tomillo/],
    ['sage', /\bsalvia|albahaca/], ['hops', /lupulo/], ['grass', /\bhierba|limoncillo|\bherb/],
  ]],
  ['fermented', [
    ['whiteWine', /vino blanco/], ['redWine', /\bvino|\bvinos|fermentad|anaerobi|maceraci/], ['champagne', /champagne|champan|\bcava\b|espumos/],
    ['whiskey', /whisk|bourbon|conac|brandy/], ['rum', /\bron\b/], ['kombucha', /kombucha/], ['boozyFruit', /licor|alcohol|sobremadur/],
  ]],
  ['acidity', [['acidity', /\bacid/]]],
  ['tobacco', [['tobaccoLeaf', /hojas? secas?/], ['pipe', /tabaco|\bpipa/], ['leather', /\bcuero/]]],
  ['roasted', [['burntWood', /quemad/], ['smoke', /\bhumo|ahumad/], ['ash', /ceniza/], ['coal', /carbon/], ['acrid', /\bacre\b/]]],
  ['cereals', [
    ['malt', /\bmalta/], ['barley', /cebada|trigo|cereal/], ['oats', /\bavena/], ['toast', /\bpan\b|brioche/],
    ['toastedGrain', /\bgranos?\b|arroz|\bmaiz/], ['cookie', /galleta|graham/],
  ]],
  ['roasted', [['flame', /tostad/]]],
  ['nuts', [
    ['almond', /almendra|mazapan/], ['pecan', /pecan/], ['cashew', /anacardo|\bcaju/], ['hazelnut', /avellana|frutos? secos?|praline/],
    ['pistachio', /pistacho/], ['macadamia', /macadamia/], ['peanut', /\bmani\b|cacahu[ae]te/], ['walnut', /\bnuez|\bnueces/],
  ]],
  ['sweet', [
    ['molasses', /melaza/], ['maple', /\barce\b|maple/], ['dulceDeLeche', /dulce de leche|arequipe|cajeta/], ['caramel', /caramelo|toffee/],
    ['honey', /\bmiel/], ['panela', /panela|chancaca|piloncillo/], ['cottonCandy', /algodon/], ['sugar', /azucar/], ['muscovado', /mascabado/],
    ['vanilla', /vainilla/], ['marshmallow', /malvavisco|marshmallow/], ['nougat', /turron/],
  ]],
  ['berries', [
    ['blackberry', /\bmoras?\b|zarzamora/], ['blueberry', /arandano/], ['strawberry', /\bfresas?\b|frutilla/],
    ['currant', /grosella|cassis/], ['cherry', /cereza|guinda/], ['raspberry', /frambuesa|frutos? (rojo|del bosque)|\bbayas?\b|berr(y|ies)/],
  ]],
  ['citrus', [
    ['lemon', /\blimon/], ['lime', /\blimas?\b/], ['mandarin', /mandarina|clementina/], ['grapefruit', /pomelo|toronja/],
    ['bergamot', /bergamota/], ['orange', /naranja|citric/],
  ]],
  ['fruit', [
    ['prune', /ciruelas? pasa/], ['raisin', /\bpasas?\b/], ['fig', /\bhigo/], ['date', /\bdatil/],
    ['peach', /melocoton|durazno|nectarina|hueso|carozo/], ['apricot', /albaricoque|damasco/], ['plum', /ciruela/], ['mango', /\bmango/],
    ['passionfruit', /maracuya|parchita/], ['papaya', /papaya/], ['pineapple', /\bpina|tropical/], ['guava', /guayaba/], ['lychee', /\blichi/],
    ['coconut', /\bcocos?\b/], ['greenApple', /manzanas? verde/], ['apple', /manzana|\bfrut|afrutad/], ['pear', /\bperas?\b/],
    ['darkGrape', /\buvas? (negra|roja|morada)/], ['grape', /\buvas?\b/], ['pomegranate', /granada/],
  ]],
  ['vegetal', [
    ['peas', /guisante|arveja|\bvaina/], ['olive', /\boliva|aceite|aceituna/], ['artichoke', /alcachofa/], ['soil', /\btierra|terros|humedad/],
    ['cedar', /\bcedro|\bpino\b/], ['wood', /\bmadera/], ['moss', /\bmusgo/], ['sprout', /vegetal|\bverde\b/],
  ]],
  ['sweet', [['caramel', /\bdulce/]]],
  ['floral', [['rose', /\brosas?\b/], ['flower', /\bflor/]]],
];

const known = new Map();

export function noteInfo(note) {
  const text = String(note || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (known.has(text)) return known.get(text);
  let info = { art: 'bean', family: 'default' };
  search: for (const [family, arts] of RULES) {
    for (const [art, pattern] of arts) {
      if (pattern.test(text)) { info = { art, family }; break search; }
    }
  }
  info.color = FAMILY_COLOR[info.family];
  // Free text typed by the user: never let it grow without limit
  if (known.size > 500) known.clear();
  known.set(text, info);
  return info;
}

/** The family of the note on the SCA wheel. */
export const getScaCategory = (note) => noteInfo(note).family;

export const getScaColorForNote = (note) => ({ border: noteInfo(note).color });
