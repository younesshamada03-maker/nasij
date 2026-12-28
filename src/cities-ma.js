'use strict';
// مدن المغرب وأثمنة التوصيل الافتراضية (الإدارة تقدر تبدلهم من /admin/cities).
// المرجع: كلام صاحب المنصة (الدار البيضاء 20-25 درهم، باقي المدن 30-40 درهم)،
// والجداول العمومية ديال شركات التوصيل (STM Express 2026: المدن الكبيرة 35، المدن الثانوية 35-40، القرى 40-45).
// Assap وAmeex وSpeedaf ما ناشرينش الأثمنة ديالهم للعموم: كيعطيوهم غير فالعقد.
const CASA = 25, MAIN = 35, OTHER = 40;

// [الاسم بالعربية، أسماء أخرى بالحروف اللاتينية ولا بالدارجة]
const MAIN_CITIES = [
  ['الرباط', 'rabat'], ['سلا', 'sale salé sla'], ['تمارة', 'temara témara'], ['القنيطرة', 'kenitra kénitra'], ['المحمدية', 'mohammedia'],
  ['فاس', 'fes fès fez'], ['مكناس', 'meknes meknès'], ['طنجة', 'tanger tangier tanja'], ['مراكش', 'marrakech marrakesh'], ['أكادير', 'agadir اكادير'],
  ['وجدة', 'oujda'], ['تطوان', 'tetouan tétouan'], ['الجديدة', 'el jadida eljadida'], ['آسفي', 'safi اسفي'], ['بني ملال', 'beni mellal béni mellal'],
  ['الناظور', 'nador'], ['خريبكة', 'khouribga'], ['سطات', 'settat'], ['برشيد', 'berrechid'], ['العرائش', 'larache'], ['القصر الكبير', 'ksar el kebir ksar kbir'],
  ['تازة', 'taza'], ['الخميسات', 'khemisset'], ['إنزكان', 'inezgane انزكان'], ['آيت ملول', 'ait melloul ايت ملول'], ['الصويرة', 'essaouira'],
  ['الرشيدية', 'errachidia'], ['ورزازات', 'ouarzazate'], ['العيون', 'laayoune laâyoune'], ['كلميم', 'guelmim'], ['تزنيت', 'tiznit'], ['تارودانت', 'taroudant'],
  ['بركان', 'berkane'], ['الفنيدق', 'fnideq'], ['المضيق', 'mdiq m\'diq'], ['الحسيمة', 'al hoceima hoceima'], ['خنيفرة', 'khenifra'], ['الفقيه بن صالح', 'fquih ben salah'],
  ['قلعة السراغنة', 'kelaa des sraghna'], ['سيدي سليمان', 'sidi slimane'], ['سيدي قاسم', 'sidi kacem'], ['وزان', 'ouazzane'], ['شفشاون', 'chefchaouen chaouen'],
  ['إفران', 'ifrane'], ['صفرو', 'sefrou'], ['الصخيرات', 'skhirat'], ['بنسليمان', 'benslimane'], ['بوزنيقة', 'bouznika'], ['الداخلة', 'dakhla'],
  ['تاوريرت', 'taourirt'], ['جرسيف', 'guercif'], ['دار بوعزة', 'dar bouazza'], ['بوسكورة', 'bouskoura'], ['النواصر', 'nouaceur'], ['مديونة', 'mediouna'],
  ['تيط مليل', 'tit mellil'], ['عين حرودة', 'ain harrouda'], ['سيدي بنور', 'sidi bennour'], ['اليوسفية', 'youssoufia'], ['ابن جرير', 'ben guerir benguerir'],
  ['الفنيدق', 'fnideq'], ['مرتيل', 'martil'], ['أصيلة', 'asilah اصيلة'], ['سيدي يحيى الغرب', 'sidi yahya el gharb'], ['سوق الأربعاء', 'souk larbaa souk el arbaa'],
  ['مشرع بلقصيري', 'mechra bel ksiri'], ['أزرو', 'azrou ازرو'], ['الحاجب', 'el hajeb'], ['ميدلت', 'midelt'], ['زاكورة', 'zagora'], ['تنغير', 'tinghir tinerhir'],
  ['أزيلال', 'azilal ازيلال'], ['قصبة تادلة', 'kasba tadla'], ['وادي زم', 'oued zem'], ['أبي الجعد', 'boujad bejaad'], ['الدروة', 'deroua'], ['سيدي رحال', 'sidi rahal'],
];
const OTHER_TOWNS = [
  ['بوجدور', 'boujdour'], ['طانطان', 'tan-tan tantan'], ['السمارة', 'smara'], ['طرفاية', 'tarfaya'], ['سيدي إفني', 'sidi ifni'], ['أكلميم', 'aguelmim'],
  ['أولاد تايمة', 'ouled teima'], ['بيوكرى', 'biougra'], ['شتوكة آيت باها', 'chtouka ait baha'], ['آيت باها', 'ait baha'], ['تافراوت', 'tafraout'], ['إغرم', 'igherm'],
  ['تمنار', 'tamanar'], ['شيشاوة', 'chichaoua'], ['امنتانوت', 'imintanoute'], ['أمزميز', 'amizmiz'], ['تحناوت', 'tahannaout'], ['آيت أورير', 'ait ourir'],
  ['سيدي بوعثمان', 'sidi bou othmane'], ['العطاوية', 'attaouia'], ['تملالت', 'tamellalt'], ['دمنات', 'demnate'], ['بزو', 'bzou'], ['أفورار', 'afourar'],
  ['سوق السبت أولاد النمة', 'souk sebt oulad nemma'], ['أولاد عياد', 'oulad ayad'], ['بني عمير', 'bni amir'], ['أولاد يوسف', 'oulad youssef'], ['زاوية الشيخ', 'zaouiat cheikh'],
  ['القصيبة', 'el ksiba'], ['أغبالة', 'aghbala'], ['مريرت', 'mrirt'], ['أكلموس', 'aguelmous'], ['تيغسالين', 'tighassaline'], ['بومية', 'boumia'], ['الريش', 'rich'],
  ['أرفود', 'erfoud'], ['الريصاني', 'rissani'], ['كلميمة', 'goulmima'], ['بودنيب', 'boudnib'], ['قلعة مكونة', 'kalaat mgouna'], ['بومالن دادس', 'boumalne dades'],
  ['أكدز', 'agdz'], ['تازناخت', 'taznakht'], ['طاطا', 'tata'], ['فم زكيد', 'foum zguid'], ['أقا', 'akka'], ['محاميد الغزلان', 'mhamid'],
  ['فكيك', 'figuig'], ['بوعرفة', 'bouarfa'], ['جرادة', 'jerada'], ['عين بني مطهر', 'ain bni mathar'], ['العيون الشرقية', 'el aioun sidi mellouk'], ['أحفير', 'ahfir'],
  ['السعيدية', 'saidia'], ['زايو', 'zaio'], ['العروي', 'al aroui'], ['ميضار', 'midar'], ['الدريوش', 'driouch'], ['بني انصار', 'beni ansar'], ['سلوان', 'selouane'],
  ['تارجيست', 'targuist'], ['إمزورن', 'imzouren'], ['بني بوعياش', 'beni bouayach'], ['كتامة', 'ketama'], ['تاونات', 'taounate'], ['غفساي', 'ghafsai'],
  ['قرية با محمد', 'karia ba mohamed'], ['تيسة', 'tissa'], ['المنزل', 'el menzel'], ['إيموزار كندر', 'imouzzer kandar'], ['البهاليل', 'bhalil'], ['رباط الخير', 'ribat el kheir'],
  ['أكنول', 'aknoul'], ['تاهلة', 'tahla'], ['واد أمليل', 'oued amlil'], ['مولاي إدريس زرهون', 'moulay idriss zerhoun'], ['عين تاوجطات', 'ain taoujdate'], ['أكوراي', 'agourai'],
  ['سبع عيون', 'sebaa ayoun'], ['الحاجب', 'el hajeb'], ['تيفلت', 'tiflet'], ['الرماني', 'rommani'], ['والماس', 'oulmes'], ['تيداس', 'tiddas'], ['سيدي علال البحراوي', 'sidi allal bahraoui'],
  ['سيدي سليمان', 'sidi slimane'], ['سيدي الطيبي', 'sidi taibi'], ['المهدية', 'mehdia'], ['جرف الملحة', 'jorf el melha'], ['دار الكداري', 'dar gueddari'], ['للا ميمونة', 'lalla mimouna'],
  ['مولاي بوسلهام', 'moulay bousselham'], ['العوامرة', 'laaouamra'], ['أربعاء عياشة', 'larbaa ayacha'], ['بن احمد', 'ben ahmed'], ['البروج', 'el brouj'], ['أولاد سعيد', 'oulad said'],
  ['الكارة', 'el gara'], ['السوالم', 'soualem had soualem'], ['حد السوالم', 'had soualem'], ['البئر الجديد', 'bir jdid'], ['أزمور', 'azemmour'], ['الوليدية', 'oualidia'],
  ['سيدي إسماعيل', 'sidi smail'], ['الزمامرة', 'zemamra'], ['خميس الزمامرة', 'khemis zemamra'], ['سبت جزولة', 'sebt gzoula'], ['جمعة سحيم', 'jemaa shaim'], ['الشماعية', 'chemaia'],
  ['تمارة', 'temara'], ['عين عودة', 'ain aouda'], ['المنصورية', 'mansouria'], ['الشلالات', 'chellalate'], ['بني يخلف', 'bni yakhlef'], ['واد زم', 'oued zem'],
  ['بوجنيبة', 'boujniba'], ['حطان', 'hattane'], ['أبي الجعد', 'bejaad'], ['مولاي بوعزة', 'moulay bouazza'], ['زايدة', 'zaida'], ['أوطاط الحاج', 'outat el haj'],
  ['ميسور', 'missour'], ['إملشيل', 'imilchil'], ['تنجداد', 'tinejdad'], ['الجرف', 'jorf'], ['ريصاني', 'rissani'], ['بني تجيت', 'bni tadjite'],
  ['واد لاو', 'oued laou'], ['باب برد', 'bab berred'], ['باب تازة', 'bab taza'], ['جبهة', 'jebha'], ['الحسيمة', 'hoceima'], ['أمسا', 'amsa'], ['قاع أسراس', 'kaa asras'],
  ['القصر الصغير', 'ksar sghir'], ['جزناية', 'gzenaya'], ['اكزناية', 'gueznaia'], ['حد الغربية', 'had gharbia'], ['أربعاء تاوريرت', 'arbaa taourirt'], ['تمصلوحت', 'tameslouht'],
  ['تمارة', 'temara'], ['الدروة', 'deroua'], ['بوزنيقة', 'bouznika'], ['المحمدية', 'mohammedia'],
];

