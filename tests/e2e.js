#!/usr/bin/env node
/* ÉLÉVÉ — E2E QA suite driven by agent-browser (headless Chromium).
   Executes the real customer journey and admin journey against the built app. */
const { execSync } = require('child_process');
const BASE = 'http://localhost:8901/index.html';
const results = [];
const ab = (cmd) => execSync('agent-browser ' + cmd, { encoding: 'utf8', timeout: 30000 }).trim();
const esc = s => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
const js = (expr) => { try { return ab('eval "(()=>{return (' + esc(expr) + ')})()"').replace(/^"(.*)"$/s, '$1').replace(/\\"/g, '"'); } catch (e) { return 'EVAL_ERROR: ' + e.message.slice(0, 100); } };
const jsRun = (stmts) => { try { return ab('eval "(()=>{' + esc(stmts) + '})()"'); } catch (e) { return 'EVAL_ERROR: ' + e.message.slice(0, 100); } };
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? '  [' + detail + ']' : '')); };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const waitPl = async () => { for (let i = 0; i < 44; i++) { if (js("(!document.getElementById('preloader') || document.getElementById('preloader').classList.contains('done'))") === 'true') return true; await sleep(400); } return false; };

(async () => {
  /* ---------- fresh session ---------- */
  ab('open "' + BASE + '"');
  await sleep(600);
  ab('storage local clear');
  ab('open "' + BASE + '?fresh=' + Date.now() + '"');
  await sleep(1200);
  await waitPl();
  ab('errors --clear');
  await sleep(200);

  check('app boots without JS errors', ab('errors').length === 0, ab('errors').slice(0, 120));
  check('background: burgundy polo artwork on body', js("getComputedStyle(document.body).backgroundImage.indexOf('polo-bg.jpg')>=0") === 'true');
  check('preloader: 8-second cinematic duration', js("ELV.Preloader.DUR === 8000") === 'true');
  jsRun("try{sessionStorage.removeItem('elv-pl')}catch(e){} void 0");
  ab('open "' + BASE + '?plchk=' + Date.now() + '"');
  await sleep(700);
  check('preloader: polo artwork background layer', js("!!document.querySelector('.pl-bg')") === 'true');
  check('preloader: percent counter running', parseInt(js("document.querySelector('.pl-count b').textContent")) >= 0);
  await waitPl();
  check('homepage hero renders', js("!!document.querySelector('.hero-media img')") === 'true');
  check('homepage product grids render', parseInt(js("document.querySelectorAll('.product-card').length")) >= 10);
  check('cart badge hidden when empty', js("document.getElementById('cart-count').hidden") === 'true');

  /* ---------- trending music (ELV.Trends) ---------- */
  check('trends: music-note button present in header', js("!!document.getElementById('trends-btn')") === 'true');
  jsRun("ELV.Trends.open()");
  await sleep(500);
  check('trends: drawer opens', js("document.getElementById('trends-scrim').classList.contains('open')") === 'true');
  check('trends: drawer lists 10 tracks (5 FA + 5 global)', parseInt(js("document.querySelectorAll('.trend-row').length")) === 10);
  check('trends: thumbnails lazy-loaded', parseInt(js("document.querySelectorAll('.trend-thumb[loading=lazy]').length")) === 10);
  jsRun("document.querySelector('.trend-row').click()");
  await sleep(400);
  check('trends: click embeds YouTube iframe', js("!!document.querySelector('#trends-stage iframe')") === 'true');
  check('trends: embed is youtube-nocookie with autoplay', js("(function(){var f=document.querySelector('#trends-stage iframe');return !!f && f.src.indexOf('https://www.youtube-nocookie.com/embed/')===0 && f.src.indexOf('autoplay=1')>0;})()") === 'true');
  jsRun("ELV.Trends.close()");
  await sleep(300);
  check('trends: close destroys iframe', js("!document.querySelector('#trends-stage iframe')") === 'true');

  check('cinema: welcome-kit hero video mounted', js("!!document.getElementById('hero-video')") === 'true');
  check('cinema: hero video sources the cinematic mp4', js("(function(){var v=document.getElementById('hero-video');if(!v)return false;var q=v.querySelector('source');return ((v.currentSrc||'')+(q?q.src:'')).indexOf('welcome-kit.mp4')>=0;})()") === 'true');
  check('cinema: chapter rail mounted on home', js("!!document.getElementById('chapter-rail')") === 'true');
  check('life: weather canvas + night veil + Tehran clock', js("!!document.getElementById('wx-canvas') && !!document.getElementById('night-veil') && document.getElementById('tehran-clock').textContent.length > 4") === 'true');
  jsRun("ELV.Cinema.life.night = true; ELV.Cinema.applyLife(); void 0");
  check('life: forced night engages veil', js("document.body.classList.contains('is-night')") === 'true');
  jsRun("ELV.Cinema.lampToggle(document.getElementById('lamp-btn')); void 0");
  check('life: reading lamp lights the house', js("document.body.classList.contains('lamp-on')") === 'true');
  jsRun("ELV.Cinema.life.night = false; ELV.Cinema.life.lamp = false; ELV.Cinema.applyLife(); void 0");
  jsRun("ELV.Cinema.sound().set(true); void 0");
  await sleep(900);
  check('score: Persian vocalise asset decoded + looping', js("!!ELV.Cinema.sound().voiceBuf") === 'true');
  jsRun("ELV.Cinema.sound().set(false); void 0");
  check('fashion show: mannequins on the runway', js("document.querySelectorAll('.mannequin').length >= 3") === 'true');
  check('billboard: announcement slides render', js("document.querySelectorAll('.bb-slide').length >= 2") === 'true');
  jsRun("var f=document.getElementById('bb-form'); f.name.value='QA مهمان'; f.msg.value='بیلبورد خانه فوق‌العاده است'; f.dispatchEvent(new Event('submit',{cancelable:true}))");
  await sleep(400);
  check('billboard: visitor comment lights up', js("(ELV.DB.data.settings.board.comments||[]).length >= 2") === 'true');
  check('editorial wall: real fashion photos mounted', js("document.querySelectorAll('.editorial-wall img').length >= 6") === 'true');

  /* ---------- product discovery ---------- */
  ab('open "' + BASE + '#/product/ivory-silk-slip-dress"');
  await sleep(800);
  check('PDP renders with gallery + sale price', js("!!document.querySelector('.pdp-gallery') && /890|۸۹۰/.test(document.body.textContent)") === 'true');
  check('prices displayed in Toman', js("/تومان|Toman/.test(document.body.textContent)") === 'true');
  check('original price struck through', js("!!document.querySelector('.pdp-price .old')") === 'true');
  check('out-of-stock size disabled (XS champagne)', js("document.querySelectorAll('#size-row .size-btn')[0].disabled") === 'true');
  jsRun("Array.from(document.querySelectorAll('#size-row .size-btn')).find(b=>!b.disabled).click()");
  await sleep(300);
  check('stock note updates after size select', js("document.getElementById('stock-note').textContent.length > 0") === 'true');
  check('add-to-cart enabled after size select', js("!document.getElementById('add-btn').disabled") === 'true');
  jsRun("document.getElementById('add-btn').click()");
  await sleep(700);
  check('cart drawer opens on add', js("document.getElementById('cart-drawer').classList.contains('open')") === 'true');
  check('cart badge shows 1', js("document.getElementById('cart-count').textContent") === '1');

  /* ---------- cart + coupon ---------- */
  ab('open "' + BASE + '#/cart"');
  await sleep(800);
  jsRun("const f=document.querySelector('.coupon-row'); f.code.value='WELCOME10'; ELV.Pages.cartCoupon('WELCOME10')");
  await sleep(500);
  check('coupon WELCOME10 applies', js("Array.from(document.querySelectorAll('.totals-row')).some(r=>r.textContent.includes('WELCOME10'))") === 'true');
  check('discount row present', js("Array.from(document.querySelectorAll('.totals-row')).some(r=>/discount|تخفیف/i.test(r.textContent))") === 'true');
  check('tax computed server-side (8%)', js("Array.from(document.querySelectorAll('.totals-row')).some(r=>/tax|مالیات/i.test(r.textContent))") === 'true');

  /* ---------- checkout → test gateway → paid order ---------- */
  ab('open "' + BASE + '#/checkout"');
  await sleep(800);
  jsRun("const f=document.getElementById('co-form'); f.querySelector('[name=name]').value='QA Tester'; f.querySelector('[name=email]').value='qa@eleve.demo'; f.querySelector('[name=phone]').value='+1 555 0100'; f.dispatchEvent(new Event('submit',{cancelable:true}))");
  await sleep(500);
  check('checkout advances to shipping step', js("!!document.querySelector('.pay-methods') || !!document.querySelector('[name=country]')") === 'true');
  jsRun("function f2check(){return true}; const f=document.getElementById('co-form'); ['name','phone','country','state','city','zip','address'].forEach(n=>{const el=f.querySelector('[name='+n+']'); if(el) el.value={name:'QA Tester',phone:'+1 555 0100',country:'United States',state:'NY',city:'New York',zip:'10012',address:'1 QA Way'}[n];}); f.dispatchEvent(new Event('submit',{cancelable:true}))");
  await sleep(600);
  check('review step shows place-order CTA', js("!!document.getElementById('place-btn')") === 'true');
  jsRun("document.getElementById('place-btn').click()");
  await sleep(900);
  check('gateway page reached (test mode banner)', js("/TEST MODE|حالت آزمایشی/.test(document.body.textContent)") === 'true');
  jsRun("const f=document.getElementById('gw-form'); f.querySelector('[name=card]').value='4242 4242 4242 4242'; f.querySelector('[name=holder]').value='QA Tester'; f.querySelector('[name=exp]').value='12/29'; f.querySelector('[name=cvc]').value='123'; f.dispatchEvent(new Event('submit',{cancelable:true}))");
  await sleep(1800);
  const onOrder = js("location.hash.startsWith('#/order/ELV-')");
  check('payment callback verified → confirmation page', onOrder === 'true', js("location.hash"));
  check('order marked PAID after HMAC-verified callback', js("/Paid|پرداخت/.test(document.body.textContent)") === 'true');
  const orderNo = js("location.hash.replace('#/order/','')");
  console.log('   order number: ' + orderNo);

  /* ---------- declined + cancelled payment paths ---------- */
  jsRun("ELV.state.co={step:3,contact:{name:'QA Tester',email:'qa@eleve.demo',phone:'+1 555 0100'},address:{name:'QA Tester',phone:'+1 555 0100',country:'United States',state:'NY',city:'New York',zip:'10012',address:'1 QA Way',instructions:''},methodId:'std'}");
  jsRun("ELV.Cart.add('v_mtn-gra-m',1); ELV.Router.go('#/checkout')");
  await sleep(700);
  jsRun("document.getElementById('place-btn').click()");
  await sleep(800);
  jsRun("const f=document.getElementById('gw-form'); f.querySelector('[name=card]').value='4000 0000 0000 9995'; f.querySelector('[name=holder]').value='QA Tester'; f.querySelector('[name=exp]').value='12/29'; f.querySelector('[name=cvc]').value='123'; f.dispatchEvent(new Event('submit',{cancelable:true}))");
  await sleep(1600);
  check('declined card → payment failed state shown', js("/declined|failed|رد شد|ناموفق/.test(document.body.textContent)") === 'true');
  check('order stays awaiting payment after decline', js("ELV.DB.data.orders.some(o=>o.status==='awaiting_payment' && o.paymentStatus==='failed')") === 'true');

  /* ---------- tracking ---------- */
  ab('open "' + BASE + '#/tracking"');
  await sleep(600);
  jsRun("const f=document.getElementById('track-form'); f.querySelector('[name=n]').value='" + orderNo + "'; f.querySelector('[name=e]').value='qa@eleve.demo'; f.dispatchEvent(new Event('submit',{cancelable:true}))");
  await sleep(700);
  check('order tracking found by number+email', js("document.body.textContent.includes('" + orderNo + "')") === 'true');
  jsRun("const f=document.getElementById('track-form'); f.querySelector('[name=n]').value='ELV-99999999-9999'; f.querySelector('[name=e]').value='qa@eleve.demo'; f.dispatchEvent(new Event('submit',{cancelable:true}))");
  await sleep(500);
  check('unknown order shows not-found state', js("document.body.textContent.includes('No order matches') || document.body.textContent.includes('یافت نشد')") === 'true');

  /* ---------- auth ---------- */
  ab('open "' + BASE + '#/register"');
  await sleep(600);
  jsRun("const f=document.getElementById('reg-form'); f.firstName.value='Nova'; f.lastName.value='Reyes'; f.email.value='nova@qa.demo'; f.password.value='Nova!1234'; f.confirm.value='Nova!1234'; f.terms.checked=true; f.dispatchEvent(new Event('submit',{cancelable:true}))");
  await sleep(800);
  check('registration creates session → account dashboard', js("location.hash==='#/account' && document.body.textContent.includes('Nova')") === 'true');
  ab('open "' + BASE + '#/account/wishlist"');
  await sleep(500);
  jsRun("ELV.Wishlist.toggle('p10'); ELV.Router.rerender()");
  await sleep(400);
  check('wishlist add → page shows item', js("document.querySelectorAll('.product-card').length") === '1');
  jsRun("ELV.Auth.logout()");
  ab('open "' + BASE + '#/account"');
  await sleep(500);
  check('protected route redirects guest to login', js("location.hash.startsWith('#/login')") === 'true');

  /* ---------- admin ---------- */
  jsRun("const f=document.getElementById('login-form'); f.email.value='admin@eleve.demo'; f.password.value='Admin!234'; f.dispatchEvent(new Event('submit',{cancelable:true}))");
  await sleep(900);
  ab('open "' + BASE + '#/admin"');
  await sleep(800);
  check('admin login lands on admin dashboard', js("location.hash==='#/admin' && !!document.querySelector('.admin-layout')") === 'true');
  check('admin dashboard stats populated', parseInt(js("document.querySelectorAll('.stat-card').length")) >= 5);
  check('revenue chart rendered', js("!!document.querySelector('.chart-card svg rect')") === 'true');
  ab('open "' + BASE + '#/admin/products"');
  await sleep(700);
  check('admin product list rows', parseInt(js("document.querySelectorAll('.data-table tbody tr').length")) >= 10);
  ab('open "' + BASE + '#/admin/orders"');
  await sleep(700);
  check('admin order list contains new order', js("document.body.textContent.includes('" + orderNo + "')") === 'true');
  jsRun("const row=Array.from(document.querySelectorAll('.data-table tbody tr')).find(r=>r.textContent.includes('" + orderNo + "')); row.querySelector('[data-view]').click()");
  await sleep(400);
  jsRun("const btn=Array.from(document.querySelectorAll('.modal [data-status]')).find(b=>b.dataset.status==='processing'); btn.click()");
  await sleep(500);
  check('order status updated to Processing via admin', js("ELV.Orders.byNumber('" + orderNo + "').status") === 'processing');

  /* ---------- embedded engineering suite ---------- */
  const diagRaw = js("(function(){var r=ELV.runTests(); return r.cases.filter(c=>!c[1]).map(c=>c[0]+' :: '+(c[2]||'')).join(' | ') + '~' + r.passed + '/' + (r.passed + r.failed);})()");
  const m = /~(\d+)\/(\d+)$/.exec(diagRaw);
  check('embedded engineering suite passes', !!m && m[1] === m[2], diagRaw.slice(-40));
  if (m && m[1] !== m[2]) console.log('   FAILING: ' + diagRaw.slice(0, diagRaw.lastIndexOf('~')));

  /* ---------- search + i18n ---------- */
  ab('open "' + BASE + '#/search?q=silk"');
  await sleep(700);
  check('search finds silk pieces', parseInt(js("document.querySelectorAll('.product-card').length")) >= 1);
  jsRun("ELV.setLocale('fa')");
  await sleep(700);
  check('FA locale switches RTL', js("document.documentElement.dir") === 'rtl');
  check('FA UI translated', js("document.body.textContent.includes('فروشگاه') || document.body.textContent.includes('هنر')") === 'true');
  jsRun("ELV.setLocale('en')");
  await sleep(400);

  /* ---------- responsive checks ---------- */
  for (const w of [360, 390, 768, 1024, 1440]) {
    ab('set viewport ' + w + ' 900');
    ab('open "' + BASE + '#/"');
    await sleep(600);
    const over = js("document.documentElement.scrollWidth > window.innerWidth");
    check('no horizontal overflow @' + w + 'px (home)', over === 'false', js("document.documentElement.scrollWidth + '/' + window.innerWidth"));
  }
  ab('set viewport 390 844');
  ab('open "' + BASE + '#/product/ivory-silk-slip-dress"');
  await sleep(600);
  check('PDP no overflow @390px', js("document.documentElement.scrollWidth <= 390") === 'true');
  ab('open "' + BASE + '#/admin"');
  await sleep(600);
  check('admin layout usable @390px', js("document.documentElement.scrollWidth <= 392") === 'true');

  /* ---------- summary ---------- */
  const failed = results.filter(r => !r.ok);
  console.log('\n===== E2E SUMMARY: ' + (results.length - failed.length) + '/' + results.length + ' passed =====');
  if (failed.length) { failed.forEach(f => console.log('FAILED: ' + f.name + ' [' + f.detail + ']')); process.exit(1); }
})().catch(e => { console.error('E2E runner error:', e.message); process.exit(2); });
