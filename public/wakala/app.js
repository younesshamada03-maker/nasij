{
const STEPS=[
 ['عرّف بمشروعك','أوديو وتصاور'],
 ['أسئلة الـ AI','3 حتى 5 أسئلة'],
 ['البحث على الأقوى','المنافسين فالعالم'],
 ['الستور ديالك','سيت كامل بسميتك'],
 ['الصفحات والتصاور','واقعية 100%'],
 ['بوسطات إنستغرام','كتوقف السكرول'],
 ['فيديوهات فيرال','سكريبت بالدارجة']
];
const CSRF=(document.querySelector('meta[name=csrf]')||{}).content||'';
let ME=null;try{ME=JSON.parse(document.getElementById('me').textContent)}catch(e){}
async function api(path,body){
 const o={method:body?'POST':'GET',headers:{'x-csrf-token':CSRF,'accept':'application/json'},credentials:'same-origin'};
 if(body instanceof FormData)o.body=body;else if(body){o.body=JSON.stringify(body);o.headers['content-type']='application/json'}
 const r=await fetch('/wakala/api/'+path,o);let d={};try{d=await r.json()}catch(e){}
 if(r.status===401){location.href='/wakala/login';throw new Error('دخل للحساب ديالك')}
 if(!r.ok||!d.ok)throw new Error(d.error||('خطأ '+r.status));return d}
const $=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LS='wakala_r1_'+(ME?ME.id:'x');
let S={v:'home',step:0,max:0,niche:'shop',biz:'',city:'',phone:'',desc:'',ans:{},research:0,chat:[],proj:null};
try{Object.assign(S,JSON.parse(localStorage.getItem(LS)||'{}'))}catch(e){}
const save=()=>{try{localStorage.setItem(LS,JSON.stringify(S))}catch(e){}};
let photos=[],files=[],audio=null,audioUrl='',busy='',err='';

/* recorder */
let rec=null,recChunks=[],recStart=0,recTimer=null,recFor='';
const recMime=()=>['audio/webm','audio/mp4','audio/ogg'].find(m=>window.MediaRecorder&&MediaRecorder.isTypeSupported(m))||'';
/* الكلام لكتبة فالمتصفح (بحال تاجر): Web Speech API بالدارجة */
const SRC=window.SpeechRecognition||window.webkitSpeechRecognition;
let sr=null,srWant=false,srFor='',srBase='';
function startSR(forWhat){
 srFor=forWhat;srWant=true;err='';
 srBase=forWhat==='chat'?($('chatIn').value.trim()):(S.speech||'').trim();
 const run=()=>{sr=new SRC();sr.lang='ar-MA';sr.continuous=true;sr.interimResults=true;
  sr.onresult=e=>{let fin='',tmp='';for(let i=0;i<e.results.length;i++){const t=e.results[i][0].transcript.trim();if(e.results[i].isFinal)fin+=(fin?' ':'')+t;else tmp+=(tmp?' ':'')+t}
   const all=[srBase,fin].filter(Boolean).join(' ');
   if(srFor==='chat'){$('chatIn').value=[all,tmp].filter(Boolean).join(' ')}
   else{S.speech=all;const el=$('speech');if(el)el.value=[all,tmp].filter(Boolean).join(' ');save()}};
  sr.onerror=e=>{if(e.error==='not-allowed'||e.error==='service-not-allowed'){srWant=false;err='ما عطيتيش الإذن للميكرو. سمح بيه ولا كتب الكلام.'}
   else if(e.error==='no-speech'){}else if(e.error!=='aborted'){err='الميكرو ما خدمش مزيان، عاود ولا كتب الكلام.'}};
  sr.onend=()=>{if(srWant){if(srFor!=='chat')srBase=(S.speech||'').trim();try{run()}catch(x){srWant=false;stopSR()}}else{sr=null;if(srFor!=='chat')S.rec=S.speech?2:0;render()}};
  sr.start()};
 try{run();if(forWhat!=='chat')S.rec=1;recStart=Date.now();clearInterval(recTimer);recTimer=setInterval(()=>{const el=document.querySelector('[data-rectime]');if(el)el.textContent=fmt((Date.now()-recStart)/1000)},500);render()}
 catch(x){srWant=false;err='الميكرو ما خدمش، كتب الكلام ولا زيد ملف أوديو.';render()}
}
function stopSR(){srWant=false;clearInterval(recTimer);try{sr&&sr.stop()}catch(x){}if(srFor!=='chat'){S.rec=S.speech?2:0}render()}
async function startRec(forWhat){
 if(SRC)return startSR(forWhat);
 if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){err='المتصفح ديالك ما كيسمحش بالتسجيل. زيد ملف أوديو من التليفون.';return render()}
 try{
  const st=await navigator.mediaDevices.getUserMedia({audio:true});
  const m=recMime();rec=new MediaRecorder(st,m?{mimeType:m}:{});recChunks=[];recFor=forWhat;
  rec.ondataavailable=e=>e.data.size&&recChunks.push(e.data);
  rec.onstop=()=>{st.getTracks().forEach(t=>t.stop());const b=new Blob(recChunks,{type:(rec.mimeType||m||'audio/webm').split(';')[0]});clearInterval(recTimer);
   if(recFor==='chat')sendChatAudio(b);else{audio=b;if(audioUrl)URL.revokeObjectURL(audioUrl);audioUrl=URL.createObjectURL(b);S.rec=2;render()}};
  rec.start();recStart=Date.now();if(forWhat!=='chat')S.rec=1;err='';
  recTimer=setInterval(()=>{const el=document.querySelector('[data-rectime]');if(el)el.textContent=fmt((Date.now()-recStart)/1000)},500);
  render();
 }catch(e){err='ما قدرناش نخدمو الميكرو. سمح للسيت يستعمل الميكرو ولا زيد ملف أوديو.';render()}
}
const stopRec=()=>{if(srWant||sr)return stopSR();if(rec&&rec.state==='recording')rec.stop()};
const fmt=s=>`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`;
const extOf=t=>({'audio/webm':'webm','audio/mp4':'m4a','audio/ogg':'ogg','audio/mpeg':'mp3','audio/wav':'wav','audio/x-m4a':'m4a','audio/aac':'aac','image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/heic':'heic'})[t]||'bin';

const nd=()=>N[S.niche];
const bizName=()=>S.biz.trim()||nd().biz;
const slug=()=>({shop:'nour-store',doc:'dr-amine',cafe:'nakhla',hotel:'riad-yasmine',serv:'naqaa',coop:'tifawin'})[S.niche];
const wave=(n,seed=3)=>Array.from({length:n},(_,i)=>`<span style="height:${20+Math.abs(Math.sin(i*seed*.7))*80}%"></span>`).join('');
const ph=(txt)=>`<div class="ph">${txt}</div>`;
const chips=(cls='')=>Object.entries(N).map(([k,x])=>`<button class="chip ${cls}" data-n="${k}" aria-pressed="${S.niche===k}" ${S.proj?'disabled':''}>${x.n}</button>`).join('');
const notLiveF=()=>`<div class="exban" role="note"><b>مثال، ماشي المشروع ديالك</b><span>هاد الخطوة مازال ما مربوطاش. اللي تحت غير مثال على الشكل ديال ${nd().n}، بسمية ومعلومات ديال مثال، باش تشوف شنو غادي تاخد.</span></div>`;