function rows() {
  const out = new Map();
  out.set('الدار البيضاء', { fee: CASA, aliases: ['البيضاء', 'كازا', 'casablanca', 'casa', 'dar el beida'] });
  for (const [n, a] of MAIN_CITIES) if (!out.has(n)) out.set(n, { fee: MAIN, aliases: a.split(/\s+(?=[a-z])/i).filter(Boolean) });
  for (const [n, a] of OTHER_TOWNS) if (!out.has(n)) out.set(n, { fee: OTHER, aliases: [a] });
  return out;
}

// كيزيد المدن اللي ناقصين، وكيعطي ثمن غير للمدن اللي ثمنها مازال 0 (ما كيبدلش ثمن حطاتو الإدارة)
function seed(q) {
  let added = 0, priced = 0;
  for (const [name, r] of rows()) {
    const ex = q.get("SELECT id, delivery_fee FROM cities WHERE name = ? AND (market = 'MA' OR market IS NULL)", name);
    if (!ex) { q.run("INSERT OR IGNORE INTO cities(name, delivery_fee, market) VALUES (?, ?, 'MA')", name, r.fee); added++; }
    else if (!Number(ex.delivery_fee)) { q.run('UPDATE cities SET delivery_fee = ? WHERE id = ?', r.fee, ex.id); priced++; }
  }
  return { added, priced };
}

function aliases() { const o = {}; for (const [n, r] of rows()) o[n] = r.aliases; return o; }

module.exports = { CASA, MAIN, OTHER, rows, seed, aliases };