const N={
 shop:{n:'محل / متجر',biz:'متجر النور',city:'الدار البيضاء',
  q:['شنو هما المنتوجات اللي كتبيع؟','شحال الثمن ديالهم تقريبا؟','واش كتبيع غير فالمحل ولا كتوصل حتى للمدن الأخرى؟','شكون هما الكليان ديالك أكثر؟'],
  secs:[['المنتوجات','كل منتوج بصفحتو'],['الجديد','آخر ما وصل'],['العروض','باكات وتخفيضات'],['الطلب','Checkout وصفحة الشكر'],['آراء الكليان','بالتصاور'],['المحل','العنوان والواتساب']],
  prod:{t:'منتوج مثال',p:'199 درهم',b:['الألوان والمقاسات','التوصيل لكاع المدن','الخلاص عند الاستلام']},
  hooks:['وصل الجديد… والكمية قليلة','هادا اللي كيسولو عليه الكل','شوفو قبل ما يسالي'],
  vid:['فيديو "unboxing" من متجر فتركيا، 2 مليون مشاهدة','فيديو "شنو وصلنا هاد السيمانة" من دبي، 900 ألف'],
  sc:['شوف شنو وصلنا اليوم…','فمتجر النور كاين الجديد كل سيمانة.','اطلب دابا والتوصيل لباب الدار.']},
 doc:{n:'طبيب / عيادة',biz:'عيادة الدكتور أمين لطب الأسنان',city:'طنجة',
  q:['شنو هي الخدمات اللي كتعطي أكثر (تبييض، تقويم، زراعة...)؟','شكون هما الكليان اللي بغيتي توصل ليهم أكثر؟','واش عندك صور قبل وبعد ديال حالات، وواش الكليان موافقين تبان؟','شنو هي أوقات الخدمة وواش كتقبل حجز أونلاين؟','شنو كيميزك على العيادات اللي حداك؟'],
  secs:[['الخدمات','بالأثمنة والمدة'],['قبل وبعد','حالات حقيقية'],['الطاقم','الطبيب والمساعدين'],['حجز موعد','فورم + واتساب'],['آراء الكليان','من Google'],['الموقع','خريطة وأوقات']],
  prod:{t:'تبييض الأسنان',p:'1 200 درهم',b:['جلسة وحدة 60 دقيقة','نتيجة كتبان من النهار الأول','متابعة مجانية بعد شهر']},
  hooks:['ضحكتك كتقول عليك قبل ما تهضر','60 دقيقة كتفرق بين قبل وبعد','واش كتخبي سنانك فالتصاور؟'],
  vid:['فيديو "قبل وبعد" فعيادة فإسبانيا، 2.1 مليون مشاهدة','فيديو "نهار فالعيادة" من تركيا، 900 ألف مشاهدة'],
  sc:['شفتي هاد الضحكة؟ قبل ساعة كانت هكا…','فعيادة الدكتور أمين، جلسة وحدة وكتبان النتيجة.','حجز دابا من الرابط، والاستشارة الأولى علينا.']},
 cafe:{n:'مقهى / مطعم',biz:'مقهى النخلة',city:'مراكش',
  q:['شنو هما الأطباق أو المشروبات اللي معروفين بيهم؟','شحال الثمن المتوسط ديال الطلب؟','واش كتقدمو ليفريزون ولا غير فالبلاصة؟','شنو هو الجو ديال المقهى (عائلي، شباب، خدمة)؟'],
  secs:[['المنيو','بالتصاور والأثمنة'],['الجو','تصاور البلاصة'],['حجز طابلة','فورم + واتساب'],['الطلب','ليفريزون'],['آراء الكليان','من Google'],['الموقع','خريطة وأوقات']],
  prod:{t:'فطور النخلة',p:'45 درهم',b:['مسمن، بغرير، أملو','عصير برتقال طري','كاس أتاي ولا قهوة']},
  hooks:['هاد الفطور كيخليك تنوض بكري','45 درهم… وصبح ديالك تبدل','أحسن ركن فمراكش لكاس أتاي'],
  vid:['فيديو "ASMR فطور" من مقهى فإسطنبول، 3.4 مليون مشاهدة','فيديو "سولنا الناس على أحسن قهوة" من دبي، 1.2 مليون'],
  sc:['صوت المسمن وهو كيطيب… سمعتيه؟','فمقهى النخلة الفطور كيتوجد قدامك.','جي قبل العشرة، البلاصة كتعمر بسرعة.']},
 hotel:{n:'أوطيل / رياض',biz:'رياض الياسمين',city:'فاس',
  q:['شحال من بيت عندكم وشنو الأنواع؟','شكون هما الضيوف اللي كيجيو أكثر (أجانب، عائلات، أزواج)؟','شنو الخدمات (فطور، حمام، سبا، نقل من المطار)؟','فين كتبيعو دابا (Booking، Airbnb، مباشرة)؟','شنو الثمن ديال الليلة فالموسم وخارج الموسم؟'],
  secs:[['البيوت','تصاور وأثمنة'],['الخدمات','حمام، فطور، نقل'],['الحجز','تاريخ + خلاص'],['التصاور','الرياض كامل'],['آراء الضيوف','Booking و Google'],['الموقع','قرب المدينة القديمة']],
  prod:{t:'البيت الملكي',p:'950 درهم / الليلة',b:['سرير كبير وحمام خاص','فطور مغربي فالسطح','نقل مجاني من المطار']},
  hooks:['صبح فاس من هاد السطح','نعسة وحدة هنا كتنسيك الخدمة','الرياض اللي كيحجزوه الأجانب قبل شهرين'],
  vid:['فيديو "room tour" من رياض فمراكش، 5 مليون مشاهدة','فيديو "صباح فالسطح" من أوطيل فإيطاليا، 1.8 مليون'],
  sc:['حل عينيك… هادي هي فاس من السطح.','فرياض الياسمين كل صباح كيبدا بفطور هكا.','الحجز المباشر عندنا أرخص، الرابط تحت.']},
 serv:{n:'شركة خدمات',biz:'نقاء للتنظيف',city:'الدار البيضاء',
  q:['شنو هي الخدمات اللي كتقدمو بالضبط؟','واش الكليان ديالكم شركات ولا أفراد؟','شنو المدن أو الأحياء اللي كتخدمو فيها؟','كيفاش كيطلب الكليان دابا (تيليفون، واتساب)؟'],
  secs:[['الخدمات','بالتفاصيل'],['الأعمال','قبل وبعد'],['طلب عرض','فورم سريع'],['علاش حنا','الضمانات'],['آراء الكليان','من Google'],['التواصل','واتساب وتيليفون']],
  prod:{t:'تنظيف شقة كاملة',p:'من 400 درهم',b:['فريق ديال 3 خدامين','منتوجات آمنة للدراري','ضمان: إلا ما عجبكش نعاودو']},
  hooks:['3 ساعات وشقتك جديدة','هادا ماشي فلتر، هادا تنظيف','عيطتي لينا الصباح، العشية ترتاح'],
  vid:['فيديو "تنظيف كنبة" ASMR من أمريكا، 12 مليون مشاهدة','فيديو "قبل وبعد مطبخ" من السعودية، 2.5 مليون'],
  sc:['شوف هاد الكنبة… دابا شوفها من بعد 20 دقيقة.','فريق نقاء كيجي عندك بكلشي.','صيفط لينا تصويرة وناخدو ليك الثمن فدقيقة.']},
 coop:{n:'تعاونية',biz:'تعاونية تيفاوين للأركان',city:'الصويرة',
  q:['شنو هما المنتوجات ديالكم كاملين؟','شنو المنتوجات اللي كتبيعو أكثر؟','واش عندكم شهادات (بيو، ONSSA)؟','بغيتو تبيعو فالمغرب، برا، ولا بجوج؟','شنو القصة ديال التعاونية والنساء اللي خدامين فيها؟'],
  secs:[['المنتوجات','كل منتوج بصفحتو'],['الباكات','منتوجات كتكمل بعضها'],['القصة','النساء ديال التعاونية'],['الشهادات','بيو و ONSSA'],['الطلب','Checkout وصفحة الشكر'],['آراء الكليان','تصاور ونجوم']],
  prod:{t:'زيت الأركان التجميلي 100% طبيعي',p:'149 درهم',b:['معصور بارد، 100 مل','للشعر والبشرة والأظافر','مصنوع بيد النساء ديال التعاونية']},
  hooks:['قطرتين قبل النعاس… وشوف الفرق','الزيت اللي كيشريوه الأجانب بـ 40 أورو','شعرك قبل وبعد 21 يوم'],
  vid:['فيديو "كيفاش كيتصاوب زيت الأركان" من التعاونيات، 4 مليون مشاهدة','فيديو "روتين الليل بالزيت" من فرنسا، 1.6 مليون'],
  sc:['هاد الزيت كيتعصر بيد وحدة… شوف كيفاش.','فتعاونية تيفاوين كل قطرة طبيعية 100%.','الباك ديال الشعر فيه 3 منتوجات وتخفيض.']}
};

const IC={
 mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
 img:'<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
 search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
 cam:'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
 cart:'<path d="M3 4h2l2.5 11h11L21 7H6"/><circle cx="9" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>',
 pulse:'<path d="M3 12h4l2-6 4 12 2-6h6"/>',
 globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
 grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
 text:'<path d="M4 6h16M4 12h10M4 18h13"/>',
 play:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/>'
};
const ic=k=>`<svg viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`;
const EX=[
 ['doc','عيادة الدكتور أمين','عيادة أسنان مع حجز المواعيد','ضحكة جديدة فجلسة وحدة','#0b3d5c','#e8f4ff',['طبيب','حجز']],
 ['cafe','مقهى النخلة','مقهى مع منيو وطلب ليفريزون','فطور كيتوجد قدامك','#5a2d0c','#ffe9cf',['مقهى','منيو']],
 ['hotel','رياض الياسمين','رياض فاس مع حجز مباشر','صبح فاس من السطح','#7a3b2e','#fde3d6',['أوطيل','حجز']],
 ['coop','تعاونية تيفاوين','ستور أركان مع باكات','قطرتين وشوف الفرق','#2f3a12','#eef3d2',['تعاونية','ستور']],
 ['serv','نقاء للتنظيف','شركة تنظيف مع طلب عرض','3 ساعات وشقتك جديدة','#123a5a','#dff1ff',['خدمات','عرض']],
 ['doc','عيادة النور','عيادة جلدية مع قبل وبعد','بشرتك قبل وبعد 21 يوم','#3b1f5c','#f1e6ff',['طبيب','قبل وبعد']],
 ['cafe','مطعم الدار','مطعم عائلي مع حجز طابلة','طاجين الجمعة كيتسناك','#4a1a12','#ffe2da',['مطعم','حجز']],
 ['coop','تعاونية أملو','ستور أملو وعسل','الفطور اللي كيتفكروه','#5c3a00','#fff1d1',['تعاونية','باكات']]
];
function home(){return `
<section class="hero"><div class="wrap">
  <h1>قولها بالأوديو،<span>ونوجدوها ليك.</span></h1>
  <p class="lead">هضر على مشروعك بكلماتك وزيد شي تصاور. وكالة AI كتقاد ليك السيت ولا الستور، التصاور، البوسطات والفيديوهات، وكتحطهم أونلاين.</p>
  <div class="ask">
    <textarea id="heroIn" aria-label="عرّف بمشروعك" placeholder="مثلا: عندي تعاونية ديال الأركان فالصويرة، بغيت ستور وبوسطات وفيديوهات">${esc(S.desc)}</textarea>
    <div class="row">
      <button class="ico ${S.rec===1?'on':''}" id="heroMic" aria-label="سجل أوديو">${ic('mic')}</button>
      <label class="ico" aria-label="زيد تصاور">${ic('img')}<input type="file" id="files" accept="image/*" multiple hidden></label>
      <small>${S.rec===1?'كيتسجل… كليكي مرة أخرى باش توقف':S.rec===2?'الأوديو تسجل ✓':''}${photos.length?` · ${photos.length} تصاور`:''}</small>
      <button class="btn" id="heroGo">بدا</button>
    </div>
  </div>
  <div class="niches">${chips()}</div>
</div></section>

<section class="band" style="padding-top:24px"><div class="wrap">
  <h2>ولا شوف أمثلة حسب المجال</h2>
  <div class="gal4">${EX.map(e=>`<div class="ex"><div class="shot" style="background:${e[4]};color:${e[5]}"><div class="ui"><span></span><span></span><span></span><span></span></div><i>${e[1]}</i><b>${e[3]}</b></div>
   <div class="meta2"><div><b>${e[1]}</b><small>${e[2]}</small></div><button class="btn ghost sm" data-ex="${e[0]}">شوف</button></div>
   <div class="tags">${e[6].map(t=>`<span>${t}</span>`).join('')}</div></div>`).join('')}</div>
  <p class="sample">هادو أمثلة على الشكل، ماشي كليان حقيقيين.</p>
</div></section>

<section class="band" id="how"><div class="wrap">
  <h2>7 خطوات. بلا ما تكتب حتى سطر.</h2>
  <ol class="steps">${[
  ['عرّف بمشروعك','سجل أوديو وزيد تصاور ديال المشروع ولا المنتوجات.'],
  ['جاوب على 3 حتى 5 أسئلة','الـ AI كيفهم مشروعك وكيسولك غير على داكشي اللي ناقص.'],
  ['البحث على الأقوى','كنجبدو أقوى السيتات والبائعين فمجالك، فـ Google وفدول أخرى.'],
  ['الستور ولا السيت ديالك','على أقوى ديزاين، بسميتك، معلوماتك، بلاصتك وبالعربية.'],
  ['صفحات وتصاور كتبيع','تصاور واقعية: المنتوج وهو كيتستعمل، قبل وبعد.'],
  ['بوسطات إنستغرام','تصاور واو بهوك فالصورة ولا فالكتبة كيوقف الناس.'],
  ['فيديوهات فيرال','أقوى فيديو فيرال فآخر 15 يوم فمجالك، معاود بالدارجة.']
  ].map((s,i)=>`<li><em>${i+1}</em><b>${s[0]}</b><span>${s[1]}</span></li>`).join('')}</ol>
</div></section>

<section class="band"><div class="wrap split">
  <div><div class="kick">شنو كتعطي وشنو كتاخد</div><h2>كتعطينا دقيقة،<br>كتاخد مشروع كامل.</h2>
   <p class="sub">ماشي خاصك تعرف الديزاين ولا الكود ولا الإعلانات. كتهضر، وحنا كنقادو.</p>
   <div class="ticks"><span>بالعربية والدارجة</span><span>للتليفون والبيسي</span><span>رابط ديالك</span><span>تبدل بالأوديو</span></div>
   <button class="btn" data-go="app">بدا مشروعك</button></div>
  <div class="cmp"><div><h3>اللي كتعطينا</h3><p>أوديو على مشروعك<b>دقيقة ولا جوج</b></p><p>تصاور ديالك<b>شي تصاور</b></p><p>أجوبة على الأسئلة<b>3 حتى 5</b></p><div class="last">هادشي كامل اللي خاصك دير.</div></div>
   <div><h3>اللي كتاخد</h3><p>ستور ولا سيت<b>كامل</b></p><p>صفحات وتصاور<b>لكل منتوج</b></p><p>بوسطات إنستغرام<b>بالهوك</b></p><p>فيديوهات فيرال<b>بالدارجة</b></p></div></div>
</div></section>

<section class="band"><div class="wrap">
  <div class="kick">مبني فيه</div><h2>كلشي واجد من النهار الأول.</h2>
  <p class="sub">والو ما خاصك تركب ولا تخلص عليه بوحدو.</p>
  <div class="feat">${[
   ['search','البحث على المنافسين','كنقلبو على الأوائل فـ Google وعلى البائعين فدول أخرى.'],
   ['cam','تصاور واقعية 100%','من التصاور ديالك: المنتوج وهو كيتستعمل، قبل وبعد.'],
   ['cart','Checkout وصفحة الشكر','الكليان ديالك كيطلبو، والطلبات كيتجمعو عندك.'],
   ['pulse','البيكسل ديال المنصات','Meta و TikTok و Snap، و Purchase فصفحة الشكر.'],
   ['globe','رابط ديالك','الستور ديالك مستقل على رابط بسميتك عندنا.'],
   ['grid','لوحة الوكالة','الوكالة تقدر تبدل أي حاجة فالستور ديالك.'],
   ['text','سكريبت بالدارجة','كتشوف السكريبت وتوافق عليه قبل ما يتوجد الصوت.'],
   ['mic','بدّل بالأوديو','قول شنو بغيتي تبدل، والـ AI كيبدلو ليك.']
  ].map(f=>`<div><span class="ico">${ic(f[0])}</span><b>${f[1]}</b><span>${f[2]}</span></div>`).join('')}</div>
</div></section>

<div class="wrap"><section class="cta"><h2>بدا بأوديو واحد.</h2><p>المشروع ديالك يقدر يكون أونلاين.</p><button class="btn" data-go="app">بدا مشروعك</button><small>نسخة تقريبية للتجربة</small></section></div>

<footer><div class="wrap"><div class="cols">
  <div><div class="brand"><svg viewBox="0 0 16 26" aria-hidden="true"><rect x="0" y="9" width="3" height="8" rx="1.5"/><rect x="4.3" y="4" width="3" height="18" rx="1.5"/><rect x="8.6" y="0" width="3" height="26" rx="1.5"/><rect x="12.9" y="7" width="3" height="12" rx="1.5"/></svg>وكالة AI</div><p>هضر على مشروعك، ووكالة AI كتقاد ليك السيت، التصاور، البوسطات والفيديوهات.</p></div>
  <div><h4>الخدمة</h4><button class="lnk" data-scroll="how">الخطوات</button><button class="lnk" data-go="app">بدا مشروعك</button></div>
  <div><h4>المجالات</h4>${['doc','cafe','hotel'].map(k=>`<button class="lnk" data-ex="${k}">${N[k].n}</button>`).join('')}</div>
  <div><h4>الحساب</h4>${ME?`<button class="lnk" data-v="app">المشروع ديالي</button>`:`<a class="lnk" href="/wakala/login">دخول</a><a class="lnk" href="/wakala/join">صاوب حساب</a>`}</div>
 </div><div class="bot"><span>© 2026 وكالة AI</span><b>قولها بالأوديو، ونوجدوها ليك.</b></div></div></footer>`}


function rail(){return `<aside class="rail"><div class="proj"><b>${esc(bizName())}</b><small>${esc(nd().n)} · ${esc(S.city||nd().city)}</small>${S.proj?'<small style="display:block;color:var(--ok)">✓ المشروع تسجل</small>':''}</div>${
 STEPS.map((s,i)=>`<button data-step="${i}" class="${i<S.max?'done':''}" aria-current="${S.step===i}" ${i>S.max?'disabled':''}><span class="dot">${i<S.max?'✓':i+1}</span><span class="lbl">${s[0]}<br><small style="color:var(--mute)">${s[1]}</small></span></button>`).join('')}</aside>`}

function statusCard(){const P=S.pj||{},st=P.analysis_status;
 if(!S.pj||st==='pending'||!st)return `<div class="card think"><div class="spin" aria-hidden="true"></div><div><b>${P.has_audio?'كنسمعو الأوديو ديالك وكنشوفو التصاور…':'كنقراو داكشي اللي كتبتي وكنشوفو التصاور…'}</b><p class="sub" style="margin-top:4px">كياخد شي ثواني حتى دقيقة. خلي الصفحة محلولة.</p></div></div>`;
 if(st==='failed')return `<div class="card"><b>ما قدرناش نفهمو المشروع هاد المرة.</b><p class="sub" style="margin-top:6px">وقع مشكل فالخدمة ديال الـ AI. عاود جرب، وإلا بقا الوكالة غادي تشوفو.</p><div class="foot"><span></span><button class="btn" id="reAnalyze">عاود جرب</button></div></div>`;
 if(st==='nokey')return `<div class="card"><b>الفهم ديال المشروع مازال ما مربوطش.</b><p class="sub" style="margin-top:6px">المشروع تسجل، والوكالة غادي تشوفو.</p></div>`;
 return ''}
function understood(){const P=S.pj||{},A=P.analysis;
 const saved=`<div class="checks"><div>المعلومات تسجلو</div>${P.has_speech?'<div>الكلام ديالك تكتب من الأوديو</div>':''}${P.has_audio||S.hasAudio?'<div>الأوديو تسجل</div>':''}${(P.photos||S.nPhotos)?`<div>${P.photos||S.nPhotos} تصاور تسجلو</div>`:''}</div>`;
 if(!A||P.analysis_status!=='done')return `<h2>المشروع ديالك تسجل</h2><p class="sub">${esc(P.business_name||bizName())}</p><div class="card">${saved}</div>${statusCard()}`;
 const audioNote=(P.has_audio&&!A.heard_audio)?`<p class="warn">الأوديو تسجل عندنا، ولكن مازال ما كنحولوهش لكتبة. داكشي علاش الفهم جا غير من الكتبة والتصاور. ${P.transcript_status==='nokey'?'غادي يتزاد قريب.':''}</p>`:'';
 const row=(k,v)=>v&&(!Array.isArray(v)||v.length)?`<div><dt>${k}</dt><dd>${esc(Array.isArray(v)?v.join('، '):v)}</dd></div>`:'';
 return `<h2>هادشي اللي فهمنا على مشروعك</h2><p class="sub">${esc(P.business_name)}. إلا شي حاجة غالطة، قولها لينا فالأسئلة ولا بزر "بدّل شي حاجة".</p>
 <div class="card"><div class="ai" style="margin:0"><span class="av">AI</span><p>${esc(A.understood)}</p></div>
 <dl class="facts">${row('النشاط',A.business_type)}${row('كتبيع ولا كتقدم',A.sells)}${row('المدينة',A.city)}${row('الكليان ديالك',A.audience)}${row('شنو بغيتي',A.goal)}</dl>${audioNote}</div>
 <div class="card">${saved}<p class="sample">بغيتي تبدا من جديد؟ <button class="btn line sm" id="newProj" style="display:inline-flex;padding:0 4px;min-height:auto;color:var(--blue2)">مشروع جديد</button></p></div>
 <div class="foot"><span></span><button class="btn" data-step="1">كمل للأسئلة</button></div>`}
let pollT=null;
function poll(){clearTimeout(pollT);const st=S.pj&&S.pj.analysis_status;if(!S.proj||st==='done'||st==='failed'||st==='nokey')return;
 pollT=setTimeout(async()=>{try{const d=await api('state');if(d.project&&d.project.id===S.proj.id){applyProject(d.project);render()}}catch(e){}poll()},3000)}
let pollRT=null;
function pollR(){clearTimeout(pollRT);if(!S.proj||!S.pj||S.pj.research_status!=='pending')return;pollRT=setTimeout(async()=>{try{const d=await api('state');if(d.project&&d.project.id===S.proj.id){applyProject(d.project);render()}}catch(e){}pollR()},4000)}
function applyProject(p){S.pj=p;if(p.analysis&&p.analysis.niche&&N[p.analysis.niche])S.niche=p.analysis.niche}
function exResearch(){const r=S.research,done=r>=5;return `<h2>كنقلبو على الأقوى فمجالك</h2><p class="sub">كنجبدو السيتات والبائعين اللي كيبيعو أكثر فنفس المجال: الأوائل فـ Google، وبائعين فدول أخرى.</p>${notLiveF()}
<div class="card"><div class="prog"><i style="width:${r*20}%"></i></div><ul class="log">${['كنقلبو فـ Google على الأوائل فالمجال','كنقلبو على بائعين ف دول أخرى','كنحللو الديزاين، التصاور والأزرار','كنقارنو الأثمنة والعروض','كنختارو أقوى ديزاين ونزيدو عليه'].map((t,i)=>`<li class="${i<r?'ok':''}">${t}</li>`).join('')}</ul>
${done?'':`<button class="btn" id="runR" style="margin-top:16px">${r?'كيخدم…':'شوف المثال'}</button>`}</div>
${done?`<div class="comp">${[['أقوى سيت فالمجال فـ Google، فرنسا','ديزاين نقي، تصاور قبل وبعد، حجز فصفحة وحدة','تختار'],['بائع كبير فالإمارات','عروض باكات، آراء بالتصاور، Checkout سريع','كناخدو الباكات'],['بائع فإسبانيا','فيديوهات قصيرة فكل صفحة منتوج','كناخدو الفيديوهات']].map((c,i)=>`<div class="c"><span class="rank">${i+1}</span><div><b>${c[0]}</b><small>${c[1]}</small></div><span class="tag ${i?'wait':'ok'}">${c[2]}</span></div>`).join('')}</div>`:''}
${done?foot(3,'شوف الستور'):`<div class="foot">${back()}<span></span></div>`}`}
function researchView(R){const P=S.pj||{};const L=(t,a)=>a&&a.length?`<div><b>${t}</b><ul class="rl">${a.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:'';
 return `<h2>هادو أقوى المنافسين فمجالك</h2><p class="sub">${esc(R.summary)}</p>
 <div class="comp">${R.competitors.map((c,i)=>`<div class="c rc"><span class="rank">${i+1}</span><div><b><a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(c.name)}</a></b><small>${esc(c.country)}</small><p>${esc(c.strong)}</p>${c.take&&c.take.length?`<ul class="rl">${c.take.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}</div></div>`).join('')}</div>
 <div class="card"><b>الخطة ديال السيت ديالك</b>${R.plan.style?`<p class="sub" style="margin-top:6px">${esc(R.plan.style)}</p>`:''}<div class="plan">${L('الأقسام',R.plan.sections)}${L('العروض والباكات',R.plan.offers)}${L('اللي غادي نزيدو على المنافسين',R.plan.extras)}</div></div>
 ${foot(3,'شوف الستور')}`}
const back=()=>S.step?`<button class="btn ghost" data-step="${S.step-1}">رجع</button>`:'<span></span>';
const foot=(next,label='كمل')=>`<div class="foot">${back()}<button class="btn" data-next="${next}">${label}</button></div>`;
const errBox=()=>err?`<p role="alert" style="color:#d93025;margin-top:14px;font-weight:600">${esc(err)}</p>`:'';

const panels=[
()=>S.proj?understood():
`<h2>عرّف بمشروعك</h2><p class="sub">هضر على مشروعك بحال إلا كتهضر مع صاحبك، وزيد تصاور. حتى حاجة ما خاصها تكون كاملة، الـ AI غادي يسولك على الباقي.</p>
<div class="card"><b>شنو هو المجال ديالك؟</b><div class="niches" style="margin-top:12px">${chips()}</div>
<div class="grid2"><label class="f">سمية المشروع *<input id="biz" value="${esc(S.biz)}" placeholder="${esc(nd().biz)}" autocomplete="organization"></label>
<label class="f">المدينة<input id="city" value="${esc(S.city)}" placeholder="${esc(nd().city)}"></label></div>
<label class="f">رقم الواتساب<input id="phone" inputmode="tel" value="${esc(S.phone)}" placeholder="06 00 00 00 00" autocomplete="tel"></label></div>
<div class="card"><b>سجل أوديو على مشروعك</b><p class="sub" style="margin-top:4px">شنو كتبيع ولا كتقدم، لمن، وفين. دقيقة ولا جوج كافيين.</p>
<div class="rec" style="margin-top:14px"><button class="recbtn ${S.rec===1?'on':''}" id="recB" aria-label="${S.rec===1?'وقف التسجيل':'بدا التسجيل'}"><i></i></button>
${S.rec===1?`<div class="wave">${wave(30,5)}</div><span>${SRC?'كنسمعو ليك':'كيتسجل'} <b data-rectime>0:00</b>، كليكي باش توقف</span>`:audio?`<audio controls src="${audioUrl}" style="max-width:100%"></audio><button class="btn line sm" id="delAudio">مسح</button>`:'<span>كليكي على الزر الأحمر باش تبدا</span>'}</div>
${SRC&&(S.rec===1||S.speech)?`<label class="f">الكلام ديالك، تكتب من الأوديو. تقدر تصلح فيه<textarea id="speech" placeholder="هضر وغادي يتكتب هنا">${esc(S.speech||'')}</textarea></label>${S.speech&&S.rec!==1?'<button class="btn line sm" id="delSpeech">مسح الكلام</button>':''}`:''}
${SRC?'':'<p class="sample">المتصفح ديالك ما كيكتبش الكلام. الأوديو غادي يتسجل، ولا كتب الكلام تحت.</p>'}
<label class="btn line sm" style="margin-top:10px">ولا زيد ملف أوديو<input type="file" id="audioFile" accept="audio/*" hidden></label></div>
<div class="card"><b>زيد تصاور ديال المشروع</b><div class="drop" style="margin-top:12px"><span>تصاور البلاصة، المنتوجات، الفريق (حتى 12)</span><label class="btn ghost">اختار تصاور<input type="file" id="files" accept="image/*" multiple hidden></label></div>
<div class="thumbs">${photos.map(u=>`<img src="${u}" alt="">`).join('')}</div></div>
<label class="f">ولا كتب إلا بغيتي<textarea id="desc" placeholder="زيد أي حاجة نسيتيها فالأوديو">${esc(S.desc)}</textarea></label>
${errBox()}
<div class="foot"><span></span><button class="btn" id="submit1" ${busy?'disabled':''}>${busy||'صيفط المشروع'}</button></div>`,

()=>{const P=S.pj||{},qs=P.analysis_status==='done'&&Array.isArray(P.questions)?P.questions:null;
if(!qs)return `<h2>زوج دقايق ديال الأسئلة</h2><p class="sub">الأسئلة كيوجدهم الـ AI من الأوديو، الكتبة والتصاور ديالك.</p>${statusCard()}<div class="foot">${back()}<span></span></div>`;
return `<h2>زوج دقايق ديال الأسئلة</h2><p class="sub">باقي غير هاد الحوايج باش نبنيو ${esc(P.business_name||bizName())} مزيان.</p>
<div class="ai"><span class="av">AI</span><p>عندي ${qs.length} ديال الأسئلة على المشروع ديالك، وجدتهم من داكشي اللي عطيتيني.</p></div>
<div class="card">${qs.map((q,i)=>`<div class="q"><b>${i+1}. ${esc(q)}</b><textarea id="a${i}" data-a="${i}" placeholder="جاوب هنا">${esc(S.ans[i]||'')}</textarea></div>`).join('')}</div>
${errBox()}
<div class="foot">${back()}<button class="btn" id="submit2" ${busy?'disabled':''}>${busy||'صيفط الأجوبة'}</button></div>`},

()=>{const P=S.pj||{},st=P.research_status,R=P.research;
 if(st==='off'||!S.pj)return exResearch();
 if(R&&st==='done')return researchView(R);
 if(st==='pending')return `<h2>كنقلبو على الأقوى فمجالك</h2><p class="sub">كنقلبو فـ Google وفدول أخرى على اللي كيبيعو أكثر فنفس المجال ديالك، وكنحلو السيتات ديالهم.</p><div class="card think"><div class="spin" aria-hidden="true"></div><div><b>البحث خدام…</b><p class="sub" style="margin-top:4px">كياخد من دقيقة حتى 3 دقايق. خلي الصفحة محلولة.</p></div></div><div class="foot">${back()}<span></span></div>`;
 return `<h2>كنقلبو على الأقوى فمجالك</h2><p class="sub">كنقلبو فـ Google وفدول أخرى على اللي كيبيعو أكثر فنفس المجال ديالك، وكنحلو السيتات ديالهم باش ناخدو الأحسن.</p>
 ${st==='failed'?'<p role="alert" style="color:#d93025;font-weight:600;margin-top:14px">البحث ما خدمش هاد المرة. عاود جرب.</p>':''}${errBox()}
 <div class="foot">${back()}<button class="btn" id="runResearch">${st==='failed'?'عاود البحث':'بدا البحث'}</button></div>`},

()=>S.pj&&S.pj.store?`<h2>الستور ديالك واجد</h2><p class="sub">مبني من البحث على أقوى المنافسين، بسميتك وبثلاث لغات. حلّو فالتليفون ولا البيسي.</p>
<div class="card"><b>${esc(location.host+S.pj.store)}</b><p class="sub" style="margin-top:6px">الأثمنة وشي معلومات مازال مثال حتى تأكدهم. قول لينا فالشات شنو نبدلو.</p>
<div class="acts" style="margin-top:12px"><a class="btn" href="${esc(S.pj.store)}" target="_blank" rel="noopener">حل الستور</a><button class="btn ghost" data-chat>بدل شي حاجة</button></div></div>
${foot(4,'كمل للصفحات والتصاور')}`:`<h2>الستور ديالك</h2><p class="sub">مبني على أقوى ديزاين، بسميتك، معلوماتك، بلاصتك وبالعربية.</p>${notLiveF()}
<div class="browser"><div class="bar"><i></i><i></i><i></i><span>https://${slug()}.wakala-ai.ma</span></div>
<div class="site"><div class="sh"><div class="t"><h3>${esc(nd().biz)}</h3><p>${esc(nd().city)} · ${esc(nd().prod.b[2])}</p><button class="btn sun">${S.niche==='coop'||S.niche==='shop'?'شري دابا':S.niche==='hotel'?'حجز بيت':S.niche==='cafe'?'شوف المنيو':S.niche==='doc'?'حجز موعد':'طلب عرض'}</button></div>${ph('تصويرة واقعية كبيرة كتتوجد من التصاور ديالك',0)}</div>
<div class="secs">${nd().secs.map(s=>`<div><b>${s[0]}</b><span>${s[1]}</span></div>`).join('')}</div></div></div>
<div class="card"><b>داكشي اللي فالستور</b><div class="checks">${['كل الصفحات بالعربية والفرنسية','متناسب مع التليفون والبيسي','Checkout وصفحة الشكر','الطلبات كيتجمعو عندك','البيكسل ديال Meta و TikTok و Snap','الوكالة تقدر تبدل أي حاجة من اللوحة'].map(x=>`<div>${x}</div>`).join('')}</div></div>
${foot(4,'كمل للصفحات والتصاور')}`,

()=>`<h2>${S.niche==='coop'||S.niche==='shop'?'صفحة لكل منتوج':'صفحة لكل خدمة'}</h2><p class="sub">تصاور واقعية 100%: المنتوج وهو كيتستعمل، قبل وبعد.</p>${notLiveF()}
<div class="browser"><div class="bar"><i></i><i></i><i></i><span>https://${slug()}.wakala-ai.ma/p/1</span></div>
<div class="pp"><div class="gal">${ph('تصويرة المنتوج ولا الخدمة',0)}${ph('وهو كيتستعمل',1)}${ph('تفصيل قريب',2)}</div>
<div><h3>${esc(nd().prod.t)}</h3><div class="price">${esc(nd().prod.p)}</div><ul>${nd().prod.b.map(x=>`<li>${x}</li>`).join('')}</ul>
<div class="ba">${ph('<b>قبل</b>',1)}${ph('<b>من بعد</b>',2)}</div>
<button class="btn" style="width:100%;margin-top:14px">${S.niche==='coop'||S.niche==='shop'?'زيد للسلة':'حجز دابا'}</button></div></div></div>
${S.niche==='coop'?`<div class="card"><b>باكات مقترحة</b><div class="checks"><div>باك الشعر: زيت + صابون + مشط، -15%</div><div>باك الهدية: زيت + أملو + علبة</div><div>باك العائلة: 3 زيوت، -20%</div></div></div>`:''}
${foot(5,'كمل للبوسطات')}`,

()=>`<h2>بوسطات إنستغرام كتوقف السكرول</h2><p class="sub">كل بوسط فيه هوك: فالصورة نفسها، ولا فكلمة ولا جملة كتوقف الناس.</p>${notLiveF()}
<div class="posts">${nd().hooks.map((h,i)=>`<div class="post"><div class="ph" style="position:relative">تصويرة واقعية واو<span class="hook">${h}</span></div><div class="cap"><b>${esc(slug())}</b> ${['شوف الفرق براسك','الرابط فالبيو','سول أي واحد جربها'][i]}</div></div>`).join('')}</div>
${foot(6,'كمل للفيديوهات')}`,

()=>`<h2>فيديوهات فيرال بالدارجة</h2><p class="sub">أقوى الفيديوهات الفيرال فآخر 15 يوم فمجالك، معاودين بالمنتوج ولا الخدمة ديالك، والسكريبت بالدارجة كتشوفو قبل ما يتوجد الصوت.</p>${notLiveF()}
<div class="vids">${nd().vid.map((v,i)=>`<div class="vid">${ph('فيديو 9:16',i)}<div><h4>فيديو ${i+1}: ${i?'ترجمة وتعديل':'إعادة بالمنتوج ديالك'}</h4><div class="meta"><span class="tag">المصدر: ${v}</span><span class="tag wait">كيتسنى موافقتك على السكريبت</span></div>
<div class="script">${nd().sc.map((l,j)=>`<div><b>${['الهوك','الوسط','النهاية'][j]}:</b> ${l}</div>`).join('')}</div>
<div class="acts"><button class="btn sm">موافق على السكريبت</button><button class="btn ghost sm" data-chat>بدل السكريبت</button></div></div></div>`).join('')}</div>
<div class="foot">${back()}<span></span></div>`
];

function app(){return `<div class="wrap app">${rail()}<section class="panel">${panels[S.step]()}</section></div>`}

function render(){
 if(S.v!=='home'&&S.v!=='app')S.v='home';
 const m=$('main');m.innerHTML=S.v==='home'?home():app();
 $('authBtns').innerHTML=ME?(ME.role==='admin'?'<a class="btn line sm" href="/admin/wakala">لوحة الوكالة</a>':'')+`<form method="post" action="/wakala/logout" style="display:inline"><input type="hidden" name="_csrf" value="${esc(CSRF)}"><button class="btn line sm">خروج</button></form><button class="btn sm" data-go="app">المشروع ديالي</button>`:'<a class="btn line sm" href="/wakala/login">دخول</a><a class="btn sm" href="/wakala/join">بدا مشروعك</a>';
 document.querySelectorAll('#tabs button,#mtabs button').forEach(b=>b.setAttribute('aria-current',b.dataset.v===S.v));
 $('fab').hidden=S.v!=='app';
 renderChat();save();
}
function renderChat(){$('msgs').innerHTML=(S.chat.length?S.chat:[{t:'مرحبا! قول ليا بالكتبة ولا بالأوديو شنو بغيتي تبدل فالستور، التصاور ولا الفيديوهات.'}]).map(m=>`<div class="m ${m.me?'me':'bot'}">${esc(m.t)}</div>`).join('');$('msgs').scrollTop=1e6;
 $('chatMic').textContent=(srWant&&srFor==='chat')||(rec&&rec.state==='recording'&&recFor==='chat')?'وقف':'أوديو'}
function go(v){if(v==='app'&&!ME){location.href='/wakala/join';return}S.v=v;err='';render();scrollTo({top:0})}
function step(i){S.step=i;S.max=Math.max(S.max,i);err='';render();scrollTo({top:0})}

async function submit1(){
 if(!S.biz.trim()){err='كتب سمية المشروع.';return render()}
 if(!audio&&!files.length&&!S.desc.trim()&&!(S.speech||'').trim()){err='سجل أوديو، زيد تصاور ولا كتب شي حاجة على مشروعك.';return render()}
 if(S.rec===1||srWant){err='وقف التسجيل أولا.';return render()}
 try{
  busy=files.length||audio?'كيتصيفطو الأوديو والتصاور…':'كيتسجل المشروع…';render();
  const fd=new FormData();
  fd.append('niche',S.niche);fd.append('business_name',S.biz.trim());fd.append('city',S.city.trim());fd.append('phone',S.phone.trim());fd.append('description',S.desc.trim());fd.append('questions',JSON.stringify(nd().q));if((S.speech||'').trim())fd.append('transcript',S.speech.trim());
  if(audio){const t=audio.type||'audio/webm';fd.append('audio',audio.name?audio:new File([audio],'audio.'+extOf(t),{type:t}))}
  files.forEach((f,i)=>fd.append('photos',f,f.name||('photo-'+(i+1)+'.'+extOf(f.type||'image/jpeg'))));
  const d=await api('project',fd);
  S.proj={id:d.project.id};S.hasAudio=d.project.has_audio;S.nPhotos=d.project.photos;S.ans={};applyProject(d.project);busy='';step(0);poll();
 }catch(e){busy='';err='ما تسجلش: '+(e.message||e);render()}
}
async function submit2(){
 try{busy='كيتصيفطو…';render();
  await api('answers',{id:S.proj.id,answers:S.ans});busy='';step(2);
 }catch(e){busy='';err='ما تصيفطوش: '+(e.message||e);render()}
}
async function sendChat(t){
 S.chat.push({me:1,t});
 if(!S.proj){S.chat.push({t:'صيفط المشروع ديالك فالخطوة 1 أولا، ومن بعد تقدر تطلب التعديلات.'});return renderChat()}
 renderChat();let ok=true;try{const fd=new FormData();fd.append('id',S.proj.id);fd.append('message',t);await api('change',fd)}catch(e){ok=false}
 S.chat.push({t:ok?'تسجل الطلب ديالك ووصل للوكالة. غادي نبدلو ونوريوك قبل ما يتنشر.':'ما تسجلش الطلب، عاود جرب.'});renderChat();save();
}
async function sendChatAudio(b){
 S.chat.push({me:1,t:'رسالة صوتية'});
 if(!S.proj){S.chat.push({t:'صيفط المشروع ديالك فالخطوة 1 أولا، ومن بعد تقدر تطلب التعديلات.'});return renderChat()}
 renderChat();let ok=true;try{const t=b.type||'audio/webm';const fd=new FormData();fd.append('id',S.proj.id);fd.append('audio',new File([b],'change.'+extOf(t),{type:t}));await api('change',fd)}catch(e){ok=false}
 S.chat.push({t:ok?'وصلنا الأوديو ديالك وتسجل الطلب.':'ما تسجلش الأوديو، عاود جرب.'});renderChat();save();
}
async function restore(){
 if(!ME||ME.role!=='client')return;
 try{const d=await api('state');const p=d.project;
  if(!p){if(S.proj){S.proj=null;S.step=0;S.max=0;render()}return}
  if(!S.proj||S.proj.id!==p.id){S.proj={id:p.id};S.niche=N[p.niche]?p.niche:S.niche;S.biz=p.business_name;S.city=p.city||'';S.phone=p.phone||'';S.desc=p.description||'';S.ans=p.answers||{};S.hasAudio=p.has_audio;S.nPhotos=p.photos;
   const st=p.stage==='questions'?0:2;S.step=st;S.max=Math.max(S.max,st)}
  applyProject(p);render();poll();pollR();
 }catch(e){}
}

function addPhotos(list){[...list].slice(0,12-files.length).forEach(f=>{if(f.size>25*1048576){err='تصويرة كبيرة بزاف (أكثر من 25 ميغا).';return}files.push(f);photos.push(URL.createObjectURL(f))});render()}

document.addEventListener('click',async e=>{
 const t=e.target.closest('button,[data-go]');if(!t)return;
 if(t.id==='goHome')return go('home');
 if(t.dataset.v)return go(t.dataset.v);
 if(t.dataset.go)return go(t.dataset.go);
 if(t.dataset.scroll)return $(t.dataset.scroll)?.scrollIntoView({behavior:'smooth'});
 if(t.dataset.ex){if(!S.proj){S.niche=t.dataset.ex;S.ans={}}S.research=0;S.step=0;return go('app')}
 if(t.id==='heroMic'||t.id==='recB'){return S.rec===1?stopRec():startRec('intake')}
 if(t.id==='heroGo'){S.desc=$('heroIn').value;S.step=0;return go('app')}
 if(t.id==='delAudio'){audio=null;S.rec=0;return render()}
 if(t.id==='delSpeech'){S.speech='';S.rec=0;return render()}
 if(t.dataset.n){if(S.proj)return;S.niche=t.dataset.n;S.ans={};S.research=0;return render()}
 if(t.dataset.next)return step(+t.dataset.next);
 if(t.dataset.step!==undefined)return step(+t.dataset.step);
 if(t.id==='submit1')return submit1();
 if(t.id==='submit2')return submit2();
 if(t.id==='runResearch'){try{const d=await api('research',{id:S.proj.id});applyProject(d.project);render();pollR()}catch(e){err=e.message;render()}return}
 if(t.id==='reAnalyze'){try{const d=await api('analyze',{id:S.proj.id});applyProject(d.project);render();poll()}catch(e){err=e.message;render()}return}
 if(t.id==='newProj'){S.speech='';S.pj=null;S.proj=null;S.step=0;S.max=0;S.ans={};S.chat=[];S.biz='';S.desc='';S.rec=0;audio=null;files=[];photos=[];return render()}
 if(t.id==='runR'&&!S.research){const tick=()=>{S.research++;render();if(S.research<5)setTimeout(tick,600)};return tick()}
 if(t.dataset.chat!==undefined||t.id==='fab'){$('chat').classList.add('open');$('chatIn').focus();return}
 if(t.id==='chatX')return $('chat').classList.remove('open');
 if(t.id==='chatMic'){if((srWant&&srFor==='chat')||(rec&&rec.state==='recording'&&recFor==='chat')){stopRec()}else{await startRec('chat')}return renderChat()}
});
document.addEventListener('submit',async e=>{
 if(e.target.id==='chatF'){e.preventDefault();const v=$('chatIn').value.trim();if(!v)return;$('chatIn').value='';sendChat(v)}
});
document.addEventListener('change',async e=>{
 const t=e.target;
 if(t.id==='files')addPhotos(t.files);
 if(t.id==='audioFile'&&t.files[0]){audio=t.files[0];if(audioUrl)URL.revokeObjectURL(audioUrl);audioUrl=URL.createObjectURL(audio);S.rec=2;render()}
});
document.addEventListener('input',e=>{
 const t=e.target;
 if(t.id==='heroIn'){S.desc=t.value;save()}
 if(['biz','city','phone','desc'].includes(t.id)){S[t.id]=t.value;save();const p=document.querySelector('.rail .proj b');if(p)p.textContent=bizName()}
 if(t.dataset.a!==undefined){S.ans[t.dataset.a]=t.value;save()}
 if(t.id==='speech'){S.speech=t.value;srBase=t.value.trim();save()}
});
if(S.rec===1)S.rec=0;
if(location.hash==='#app'){if(ME)S.v='app';history.replaceState(null,'',location.pathname)}
if(!ME&&S.v==='app')S.v='home';
render();restore();

}
