/* ================= همسة — app ================= */
(function(){
'use strict';
const CFG = window.HAMSA_CONFIG || {};
const APP = { name: CFG.appName || 'همسة', nameLatin: 'Hamsa', version: '1.2.0',
  tagline: 'رسايل من غير اسم، واختبار يقولك مين بيعرفك بجد.' };
/* النسخة بتتقرا من ملف التحديث نفسه (app-update.json) — مصدر واحد، ومفيش رقم مكتوب بالإيد */
function verFromApk(u){ const m = String(u || '').match(/(\d+\.\d+\.\d+)/); return m ? m[1] : ''; }
(function syncVersion(){
  if (!location.protocol.startsWith('http')) return;
  fetch('app-update.json?_=' + Date.now(), { cache: 'no-store' })
    .then(function(r){ return r.ok ? r.json() : null; })
    .then(function(d){
      const a = (d && d.android) || {};
      const v = a.version || verFromApk(a.apkUrl);
      const code = parseInt(a.versionCode || a.minVersionCode || 0, 10) || 0;
      if (!v && !code) return;
      if (v) APP.version = v;
      if (code) APP.versionCode = code;
      if (a.apkUrl) APP.apkUrl = a.apkUrl;
      if (location.hash.indexOf('/about') >= 0) render();
    })
    .catch(function(){});
})();
const DEMO = !CFG.supabaseUrl;
const api = DEMO ? new window.LocalAPI() : new window.SupabaseAPI(CFG);
const QS = window.HAMSA_QUESTIONS || [];
const S = { me: null, unread: 0, create: null, play: null, authErr: '', publicSent: null, lastUser: '', imgFile: null, imgData: '', staff: false, adminQ: '', adminRows: null };
const el = (id) => document.getElementById(id);
function device(){
  try {
    let t = localStorage.getItem('hamsa_device');
    if (!t) { t = 'd' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); localStorage.setItem('hamsa_device', t); }
    return t;
  } catch(e){ return 'd_nodevice'; }
}

/* ---------- helpers ---------- */
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* صور الرسايل في باكِت خاص: بنخزّن المسار، والرابط الموقّع بيتجاب وقت العرض */
const IMG_CACHE = {};
function imgPathOf(v){
  const s = String(v || '');
  const i = s.indexOf('/msg/');
  return i >= 0 ? s.slice(i + 5) : s;
}
function loadAiImg(el){
  const base = el.getAttribute('data-aiimg') || '';
  if (!base) return;
  let i = 0;
  const tryOnce = async function(){
    try {
      const u = base + (base.indexOf('?') >= 0 ? '&' : '?') + 'r=' + i;
      const r = await fetch(u, { cache: 'no-store' });
      if (r.status === 200) {
        const b = await r.blob();
        if (b.size > 2000 && b.size !== 83870) {
          el.style.minHeight = ''; el.style.background = '';
          el.src = URL.createObjectURL(b); return;
        }
      }
    } catch(e){}
    i++;
    if (i < 4) { setTimeout(tryOnce, 2500); return; }
    const box = el.closest ? el.closest('.msg-img') : null;
    const cap = box && box.parentElement ? box.parentElement.querySelector('.ctext') : null;
    if (cap) cap.remove();
    if (box) box.outerHTML = '<div class="ctext muted">مش قادر أرسم دلوقتي 😅 جرّب تاني بعد شوية.</div>';
  };
  try {
    el.style.minHeight = '120px';
    el.style.background = 'rgba(0,0,0,.04)';
  } catch(e){}
  tryOnce();
}
function imgTag(v, attrs){
  const s = String(v || '');
  if (/^https?:\/\//i.test(s)) {
    if (/image\.pollinations\.ai/i.test(s)) return '<img data-aiimg="' + esc(s) + '"' + (attrs || '') + ' alt="" loading="lazy">';
    return '<img src="' + esc(s) + '"' + (attrs || '') + ' alt="" loading="lazy">';
  }
  const p = imgPathOf(v);
  if (!p) return '';
  return '<img data-msgimg="' + esc(p) + '"' + (attrs || '') + ' alt="">';
}
async function hydrateImgs(root){
  try { (root || document).querySelectorAll('img[data-aiimg]:not([src])').forEach(function(n){ loadAiImg(n); }); } catch(e){}
  const nodes = (root || document).querySelectorAll('img[data-msgimg]');
  for (let i = 0; i < nodes.length; i++){
    const n = nodes[i], p = n.getAttribute('data-msgimg');
    if (!p || n.getAttribute('src')) continue;
    try {
      const u = IMG_CACHE[p] || (IMG_CACHE[p] = await api.msgSignedUrl(p));
      n.src = u;
    } catch(e){ n.style.display = 'none'; }
  }
}
const nowMs = () => Date.now();
function arNum(n, one, two, few, many){
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return n + ' ' + few;
  return n + ' ' + many;
}
function tookText(sec){
  if (sec === null || sec === undefined) return 'مش مسجل';
  const n = Number(sec) || 0;
  const m = Math.floor(n / 60), ss = n % 60;
  if (m < 1) return ss + ' ثانية';
  return m + ' دقيقة' + (ss ? ' و' + ss + ' ثانية' : '');
}
function timeAgo(iso){
  const d = (nowMs() - new Date(iso).getTime()) / 1000;
  if (d < 60) return 'دلوقتي';
  if (d < 3600) return 'من ' + arNum(Math.floor(d / 60), 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة');
  if (d < 86400) return 'من ' + arNum(Math.floor(d / 3600), 'ساعة', 'ساعتين', 'ساعات', 'ساعة');
  if (d < 86400 * 30) return 'من ' + arNum(Math.floor(d / 86400), 'يوم', 'يومين', 'أيام', 'يوم');
  return new Date(iso).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' });
}
function msgCount(n){ return n === 0 ? 'مفيش رسايل' : n === 1 ? 'رسالة واحدة' : n === 2 ? 'رسالتين' : n + ' رسايل'; }
const TIERS = {
  free:     { label: 'مجاني',   mark: '', cls: 't-free' },
  silver:   { label: 'فضي',     mark: '✦', cls: 't-silver' },
  gold:     { label: 'ذهبي',    mark: '★', cls: 't-gold' },
  platinum: { label: 'بلاتيني', mark: '◆', cls: 't-plat' }
};
const TIER_ORDER = ['free', 'silver', 'gold', 'platinum'];
const TIER_MAX = { free: 500, silver: 800, gold: 1200, platinum: 2000 };
const GRP_MAX = { free: 1, silver: 3, gold: 4, platinum: 10 };
const GRP_MEMBERS_TIERS = ['gold', 'platinum'];
const TITLES = {
  msg_10:     { label: 'مشهور',        how: '١٠ حسابات',  cls: 'tt-1' },
  msg_100:    { label: 'نجم',          how: '100 رسالة',  cls: 'tt-2' },
  msg_500:    { label: 'أسطورة',       how: '500 رسالة',  cls: 'tt-3' },
  age_6m:     { label: 'معانا ٦ شهور', how: '٦ شهور',     cls: 'tt-4' },
  age_1y:     { label: 'سنة معانا',    how: 'سنة',        cls: 'tt-5' },
  age_2y:     { label: 'سنتين معانا',  how: 'سنتين',      cls: 'tt-6' },
  age_5y:     { label: 'خمس سنين',     how: '٥ سنين',     cls: 'tt-7' },
  tier_silver:{ label: 'فضي',          how: 'باقة فضية',  cls: 'tt-silver' },
  tier_gold:  { label: 'ذهبي',         how: 'باقة ذهبية', cls: 'tt-gold' },
  tier_plat:  { label: 'بلاتيني',      how: 'باقة بلاتينية', cls: 'tt-plat' },
  y2027:      { label: '٢٠٢٧',         how: 'تدخل في ٢٠٢٧', cls: 'tt-7' }
};
const FRAME_BASE = 'https://nhwxyyqwpvpimobqpmaa.supabase.co/storage/v1/object/public/avatars/frames/';
const PHOTO_FRAMES = {
  pf_1: { label: 'إطار الأجنحة الذهبية', cls: 'pfi pfi-1', url: FRAME_BASE + 'av_1.png' },
  pf_2: { label: 'إطار التاج الأحمر', cls: 'pfi pfi-2', url: FRAME_BASE + 'av_2.png' },
  pf_3: { label: 'إطار الأجنحة الجليدية', cls: 'pfi pfi-3', url: FRAME_BASE + 'av_3.png' },
  pf_4: { label: 'إطار التنين الذهبي', cls: 'pfi pfi-4', url: FRAME_BASE + 'av_4.png' },
  pf_5: { label: 'إطار النار', cls: 'pfi pfi-5', url: FRAME_BASE + 'av_5.png' },
  pf_6: { label: 'إطار التاج الجليدي', cls: 'pfi pfi-6', url: FRAME_BASE + 'av_6.png' },
  pf_7: { label: 'إطار الغار الذهبي', cls: 'pfi pfi-7', url: FRAME_BASE + 'av_7.png' },
  pf_8: { label: 'إطار الأغصان البنفسجية', cls: 'pfi pfi-8', url: FRAME_BASE + 'av_08.png' },
  pf_9: { label: 'إطار الهالة', cls: 'pfi pfi-9', url: FRAME_BASE + 'av_9.png' },
  pf_10: { label: 'إطار الطاووس', cls: 'pfi pfi-10', url: FRAME_BASE + 'av_10.png' },
  pf_11: { label: 'إطار البرق', cls: 'pfi pfi-11', url: FRAME_BASE + 'av_11.png' },
  pf_12: { label: 'إطار الهلال', cls: 'pfi pfi-12', url: FRAME_BASE + 'av_12.png' },
  pf_13: { label: 'إطار الزهور', cls: 'pfi pfi-13', url: FRAME_BASE + 'av_13.png' },
  pfx_1: { label: 'إطار تركواز 1', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_01.webp', grant: true },
  pfx_2: { label: 'إطار ليموني 1', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_02.webp', grant: true },
  pfx_3: { label: 'إطار فضي 1', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_03.webp', grant: true },
  pfx_4: { label: 'إطار فضي 2', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_04.webp', grant: true },
  pfx_5: { label: 'إطار فضي 3', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_05.webp', grant: true },
  pfx_6: { label: 'إطار سماوي 1', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_06.webp', grant: true },
  pfx_7: { label: 'إطار فضي 4', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_07.webp', grant: true },
  pfx_8: { label: 'إطار أخضر 1', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_08.webp', grant: true },
  pfx_9: { label: 'إطار برتقالي 1', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_09.webp', grant: true },
  pfx_10: { label: 'إطار ليموني 2', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_10.webp', grant: true },
  pfx_11: { label: 'إطار أخضر 2', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_11.webp', grant: true },
  pfx_12: { label: 'إطار وردي 1', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_12.webp', grant: true },
  pfx_13: { label: 'إطار فضي 5', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_13.webp', grant: true },
  pfx_14: { label: 'إطار أخضر 3', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_14.webp', grant: true },
  pfx_15: { label: 'إطار فضي 6', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_15.webp', grant: true },
  pfx_16: { label: 'إطار ليموني 3', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_16.webp', grant: true },
  pfx_17: { label: 'إطار أخضر 4', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_17.webp', grant: true },
  pfx_18: { label: 'إطار أخضر 5', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_18.webp', grant: true },
  pfx_19: { label: 'إطار سماوي 2', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_19.webp', grant: true },
  pfx_20: { label: 'إطار فضي 7', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_20.webp', grant: true },
  pfx_21: { label: 'إطار تركواز 2', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_21.webp', grant: true },
  pfx_22: { label: 'إطار تركواز 3', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_22.webp', grant: true },
  pfx_23: { label: 'إطار ناري 1', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_23.webp', grant: true },
  pfx_24: { label: 'إطار فضي 8', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_24.webp', grant: true },
  pfx_25: { label: 'إطار بنفسجي 1', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_25.webp', grant: true },
  pfx_26: { label: 'إطار فضي 9', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_26.webp', grant: true },
  pfx_27: { label: 'إطار برتقالي 2', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_27.webp', grant: true },
  pfx_28: { label: 'إطار برتقالي 3', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_28.webp', grant: true },
  pfx_29: { label: 'إطار برتقالي 4', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_29.webp', grant: true },
  pfx_30: { label: 'إطار فضي 10', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_30.webp', grant: true },
  pfx_31: { label: 'إطار فضي 11', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_31.webp', grant: true },
  pfx_32: { label: 'إطار فضي 12', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_32.webp', grant: true },
  pfx_33: { label: 'إطار ليموني 4', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_33.webp', grant: true },
  pfx_34: { label: 'إطار وردي 2', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_34.webp', grant: true },
  pfx_35: { label: 'إطار فضي 13', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_35.webp', grant: true },
  pfx_36: { label: 'إطار فضي 14', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_36.webp', grant: true },
  pfx_37: { label: 'إطار فضي 15', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_37.webp', grant: true },
  pfx_38: { label: 'إطار ليموني 5', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_38.webp', grant: true },
  pfx_39: { label: 'إطار فضي 16', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_39.webp', grant: true },
  pfx_40: { label: 'إطار فضي 17', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_40.webp', grant: true },
  pfx_41: { label: 'إطار وردي 3', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_41.webp', grant: true },
  pfx_42: { label: 'إطار فضي 18', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_42.webp', grant: true },
  pfx_43: { label: 'إطار فضي 19', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_43.webp', grant: true },
  pfx_44: { label: 'إطار فضي 20', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_44.webp', grant: true },
  pfx_45: { label: 'إطار وردي 4', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_45.webp', grant: true },
  pfx_46: { label: 'إطار ذهبي 1', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_46.webp', grant: true },
  pfx_47: { label: 'إطار بنفسجي 2', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_47.webp', grant: true },
  pfx_48: { label: 'إطار سماوي 3', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_48.webp', grant: true },
  pfx_49: { label: 'إطار فضي 21', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_49.webp', grant: true },
  pfx_50: { label: 'إطار فضي 22', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_50.webp', grant: true },
  pfx_51: { label: 'إطار برتقالي 5', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_51.webp', grant: true },
  pfx_52: { label: 'إطار ذهبي 2', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_52.webp', grant: true },
  pfx_53: { label: 'إطار فضي 23', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_53.webp', grant: true },
  pfx_54: { label: 'إطار أخضر 6', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_54.webp', grant: true },
  pfx_55: { label: 'إطار فضي 24', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_55.webp', grant: true },
  pfx_56: { label: 'إطار بنفسجي 3', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_56.webp', grant: true },
  pfx_57: { label: 'إطار برتقالي 6', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_57.webp', grant: true },
  pfx_58: { label: 'إطار برتقالي 7', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_58.webp', grant: true },
  pfx_59: { label: 'إطار ذهبي 3', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_59.webp', grant: true },
  pfx_60: { label: 'إطار بنفسجي 4', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_60.webp', grant: true },
  pfx_61: { label: 'إطار سماوي 4', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_61.webp', grant: true },
  pfx_62: { label: 'إطار فضي 25', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_62.webp', grant: true },
  pfx_63: { label: 'إطار فضي 26', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_63.webp', grant: true },
  pfx_64: { label: 'إطار تركواز 4', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_64.webp', grant: true },
  pfx_65: { label: 'إطار سماوي 5', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_65.webp', grant: true },
  pfx_66: { label: 'إطار فضي 27', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_66.webp', grant: true },
  pfx_67: { label: 'إطار سماوي 6', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_67.webp', grant: true },
  pfx_68: { label: 'إطار أحمر 1', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_68.webp', grant: true },
  pfx_69: { label: 'إطار برتقالي 8', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_69.webp', grant: true },
  pfx_70: { label: 'إطار برتقالي 9', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_70.webp', grant: true },
  pfx_71: { label: 'إطار برتقالي 10', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_71.webp', grant: true },
  pfx_72: { label: 'إطار ذهبي 4', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_72.webp', grant: true },
  pfx_73: { label: 'إطار بنفسجي 5', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_73.webp', grant: true },
  pfx_74: { label: 'إطار أخضر 7', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_74.webp', grant: true },
  pfx_75: { label: 'إطار أخضر 8', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_75.webp', grant: true },
  pfx_76: { label: 'إطار سماوي 7', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_76.webp', grant: true },
  pfx_77: { label: 'إطار برتقالي 11', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_77.webp', grant: true },
  pfx_78: { label: 'إطار سماوي 8', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_78.webp', grant: true },
  pfx_79: { label: 'إطار سماوي 9', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_79.webp', grant: true },
  pfx_80: { label: 'إطار أخضر 9', cls: 'pfi pfx', url: FRAME_BASE + 'hd/f_80.webp', grant: true },
  pm_1: { label: 'إطار الألماظ', cls: 'pfi pfx pfm', url: FRAME_BASE + 'premium/pm_1_v3.webp', grant: true, premium: true },
  pm_2: { label: 'إطار التاج الذهبي', cls: 'pfi pfx pfm', url: FRAME_BASE + 'premium/pm_2_v3.webp', grant: true, premium: true },
};
const NAME_FRAMES = {
  nf_1: { label: 'إطار 1', cls: 'nfi nfi-1', url: FRAME_BASE + 'name_1.png' },
  nf_2: { label: 'إطار 2', cls: 'nfi nfi-2', url: FRAME_BASE + 'name_2.png' },
  nf_3: { label: 'إطار 3', cls: 'nfi nfi-3', url: FRAME_BASE + 'name_3.png' },
  nf_4: { label: 'إطار 4', cls: 'nfi nfi-4', url: FRAME_BASE + 'name_4.png' },
  nf_5: { label: 'إطار 5', cls: 'nfi nfi-5', url: FRAME_BASE + 'name_5.png' },
  nf_6: { label: 'إطار 6', cls: 'nfi nfi-6', url: FRAME_BASE + 'name_6.png' },
  nf_7: { label: 'إطار 7', cls: 'nfi nfi-7', url: FRAME_BASE + 'name_7.png' },
  nf_8: { label: 'إطار 8', cls: 'nfi nfi-8', url: FRAME_BASE + 'name_8.png' }
};
const USER_COLORS = {
  uc_a: { label: 'بنفسجي', cls: 'uc-a' },
  uc_b: { label: 'وردي',   cls: 'uc-b' },
  uc_c: { label: 'تركواز', cls: 'uc-c' },
  uc_d: { label: 'ذهبي',   cls: 'uc-d' },
  uc_e: { label: 'أسود',   cls: 'uc-e' }
};
const FRAME_HOW = {
  pf_1:'جايزة خاصة',
  pf_2:'جايزة خاصة',
  pf_3:'جايزة خاصة',
  pf_4:'جايزة خاصة',
  pf_5:'جايزة خاصة',
  pf_6:'جايزة خاصة',
  pf_7:'جايزة خاصة',
  pf_8:'جايزة خاصة',
  pf_9:'جايزة خاصة',
  pf_10:'جايزة خاصة',
  pf_11:'جايزة خاصة',
  pf_12:'جايزة خاصة',
  pf_13:'جايزة خاصة',
  nf_1:'جايزة خاصة',
  nf_2:'جايزة خاصة',
  nf_3:'جايزة خاصة',
  nf_4:'جايزة خاصة',
  nf_5:'جايزة خاصة',
  nf_6:'جايزة خاصة',
  nf_7:'جايزة خاصة',
  nf_8:'جايزة خاصة',
  uc_a:'بالباقة الفضية',
  uc_b:'بالباقة الذهبية',
  uc_c:'بالباقة الذهبية',
  uc_d:'بالباقة البلاتينية',
  uc_e:'بالباقة البلاتينية'
};
function itemLabel(id){
  if (TITLES[id]) return 'لقب «' + TITLES[id].label + '»';
  if (PHOTO_FRAMES[id]) return 'إطار صورة «' + PHOTO_FRAMES[id].label + '»';
  if (NAME_FRAMES[id]) return 'إطار اسم «' + NAME_FRAMES[id].label + '»';
  if (USER_COLORS[id]) return 'لون يوزرنيم «' + USER_COLORS[id].label + '»';
  return null;
}
const SOCIAL_ROWS = [
  { label: 'قناة الواتساب', icon: '💬', url: 'https://whatsapp.com/channel/0029Vb9CpGqEawdmey6Evp2J' }
];
const SUB_WA = '201270401031';
const PLAN_LIMITS = {
  free:     { chars: TIER_MAX.free,     groups: GRP_MAX.free,     chQ: 20, chP: 2, members: false },
  silver:   { chars: TIER_MAX.silver,   groups: GRP_MAX.silver,   chQ: 50, chP: 5, members: false },
  gold:     { chars: TIER_MAX.gold,     groups: GRP_MAX.gold,     chQ: 50, chP: 5, members: true },
  platinum: { chars: TIER_MAX.platinum, groups: GRP_MAX.platinum, chQ: 50, chP: 5, members: true }
};
// المواصفات والمميزات بيتولدوا من نفس الأرقام، مفيش نص مكتوب مرتين
function planSpecs(id){
  const l = PLAN_LIMITS[id] || PLAN_LIMITS.free;
  return [
    { k: 'حد الرسالة', v: l.chars + ' حرف' },
    { k: 'عدد الجروبات', v: l.groups === 1 ? 'جروب واحد' : l.groups + ' جروبات' },
    { k: 'التحدي', v: l.chQ + ' سؤال · ' + l.chP + ' لاعبين' },
    { k: 'قائمة الأعضاء في الجروب', v: l.members ? 'الأسماء ظاهرة' : 'العدد بس' }
  ];
}
const PLAN_ORDER = ['free', 'silver', 'gold', 'platinum'];
function planPerks(id){
  const l = PLAN_LIMITS[id] || PLAN_LIMITS.free;
  const pi = Math.max(0, PLAN_ORDER.indexOf(id));
  const b = PLAN_LIMITS[PLAN_ORDER[Math.max(0, pi - 1)]] || PLAN_LIMITS.free;
  const notes = (PLANS.filter(function(x){ return x.id === id; })[0] || {}).notes || [];
  const out = notes.slice();
  if (l.chars > b.chars) out.push('رسايل لحد ' + l.chars + ' حرف بدل ' + b.chars);
  if (l.groups > b.groups) out.push((l.groups === 1 ? 'جروب واحد' : l.groups + ' جروبات') + ' بدل ' + (b.groups === 1 ? 'جروب واحد' : b.groups + ' جروبات'));
  if (l.chQ > b.chQ || l.chP > b.chP) {
    const bits = [];
    if (l.chQ > b.chQ) bits.push('تحدي من ' + (b.chQ + 1) + ' لـ ' + l.chQ + ' سؤال بدل ' + b.chQ);
    if (l.chP > b.chP) bits.push('تحدي لحد ' + l.chP + ' لاعبين بدل ' + b.chP);
    out.push(bits.join(' و'));
  }
  if (l.members && !b.members) out.push('تشوف مين الأعضاء في الجروبات (مش العدد بس)');
  return out;
}
const PLANS = [
  { id: 'silver', label: 'الباقة الفضية', price: 50, notes: [
    'اسم «همسة» يتشال من صفحتك',
    'ثيمات ألوان لصفحتك',
    'لقب «فضي» في حقيبتك'
  ] },
  { id: 'gold', label: 'الباقة الذهبية', price: 150, notes: [
    'كل مزايا الباقة الفضية',
    'لينك صفحتك باسمك انت بدل الاسم التلقائي',
    'تغيير اسم همسة AI في شاتك',
    'لقب «ذهبي» في حقيبتك'
  ] },
  { id: 'platinum', label: 'الباقة البلاتينية', price: 300, notes: [
    'كل مزايا الباقة الذهبية',
    'تغيير اسم همسة AI وصورته',
    'ألقاب وإطارات مميزة في حقيبتك',
    'أولوية في المسابقات والجوائز',
    'لقب «بلاتيني» في حقيبتك'
  ] }
];
PLANS.forEach(function(p){ p.perks = planPerks(p.id); p.specs = planSpecs(p.id); });
const SOC_LABELS = { friends: 'الأصدقاء', followers: 'متابعين', following: 'بيتابع' };
function socStats(soc, username, canSee){
  const cell = (key, label, val) => {
    const inner = '<b>' + (val || 0) + '</b><span>' + label + '</span>';
    if (!canSee) return '<div class="stat">' + inner + '</div>';
    return '<div class="stat" style="cursor:pointer" onclick="A.go(\'#/u/' + encodeURIComponent(username) + '/' + key + '\')">' + inner + '</div>';
  };
  return '<div class="stats" style="margin-top:14px">' +
    cell('friends', 'أصدقاء', soc.friends) + cell('followers', 'متابعين', soc.followers) + cell('following', 'بيتابع', soc.following) + '</div>';
}
function photoFrameClass(p){ const id = p && p.equipped_photo_frame; const f = id && PHOTO_FRAMES[id]; if (!f) return ''; return f.grant ? ' fwrap' : ' fwrap fw-' + id.split('_')[1]; }
function frameOverlay(id){
  const f = id && PHOTO_FRAMES[id];
  if (!f) return '';
  if (f.grant) return '<span class="avf pfx' + (f.premium ? ' pfm' : '') + '" style="background-image:url(\'' + f.url + '\')"></span>';
  return '<span class="avf ' + f.cls + '"></span>';
}
function photoFrameSvg(p){ return frameOverlay(p && p.equipped_photo_frame); }
function nameFrameClass(p){ const id = p && p.equipped_name_frame; return id && NAME_FRAMES[id] ? ' ' + NAME_FRAMES[id].cls : frameClass(p); }
function userColorClass(p){ const id = p && p.username_color; return id && USER_COLORS[id] ? ' ' + USER_COLORS[id].cls : ''; }
const CT = {};
const CT_CLS = { uc_a: 'ct-a', uc_b: 'ct-b', uc_c: 'ct-c', uc_d: 'ct-d', uc_e: 'ct-e' };
function titleChip(p){
  const id = p && p.equipped_title;
  if (!id) return '';
  if (id.indexOf('ct:') === 0) {
    const t = CT[id.slice(3)];
    if (!t) return '';
    return '<span class="ttchip ' + (CT_CLS[t.color] || 'ct-a') + '">' + esc(t.name) + '</span>';
  }
  if (!TITLES[id]) return '';
  return '<span class="ttchip ' + TITLES[id].cls + '">' + TITLES[id].label + '</span>';
}
function frameClass(p){
  const id = p && p.equipped_title;
  return id && TITLES[id] ? ' ' + TITLES[id].cls.replace('tt-', 'fr-') : '';
}
const THEMES = [
  { id: 'default', label: 'الأساسي' },
  { id: 'rose', label: 'وردي' },
  { id: 'mint', label: 'نعناعي' },
  { id: 'sand', label: 'رملي' }
];
const tierOf = (p) => (p && p.tier) || 'free';
const isPaid = (p) => tierOf(p) !== 'free';
function themeClass(p){ const t = p && p.theme; return t && t !== 'default' ? 'theme-' + t : ''; }
/* ---------- الوضع الليلي / الفاتح ---------- */
function currentMode(){ return document.documentElement.dataset.mode === 'dark' ? 'dark' : 'light'; }
function modeIcon(){
  return currentMode() === 'dark'
    ? '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="4.4" fill="currentColor"/><g stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.4 5.4l1.6 1.6M17 17l1.6 1.6M18.6 5.4L17 7M7 17l-1.6 1.6"/></g></svg>'
    : '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M20.6 14.7A8.7 8.7 0 1 1 9.3 3.4a7 7 0 0 0 11.3 11.3z" fill="currentColor"/></svg>';
}
function applyMode(m){
  const mode = (m === 'dark') ? 'dark' : 'light';
  document.documentElement.dataset.mode = mode;
  try { localStorage.setItem('hamsa_mode', mode); } catch(e){}
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.setAttribute('content', mode === 'dark' ? '#0E0A1D' : '#F4F1FF');
  document.querySelectorAll('.mode-btn').forEach(function(b){
    b.innerHTML = modeIcon();
    b.setAttribute('aria-label', mode === 'dark' ? 'الوضع الفاتح' : 'الوضع الليلي');
    b.setAttribute('title', mode === 'dark' ? 'الوضع الفاتح' : 'الوضع الليلي');
  });
}
function applyTheme(cls){
  const b = document.body;
  const next = String(cls || '').split(' ').filter(c => c.startsWith('theme-')).join(' ');
  b.className = next;
}
const VBADGE = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#1D9BF0"/><path d="M7.4 12.4l3 3 6.2-6.4" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function vBadge(p){
  if (!p || !p.verified) return '';
  return '<span class="vbadge" title="موثّق" aria-label="موثّق">' + VBADGE + '</span>';
}
function tierBadge(tier, big){
  const t = TIERS[tier] || TIERS.free;
  if (tier === 'free' || !tier) return '';
  return '<span class="tier ' + t.cls + (big ? ' lg' : '') + '">' + (t.mark ? t.mark + ' ' : '') + t.label + '</span>';
}
function avHtml(name, url, cls){
  const c = cls || 'avatar';
  if (url) return '<div class="' + c + ' has-img"><img src="' + esc(url) + '" alt=""></div>';
  return '<div class="' + c + ' ' + avClass(name) + '">' + esc(String(name || '?').charAt(0)) + '</div>';
}
function resizeImage(file, max, q){
  return new Promise((resolve, reject) => {
    const img = new Image();
    const src = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale)), h = Math.max(1, Math.round(img.height * scale));
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(src);
      cv.toBlob(b => b ? resolve(b) : reject(new Error('مش عارفين نجهز الصورة')), 'image/jpeg', q || 0.85);
    };
    img.onerror = () => { URL.revokeObjectURL(src); reject(new Error('الصورة مش مقروءة')); };
    img.src = src;
  });
}
function socialButtons(p, rel, following){
  const u = esc(p.username);
  const msg = '<button class="btn small" onclick="A.chatWith(\'' + u + '\')">رسالة</button>';
  let fr;
  if (rel === 'friends') fr = '<button class="btn small soft" onclick="A.social(\'unfriend\',\'' + u + '\')">إزالة صديق</button>';
  else if (rel === 'asked') fr = '<button class="btn small soft" onclick="A.social(\'decline\',\'' + u + '\')">طلب مرسل</button>';
  else if (rel === 'incoming') fr = '<button class="btn small" onclick="A.social(\'accept\',\'' + u + '\')">قبول الصداقة</button>';
  else fr = '<button class="btn small soft" onclick="A.social(\'ask\',\'' + u + '\')">إضافة صديق</button>';
  const fol = (following || rel === 'following')
    ? '<button class="btn small ghost" onclick="A.social(\'unfollow\',\'' + u + '\')">إلغاء المتابعة</button>'
    : '<button class="btn small ghost" onclick="A.social(\'follow\',\'' + u + '\')">متابعة</button>';
  const blk = rel === 'blocked'
    ? '<button class="btn small ghost" onclick="A.social(\'unblock\',\'' + u + '\')">إلغاء الحظر</button>'
    : '<button class="btn small ghost" onclick="A.social(\'block\',\'' + u + '\')">حظر</button>';
  return msg + fr + fol + blk;
}
function monthYear(iso){
  if (!iso) return '—';
  const d = new Date(iso); if (isNaN(d)) return '—';
  const M = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  return M[d.getMonth()] + ' ' + d.getFullYear();
}
function coarseSeen(iso){
  if (!iso) return 'من فترة';
  const d = new Date(iso); if (isNaN(d)) return 'من فترة';
  const mins = (Date.now() - d.getTime()) / 60000;
  if (mins < 15) return 'دلوقتي';
  const today = new Date(); today.setHours(0,0,0,0);
  const dd = new Date(d); dd.setHours(0,0,0,0);
  const days = Math.round((today - dd) / 86400000);
  if (days <= 0) return 'النهاردة';
  if (days === 1) return 'إمبارح';
  if (days < 7) return 'الأسبوع ده';
  if (days < 30) return 'الشهر ده';
  return 'من فترة';
}
function avClass(name){ let h = 0; for (const c of String(name || 'x')) h = (h + c.charCodeAt(0)) % 4; return 'g' + (h + 2); }
function baseUrl(){
  // A configured public base wins: inside the Android shell the page has no real
  // origin, and share links must still be the public https address.
  const fixed = String(CFG.publicBase || '').trim();
  if (fixed) return fixed.replace(/\/?$/, '/');
  let p = location.href.split('#')[0].split('?')[0];
  p = p.replace(/index\.html$/, '');
  return p;
}
const profileUrl = (u) => baseUrl() + '#/u/' + encodeURIComponent(u);
const quizUrl = (id) => baseUrl() + '#/t/' + id + '/play';
const DRAFT_KEY = 'hamsa_draft';
function saveDraft(o){ try { localStorage.setItem(DRAFT_KEY, JSON.stringify(Object.assign({ t: Date.now() }, o))); } catch(e){} }
function readDraft(){
  try { const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); if (d && d.u && (Date.now() - (d.t || 0) < 1800000)) return d; } catch(e){}
  return null;
}
function clearDraft(){ try { localStorage.removeItem(DRAFT_KEY); } catch(e){} }
function toast(msg){
  const t = el('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2400);
}
async function copyText(txt){
  try { await navigator.clipboard.writeText(txt); toast('اتنسخ ✅'); }
  catch(e){
    const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta);
    ta.select(); try { document.execCommand('copy'); toast('اتنسخ ✅'); } catch(_) { toast('انسخ اللينك يدوي'); }
    ta.remove();
  }
}
async function shareLink(url, title){
  if (navigator.share) { try { await navigator.share({ title: title || APP.name, url }); return; } catch(e){} }
  copyText(url);
}
function verdict(score, total){
  const p = total ? score / total : 0;
  if (p === 1) return { t: 'توأم فكري 😳', d: 'جاوبت كل حاجة صح. ده مش صدفة.' };
  if (p >= .75) return { t: 'صحاب بجد 💜', d: 'بتعرفني كويس، وفيه حاجات صغيرة لسه.' };
  if (p >= .5) return { t: 'تعرفني نص نص 🙂', d: 'نص الطريق، محتاجين قعدة كمان.' };
  if (p >= .25) return { t: 'لسه بنتعرّف 🤔', d: 'في حاجات كتير عني مش واضحة، عادي.' };
  return { t: 'إحنا لسه محتاجين نتعرف 😅', d: 'النتيجة دي بداية، مش نهاية.' };
}


/* ---------- icons (inline SVG, no emoji dependency) ---------- */
const SVG = (d) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
const IC = {
  home: SVG('<path d="M3.5 10.8 12 3.6l8.5 7.2"/><path d="M5.8 9.6V20h12.4V9.6"/><path d="M9.8 20v-5.6h4.4V20"/>'),
  chat: SVG('<path d="M20.5 11.7c0 4-3.8 7.2-8.5 7.2-1 0-2-.15-2.9-.42L4.5 20.5l1.25-3.5C4.4 15.9 3.5 13.9 3.5 11.7c0-4 3.8-7.2 8.5-7.2s8.5 3.2 8.5 7.2Z"/>'),
  star: SVG('<path d="M12 3.6l2.5 5.1 5.6.8-4 3.9 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4-3.9 5.6-.8Z"/>'),
  user: SVG('<circle cx="12" cy="8.2" r="3.7"/><path d="M4.8 20.2c.6-3.4 3.6-5.6 7.2-5.6s6.6 2.2 7.2 5.6"/>'),
  users: SVG('<circle cx="9" cy="8.4" r="3.2"/><path d="M3.4 19.6c.5-3 3-4.9 5.6-4.9s5.1 1.9 5.6 4.9"/><circle cx="16.8" cy="9.4" r="2.6"/><path d="M15.6 14.9c2.3.1 4.3 1.8 4.8 4.5"/>'),
  mail: SVG('<rect x="3.2" y="5.6" width="17.6" height="12.8" rx="3.2"/><path d="M4.4 7.4 12 13l7.6-5.6"/>'),
  heart: SVG('<path d="M12 20.2s-7.6-4.4-7.6-9.4a4.4 4.4 0 0 1 7.6-3.1 4.4 4.4 0 0 1 7.6 3.1c0 5-7.6 9.4-7.6 9.4Z"/>'),
  pencil: SVG('<path d="M4 20h4l10.5-10.5a2.8 2.8 0 0 0-4-4L4 16v4Z"/><path d="M13.6 6.4l4 4"/>'),
  lock: SVG('<rect x="4.5" y="10.2" width="15" height="10.3" rx="3"/><path d="M8.2 10.2V7.9a3.8 3.8 0 0 1 7.6 0v2.3"/>'),
  mask: SVG('<path d="M4 7.5h16v3.2a2 2 0 0 0 0 3.8v3H4v-3a2 2 0 0 0 0-3.8Z"/><path d="M13.2 7.5 10 17.5"/>'),
  check: SVG('<path d="M4.5 12.6l4.6 4.6L19.5 6.8"/>'),
  shield: SVG('<path d="M12 3.6l7 2.6v5.3c0 4.4-3 7.4-7 8.9-4-1.5-7-4.5-7-8.9V6.2Z"/><path d="M8.8 12.1l2.2 2.2 4.2-4.3"/>')
};

/* ---------- router ---------- */
window.addEventListener('hashchange', () => { try { const m = document.getElementById('svmenu'); const b = document.getElementById('sv'); if (m) m.remove(); if (b) b.remove(); if (m || b) { S.viewer = null; document.body.style.overflow = ''; } } catch(e){} });
function route(){
  const h = (location.hash || '#/').replace(/^#/, '');
  const parts = h.split('/').filter(Boolean);
  if (!parts.length) return { name: 'home' };
  if (parts[0] === 'join') return { name: 'join' };
  if (parts[0] === 'login') return { name: 'login' };
  if (parts[0] === 'inbox') return { name: 'inbox' };
  if (parts[0] === 'join-group' && parts[1]) return { name: 'joinGroup', code: decodeURIComponent(parts[1]) };
  if (parts[0] === 'g' && parts[1] === 'new') return { name: 'groupNew' };
  if (parts[0] === 'g' && parts[1] && parts[2] === 'info') return { name: 'groupInfo', id: parts[1] };
  if (parts[0] === 'g' && parts[1]) return { name: 'groupThread', id: parts[1] };
  if (parts[0] === 'chat' && parts[1]) return { name: 'chatThread', id: parts[1] };
  if (parts[0] === 'chat') return { name: 'chat' };
  if (parts[0] === 'tests' && parts[1] === 'new') return { name: 'testNew' };
  if (parts[0] === 'tests' && parts[1] === 'bank' && parts[2]) return { name: 'testBank', kind: decodeURIComponent(parts[2]) };
  if (parts[0] === 'tests') return { name: 'tests' };
  if (parts[0] === 'friends') return { name: 'friends' };
  if (parts[0] === 'u' && parts[1] && parts[2]) return { name: 'list', username: decodeURIComponent(parts[1]), kind: parts[2] };
  if (parts[0] === 'u' && parts[1]) return { name: 'public', username: decodeURIComponent(parts[1]) };
  if (parts[0] === 't' && parts[1] && parts[2] === 'play') return { name: 'play', id: parts[1] };
  if (parts[0] === 't' && parts[1]) return { name: 'testOwner', id: parts[1] };
  if (parts[0] === 'ch' && parts[1] && parts[2] === 'join') return { name: 'challengeJoin', id: parts[1] };
  if (parts[0] === 'ch' && parts[1]) return { name: 'challengePlay', id: parts[1] };
  if (parts[0] === 'couples' && parts[1] === 'new') return { name: 'coupleNew' };
  if (parts[0] === 'couples') return { name: 'couples' };
  if (parts[0] === 'c' && parts[1] && parts[2] === 'join') return { name: 'coupleJoin', id: parts[1] };
  if (parts[0] === 'c' && parts[1]) return { name: 'coupleOwner', id: parts[1] };
  if (parts[0] === 'safety') return { name: 'safety' };
  if (parts[0] === 'wall') return { name: 'wall' };
  if (parts[0] === 'search') return { name: 'search', q: decodeURIComponent(parts[1] || '') };
  if (parts[0] === 'recover') return { name: 'recover' };
  if (parts[0] === 'reset') return { name: 'reset' };
  if (parts[0] === 'code') return { name: 'code' };
  if (parts[0] === 'bag') return { name: 'bag' };
  if (parts[0] === 'statuses') return { name: 'statuses' };
  if (parts[0] === 'subscribe') return { name: 'subscribe' };
  if (parts[0] === 'notifications') return { name: 'notifications' };
  if (parts[0] === 'rank') return { name: 'rank', kind: parts[1] || 'followers' };
  if (parts[0] === 'me') return { name: 'me' };
  if (parts[0] === 'about') return { name: 'about' };
  if (parts[0] === 'support') return { name: 'support' };
  if (parts[0] === 'password') return { name: 'password' };
  return { name: 'home' };
}
const NAV_ROUTES = ['home', 'inbox', 'chat', 'tests', 'friends', 'me'];

/* أقسام لسه مش جاهزة: بتتقفل بشارة «قريبًا» ومفيش دخول عليها */
const SOON = {
  rank: { label: 'التصنيفات', note: 'الترتيب والأرقام هيفتح أول ما يبقى في ناس كفاية على همسة.' }
};
function soonBadge(){ return '<span class="soon-badge">قريبًا</span>'; }
function viewSoon(key){
  const s = SOON[key] || {};
  return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/\')">✕</button>') +
    '<div class="card center" style="padding:26px 18px"><div class="avatar lg" style="margin:0 auto 10px;background:linear-gradient(135deg,#6C4CF1,#F45B8A)">🚧</div>' +
    '<h2 style="margin:6px 0 4px">' + esc(s.label || '') + '</h2>' +
    '<div style="margin:0 0 8px">' + soonBadge() + '</div>' +
    '<p class="muted" style="margin:6px 0 0">' + esc(s.note || 'القسم ده لسه بيتظبط، وهيفتح قريب.') + '</p></div>' +
    '<button class="btn ghost" onclick="A.go(\'#/\')">رجوع للرئيسية</button></div>';
}

function maybeIntro2(){
  if (!S.me) return;
  if (localStorage.getItem('hamsa_intro2_seen') === '1') return;
  if (document.getElementById('intro2') || document.getElementById('achv')) return;
  localStorage.setItem('hamsa_intro2_seen', '1');
  const box = document.createElement('div');
  box.id = 'intro2'; box.className = 'achv-back';
  box.innerHTML = '<div class="achv-card">' +
    '<div class="achv-emoji">🎁</div>' +
    '<h3 style="margin:8px 0 6px">في همسة مسابقات</h3>' +
    '<p class="muted" style="font-size:14px;line-height:1.7;margin:0 0 6px">مسابقات على إطارات وجوايز، وتقدر تتعاون معانا وتاخد العلامة الزرقاء.</p>' +
    '<div class="achv-btns"><button class="btn" onclick="A.introSocial()">اذهب إلى مواقع التواصل</button>' +
    '<button class="btn ghost" onclick="A.introLater()">لاحقًا</button></div></div>';
  document.body.appendChild(box);
}
async function maybeAchievements(){
  if (!S.me || S._achvDone) return;
  S._achvDone = true;
  let keys = [];
  try { keys = await api.bagNew(); } catch(e){ return; }
  keys = (keys || []).filter(itemLabel);
  if (!keys.length) return;
  showAchievements(keys);
}
function showAchievements(keys){
  const shown = keys.slice(0, 6).map(itemLabel);
  const more = keys.length - shown.length;
  const box = document.createElement('div');
  box.id = 'achv'; box.className = 'achv-back';
  box.innerHTML = '<div class="achv-card">' +
    '<div class="achv-emoji">🎉</div>' +
    '<h3 style="margin:8px 0 4px">مبروك، استلمت ' + (keys.length === 1 ? shown[0] : keys.length + ' حاجات جديدة') + '</h3>' +
    (keys.length > 1 ? '<div class="achv-list">' + shown.map(t => '<div>• ' + t + '</div>').join('') + (more > 0 ? '<div class="muted">و' + more + ' كمان</div>' : '') + '</div>' : '') +
    '<div class="achv-btns"><button class="btn" onclick="A.achGoBag()">اذهب لحقيبتك</button>' +
    '<button class="btn ghost" onclick="A.achLater()">لاحقًا</button></div></div>';
  document.body.appendChild(box);
  // نسجّل إنه اتشاف فورًا، عشان لو قفل التطبيق من غير ما يدوس زرار مايظهرش تاني
  try { api.bagAck(); } catch(e){}
}

function sweepStoryOverlays(){
  try {
    if (S.viewer) return;
    const m = document.getElementById('svmenu'); if (m) m.remove();
    const b = document.getElementById('sv'); if (b) b.remove();
    document.body.style.overflow = '';
  } catch(e){}
}
async function render(){
  sweepStoryOverlays();
  const r = route();
  const app = el('app');
  if (r.name === 'reset' && S._route !== 'reset') S.reset = null;
  S._route = r.name;
  if (S.banned && r.name !== 'support') { app.className = 'app no-nav'; app.innerHTML = bannedView(); return; }
  if (S.me && !isNativeApp()) { app.className = 'app no-nav'; app.innerHTML = appOnlyView(); return; }
  if (S.offline && !S.me && api.session) { app.className = 'app no-nav'; app.innerHTML = offlineView(); return; }
  if (S.me && !S.me.is_system && !String(S.me.contact_email || '').trim()) { app.className = 'app no-nav'; app.innerHTML = emailGateView(); return; }
  const needAuth = ['inbox', 'chat', 'chatThread', 'groupNew', 'groupThread', 'groupInfo', 'joinGroup', 'safety', 'code', 'tests', 'testNew', 'testBank', 'testOwner', 'me', 'couples', 'coupleNew', 'coupleOwner', 'friends'].includes(r.name);
  if (needAuth && !S.me) { location.hash = '#/login'; return; }
  if (SOON[r.name]) { app.className = 'app no-nav'; app.innerHTML = viewSoon(r.name); return; }
  app.className = 'app' + (NAV_ROUTES.includes(r.name) ? '' : ' no-nav') + ((r.name === 'chatThread' || r.name === 'groupThread') ? ' chat-route' : '');
  let html = '';
  try {
    switch (r.name) {
      case 'home': html = S.me ? await viewHome() : await viewLanding(); break;
      case 'join': html = viewAuth('join'); break;
      case 'login': html = viewAuth('login'); break;
      case 'inbox': html = await viewInbox(); break;
      case 'chat': html = await viewChat(); break;
      case 'groupNew': html = await viewGroupNew(); break;
      case 'groupThread': html = await viewGroupThread(r.id); break;
      case 'groupInfo': html = await viewGroupInfo(r.id); break;
      case 'joinGroup': html = await viewJoinGroup(r.code); break;
      case 'chatThread': html = await viewChatThread(r.id); break;
      case 'public': html = await viewPublic(r.username); break;
      case 'list': html = await viewList(r.username, r.kind); break;
      case 'friends': html = await viewFriends(); break;
      case 'tests': html = await viewTests(); break;
      case 'testBank': html = viewTestBank(r.kind); break;
      case 'testNew': html = await viewTestNew(); break;
      case 'testOwner': html = await viewTestOwner(r.id); break;
      case 'play': html = await viewPlay(r.id); break;
      case 'couples': html = await window.COUPLES.viewList(); break;
      case 'coupleNew': html = await window.COUPLES.viewNew(); break;
      case 'coupleOwner': html = await window.COUPLES.viewOwner(r.id); break;
      case 'coupleJoin': html = await window.COUPLES.viewJoin(r.id); break;
      case 'challengePlay': html = window.CHALLENGE.viewPlay(r.id); break;
      case 'challengeJoin': html = window.CHALLENGE.viewJoin(r.id, (location.search.match(/[?&]c=([A-Za-z0-9]+)/) || [])[1] || ''); break;
      case 'safety': html = await viewSafety(); break;
      case 'wall': html = await viewWall(); break;
      case 'search': html = await viewSearch(r.q); break;
      case 'recover': html = viewRecover(); break;
      case 'reset': html = viewReset(); break;
      case 'code': html = viewCode(); break;
      case 'bag': html = await viewBag(); break;
      case 'statuses': html = await viewStatuses(); break;
      case 'subscribe': html = viewSubscribe(); break;
      case 'notifications': html = await viewNotifications(); break;
      case 'rank': html = await viewRank(r.kind || 'followers'); break;
      case 'me': html = await viewMe(); break;
      case 'about': html = viewAbout(); break;
      case 'support': html = await viewSupport(); break;
      case 'password': html = viewPassword(); break;
    }
  } catch (e) {
    try { console.error('[hamsa] render failed:', e); } catch(_){}
    html = '<div class="screen"><div class="card"><h2>حصلت مشكلة</h2><p class="muted">جرّب تاني، ولو فضلت قول لنا.</p><button class="btn" onclick="A.reload()">جرّب تاني</button><button class="btn ghost" style="margin-top:8px" onclick="A.go(\'#/\')">رجوع</button></div></div>';
  }
  window.__me = S.me;
  const activeTheme = (r.name === 'public') ? (S.viewTheme || '') : (S.me ? themeClass(S.me) : '');
  applyTheme(activeTheme);
  app.innerHTML = html + (NAV_ROUTES.includes(r.name) && S.me ? nav(r.name) : '');
  hydrateImgs(app);
  window.scrollTo(0, 0);
  chatPoll(r);
  if (r.name === 'chatThread') setTimeout(function(){ STREAK.load(r.id); }, 60);
  if (S.me) setTimeout(maybeAchievements, 700);
  if (S.me && !S.waDone) { const _wk = S.me.id + ':' + r.name; if (S.waRoute !== _wk) { S.waRoute = _wk; setTimeout(checkWaInvite, 600); } }
}

/* ---------- دعوة قناة واتساب ---------- */
async function checkWaInvite(){
  try {
    if (!S.me) return;
    const rn = route().name;
    /* متغطيش شاشة البحث ولا شاشة الكود */
    if (rn === 'code' || rn === 'search') return;
    /* مرة واحدة بس: لو اتشافت قبل كده على الجهاز ده لنفس الحساب، متظهرش تاني */
    try { if (localStorage.getItem('hamsa_wa_seen_v1') === S.me.id) { S.waDone = true; return; } } catch(e){}
    const d = await api.waInvite();
    if (!d || !d.ok || !d.enabled || !String(d.url || '').trim() || d.done) { S.waDone = true; return; }
    S.waDone = true;
    try { localStorage.setItem('hamsa_wa_seen_v1', S.me.id); } catch(e){}
    waInviteShow(d);
  } catch(e){}
}
function waInviteShow(d){
  if (document.getElementById('waOvl')) return;
  const wrap = document.createElement('div');
  wrap.id = 'waOvl';
  wrap.className = 'wa-ovl';
  wrap.innerHTML = '<div class="wa-card" role="dialog" aria-modal="true">' +
      '<div class="wa-ico">💬</div>' +
      '<div class="wa-title">' + esc(d.title || 'تابعنا على قناتنا على واتساب') + '</div>' +
      (d.text ? '<div class="wa-text">' + esc(d.text) + '</div>' : '') +
      '<a class="btn wa-go" href="' + esc(d.url) + '" target="_blank" rel="noopener noreferrer">الذهاب إلى القناة</a>' +
      '<button class="btn ghost" type="button" onclick="A.waDone()">تم</button>' +
    '</div>';
  document.body.appendChild(wrap);
  document.body.style.overflow = 'hidden';
}

/* keeps the open thread fresh: asks the server for anything newer than the last id */
let chatTimer = null;
function chatPoll(r){
  if (chatTimer) { clearInterval(chatTimer); chatTimer = null; }
  if (!S.me) return;
  if (r.name === 'groupThread' && S.group && S.group.id === r.id) {
    const box = document.getElementById('chatBody');
    if (box) box.scrollTop = box.scrollHeight;
    chatTimer = setInterval(async () => {
      if (route().name !== 'groupThread' || !S.group) return;
      try {
        const d = await api.groupFetch(S.group.id, S.group.lastId || 0);
        const fresh = (d && d.messages) ? d.messages : [];
        if (fresh.length) {
          fresh.forEach(m => S.group.messages.push(m));
          S.group.lastId = fresh[fresh.length - 1].id;
          A.gAppend(fresh);
        }
      } catch(e){}
    }, 4000);
    return;
  }
  if (r.name === 'chatThread' && S.chat && S.chat.id === r.id) {
    const box = document.getElementById('chatBody');
    if (box) box.scrollTop = box.scrollHeight;
    chatTimer = setInterval(async () => {
      if (route().name !== 'chatThread' || !S.chat) return;
      try {
        const d = await api.chatFetch(S.chat.id, S.chat.lastId || 0);
        const fresh = (d && d.messages) ? d.messages : [];
        if (fresh.length) {
          fresh.forEach(m => S.chat.messages.push(m));
          S.chat.lastId = fresh[fresh.length - 1].id;
          A.chatAppend(fresh);
        }
      } catch(e){}
    }, 4000);
  }
}

function nav(active){
  const item = (href, ic, label, key) => '<a href="' + href + '" class="' + (active === key ? 'active' : '') + '"><span class="ic">' + ic + '</span>' + label + '</a>';
  return '<nav class="nav"><div class="nav-inner">' +
    item('#/', IC.home, 'الرئيسية', 'home') +
    item('#/inbox', IC.chat, 'رسايلي', 'inbox') +
    item('#/chat', IC.chat2 || IC.chat, 'الشات', 'chat') +
    item('#/tests', IC.star, 'اختباراتي', 'tests') +
    item('#/friends', IC.users, 'الأصدقاء', 'friends') +
    item('#/me', IC.user, 'حسابي', 'me') +
    '</div></nav>';
}

/* ---------- shared blocks ---------- */
function topbar(right){
  return '<div class="topbar"><div class="brand"><span class="dot">' + IC.chat + '</span>' + esc(APP.name) + '</div>' +
    '<button class="icon-btn ai-btn" onclick="A.aiOpen()" aria-label="مساعد همسة" title="مساعد همسة">✦</button>' +
    '<div class="spacer"></div>' +
    '<button class="icon-btn mode-btn" onclick="A.toggleMode()" aria-label="الوضع الليلي" title="الوضع الليلي">' + modeIcon() + '</button>' +
    (right || '') + '</div>';
}
function linkCard(url){
  return '<div class="linkbox"><div class="url">' + esc(url) + '</div>' +
    '<button class="btn small soft" onclick="A.copy(\'' + esc(url) + '\')">نسخ</button></div>';
}

/* ---------- landing ---------- */
async function viewLanding(){
  let wallItems = [];
  try { wallItems = await api.wall(); } catch(e){ wallItems = []; }
  return '<div class="screen">' +
    topbar() +
    '<div class="hero">' +
      '<h1>كل اللي نفسك تقوله،<br><span>من غير ما حد يعرف مين انت.</span></h1>' +
      '<p>اعمل صفحتك على ' + esc(APP.name) + '، ابعت اللينك لصحابك، واستقبل رسايل من غير اسم. وبعدها اعمل اختبار صداقة وشوف مين بيعرفك بجد.</p>' +
      '<div class="art"><div class="bubble"><div class="b1">انت شخص جميل ✨</div><div class="b2">كنت عايز أقولك…</div><div class="b3">بجد شكرًا 💜</div><span class="heart">' + IC.mail + '</span></div></div>' +
      '<button class="btn" onclick="A.authGo(\'#/join\')">اعمل حسابك في دقيقة</button>' +
      '<button class="btn ghost" style="margin-top:10px" onclick="A.authGo(\'#/login\')">عندي حساب بالفعل</button>' +
    '</div>' +
    '<div class="section-title"><h2>إيه اللي هتلاقيه في ' + esc(APP.name) + '</h2></div>' +
    '<div class="card flat"><div class="row"><div class="avatar sm">' + IC.mail + '</div><div class="grow"><div class="title">رسايل من غير اسم</div><div class="sub">لينك همستك، وأي حد يبعتلك اللي في نفسه من غير اسم</div></div></div>' +
    '<div class="row"><div class="avatar sm g2">' + IC.star + '</div><div class="grow"><div class="title">اختبارات لكل حد</div><div class="sub">صداقة، أخوات، أهل، شلة، زمايل، واللي بتحبه — جاوب وابعت اللينك</div></div></div>' +
    '<div class="row"><div class="avatar sm g3">' + IC.heart + '</div><div class="grow"><div class="title">المرتبطين</div><div class="sub">اختبار للاتنين اللي بينهم حاجة، من غير حساب</div></div></div>' +
    '<div class="row soon-row"><div class="avatar sm g3">🏆</div><div class="grow"><div class="title">التصنيفات ' + soonBadge() + '</div><div class="sub">هنفتحها قريب — لسه بنجهز الأرقام</div></div></div>' +
    '<div class="section-title"><h2>حائط همسة</h2></div>' +
    (wallItems.length
      ? wallItems.map(w =>
          '<div class="card wall-card"><div class="wall-name">' + esc(w.author || APP.name) + '</div>' +
          '<div class="wall-body">' + esc(w.body) + '</div></div>').join('')
      : '<div class="card flat empty"><div class="muted">الحائط فاضي دلوقتي.</div></div>') +
    '<p class="footer-note">' + esc(APP.name) + ' · النسخة ' + APP.version + (DEMO ? ' · نسخة تجريبية' : '') + '</p>' +
    '</div>';
}

/* ---------- recovery ---------- */
function newCode(){
  const AL = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = (n) => Array.from({ length: n }, () => AL[Math.floor(Math.random() * AL.length)]).join('');
  return 'HMSA-' + pick(4) + '-' + pick(4);
}
function viewCode(){
  const c = S.newCode || '';
  return '<div class="screen">' + topbar() +
    '<h1 style="font-size:24px">كود الاستعادة بتاعك</h1>' +
    '<p class="muted">لو نسيت كلمة السر، الكود ده هو اللي هيرجعك لحسابك. صوّره أو انسخه دلوقتي، مش هيظهر تاني.</p>' +
    '<div class="card center" style="padding:22px"><div class="codebox" dir="ltr">' + esc(c) + '</div>' +
    '<button class="btn small soft" style="margin-top:14px" onclick="A.copy(\'' + esc(c) + '\')">انسخ الكود</button></div>' +
    '<button class="btn" onclick="A.codeDone()">حفظته، يلا نكمل</button>' +
    '</div>';
}
function isNativeApp(){
  if (typeof window !== 'undefined' && window.HamsaNative) return true;
  const ua = String((typeof navigator !== 'undefined' && navigator.userAgent) || '');
  if (/;\s*wv\)/i.test(ua)) return true;
  if (/HamsaApp\//i.test(ua)) return true;
  if (window.Android && window.Android.getAppVersionCode) return true;
  return false;
}
function appOnlyView(){
  return '<div class="screen app-only">' +
    '<div class="card" style="margin-top:26px;text-align:center;padding:28px 18px">' +
      '<div style="font-size:52px;line-height:1;margin-bottom:12px">📲</div>' +
      '<h1 style="font-size:23px;margin:0 0 10px">همسة بقت تطبيق</h1>' +
      '<p class="muted" style="margin:0 0 8px">من دلوقتي همسة بتشتغل من التطبيق بس، مش من المتصفح.</p>' +
      '<p class="muted" style="margin:0 0 20px">نزّل التطبيق، سجّل دخول بنفس الحساب، وكل حاجة هتلاقيها زي ما هي.</p>' +
      '<a class="btn" style="display:block;text-decoration:none" href="https://www.mediafire.com/file/z90h3ov3e0ivcx6/hamsa-1.9.14.apk/file" target="_blank" rel="noopener">نزّل همسة</a>' +
      '<p class="muted" style="margin:16px 0 0;font-size:12px">بعد ما تنزّل، افتح الملف وثبّته، وبعدين افتح التطبيق وسجّل دخول.</p>' +
    '</div></div>';
}
function emailGateView(){
  return '<div class="screen">' + topbar('') +
    '<div class="card" style="margin-top:28px;text-align:center;padding:26px 18px">' +
      '<div style="font-size:44px;line-height:1;margin-bottom:10px">✉️</div>' +
      '<h1 style="font-size:22px;margin:0 0 10px">لازم تضيف إيميل</h1>' +
      '<p class="muted" style="margin:0 0 18px">عشان تكمّل في همسة لازم يكون على حسابك إيميل. بيه بس ترجّع كلمة السر لو نسيتها، ومش بيظهر لأي حد.</p>' +
      '<button class="btn" onclick="A.editProfile()">الذهاب</button>' +
      '<button class="btn ghost" style="margin-top:10px" onclick="A.logout()">خروج</button>' +
    '</div></div>';
}
function viewRecover(){
  return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.authGo(\'#/login\')">✕</button>') +
    '<h1 style="font-size:24px">نسيت كلمة السر؟</h1>' +
    '<p class="muted">دخل اسم المستخدم وكود الاستعادة اللي ظهرلك وقت التسجيل، واختار كلمة سر جديدة.</p>' +
    (S.authErr ? '<div class="err">' + esc(S.authErr) + '</div>' : '') +
    '<form class="card" onsubmit="return A.recover(event)">' +
      '<div class="field"><label>اسم المستخدم</label><input class="input" name="username" autocapitalize="none" autocorrect="off" value="' + esc(S.lastUser || '') + '"><div class="sub" style="font-size:12.5px;margin-top:4px;color:var(--ink-2);line-height:1.5">اسم المستخدم اللي سجلت بيه: حروف إنجليزي وأرقام بس (٣–٢٠ حرف)</div></div>' +
      '<div class="field"><label>كود الاستعادة</label><input class="input" name="code" dir="ltr" placeholder="HMSA-XXXX-XXXX"></div>' +
      '<div class="field"><label>كلمة السر الجديدة</label><input class="input" type="password" name="password" placeholder="8 حروف على الأقل"></div>' +
      '<button class="btn" type="submit">غيّر كلمة السر</button></form>' +
    '<div class="card flat" style="margin-top:12px"><div class="row" onclick="A.recoverHelp()" style="cursor:pointer"><div class="grow">' +
      '<div class="title">مش معايا كود الاستعادة</div><div class="sub">ابعت طلب للدعم وهنساعدك ترجّع حسابك</div></div><div style="color:var(--ink-3)">‹</div></div></div>' +
    '<p class="center muted" style="margin-top:12px;font-size:12px">الكود بيظهر مرة واحدة وقت التسجيل.</p>' +
    '<p class="center muted" style="margin-top:8px"><a href="#/reset" style="color:var(--brand);font-weight:700">عندك إيميل على حسابك؟ استرجع بيه</a></p>' +
    '</div>';
}

/* ---------- استعادة كلمة السر بالإيميل ---------- */
function viewReset(){
  if (!S.reset) S.reset = { step: 'email', email: '' };
  const st = S.reset;
  const head = topbar('<button class="icon-btn" onclick="A.authGo(\'#/login\')">✕</button>');
  if (st.step === 'code') {
    return '<div class="screen">' + head +
      '<h1 style="font-size:24px">حط الكود</h1>' +
      '<p class="muted">بعتنا كود من ٦ أرقام على <b dir="ltr">' + esc(st.email) + '</b> من <b dir="ltr">hamsaappteams@gmail.com</b>. لو مش لاقيه في الإنبوكس، بص في مجلد السبام وعلّم على الرسالة «مش سبام» عشان المرة الجاية توصلك عادي.</p>' +
      (S.authErr ? '<div class="err">' + esc(S.authErr) + '</div>' : '') +
      '<form class="card" onsubmit="return A.resetFinish(event)">' +
        '<div class="field"><label>الكود</label><input class="input" name="code" inputmode="numeric" autocomplete="one-time-code" dir="ltr" maxlength="8" placeholder="123456"></div>' +
        '<div class="field"><label>كلمة السر الجديدة</label><input class="input" type="password" name="password" placeholder="8 حروف على الأقل"></div>' +
        '<button class="btn" type="submit">غيّر كلمة السر</button>' +
      '</form>' +
      '<button class="btn ghost" style="margin-top:10px" onclick="A.resetAgain()">ماجاتش؟ ابعت الكود تاني</button>' +
      '<button class="btn ghost" style="margin-top:8px" onclick="A.resetEdit()">مش الإيميل ده؟ غيّره</button>' +
      '<p class="center muted" style="margin-top:14px"><a href="#/recover" style="color:var(--brand);font-weight:700">مش معايا إيميل على حسابي</a></p>' +
      '</div>';
  }
  return '<div class="screen">' + head +
    '<h1 style="font-size:24px">نسيت كلمة السر؟</h1>' +
    '<p class="muted">اكتب الإيميل اللي على حسابك، وهنبعتلك كود من ٦ أرقام تغيّر بيه كلمة السر.</p>' +
    (S.authErr ? '<div class="err">' + esc(S.authErr) + '</div>' : '') +
    '<form class="card" onsubmit="return A.resetSend(event)">' +
      '<div class="field"><label>إيميلك</label><input class="input" type="email" name="email" dir="ltr" autocapitalize="none" autocorrect="off" placeholder="you@mail.com" value="' + esc(st.email || '') + '"></div>' +
      '<button class="btn" type="submit">ابعتلي الكود</button>' +
    '</form>' +
    '<p class="center muted" style="margin-top:10px;font-size:12px">الرسالة بتيجي من <b dir="ltr">hamsaappteams@gmail.com</b>. لو مالقيتها في الإنبوكس، بص في مجلد السبام.</p>' +
    '<div class="card flat" style="margin-top:12px"><div class="row" onclick="A.go(\'#/recover\')" style="cursor:pointer"><div class="grow">' +
      '<div class="title">مش معايا إيميل على حسابي</div><div class="sub">استرجع بكود الاستعادة HMSA</div></div><div style="color:var(--ink-3)">‹</div></div></div>' +
    '<p class="center muted" style="margin-top:12px;font-size:12px">الحسابات القديمة اللي من غير إيميل بتستخدم كود الاستعادة HMSA.</p>' +
    '</div>';
}

/* ---------- auth ---------- */
function viewAuth(mode){
  const join = mode === 'join';
  return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/\')">✕</button>') +
    '<h1>' + (join ? 'اعمل حسابك' : 'أهلًا بيك تاني') + '</h1>' +
    '<p class="muted">' + (join ? 'اسم مستخدم وكلمة سر وإيميل. الإيميل مش بيظهر لأي حد، وبيه تسترجع كلمة السر لو نسيتها.' : 'دخل باسم المستخدم أو الإيميل، وبعدها كلمة السر.') + '</p>' +
    (S.authErr ? '<div class="err">' + esc(S.authErr) + '</div>' : '') +
    '<form class="card" onsubmit="return A.auth(event,\'' + mode + '\')">' +
      '<div class="field"><label>' + (join ? 'اسم المستخدم' : 'اسم المستخدم أو الإيميل') + '</label><input class="input" name="username" autocapitalize="none" autocorrect="off" value="' + esc(S.lastUser || '') + '"' + (join ? ' oninput="A.unCheck(this)"' : '') + '>' +
        (join ? '<div class="sub" id="unStat" style="font-size:12.5px;margin-top:4px;color:var(--ink-2);line-height:1.5">اسم المستخدم: حروف إنجليزي وأرقام بس (٣–٢٠ حرف)</div><div id="unSug" class="chip-list" style="margin-top:6px"></div>' : '') + '</div>' +
      (join ? '<div class="field"><label>اسمك اللي هيظهر</label><input class="input" name="display" maxlength="40"></div>' : '') +
      (join ? '<div class="field"><label>إيميلك</label><input class="input" type="email" name="email" placeholder="you@mail.com" dir="ltr" autocapitalize="none" autocorrect="off"><div class="sub" style="font-size:12px;color:var(--ink-3);margin-top:4px">مش بيظهر لأي حد. عليه هتسترجع كلمة السر لو نسيتها، فاكتبه صح.</div></div>' : '') +
      '<div class="field"><label>كلمة السر</label><input class="input" type="password" name="password"' + (join ? ' placeholder="8 حروف على الأقل"' : '') + '></div>' +
      '<button class="btn" type="submit">' + (join ? 'يلا نبدأ' : 'دخول') + '</button>' +
    '</form>' +
    '<p class="center muted" style="margin-top:16px">' + (join ? 'عندك حساب؟ <a href="#/login" onclick="event.preventDefault();return A.authGo(\'#/login\')" style="color:var(--brand);font-weight:700">ادخل من هنا</a>' : 'لسه ماعندكش حساب؟ <a href="#/join" onclick="event.preventDefault();return A.authGo(\'#/join\')" style="color:var(--brand);font-weight:700">اعمل واحد</a>') + '</p>' +
    (join ? '' : '<p class="center muted" style="margin-top:8px"><a href="#/reset" style="color:var(--brand);font-weight:700">نسيت كلمة السر؟</a></p>') +
    (DEMO ? '<div class="card flat" style="margin-top:20px"><div class="muted">نسخة تجريبية: البيانات بتتحفظ على الجهاز بس. جرب الحساب التجريبي.</div></div>' : '') +
    '</div>';
}

/* ---------- web push ---------- */
const VAPID_PUBLIC = String(CFG.vapidPublic || '');
function pushSupported(){ return ('serviceWorker' in navigator) && ('PushManager' in window) && ('Notification' in window); }
function pushState(){
  if (!pushSupported() || !VAPID_PUBLIC) return 'unsupported';
  try { return Notification.permission; } catch(e){ return 'unsupported'; }
}
function urlB64ToUint8Array(s){
  const pad = '='.repeat((4 - s.length % 4) % 4);
  const b = (s + pad).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b); const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
async function ensurePush(){
  if (pushState() !== 'granted') return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8Array(VAPID_PUBLIC) });
    const j = sub.toJSON();
    await api.savePushSub({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, ua: String(navigator.userAgent).slice(0, 140) });
    S.pushOn = true;
    return true;
  } catch(e) { S.pushOn = false; return false; }
}
function pushCard(){
  const st = pushState();
  if (st === 'granted') {
    return '<div class="card" id="pushcard"><h3>الإشعارات مفعّلة</h3>' +
      '<p class="muted" style="margin-bottom:10px;line-height:1.7">هتوصلك رسالة في شريط إشعارات الموبايل أول ما حد يبعتلك، حتى لو التطبيق مقفول.</p>' +
      '<div class="btn-row"><button class="btn ghost" onclick="A.pushTest()">جرّب إشعار</button></div></div>';
  }
  if (st === 'denied') {
    return '<div class="card" id="pushcard"><h3>الإشعارات مقفولة</h3>' +
      '<p class="muted" style="margin-bottom:10px;line-height:1.7">المتصفح قافل الإشعارات لموقع همسة. افتح إعدادات الموقع في كروم (القفل جنب اللينك) وفكّ «الإشعارات»، وبعدها ارجع هنا.</p>' +
      '<div class="btn-row"><button class="btn" onclick="A.pushAsk()">جرّب تفتحها تاني</button></div></div>';
  }
  if (st === 'unsupported') {
    return '<div class="card" id="pushcard"><h3>الإشعارات مش متاحة هنا</h3>' +
      '<p class="muted" style="margin-bottom:10px;line-height:1.7">المتصفح اللي فاتح بيه همسة دلوقتي مش بيدعم إشعارات الويب. افتح همسة من كروم على الأندرويد عشان تفعّلها.</p></div>';
  }
  return '<div class="card" id="pushcard"><h3>الإشعارات على موبايلك</h3>' +
    '<p class="muted" style="margin-bottom:10px;line-height:1.7">فعّلها مرة واحدة عشان الرسايل والبلاغات توصلك في شريط إشعارات الموبايل حتى لو التطبيق مقفول.</p>' +
    '<div class="btn-row"><button class="btn" onclick="A.pushAsk()">فعّل الإشعارات</button>' +
    '<button class="btn ghost" onclick="A.pushLater()">بعدين</button></div></div>';
}

/* ---------- unread badge on the bell ---------- */
function bellBadgeHtml(){
  const n = S.ncount || 0;
  return '<span class="badge" id="bellBadge"' + (n > 0 ? '' : ' style="display:none"') + '>' + (n > 9 ? '9+' : n) + '</span>';
}
function syncBellBadge(){
  const el = document.getElementById('bellBadge');
  if (!el) return;
  const n = S.ncount || 0;
  el.textContent = n > 9 ? '9+' : String(n);
  el.style.display = n > 0 ? '' : 'none';
}

/* ---------- home (signed in) ---------- */
async function viewHome(){
  const me = S.me;
  const url = profileUrl(me.username);
  let msgs = [];
  try { msgs = await api.listMessages(); } catch(e){}
  const unread = msgs.filter(m => !m.read_at).length;
  S.unread = unread;
  const latest = msgs.slice(0, 2);
  try { S.ncount = await api.notificationsCount(); } catch(e){ S.ncount = 0; }
  const qc = await quizCount();
  let reqN = 0;
  try { reqN = (await api.friendRequests()).length; } catch(e){ reqN = 0; }
  S.freq = reqN;
  const tile = (href, icon, title, sub, cls) =>
    '<button class="tile" onclick="A.go(\'' + href + '\')"><span class="ti ' + (cls || '') + '">' + icon + '</span>' +
    '<b>' + title + '</b><span>' + sub + '</span></button>';
  return '<div class="screen">' +
    topbar('<div class="head-actions">' +
      '<button class="icon-btn env" onclick="A.go(\'#/notifications\')" aria-label="الإشعارات" title="الإشعارات">' + IC.mail +
      bellBadgeHtml() + '</button>' +
      '<button class="icon-btn" onclick="A.go(\'#/me\')" style="padding:0;overflow:hidden">' + (me.avatar_url ? '<img src="' + esc(me.avatar_url) + '" style="width:100%;height:100%;object-fit:cover">' : esc(me.display_name.charAt(0))) + '</button></div>') +
    '<div class="home-head"><h1>أهلًا ' + esc(me.display_name) + '</h1>' +
    '<p class="muted">لينك واحد، وأي حد يفتحه يبعتلك اللي في نفسه من غير اسم.</p></div>' +
    '<div class="search-row" style="margin:0 0 12px">' +
      '<button class="input search-fake" onclick="A.goSearch()" type="button" style="text-align:start;cursor:pointer">دوّر على حد بالاسم أو @اليوزرنيم</button>' +
      '<button class="btn small" type="button" onclick="A.goSearch()">بحث</button></div>' +
    '<div class="card tint link-hero">' +
      '<div class="lh-top">' + avHtml(me.display_name, me.avatar_url, 'avatar sm') +
        '<div class="lh-txt"><b>لينك همستك</b><span dir="ltr">' + esc(url) + '</span></div></div>' +
      '<div class="share-row"><button class="btn" onclick="A.share(\'' + esc(url) + '\')">شارك اللينك</button>' +
      '<button class="btn ghost" onclick="A.copy(\'' + esc(url) + '\')">انسخ</button>' +
      '<button class="btn ghost" onclick="A.go(\'#/u/' + encodeURIComponent(me.username) + '\')">شوفها</button></div>' +
    '</div>' +
    '<div class="stats">' +
      '<div class="stat"><b>' + msgs.length + '</b><span>رسايل</span></div>' +
      '<div class="stat"><b>' + unread + '</b><span>جديدة</span></div>' +
      '<div class="stat"><b>' + qc + '</b><span>اختبار</span></div>' +
    '</div>' +
    '<div class="tiles">' +
      tile('#/friends', IC.users, 'الأصدقاء', reqN ? reqN + ' طلب صداقة جديد' : 'أصدقاؤك وطلباتك', 'g1') +
      tile('#/tests', IC.star, 'الاختبارات', 'صداقة، أهل، شلة وأكتر', 'g2') +
      tile('#/couples', IC.heart, 'المرتبطين', 'اختبار للاتنين', 'g3') +
    '</div>' +
    '<div class="section-title"><h2>أحدث الرسايل</h2><span class="link" onclick="A.go(\'#/inbox\')">كل الرسايل</span></div>' +
    (latest.length ? latest.map(m => msgCard(m, true)).join('') : '<div class="card flat empty"><div class="big">📭</div><div>لسه مفيش رسايل. ابعت اللينك لصحابك الأول.</div></div>') +
    '</div>';
}
async function quizCount(){ try { return (await api.listQuizzes()).length; } catch(e){ return 0; } }

function msgCard(m, compact){
  if (m.kind === 'system') {
    return '<div class="msg sys-msg' + (m.read_at ? '' : ' new') + '"' + (compact ? '' : ' onclick="A.openMsg(\'' + m.id + '\')" style="cursor:pointer"') + '>' +
      '<div class="anon-row"><span class="anon-tag">' + IC.chat + 'همسة</span>' +
      (m.read_at ? '' : '<span class="anon-new">جديدة</span>') + '</div>' +
      '<div class="body">' + esc(m.body) + '</div>' +
      '<div class="meta"><span>' + timeAgo(m.created_at) + '</span></div></div>';
  }
  return '<div class="msg' + (m.read_at ? '' : ' new') + '"' + (compact ? '' : ' onclick="A.openMsg(\'' + m.id + '\')" style="cursor:pointer"') + '>' +
    '<div class="anon-row"><span class="anon-tag">' + IC.mask + 'رسالة من مجهول</span>' +
    (m.read_at ? '' : '<span class="anon-new">جديدة</span>') + '</div>' +
    ((m.image_path || m.image_url) ? '<div class="msg-img">' + imgTag(m.image_path || m.image_url) + '</div>' : '') +
    (m.body ? '<div class="body">' + esc(m.body) + '</div>' : '') +
    (compact ? '' : '<div class="status-cta"><button class="btn small" onclick="event.stopPropagation();A.statusFrom(\'' + m.id + '\')">تنزيل ستوري</button></div>') +
    '<div class="meta"><span>' + timeAgo(m.created_at) + '</span>' +
    (compact ? '' : '<button class="del" onclick="event.stopPropagation();A.reportMsg(\'' + m.id + '\')">' + (m.reported_at ? 'اتبلّغ' : 'بلّغ') + '</button>' +
      '<button class="del" onclick="event.stopPropagation();A.shareMsg(\'' + m.id + '\')">مشاركة</button>' +
      '<button class="del" onclick="event.stopPropagation();A.blockMsg(\'' + m.id + '\',\'' + esc(m.sender_token || '') + '\')">احظر</button>' +
      '<button class="del" onclick="event.stopPropagation();A.delMsg(\'' + m.id + '\')">مسح</button>') + '</div></div>';
}

/* ---------- share a message as an image ---------- */
function msgImage(text, imageUrl){
  return new Promise(async function(resolve, reject){
    try {
      const W = 1080, H = 1920;
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const x = c.getContext('2d');
      x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H);

      // watermark: the Hamsa logo big, behind everything
      await new Promise(function(res){
        const img = new Image(); img.crossOrigin = 'anonymous';
        img.onload = function(){
          x.save(); x.globalAlpha = 0.13;
          const S = 820;
          x.drawImage(img, (W - S) / 2, (H - S) / 2, S, S);
          x.restore(); res();
        };
        img.onerror = function(){ res(); };
        img.src = '/icon-512.png';
      });
      x.save(); x.globalAlpha = 0.10; x.fillStyle = '#5b21b6';
      x.direction = 'rtl'; x.textAlign = 'center';
      x.font = 'bold 150px system-ui, -apple-system, "Segoe UI", sans-serif';
      x.fillText('همسة', W / 2, H / 2 + 60);
      x.restore();

      await new Promise(function(res){
        const img = new Image(); img.crossOrigin = 'anonymous';
        img.onload = function(){ x.drawImage(img, W - 200, 64, 130, 130); res(); };
        img.onerror = function(){ res(); };
        img.src = '/icon-192.png';
      });
      x.save(); x.direction = 'rtl'; x.textAlign = 'right'; x.fillStyle = '#5b21b6';
      x.font = 'bold 46px system-ui, -apple-system, "Segoe UI", sans-serif';
      x.fillText('همسة', W - 220, 150);
      x.restore();

      // message text, wrapped to fit the box
      const maxW = 760;
      x.font = '600 54px system-ui, -apple-system, "Segoe UI", sans-serif';
      const words = String(text || '').replace(/\s+/g, ' ').trim().split(' ');
      const lines = []; let line = '';
      for (let i = 0; i < words.length; i++) {
        const t = line ? line + ' ' + words[i] : words[i];
        if (x.measureText(t).width > maxW && line) { lines.push(line); line = words[i]; }
        else line = t;
      }
      if (line) lines.push(line);
      const shown = lines.slice(0, 10);
      if (lines.length > 10) shown[9] = shown[9] + ' …';

      // the photo that came with the message (if any)
      let photo = null;
      if (imageUrl) {
        photo = await new Promise(function(res){
          const im = new Image(); im.crossOrigin = 'anonymous';
          im.onload = function(){ res(im); }; im.onerror = function(){ res(null); };
          im.src = imageUrl;
        });
      }
      const lh = 84, padY = 90, padX = 70;
      const bw = maxW + padX * 2;
      const innerW = bw - 80;
      const photoH = photo ? Math.min(620, Math.round(innerW * photo.height / photo.width)) : 0;
      const gap = photoH ? 42 : 0;
      const textLines = shown.length ? shown.length : 0;
      const bh = padY * 2 + photoH + gap + textLines * lh;
      const bx = (W - bw) / 2, by = (H - bh) / 2, r = 46;

      x.save();
      x.shadowColor = 'rgba(91,33,182,0.18)'; x.shadowBlur = 40; x.shadowOffsetY = 10;
      x.beginPath();
      x.moveTo(bx + r, by); x.lineTo(bx + bw - r, by); x.quadraticCurveTo(bx + bw, by, bx + bw, by + r);
      x.lineTo(bx + bw, by + bh - r); x.quadraticCurveTo(bx + bw, by + bh, bx + bw - r, by + bh);
      x.lineTo(bx + r, by + bh); x.quadraticCurveTo(bx, by + bh, bx, by + bh - r);
      x.lineTo(bx, by + r); x.quadraticCurveTo(bx, by, bx + r, by); x.closePath();
      x.fillStyle = 'rgba(255,255,255,0.96)'; x.fill();
      x.restore();
      x.lineWidth = 3; x.strokeStyle = '#ece2ff'; x.stroke();

      if (photo) {
        const px0 = bx + 40, py0 = by + padY, pr = 34;
        x.save();
        x.beginPath();
        x.moveTo(px0 + pr, py0); x.lineTo(px0 + innerW - pr, py0); x.quadraticCurveTo(px0 + innerW, py0, px0 + innerW, py0 + pr);
        x.lineTo(px0 + innerW, py0 + photoH - pr); x.quadraticCurveTo(px0 + innerW, py0 + photoH, px0 + innerW - pr, py0 + photoH);
        x.lineTo(px0 + pr, py0 + photoH); x.quadraticCurveTo(px0, py0 + photoH, px0, py0 + photoH - pr);
        x.lineTo(px0, py0 + pr); x.quadraticCurveTo(px0, py0, px0 + pr, py0); x.closePath();
        x.clip();
        x.drawImage(photo, px0, py0, innerW, photoH);
        x.restore();
      }

      if (textLines) {
        x.direction = 'rtl'; x.textAlign = 'center'; x.fillStyle = '#1f1235';
        x.font = '600 54px system-ui, -apple-system, "Segoe UI", sans-serif';
        let ty = by + padY + photoH + gap + 54;
        shown.forEach(function(l){ x.fillText(l, W / 2, ty); ty += lh; });
      }

      x.textAlign = 'center'; x.direction = 'ltr';
      x.fillStyle = '#b3a6cc'; x.font = '32px system-ui, sans-serif';
      x.fillText('hamsaapp.duckdns.org', W / 2, H - 110);

      c.toBlob(function(b){ b ? resolve(b) : reject(new Error('canvas')); }, 'image/png');
    } catch(e){ reject(e); }
  });
}

function blobToBase64(blob){
  return new Promise(function(res, rej){
    const fr = new FileReader();
    fr.onload = function(){ res(String(fr.result).split(',')[1] || ''); };
    fr.onerror = rej;
    fr.readAsDataURL(blob);
  });
}

/* ---------- inbox ---------- */
async function viewInbox(){
  let msgs = [];
  try { msgs = await api.listMessages(); } catch(e){}
  S.msgs = msgs;
  S.unread = msgs.filter(m => !m.read_at).length;
  const anon = msgs.filter(m => m.kind !== 'system');
  const sys = msgs.filter(m => m.kind === 'system');
  return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/safety\')" title="الإبلاغات والحجب">' + IC.shield + '</button>') +
    '<h1 style="font-size:24px">رسايلي</h1>' +
    '<p class="muted">' + (anon.length ? msgCount(anon.length) + '، كلهم من غير اسم.' + (sys.length ? ' وعندك ' + msgCount(sys.length) + ' من همسة في الإشعارات.' : '') : 'كل اللي حد هيبعتهولك هيبان هنا.') + '</p>' +
    (anon.length ? anon.map(m => msgCard(m, false)).join('') :
      '<div class="card flat empty"><div class="big">💌</div><div>لسه مفيش رسايل</div><p class="muted" style="margin-top:10px">ابعت لينك صفحتك لأصحابك وهما هيبدأوا يبعتوا.</p><button class="btn" style="margin-top:8px" onclick="A.share(\'' + esc(profileUrl(S.me.username)) + '\')">شارك صفحتك</button></div>') +
    '</div>';
}

/* ---------- chat identity + reactions ---------- */
function chatAvatar(p){
  const frame = photoFrameSvg(p || {});
  return '<div class="cav' + photoFrameClass(p || {}) + '">' + avHtml((p && (p.name || p.username)) || '?', p && p.avatar, 'avatar sm') + frame + '</div>';
}
function chatName(p, plain){
  return '<span class="cname' + nameFrameClass(p || {}) + userColorClass(p || {}) + '">' + esc((p && (p.name || p.username)) || '') + '</span>' + vBadge(p || {}) + (plain ? '' : titleChip(p || {}));
}
function chatWho(o){
  o = o || {};
  return { name: o.name || o.display_name, username: o.username,
           avatar: o.avatar || o.avatar_url, verified: o.verified,
           equipped_photo_frame: o.equipped_photo_frame || o.photo_frame,
           equipped_name_frame: o.equipped_name_frame || o.name_frame,
           equipped_title: o.equipped_title || o.title,
           username_color: o.username_color || o.color || o.user_color };
}
function msgRow(m, who, scope, canAll, noMenu, purgeOnly){
  const del = !!m.deleted;
  const one = scope === 'chat';            // شات فردي: صورة + نص بس، من غير إطار ولا اسم ولا لقب
  const avatar = one
    ? '<div class="cav">' + avHtml((who && (who.name || who.username)) || '?', who && who.avatar, 'avatar sm') + '</div>'
    : chatAvatar(who);
  const menu = !noMenu;
  const menuBtn = menu ? '<button class="cdel" onclick="event.stopPropagation();A.lpOpen(\'' + scope + '\',' + m.id + ',' + (canAll ? 1 : 0) + ',' + (purgeOnly ? 1 : 0) + ')" aria-label="خيارات">⋯</button>' : '';
  const bubble = '<div class="cmsg' + (m.mine ? ' mine' : '') + (del ? ' gone' : '') + '"' + (menu ? ' data-lp="msg" data-scope="' + scope + '" data-id="' + m.id + '" data-all="' + (canAll ? 1 : 0) + '" data-purge="' + (purgeOnly ? 1 : 0) + '"' : '') + '>' +
    (one ? '' : '<div class="csender">' + chatName(who) +
      '<span class="cuname" dir="ltr">@' + esc(who.username || '') + '</span>' + menuBtn + '</div>') +
    (del ? '<div class="ctext gone-txt">اتمسحت الرسالة</div>'
      : (((m.image_path || m.image_url) ? '<div class="msg-img g-img" onclick="event.stopPropagation();A.imgOpen(this.querySelector(\'img\').src)">' + imgTag(m.image_path || m.image_url, ' draggable="false" oncontextmenu="return false"') + '</div>' : '') +
         (m.body ? '<div class="ctext">' + esc(m.body) + '</div>' : ''))) +
    '<div class="cfoot">' + (one ? menuBtn : '') + '<div class="ctime">' + chatTime(m.created_at) +
      (m.mine ? (m.read ? ' · اتقرت' : ' · اتبعتت') : '') + '</div>' +
      (del ? '' : reactChips(m.reactions, scope, m.id)) + '</div></div>';
  return '<div class="crow' + (m.mine ? ' mine' : '') + '">' + (m.mine ? avatar + bubble : bubble + avatar) + '</div>';
}
function reactChips(list, scope, id){
  const arr = (list || []).filter(r => r && r.count > 0);
  return '<div class="rxs">' + arr.map(r =>
    '<span class="rx' + (r.mine ? ' mine' : '') + '">' + esc(r.emoji) + (r.count > 1 ? ' ' + r.count : '') + '</span>').join('') +
    '<button class="rx add" onclick="A.reactPick(\'' + scope + '\',' + id + ')">＋</button></div>';
}

/* ---------- long press ---------- */
let _lpTimer = null, _lpFired = false;
document.addEventListener('pointerdown', function(e){
  const el = e.target.closest && e.target.closest('[data-lp]');
  if (!el) return;
  clearTimeout(_lpTimer);
  _lpTimer = setTimeout(function(){
    _lpTimer = null;
    _lpFired = true;
    const k = el.getAttribute('data-lp');
    if (k === 'msg') A.lpOpen(el.getAttribute('data-scope'), Number(el.getAttribute('data-id')), el.getAttribute('data-all') === '1', el.getAttribute('data-purge') === '1');
    else if (k === 'poll') A.pollMenu(el.getAttribute('data-id'), el.getAttribute('data-q') || '');
    else if (k === 'row') A.chatMenu(el.getAttribute('data-kind'), el.getAttribute('data-id'), el.getAttribute('data-name') || '');
    setTimeout(function(){ _lpFired = false; }, 700);
  }, 520);
});
['pointerup', 'pointercancel', 'pointermove'].forEach(function(ev){
  document.addEventListener(ev, function(){ if (_lpTimer) { clearTimeout(_lpTimer); _lpTimer = null; } }, true);
});
document.addEventListener('click', function(e){
  if (_lpFired) { e.stopPropagation(); e.preventDefault(); }
}, true);

/* ---------- in-app confirm (بدون ديالوج المتصفح) ---------- */
function confirmBox(opts){
  const o = (typeof opts === 'string') ? { title: opts } : (opts || {});
  return new Promise(function(resolve){
    const old = document.getElementById('cfm'); if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'cfm'; box.className = 'cfm-back';
    box.innerHTML = '<div class="cfm-card" role="dialog" aria-modal="true">' +
      (o.icon ? '<div class="cfm-ic">' + o.icon + '</div>' : '') +
      '<h3 class="cfm-title">' + esc(o.title || 'متأكد؟') + '</h3>' +
      (o.body ? '<p class="cfm-body">' + esc(o.body) + '</p>' : '') +
      '<div class="cfm-btns">' +
        '<button class="btn ghost" data-cfm="0">' + esc(o.cancel || 'إلغاء') + '</button>' +
        '<button class="btn danger" data-cfm="1">' + esc(o.ok || 'امسح') + '</button>' +
      '</div></div>';
    document.body.appendChild(box);
    requestAnimationFrame(function(){ box.classList.add('in'); });
    let settled = false;
    function onKey(e){ if (e.key === 'Escape') { e.preventDefault(); done(false); } }
    function done(v){
      if (settled) return; settled = true;
      document.removeEventListener('keydown', onKey);
      box.classList.remove('in');
      setTimeout(function(){ if (box.parentNode) box.remove(); }, 240);
      resolve(v);
    }
    box.addEventListener('click', function(e){
      const b = e.target.closest('[data-cfm]');
      if (b) { done(b.getAttribute('data-cfm') === '1'); return; }
      if (e.target === box) done(false);
    });
    document.addEventListener('keydown', onKey);
    const ok = box.querySelector('[data-cfm="1"]');
    if (ok) setTimeout(function(){ try { ok.focus(); } catch(e){} }, 60);
  });
}

/* ---------- chat ---------- */
function chatTime(iso){
  const d = new Date(iso), now = new Date();
  const hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  const sameDay = d.toDateString() === now.toDateString();
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (sameDay) return hm;
  if (d.toDateString() === y.toDateString()) return 'أمس ' + hm;
  return d.getDate() + '/' + (d.getMonth() + 1) + ' ' + hm;
}
function chatDay(iso){
  const d = new Date(iso), now = new Date();
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return 'النهاردة';
  if (d.toDateString() === y.toDateString()) return 'أمس';
  return d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear();
}
async function viewChat(){
  let rows = [], groups = [];
  try { rows = await api.chatList(); } catch(e){ rows = []; }
  try { groups = await api.groupList(); } catch(e){ groups = []; }
  rows = (rows || []).concat(groups || []).sort((a, b) => String(b.last_at || '').localeCompare(String(a.last_at || '')));
  let pins = [];
  try { pins = await api.pinList(); } catch(e){ pins = []; }
  let feed = [];
  try { feed = await api.statusFeed(); } catch(e){ feed = []; }
  S.statusFeedCache = feed || [];
  const storyOf = {};
  (feed || []).forEach(function(st){ if (!storyOf[st.owner]) storyOf[st.owner] = st.id; });
  const isPinned = (r) => (pins || []).some(p => p.kind === (r.is_group ? 'group' : 'chat') && p.target === r.id);
  const pinAt = (r) => { const p = (pins || []).find(x => x.kind === (r.is_group ? 'group' : 'chat') && x.target === r.id); return p ? p.at : ''; };
  rows = rows.map(r => Object.assign({}, r, { pinned: isPinned(r), pin_at: pinAt(r) }))
    .sort((a, b) => (b.pinned - a.pinned) || (a.pinned ? String(b.pin_at).localeCompare(String(a.pin_at)) : String(b.last_at || '').localeCompare(String(a.last_at || ''))));
  S.chats = rows;
  S.pins = pins || [];
  const unread = rows.reduce((n, r) => n + (r.unread || 0), 0);
  return '<div class="screen">' + topbar() +
    '<h1 style="font-size:24px">الشات</h1>' +
    '<p class="muted">' + (rows.length ? (rows.length + ' شات' + (unread ? ' · ' + unread + ' رسالة جديدة' : '')) : 'شاتاتك مع أصحابك هتبان هنا.') + '</p>' +
    '<div class="search-row" style="margin:12px 0">' +
      '<input class="input" id="chatUser" placeholder="ابدأ شات: اكتب @اليوزرنيم" dir="ltr">' +
      '<button class="btn small" onclick="A.chatStart()">ابدأ</button></div>' +
    (Object.keys(storyOf).length
      ? '<div class="story-bar">' + Object.keys(storyOf).map(function(u){
          const st = (feed || []).filter(function(x){ return x.owner === u; })[0] || {};
          return '<button class="story-item" onclick="A.statusOpen(\'' + storyOf[u] + '\')">' +
            '<span class="story-ring"><span class="story-av">' + avHtml(st.owner_name || u, st.owner_avatar, 'avatar sm') + '</span></span>' +
            '<span class="story-name">' + esc(st.owner_name || u) + '</span></button>';
        }).join('') + '</div>'
      : '') +
    ((S.me && S.me.username === 'sheko' && !(rows || []).some(function(r){ return r.username === 'hamsa_helper'; })) ? '<div class="row" onclick="A.assistOpen()" style="cursor:pointer;padding:12px 0">' +
        avHtml('مساعد همسة','', 'avatar sm') +
        '<div class="grow" style="margin-inline-start:10px;min-width:0"><div class="title">مساعد همسة ✦</div>' +
        '<div class="sub">مساعد التطبيق — اسألني أي حاجة عن همسة</div></div>' +
        '<div style="color:var(--ink-3)">‹</div></div>' : '') +
    (rows.length ? rows.map(r =>
      '<div class="row" onclick="A.go(\'' + (r.is_group ? '#/g/' : '#/chat/') + r.id + '\')" data-lp="row" data-kind="' + (r.is_group ? 'group' : 'chat') + '" data-id="' + r.id + '" data-name="' + esc(r.name || r.username || '') + '" style="cursor:pointer;padding:12px 0">' +
        (r.pinned ? '<span style="font-size:12px">📌</span>' : '') +
        (storyOf[r.username] ? '<span class="av-ring">' : '') +
        (r.is_group
          ? (r.photo ? '<span class="avatar sm">' + imgTag(r.photo) + '</span>' : avHtml(r.name || r.username, r.avatar, 'avatar sm'))
          : chatAvatar({ name: r.name || r.username, avatar: r.avatar, equipped_photo_frame: r.photo_frame })) +
        (storyOf[r.username] ? '</span>' : '') +
        '<div class="grow" style="margin-inline-start:10px;min-width:0">' +
          '<div class="title" style="display:flex;gap:6px;align-items:center">' +
          (r.is_group
            ? esc(r.name || r.username) + (r.verified ? vBadge({ verified: true }) : '') + '<span class="sub">· ' + (r.members || 0) + ' عضو</span>'
            : chatName({ name: r.name || r.username, verified: r.verified, equipped_name_frame: r.name_frame,
                         equipped_title: r.title, username_color: r.user_color })) +
          (r.unread ? '<span class="anon-new" style="margin:0">' + r.unread + '</span>' : '') + '</div>' +
          '<div class="sub" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' +
            (r.last_body ? ((r.last_mine ? 'إنت: ' : '') + esc(r.last_body)) : (r.is_group ? 'جروب جديد' : 'لسه مفيش رسايل')) + '</div></div>' +
        '<div class="sub" style="white-space:nowrap">' + (r.last_body ? chatTime(r.last_at) : '') + '</div>' +
      '</div>').join('')
      : '<div class="card flat empty"><div class="big">💬</div><div>مفيش شاتات لسه</div><p class="muted" style="margin-top:10px">اكتب يوزرنيم صاحبك فوق وابدأ تكلمه، أو اعمل جروب بالزرار اللي تحت.</p></div>') +
    '</div>' +
    '<button class="fab" onclick="A.go(\'#/g/new\')" aria-label="جروب جديد">+</button>';
}

/* ---------- groups ---------- */
function groupAvatar(g, cls){
  const s = cls || 'avatar sm';
  return g && g.photo ? '<span class="' + s + '">' + imgTag(g.photo) + '</span>'
    : avHtml(g ? (g.name || 'جروب') : 'جروب', null, s);
}
async function viewGroupNew(){
  let friends = [];
  try { const d = await api.socialList(S.me.username, 'friends'); friends = (d && d.items) || []; } catch(e){ friends = []; }
  return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/chat\')">✕</button>') +
    '<h1 style="font-size:24px">جروب جديد</h1>' +
    '<div class="card">' +
      '<div class="row" style="border:0;padding:0;gap:12px;align-items:center">' +
        '<label class="gphoto">' + (S.gPhoto ? imgTag(S.gPhoto) : '📷') +
          '<input type="file" accept="image/*" onchange="A.gPhotoPick(event)" hidden></label>' +
        '<div class="grow"><input class="input" id="gName" placeholder="اسم الجروب" maxlength="60" value="' + esc(S.gName || '') + '"></div>' +
      '</div>' +
      '<p class="muted" style="margin:14px 0 6px">ضيف من أصحابك</p>' +
      (friends.length ? friends.map(f =>
        '<label class="row" style="border:0;padding:8px 0;cursor:pointer">' +
          avHtml(f.display_name || f.name || f.username, f.avatar_url, 'avatar sm') +
          '<div class="grow" style="margin-inline-start:10px"><div class="title">' + esc(f.display_name || f.name || f.username) + '</div>' +
          '<div class="sub">@' + esc(f.username) + '</div></div>' +
          '<input type="checkbox" class="gpick" value="' + esc(f.username) + '" style="width:20px;height:20px">' +
        '</label>').join('')
        : '<p class="muted">لسه مفيش أصحاب. تقدر تضيف أعضاء بعدين من معلومات الجروب.</p>') +
      '<button class="btn" style="margin-top:14px" onclick="A.gCreate()">اعمل الجروب</button>' +
    '</div></div>';
}
function pollCard(p, canPurge){
  const total = p.total || 0;
  const word = rankUnit(total, 'صوت', 'صوتين', 'أصوات');
  const opts = (p.options || []).map(o => {
    const c = o.count || 0;
    const pct = total ? Math.round(c * 100 / total) : 0;
    const mine = p.my_vote === o.id;
    return '<button class="poll-opt' + (mine ? ' on' : '') + '" ' + (p.closed ? 'disabled' : '') + ' onclick="A.pollVote(\'' + p.id + '\',' + o.id + ')">' +
      '<span class="poll-bar" style="width:' + pct + '%"></span>' +
      '<span class="poll-lbl">' + (mine ? '✓ ' : '') + esc(o.label) + '</span>' +
      '<span class="poll-c">' + c + '</span></button>';
  }).join('');
  return '<div class="card poll-card"' + (canPurge ? ' data-lp="poll" data-id="' + esc(p.id) + '" data-q="' + esc(p.question) + '"' : '') + '><div class="poll-q">' + esc(p.question) + (p.closed ? ' <span class="pill gray">مقفول</span>' : '') + '</div>' + opts +
    '<div class="poll-foot">' + word + (p.closed ? '' : ' · دوس على اختيارك، ومحدش بيشوف مين صوّت') + '</div></div>';
}

async function viewGroupThread(id){
  let d = null;
  try { d = await api.groupFetch(id, null); } catch(e){ d = null; }
  if (!d || !d.id) return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/chat\')">✕</button>') +
    '<div class="card empty"><div class="big">👥</div><h2>الجروب مش موجود</h2></div></div>';
  S.group = { id: id, messages: d.messages || [], lastId: (d.messages && d.messages.length) ? d.messages[d.messages.length - 1].id : 0 };
  S.group.me = chatWho(d.me || (S.me || {}));
  S.group.official = !!d.official; S.group.isOwner = !!d.is_owner; S.group.canPurge = !!d.can_purge;
  let polls = [];
  try { polls = await api.pollList(id); } catch(e){ polls = []; }
  let day = '';
  const body = (d.messages || []).map(m => {
    const dd = chatDay(m.created_at);
    const sep = dd !== day ? '<div class="chat-day">' + dd + '</div>' : '';
    day = dd;
    const who = (m.mine && !d.official) ? S.group.me : chatWho({ name: m.sender, username: m.sender_username, avatar: m.sender_avatar,
      verified: m.sender_verified, title: m.sender_title, photo_frame: m.sender_photo_frame,
      name_frame: m.sender_name_frame, color: m.sender_color });
    return sep + msgRow(m, who, 'group', (d.can_purge || m.mine), (!!d.official && !d.can_purge), !!d.can_purge);
  }).join('');
  return '<div class="screen chat-screen' + (d.theme ? ' gtheme-' + d.theme : '') + '">' +
    '<div class="chat-head"><button class="icon-btn" onclick="A.go(\'#/chat\')">‹</button>' +
      '<a href="#/g/' + id + '/info" style="display:flex;gap:8px;align-items:center;text-decoration:none;color:inherit">' +
      groupAvatar(d) + '<div class="chead-txt"><div class="chead-row"><b>' + esc(d.name) + '</b>' +
      (d.verified ? vBadge({verified:true}) : '') + '</div>' +
      '<div class="sub gsub">' + (d.members || 0) + ' عضو · معلومات</div></div></a></div>' +
    '<div id="chatBody" class="chat-body">' + (body || '<p class="muted center" style="margin-top:30px">ابدأ الكلام…</p>') + '</div>' +
    (polls.length ? '<div class="poll-wrap">' + polls.map(p => pollCard(p, !!d.can_purge)).join('') + '</div>' : '') +
    (d.is_owner ? '<div class="poll-new"><button class="btn ghost small" onclick="A.pollOpen(\'' + id + '\')">📊 تصويت جديد</button></div>' : '') +
    (d.official && !d.is_owner
      ? '<div class="chat-input" style="justify-content:center"><span class="muted" style="font-size:13px">📢 جروب إعلانات رسمي — تقدر تقرأ وتتفاعل، والكتابة لفريق همسة بس.</span></div>'
      : '<form class="chat-input" onsubmit="return A.gSend(event)">' +
        '<button type="button" class="icon-btn g-pic" onclick="A.gPickImage()" aria-label="صورة">📷</button>' +
        '<textarea class="input composer" name="body" rows="1" placeholder="اكتب في الجروب…" autocomplete="off" maxlength="2000" oninput="A.grow(this)" onkeydown="return A.compKey(event)"></textarea>' +
        '<button class="btn" type="submit">ابعت</button></form>' +
        '<input type="file" id="gImgInput" accept="image/*" style="display:none" onchange="A.gImgPicked(this)">') +
    '</div>';
}
async function viewGroupInfo(id){
  let g = null;
  try { g = await api.groupInfo(id); } catch(e){ g = null; }
  if (!g || !g.id) return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/chat\')">✕</button>') +
    '<div class="card empty"><div class="big">👥</div><h2>الجروب مش موجود</h2></div></div>';
  S.ginfo = g;
  const link = 'https://hamsaapp.duckdns.org/#/join-group/' + g.invite_code;
  const ROLE = { owner: 'صاحب الجروب', admin: 'أدمن', member: 'عضو' };
  return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/g/' + id + '\')">✕</button>') +
    '<div class="card" style="text-align:center">' + groupAvatar(g, 'avatar lg') +
      '<h2 class="gtitle" style="margin:10px 0 2px">' + esc(g.name) + (g.verified ? vBadge({verified:true}) : '') + '</h2>' +
      (g.description ? '<p class="gdesc">' + esc(g.description) + '</p>' : '') +
      '<div class="sub">' + (g.member_count || (g.members || []).length) + ' عضو</div></div>' +
    (g.locked
      ? (g.my_role === 'owner'
          ? '<div class="card"><h3>الدخول</h3><p class="muted" style="margin:0">الجروب ده مقفول: مفيش لينك دعوة ومحدش يقدر يدخل. الأعضاء اللي جواه بس هما اللي بيشوفوه.</p></div>'
          : '')
      : (g.my_role !== 'owner' ? '' : '<div class="card"><h3>لينك الدعوة</h3>' +
        '<div class="sub" style="word-break:break-all" dir="ltr">' + esc(link) + '</div>' +
        '<div class="btn-row" style="margin-top:10px"><button class="btn small" onclick="A.gCopy()">انسخ اللينك</button>' +
        (g.is_admin ? '<button class="btn small ghost" onclick="A.gNewInvite()">لينك جديد</button>' : '') + '</div>' +
        '<p class="muted" style="margin-top:8px;font-size:12px">أي حد يفتح اللينك يدخل الجروب. لو عملت لينك جديد، القديم بيقف.</p></div>')) +
    (g.is_admin ? '<div class="card"><h3>ثيم الجروب</h3><div class="chip-list">' +
      THEMES.map(t => '<button class="chip ' + ((g.theme || 'default') === t.id ? 'on' : '') + '" onclick="A.gTheme(\'' + t.id + '\')">' + t.label + '</button>').join('') +
      '</div></div>' : '') +
    '<div class="card"><h3>الأعضاء</h3>' +
      (g.official
        ? '<div class="row" style="border:0;padding:8px 0"><div class="avatar sm">✦</div><div class="grow" style="margin-inline-start:10px"><div class="title">فريق همسة ' + vBadge({verified:true}) + '</div><div class="sub">الحساب الرسمي — إعلانات وتحديثات همسة</div></div></div>'
        : '') +
      (g.members_locked && !g.official
        ? '<div class="ch-lock" style="margin:0 0 10px">🔒 إنت شايف عدد الأعضاء بس (' + (g.member_count || 0) + ' عضو). إنك تشوف مين الأعضاء بيفتح مع الباقة الذهبية أو البلاتينية.' +
          '<button class="btn small ghost" style="margin-top:8px" onclick="A.go(\'#/subscribe\')">شوف الباقات</button></div>'
        : '') +
      (g.members_locked || g.official ? [] : (g.members || [])).map(m =>
        '<div class="row" style="border:0;padding:8px 0">' +
          '<a href="#/u/' + encodeURIComponent(m.username) + '" style="display:flex;align-items:center;gap:10px;text-decoration:none;color:inherit;flex:1;min-width:0" onclick="event.stopPropagation()">' +
          chatAvatar(m) +
          '<div class="grow" style="margin-inline-start:10px"><div class="title">' + chatName(m) + (m.is_me ? ' (إنت)' : '') + '</div>' +
          '<div class="sub">@' + esc(m.username) + ' · ' + (ROLE[m.role] || 'عضو') + '</div></div></a>' +
          (m.role === 'owner' ? '' :
            (g.is_admin && m.role === 'member' ? '<button class="btn small ghost" onclick="A.gRole(\'' + esc(m.username) + '\',\'admin\')">أدمن</button>' : '') +
            (g.my_role === 'owner' && m.role === 'admin' ? '<button class="btn small ghost" onclick="A.gRole(\'' + esc(m.username) + '\',\'member\')">شيل الأدمن</button>' : '') +
            ((g.is_admin && !(m.role === 'admin' && g.my_role !== 'owner')) ? '<button class="del" onclick="A.gRemove(\'' + esc(m.username) + '\')">طرد</button>' : '')) +
        '</div>').join('') +
      (g.is_admin ? '<button class="btn ghost" style="margin-top:12px" onclick="A.gAddOpen()">ضيف أعضاء</button>' : '') +
      (S.gAdd ? '<div style="margin-top:10px"><input class="input" id="gAddUser" placeholder="@اليوزرنيم" dir="ltr">' +
        '<button class="btn small" style="margin-top:8px" onclick="A.gAdd()">ضيف</button></div>' : '') +
    '</div>' +
    '<div class="card"><h3>خروج وبلاغ</h3>' +
      (g.official
        ? '<p class="muted" style="margin:0 0 10px;font-size:12px">ده جروب همسة الرسمي — بيوصلك كل جديد، ومش بيتساب.</p>'
        : (g.my_role === 'owner'
          ? '<p class="muted" style="margin:0 0 10px;font-size:12px">إنت صاحب المجموعة. لو خرجت، بنسألك تحب تحذفها ولا تسيبها.</p>'
          : '<button class="btn ghost" style="margin-bottom:10px" onclick="A.gLeave()">خروج من المجموعة</button>')) +
      '<button class="btn ghost" onclick="A.gReportOpen()">🚩 بلّغ عن المجموعة</button>' +
      (S.grep ? '<div style="margin-top:10px"><div class="chip-list">' +
        '<button class="chip" onclick="A.gReport(\'group_name\')">اسم المجموعة</button>' +
        '<button class="chip" onclick="A.gReport(\'group_photo\')">صورة المجموعة</button>' +
        '<button class="chip" onclick="A.gReport(\'group_msg\')">رسالة جوه المجموعة</button>' +
      '</div></div>' : '') +
    '</div></div>';
}
async function viewJoinGroup(code){
  let gid = null, err = '';
  try { gid = await api.groupJoin(code); } catch(e){ err = e.message || 'اللينك مش شغال'; }
  if (gid) { setTimeout(() => A.go('#/g/' + gid), 50); }
  return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/chat\')">✕</button>') +
    (gid ? '<div class="card empty"><div class="big">👥</div><h2>دخلت الجروب</h2><p class="muted">بنجهزهولك…</p></div>'
         : '<div class="card empty"><div class="big">🔗</div><h2>مش عارفين ندخلك</h2><p class="muted">' + esc(err) + '</p></div>') + '</div>';
}
async function viewChatThread(id){
  let d = null;
  try { d = await api.chatFetch(id, null); } catch(e){ d = null; }
  if (!d || !d.id) return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/chat\')">✕</button>') +
    '<div class="card empty"><div class="big">💬</div><h2>الشات مش موجود</h2></div></div>';
  S.chat = { id: id, messages: d.messages || [], lastId: (d.messages && d.messages.length) ? d.messages[d.messages.length - 1].id : 0 };
  S.chat.peer = chatWho({ name: d.name, username: d.username, avatar: d.avatar, verified: d.verified,
    title: d.title, photo_frame: d.photo_frame, name_frame: d.name_frame, user_color: d.user_color });
  S.chat.me = chatWho(d.me || (S.me || {}));
  let day = '';
  const body = (d.messages || []).map(m => {
    const dd = chatDay(m.created_at);
    const sep = dd !== day ? '<div class="chat-day">' + dd + '</div>' : '';
    day = dd;
    return sep + msgRow(m, m.mine ? S.chat.me : S.chat.peer, 'chat', m.mine);
  }).join('');
  return '<div class="screen chat-screen">' +
    '<div class="chat-head"><button class="icon-btn" onclick="A.go(\'#/chat\')">‹</button>' +
      '<a href="#/u/' + encodeURIComponent(d.username) + '" style="display:flex;gap:8px;align-items:center;text-decoration:none;color:inherit">' +
      chatAvatar(S.chat.peer) + '<div class="chead-txt"><div class="chead-row"><span class="chead-namewrap">' + chatName(S.chat.peer, true) + '<span id="streakFlame" class="streak-flame"></span></span></div>' +
      '<div class="sub gsub" dir="ltr">@' + esc(d.username || '') + '</div></div></a></div>' +
    '<div id="chatBody" class="chat-body">' + (body || '<p class="muted center" style="margin-top:30px">ابدأ الكلام…</p>') + '</div>' +
    '<div id="streakLayer" class="streak-layer"></div>' +
    '<form class="chat-input" onsubmit="return A.chatSend(event)">' +
      '<textarea class="input composer" name="body" rows="1" placeholder="اكتب رسالة…" autocomplete="off" maxlength="2000" oninput="A.grow(this)" onkeydown="return A.compKey(event)"></textarea>' +
      '<button class="btn" type="submit">ابعت</button></form>' +
    '</div>';
}

async function viewNotifications(){
  let all = [];
  try { all = await api.listMessages(); } catch(e){}
  let cases = [];
  try { cases = await api.myReportCases(); } catch(e){ cases = []; }
  S.msgs = all;
  S.unread = all.filter(m => !m.read_at).length;
  try { S.ncount = await api.notificationsCount(); } catch(e){}
  // الإشعارات بس هي اللي بتتشال بعد 7 أيام. الرسايل نفسها بتفضل في رسايلي.
  const cutoff = Date.now() - 7 * 86400000;
  const msgs = all.filter(m => new Date(m.created_at).getTime() >= cutoff);
  const anon = msgs.filter(m => m.kind !== 'system');
  const sys = msgs.filter(m => m.kind === 'system');
  const ST = { open: 'مفتوح', warned: 'اتاخد إجراء', dismissed: 'اتجاهل' };
  const sec = (title, body, empty) => '<div class="section-title"><h2>' + title + '</h2></div>' +
    (body ? body : '<div class="card flat empty" style="padding:18px"><div class="muted">' + empty + '</div></div>');
  return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/\')" aria-label="اقفل">✕</button>') +
    '<h1 style="font-size:24px">الإشعارات</h1>' +
    '<p class="muted">' + ((msgs.length || cases.length) ? 'الإشعارات هنا بتتشال بعد 7 أيام. الرسايل اللي الناس بعتتها بتفضل في «رسايلي».' : 'مفيش إشعارات لسه.') + '</p>' +
    sec('رسائل جديدة · ' + anon.length, anon.map(m => msgCard(m, false)).join(''),
      'مفيش رسايل من الناس لسه.') +
    sec('بلاغات · ' + cases.length, cases.map(c =>
      '<div class="msg"><div class="anon-row"><span class="anon-tag">' + IC.shield + 'بلاغ</span>' +
      '<span class="anon-new">' + (ST[c.status] || 'مفتوح') + '</span></div>' +
      (c.body ? '<div class="body">' + esc(c.body) + '</div>' : '<div class="body muted">الرسالة دي اتمسحت بعد 7 أيام</div>') +
      '<div class="meta"><span>' + timeAgo(c.created_at) + '</span></div></div>').join(''),
      'مفيش بلاغات. لو رسالة ضايقتك، اضغط «بلّغ» عليها.') +
    sec('رسائل من النظام · ' + sys.length, sys.map(m => msgCard(m, false)).join(''),
      'مفيش رسايل من النظام.') +
    '</div>';
}

/* ---------- message detail ---------- *//* ---------- message detail ---------- */
function msgOpen(id){
  const m = (S.msgs || []).find(x => x.id === id);
  if (!m) return;
  if (!m.read_at) {
    m.read_at = new Date().toISOString();
    S.ncount = Math.max(0, (S.ncount || 0) - 1);
    syncBellBadge();
    Promise.resolve(api.markMessageRead(id)).catch(function(){});
  }
  const old = document.getElementById('msgmodal'); if (old) old.remove();
  const isSys = m.kind === 'system';
  const box = document.createElement('div');
  box.id = 'msgmodal'; box.className = 'achv-back';
  setTimeout(function(){ hydrateImgs(box); }, 0);
  box.innerHTML = '<div class="achv-card" style="text-align:right;max-height:88vh;display:flex;flex-direction:column">' +
    '<div class="row" style="border:0;padding:0;align-items:center"><div class="grow"><h3 style="margin:0">' + (isSys ? 'رسالة من همسة' : 'رسالة من مجهول') + '</h3>' +
    '<div class="sub">' + timeAgo(m.created_at) + '</div></div>' +
    '<button class="icon-btn" onclick="A.msgClose()" aria-label="اقفل">✕</button></div>' +
    '<div style="overflow:auto;flex:1;min-height:0;margin-top:12px">' +
    (m.body ? '<div style="font-size:15px;line-height:1.9;white-space:pre-wrap;word-break:break-word">' + esc(m.body) + '</div>' : '') +
    ((m.image_path || m.image_url) ? '<div class="msg-img" style="margin-top:10px">' + imgTag(m.image_path || m.image_url) + '</div>' : '') +
    '</div>' +
    (isSys ? '' : '<div class="btn-row" style="margin-top:14px"><button class="btn small" onclick="A.msgStory(\'' + m.id + '\')">تنزيل ستوري</button>' +
      '<button class="btn small ghost" onclick="A.msgReport(\'' + m.id + '\')">بلّغ</button></div>' +
      '<div class="btn-row" style="margin-top:8px"><button class="btn small ghost" onclick="A.msgDelete(\'' + m.id + '\')">مسح</button></div>') +
    '</div>';
  document.body.appendChild(box);
}

/* ---------- safety: reports + blocked ---------- *//* ---------- safety: reports + blocked ---------- */
function devTag(t){
  if (!t) return 'من غير معرّف';
  return 'جهاز ' + String(t).replace(/[^a-z0-9]/gi, '').slice(-4).toUpperCase();
}
function viewSubscribe(){
  return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/me\')">✕</button>') +
    '<h1 style="font-size:24px">الاشتراك</h1>' +
    '<p class="muted">كل باقة بتتجدد كل 30 يوم. الاشتراك بيتم بالواتساب، مفيش دفع جوه التطبيق.</p>' +
    PLANS.map(pl =>
      '<div class="card"><h3 style="margin-bottom:2px">' + pl.label + ' · ' + pl.price + ' جنيه</h3>' +
      '<div class="muted" style="font-size:12px;margin-bottom:6px">كل 30 يوم</div>' +
      '<div class="spec-title">المميزات</div>' +
      '<ul class="perks">' + pl.perks.map(x => '<li>' + x + '</li>').join('') + '</ul>' +
      '<div class="spec-title">المواصفات</div>' +
      '<ul class="perks specs">' + pl.specs.map(r => '<li><b>' + r.k + ':</b> ' + r.v + '</li>').join('') + '</ul>' +
      '<button class="btn" onclick="A.planPick(\'' + pl.id + '\')">اشتراك</button></div>').join('') +
    '<p class="center muted" style="margin-top:6px;font-size:12px">هيفتح واتساب برسالة فيها الباقة اللي اخترتها، ابعت الرسالة وهنكمل معاك.</p>' +
    '</div>';
}

async function viewStatuses(){
  let mine = [], feed = [];
  try { mine = await api.statusMine(); } catch(e){}
  try { feed = await api.statusFeed(); } catch(e){}
  S.statusFeedCache = feed || [];
  const others = (feed || []).filter(s => !s.mine);
  const AUD = { all: 'الكل', followers: 'المتابعين', friends: 'الأصدقاء', private: 'خاص' };
  const left = (s) => {
    const ms = new Date(s.expires_at).getTime() - Date.now();
    if (ms <= 0) return 'خلصت';
    const h = Math.floor(ms / 3600000), m = Math.round((ms % 3600000) / 60000);
    return h > 0 ? ('فاضل ' + h + ' ساعة') : ('فاضل ' + m + ' دقيقة');
  };
  return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/\')">✕</button>') +
    '<h1 style="font-size:24px">الستوري</h1>' +
    '<p class="muted">كل ستوري بتعيش 24 ساعة وبعدها تختفي لوحدها. أقصى حاجة 20 ستوري في نفس الوقت.</p>' +
    '<div class="card"><h3>ستوريهاتك · ' + mine.filter(s => !s.expired).length + ' من 20</h3>' +
    (mine.length ? mine.filter(s => !s.expired).map(s =>
      '<div class="msg" onclick="A.statusOpen(\'' + s.id + '\')" style="cursor:pointer"><div class="body">' + (s.body ? esc(s.body) : imgTag(s.image_path || s.image_url, ' style="max-width:100%;border-radius:12px"')) + '</div>' +
      '<div class="meta"><span>' + AUD[s.audience] + '</span><span class="muted">' + left(s) + '</span>' +
      '<button class="del" onclick="A.statusViewersOpen(\'' + s.id + '\')">شافوها ' + (s.viewers || 0) + '</button>' +
      '<button class="del" onclick="A.statusDel(\'' + s.id + '\')">امسح</button></div></div>').join('')
      : '<p class="muted">مفيش ستوري نازلة. من رسايلك، اضغط «تنزيل ستوري» على أي رسالة وصلتك.</p>') + '</div>' +
    '<div class="card"><h3>ستوري الناس</h3>' +
    (others.length ? others.map(s =>
      '<div class="msg" onclick="A.statusOpen(\'' + s.id + '\')" style="cursor:pointer"><div class="anon-row"><span class="anon-tag">' + esc(s.owner_name || s.owner) + '</span><span class="anon-new">' + AUD[s.audience] + '</span></div>' +
      '<div class="body">' + (s.body ? esc(s.body) : imgTag(s.image_path || s.image_url, ' style="max-width:100%;border-radius:12px"')) + '</div>' +
      '<div class="meta"><span>' + timeAgo(s.created_at) + '</span><span class="muted">' + left(s) + '</span></div></div>').join('')
      : '<p class="muted">مفيش ستوري من حد تاني دلوقتي.</p>') + '</div>' +
    '</div>';
}

async function viewSafety(){
  let reports = [], blocked = [];
  try { reports = await api.listReports(); } catch(e){}
  try { blocked = await api.listBlocked(); } catch(e){}
  return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/inbox\')">✕</button>') +
    '<h1 style="font-size:24px">الإبلاغات والحجب</h1>' +
    '<p class="muted">الرسايل اللي بلّغت عنها، والأجهزة اللي حظرتها من صفحتك.</p>' +
    '<div class="card"><h3>رسايل بلّغت عنها</h3>' +
    (reports.length ? reports.map(m =>
      '<div class="msg"><div class="body">' + esc(m.body) + '</div><div class="meta"><span>' + timeAgo(m.created_at) + '</span>' +
      '<span class="muted">' + devTag(m.sender_token) + '</span>' +
      (m.sender_token ? '<button class="del" onclick="A.blockReported(\'' + esc(m.sender_token) + '\')">احظر الجهاز ده</button>' : '') +
      '<button class="del" onclick="A.delMsg(\'' + m.id + '\')">مسح</button></div></div>').join('')
      : '<p class="muted">مفيش بلاغات. لو حد بعتلك حاجة وحشة، اضغط «بلّغ» على الرسالة نفسها.</p>') + '</div>' +
    '<div class="card"><h3>أجهزة محظورة</h3>' +
    (blocked.length ? blocked.map(b =>
      '<div class="row"><div class="grow"><div class="title">' + devTag(b.token) + '</div>' +
      '<div class="sub">مش هيقدر يبعتلك من الجهاز ده</div></div>' +
      '<button class="btn small soft" onclick="A.unblock(\'' + esc(b.token) + '\')">شيل الحظر</button></div>').join('')
      : '<p class="muted">مفيش حد محظور.</p>') + '</div>' +
    '</div>';
}

/* ---------- admin: tiers ---------- */
async function viewAdmin(){
  if (!S.staff) return '<div class="screen">' + topbar() + '<div class="card empty"><div class="big">🔒</div><h2>الصفحة دي للإدارة</h2></div></div>';
  let rows = S.adminRows;
  if (!rows) { try { rows = await api.adminAccounts(S.adminQ); } catch(e){ rows = []; } S.adminRows = rows; }
  if (!S.cases) { try { S.cases = await api.adminReports(); } catch(e){ S.cases = []; } }
  if (!S.fbAll) { try { S.fbAll = await api.adminFeedback(); } catch(e){ S.fbAll = []; } }
  const counts = { free: 0, silver: 0, gold: 0, platinum: 0 };
  rows.forEach(r => { counts[r.tier || 'free'] = (counts[r.tier || 'free'] || 0) + 1; });
  return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/me\')">✕</button>') +
    '<h1 style="font-size:24px">لوحة الإدارة</h1>' +
    '<p class="muted">' + rows.length + ' حساب · ' + counts.silver + ' فضي · ' + counts.gold + ' ذهبي · ' + counts.platinum + ' بلاتيني</p>' +
    '<input class="input" placeholder="دوّر باسم المستخدم" value="' + esc(S.adminQ) + '" oninput="A.adminSearch(this.value)" style="margin:10px 0 16px">' +
    '<div class="card"><h3>رسالة من همسة</h3>' +
    '<p class="muted" style="margin-bottom:10px;line-height:1.7">بتوصل في «رسائل من النظام» عند اللي تختاره، وبتظهر في جرس الإشعارات.</p>' +
    '<div class="chip-list">' +
      '<button class="chip ' + ((S.bcTarget || 'all') === 'all' ? 'on' : '') + '" onclick="A.bcTarget(\'all\')">كل الحسابات</button>' +
      '<button class="chip ' + (S.bcTarget === 'one' ? 'on' : '') + '" onclick="A.bcTarget(\'one\')">حساب معين</button>' +
    '</div>' +
    (S.bcTarget === 'one' ? '<input class="input" id="bcUser" placeholder="@اسم المستخدم" dir="ltr" style="margin-top:10px" value="' + esc(S.bcUser || '') + '">' : '') +
    '<textarea class="input" id="bcBody" maxlength="500" placeholder="اكتب الرسالة…" style="margin-top:10px;min-height:90px">' + esc(S.bcBody || '') + '</textarea>' +
    '<div class="btn-row" style="margin-top:10px"><button class="btn" onclick="A.bcSend()">ابعت</button></div>' +
    (S.bcResult ? '<p class="muted" style="margin-top:8px">' + esc(S.bcResult) + '</p>' : '') +
    '</div>' +
    ((S.cases || []).length ? '<div class="card"><h3>البلاغات (' + (S.cases || []).filter(c => c.status === 'open').length + ' مفتوح من ' + S.cases.length + ')</h3>' + S.cases.map(c => {
      const open = c.status === 'open';
      const st = c.status === 'warned' ? 'اتاخد إجراء' : (c.status === 'dismissed' ? 'اتجاهل' : 'مفتوح');
      return '<div class="msg"' + (open ? '' : ' style="opacity:.65"') + '><div class="body">' + esc((c.body || c.note || '').slice(0, 200)) + '</div>' +
        '<div class="meta"><span>' + (c.kind === 'group_name' ? 'اسم مجموعة' : c.kind === 'group_photo' ? 'صورة مجموعة' : c.kind === 'group_msg' ? 'رسالة جروب' : (c.target_user ? '@' + esc(c.target_user) : 'جهاز')) + '</span>' +
        (c.reporter ? '<span class="muted">بلّغ عنها @' + esc(c.reporter) + '</span>' : '') +
        '<span class="muted">' + c.strikes + ' مخالفة · ' + c.warns + ' إنذار</span>' +
        '<span class="muted">' + st + ' · ' + timeAgo(c.created_at) + '</span></div>' +
        (open ? '<div class="btn-row" style="margin-top:12px"><button class="btn small" onclick="A.caseAction(' + c.id + ',\'warn\')">إنذار</button>' +
          '<button class="btn small ghost" onclick="A.caseAction(' + c.id + ',\'dismiss\')">تجاهل</button></div>' : '') + '</div>';
      }).join('') + '</div>' : '') +
    ((S.fbAll || []).length ? '<div class="card"><h3>الشكاوي والاقتراحات (' + (S.fbAll || []).filter(f => f.status === 'open').length + ' جديد)</h3>' + S.fbAll.map(f =>
      '<div class="msg"' + (f.status === 'open' ? '' : ' style="opacity:.65"') + '><div class="body">' + esc(f.body) + '</div>' +
      '<div class="meta"><span>' + (f.kind === 'complaint' ? 'شكوى' : 'اقتراح') + '</span>' +
      '<span class="muted">' + (f.guest ? 'زائر' : (f.from_name || '@' + f.from_user)) + '</span>' +
      (f.page ? '<span class="muted">لصفحة @' + esc(f.page) + '</span>' : '') +
      '<span class="muted">' + timeAgo(f.created_at) + '</span>' +
      (f.status === 'open'
        ? '<button class="del" onclick="A.fbDone(' + f.id + ')">تم</button>'
        : '<span class="muted">اتقفلت</span>') + '</div></div>').join('') + '</div>' : '') +
    (rows.length ? rows.map(r =>
      '<div class="card admin-row">' +
        '<div class="ar-top">' + avHtml(r.display_name, r.avatar_url, 'avatar sm') +
          '<div class="ar-txt"><b>' + esc(r.display_name) + vBadge(r) + ' ' + tierBadge(r.tier) + '</b>' +
          '<span dir="ltr">@' + esc(r.username) + '</span></div>' +
          '<div class="ar-stats">' + r.messages + ' رسالة · ' + r.quizzes + ' اختبار' +
            (r.tier_changed_at ? '<br><span style="font-weight:600">اتغيرت ' + timeAgo(r.tier_changed_at) + '</span>' : '') + '</div>' +
        '</div>' +
        '<div class="tier-chips"><button class="tchip ' + (r.verified ? 'on vch' : 'vch') + '" onclick="A.setVerified(\'' + esc(r.username) + '\',' + (r.verified ? 'false' : 'true') + ')">' + (r.verified ? '✓ موثّق' : '✓ وثّقه') + '</button></div>' +
        '<div class="tier-chips">' + TIER_ORDER.map(t =>
          '<button class="tchip ' + ((r.tier || 'free') === t ? 'on ' + TIERS[t].cls : '') + '" onclick="A.setTier(\'' + esc(r.username) + '\',\'' + t + '\')">' +
          (TIERS[t].mark ? TIERS[t].mark + ' ' : '') + TIERS[t].label + '</button>').join('') + '</div>' +
      '</div>').join('')
      : '<div class="card empty"><div class="big">👥</div><div>مفيش حسابات بالاسم ده</div></div>') +
    '</div>';
}

/* ---------- search ---------- */
async function viewSearch(q){
  const term = String(q || '').trim();
  let rows = [], sugg = [], hist = [];
  const _noAI = function(p){ return String((p && p.username) || '').toLowerCase() !== 'hamsa_ai'; };
  if (term) { try { rows = await api.searchProfiles(term); } catch(e){ rows = []; } rows = (rows || []).filter(_noAI); }
  if (term && S.me) { api.searchHistoryAdd(term); }
  if (!term) {
    try { sugg = await api.suggestedAccounts(10); } catch(e){ sugg = []; }
    sugg = (sugg || []).filter(_noAI);
    if (S.me) { try { hist = await api.searchHistory(); } catch(e){ hist = []; } }
  }
  const suggHtml = (!term && sugg.length)
    ? '<div class="sec-head"><h3 style="margin:0">حسابات مقترحة</h3></div>' +
      '<div class="sugg-strip">' + sugg.map(p =>
        '<button class="sugg-item" onclick="A.openProfile(\'' + esc(p.username) + '\')">' +
          '<div class="av-wrap' + photoFrameClass(p) + '" style="margin:0 auto">' + avHtml(p.display_name, p.avatar_url, 'avatar') + '</div>' +
          '<div class="sugg-name">' + esc(p.display_name) + vBadge(p) + '</div>' +
          '<div class="sugg-sub" dir="ltr">@' + esc(p.username) + '</div>' +
        '</button>').join('') + '</div>'
    : '';
  const histHtml = (!term && hist.length)
    ? '<div class="sec-head"><h3 style="margin:0">آخر البحث</h3>' +
      '<button class="btn ghost small" onclick="A.clearHistory()">امسح</button></div>' +
      '<div class="chip-list">' + hist.map(h => '<button class="chip" onclick="A.go(\'#/search/' + encodeURIComponent(h) + '\')">' + esc(h) + '</button>').join('') + '</div>'
    : '';
  return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/\')">✕</button>') +
    '<h1 style="font-size:24px">دوّر على حد</h1>' +
    '<form onsubmit="return A.doSearch(event)" style="margin:10px 0 16px">' +
      '<div class="search-row"><input class="input" name="q" value="' + esc(term) + '" placeholder="اسم أو @يوزرنيم" autocomplete="off">' +
      '<button class="btn small" type="submit">بحث</button></div></form>' +
    suggHtml + histHtml +
    (!term ? '<p class="muted">اكتب اسم حد أو اليوزرنيم بتاعه.</p>' :
      (rows.length ? '<p class="muted">' + rows.length + ' نتيجة</p>' + rows.map(p =>
        '<div class="card flat" style="margin-bottom:10px;cursor:pointer" onclick="A.go(\'#/u/' + encodeURIComponent(p.username) + '\')">' +
          '<div class="row" style="border:0;padding:0">' + avHtml(p.display_name, p.avatar_url, 'avatar sm') +
          '<div class="grow"><div class="title">' + esc(p.display_name) + vBadge(p) + ' ' + tierBadge(p.tier) + '</div>' +
          '<div class="sub" dir="ltr">@' + esc(p.username) + '</div></div><div style="color:var(--ink-3)">‹</div></div></div>').join('')
        : '<div class="card empty"><div class="big">🔍</div><div>مفيش حد بالاسم ده</div><p class="muted" style="margin-top:10px">جرّب اسم تاني أو اليوزرنيم.</p></div>')) +
    '</div>';
}

/* ---------- حائط همسة: مفيش عرض للمستخدم دلوقتي (المحتوى من الأدمن بس) ---------- */
async function viewWall(){
  location.hash = '#/';
  return '';
}

/* ---------- friends / followers / following lists ---------- */
async function viewList(username, kind){
  const label = SOC_LABELS[kind] || 'قائمة';
  const back = '#/u/' + encodeURIComponent(username);
  const head = topbar('<button class="icon-btn" onclick="A.go(\'' + back + '\')">‹</button>');
  const p = await api.getProfile(username);
  if (!p) return '<div class="screen">' + head + '<div class="card empty"><div class="big">🤷</div><h2>مفيش حد بالاسم ده</h2><button class="btn" onclick="A.go(\'#/\')">رجوع</button></div></div>';
  let d = null;
  try { d = await api.socialList(p.username, kind); } catch(e){ d = null; }
  if (!d || d.ok === false) return '<div class="screen">' + head + '<div class="card empty"><div class="big">😕</div><h2>مش عارفين نجيب القائمة</h2><p class="muted">جرّب تاني.</p><button class="btn" onclick="A.go(\'' + back + '\')">رجوع</button></div></div>';
  const rows = Array.isArray(d.items) ? d.items : [];
  const mine = S.me && S.me.username === p.username;
  return '<div class="screen">' + head +
    '<h1 style="font-size:24px">' + label + '</h1>' +
    '<p class="muted">' + (mine ? 'قوائمك' : label + ' ' + esc(p.display_name)) + ' · ' + rows.length + '</p>' +
    (d.hidden
      ? '<div class="card empty"><div class="big">🔒</div><div>القوائم مخفية</div><p class="muted" style="margin-top:10px">' + esc(p.display_name) + ' قفل القوائم على الناس.</p><button class="btn" onclick="A.go(\'' + back + '\')">رجوع لصفحته</button></div>'
      : (rows.length
        ? rows.map(r => '<div class="card flat" style="margin-bottom:10px;cursor:pointer" onclick="A.go(\'#/u/' + encodeURIComponent(r.username) + '\')">' +
            '<div class="row" style="border:0;padding:0"><div class="av-wrap' + photoFrameClass(r) + '" style="margin:0">' + avHtml(r.display_name, r.avatar_url, 'avatar sm') + '</div>' +
            '<div class="grow"><div class="title">' + esc(r.display_name) + vBadge(r) + ' ' + tierBadge(r.tier) + '</div>' +
            '<div class="sub" dir="ltr"><span class="uname' + userColorClass(r) + '">@' + esc(r.username) + '</span></div></div><div style="color:var(--ink-3)">‹</div></div></div>').join('')
        : '<div class="card empty"><div class="big">🫥</div><div>لسه مفيش حد هنا</div><p class="muted" style="margin-top:10px">' + (kind === 'friends' ? 'مفيش أصدقاء لسه.' : kind === 'followers' ? 'مفيش حد بيتابعه لسه.' : 'مش متابع حد لسه.') + '</p></div>')) +
    '</div>';
}

/* ---------- الأصدقاء وطلبات الصداقة ---------- */
async function viewFriends(){
  const me = S.me;
  let reqs = [], fr = [], following = {};
  try { reqs = await api.friendRequests(); } catch(e){ reqs = []; }
  try { const d = await api.socialList(me.username, 'friends'); fr = (d && d.items) || []; } catch(e){ fr = []; }
  try {
    const d2 = await api.socialList(me.username, 'following');
    ((d2 && d2.items) || []).forEach(p => { following[String(p.username).toLowerCase()] = true; });
  } catch(e){}
  S.freq = reqs.length;
  const personRow = (r, extra) =>
    '<div class="card flat" style="margin-bottom:10px">' +
      '<div class="row" style="border:0;padding:0">' +
        '<div class="av-wrap' + photoFrameClass(r) + '" style="margin:0;cursor:pointer" onclick="A.go(\'#/u/' + encodeURIComponent(r.username) + '\')">' + avHtml(r.display_name, r.avatar_url, 'avatar sm') + '</div>' +
        '<div class="grow" style="cursor:pointer" onclick="A.go(\'#/u/' + encodeURIComponent(r.username) + '\')"><div class="title">' + esc(r.display_name) + vBadge(r) + '</div>' +
        '<div class="sub" dir="ltr">@' + esc(r.username) + '</div></div>' +
        (extra || '') +
      '</div></div>';
  const acceptBtn = (u) => '<button class="btn small" onclick="A.friendDo(\'' + esc(u) + '\',\'accept\')">قبول</button>';
  const declineBtn = (u) => '<button class="btn small ghost" onclick="A.friendDo(\'' + esc(u) + '\',\'decline\')">رفض</button>';
  const friendRow = (r) => {
    const u = String(r.username);
    const isFol = !!following[u.toLowerCase()];
    const open = S.fmenu === u;
    const chatBtn = '<button class="btn small soft" onclick="A.chatWith(\'' + esc(u) + '\')">شات</button>';
    const dotsBtn = '<button class="icon-btn dots" aria-label="خيارات" onclick="A.fmenu(\'' + esc(u) + '\')">⋯</button>';
    const menu = open
      ? '<div class="fmenu">' +
          '<button class="fmenu-item" onclick="A.followToggle(\'' + esc(u) + '\',' + (isFol ? 'true' : 'false') + ')">' + (isFol ? 'إلغاء المتابعة' : 'متابعة') + '</button>' +
          '<button class="fmenu-item danger" onclick="A.unfriend(\'' + esc(u) + '\',\'' + esc(r.display_name) + '\')">إزالة الصديق</button>' +
        '</div>'
      : '';
    return '<div class="card flat" style="margin-bottom:10px">' +
      '<div class="row" style="border:0;padding:0">' +
        '<div class="av-wrap' + photoFrameClass(r) + '" style="margin:0;cursor:pointer" onclick="A.go(\'#/u/' + encodeURIComponent(u) + '\')">' + avHtml(r.display_name, r.avatar_url, 'avatar sm') + '</div>' +
        '<div class="grow" style="cursor:pointer" onclick="A.go(\'#/u/' + encodeURIComponent(u) + '\')"><div class="title">' + esc(r.display_name) + vBadge(r) + '</div>' +
        '<div class="sub" dir="ltr">@' + esc(u) + '</div></div>' +
        '<div class="friend-actions">' + chatBtn + dotsBtn + '</div>' +
      '</div>' + menu + '</div>';
  };
  return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/search\')" aria-label="دوّر على حد">' + IC.user + '</button>') +
    '<h1 style="font-size:24px">الأصدقاء</h1>' +
    '<p class="muted">أصدقاؤك وطلبات الصداقة في مكان واحد.</p>' +
    '<div class="section-title"><h2 style="margin:0">طلبات الصداقة</h2>' +
      (reqs.length ? '<span class="muted">' + reqs.length + ' طلب</span>' : '') + '</div>' +
    (reqs.length
      ? reqs.map(r => personRow(r, '<div style="display:flex;gap:8px">' + acceptBtn(r.username) + declineBtn(r.username) + '</div>')).join('')
      : '<div class="card flat empty" style="padding:18px"><div class="big">📭</div><div>مفيش طلبات صداقة جديدة</div><p class="muted" style="margin-top:8px;font-size:13px">لما حد يبعتلك طلب هتلاقيه هنا.</p></div>') +
    '<div class="section-title"><h2 style="margin:0">أصدقاؤك</h2>' +
      (fr.length ? '<span class="muted">' + fr.length + '</span>' : '') + '</div>' +
    (fr.length
      ? fr.map(friendRow).join('')
      : '<div class="card flat empty" style="padding:18px"><div class="big">🫂</div><div>لسه مفيش أصدقاء</div><p class="muted" style="margin-top:8px;font-size:13px">دوّر على حد بالاسم وابعتله طلب صداقة.</p><button class="btn" style="margin-top:12px" onclick="A.go(\'#/search\')">دوّر على حد</button></div>') +
    '</div>';
}

/* ---------- public profile ---------- */
function sendFormCard(p){
  const maxLen = TIER_MAX[tierOf(p)] || 500;
  return '<div class="card"><h3>ابعت رسالة لـ' + esc(p.display_name) + '</h3>' +
    '<p class="muted" style="margin-bottom:14px">مش هيشوف اسمك، فاكتب اللي في نفسك بصراحة. خليها حلوة.</p>' +
    '<form onsubmit="return A.send(event,\'' + esc(p.id) + '\',\'' + esc(p.username) + '\')">' +
    '<textarea class="input" name="body" maxlength="' + maxLen + '" placeholder="اكتب هنا…" oninput="A.count(this)">' + esc((readDraft() && readDraft().u === p.username) ? readDraft().b : '') + '</textarea>' +
    '<div class="emoji-row">' + ['😍','😂','🥺','💜','🔥','👏','🙏','😅','😭','✨','💔','🤍'].map(e => '<button type="button" class="em" onclick="A.emoji(\'' + e + '\')">' + e + '</button>').join('') + '</div>' +
    '<div id="imgPrev">' + (S.imgData ? '<div class="preview"><img src="' + esc(S.imgData) + '"><button type="button" class="x" onclick="A.clearImg()">✕</button></div>' : '') + '</div>' +
    '<div class="send-row" style="align-items:center;gap:8px">' +
    '<label class="attach" aria-label="صورة" title="صورة">📷<input type="file" accept="image/*" onchange="A.pickImg(event)" hidden></label>' +
    '<span class="hint" id="counter" style="margin-inline-start:auto">' + maxLen + ' حرف كحد أقصى</span></div>' +
    '<button class="btn" style="margin-top:12px" type="submit">ابعت من غير اسم</button></form></div>';
}

/* صفحة حساب حد تاني للي داخل بحسابه: تفاصيل كاملة زي الأول */
function viewProfileOther(p, sent, soc, pwall, info){
  const brand = topbar('<button class="icon-btn" onclick="if(history.length>1){history.back()}else{A.go(\'#/\')}">‹</button>');
  const rel = (soc && soc.relation) || null;
  const wallCard = (pwall && pwall.length)
    ? '<div class="card"><h3>كلام وصله ونشره</h3>' +
      pwall.map(m => '<div class="msg" style="margin-top:10px">' +
        imgTag(m.image_path || m.image_url, ' style="width:100%;border-radius:12px;margin-bottom:8px"') +
        '<div class="msg-body">' + esc(m.body) + '</div>' +
        '<div class="muted" style="font-size:11px;margin-top:6px">' + esc(timeAgo(m.created_at)) + '</div></div>').join('') +
      '</div>'
    : '';
  const sentCard = '<div class="card sent-card">' +
    '<div class="sent-check">' + IC.check + '</div>' +
    '<h2>رسالتك وصلت</h2>' +
    '<p class="sent-line">وصلت لـ <b>' + esc(p.display_name) + '</b> من غير اسم.</p>' +
    '<div class="sent-note">محدش هيعرف إنك اللي بعتها، ومش هتوصلك أي إشعار.</div>' +
    '<button class="btn" onclick="A.sentAgain()">ابعت رسالة تانية</button></div>';
  return '<div class="screen">' + brand +
    '<div class="card tint center" style="padding:26px 18px">' +
      '<div style="display:flex;justify-content:center;margin-bottom:16px"><div class="av-wrap' + photoFrameClass(p) + '">' + avHtml(p.display_name, p.avatar_url, 'avatar lg') + photoFrameSvg(p) + '</div></div>' +
      '<h2 class="name-frame' + nameFrameClass(p) + '" style="margin-bottom:2px">' + esc(p.display_name) + vBadge(p) + '</h2>' +
      (titleChip(p) ? '<div style="margin-top:6px">' + titleChip(p) + '</div>' : '') +
      '<div class="muted"><span dir="ltr" class="uname' + userColorClass(p) + '">@' + esc(p.username) + '</span></div>' +
      (p.bio ? '<p style="margin-top:12px">' + esc(p.bio) + '</p>' : '') +
    '</div>' +
    '<div class="card"><h3>عن ' + esc(p.display_name) + '</h3>' +
      (soc ? '<div class="stats" style="margin-top:8px">' +
          '<div class="stat"><b>' + (soc.friends || 0) + '</b><span>أصدقاء</span></div>' +
          '<div class="stat"><b>' + (soc.followers || 0) + '</b><span>متابعين</span></div>' +
          '<div class="stat"><b>' + (soc.following || 0) + '</b><span>بيتابع</span></div>' +
        '</div>' : '') +
      (info && info.created_at ? '<p class="muted" style="margin-top:10px;font-size:12px">معانا من ' + esc(monthYear(info.created_at)) + '</p>' : '') +
      (soc
        ? '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px">' + socialButtons(p, rel, soc.is_following) +
          '<button class="btn small soft" onclick="A.chatWith(\'' + esc(p.username) + '\')">شات</button>' +
          '</div>' +
          (soc.can_see_lists === false ? '<p class="muted" style="margin-top:8px;font-size:12px">القوائم مخفية صاحب الصفحة.</p>' : '')
        : '') +
    '</div>' +
    (sent ? sentCard : sendFormCard(p)) +
    wallCard +
    '<div class="card" style="text-align:center"><h3>للاقتراحات والشكاوي</h3>' +
    '<p class="muted" style="margin-bottom:10px;font-size:13px">عندك شكوى أو اقتراح لهمسة؟ ابعتهولنا هنا.</p>' +
    '<button class="btn soft" onclick="A.feedbackOpen(\'' + esc(p.username) + '\')">للاقتراحات والشكاوي</button></div>' +
    '</div>';
}

function aiProfileView(){
  let c = S.aiCust || { name: null, avatar: null, tier: ((S.me && S.me.tier) || 'free') };
  try {
    const tier = c.tier || 'free';
    const canName = (tier === 'gold' || tier === 'platinum');
    const canImg = (tier === 'platinum');
    const rawName = (c.name && String(c.name).trim()) ? String(c.name).trim() : 'همسة';
    const alreadyAi = /(\bAI\b|\(AI\))\s*$/i.test(rawName);
    const nm = alreadyAi ? rawName : (rawName + ' (AI)');
    const av = (c.avatar && String(c.avatar).trim()) ? c.avatar : 'https://hamsaapp.duckdns.org/ai-avatar.png';
    const lock = (ok) => ok ? '' : ' 🔒';
    return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(A.aiBackHash())">✕</button>') +
      '<div class="card center" style="padding:26px 18px;margin-top:10px">' +
        '<div style="display:flex;justify-content:center;margin:0 0 4px">' + avHtml(nm, av, 'avatar xl') + '</div>' +
        '<h2 style="margin:12px 0 4px">' + esc(nm) + '</h2>' +
        '<div class="muted" dir="ltr" style="font-size:13px">@hamsa_ai</div>' +
        '<p class="muted" style="margin:14px 0 0;line-height:1.9">مساعد همسة الذكي. اسألني أي حاجة — نصايح، أفكار، كلام، أو قولي «ارسملي…» وأعملك صورة.</p>' +
        '<div style="display:flex;gap:8px;margin-top:18px;flex-wrap:wrap;justify-content:center">' +
          '<button class="btn ghost" onclick="A.aiNameAsk()">تغيير الاسم' + lock(canName) + '</button>' +
          '<label class="btn ghost" style="margin:0" onclick="return A.aiAvatarGate()">إضافة صورة' + lock(canImg) +
            '<input type="file" accept="image/*" style="display:none" onchange="A.aiAvatarPick(event)"></label>' +
        '</div>' +
        (canName ? '' : '<p class="muted" style="margin:12px 0 0;font-size:12px">تغيير الاسم مع الباقة الذهبية · الصورة مع البلاتينية</p>') +
      '</div></div>';
  } catch(e){
    return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(A.aiBackHash())">✕</button>') +
      '<div class="card center" style="padding:26px 18px;margin-top:10px">' +
        '<h2 style="margin:12px 0 4px">همسة (AI)</h2>' +
        '<div class="muted" dir="ltr" style="font-size:13px">@hamsa_ai</div>' +
      '</div></div>';
  }
}
async function viewPublic(username){
  if (String(username || '').toLowerCase() === 'hamsa_ai') { A.aiLoadCustom(); return aiProfileView(); }
  const p = await api.getProfile(username);
  const isMine = !!(p && S.me && S.me.id === p.id);
  let info = null, soc = null, pwall = [];
  if (p && !isMine) { await api.trackView(p.username, device()); try { await api.visitProfile(p.username); } catch(e){} }
  if (p && isMine) {
    try { info = await api.profileInfo(p.username); } catch(e){ info = null; }
    try { soc = await api.socialInfo(p.username); } catch(e){ soc = null; }
    try { pwall = await api.profileWall(p.username); } catch(e){ pwall = []; }
  }
  if (p && !isMine && S.me) {
    try { info = await api.profileInfo(p.username); } catch(e){ info = null; }
    try { soc = await api.socialInfo(p.username); } catch(e){ soc = null; }
    try { pwall = await api.profileWall(p.username); } catch(e){ pwall = []; }
  }
  if (!S.warnLoaded) { S.warnLoaded = true; try { S.warn = await api.deviceWarnings(device()); } catch(e){ S.warn = []; } }
  if (!p) return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/\')">✕</button>') +
    '<div class="card empty"><div class="big">🤷</div><h2>مفيش حد بالاسم ده</h2><p class="muted">يمكن اللينك قديم أو مكتوب غلط.</p><button class="btn" onclick="A.go(\'#/\')">رجوع</button></div></div>';
  const mine = S.me && S.me.id === p.id;
  const sent = S.publicSent === p.username;
  const themed = themeClass(p);
  S.viewTheme = themed;
  if (!mine) return S.me ? viewProfileOther(p, sent, soc, pwall, info) : viewPublicVisitor(p, sent);
  const brand = topbar('<button class="icon-btn" onclick="A.go(\'#/inbox\')">' + IC.chat + '</button>');
  return '<div class="screen">' + brand +
    '<div class="card tint center" style="padding:26px 18px">' +
      '<div style="display:flex;justify-content:center;margin-bottom:16px"><div class="av-wrap' + photoFrameClass(p) + '">' + avHtml(p.display_name, p.avatar_url, 'avatar lg') + photoFrameSvg(p) + '</div></div>' +
      '<h2 class="name-frame' + nameFrameClass(p) + '" style="margin-bottom:2px">' + esc(p.display_name) + vBadge(p) + '</h2>' +
      (titleChip(p) ? '<div style="margin-top:6px">' + titleChip(p) + '</div>' : '') +
      '<div class="muted"><span dir="ltr" class="uname' + userColorClass(p) + '">@' + esc(p.username) + '</span></div>' +
      (p.bio ? '<p style="margin-top:12px">' + esc(p.bio) + '</p>' : '') +
    '</div>' +
    (info && (info.created_at || info.views)
      ? '<div class="card"><h3>عن ' + esc(p.display_name) + '</h3>' +
        '<div class="stats" style="margin-top:8px">' +
          '<div class="stat"><b style="font-size:15px">' + esc(monthYear(info.created_at)) + '</b><span>معانا من</span></div>' +
          '<div class="stat"><b style="font-size:15px">' + esc(coarseSeen(info.last_seen_at)) + '</b><span>آخر ظهور</span></div>' +
        '</div>' +
        '<div class="stats" style="margin-top:10px">' +
          '<div class="stat"><b>' + (info.visitors || 0) + '</b><span>زوار</span></div>' +
          '<div class="stat"><b>' + (info.views || 0) + '</b><span>مشاهدات</span></div>' +
        '</div>' +
        '<p class="muted" style="margin-top:10px;font-size:12px">الزوار: عدد الأشخاص اللي فتحوا الصفحة. المشاهدات: كل مرة تتفتح فيها، حتى لو نفس الشخص.</p>' +
        '</div>'
      : '') +
    (soc && soc.relation
      ? '<div class="card"><h3>الأصدقاء والمتابعة</h3>' +
        socStats(soc, p.username, soc.can_see_lists !== false) +
        (soc.can_see_lists === false ? '<p class="muted" style="margin-top:8px;font-size:12px">القوائم مخفية صاحب الصفحة.</p>' : '') +
        (mine ? '' : (S.me
          ? '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px">' + socialButtons(p, soc.relation, soc.is_following) +
            (S.me && S.me.username !== p.username ? '<button class="btn small ghost" onclick="A.chatWith(\'' + esc(p.username) + '\')">شات</button>' : '') + '</div>'
          : '<p class="muted" style="margin-top:10px;font-size:12px">اعمل حسابك عشان تضيفه صديق أو تتابعه.</p>')) +
        '</div>'
      : '') +
    '<div class="card" style="text-align:center"><h3>للاقتراحات والشكاوي</h3>' +
    '<p class="muted" style="margin-bottom:10px;font-size:13px">عندك شكوى أو اقتراح لهمسة؟ ابعتهولنا هنا.</p>' +
    '<button class="btn soft" onclick="A.feedbackOpen(\'' + esc(p.username) + '\')">للاقتراحات والشكاوي</button></div>' +
    (pwall && pwall.length
      ? '<div class="card"><h3>كلام وصله ونشره</h3>' +
        pwall.map(m => '<div class="msg" style="margin-top:10px">' +
          imgTag(m.image_path || m.image_url, ' style="width:100%;border-radius:12px;margin-bottom:8px"') +
          '<div class="msg-body">' + esc(m.body) + '</div>' +
          '<div class="muted" style="font-size:11px;margin-top:6px">' + esc(timeAgo(m.created_at)) + '</div></div>').join('') +
        '</div>'
      : '') +
    (mine ?
      '<div class="card"><h3>دي صفحتك</h3><p class="muted">أي حد يفتح اللينك ده يقدر يبعتلك رسالة من غير اسم.</p>' + linkCard(profileUrl(p.username)) +
      '<button class="btn" style="margin-top:12px" onclick="A.share(\'' + esc(profileUrl(p.username)) + '\')">شارك اللينك</button></div>'
      :
      (sent ?
        '<div class="card sent-card">' +
        '<div class="sent-check">' + IC.check + '</div>' +
        '<h2>رسالتك وصلت</h2>' +
        '<p class="sent-line">وصلت لـ <b>' + esc(p.display_name) + '</b> من غير اسم.</p>' +
        '<div class="sent-note">محدش هيعرف إنك اللي بعتها، ومش هتوصلك أي إشعار.</div>' +
        '<button class="btn" onclick="A.sentAgain()">ابعت رسالة تانية</button>' +
        '<button class="btn ghost" style="margin-top:10px" onclick="A.authGo(\'#/join\')">اعمل صفحتك انت كمان</button></div>'
        :
        ((S.warn || []).filter(w => !w.seen).length ? '<div class="card" style="border-color:#F1C9C9;background:#FFF7F7"><h3 style="color:#B42318;margin-bottom:6px">إنذار</h3>' +
          '<p class="muted" style="margin:0 0 10px;font-size:13px;line-height:1.7">وصلتنا رسايل من الجهاز ده فيها كلام مسيء. لو اتكرر، الجهاز ممكن يتوقف عن الإرسال. خليها محترمة.</p>' +
          '<button class="btn small soft" onclick="A.ackWarn(' + (S.warn.filter(w => !w.seen)[0] || {}).id + ')">فهمت</button></div>' : '') +
        sendFormCard(p) +
        (S.me ? '' : '<p class="center muted" style="margin-top:16px">عايز رسايل انت كمان؟ <a href="#/join" onclick="event.preventDefault();return A.authGo(\'#/join\')" style="color:var(--brand);font-weight:700">اعمل صفحتك</a></p>'))) +
    '</div>';
}

/* ---------- صفحة اللينك للزائر: صندوق الرسالة بس، من غير أي معلومات عن صاحب الصفحة ---------- */
const EMOJI_CATS = [
  { id:'smileys', ic:'😀', name:'وشوش', list:'😀 😃 😄 😁 😆 😅 😂 🤣 🥲 ☺️ 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😗 😙 😚 😋 😛 😝 😜 🤪 🤨 🧐 🤓 😎 🥸 🤩 🥳 😏 😒 😞 😔 😟 😕 🙁 ☹️ 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤬 🤯 😳 🥵 🥶 😱 😨 😰 😥 😓 🤗 🤔 🫣 🤭 🫢 🤫 🤥 😶 🫥 😐 😑 😬 🫠 🙄 😯 😦 😧 😮 😲 🥱 😴 🤤 😪 😵 🫨 🤐 🥴 🤢 🤮 🤧 😷 🤒 🤕 🤑 🤠 😈 👿 👹 👺 🤡 💩 👻 💀 ☠️ 👽 👾 🤖 🎃 😺 😸 😹 😻 😼 😽 🙀 😿 😾 🙈 🙉 🙊' },
  { id:'hearts', ic:'💜', name:'قلوب', list:'❤️ 🩷 🧡 💛 💚 💙 🩵 💜 🤎 🖤 🩶 🤍 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟 ♥️ 💌 💋 🫶 💐 🌹 🌷 🥀 💍 💎' },
  { id:'hands', ic:'✋', name:'إيدين', list:'👋 🤚 🖐️ ✋ 🖖 👌 🤌 🤏 ✌️ 🤞 🫰 🤟 🤘 🤙 👈 👉 👆 🖕 👇 ☝️ 🫵 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 🫶 👐 🤲 🤝 🙏 ✍️ 💅 🤳 💪 🦾 🦵 🦶 👂 🦻 👃 🧠 🫀 🫁 🦷 🦴 👀 👁️ 👅 👄 🫦' },
  { id:'people', ic:'🙋', name:'ناس', list:'👶 🧒 👦 👧 🧑 👱 👨 🧔 👩 🧓 👴 👵 🙍 🙎 🙅 🙆 💁 🙋 🧏 🙇 🤦 🤷 👮 🕵️ 💂 👷 🤴 👸 👳 👲 🧕 🤵 👰 🤰 🤱 👼 🎅 🤶 🦸 🦹 🧙 🧚 🧛 🧜 🧝 🧞 🧟 🧌 💆 💇 🚶 🧍 🧎 🏃 💃 🕺 👯 🧖 🧗 👫 👭 👬 💏 💑 👪 🗣️ 👤 👥' },
  { id:'animals', ic:'🐶', name:'حيوانات', list:'🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐽 🐸 🐵 🐒 🐔 🐧 🐦 🐤 🐣 🐥 🦆 🦅 🦉 🦇 🐺 🐗 🐴 🦄 🐝 🪱 🐛 🦋 🐌 🐞 🐜 🪰 🪲 🪳 🦟 🦗 🕷️ 🕸️ 🦂 🐢 🐍 🦎 🦖 🦕 🐙 🦑 🦐 🦞 🦀 🐡 🐠 🐟 🐬 🐳 🐋 🦈 🪸 🐊 🐅 🐆 🦓 🦍 🦧 🐘 🦛 🦏 🐪 🐫 🦒 🦘 🦬 🐃 🐂 🐄 🐎 🐖 🐏 🐑 🦙 🐐 🦌 🐕 🐩 🦮 🐈 🐓 🦃 🦤 🦚 🦜 🦢 🦩 🕊️ 🐇 🦝 🦨 🦡 🦫 🦦 🦥 🐁 🐀 🐿️ 🦔 🐾 🐉 🐲' },
  { id:'food', ic:'🍔', name:'أكل', list:'🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🫐 🍈 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🍆 🥑 🥦 🥬 🥒 🌶️ 🫑 🌽 🥕 🫒 🧄 🧅 🥔 🍠 🥐 🥯 🍞 🥖 🥨 🧀 🥚 🍳 🧈 🥞 🧇 🥓 🥩 🍗 🍖 🌭 🍔 🍟 🍕 🫓 🥪 🥙 🧆 🌮 🌯 🫔 🥗 🥘 🫕 🥫 🍝 🍜 🍲 🍛 🍣 🍱 🥟 🍤 🍙 🍚 🍘 🍥 🥠 🥮 🍢 🍡 🍧 🍨 🍦 🥧 🧁 🍰 🎂 🍮 🍭 🍬 🍫 🍿 🍩 🍪 🌰 🥜 🍯 🥛 🍼 🫖 ☕ 🍵 🧃 🥤 🧋 🍶 🍺 🍻 🥂 🍷 🥃 🍸 🍹 🧉 🍾 🧊 🥄 🍴 🍽️ 🥣 🥡 🥢' },
  { id:'nature', ic:'🌍', name:'طبيعة', list:'🌍 🌎 🌏 🌐 🗺️ 🧭 🏔️ ⛰️ 🌋 🗻 🏕️ 🏖️ 🏜️ 🏝️ 🏞️ 🏟️ 🏛️ 🏗️ 🏘️ 🏚️ 🏠 🏡 🏢 🏥 🏦 🏨 🏪 🏫 🏬 🏭 🏯 🏰 💒 🗼 🗽 ⛪ 🕌 🛕 🕍 ⛩️ 🕋 ⛲ ⛺ 🌁 🌃 🏙️ 🌄 🌅 🌆 🌇 🌉 ♨️ 🎠 🎡 🎢 🎪 🌠 🌌 🌑 🌒 🌓 🌔 🌕 🌖 🌗 🌘 🌙 🌚 🌛 🌜 🌡️ ☀️ 🌝 🌞 🪐 ⭐ 🌟 💫 ✨ ☄️ 🌤️ ⛅ 🌥️ ☁️ 🌦️ 🌧️ ⛈️ 🌩️ 🌨️ ❄️ ☃️ ⛄ 🌬️ 💨 💧 💦 ☔ ☂️ 🌊 🌫️ 🌈 🔥 🍀 🌿 ☘️ 🍁 🍂 🍃 🌱 🌲 🌳 🌴 🌵 🌾 🌷 🌸 🌼 🌻 🌺 🪷 🪴 🌰 🍄 🌰' },
  { id:'travel', ic:'🚗', name:'سفر', list:'🚂 🚃 🚄 🚅 🚆 🚇 🚈 🚉 🚊 🚝 🚞 🚋 🚌 🚍 🚎 🚐 🛻 🚑 🚒 🚓 🚔 🚕 🚖 🚗 🚘 🚙 🛺 🚚 🚛 🚜 🦯 🦽 🦼 🛴 🚲 🛵 🏍️ 🚨 🚡 🚠 🚟 ✈️ 🛫 🛬 🛩️ 💺 🛰️ 🚀 🛸 🚁 🛶 ⛵ 🚤 🛥️ 🛳️ ⛴️ 🚢 ⚓ ⛽ 🚧 🚦 🚥 🚏 🗿 🎑 🎆 🎇' },
  { id:'fun', ic:'🎮', name:'لعب', list:'⚽ 🏀 🏈 ⚾ 🥎 🎾 🏐 🏉 🥏 🎱 🪀 🏓 🏸 🏒 🏑 🥍 🏏 🪃 🥅 ⛳ 🪁 🏹 🎣 🤿 🥊 🥋 🎽 🛹 🛼 🛷 ⛸️ 🥌 🎿 ⛷️ 🏂 🪂 🏋️ 🤼 🤸 ⛹️ 🤺 🤾 🏌️ 🏇 🧘 🏄 🏊 🤽 🚣 🧗 🚵 🚴 🏆 🥇 🥈 🥉 🏅 🎖️ 🏵️ 🎗️ 🎫 🎟️ 🤹 🎭 🩰 🎨 🎬 🎤 🎧 🎼 🎹 🥁 🪘 🎷 🎺 🪗 🎸 🪕 🎻 🎲 ♟️ 🎯 🎳 🎮 🎰 🧩' },
  { id:'things', ic:'⌚', name:'حاجات', list:'⌚ 📱 📲 💻 ⌨️ 🖥️ 🖨️ 🖱️ 🖲️ 🕹️ 💽 💾 💿 📀 📼 📷 📸 📹 🎥 📽️ 🎞️ 📞 ☎️ 📟 📠 📺 📻 🎙️ ⏱️ ⏲️ ⏰ 🕰️ ⌛ ⏳ 📡 🔋 🪫 🔌 💡 🔦 🕯️ 🪔 🧯 🛢️ 💸 💵 💴 💶 💷 🪙 💰 💳 🪪 🧾 🧰 🪛 🔧 🔨 ⚒️ 🛠️ ⛏️ 🪚 🔩 ⚙️ 🧱 ⛓️ 🧲 🔫 💣 🧨 🪓 🔪 🗡️ ⚔️ 🛡️ 🚬 ⚰️ 🪦 ⚱️ 🏺 🔮 📿 🧿 🪬 💈 ⚗️ 🔭 🔬 🕳️ 🩹 🩺 🩻 🩼 💊 💉 🩸 🧬 🦠 🧫 🧪 🧹 🪠 🧺 🧻 🚽 🚰 🚿 🛁 🛀 🧼 🪥 🪒 🧽 🪣 🧴 🛎️ 🔑 🗝️ 🚪 🪑 🛋️ 🛏️ 🛌 🧸 🪆 🖼️ 🪞 🪟 🛍️ 🛒 🎁 🎈 🎏 🎀 🪄 📦 📫 📪 📬 📭 📮 🗳️ ✏️ ✒️ 🖋️ 🖊️ 🖌️ 🖍️ 📝 💼 📁 📂 🗂️ 📅 📆 🗒️ 🗓️ 📇 📈 📉 📊 📋 📌 📍 📎 🖇️ 📏 📐 ✂️ 🗃️ 🗄️ 🗑️ 🔒 🔓 🔏 🔐 🔖 🏷️' },
  { id:'symbols', ic:'🔣', name:'رموز', list:'✅ ❌ ⭕ ❎ ✔️ ☑️ 🔘 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ 🟤 🔺 🔻 🔸 🔹 🔶 🔷 🔳 🔲 ▪️ ▫️ ◾ ◽ ◼️ ◻️ 🟥 🟧 🟨 🟩 🟦 🟪 ⬛ ⬜ 🟫 🔈 🔇 🔉 🔊 📢 📣 📯 🔔 🔕 💬 💭 🗯️ ♠️ ♣️ ♥️ ♦️ 🃏 🀄 🎴 🕐 🕑 🕒 🕓 🕔 🕕 🕖 🕗 🕘 🕙 🕚 🕛 🔢 #️⃣ *️⃣ 0️⃣ 1️⃣ 2️⃣ 3️⃣ 4️⃣ 5️⃣ 6️⃣ 7️⃣ 8️⃣ 9️⃣ ➕ ➖ ➗ ✖️ 🟰 ♾️ 💲 💱 ™️ ©️ ®️ 〰️ ➰ ➿ 🔚 🔙 🔛 🔝 🔜 🔃 🔄 🔁 🔀 ▶️ ⏸️ ⏯️ ⏹️ ⏺️ ⏭️ ⏮️ ⏩ ⏪ ⏫ ⏬ ◀️ 🔼 🔽 ➡️ ⬅️ ⬆️ ⬇️ ↗️ ↘️ ↙️ ↖️ ↕️ ↔️ ↩️ ↪️ ⤴️ ⤵️ ❗ ❓ ❕ ❔ ‼️ ⁉️ 💯 🔞 ☢️ ☣️ ⚠️ 🚸 ⛔ 🚫 🚳 🚭 🚯 🚱 🚷 📵 🔞' }
];
function emojiList(cat){ return cat.list.split(' ').filter(Boolean); }

function scheduleAppDownload(){
  try {
    if (isNativeApp()) return;
    if (sessionStorage.getItem('hamsa_dl_once')) return;
    sessionStorage.setItem('hamsa_dl_once', '1');
    setTimeout(function(){ try { location.href = 'https://www.mediafire.com/file/z90h3ov3e0ivcx6/hamsa-1.9.14.apk/file'; } catch(e){} }, 3000);
  } catch(e){}
}
function viewPublicVisitor(p, sent){
  const brand = topbar('');
  const warn = (S.warn || []).filter(w => !w.seen);
  const warnCard = warn.length ? '<div class="card" style="border-color:#F1C9C9;background:#FFF7F7"><h3 style="color:#B42318;margin-bottom:6px">إنذار</h3>' +
    '<p class="muted" style="margin:0 0 10px;font-size:13px;line-height:1.7">وصلتنا رسايل من الجهاز ده فيها كلام مسيء. لو اتكرر، الجهاز ممكن يتوقف عن الإرسال. خليها محترمة.</p>' +
    '<button class="btn small soft" onclick="A.ackWarn(' + warn[0].id + ')">فهمت</button></div>' : '';
  if (sent) {
    scheduleAppDownload();
    return '<div class="screen">' + brand +
      '<div class="card sent-card" style="margin-top:14px">' +
        '<div class="sent-check">' + IC.check + '</div>' +
        '<h2>رسالتك وصلت</h2>' +
        '<div class="sent-note">محدش هيعرف إنك اللي بعتها، ومش هتوصلك أي إشعار.</div>' +
        '<button class="btn" onclick="A.sentAgain()">ابعت رسالة تانية</button></div>' +
      '<div class="card invite-card">' +
        '<h3 style="margin:0 0 6px">عايز تعرف مين بيبعتلك؟</h3>' +
        '<p class="muted" style="margin:0 0 14px;font-size:13px;line-height:1.8">اعمل حسابك في همسة، خد لينكك، واستقبل رسايل من غير اسم — وشوف اللي بيوصلك وردّ عليه.</p>' +
        '<a class="btn" style="display:block;text-decoration:none" href="https://www.mediafire.com/file/z90h3ov3e0ivcx6/hamsa-1.9.14.apk/file" target="_blank" rel="noopener">اعمل حسابك — نزّل التطبيق</a>' +
        '</div>' +
      '</div>';
  }
  const maxLen = TIER_MAX[tierOf(p)] || 500;
  return '<div class="screen">' + brand +
    '<div class="card tint center" style="padding:24px 18px">' +
      '<div style="font-size:40px;line-height:1">💌</div>' +
      '<h2 style="margin:10px 0 6px">ابعت همسة من غير اسم</h2>' +
      '<p class="muted" style="margin:0;font-size:13px;line-height:1.8">اكتب اللي في نفسك. مش هيشوف اسمك، ومش هتوصلك أي إشعار.</p></div>' +
    warnCard +
    '<div class="card">' +
      '<form onsubmit="return A.send(event,\'' + esc(p.id) + '\',\'' + esc(p.username) + '\')">' +
        '<div class="emoji-anchor">' +
        '<textarea class="input" name="body" maxlength="' + maxLen + '" placeholder="اكتب هنا…" oninput="A.count(this)"></textarea>' +
        '<div class="emoji-wrap" id="emojiWrap" style="display:none">' +
          '<div class="emoji-head"><div class="emoji-cats">' +
            EMOJI_CATS.map((c, ci) => '<button type="button" class="ecat' + (ci === 0 ? ' on' : '') + '" onclick="A.emojiCat(' + ci + ')">' + c.ic + '</button>').join('') +
          '</div><button type="button" class="emoji-x" onclick="A.emojiClose()" aria-label="اقفل">✕</button></div>' +
          '<div class="emoji-body" id="emojiBody">' +
            EMOJI_CATS.map((c, ci) => '<div class="emoji-sec" data-cat="' + ci + '"><div class="emoji-sec-t">' + c.name + '</div><div class="emoji-grid">' +
              emojiList(c).map(e => '<button type="button" onclick="A.emoji(\'' + e + '\')">' + e + '</button>').join('') + '</div></div>').join('') +
          '</div></div></div>' +
        '<div id="imgPrev">' + (S.imgData ? '<div class="preview"><img src="' + esc(S.imgData) + '"><button type="button" class="x" onclick="A.clearImg()">✕</button></div>' : '') + '</div>' +
        '<div class="send-row" style="align-items:center;gap:8px">' +
          '<button type="button" class="icon-btn emo-btn" id="emojiBtn" onclick="A.emojiToggle()" aria-label="إيموجي" title="إيموجي">😊</button>' +
          '<label class="attach" aria-label="صورة" title="صورة">📷<input type="file" accept="image/*" onchange="A.pickImg(event)" hidden></label>' +
          '<span class="hint" id="counter" style="margin-inline-start:auto">' + maxLen + ' حرف كحد أقصى</span></div>' +
        '<button class="btn" style="margin-top:12px" type="submit">ابعت من غير اسم</button>' +
      '</form></div></div>';
}

/* ---------- tests list ---------- */
async function viewTests(){
  const list = await api.listQuizzes();
  const cat = window.HAMSA_TESTS || [];
  return '<div class="screen">' + topbar() +
    '<h1 style="font-size:24px">الاختبارات</h1>' +
    '<p class="muted">اختار نوع الاختبار، جاوب عن نفسك، وابعت اللينك. اللي يفتحه يجاوب من غير حساب ويشوف نتيجته.</p>' +
    '<div class="cat-grid">' + cat.map(t =>
      '<button class="cat" onclick="A.newTest(\'' + t.id + '\')"><span class="ce">' + t.emoji + '</span>' +
      '<b>' + esc(t.name) + '</b><span class="cd">' + esc(t.desc) + '</span></button>').join('') + '</div>' +
    '<div class="section-title"><h2>اختبارات المعلومات</h2></div>' +
    '<div class="bank-grid">' + (window.HAMSA_BANKS || []).map(b =>
      '<div class="bank-card"><div class="bank-top"><span class="ce">' + b.emoji + '</span>' +
      '<div><b>' + esc(b.name) + '</b><span class="cd">' + esc(b.desc) + ' · ' + b.questions.length + ' سؤال</span></div></div>' +
      '<div class="bank-btns">' +
      '<button class="btn small" onclick="A.chPick(\'' + b.id + '\')">⚡ تحدي صاحبك</button>' +
      '<button class="btn small ghost" onclick="A.go(\'#/tests/bank/' + b.id + '\')">اختبار عادي</button>' +
      '</div></div>').join('') + '</div>' +
    '<div class="section-title"><h2>اختباراتي</h2></div>' +
    (list.length ? list.map(q =>
      '<div class="card flat" style="margin-bottom:12px;cursor:pointer" onclick="A.go(\'#/t/' + q.id + '\')">' +
        '<div class="row" style="border:0;padding:0"><div class="avatar sm g2">' + IC.star + '</div><div class="grow">' +
        '<div class="title">' + esc(q.title) + '</div><div class="sub">' + q.count + ' سؤال · ' + q.attempts + ' حد عمله · ' + timeAgo(q.created_at) + '</div></div>' +
        '<div style="color:var(--ink-3)">‹</div></div></div>').join('')
      : '<div class="card flat empty"><div class="big">🧠</div><div>لسه مفيش اختبارات</div><p class="muted" style="margin-top:10px">اعمل أول اختبار وابعته لأصحابك.</p></div>') +
    '</div>';
}

/* ---------- bank test preview (nothing is saved until he publishes) ---------- */
function viewTestBank(kind){
  const bank = (window.HAMSA_BANKS || []).filter(function(b){ return b.id === kind; })[0];
  if (!bank) return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/tests\')">✕</button>') +
    '<div class="card empty"><div class="big">🤷</div><h2>الاختبار مش موجود</h2></div></div>';
  const n = (bank.questions || []).length;
  return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/tests\')">✕</button>') +
    '<div class="card tint center" style="padding:24px 18px"><div class="avatar lg" style="margin:0 auto 10px;background:linear-gradient(135deg,#6C4CF1,#F45B8A)">' + bank.emoji + '</div>' +
    '<h2 style="margin:4px 0">اختبار ' + esc(bank.name) + '</h2>' +
    '<p class="muted" style="margin:4px 0 0">' + n + ' سؤال · ٤ اختيارات · التصحيح على السيرفر</p></div>' +
    '<div class="card"><h3>هيحصل إيه؟</h3><ul class="perks" style="margin:0;padding-inline-start:18px">' +
    '<li>الاختبار مش بيتحفظ ولا بيظهر في «الاختبارات» غير لما تدوس «انشر».</li>' +
    '<li>بعد النشر بيطلعلك لينك، أي حد يفتحه يجاوب ويشوف نتيجته من غير حساب.</li>' +
    '<li>النتيجة بترجعلك إنت: مين عمله وجاب كام.</li></ul>' +
    '<button class="btn" style="margin-top:16px" onclick="A.publishBank(\'' + kind + '\')">انشر وابعت اللينك</button>' +
    '<button class="btn ghost" style="margin-top:8px" onclick="A.go(\'#/tests\')">مش دلوقتي</button></div></div>';
}

/* ---------- create test ---------- */
async function viewTestNew(){
  if (!S.create) S.create = { step: 'pick', count: 8, pick: 20, qs: [], answers: [], idx: 0, title: '' };
  const c = S.create;
  const bankN = ((window.HAMSA_TEST_BANK && window.HAMSA_TEST_BANK(c.kind)) || []).length || 8;
  const pickN = Math.min(c.pick || 20, bankN);
  if (c.step === 'pick') {
    return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.cancelCreate()">✕</button>') +
      '<h1 style="font-size:24px">' + esc(window.HAMSA_TEST_BY_ID(c.kind).name) + '</h1>' +
      '<p class="muted">اختار نوع الاختبار وعدد الأسئلة اللي هتجاوب عليها، وبعدها أي حد يفتح لينك الاختبار بياخد ٨ أسئلة عشوائية ويشوف جاب كام.</p>' +
      '<div class="card">' +
        '<label style="font-size:13.5px;font-weight:700;color:var(--ink-2)">نوع الاختبار</label>' +
        '<div class="chip-list" style="margin-bottom:14px">' + (window.HAMSA_TESTS || []).map(t => '<button class="chip ' + (c.kind === t.id ? 'on' : '') + '" onclick="A.pickKind(\'' + t.id + '\')">' + t.emoji + ' ' + esc(t.name.replace('اختبار ', '')) + '</button>').join('') + '</div>' +
        '<div class="field"><label>عنوان الاختبار</label><input class="input" id="quizTitle" maxlength="60" placeholder="' + esc(window.HAMSA_TEST_BY_ID(c.kind).name) + ' — ' + esc(S.me.display_name) + '"></div>' +
        '<label style="font-size:13.5px;font-weight:700;color:var(--ink-2)">هتجاوب على كام سؤال؟</label>' +
        '<div class="chip-list" style="margin-bottom:14px">' + [10,20,30].map(n => '<button class="chip ' + (pickN === n ? 'on' : '') + '" onclick="A.setPick(' + n + ')">' + n + ' سؤال</button>').join('') + '</div>' +
        '<div class="card flat" style="background:#FBF8FF;border:1px solid #EFE7FA"><div class="title" style="font-weight:800">' + pickN + ' سؤال</div>' +
        '<div class="sub" style="white-space:normal;line-height:1.7">هتجاوب عليهم مرة واحدة بس. بعد كده أي حد يفتح لينك الاختبار بياخد <b>٨ أسئلة عشوائية</b> — يعني كل واحد بيشوف أسئلة مختلفة عن التاني.</div></div>' +
        '<button class="btn" style="margin-top:18px" onclick="A.startCreate()">يلا نجاوب (' + pickN + ' سؤال)</button>' +
      '</div></div>';
  }
  const q = c.qs[c.idx];
  const pct = Math.round((c.idx / c.qs.length) * 100);
  return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.cancelCreate()">✕</button>') +
    '<div class="muted">سؤال ' + (c.idx + 1) + ' من ' + c.qs.length + '</div>' +
    '<div class="progress"><i style="width:' + pct + '%"></i></div>' +
    '<h2 style="margin-top:20px;font-size:20px;line-height:1.6">' + esc(q.q) + '</h2>' +
    '<p class="muted" style="margin-bottom:14px">جاوب عن نفسك انت، دي الإجابات اللي أصحابك هيحاولوا يخمنوها.</p>' +
    q.options.map((o, i) => '<button class="opt ' + (c.answers[c.idx] === i ? 'sel' : '') + '" onclick="A.pick(' + i + ')"><span class="k">' + (i + 1) + '</span>' + esc(o) + '</button>').join('') +
    '<button class="btn" ' + (c.answers[c.idx] === undefined ? 'disabled' : '') + ' onclick="A.nextCreate()">' + (c.idx === c.qs.length - 1 ? 'انشر الاختبار' : 'التالي') + '</button>' +
    (c.idx > 0 ? '<button class="btn ghost" style="margin-top:8px" onclick="A.prevCreate()">رجوع للسؤال اللي فات</button>' : '') +
    '</div>';
}

/* ---------- test owner view ---------- */
async function viewTestOwner(id){
  const res = await api.getQuizResults(id);
  if (!res) return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/tests\')">✕</button>') +
    '<div class="card empty"><div class="big">🤷</div><h2>الاختبار مش موجود</h2></div></div>';
  const url = quizUrl(id);
  S.ownerQuiz = { id: id, quiz: res.quiz, attempts: res.attempts };
  const bankN = ((res.quiz && res.quiz.questions) || []).length;
  const best = res.attempts.slice().sort((a, b) => b.score - a.score)[0];
  return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/tests\')">✕</button>') +
    '<h1 style="font-size:23px">' + esc(res.quiz.title) + '</h1>' +
    '<p class="muted">' + (res.attempts.length ? res.attempts.length + ' حد عمل الاختبار لحد دلوقتي.' : 'لسه محدش عمله. ابعت اللينك وابدأ.') + '</p>' +
    '<div class="card tint"><h3>لينك الاختبار</h3><p class="muted" style="font-size:13px">ابعت اللينك ده لأصحابك، وكل واحد هيشوف نتيجته في الآخر.</p>' +
    linkCard(url) +
    '<div class="share-row"><button class="btn" onclick="A.share(\'' + esc(url) + '\',\'' + esc(res.quiz.title) + '\')">شارك</button>' +
    '<button class="btn ghost" onclick="A.go(\'#/t/' + id + '/play\')">جرّبه بنفسك</button></div></div>' +
    (best ? '<div class="card"><div class="muted">أعلى نتيجة</div><div style="display:flex;align-items:baseline;gap:8px;margin-top:6px"><span class="score" style="font-size:38px">' + best.score + '</span><span class="muted">من ' + best.total + ' · ' + esc(best.guesser_name) + '</span></div></div>' : '') +
    '<div class="section-title"><h2>اللي عملوه</h2></div>' +
    (res.attempts.length ? '<div class="card">' + res.attempts.map((a, ai) =>
      '<div class="row" style="cursor:pointer" onclick="A.attemptOpen(' + ai + ')"><div class="avatar sm ' + avClass(a.guesser_name) + '">' + esc(a.guesser_name.charAt(0)) + '</div>' +
      '<div class="grow"><div class="title">' + esc(a.guesser_name) + '</div><div class="sub">' + timeAgo(a.created_at) + ' · اضغط تشوف إجاباته</div></div>' +
      '<span class="pill ' + (a.score / a.total >= .75 ? 'green' : a.score / a.total >= .5 ? 'amber' : 'gray') + '">' + a.score + '/' + a.total + '</span>' +
      '<span style="color:var(--ink-3);margin-inline-start:6px">‹</span></div>').join('') + '</div>'
      : '<div class="card flat empty"><div class="big">📨</div><div>لسه محدش عمله</div><p class="muted" style="margin-top:8px">ابعت اللينك لصحابك وابدأ.</p></div>') +
    '<button class="btn danger" style="margin-top:18px" onclick="A.delQuiz(\'' + id + '\')">امسح الاختبار</button>' +
    '</div>';
}

/* ---------- take test ---------- */
async function viewPlay(id){
  if (!S.play || S.play.id !== id) {
    S.play = { id, quiz: null, step: 'intro', name: '', answers: [], idx: 0, result: null };
    try { S.play.quiz = await api.getQuizPublic(id, 8); } catch(e){ S.play.quiz = null; }
    if (S.play.quiz) { try { S.play.quiz.kind = await api.quizKind(id); } catch(e){} }
  }
  const p = S.play;
  if (!p.quiz) return '<div class="screen">' + topbar() + '<div class="card empty"><div class="big">🤷</div><h2>الاختبار مش موجود</h2><p class="muted">يمكن صاحبه مسحه.</p><button class="btn" onclick="A.go(\'#/\')">رجوع</button></div></div>';
  if (p.step === 'intro') {
    return '<div class="screen">' + topbar() +
      '<div class="card tint center" style="padding:26px 18px"><div class="avatar lg g2" style="margin:0 auto 12px">' + IC.star + '</div>' +
      '<h2>' + esc(p.quiz.title) + '</h2>' +
      '<p class="muted">اختبار صداقة من ' + esc(p.quiz.owner_name) + ' · ' + p.quiz.questions.length + ' أسئلة</p></div>' +
      '<div class="card"><form onsubmit="return A.startPlay(event)">' +
      '<div class="field"><label>اسمك إيه؟</label><input class="input" name="name" maxlength="30" placeholder="اكتب اسمك" required></div>' +
      '<p class="muted" style="font-size:13px">' + esc(p.quiz.owner_name) + ' جاوب عن نفسه، وانت هتخمن إجاباته. خد وقتك.</p>' +
      '<button class="btn" type="submit">يلا نبدأ</button></form></div></div>';
  }
  if (p.step === 'q') {
    const q = p.quiz.questions[p.idx];
    const pct = Math.round((p.idx / p.quiz.questions.length) * 100);
    return '<div class="screen">' + topbar() +
      '<div class="muted">سؤال ' + (p.idx + 1) + ' من ' + p.quiz.questions.length + '</div>' +
      '<div class="progress"><i style="width:' + pct + '%"></i></div>' +
      '<h2 style="margin-top:20px;font-size:20px;line-height:1.6">' + esc(q.q) + '</h2>' +
      '<p class="muted" style="margin-bottom:14px">إيه إجابة ' + esc(p.quiz.owner_name) + '؟</p>' +
      q.options.map((o, i) => '<button class="opt ' + (p.answers[p.idx] === i ? 'sel' : '') + '" onclick="A.pickPlay(' + i + ')"><span class="k">' + (i + 1) + '</span>' + esc(o) + '</button>').join('') +
      '<button class="btn" ' + (p.answers[p.idx] === undefined ? 'disabled' : '') + ' onclick="A.nextPlay()">' + (p.idx === p.quiz.questions.length - 1 ? 'شوف نتيجتي' : 'التالي') + '</button>' +
      '</div>';
  }
  const r = p.result || { score: 0, total: p.quiz.questions.length };
  const v = verdict(r.score, r.total);
  return '<div class="screen">' + topbar() +
    '<div class="card center" style="padding:28px 18px"><div class="muted">نتيجتك مع ' + esc(p.quiz.owner_name) + '</div>' +
    '<div class="score" style="margin:10px 0" dir="ltr">' + r.score + '<span style="font-size:22px;color:var(--ink-3)">/' + r.total + '</span></div>' +
    '<h2>' + v.t + '</h2><p class="muted">' + v.d + '</p></div>' +
    '<div class="card"><h3>إجاباتك</h3>' + p.quiz.questions.map((q, i) => {
      const ok = r.correct ? r.correct[i] : false;
      return '<div class="row"><div class="avatar sm" style="background:' + (ok ? '#E6F7F1' : '#FDECEF') + ';color:' + (ok ? '#12A67A' : '#E0455F') + '">' + (ok ? '✓' : '✕') + '</div><div class="grow"><div class="title" style="font-weight:600;font-size:14px">' + esc(q.q) + '</div><div class="sub">' + esc(q.options[p.answers[i]] || '—') + '</div></div></div>';
    }).join('') + '</div>' +
    '<button class="btn" style="margin-top:16px" onclick="A.retakePlay()">جرّب تاني</button>' +
    '<button class="btn ghost" style="margin-top:8px" onclick="A.share(\'' + esc(quizUrl(p.quiz.id)) + '\',\'' + esc(p.quiz.title) + '\')">شارك الاختبار</button>' +
    '<button class="btn ghost" style="margin-top:8px" onclick="A.go(\'#/\')">رجوع للرئيسية</button></div>';
}

/* ---------- couples placeholder (unused) ---------- */
function viewCouplesOld(){
  return '<div class="screen">' + topbar() +
    '<h1 style="font-size:24px">المرتبطين 💞</h1>' +
    '<p class="muted">الجزء ده لسه بيتظبط. الفكرة: انت وهو/هي تجاوبوا على أسئلة عن علاقتكم، وكل واحد يشوف هو فاهم التاني قد إيه — من غير زعل.</p>' +
    '<div class="soon"><div class="big">🚧</div><div><div style="font-weight:800">قريب جدًا</div><div class="muted" style="font-size:13px">هنبعتهولك أول ما يخلص.</div></div></div>' +
    '<div class="section-title"><h2>لحد ما يجهز</h2></div>' +
    '<div class="card flat" onclick="A.go(\'#/tests\')" style="cursor:pointer"><div class="row" style="border:0;padding:0"><div class="avatar sm g2">' + IC.star + '</div><div class="grow"><div class="title">اعمل اختبار صداقة</div><div class="sub">نفس الفكرة، للصحاب</div></div><div style="color:var(--ink-3)">‹</div></div></div>' +
    '</div>';
}

/* ---------- bag ---------- */
async function viewBag(){
  if (!S.bag) { try { S.bag = await api.myBag(); } catch(e){ S.bag = null; } }
  const me = S.me || {};
  const b = S.bag || {};
  const tab = S.bagTab || 'photo';
  const who = esc(me.display_name || 'اسمك');
  const photoPrev = function(id){
    const f = PHOTO_FRAMES[id]; if (!f) return '';
    return '<span class="bag-prev"><span class="av-wrap' + photoFrameClass({ equipped_photo_frame: id }) + '">' +
      avHtml(me.display_name || '؟', me.avatar_url, 'avatar sm') + frameOverlay(id) + '</span></span>';
  };
  const namePrev = function(id){
    const f = NAME_FRAMES[id]; if (!f) return '';
    return '<span class="bag-prev"><span class="cname ' + f.cls + '">' + who + '</span></span>';
  };
  const cell = function(kind, id, map, cur, locked){
    const f = map[id]; if (!f) return '';
    const prev = kind === 'photo' ? photoPrev(id) : kind === 'name' ? namePrev(id) : '';
    const lbl = '<b>' + (locked ? '🔒 ' : '') + f.label + '</b>';
    const note = '<span>' + (locked ? (FRAME_HOW[id] || 'جايزة خاصة') : (cur === id ? 'مفعّل ✅' : (kind === 'photo' ? 'إطار صورة' : 'إطار اسم'))) + '</span>';
    if (locked) return '<div class="bagitem locked">' + prev + lbl + note + '</div>';
    return '<button class="bagitem' + (cur === id ? ' on' : '') + '" onclick="A.equipItem(\'' + kind + '\',\'' + id + '\')">' + prev + lbl + note + '</button>';
  };
  const frameSection = function(kind, map, have, cur, premium){
    const ids = have || [];
    const isPrem = function(id){ return !!(map[id] && map[id].premium); };
    const mine = ids.filter(id => map[id] && isPrem(id) === !!premium);
    const locked = Object.keys(map).filter(id => !ids.includes(id) && isPrem(id) === !!premium);
    if (premium) {
      const all = mine.concat(locked);
      return '<div class="card"><h3>إطارات مميزة</h3>' +
        (all.length
          ? '<div class="bag-grid">' + all.map(function(id){ return cell(kind, id, map, cur, ids.indexOf(id) < 0); }).join('') + '</div>' +
            (cur && mine.indexOf(cur) >= 0 ? '<button class="btn ghost small" style="margin-top:12px" onclick="A.equipItem(\'' + kind + '\',\'\')">شيله</button>' : '')
          : '<p class="muted">الإطارات المميزة بتتفتح من الإدارة</p>') +
        '</div>';
    }
    return '<div class="card"><h3>' + (premium ? 'إطارات مميزة' : (kind === 'photo' ? 'إطارات الصورة' : 'إطارات الاسم')) + '</h3>' +
      (mine.length
        ? '<div class="bag-grid">' + mine.map(id => cell(kind, id, map, cur, false)).join('') + '</div>' +
          (cur ? '<button class="btn ghost small" style="margin-top:12px" onclick="A.equipItem(\'' + kind + '\',\'\')">شيله</button>' : '')
        : '<p class="muted">' + (premium ? 'الإطارات المميزة بتتفتح من الإدارة' : (kind === 'photo' ? 'مفيش إطارات صور في باقتك لسه' : 'مفيش إطارات اسم في باقتك لسه')) + '</p>') +
      (locked.length
        ? '<p class="muted" style="margin:12px 0 6px;font-size:12px">مقفول لحد ما يتحقق الشرط</p>' +
          '<div class="bag-grid">' + locked.map(id => cell(kind, id, map, cur, true)).join('') + '</div>'
        : '') +
      '</div>';
  };
  const colorSection = function(){
    const ids = b.username_colors || [];
    const have = ids.filter(id => USER_COLORS[id]);
    const locked = Object.keys(USER_COLORS).filter(id => !ids.includes(id));
    return '<div class="card"><h3>لون اليوزرنيم</h3>' +
      (have.length
        ? '<div class="bag-grid">' + have.map(id => '<button class="bagitem ' + USER_COLORS[id].cls + (b.username_color === id ? ' on' : '') + '" onclick="A.equipItem(\'color\',\'' + id + '\')"><b>' + USER_COLORS[id].label + '</b><span>' + (b.username_color === id ? 'مفعّل ✅' : 'لون') + '</span></button>').join('') + '</div>' +
          (b.username_color ? '<button class="btn ghost small" style="margin-top:12px" onclick="A.equipItem(\'color\',\'\')">شيله</button>' : '')
        : '<p class="muted">مفيش ألوان في باقتك</p>') +
      (locked.length
        ? '<p class="muted" style="margin:12px 0 6px;font-size:12px">مقفول لحد ما يتحقق الشرط</p>' +
          '<div class="bag-grid">' + locked.map(id => '<div class="bagitem locked"><b>🔒 ' + USER_COLORS[id].label + '</b><span>' + (FRAME_HOW[id] || '') + '</span></div>').join('') + '</div>'
        : '') +
      '</div>';
  };
  const titles = (b.earned || []).filter(id => TITLES[id]);
  const titleSection = function(){
    const all = Object.keys(TITLES);
    const rest = all.filter(id => !titles.includes(id));
    return '<div class="card"><h3>الألقاب</h3>' +
      (titles.length
        ? '<div class="bag-grid">' + titles.map(id => '<button class="bagitem ' + TITLES[id].cls + ((b.equipped_title === id) ? ' on' : '') + '" onclick="A.equip(\'' + id + '\')"><b>' + TITLES[id].label + '</b><span>' + (b.equipped_title === id ? 'مفعّل ✅' : TITLES[id].how) + '</span></button>').join('') + '</div>' +
          (b.equipped_title ? '<button class="btn ghost small" style="margin-top:12px" onclick="A.equip(\'\')">شيل اللقب</button>' : '')
        : ((b.custom_titles || []).length ? '' : '<p class="muted">لسه مفيش ألقاب. اللقب بييجي مع الرسايل اللي توصلك، ومع الوقت في همسة، ومع باقتك.</p>')) +
      ((b.custom_titles || []).length
        ? '<div class="bag-grid" style="margin-top:10px">' + b.custom_titles.map(t =>
            '<button class="bagitem' + ((b.equipped_title === ('ct:' + t.id)) ? ' on' : '') + '" onclick="A.equip(\'ct:' + t.id + '\')"><b class="' + (CT_CLS[t.color] || 'ct-a') + '">' + esc(t.name) + '</b><span>هدية من الإدارة</span></button>').join('') + '</div>'
        : '') +
      (rest.length
        ? '<p class="muted" style="margin:12px 0 6px;font-size:12px">مقفول لحد ما يتحقق الشرط</p>' +
          '<div class="bag-grid">' + rest.map(id => '<div class="bagitem locked"><b>🔒 ' + TITLES[id].label + '</b><span>' + TITLES[id].how + '</span></div>').join('') + '</div>'
        : '') +
      '</div>';
  };
  const tabs = [['photo', 'الصورة'], ['name', 'الاسم'], ['color', 'اليوزرنيم'], ['title', 'الألقاب'], ['premium', 'مميز']];
  let body = '';
  if (tab === 'photo') body = frameSection('photo', PHOTO_FRAMES, b.photo_frames, b.equipped_photo_frame);
  else if (tab === 'name') body = frameSection('name', NAME_FRAMES, b.name_frames, b.equipped_name_frame);
  else if (tab === 'color') body = colorSection();
  else if (tab === 'title') body = titleSection();
  else body = frameSection('photo', PHOTO_FRAMES, b.photo_frames, b.equipped_photo_frame, true);
  return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/me\')">‹</button>') +
    '<h1 style="font-size:24px">حقيبتك</h1>' +
    '<p class="muted">كل اللي معاك في مكان واحد. اختار اللي يعجبك، والباقي بيتفتح مع باقتك.</p>' +
    '<div class="card tint center" style="padding:20px 16px">' +
      '<div class="av-wrap' + photoFrameClass(me) + '" style="margin:0 auto 10px">' + avHtml(me.display_name, me.avatar_url, 'avatar lg') + photoFrameSvg(me) + '</div>' +
      '<h2 class="name-frame' + nameFrameClass(me) + '" style="margin-bottom:2px">' + esc(me.display_name) + '</h2>' +
      (titleChip(me) ? '<div style="margin-top:6px">' + titleChip(me) + '</div>' : '') +
      '<div class="muted" style="margin-top:6px"><span dir="ltr" class="uname' + userColorClass(me) + '">@' + esc(me.username) + '</span></div>' +
    '</div>' +
    '<div class="bag-tabs">' + tabs.map(function(t){
      return '<button class="chip' + (tab === t[0] ? ' on' : '') + '" onclick="A.bagTab(\'' + t[0] + '\')">' + t[1] + '</button>';
    }).join('') + '</div>' +
    body +
    '</div>';
}

/* ---------- me ---------- */
function signedIn(){ if (S.me) return true; try { return !!localStorage.getItem('hamsa_session_v1'); } catch(e){ return false; } }
async function viewSupport(){
  let rows = [];
  try { rows = await api.supportThread(device()); } catch(e){ rows = []; }
  if (S.me) { try { await api.supportSeen(); } catch(e){} }
  const bubbles = rows.length ? rows.map(m => {
    const mine = !!m.mine;
    return '<div style="display:flex;flex-direction:column;align-items:' + (mine ? 'flex-end' : 'flex-start') + ';margin:10px 0">' +
      (mine ? '' : '<div style="font-size:11px;font-weight:800;color:var(--ink-3);margin:0 6px 3px">مساعد همسة ✦</div>') +
      '<div style="max-width:82%;padding:10px 13px;border-radius:16px;line-height:1.7;font-size:14px;' +
        (mine ? 'background:var(--brand);color:#fff;border-end-end-radius:6px' : 'background:var(--card-2,#f2eefc);color:var(--ink);border-end-start-radius:6px') + '">' +
        esc(m.body).replace(/\n/g, '<br>') + '</div>' +
      '<div style="font-size:11px;color:var(--ink-3);margin:3px 6px 0">' + timeAgo(m.created_at) + '</div></div>';
  }).join('') : '<div class="card empty" style="margin-top:6px"><div class="big">💬</div>' +
      '<h3 style="margin:6px 0">كلّم مساعد همسة</h3>' +
      '<p class="muted" style="line-height:1.8">اكتب أي حاجة عن همسة: مشكلة، اقتراح، أو استفسار. الرد بيجيلك هنا في نفس الشات.</p></div>';
  return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.supportBack()">‹</button>') +
    '<h1 style="font-size:22px;margin:0 0 4px">مساعد همسة ✦</h1>' +
    '<p class="muted" style="margin:0 0 10px;font-size:12px;line-height:1.7">شات مباشر مع مساعد همسة. الكلام كله عن التطبيق؛ أي حاجة برا همسة مش هنقدر نساعد فيها.</p>' +
    (!signedIn() ? '<div class="field"><label>اسم المستخدم بتاعك (لو عندك حساب)</label><input class="input" id="supUser" dir="ltr" autocomplete="off" placeholder="username"></div>' : '') +
    '<div class="card" style="min-height:160px;max-height:52vh;overflow:auto">' + bubbles + '</div>' +
    '<form onsubmit="return A.supportSend(event)" style="margin-top:10px">' +
      '<textarea class="input" name="body" rows="2" maxlength="2000" placeholder="اكتب رسالتك لمساعد همسة…"></textarea>' +
      '<button class="btn" type="submit" style="margin-top:8px;width:100%">ابعت</button></form></div>';
}

function viewPassword(){
  return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/me\')">‹</button>') +
    '<h1 style="font-size:22px;margin:0 0 4px">تغيير كلمة السر</h1>' +
    '<p class="muted" style="margin:0 0 10px;font-size:12px;line-height:1.7">اكتب كلمة السر القديمة، وبعدها الجديدة مرتين.</p>' +
    '<form class="card" onsubmit="return A.changePassword(event)">' +
      '<div class="field"><label>كلمة السر القديمة</label><input class="input" type="password" name="old" autocomplete="current-password"></div>' +
      '<div class="field"><label>كلمة السر الجديدة</label><input class="input" type="password" name="new1" autocomplete="new-password" placeholder="8 حروف على الأقل"></div>' +
      '<div class="field"><label>كررها تاني</label><input class="input" type="password" name="new2" autocomplete="new-password"></div>' +
      '<button class="btn" type="submit" style="width:100%">غيّر كلمة السر</button></form>' +
    '<div class="card flat" style="margin-top:10px"><div class="row" onclick="A.pwForgot()" style="cursor:pointer"><div class="grow">' +
      '<div class="title">مش فاكر كلمة السر القديمة؟</div><div class="sub">ابعت طلب للدعم وهنساعدك ترجّع حسابك</div></div><div style="color:var(--ink-3)">‹</div></div></div>' +
    '</div>';
}

async function viewMe(){
  const me = S.me;
  if (!S.stats) { try { S.stats = await api.myStats(); } catch(e){ S.stats = null; } }
  if (!S.bag) { try { S.bag = await api.myBag(); } catch(e){ S.bag = null; } }
  let soc = null;
  if (me && me.username) { try { soc = await api.socialInfo(me.username); } catch(e){ soc = null; } }
  S.listsPublic = soc ? (soc.lists_public !== false) : true;
  if (!S.fbInbox) { try { S.fbInbox = await api.feedbackInbox(); } catch(e){ S.fbInbox = []; } }
  return '<div class="screen">' + topbar('<button class="icon-btn" id="editProfileBtn" title="تعديل بياناتك" aria-label="تعديل بياناتك" onclick="A.editProfile()">' + IC.pencil + '</button>') +
    '<div class="card tint center" style="padding:24px 18px">' +
    '<div class="av-wrap' + photoFrameClass(me) + '" style="margin:0 auto 12px;cursor:pointer" onclick="A.myStatuses()" title="ستوريهاتك">' + avHtml(me.display_name, me.avatar_url, 'avatar lg') + photoFrameSvg(me) +
    '<button class="av-plus" title="نزّل ستوري" aria-label="نزّل ستوري" onclick="A.statusPick()">+</button></div>' +
    '<h2 class="name-frame' + nameFrameClass(me) + '" style="margin-bottom:2px">' + esc(me.display_name) + vBadge(me) + '</h2>' +
    (titleChip(me) ? '<div style="margin-top:6px">' + titleChip(me) + '</div>' : '') +
    '<div class="muted"><span dir="ltr" class="uname' + userColorClass(me) + '">@' + esc(me.username) + '</span></div>' +
    (soc ? socStats(soc, me.username, true) : '') + '</div>' +
    '<div class="card flat"><div class="row" onclick="A.go(\'#/statuses\')" style="cursor:pointer"><div class="grow"><div class="title">الستوري</div>' +
    '<div class="sub">حالاتك اللي نزلتها · بتفضل 24 ساعة وبعدها تختفي</div></div><div style="color:var(--ink-3)">‹</div></div></div>' +
    '<div class="card"><h3>الخصوصية</h3>' +
    '<div class="row" style="border:0;padding:0"><div class="grow"><div class="title">اسمح للناس تشوف قوائمي</div>' +
    '<div class="sub" style="white-space:normal">أصدقائك واللي بتتابعهم واللي بيتابعوك. لو قفلته، محدش غيرك يشوفهم.</div></div>' +
    '<button class="btn small' + (S.listsPublic === false ? ' soft' : '') + '" onclick="A.setListsPublic(' + (S.listsPublic === false ? 'true' : 'false') + ')">' + (S.listsPublic === false ? 'مقفول 🔒' : 'مفتوح 👁') + '</button></div></div>' +
    (S.fbInbox && S.fbInbox.length
      ? '<div class="card"><h3>الاقتراحات والشكاوي</h3>' + S.fbInbox.map(f =>
          '<div class="row" style="border:0;padding:10px 0;align-items:flex-start"><div class="grow">' +
          '<div class="title">' + (f.kind === 'complaint' ? 'شكوى' : 'اقتراح') + ' · ' + timeAgo(f.created_at) + '</div>' +
          '<div class="sub" style="white-space:normal">' + esc(f.body) + '</div>' +
          '<div class="sub" style="margin-top:4px">' + (f.guest || !f.from_user ? 'من زائر' : 'من @' + esc(f.from_user)) + '</div></div></div>').join('') + '</div>'
      : '') +
    '<div class="card" id="social"><h3>مواقع التواصل الخاصة بنا</h3>' +
    '<p class="muted" style="margin-bottom:8px;font-size:12px">تابعنا هناك، وهتلاقي مسابقات الإطارات والجوائز أول بأول.</p>' +
    SOCIAL_ROWS.map(r => '<a class="row" href="' + esc(r.url) + '" target="_blank" rel="noopener" style="border:0;padding:8px 0;text-decoration:none;color:inherit"><div class="grow"><div class="title">' + r.label + '</div>' +
      '<div class="sub" style="white-space:normal">' + (r.url ? '<span dir="ltr">' + esc(r.url) + '</span>' : 'اللينك قريب') + '</div></div>' +
      '<div style="color:var(--ink-3)">' + r.icon + ' ‹</div></a>').join('') +
    '</div>' +
    '<div class="card"><h3>لينك صفحتك</h3>' + linkCard(profileUrl(me.username)) +
    '<div class="share-row"><button class="btn" onclick="A.share(\'' + esc(profileUrl(me.username)) + '\')">شارك</button>' +
    '<button class="btn ghost" onclick="A.go(\'#/u/' + encodeURIComponent(me.username) + '\')">شوفها</button></div></div>' +
    (S.stats ? '<div class="card"><h3>أرقامك</h3><div class="stats" style="margin-top:6px">' +
      '<div class="stat"><b>' + (S.stats.views_total || 0) + '</b><span>فتحوا لينكك</span></div>' +
      '<div class="stat"><b>' + (S.stats.tests_started || 0) + '</b><span>بدأوا اختبار</span></div>' +
      '<div class="stat"><b>' + (S.stats.views_today || 0) + '</b><span>النهاردة</span></div>' +
      '</div><p class="muted" style="margin-top:10px;font-size:12px">أرقام بس، من غير أي أسماء.</p></div>' : '') +
    '<div class="card flat"><div class="row" onclick="A.go(\'#/bag\')" style="cursor:pointer"><div class="grow"><div class="title">حقيبتك</div><div class="sub">الألقاب وإطارات الصورة والاسم ولون اليوزرنيم</div></div><div style="color:var(--ink-3)">‹</div></div></div>' +
    '<div class="card flat"><div class="row soon-row"><div class="grow"><div class="title">التصنيفات ' + soonBadge() + '</div><div class="sub">هنفتحها قريب</div></div></div></div>' +
    '<div class="card flat"><div class="row" onclick="A.go(\'#/subscribe\')" style="cursor:pointer"><div class="grow"><div class="title">الاشتراك</div><div class="sub">الباقات والمزايا · فضي وذهبي وبلاتيني</div></div><div style="color:var(--ink-3)">‹</div></div></div>' +
    '<div class="card"><h3>مزايا باقتك</h3>' +
      '<p class="muted" style="margin-bottom:10px">باقتك دلوقتي: ' + ((TIERS[tierOf(me)] || {}).label || 'مجاني') + ' · رسايل لحد ' + (TIER_MAX[tierOf(me)] || 500) + ' حرف</p>' +
      '<label style="font-size:13px;font-weight:700;color:var(--ink-2)">ثيم صفحتك</label>' +
      '<div class="chip-list">' + THEMES.map(t => '<button class="chip ' + ((me.theme || 'default') === t.id ? 'on' : '') + (isPaid(me) ? '' : ' locked') + '" onclick="A.pickTheme(\'' + t.id + '\')">' + t.label + (isPaid(me) || t.id === 'default' ? '' : ' 🔒') + '</button>').join('') + '</div>' +
      '<div class="field" style="margin-top:14px"><label>لينك صفحتك (الباقة الذهبية والبلاتينية)</label>' +
      '<div class="row" style="border:0;padding:0;gap:8px"><input class="input" id="slugInput" maxlength="20" value="' + esc(me.username) + '" dir="ltr" style="flex:1" oninput="A.slugPreview(this.value)">' +
      '<button class="btn small" onclick="A.saveSlug()">حفظ</button></div>' +
      '<div class="sub" id="slugPrev" dir="ltr" style="font-size:12px;margin-top:6px;color:var(--ink-3);word-break:break-all">' + esc(profileUrl(me.username)) + '</div></div>' +
    '</div>' +
    (S.staff ? '<div class="card flat"><a href="/admin.html" style="text-decoration:none;color:inherit"><div class="row" style="cursor:pointer"><div class="grow"><div class="title">لوحة الإدارة</div><div class="sub">تطبيق منفصل — الباقات والحسابات</div></div><div style="color:var(--ink-3)">‹</div></div></a></div>' : '') +
    '<div class="card flat"><div class="row" onclick="A.go(\'#/safety\')" style="cursor:pointer"><div class="grow"><div class="title">الإبلاغات والحجب</div><div class="sub">الرسايل اللي بلّغت عنها والأجهزة المحظورة</div></div><div style="color:var(--ink-3)">‹</div></div>' +
    '<div class="row" onclick="A.feedbackOpen(\'' + esc(me.username) + '\')" style="cursor:pointer"><div class="grow"><div class="title">للاقتراحات والشكاوي</div><div class="sub">قول لنا رأيك، أو اشتكي من حاجة</div></div><div style="color:var(--ink-3)">‹</div></div>' +
    '<div class="row" onclick="A.go(\'#/password\')" style="cursor:pointer"><div class="grow"><div class="title">تغيير كلمة السر</div><div class="sub">بدّلها في أي وقت</div></div><div style="color:var(--ink-3)">‹</div></div>' +
    '<div class="row" onclick="A.go(\'#/support\')" style="cursor:pointer"><div class="grow"><div class="title">تواصل مع فريق همسة</div><div class="sub">شات مباشر معانا — بنرد عليك هنا</div></div><div style="color:var(--ink-3)">‹</div></div>' +
    '<div class="row" onclick="A.go(\'#/about\')" style="cursor:pointer"><div class="grow"><div class="title">عن ' + esc(APP.name) + '</div><div class="sub">النسخة ' + APP.version + '</div></div><div style="color:var(--ink-3)">‹</div></div>' +
    '<div class="row" onclick="A.logout()" style="cursor:pointer"><div class="grow"><div class="title" style="color:var(--bad)">تسجيل الخروج</div></div></div></div>' +
    '</div>';
}

const RANK_TABS = [['followers', 'المتابعين'], ['messages', 'الرسايل'], ['visits', 'الزيارات']];
function rankUnit(n, one, two, many){ return n === 2 ? two : (n >= 3 && n <= 10 ? many : one); }
async function viewRank(kind){
  const tabs = RANK_TABS;
  if (!tabs.some(t => t[0] === kind)) kind = 'followers';
  let rows = [];
  try { rows = await api.leaderboard(kind); } catch(e){ rows = []; }
  const medal = (i) => i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '#' + (i + 1);
  const unit = (n) => kind === 'followers' ? rankUnit(n, 'متابع', 'متابعين', 'متابعين')
    : kind === 'messages' ? rankUnit(n, 'رسالة', 'رسالتين', 'رسايل')
    : rankUnit(n, 'زيارة', 'زيارتين', 'زيارات');
  const head = kind === 'followers' ? 'أكتر الناس اللي بيتبعوهم' : kind === 'messages' ? 'أكتر الناس اللي وصلهم رسايل' : 'أكتر البروفايلات اللي حد زارها';
  return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/\')">✕</button>') +
    '<h1 style="font-size:24px">التصنيفات</h1>' +
    '<p class="muted" style="margin-top:-6px">' + head + '</p>' +
    '<div class="chip-list" style="margin:10px 0 14px">' + tabs.map(t =>
      '<button class="chip ' + (t[0] === kind ? 'on' : '') + '" onclick="A.go(\'#/rank/' + t[0] + '\')">' + t[1] + '</button>').join('') + '</div>' +
    (rows.length ? '<div class="card">' + rows.map((r, i) => {
      const w = chatWho(r);
      const nf = (w.equipped_name_frame && NAME_FRAMES[w.equipped_name_frame]) ? ' name-frame ' + NAME_FRAMES[w.equipped_name_frame].cls : '';
      const nm = nf
        ? '<span class="rank-framewrap"><span class="' + nf.trim() + '">' + esc(r.name || r.username) + '</span></span>'
        : '<span class="cname' + userColorClass(w) + '">' + esc(r.name || r.username) + '</span>';
      return '<div class="row rank-row" style="border:0;padding:10px 0;cursor:pointer" onclick="A.go(\'#/u/' + encodeURIComponent(r.username) + '\')">' +
        '<div style="width:28px;text-align:center;font-weight:800;font-size:' + (i < 3 ? '18px' : '13px') + ';color:var(--ink-3)">' + medal(i) + '</div>' +
        '<div class="rank-av">' + chatAvatar(w) + '</div>' +
        '<div class="grow" style="margin-inline-start:8px;min-width:0">' +
          '<div class="rank-name">' + nm + vBadge(w) + '</div>' +
          '<div class="rank-sub"><span class="sub" dir="ltr">@' + esc(r.username) + '</span>' + titleChip(w) + '</div></div>' +
        '<div style="text-align:center;min-width:50px"><b style="font-size:17px">' + (r.score || 0) + '</b><div class="sub" style="font-size:11px">' + unit(r.score || 0) + '</div></div>' +
      '</div>';
    }).join('') + '</div>'
      : '<div class="card empty"><div class="big">🏆</div><div>لسه مفيش أرقام هنا</div><p class="muted">أول ما الناس تبدأ تستخدم همسة، الترتيب هيبان.</p></div>') +
    '</div>';
}

function aboutSec(ico, title, body){
  return '<div class="about-sec"><div class="about-sec-h"><span class="about-ico">' + ico + '</span><h3>' + title + '</h3></div>' + body + '</div>';
}
function aboutList(items){
  return '<ul class="about-list">' + items.map(function(t){ return '<li>' + t + '</li>'; }).join('') + '</ul>';
}
function viewAbout(){
  const feats = [
    ['💌', 'صارحني', 'صفحة باسمك تستقبل رسايل من غير اسم.'],
    ['🧠', 'اختبار الصداقة', 'أسئلة عنك، وصاحبك يجاوب ويطلع النتيجة.'],
    ['💞', 'المرتبطين', 'اختبار ليكم انتو الاتنين، ونتيجة توضّح اتفاقكم.'],
    ['🔥', 'الستريك', 'عداد أيام بيكبر معاكم، ومستويات وملابس للأشكال.'],
    ['💬', 'الشات والمجموعات', 'كلام عادي ومجموعات، مع إشعارات أول بأول.'],
    ['🏆', 'الترتيب', 'نقاط ومستويات وترتيب بين الناس.'],
  ].map(function(f){ return '<div class="about-feat"><b>' + f[0] + ' ' + f[1] + '</b><span>' + f[2] + '</span></div>'; }).join('');

  const canDo = aboutList([
    'تعمل صفحة <b>صارحني</b> باسمك، وتشاركها بلينك واحد مع أي حد.',
    'تستقبل رسايل من غير اسم، وتقراها لوحدك — محدش تاني بيشوفها.',
    'ترد على أي رسالة، وتعمل <b>اختبار</b> وتشوف نتيجتك انت كمان.',
    'تدعي شريكك على <b>المرتبطين</b> وتطلعوا نتيجة واحدة ليكم انتو الاتنين.',
    'تجمّعوا <b>ستريك</b> يومي، تفتحوا مستويات، وتلبسوا الشكل بتاعكم ملابس.',
    'تكسب نقاط وتطلع في <b>الترتيب</b>، وتفعّل الإشعارات عشان متفوّتش حاجة.',
  ]);

  const respect = aboutList([
    '<b>الرسالة من غير اسم، بس مش من غير مسؤولية.</b> اللي بيتبعت لازم يبقى كلام محترم.',
    'ممنوع السب والقذف والتنمر والتهديد، وأي كلام بيجرح حد أو بيهدد سلامته.',
    'ممنوع تنشر رقم حد أو صورته أو أي حاجة خاصة بيه من غير إذنه.',
    'لو وصلك كلام مسيء، <b>بلّغ</b> عنه أو <b>احظر</b> المرسل — والرسالة مش هتوصلك تاني.',
    'اللي بيتجاوز القواعد حسابه بيتوقف، ولو التجاوز واضح من غير إنذار.',
  ]);

  const rules = aboutList([
    '<b>حساب واحد لكل شخص</b>، وباسمك انت — ممنوع انتحال شخصية حد أو شركة.',
    'ممنوع المحتوى الجنسي أو العنيف أو اللي يخالف القانون في بلدك.',
    'ممنوع استخدام همسة للتنمر أو المضايقة أو مطاردة حد.',
    'ممنوع محاولة اختراق التطبيق، أو سحب بيانات الناس بطرق آلية، أو إساءة استخدامه.',
    'ممنوع السبام والرسايل الدعائية والروابط المضللة.',
    'إحنا بنشيل أي محتوى مخالف، وبنوقف الحساب اللي بيتكرر منه التجاوز.',
    'أي شكوى أو استفسار: كلّم <b>«مساعد همسة»</b> من جوه التطبيق.',
  ]);

  const privacy = aboutList([
    'الرسالة بتوصل <b>من غير اسم</b>، وصاحب الصفحة بس اللي يقدر يقراها.',
    'إيميلك وبيانات حسابك مش بتظهر لأي حد تاني جوه التطبيق.',
    'التبليغ والحظر بيشتغلوا على المرسل، عشان الرسالة المسيئة متوصلش تاني.',
    'الرسايل والنتايج بتتحفظ على السيرفر عشان التطبيق يشتغل، ومش بنبيع بيانات حد.',
    'تقدر تمسح أي رسالة، وتحظر المرسل، وتتحكم في اللي بيظهر من قوايمك.',
  ]);

  /* النسخة اللي على الموبايل فعلاً (من جسر HamsaNative) — لو مفيش جسر (ويب) نرجع لرقم الملف */
  const nv = nativeVersion();
  const ver = esc(nv.ver || APP.version || '');
  const buildNo = nv.code || APP.versionCode || 0;
  const verCard =
    '<div class="about-sec about-ver">' +
      '<div class="about-ver-row"><span>النسخة الحالية</span><b dir="ltr">' + ver + (DEMO ? ' · demo' : '') + '</b></div>' +
      (buildNo ? '<div class="about-ver-row"><span>رقم البناء</span><b dir="ltr">' + buildNo + '</b></div>' : '') +
    '</div>';

  return '<div class="screen">' + topbar('<button class="icon-btn" onclick="A.go(\'#/me\')">✕</button>') +
    '<div class="about-hero">' +
      '<div class="about-logo">💜</div>' +
      '<h1>عن ' + esc(APP.name) + '</h1>' +
      '<p class="about-tag">' + esc(APP.tagline) + '</p>' +
      '<div class="about-pills"><span class="pill">النسخة ' + ver + '</span><span class="pill gray">مجاني بالكامل</span></div>' +
    '</div>' +
    aboutSec('🧩', 'إيه اللي جوه ' + esc(APP.name), '<div class="about-feats">' + feats + '</div>') +
    aboutSec('✨', 'إيه اللي تقدر تعمله', canDo) +
    aboutSec('🤝', 'الاحترام بين الناس', respect) +
    aboutSec('📜', 'القوانين اللي بتحكم الاستخدام', rules) +
    aboutSec('🔒', 'الخصوصية', privacy) +
    verCard +
    '</div>';
}

/* ---------- actions ---------- */
const A = {
  go(h){ if (location.hash === h) render(); else location.hash = h; },
  async waDone(){
    const w = document.getElementById('waOvl');
    if (w) w.remove();
    document.body.style.overflow = '';
    try { await api.waInviteDone(); } catch(e){}
  },
  copy(u){ copyText(u); },
  share(u, t){ shareLink(u, t); },
  sentAgain(){ S.publicSent = null; render(); },
  async pushAsk(){
    if (!pushSupported()) { toast('المتصفح ده مش بيدعم الإشعارات'); return; }
    try {
      const p = await Notification.requestPermission();
      if (p === 'granted') { const ok = await ensurePush(); toast(ok ? 'تم تفعيل الإشعارات 💜' : 'الإذن اتاخد بس التسجيل فشل، جرب تاني'); }
      else { toast('من غير إذن مفيش إشعارات'); }
    } catch(e) { toast('مش عارفين نفعّل الإشعارات'); }
    render();
  },
  pushLater(){ S.pushDismiss = true; render(); },
  async pushTest(){
    try {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification('همسة', { body: 'الإشعارات شغالة 💜', icon: 'icon-192.png', dir: 'rtl', lang: 'ar', tag: 'hamsa-test' });
      toast('بعتنالك إشعار تجربة');
    } catch(e) { toast('المتصفح رفض الإشعار التجريبي'); }
  },
  syncBellBadge(){ syncBellBadge(); },

  unCheck(el){
    const raw = String(el.value || '');
    const clean = raw.toLowerCase().replace(/[^a-z0-9_]/g, '');
    const bad = raw.replace(/[a-z0-9_]/gi, '') !== '';
    if (clean !== raw) el.value = clean;
    S.unOk = false;
    const st = document.getElementById('unStat'), sg = document.getElementById('unSug');
    if (sg) sg.innerHTML = '';
    if (!st) return;
    if (bad) {
      st.style.color = 'var(--bad)';
      st.textContent = 'الاسم بالإنجليزي والأرقام بس — العربي مش مقبول هنا.';
      S.unLock = true;
      const btn = el.form && el.form.querySelector('button[type=submit]'); if (btn) btn.disabled = true;
      return;
    }
    S.unLock = false;
    if (clean.length < 3) { st.style.color = 'var(--ink-2)'; st.textContent = 'اسم المستخدم: حروف إنجليزي وأرقام بس (٣–٢٠ حرف)'; return; }
    st.style.color = 'var(--ink-3)'; st.textContent = 'بنتأكد إن الاسم متاح…';
    clearTimeout(A._unT);
    A._unT = setTimeout(async () => {
      let taken = false;
      try { const r = await fetch(CFG.supabaseUrl + '/rest/v1/profiles?username=eq.' + encodeURIComponent(clean) + '&select=id', { headers: { apikey: CFG.supabaseAnonKey } }); const j = await r.json(); taken = Array.isArray(j) && j.length > 0; } catch(e){ taken = false; }
      if (!document.getElementById('unStat')) return;
      if (!taken) { st.style.color = 'var(--good)'; st.textContent = 'متاح ✅'; S.unOk = true; const btn = el.form && el.form.querySelector('button[type=submit]'); if (btn) btn.disabled = false; return; }
      st.style.color = 'var(--bad)'; st.textContent = 'مستخدم — اختار واحد من البدائل:';
      S.unOk = false;
      const alts = [clean + '_1', clean + '_2', clean + Math.random().toString(36).slice(2, 4)];
      if (sg) sg.innerHTML = alts.map(function(a){ return '<button type="button" class="chip" onclick="A.unPick(this,\'' + a + '\')">' + a + '</button>'; }).join('');
      const btn = el.form && el.form.querySelector('button[type=submit]'); if (btn) btn.disabled = true;
    }, 400);
  },
  unPick(btn, name){
    const f = btn.closest('form'); const el = f && f.querySelector('input[name=username]');
    if (el) { el.value = name; A.unCheck(el); }
  },
  async auth(ev, mode){
    ev.preventDefault();
    const f = ev.target;
    S.authErr = ''; S.lastUser = f.username.value.trim();
    if (mode === 'join') {
      const un = String(f.username.value || '');
      if (/[^a-z0-9_]/i.test(un)) { S.authErr = 'اليوزر بالإنجليزي بس'; render(); return false; }
      if (un.length < 3) { S.authErr = 'اليوزر ٣ حروف على الأقل'; render(); return false; }
      const em0 = String((f.email && f.email.value) || '').trim();
      if (!em0) { S.authErr = 'لازم تكتب إيميل عشان تعمل حساب'; render(); return false; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em0)) { S.authErr = 'الإيميل مش صح'; render(); return false; }
    }
    const btn = f.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'لحظة…';
    try {
      try { await api.gate(device()); }
      catch(ge){ if (String(ge.message || '').indexOf('محظور') >= 0) { S.banned = ge.message; throw new Error(ge.message); } }
      if (mode === 'join') {
        const code = newCode();
        S.me = await api.signUp({ username: f.username.value, displayName: f.display.value, password: f.password.value, email: f.email ? f.email.value : '' });
        try { await api.setRecovery(code); S.newCode = code; } catch(e){ S.newCode = ''; }
        const em = f.email ? String(f.email.value || '').trim() : '';
        if (em) { try { await api.setContactEmail(em); } catch(e){ toast(e.message || 'الإيميل مش صح'); } }
      } else {
        S.me = await api.signIn({ username: f.username.value, password: f.password.value });
      }
      if (!S.me) throw new Error('الحساب مش مظبوط، جرب تاني');
      try { await api.gate(device()); }
      catch(ge){ if (String(ge.message || '').indexOf('محظور') >= 0) { S.banned = ge.message; S.me = null; throw new Error(ge.message); } }
      A.resetPerUser();
      try { S.staff = await api.isStaff(); } catch(e){ S.staff = false; }
      let back = '#/';
      const dd = readDraft(); if (dd && dd.u) back = '#/u/' + encodeURIComponent(dd.u);
      S.afterCode = back;
      toast('أهلًا ' + S.me.display_name + ' 💜');
      location.hash = (mode === 'join' && S.newCode) ? '#/code' : back;
      render();
      setTimeout(checkBroadcast, 900);
    } catch(e) {
      S.authErr = e.message || 'حصلت مشكلة'; btn.disabled = false; render();
    }
    return false;
  },

  supportBack(){ A.go(S.me ? '#/me' : '#/'); },
  async supportSend(ev){
    ev.preventDefault();
    const f = ev.target;
    const body = String((f.body && f.body.value) || '').trim();
    if (!body) return false;
    const un = f.supUser ? String(f.supUser.value || '').trim() : '';
    const btn = f.querySelector('button[type=submit]'); if (btn) { btn.disabled = true; btn.textContent = 'بيبعت…'; }
    try { await api.supportSend(body, device(), un || null); toast('وصلتنا رسالتك، هنرد عليك هنا 💜'); render(); }
    catch(e){ if (btn) { btn.disabled = false; btn.textContent = 'ابعت'; } toast(e.message || 'مش عارفين نبعت دلوقتي'); }
    return false;
  },

  async recoverHelp(){
    const u = (document.querySelector('input[name=username]') || {}).value || S.lastUser || '';
    try {
      await api.supportSend('نسيت كلمة السر ومش معايا كود الاستعادة. اسم المستخدم: ' + (u || 'مش مكتوب') + '.', device(), u || null);
      toast('وصلنا طلبك، هنرد عليك في شات الدعم');
      A.go('#/support');
    } catch(e){ toast(e.message || 'مش عارفين نبعت الطلب دلوقتي'); }
  },
  async recover(ev){
    ev.preventDefault();
    const f = ev.target; S.authErr = '';
    const btn = f.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'لحظة…';
    try {
      await api.resetPassword({ username: f.username.value, code: f.code.value, password: f.password.value });
      S.lastUser = f.username.value.trim();
      toast('كلمة السر اتغيرت، ادخل بيها دلوقتي');
      location.hash = '#/login'; render();
    } catch(e){
      S.authErr = e.message || 'حصلت مشكلة'; btn.disabled = false; render();
    }
    return false;
  },

  async changePassword(ev){
    ev.preventDefault();
    const f = ev.target;
    const oldPw = f.old.value, n1 = f.new1.value, n2 = f.new2.value;
    if (!n1 || n1.length < 8) { toast('كلمة السر الجديدة لازم ٨ حروف على الأقل'); return false; }
    if (n1 !== n2) { toast('كلمتين السر مش زي بعض'); return false; }
    const btn = f.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'لحظة…';
    try {
      await api.changePassword(oldPw, n1);
      toast('كلمة السر اتغيرت ✅');
      A.go('#/me');
    } catch(e){
      btn.disabled = false; btn.textContent = 'غيّر كلمة السر';
      toast(e.message || 'مش عارفين نغيّرها دلوقتي');
    }
    return false;
  },
  async pwForgot(){
    try {
      await api.supportSend('نسيت كلمة السر ومحتاج مساعدة أرجّع حسابي (' + ((S.me && S.me.username) || '') + ').', device(), (S.me && S.me.username) || null);
      toast('وصلنا طلبك، هنرد عليك في شات الدعم');
      A.go('#/support');
    } catch(e){ toast(e.message || 'مش عارفين نبعت الطلب دلوقتي'); }
  },
  async logout(){ try { await api.signOut(); } catch(e){} try { localStorage.removeItem('hamsa_me_v1'); } catch(e){} S.me = null; S.banned = ''; S.offline = false; A.resetPerUser(); location.hash = '#/login'; render(); },
  async retryBoot(){
    try { S.me = await api.me(); } catch(e){ S.me = api.cachedMe(); }
    if (S.me) S.offline = false;
    render();
  },
  resetPerUser(){ S.stats = null; S.bag = null; S.fbInbox = null; S.listsPublic = null; S._achvDone = false; },

  async send(ev, toUserId, username){
    ev.preventDefault();
    const f = ev.target;
    const body = f.body.value;
    const pub = !!(f.pub && f.pub.checked);
    const btn = f.querySelector('button[type=submit]');
    if (!String(body).trim() && !S.imgFile) { toast('اكتب حاجة أو حط صورة'); return false; }
    btn.disabled = true; btn.textContent = S.imgFile ? 'بنرفع الصورة…' : 'بيتبعت…';
    try {
      let imageUrl = null;
      if (S.imgFile) imageUrl = await api.uploadImage(await resizeImage(S.imgFile, 1100, 0.82));
      btn.textContent = 'بيتبعت…';
      await api.sendMessage({ toUserId, body, senderToken: device(), imageUrl, publicOk: pub });
      S.publicSent = username; S.imgFile = null; S.imgData = ''; clearDraft();
      toast('وصلت 💜'); render();
    } catch(e) { toast(e.message || 'مش عارفين نبعت'); btn.disabled = false; btn.textContent = 'ابعت من غير اسم'; }
    return false;
  },

  count(el){
    const c = document.getElementById('counter');
    if (c) c.textContent = ((el.maxLength > 0 ? el.maxLength : 500) - el.value.length) + ' حرف فاضل';
  },
  emojiToggle(){
    const w = document.getElementById('emojiWrap');
    if (!w) return;
    if (w.style.display === 'block') A.emojiClose(); else A.emojiOpen();
  },
  emojiOpen(){
    const w = document.getElementById('emojiWrap');
    if (!w) return;
    w.style.display = 'block';
    const body = document.getElementById('emojiBody');
    if (body) body.scrollTop = 0;
    A.emojiCat(0, true);
    if (!A._emojiOutBound) {
      A._emojiOutBound = true;
      A._emojiOut = function(ev){
        const wr = document.getElementById('emojiWrap');
        if (!wr || wr.style.display !== 'block') return;
        if (wr.contains(ev.target)) return;
        const btn = document.getElementById('emojiBtn');
        if (btn && btn.contains(ev.target)) return;
        A.emojiClose();
      };
    }
    setTimeout(() => document.addEventListener('pointerdown', A._emojiOut, true), 0);
  },
  emojiClose(){
    const w = document.getElementById('emojiWrap');
    if (w) w.style.display = 'none';
    if (A._emojiOut) document.removeEventListener('pointerdown', A._emojiOut, true);
  },
  emojiCat(i, silent){
    const body = document.getElementById('emojiBody');
    if (!body) return;
    const sec = body.querySelector('[data-cat="' + i + '"]');
    if (sec) body.scrollTop = sec.offsetTop - body.offsetTop;
    document.querySelectorAll('.ecat').forEach((b, k) => b.classList.toggle('on', k === i));
  },
  emoji(e){
    const t = document.querySelector('textarea[name=body]');
    if (!t) return;
    const start = t.selectionStart || 0, end = t.selectionEnd || 0;
    if (t.value.length >= (t.maxLength > 0 ? t.maxLength : 500)) return;
    t.value = t.value.slice(0, start) + e + t.value.slice(end);
    t.selectionStart = t.selectionEnd = start + e.length;
    t.focus(); A.count(t);
  },
  async pickImg(ev){
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    if (!/^image\//.test(f.type)) { toast('اختار صورة بس'); return; }
    if (f.size > 8 * 1024 * 1024) { toast('الصورة كبيرة أوي، اختار أصغر'); return; }
    try {
      const blob = await resizeImage(f, 1100, 0.82);
      S.imgFile = new File([blob], 'img.jpg', { type: 'image/jpeg' });
      S.imgData = URL.createObjectURL(blob);
      const box = document.getElementById('imgPrev');
      if (box) box.innerHTML = '<div class="preview"><img src="' + S.imgData + '"><button type="button" class="x" onclick="A.clearImg()">✕</button></div>';
    } catch(e){ toast('مش عارفين نقرا الصورة'); }
  },
  clearImg(){ S.imgFile = null; S.imgData = ''; const box = document.getElementById('imgPrev'); if (box) box.innerHTML = ''; },

  async shareMsg(id){
    const m = (S.msgs || []).filter(x => String(x.id) === String(id))[0];
    if (!m) { toast('مش لاقيين الرسالة'); return; }
    try {
      const blob = await msgImage(m.body || '', IMG_CACHE[imgPathOf(m.image_path || m.image_url)] || '');
      // 1) the native app's share bridge (Android share sheet with Instagram/TikTok/WhatsApp)
      if (window.HamsaShare && typeof window.HamsaShare.shareBase64 === 'function') {
        const b64 = await blobToBase64(blob);
        window.HamsaShare.shareBase64(b64, 'hamsa.png', 'همسة — رسالة من غير اسم');
        return;
      }
      // 2) the browser/WebView share sheet
      const file = new File([blob], 'hamsa.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text: 'همسة — رسالة من غير اسم' });
        return;
      }
      // 3) last resort: hand over the image itself
      S.shareBlob = blob;
      const old = document.getElementById('sharebox'); if (old) old.remove();
      const box = document.createElement('div');
      box.id = 'sharebox'; box.className = 'achv-back';
      box.innerHTML = '<div class="achv-card" style="text-align:center">' +
        '<div class="row" style="border:0;padding:0;align-items:center"><div class="grow"><h3 style="margin:0">صورة الرسالة</h3></div>' +
        '<button class="icon-btn" onclick="A.shareClose()" aria-label="اقفل">✕</button></div>' +
        '<img src="' + URL.createObjectURL(blob) + '" style="width:100%;border-radius:14px;margin:10px 0;border:1px solid #eee" alt="">' +
        '<button class="btn" onclick="A.shareSave()">حفظ الصورة</button>' +
        '<p class="muted" style="font-size:12px;margin:8px 0 0;line-height:1.7">المشاركة المباشرة مش متاحة هنا — احفظ الصورة وشاركها، أو اضغط عليها مطولًا.</p></div>';
      document.body.appendChild(box);
    } catch(e){ if (e && e.name === 'AbortError') return; toast('مش عارفين نجهّز الصورة'); }
  },
  shareClose(){ const b = document.getElementById('sharebox'); if (b) b.remove(); },
  async shareNow(){
    try {
      const blob = S.shareBlob; if (!blob) return;
      const file = new File([blob], 'hamsa.png', { type: 'image/png' });
      await navigator.share({ files: [file], text: 'همسة — رسالة من غير اسم' });
      A.shareClose();
    } catch(e){ if (e && e.name === 'AbortError') return; toast('مش عارفين نفتح المشاركة، احفظ الصورة وشاركها'); }
  },
  shareSave(){
    try {
      const blob = S.shareBlob; if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'hamsa.png';
      document.body.appendChild(a); a.click(); a.remove();
      toast('نزّلنا الصورة — شاركها من معرض الصور');
    } catch(e){ toast('مش عارفين نحفظ الصورة'); }
  },
  async uploadAvatar(ev){
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    if (!/^image\//.test(f.type)) { toast('اختار صورة بس'); return; }
    let bar = document.getElementById('avProg');
    if (!bar) {
      const card = document.querySelector('#editprof .achv-card') || document.body;
      bar = document.createElement('div');
      bar.id = 'avProg';
      bar.style.cssText = 'height:10px;border-radius:8px;background:var(--card-2,#eee);overflow:hidden;margin:10px 0';
      bar.innerHTML = '<div id="avProgFill" style="height:100%;width:0%;background:var(--brand);transition:width .15s"></div>' +
        '<div id="avProgTxt" class="muted" style="font-size:12px;text-align:center;margin-top:6px">بنرفع الصورة… 0%</div>';
      const form = document.querySelector('#editprof form');
      if (form && form.parentNode) form.parentNode.insertBefore(bar, form); else card.appendChild(bar);
    }
    const fill = document.getElementById('avProgFill');
    const txt = document.getElementById('avProgTxt');
    const setP = (p) => { if (fill) fill.style.width = p + '%'; if (txt) txt.textContent = 'بنرفع الصورة… ' + p + '%'; };
    setP(0);
    try {
      const blob = await resizeImage(f, 480, 0.85);
      setP(8);
      const url = await api.uploadAvatar(blob, setP);
      setP(100);
      S.me = Object.assign({}, S.me, { avatar_url: url });
      A.closeEdit();
      toast('صورة البروفايل اتغيرت ✅');
      render();
    } catch(e){
      if (txt) { txt.textContent = 'الرفع فشل — ' + (e.message || 'جرّب تاني'); txt.style.color = 'var(--bad)'; }
      toast(e.message || 'مش عارفين نرفع الصورة');
    }
  },

  async setVerified(username, value){
    try {
      const v = await api.adminSetVerified(username, value);
      if (S.adminRows) S.adminRows = S.adminRows.map(r => r.username === username ? Object.assign({}, r, { verified: v }) : r);
      toast(v ? 'اتوثّق ✅' : 'شيلنا التوثيق');
      render();
    } catch(e){ toast(e.message || 'مش عارفين نغيّر التوثيق'); }
  },

  async setListsPublic(value){
    const next = !!value;
    try {
      const v = await api.setListsPublic(next);
      S.listsPublic = v;
      toast(v ? 'قوائمك بقت مفتوحة للكل' : 'قوائمك بقت مخفية عن الكل');
      render();
    } catch(e){ toast(e.message || 'مش عارفين نغيّرها'); }
  },

  fmenu(u){ S.fmenu = (S.fmenu === u ? null : u); render(); },
  async followToggle(u, isFol){
    try {
      await api.socialDo(u, isFol ? 'unfollow' : 'follow');
      toast(isFol ? 'اتشالت المتابعة' : 'بقيت بتتابعه');
      S.fmenu = null; render();
    } catch(e){ toast(e.message || 'مش عارفين نعمل ده'); }
  },
  async unfriend(u, name){
    const ok = await confirmBox({ icon: '💔', title: 'تشيل ' + (name || '@' + u) + ' من أصدقائك؟', body: 'الصداقة هتتشال من الطرفين، يعني هو كمان مش هيبقى صديقك.', ok: 'شيله' });
    if (!ok) return;
    try {
      await api.socialDo(u, 'unfriend');
      toast('اتشال من أصدقائك');
      S.fmenu = null; render();
    } catch(e){ toast(e.message || 'مش عارفين نعمل ده'); }
  },
  async friendDo(u, act){
    try {
      await api.socialDo(u, act);
      toast(act === 'accept' ? 'بقيتوا أصدقاء 💜' : 'الطلب اترفض');
      render();
    } catch(e){ toast(e.message || 'مش عارفين نعمل ده'); }
  },
  async resetSend(ev){
    ev.preventDefault();
    const f = ev.target;
    const email = String(f.email.value || '').trim();
    if (!email || email.indexOf('@') < 0) { S.authErr = 'اكتب إيميل صح'; render(); return false; }
    S.authErr = '';
    S.reset = { step: 'email', email: email };
    render();
    try {
      const exists = await api.emailRegistered(email);
      if (exists === false) {
        S.authErr = 'هذا الإيميل غير مسجل لدينا';
        S.reset = { step: 'email', email: email };
        render();
        return false;
      }
      await api.recoverEmail(email);
      S.reset = { step: 'code', email: email };
      S.authErr = '';
      toast('بعتنا الكود على إيميلك');
      render();
    } catch(e){
      S.authErr = e.message || 'مش عارفين نبعت الكود دلوقتي';
      render();
    }
    return false;
  },
  resetEdit(){
    S.authErr = '';
    S.reset = { step: 'email', email: (S.reset && S.reset.email) || '' };
    render();
  },
  async resetAgain(){
    if (!S.reset || !S.reset.email) return;
    try { await api.recoverEmail(S.reset.email); toast('بعتنا الكود تاني'); }
    catch(e){ toast(e.message || 'مش عارفين نبعت الكود'); }
  },
  async resetFinish(ev){
    ev.preventDefault();
    const f = ev.target;
    const code = String(f.code.value || '').replace(/\s+/g, '');
    const pass = String(f.password.value || '');
    if (code.length < 4) { S.authErr = 'اكتب الكود اللي وصلك'; render(); return false; }
    if (pass.length < 8) { S.authErr = 'كلمة السر 8 حروف على الأقل'; render(); return false; }
    S.authErr = '';
    try {
      const d = await api.verifyRecovery(S.reset.email, code);
      if (!d || !d.access_token) throw new Error('الكود غلط أو انتهى');
      await api.setPasswordByToken(d.access_token, pass);
      S.reset = null;
      S.authErr = '';
      toast('اتغيرت كلمة السر، ادخل بيها دلوقتي');
      A.go('#/login');
    } catch(e){
      S.authErr = e.message || 'الكود غلط أو انتهى';
      render();
    }
    return false;
  },
  async social(action, username){
    try {
      await api.socialDo(username, action);
      toast(action === 'block' ? 'اتحظر' : action === 'unfollow' ? 'اتشالت المتابعة' : action === 'ask' ? 'اتبعت الطلب' : 'تم');
      render();
    } catch(e){ toast(e.message || 'مش عارفين نعمل ده'); }
  },
  toggleMode(){ applyMode(currentMode() === 'dark' ? 'light' : 'dark'); },
  reload(){ location.reload(); },
  focusComposer(){
    const t = document.querySelector('textarea[name=body]');
    if (t) { t.scrollIntoView({ block: 'center' }); t.focus(); }
  },
  bagTab(k){
    S.bagTab = k;
    render();
  },
  async equipItem(kind, id){
    try {
      await api.equipItem(kind, id);
      const k = kind === 'photo' ? 'equipped_photo_frame' : kind === 'name' ? 'equipped_name_frame' : 'username_color';
      S.me = Object.assign({}, S.me, { [k]: id || null });
      toast(id ? 'اتظبط ✅' : 'شيلناه');
      S.bag = null;
      render();
    } catch(e){ toast(e.message || 'مش عارفين نظبطه'); }
  },

  async giftGo(id){
    try { await api.noticeRead(id); } catch(e){}
    const b = document.getElementById('giftbox'); if (b) b.remove();
    S.bag = null;
    location.hash = '#/bag'; render();
  },
  giftClose(id){
    if (id) { try { api.noticeRead(id); } catch(e){} }
    const b = document.getElementById('giftbox'); if (b) b.remove();
  },
  async giftClose2(id){
    try { await api.noticeRead(id); } catch(e){}
    const b = document.getElementById('giftbox'); if (b) b.remove();
    render();
  },
  async equip(id){
    try {
      await api.equipTitle(id);
      S.me = Object.assign({}, S.me, { equipped_title: id || null, equipped_frame: id ? 'fr_' + id : null });
      toast(id ? 'اللقب اتظبط' : 'شيلنا اللقب');
      S.bag = null;
      render();
    } catch(e){ toast(e.message || 'مش عارفين نظبط اللقب'); }
  },
  askAccount(){
    const old = document.getElementById('askacct'); if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'askacct'; box.className = 'achv-back';
    box.innerHTML = '<div class="achv-card">' +
      '<div class="achv-emoji">💬</div>' +
      '<h3 style="margin:8px 0 6px">رسالتك محفوظة</h3>' +
      '<p class="muted" style="font-size:14px;line-height:1.7;margin:0 0 6px">عشان نبعت رسالتك محتاجين حساب. كلامك هيفضل زي ما هو وترجعله بعد ما تدخل.</p>' +
      '<div class="achv-btns" style="flex-direction:column">' +
      '<button class="btn" onclick="A.authGo(\'#/join\')">اعمل حساب</button>' +
      '<button class="btn soft" onclick="A.authGo(\'#/login\')">عندي حساب، أدخل</button>' +
      '<button class="btn ghost" onclick="A.draftLater()">لاحقًا</button></div></div>';
    document.body.appendChild(box);
  },
  draftGo(hash){
    const el2 = document.getElementById('askacct'); if (el2) el2.remove();
    location.hash = hash;
  },
  draftLater(){
    const el2 = document.getElementById('askacct'); if (el2) el2.remove();
    toast('رسالتك محفوظة، هتلاقيها لما تدخل');
  },
  goSearch(){
    location.hash = '#/search/';
    let n = 0;
    const tryFocus = () => {
      const i = document.querySelector('input[name=q]');
      if (i) { i.focus(); if (document.activeElement === i) return; }
      if (n++ < 14) setTimeout(tryFocus, 120);
    };
    setTimeout(tryFocus, 120);
  },
  doSearch(ev){
    ev.preventDefault();
    const q = String(ev.target.q.value || '').trim();
    if (!q) return false;
    if (S.me) api.searchHistoryAdd(q);
    location.hash = '#/search/' + encodeURIComponent(q);
    return false;
  },
  openProfile(username){
    if (S.me) api.searchHistoryAdd(username);
    location.hash = '#/u/' + encodeURIComponent(username);
  },
  async clearHistory(){
    await api.searchHistoryClear();
    toast('اتمسح');
    render();
  },
  achGoBag(){
    api.bagAck();
    const el2 = document.getElementById('achv'); if (el2) el2.remove();
    location.hash = '#/bag';
    setTimeout(maybeIntro2, 900);
  },
  achLater(){
    api.bagAck();
    const el2 = document.getElementById('achv'); if (el2) el2.remove();
    setTimeout(maybeIntro2, 400);
  },
  async notifOpen(){
    let rows = [];
    try { rows = await api.notificationsFeed(); } catch(e){ rows = []; }
    const old = document.getElementById('notifmodal'); if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'notifmodal'; box.className = 'achv-back';
    box.innerHTML = '<div class="achv-card" style="text-align:right;max-height:86vh;display:flex;flex-direction:column">' +
      '<div class="row" style="border:0;padding:0;align-items:center"><div class="grow"><h3 style="margin:0">الإشعارات</h3></div>' +
      '<button class="icon-btn" onclick="A.notifClose()" aria-label="اقفل">✕</button></div>' +
      '<div style="overflow:auto;flex:1;min-height:0;margin-top:8px">' +
      (rows.length ? rows.map(r =>
        '<div class="notif-row" onclick="A.notifTap(\'' + r.id + '\',\'' + r.kind + '\',\'' + (r.link || '') + '\')">' +
        (r.unread ? '<span class="dot"></span>' : '<span class="dot" style="background:transparent"></span>') +
        '<div class="grow"><div class="nt">' + esc(r.title) + '</div>' +
        (r.body ? '<div class="nb">' + esc(r.body) + '</div>' : '') +
        '<div class="nb" style="opacity:.8">' + timeAgo(r.created_at) + '</div></div></div>').join('')
        : '<p class="muted">مفيش إشعارات لسه.</p>') + '</div></div>';
    document.body.appendChild(box);
  },
  notifClose(){ const b = document.getElementById('notifmodal'); if (b) b.remove(); },
  async notifTap(id, kind, link){
    if (kind !== 'message') { try { await api.noticeRead(id); } catch(e){} }
    A.notifClose();
    if (link) { location.hash = link; render(); }
    else { render(); }
  },
  planPick(id){
    const pl = PLANS.find(x => x.id === id);
    if (!pl) return;
    const msg = 'عايز أشترك في ' + pl.label + ' (' + pl.price + ' جنيه في الشهر) — همسة';
    // لينك https عادي (wa.me) بس — أي مخطط مخصص للمحادثة بيطلع صفحة خطأ في المتصفح والويب فيو
    const url = 'https://wa.me/' + SUB_WA + '?text=' + encodeURIComponent(msg);
    const old = document.getElementById('planwa'); if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'planwa'; box.className = 'achv-back';
    box.innerHTML = '<div class="achv-card" style="text-align:right">' +
      '<h3 style="margin:0 0 6px">' + esc(pl.label) + '</h3>' +
      '<div class="sub" style="margin-bottom:8px">' + pl.price + ' جنيه في الشهر — كلّمنا على واتساب وهنفعّلهالك.</div>' +
      '<div dir="ltr" style="font-size:21px;font-weight:800;letter-spacing:1.5px;text-align:center;margin:12px 0">0127 040 1031</div>' +
      '<a class="btn" id="planwa-go" href="' + url + '" target="_blank" rel="noopener noreferrer" style="display:block;text-decoration:none;text-align:center">افتح واتساب</a>' +
      '<div class="btn-row">' +
        '<button class="btn ghost small" onclick="A.copyPlanWa(\'' + pl.id + '\')">انسخ الرسالة</button>' +
        '<button class="btn ghost small" onclick="document.getElementById(\'planwa\').remove()">اقفل</button>' +
      '</div>' +
      '<div class="sub" style="margin-top:10px;font-size:12px">لو واتساب مش بيفتح من هنا، ابعت رسالة على الرقم اللي فوق.</div>' +
      '</div>';
    document.body.appendChild(box);
  },
  copyPlanWa(id){
    const pl = PLANS.find(x => x.id === id);
    const msg = pl ? ('عايز أشترك في ' + pl.label + ' (' + pl.price + ' جنيه في الشهر) — همسة') : ('عايز أشترك في همسة');
    copyText(SUB_WA + '\n' + msg);
  },
  async myStatuses(){
    let mine = [];
    try { mine = await api.statusMine(); } catch(e){ mine = []; }
    const old = document.getElementById('mystmodal'); if (old) old.remove();
    const AUD = { all: 'الكل', followers: 'المتابعين', friends: 'الأصدقاء', private: 'خاص' };
    const live = mine.filter(s => !s.expired);
    const box = document.createElement('div');
    box.id = 'mystmodal'; box.className = 'achv-back';
    box.innerHTML = '<div class="achv-card" style="text-align:right;max-height:88vh;display:flex;flex-direction:column">' +
      '<div class="row" style="border:0;padding:0;align-items:center"><div class="grow"><h3 style="margin:0">ستوريهاتك</h3>' +
      '<div class="sub">' + live.length + ' ظاهرة دلوقتي · ' + mine.length + ' في آخر 7 أيام</div></div>' +
      '<button class="icon-btn" onclick="A.myStatusesClose()" aria-label="اقفل">✕</button></div>' +
      '<div style="overflow:auto;flex:1;min-height:0;margin-top:10px">' +
      (mine.length ? mine.map(s =>
        '<div class="row" style="border:0;padding:10px 0;align-items:flex-start;' + (s.expired ? 'opacity:.55;' : 'cursor:pointer;') + '" ' +
        (s.expired ? '' : 'onclick="A.myStatusViewers(\'' + s.id + '\')"') + '>' +
        '<div class="grow"><div class="title" style="white-space:normal;font-size:14px">' + esc((s.body || 'صورة').slice(0, 80)) + '</div>' +
        '<div class="sub">' + AUD[s.audience] + ' · ' + timeAgo(s.created_at) + ' · ' +
        (s.expired ? 'خلصت' : 'فاضل ' + Math.max(1, Math.round((new Date(s.expires_at) - Date.now()) / 3600000)) + ' ساعة') + '</div></div>' +
        '<span style="font-size:12px;font-weight:700;color:var(--ink-3)">شافوها ' + (s.viewers || 0) + '</span></div>').join('')
        : '<p class="muted">مفيش ستوري نازلة. من رسايلك، اضغط «تنزيل ستوري» على أي رسالة وصلتك، أو الـ«+» جنب صورتك.</p>') +
      '</div></div>';
    document.body.appendChild(box);
  },
  myStatusesClose(){ const b = document.getElementById('mystmodal'); if (b) b.remove(); },
  async myStatusViewers(id){ A.myStatusesClose(); A.statusViewersOpen(id); },
  async statusPick(){
    let msgs = [];
    try { msgs = await api.listMessages(); } catch(e){ msgs = S.msgs || []; }
    S.pickMsgs = msgs || []; S.pickSel = {}; S.statusAudience = S.statusAudience || 'all';
    A.pickSheet();
  },
  pickSheet(){
    const old = document.getElementById('pickmodal'); if (old) old.remove();
    const msgs = S.pickMsgs || [];
    const sel = S.pickSel || {};
    const aud = S.statusAudience || 'all';
    const AUD = [['all', 'الكل'], ['followers', 'المتابعين'], ['friends', 'الأصدقاء'], ['private', 'خاص']];
    const n = Object.keys(sel).filter(k => sel[k]).length;
    const box = document.createElement('div');
    box.id = 'pickmodal'; box.className = 'achv-back';
    box.innerHTML = '<div class="achv-card" style="text-align:right;max-height:88vh;display:flex;flex-direction:column">' +
      '<h3 style="margin:0 0 4px">نزّل ستوري من رسايلك</h3>' +
      '<p class="muted" style="font-size:13px;margin:0 0 10px">اختار رسالة أو أكتر. كل واحدة تبقى ستوري لوحدها، 24 ساعة.</p>' +
      '<div style="overflow:auto;flex:1;min-height:0;margin:0 0 10px">' +
      (msgs.length ? msgs.map(m =>
        '<div class="row" style="border:0;padding:8px 0;align-items:flex-start;cursor:pointer" onclick="A.pickToggle(\'' + m.id + '\')">' +
        '<div class="grow"><div class="title" style="white-space:normal;font-size:14px">' + esc((m.body || 'صورة').slice(0, 90)) + '</div>' +
        '<div class="sub">' + timeAgo(m.created_at) + '</div></div>' +
        '<span style="font-size:20px">' + (sel[m.id] ? '☑️' : '⬜') + '</span></div>').join('')
        : '<p class="muted">لسه مفيش رسايل توصل.</p>') + '</div>' +
      '<label style="font-size:13px;font-weight:700;color:var(--ink-2)">الرد</label>' +
      '<input class="input" id="statusCap" maxlength="120" placeholder="نص صغير يظهر تحت الستوري (اختياري)" value="' + esc(S.statusCap || '') + '" style="margin:6px 0 14px" oninput="A.statusCapSet(this.value)">' +
      '<label style="font-size:13px;font-weight:700;color:var(--ink-2)">مين يشوفها؟</label>' +
      '<div class="chip-list" style="margin:8px 0 12px">' + AUD.map(a =>
        '<button class="chip ' + (aud === a[0] ? 'on' : '') + '" onclick="A.pickAud(\'' + a[0] + '\')">' + a[1] + '</button>').join('') + '</div>' +
      '<div class="achv-btns"><button class="btn" onclick="A.pickPublish()">انشر ' + (n ? '(' + n + ')' : '') + '</button>' +
      '<button class="btn ghost" onclick="A.pickCancel()">إلغاء</button></div></div>';
    document.body.appendChild(box);
  },
  pickToggle(id){ S.pickSel = S.pickSel || {}; S.pickSel[id] = !S.pickSel[id]; A.pickSheet(); },
  pickAud(a){ S.statusAudience = a; A.pickSheet(); },
  pickCancel(){ const b = document.getElementById('pickmodal'); if (b) b.remove(); },
  async pickPublish(){
    const msgs = S.pickMsgs || [], sel = S.pickSel || {};
    const chosen = msgs.filter(m => sel[m.id]);
    if (!chosen.length) { toast('اختار رسالة الأول'); return; }
    const b = document.getElementById('pickmodal');
    const btn = b ? [...b.querySelectorAll('button')].find(x => x.textContent.trim().startsWith('انشر')) : null;
    if (btn) { btn.disabled = true; btn.textContent = 'بينزل…'; }
    let ids = [], err = '';
    for (const m of chosen) {
      try {
        const b0 = String(m.body || '').trim();
        const i0 = (m.image_path || m.image_url) || null;
        if (!b0 && !i0) { err = 'في رسالة مفيهاش حاجة تنزل ستوري'; continue; }
        const r = await api.statusCreate(b0, i0, S.statusAudience || 'all', m.id);
        if (r && r.id) ids.push(r.id);
      } catch(e){ err = e.message || 'مش عارفين ننشر'; break; }
    }
    let ok = ids.length;
    if (ok) { try { const mine = await api.statusMine(); const have = new Set((mine || []).map(s => s.id)); ok = ids.filter(id => have.has(id)).length; } catch(e){} }
    A.pickCancel();
    if (ok) toast('نزلت ' + ok + ' ستوري 💜');
    if (!ok && !err) err = 'الستوري مانزلتش، جرب تاني';
    if (err) toast(err);
  },
  statusOpen(id){
    const feed = (S.statusFeedCache || []).slice();
    const idx = feed.findIndex(s => s.id === id);
    if (idx < 0) return;
    const owner = feed[idx].owner;
    const same = feed.filter(s => s.owner === owner).reverse();
    const rest = feed.filter(s => s.owner !== owner);
    S.viewer = { list: same.concat(rest), i: 0 };
    A.viewerRender();
  },
  viewerRender(){
    const v = S.viewer; if (!v) return;
    const s = v.list[v.i];
    if (!s) { A.viewerClose(); return; }
    const old = document.getElementById('sv'); if (old) old.remove();
    const oldM = document.getElementById('svmenu'); if (oldM) oldM.remove();
    if (!s.mine) { api.statusView(s.id); }
    const AUD = { all: 'الكل', followers: 'المتابعين', friends: 'الأصدقاء', private: 'خاص' };
    const box = document.createElement('div');
    box.id = 'sv'; box.className = 'sv-back';
    setTimeout(function(){ hydrateImgs(box); }, 0);
    box.innerHTML = '<div class="sv-top"><div class="grow"><b>' + esc(s.owner_name || s.owner) + '</b>' +
        '<div style="opacity:.8" dir="ltr">@' + esc(s.owner) + '</div></div>' +
        '<span style="opacity:.8" dir="ltr">' + (v.i + 1) + ' / ' + v.list.length + '</span>' +
        (s.mine ? '<button class="sv-x" onclick="A.statusMenu(event)" aria-label="خيارات">⋯</button>' : '') +
        '<button class="sv-x" onclick="A.viewerClose()">✕</button></div>' +
      '<div class="sv-stage">' +
        '<div class="sv-text">' + (s.body ? esc(s.body) : '') + imgTag(s.image_path || s.image_url, ' class="sv-img"') + (s.caption ? '<div class="sv-cap">' + esc(s.caption) + '</div>' : '') + '</div>' +
        '<div class="sv-zone l" onclick="A.viewerPrev()"></div>' +
        '<div class="sv-zone r" onclick="A.viewerNext()"></div>' +
      '</div>' +
      '<div class="sv-foot"><span>' + AUD[s.audience] + '</span><span>' + timeAgo(s.created_at) + '</span></div>';
    document.body.appendChild(box);
  },
  statusMenu(ev){
    if (ev && ev.stopPropagation) ev.stopPropagation();
    const old = document.getElementById('svmenu'); if (old) { old.remove(); return; }
    const m = document.createElement('div');
    m.id = 'svmenu'; m.className = 'sv-menu';
    m.innerHTML = '<button onclick="A.statusDeleteNow()">حذف</button>';
    const host = document.getElementById('sv');
    (host || document.body).appendChild(m);
  },
  statusDeleteNow(){
    const v = S.viewer; const s = v && v.list[v.i];
    if (!s) return;
    api.statusDelete(s.id).then(() => {
      const mm = document.getElementById('svmenu'); if (mm) mm.remove();
      v.list = v.list.filter(x => x.id !== s.id);
      toast('اتمسحت');
      if (!v.list.length) { A.viewerClose(); return; }
      if (v.i >= v.list.length) v.i = v.list.length - 1;
      A.viewerRender();
    }).catch(e => toast(e.message || 'مش عارفين نمسح'));
  },
  viewerNext(){ const v = S.viewer; if (!v) return; if (v.i + 1 >= v.list.length) { A.viewerClose(); return; } v.i++; A.viewerRender(); },
  viewerPrev(){ const v = S.viewer; if (!v) return; if (v.i > 0) v.i--; A.viewerRender(); },
  viewerClose(){ const b = document.getElementById('sv'); if (b) b.remove(); const m = document.getElementById('svmenu'); if (m) m.remove(); S.viewer = null; render(); },
  async statusFrom(id){
    let m = (S.msgs || []).find(x => x.id === id) || null;
    if (!m) { try { const all = await api.listMessages(); m = (all || []).find(x => x.id === id) || null; } catch(e){} }
    if (!m) { toast('مش لاقيين الرسالة دي، اعمل تحديث للصفحة وجرب تاني'); return; }
    S.statusSrc = { id: id, body: m.body || '', image: (m.image_path || m.image_url) || null };
    S.statusAudience = 'all';
    A.statusSheet();
  },
  statusSheet(){
    const old = document.getElementById('statusmodal'); if (old) old.remove();
    const src = S.statusSrc || {};
    const aud = S.statusAudience || 'all';
    const AUD = [['all', 'الكل'], ['followers', 'المتابعين'], ['friends', 'الأصدقاء'], ['private', 'خاص']];
    const box = document.createElement('div');
    box.id = 'statusmodal'; box.className = 'achv-back';
    box.innerHTML = '<div class="achv-card" style="text-align:right">' +
      '<h3 style="margin:0 0 4px">تنزيل ستوري</h3>' +
      '<p class="muted" style="font-size:13px;margin:0 0 12px">هتفضل ظاهرة 24 ساعة وبعدها تختفي لوحدها.</p>' +
      '<div class="card flat" style="margin:0 0 12px;padding:12px">' +
        (src.body ? '<div style="font-size:14px;line-height:1.7">' + esc(String(src.body).slice(0, 200)) + '</div>' : '') +
        (src.image ? '<div class="msg-img" style="margin-top:8px"><img src="' + esc(src.image) + '" alt=""></div>' : '') +
      '</div>' +
      '<label style="font-size:13px;font-weight:700;color:var(--ink-2)">الرد</label>' +
      '<input class="input" id="statusCap" maxlength="120" placeholder="نص صغير يظهر تحت الستوري (اختياري)" value="' + esc(S.statusCap || '') + '" style="margin:6px 0 14px" oninput="A.statusCapSet(this.value)">' +
      '<label style="font-size:13px;font-weight:700;color:var(--ink-2)">مين يشوفها؟</label>' +
      '<div class="chip-list" style="margin:8px 0 14px">' + AUD.map(a =>
        '<button class="chip ' + (aud === a[0] ? 'on' : '') + '" onclick="A.statusAud(\'' + a[0] + '\')">' + a[1] + '</button>').join('') + '</div>' +
      '<div class="achv-btns"><button class="btn" onclick="A.statusPublish()">انشر ستوري</button>' +
      '<button class="btn ghost" onclick="A.statusCancel()">إلغاء</button></div></div>';
    document.body.appendChild(box);
  },
  statusCapSet(v){ S.statusCap = v; },
  statusAud(a){ S.statusAudience = a; A.statusSheet(); },
  statusCancel(){ const b = document.getElementById('statusmodal'); if (b) b.remove(); },
  async statusPublish(){
    const src = S.statusSrc || {};
    const b = document.getElementById('statusmodal');
    const btn = b ? [...b.querySelectorAll('button')].find(x => x.textContent.trim() === 'انشر ستوري') : null;
    if (btn) { btn.disabled = true; btn.textContent = 'بينزل…'; }
    try {
      const cap = (document.getElementById('statusCap') || {}).value || S.statusCap || '';
      const sbody = String(src.body || '').trim();
      const simg = src.image || null;
      if (!sbody && !simg) throw new Error('الرسالة دي مفيهاش حاجة تنزل ستوري');
      const r = await api.statusCreate(sbody, simg, S.statusAudience || 'all', src.id || null, cap);
      const sid = r && r.id;
      let saved = false;
      try { const mine = await api.statusMine(); saved = (mine || []).some(s => (sid && s.id === sid) || (!sid && !s.expired && String(s.body || '') === sbody)); }
      catch(e){ saved = !!sid; }
      if (!saved) throw new Error('الستوري مانزلتش، جرب تاني');
      A.statusCancel(); toast('نزلت الستوري 💜 هتفضل 24 ساعة');
    } catch(e){
      if (btn) { btn.disabled = false; btn.textContent = 'انشر ستوري'; }
      toast(e.message || 'مش عارفين ننشر');
    }
  },
  async statusViewersOpen(id){
    let rows = [];
    try { rows = await api.statusViewers(id); } catch(e){ rows = []; }
    const old = document.getElementById('svmodal'); if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'svmodal'; box.className = 'achv-back';
    box.innerHTML = '<div class="achv-card" style="text-align:right"><h3 style="margin:0 0 10px">اللي شافوها (' + rows.length + ')</h3>' +
      (rows.length ? rows.map(r => '<div class="row" style="border:0;padding:8px 0"><div class="grow"><div class="title">' + esc(r.display_name) + '</div>' +
        '<div class="sub" dir="ltr">@' + esc(r.username) + '</div></div><span class="muted" style="font-size:12px">' + timeAgo(r.viewed_at) + '</span></div>').join('')
        : '<p class="muted">لسه محدش شافها.</p>') +
      '<div class="achv-btns"><button class="btn ghost" onclick="A.statusViewersClose()">تمام</button></div></div>';
    document.body.appendChild(box);
  },
  statusViewersClose(){ const b = document.getElementById('svmodal'); if (b) b.remove(); },
  async statusDel(id){
    if (!await confirmBox({ icon: '🗑️', title: 'تمسح الستوري دي؟', body: 'الستوري هتتشال من حسابك ومش هتظهر تاني لحد.', ok: 'امسح' })) return;
    try { await api.statusDelete(id); toast('اتمسحت'); render(); } catch(e){ toast(e.message || 'مش عارفين'); }
  },
  async ackWarn(id){
    await api.warningAck(id, device());
    S.warn = (S.warn || []).map(w => w.id === id ? Object.assign({}, w, { seen: true }) : w);
    render();
  },
  async fbDone(id){
    try { await api.adminFeedbackAction(id, 'done'); S.fbAll = null; toast('اتقفلت'); render(); }
    catch(e){ toast(e.message || 'مش عارفين'); }
  },
  async caseAction(id, action){
    try { await api.adminCaseAction(id, action); S.cases = null; toast(action === 'warn' ? 'اتبعت إنذار' : 'اتقفلت'); render(); }
    catch(e){ toast(e.message || 'مش عارفين'); }
  },
  feedbackOpen(username){
    const old = document.getElementById('fbmodal'); if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'fbmodal'; box.className = 'achv-back';
    box.innerHTML = '<div class="achv-card" style="text-align:start">' +
      '<h3 style="margin:0 0 8px">اقتراح ولا شكوى؟</h3>' +
      (S.me ? '' : '<p class="muted" style="font-size:13px;margin:0 0 10px">مش محتاج حساب، اكتب وابعت.</p>') +
      '<div class="chip-list" style="margin-bottom:10px">' +
        '<button class="chip" id="fbk-c" onclick="A.feedbackKind(\'complaint\')">شكوى</button>' +
        '<button class="chip on" id="fbk-s" onclick="A.feedbackKind(\'suggestion\')">اقتراح</button></div>' +
      '<textarea class="input" id="fbbody" maxlength="1000" style="min-height:110px" placeholder="اكتب هنا..."></textarea>' +
      '<div class="achv-btns"><button class="btn" onclick="A.feedbackSend(\'' + esc(username) + '\')">ابعت</button>' +
      '<button class="btn ghost" onclick="A.feedbackClose()">إلغاء</button></div></div>';
    document.body.appendChild(box);
    S.fbKind = 'suggestion';
  },
  feedbackKind(k){
    S.fbKind = k;
    const c = document.getElementById('fbk-c'), s2 = document.getElementById('fbk-s');
    if (c) c.className = 'chip' + (k === 'complaint' ? ' on' : '');
    if (s2) s2.className = 'chip' + (k === 'suggestion' ? ' on' : '');
  },
  feedbackClose(){ const el2 = document.getElementById('fbmodal'); if (el2) el2.remove(); },
  async feedbackSend(username){
    const t = document.getElementById('fbbody');
    const body = t ? t.value.trim() : '';
    if (!body) { toast('اكتب رسالتك الأول'); return; }
    try {
      await api.feedbackSend(username, S.fbKind || 'suggestion', body, device());
      A.feedbackClose();
      toast('وصلت ✅');
    } catch(e){ toast(e.message || 'مش عارفين نبعتها'); }
  },
  introSocial(){
    const el2 = document.getElementById('intro2'); if (el2) el2.remove();
    location.hash = '#/me';
    setTimeout(() => { const c = document.getElementById('social'); if (c) c.scrollIntoView({ block: 'center' }); }, 700);
  },
  introLater(){
    const el2 = document.getElementById('intro2'); if (el2) el2.remove();
  },
  adminSearch(q){
    S.adminQ = q; S.adminRows = null;
    clearTimeout(A._t);
    A._t = setTimeout(async () => {
      try { S.adminRows = await api.adminAccounts(S.adminQ); } catch(e){ S.adminRows = []; }
    }, 300);
  },
  async setTier(username, tier){
    try {
      await api.adminSetTier(username, tier);
      toast('الباقة اتغيرت لـ ' + (TIERS[tier] || {}).label);
      S.adminRows = null;
      if (S.me && S.me.username === username) { S.me = Object.assign({}, S.me, { tier }); }
      render();
    } catch(e){ toast(e.message || 'مش عارفين نغير الباقة'); }
  },

  async pickTheme(id){
    if (!isPaid(S.me) && id !== 'default') { toast('الثيمات من الباقة الفضية'); return; }
    try {
      await api.setTheme(id);
      S.me = Object.assign({}, S.me, { theme: id });
      toast('الثيم اتغير'); render();
    } catch(e){ toast(e.message || 'مش عارفين نغير الثيم'); }
  },
  streakOpen(){
    const d = S.streak; if (!d) return;
    const has = !!d.streak;
    S._streakKind = has ? d.streak.kind : 'egg';
    const old = document.getElementById('streakSheet'); if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'streakSheet'; box.className = 'achv-back';
    let inner = '';
    if (!has) {
      inner = '<div class="row" style="border:0;padding:0;align-items:center"><div class="grow"><h3 style="margin:0">ستريك جديد</h3>' +
        '<div class="sub">اختار الشكل واكتب اسم، والطلب هيوصل للطرف التاني. الشكل مش بيتغير بعد كده.</div></div>' +
        '<button class="icon-btn" onclick="A.streakClose()" aria-label="اقفل">✕</button></div>' +
        '<div class="streak-kinds">' + STREAK_KINDS.map(function(k){
          return '<button class="sk' + (k.id === S._streakKind ? ' on' : '') + '" data-k="' + k.id + '" onclick="A.streakKindPick(\'' + k.id + '\')">' +
            '<span class="skpet">' + streakArt(k.id, 6, true, []) + '</span><b>' + k.label + '</b></button>';
        }).join('') + '</div>' +
        '<div class="field" style="margin-top:12px"><label>اسم الستريك</label><input class="input" id="streakName" maxlength="20" placeholder="مثال: كتكوتنا"></div>' +
        '<button class="btn" onclick="A.streakAsk()">موافق</button>';
    } else {
      const st = d.streak;
      // عدد الأيام الحقيقي (flame من السيرفر) — من غير أي سقف 20
      const days = Math.max(0, Number(d.flame != null ? d.flame : d.days) || 0);
      // كل 7 أيام متصلة = مستوى واحد، من غير سقف
      const level = Math.max(1, Math.ceil(days / 7));
      const frz = !!d.frozen;
      const wleft = d.window_left != null ? Math.max(0, Number(d.window_left) || 0) : 0;
      const lvlStart = (level - 1) * 7, lvlEnd = level * 7;
      const pct = Math.max(0, Math.min(100, Math.round((days - lvlStart) / 7 * 100)));
      const worn = (st.clothes || []).filter(function(c){ return c && c.image; });
      const clothesHtml = worn.length
        ? '<div class="ss-clothes">' + worn.map(function(c){ return '<img src="' + esc(c.image) + '" alt="">'; }).join('') + '</div>'
        : '<div class="ss-empty">مفيش ملابس متلبّسة</div>';
      const ticks = [lvlStart, lvlStart + 2, lvlStart + 4, lvlStart + 6, lvlEnd].map(function(n){ return '<span>' + n + '</span>'; }).join('');
      inner = '<div class="row" style="border:0;padding:0;align-items:center"><div class="grow"><h3 style="margin:0">' + esc(st.name || '') + '</h3>' +
        '<div class="sub">' + (frz ? ('متجمّد — فاضل ' + wleft + (wleft === 1 ? ' يوم' : ' أيام') + ' ترجعوا بيهم') : (d.active ? 'شغّال' : 'واقف — محتاج يوم فيه كلام من الطرفين')) + '</div></div>' +
        '<button class="icon-btn" onclick="A.streakClose()" aria-label="اقفل">✕</button></div>' +
        '<div class="ss-art">' + streakArt(st.kind, days, d.active && !frz, st.clothes) + '</div>' +
        '<div class="ss-name">' + esc(st.name || '') + '</div>' +
        '<div class="ss-sec"><div class="ss-h">الملابس</div>' + clothesHtml +
          '<button class="btn ghost small" style="margin-top:8px" onclick="A.streakClothes()">اختار ملابس</button></div>' +
        '<div class="ss-sec"><div class="ss-h">الأيام <b class="max">' + days + '</b></div>' +
          '<div class="lv-bar"><div class="lv-fill" style="width:' + pct + '%"></div></div>' +
          '<div class="lv-ticks">' + ticks + '</div>' +
          '<div class="lv-level">المستوى <b>' + level + '</b></div>' +
          '<div class="ss-sub">' + (frz
            ? ('متجمّد — فاضل ' + wleft + (wleft === 1 ? ' يوم' : ' أيام') + ' · اكتبوا 3 أيام ورا بعض ترجعوا من نفس الرقم')
            : (days === 0 ? 'لسه مفيش أيام متواصلة' : (days + ' يوم متواصل · فاضل ' + Math.max(0, lvlEnd - days) + ' يوم للمستوى ' + (level + 1)))) + '</div></div>' +
        '<div class="ss-sec"><div class="ss-h">الاسم</div>' +
          '<input class="input" id="streakName" maxlength="20" value="' + esc(st.name || '') + '">' +
          (st.can_rename ? '' : '<p class="muted" style="font-size:12px;margin:6px 0 0">الاسم بيتغير كل ٣٠ يوم بس.</p>') +
          '<button class="btn" style="margin-top:8px" onclick="A.streakSaveName()"' + (st.can_rename ? '' : ' disabled') + '>حفظ الاسم</button></div>' +
        '<button class="btn danger" style="margin-top:16px" onclick="A.streakCancelAsk()">إلغاء الاستريك</button>';
    }
    box.innerHTML = '<div class="achv-card" style="text-align:right;max-height:88vh;overflow:auto">' + inner + '</div>';
    document.body.appendChild(box);
  },
  streakClose(){ const b = document.getElementById('streakSheet'); if (b) b.remove(); },
  streakKindPick(id){
    S._streakKind = id;
    document.querySelectorAll('#streakSheet .sk').forEach(function(b){ b.classList.toggle('on', b.dataset.k === id); });
  },
  async streakAsk(){
    if (!S.streakChat) return;
    const nm = (document.getElementById('streakName') || {}).value || '';
    if (!nm.trim()) { toast('اكتب اسم للستريك'); return; }
    try {
      await api.streakAsk(S.streakChat, S._streakKind || 'egg', nm.trim());
      A.streakClose();
      toast('اتبعت الطلب لصاحبك');
      STREAK.load(S.streakChat);
    } catch(e){ toast(e.message || 'مش عارفين نبعت الطلب'); }
  },
  async streakDecide(id, ok){
    try {
      await api.streakDecide(id, !!ok);
      toast(ok ? 'الستريك اشتغل 💜' : 'الطلب اترفض');
      if (S.streakChat) STREAK.load(S.streakChat);
    } catch(e){ toast(e.message || 'مش عارفين'); }
  },
  async streakSaveName(){
    if (!S.streakChat || !S.streak || !S.streak.streak) return;
    const nm = ((document.getElementById('streakName') || {}).value || '').trim();
    if (!nm) { toast('اكتب اسم'); return; }
    try {
      if (nm !== S.streak.streak.name) await api.streakRename(S.streakChat, nm);
      A.streakClose();
      toast('اتحفظ');
      STREAK.load(S.streakChat);
    } catch(e){ toast(e.message || 'مش عارفين نحفظ'); }
  },
  async streakClothes(){
    const d = S.streak;
    if (!d || !d.streak) return;
    let list = [];
    try { list = await api.streakClothes(S.streakChat); } catch(e){ list = []; }
    if (!list || !list.length) { toast('لا يوجد ملابس حاليًا'); return; }
    S._clothes = list;
    const worn = {};
    (d.streak.clothes || []).forEach(function(c){ if (c && c.id) worn[c.id] = true; });
    A.streakClose();
    const old = document.getElementById('clothesSheet'); if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'clothesSheet'; box.className = 'achv-back';
    box.innerHTML = '<div class="achv-card" style="text-align:right"><div class="row" style="border:0;padding:0;align-items:center">' +
      '<div class="grow"><h3 style="margin:0">الملابس</h3><div class="sub">دوس على أي حاجة تلبّسها للحيوان</div></div>' +
      '<button class="icon-btn" onclick="A.clothesClose()">✕</button></div>' +
      '<div class="clothes-grid">' + list.map(function(c){
        return '<button class="cl' + (worn[c.id] ? ' on' : '') + '" data-id="' + c.id + '" onclick="A.streakWear(' + c.id + ')">' +
          '<img src="' + esc(c.image) + '" alt=""><b>' + esc(c.label || '') + '</b></button>';
      }).join('') + '</div></div>';
    document.body.appendChild(box);
  },
  clothesClose(){ const b = document.getElementById('clothesSheet'); if (b) b.remove(); },
  async streakWear(id){
    const d = S.streak; if (!d || !d.streak) return;
    const picked = (S._clothes || []).find(function(c){ return Number(c.id) === Number(id); });
    if (!picked) return;
    let items = (d.streak.clothes || []).filter(function(c){ return c && c.id; }).slice();
    const has = items.some(function(c){ return Number(c.id) === Number(id); });
    if (has) items = items.filter(function(c){ return Number(c.id) !== Number(id); });
    else {
      items = items.filter(function(c){ return (c.slot || 'hat') !== (picked.slot || 'hat'); });
      items.push({ id: picked.id, label: picked.label || '', image: picked.image || '', slot: picked.slot || 'hat' });
    }
    try {
      await api.streakWearAsk(S.streakChat, items);
      A.clothesClose();
      toast('اتبعت طلب اللبس للطرف التاني');
    } catch(e){ toast(e.message || 'مش عارفين'); }
  },
  streakCancelAsk(){
    const d = S.streak; if (!d || !d.streak) return;
    const nm = d.streak.name || 'الستريك';
    const old = document.getElementById('cancelSheet'); if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'cancelSheet'; box.className = 'achv-back';
    box.innerHTML = '<div class="achv-card" style="text-align:right">' +
      '<h3 style="margin:0 0 6px">هل تريد إلغاء الاستريك؟</h3>' +
      '<p class="muted" style="font-size:13px;line-height:1.7">لو ألغيت «' + esc(nm) + '»: الأيام اللي جمعتوها هترجع صفر، والمستوى وحجم الحيوان هيرجعوا من الأول، والملابس المتلبّسة هتتشال، والحيوان هيختفي من الشات خالص. مش هينفع ترجعوه غير بطلب جديد من الأول، والطرف التاني هيوصله إنك ألغيته.</p>' +
      '<div class="row" style="border:0;padding:0;gap:8px;margin-top:14px">' +
      '<button class="btn danger" style="flex:1" onclick="A.streakCancelNow()">أيوة، الغيه</button>' +
      '<button class="btn ghost" style="flex:1" onclick="A.streakCancelClose()">رجوع</button></div></div>';
    document.body.appendChild(box);
  },
  streakCancelClose(){ const b = document.getElementById('cancelSheet'); if (b) b.remove(); },
  async streakCancelNow(){
    A.streakCancelClose();
    try {
      await api.streakCancel(S.streakChat);
      A.streakClose();
      toast('الستريك اتلغى');
      STREAK.load(S.streakChat);
      render();
    } catch(e){ toast(e.message || 'مش عارفين نلغي'); }
  },
  async streakWearDecide(id, ok){
    try {
      await api.streakWearDecide(id, !!ok);
      toast(ok ? 'اللبسة اتظبطت' : 'الطلب اترفض');
      if (S.streakChat) STREAK.load(S.streakChat);
    } catch(e){ toast(e.message || 'مش عارفين'); }
  },
  slugPreview(v){
    const el = document.getElementById('slugPrev');
    if (!el) return;
    const clean = String(v || '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20);
    el.textContent = clean ? profileUrl(clean) : profileUrl('');
  },
  async saveSlug(){
    const elx = document.getElementById('slugInput');
    if (!elx) return;
    const v = String(elx.value || '').trim().toLowerCase();
    if (v === S.me.username) return;
    try {
      const r = await api.changeUsername(v);
      S.me = Object.assign({}, S.me, { username: r.username || v });
      toast('لينكك بقى @' + S.me.username); render();
    } catch(e){ toast(e.message || 'مش عارفين نغير اللينك'); }
  },




  async delMsg(id){
    if (!await confirmBox({ icon: '🗑️', title: 'تمسح الرسالة دي؟', body: 'الرسالة هتتشال من رسايلي ومش هترجع تاني.', ok: 'امسح' })) return;
    try { await api.deleteMessage(id); render(); } catch(e){ toast('مش عارفين نمسحها'); }
  },

  openMsg(id){ msgOpen(id); },
  reactPick(scope, id){
    const EMOJI = ['❤️','😂','😮','😢','👍','🔥'];
    const old = document.getElementById('rxsheet'); if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'rxsheet'; box.className = 'achv-back';
    box.innerHTML = '<div class="achv-card" style="text-align:center"><h3 style="margin:0 0 10px">اختار ريأكت</h3>' +
      '<div class="rx-pick">' + EMOJI.map(e => '<button class="rxbtn" onclick="A.reactDo(\'' + scope + '\',' + id + ',\'' + e + '\')">' + e + '</button>').join('') + '</div>' +
      '<button class="btn ghost" style="margin-top:14px" onclick="document.getElementById(\'rxsheet\').remove()">إلغاء</button></div>';
    document.body.appendChild(box);
  },
  async reactDo(scope, id, emoji){
    const sheet = document.getElementById('rxsheet'); if (sheet) sheet.remove();
    try { await api.react(scope, id, emoji); render(); }
    catch(e){ toast(e.message || 'مش عارفين'); }
  },
  async gTheme(t){
    if (!S.ginfo) return;
    try { await api.groupSetTheme(S.ginfo.id, t); S.ginfo.theme = t; toast('اتغير ثيم الجروب'); render(); }
    catch(e){ toast(e.message || 'مش مسموح'); }
  },
  async gPhotoPick(ev){
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    try { const url = await api.uploadImage(await resizeImage(f, 600, 0.8)); S.gPhoto = url; render(); }
    catch(e){ toast('مش عارفين نرفع الصورة'); }
  },
  async gCreate(){
    const n = document.getElementById('gName');
    S.gName = n ? n.value : '';
    const picks = Array.from(document.querySelectorAll('.gpick')).filter(x => x.checked).map(x => x.value);
    if (!String(S.gName).trim()) { toast('اكتب اسم الجروب'); return; }
    try {
      const id = await api.groupCreate(String(S.gName).trim(), S.gPhoto || null, picks);
      S.gName = ''; S.gPhoto = null;
      toast('الجروب اتعمل');
      A.go('#/g/' + id);
    } catch(e){ toast(e.message || 'مش عارفين نعمل الجروب'); }
  },
  async gSend(ev){
    ev.preventDefault();
    const f = ev.target, input = f.querySelector('[name=body]');
    const body = input.value.trim();
    if (!body || !S.group) return false;
    input.value = ''; A.grow(input);
    try {
      const m = await api.groupSend(S.group.id, body);
      S.group.messages.push(m); S.group.lastId = m.id;
      A.gAppend([m]);
    } catch(e){ toast(e.message || 'مش عارفين نبعت'); input.value = body; A.grow(input); }
    return false;
  },
  gAppend(list){
    const box = document.getElementById('chatBody');
    if (!box || !list || !list.length) return;
    const purge = !!S.group.canPurge;
    const html = list.map(m => msgRow(m, (m.mine && !S.group.official) ? (S.group.me || chatWho(S.me || {})) : (S.group.lastWho || chatWho({})), 'group', (purge || m.mine), (!!S.group.official && !purge), purge)).join('');
    const wasEmpty = box.querySelector('.muted');
    if (wasEmpty) box.innerHTML = '';
    box.insertAdjacentHTML('beforeend', html);
    box.scrollTop = box.scrollHeight;
  },
  lpOpen(scope, id, canAll, purgeOnly){
    const old = document.getElementById('msgsheet'); if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'msgsheet'; box.className = 'achv-back';
    box.innerHTML = '<div class="achv-card sheet" style="text-align:center">' +
      '<h3 style="margin:0 0 4px">الرسالة</h3>' +
      '<p class="muted" style="margin:0 0 14px;font-size:12px">اختار تعمل إيه</p>' +
      '<div class="sheet-btns">' +
        (purgeOnly ? '' : '<button class="btn ghost" onclick="A.msgDel(\'' + scope + '\',' + id + ',\'me\')">حذف عندي</button>') +
        (canAll ? '<button class="btn danger" onclick="A.msgDel(\'' + scope + '\',' + id + ',\'all\')">حذف عند الكل</button>' : '') +
        '<button class="btn ghost" onclick="A.sheetClose()">إلغاء</button>' +
      '</div></div>';
    document.body.appendChild(box);
  },
  async pollMenu(id, q){
    const ok = await confirmBox({
      icon: '📊',
      title: 'تحذف التصويت؟',
      body: (q ? '«' + esc(q) + '» ' : 'التصويت ') + 'هيتشال عند كل الأعضاء هو وأصواته.',
      ok: 'احذف'
    });
    if (!ok) return;
    try { await api.pollDelete(id); toast('التصويت اتحذف'); render(); }
    catch(e){ toast(e.message || 'مش عارفين نحذف التصويت'); }
  },
  sheetClose(){ const b = document.getElementById('msgsheet'); if (b) b.remove(); },
  async msgDel(scope, id, which){
    A.sheetClose();
    const ok = await confirmBox({
      icon: '🗑️',
      title: which === 'all' ? 'تحذف عند الكل؟' : 'تحذف عندك؟',
      body: which === 'all'
        ? 'الرسالة هتتشال عندك وعند الطرف التاني (وكل أعضاء الجروب لو جروب).'
        : 'الرسالة هتتشال من عندك بس، وهتفضل عند الطرف التاني.',
      ok: 'احذف'
    });
    if (!ok) return;
    try {
      if (scope === 'chat') await api.chatMsgDelete(id, which); else await api.groupMsgDelete(id, which);
      toast(which === 'all' ? 'اتمسحت عند الكل' : 'اتمسحت عندك');
      render();
    } catch(e){ toast(e.message || 'مش عارفين نحذف'); }
  },
  async chatMenu(kind, id, name){
    const pinned = (S.pins || []).some(function(p){ return p.kind === kind && p.target === id; });
    const row = (S.chats || []).find(function(x){ return x.id === id; });
    const isAI = String((row && row.username) || '').toLowerCase() === 'hamsa_ai' ||
      !!(S.chat && S.chat.id === id && String(((S.chat.peer || {}).username) || '').toLowerCase() === 'hamsa_ai');
    const items = [{ k: 'pin', label: pinned ? '📌 إلغاء التثبيت' : '📌 تثبيت في الأعلى' }];
    if (isAI) { const p = await A.sheetMenu(name || '', items); if (p === 'pin') { try { if (pinned) { await api.pinDel(kind, id); toast('اتشال التثبيت'); } else { await api.pinSet(kind, id); toast('اتثبت فوق 📌'); } render(); } catch(e){ toast(e.message || 'مش عارفين نثبت'); } } return; }
    items.push(kind === 'group' ? { k: 'leave', label: '🚪 خروج من المجموعة', danger: false } : { k: 'del', label: '🗑️ حذف الشات', danger: true });
    const pick = await A.sheetMenu(name || '', items);
    if (!pick) return;
    if (pick === 'pin') {
      try {
        if (pinned) { await api.pinDel(kind, id); toast('اتشال التثبيت'); }
        else { await api.pinSet(kind, id); toast('اتثبت فوق 📌'); }
        render();
      } catch(e){ toast(e.message || 'مش عارفين نثبت'); }
      return;
    }
    if (pick === 'leave') return A.groupLeaveFlow(id, name);
    if (pick === 'del') {
      const ok = await confirmBox({ icon: '🗑️', title: 'تحذف الشات ده؟', body: ('الشات' + (name ? ' مع ' + name : '') + ' هيتشال من قايمة شاتاتك بس.'), ok: 'احذف' });
      if (!ok) return;
      try {
        const dr = await api.chatDelete(id);
        if (dr && dr.ok === false) { toast('الشات ده مش بيتحذف'); return; }
        toast('اتحذف من شاتاتك'); A.go('#/chat'); render();
      } catch(e){ toast(e.message || 'مش عارفين نحذف'); }
      return;
    }
  },
  sheetMenu(title, items){
    return new Promise(function(resolve){
      const old = document.getElementById('sheetm'); if (old) old.remove();
      const box = document.createElement('div');
      box.id = 'sheetm'; box.className = 'achv-back';
      box.innerHTML = '<div class="achv-card" style="text-align:right">' +
        (title ? '<div class="row" style="border:0;padding:0 0 8px"><div class="grow"><h3 style="margin:0">' + esc(title) + '</h3></div><button class="icon-btn" data-pick="">✕</button></div>' : '') +
        items.map(function(it){ return '<button class="btn ghost" style="width:100%;margin-top:8px;justify-content:flex-start' + (it.danger ? ';color:var(--bad)' : '') + '" data-pick="' + it.k + '">' + it.label + '</button>'; }).join('') +
        '</div>';
      document.body.appendChild(box);
      box.addEventListener('click', function(e){
        const b = e.target.closest('[data-pick]');
        if (!b) { if (e.target === box) { box.remove(); resolve(''); } return; }
        const v = b.getAttribute('data-pick'); box.remove(); resolve(v);
      });
    });
  },
  async _oldChatMenu(kind, id, name){
    if (kind === 'group') return A.groupLeaveFlow(id, name);
    const ok = await confirmBox({
      icon: '🗑️',
      title: 'تحذف الشات ده؟',
      body: ('الشات' + (name ? ' مع ' + name : '') + ' هيتشال من قايمة شاتاتك بس، ومش هيتشال من عند الطرف التاني.'),
      ok: 'احذف'
    });
    if (!ok) return;
    try { await api.chatDelete(id); toast('اتحذف من شاتاتك'); A.go('#/chat'); render(); }
    catch(e){ toast(e.message || 'مش عارفين نحذف'); }
  },
  async groupLeaveFlow(id, name){
    const ok = await confirmBox({
      icon: '🚪',
      title: 'تخرج من «' + (name || 'المجموعة') + '»؟',
      body: 'هتتشال من المجموعة ومش هتوصلك رسايلها. تقدر ترجع تاني لو معاك لينك الدخول.',
      ok: 'اخرج'
    });
    if (!ok) return;
    let isOwner = false;
    try { const gi = await api.groupInfo(id); isOwner = !!(gi && gi.my_role === 'owner'); } catch(e){}
    if (isOwner) {
      const del = await confirmBox({
        icon: '🗑️', title: 'تحذف المجموعة دلوقتي؟',
        body: 'إنت صاحب «' + (name || 'المجموعة') + '»، فخروجك معناه إنها تتشال خالص من عند كل الأعضاء.',
        ok: 'احذف المجموعة'
      });
      if (!del) { toast('ما عملناش حاجة'); return; }
      try { await api.groupDelete(id); toast('المجموعة اتحذفت'); A.go('#/chat'); render(); }
      catch(e){ toast(e.message || 'مش عارفين نحذف'); }
      return;
    }
    try { await api.groupLeave(id); toast('خرجت من المجموعة'); A.go('#/chat'); render(); }
    catch(e){ toast(e.message || 'مش عارفين نخرج'); }
  },
  async gLeave(){
    if (!S.ginfo) return;
    const g = S.ginfo;
    const ok = await confirmBox({ icon: '🚪', title: 'تخرج من «' + g.name + '»؟', body: 'هتتشال من المجموعة ومش هتوصلك رسايلها.', ok: 'اخرج' });
    if (!ok) return;
    try { await api.groupLeave(g.id); toast('خرجت من المجموعة'); S.ginfo = null; A.go('#/chat'); render(); }
    catch(e){ toast(e.message || 'مش عارفين نخرج'); }
  },
  gReportOpen(){ S.grep = true; render(); },
  async gReport(kind){
    if (!S.ginfo) return;
    const labels = { group_name: 'اسم المجموعة', group_photo: 'صورة المجموعة', group_msg: 'رسالة جوه المجموعة' };
    const ok = await confirmBox({ icon: '🚩', title: 'تبلّغ عن ' + (labels[kind] || 'المجموعة') + '؟', body: 'البلاغ بيوصل للإدارة وبيتراجع.', ok: 'بلّغ' });
    if (!ok) return;
    try { await api.groupReport(S.ginfo.id, kind, null); S.grep = false; toast('وصل البلاغ، شكرًا'); render(); }
    catch(e){ toast(e.message || 'مش عارفين نبلّغ'); }
  },
  grow(el){
    if (!el || el.tagName !== 'TEXTAREA') return;
    el.style.height = 'auto';
    const cs = getComputedStyle(el);
    const max = parseInt(cs.maxHeight, 10) || 148;
    const h = el.scrollHeight + (parseInt(cs.borderTopWidth,10)||0) + (parseInt(cs.borderBottomWidth,10)||0);
    el.style.height = Math.min(h, max) + 'px';
    el.style.overflowY = h > max ? 'auto' : 'hidden';
  },
  compKey(ev){
    if (ev.key !== 'Enter' || ev.shiftKey || ev.isComposing || ev.ctrlKey || ev.altKey) return true;
    const fine = !!(window.matchMedia && window.matchMedia('(pointer:fine)').matches);
    if (!fine) return true;
    ev.preventDefault();
    const f = ev.target.form;
    if (f) { if (f.requestSubmit) f.requestSubmit(); else f.dispatchEvent(new Event('submit',{cancelable:true,bubbles:true})); }
    return false;
  },
  deviceId(){ return device(); },
  chPick(kind){ S.chKind = kind; S.chN = S.chN || 10; A.chSheet(); },
  chSheet(){
    const kind = S.chKind;
    const bank = (window.HAMSA_BANKS || []).filter(function(b){ return b.id === kind; })[0] || {};
    const paid = ['silver','gold','platinum'].indexOf(tierOf(S.me || {})) >= 0;
    const n = Math.min(S.chN || 10, paid ? 50 : 20);
    const old = document.getElementById('chsheet'); if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'chsheet'; box.className = 'achv-back';
    box.innerHTML = '<div class="achv-card" style="text-align:right">' +
      '<div class="row" style="border:0;padding:0;align-items:center"><div class="grow"><h3 style="margin:0">' + (bank.emoji || '') + ' تحدي ' + esc(bank.name || '') + '</h3></div>' +
      '<button class="icon-btn" onclick="document.getElementById(\'chsheet\').remove()" aria-label="اقفل">✕</button></div>' +
      '<p class="muted" style="margin:10px 0 6px">اختار عدد الأسئلة من ١٠ لـ ' + (paid ? 50 : 20) + '</p>' +
      '<div class="ch-num"><button class="btn ghost small" onclick="A.chStep(-5)">−٥</button>' +
      '<b id="chNum">' + n + '</b>' +
      '<button class="btn ghost small" onclick="A.chStep(5)">+٥</button></div>' +
      '<input type="range" min="10" max="' + (paid ? 50 : 20) + '" step="1" value="' + Math.min(n, paid ? 50 : 20) + '" style="width:100%;margin:14px 0" oninput="A.chSetN(this.value)">' +
      '<p class="muted" style="font-size:12px;margin:0 0 14px">كل سؤال ١٠ ثواني — يعني ' + Math.round(n * 10 / 60) + ' دقيقة تقريبًا.</p>' +
      (paid ? '' : '<div class="ch-lock">🔒 أكتر من ٢٠ سؤال، وغرفة لحد ٥ لاعبين، بيتفتحوا مع أي باقة مدفوعة: الفضي أو الذهبي أو البلاتيني.<button class="btn small ghost" style="margin-top:8px" onclick="document.getElementById(\'chsheet\').remove();A.go(\'#/subscribe\')">شوف الباقات</button></div>') +
      '<button class="btn" onclick="A.newChallenge(\'' + kind + '\')">اعمل التحدي</button>' +
      '</div>';
    document.body.appendChild(box);
  },
  chSetN(v){
    const paid = ['silver','gold','platinum'].indexOf(tierOf(S.me || {})) >= 0;
    const cap = paid ? 50 : 20;
    S.chN = Math.max(10, Math.min(cap, parseInt(v, 10) || 10));
    const e = document.getElementById('chNum'); if (e) e.textContent = S.chN;
  },
  chStep(d){ A.chSetN((S.chN || 10) + d); },
  async newChallenge(kind){
    const me = S.me || {};
    const name = me.display_name || me.username || 'لاعب';
    const paid = ['silver','gold','platinum'].indexOf(tierOf(S.me || {})) >= 0;
    const n = Math.max(10, Math.min(paid ? 50 : 20, S.chN || 10));
    const sh = document.getElementById('chsheet'); if (sh) sh.remove();
    const r = await api.challengeCreate({ kind: kind, n: n, device: device(), name: name });
    if (r && r.error === 'premium') { toast('أكتر من ٢٠ سؤال بيتفتح مع أي باقة مدفوعة: الفضي أو الذهبي أو البلاتيني'); return; }
    if (!r || r.ok === false) { toast('مش عارفين نعمل التحدي دلوقتي'); return; }
    S.chLast = r;
    A.go('#/ch/' + r.id);
  },
  async publishBank(kind){
    if (!S.me) { A.go('#/join'); return; }
    const bank = (window.HAMSA_BANKS || []).filter(function(b){ return b.id === kind; })[0] || {};
    try {
      const r = await api.bankQuizCreate({ kind: kind, title: 'اختبار ' + (bank.name || '') });
      if (!r || r.ok === false) { toast('مش عارفين نعمل الاختبار'); return; }
      toast('الاختبار اتنشر 🎉');
      A.go('#/t/' + r.id);
    } catch(e){ toast('مش عارفين نعمل الاختبار'); }
  },
  newBankTest(kind){ A.go('#/tests/bank/' + kind); },
  gPickImage(){
    const f = document.getElementById('gImgInput');
    if (f) { f.value = ''; f.click(); }
  },
  async gImgPicked(inp){
    const file = inp.files && inp.files[0];
    if (!file) return;
    if (!/^image\//.test(file.type)) { toast('اختار صورة بس'); return; }
    const oldBox = document.getElementById('picksheet'); if (oldBox) oldBox.remove();
    const url = URL.createObjectURL(file);
    S.pickFile = file;
    const ta = document.querySelector('.chat-input textarea[name=body]');
    const draft = ta ? ta.value.trim() : '';
    const box = document.createElement('div');
    box.id = 'picksheet'; box.className = 'achv-back';
    box.innerHTML = '<div class="achv-card" style="text-align:right;max-height:92vh;display:flex;flex-direction:column">' +
      '<div class="row" style="border:0;padding:0;align-items:center"><div class="grow"><h3 style="margin:0">صورة ورسالة</h3></div>' +
      '<button class="icon-btn" onclick="A.pickClose()" aria-label="اقفل">✕</button></div>' +
      '<div style="flex:1;min-height:0;overflow:auto;margin:10px 0"><img src="' + url + '" style="width:100%;border-radius:14px;display:block" alt=""></div>' +
      '<textarea class="input" id="pickCaption" rows="2" maxlength="2000" placeholder="اكتب رسالة مع الصورة…">' + esc(draft) + '</textarea>' +
      '<div class="achv-btns" style="margin-top:10px"><button class="btn" id="pickSendBtn" onclick="A.pickSend()">ابعت</button>' +
      '<button class="btn ghost" onclick="A.pickClose()">إلغاء</button></div></div>';
    document.body.appendChild(box);
  },
  pickClose(){
    const b = document.getElementById('picksheet'); if (b) b.remove();
    S.pickFile = null;
    const inp = document.getElementById('gImgInput'); if (inp) inp.value = '';
  },
  async pickSend(){
    const file = S.pickFile;
    if (!file) { A.pickClose(); return; }
    const cap = document.getElementById('pickCaption');
    const body = cap ? cap.value.trim() : '';
    const btn = document.getElementById('pickSendBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'بيبعت…'; }
    try {
      const imgUrl = await api.uploadImage(await resizeImage(file, 1100, 0.82));
      if (S.group && S.group.id) await api.groupSend(S.group.id, body, imgUrl);
      else throw new Error('الصور متاحة في الجروبات بس دلوقتي');
      const ta = document.querySelector('.chat-input textarea[name=body]');
      if (ta) ta.value = '';
      A.pickClose();
      render();
    } catch(e){
      if (btn) { btn.disabled = false; btn.textContent = 'ابعت'; }
      toast(e.message || 'مش عارفين نبعت الصورة');
    }
  },
  drawOpen(file){
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const maxW = 1100;
        const scale = Math.min(1, maxW / img.naturalWidth);
        const W = Math.round(img.naturalWidth * scale), H = Math.round(img.naturalHeight * scale);
        const old = document.getElementById('drawsheet'); if (old) old.remove();
        const box = document.createElement('div');
        box.id = 'drawsheet'; box.className = 'achv-back draw-back';
        box.innerHTML = '<div class="achv-card draw-card" style="text-align:right">' +
          '<div class="row" style="border:0;padding:0;align-items:center"><div class="grow"><h3 style="margin:0">اكتب أو ارسم على الصورة</h3></div>' +
          '<button class="icon-btn" onclick="A.drawClose()" aria-label="اقفل">✕</button></div>' +
          '<div class="draw-canvaswrap"><canvas id="drawCanvas" width="' + W + '" height="' + H + '"></canvas></div>' +
          '<div class="draw-tools">' +
            '<button class="chip draw-color on" data-c="#F0455F" style="--c:#F0455F" onclick="A.drawColor(this)"></button>' +
            '<button class="chip draw-color" data-c="#6C4CF1" style="--c:#6C4CF1" onclick="A.drawColor(this)"></button>' +
            '<button class="chip draw-color" data-c="#111111" style="--c:#111111" onclick="A.drawColor(this)"></button>' +
            '<button class="chip draw-color" data-c="#FFFFFF" style="--c:#FFFFFF" onclick="A.drawColor(this)"></button>' +
            '<button class="btn small ghost" onclick="A.drawUndo()">تراجع</button>' +
            '<button class="btn small ghost" onclick="A.drawClear()">امسح الرسم</button>' +
          '</div>' +
          '<div class="achv-btns"><button class="btn" onclick="A.drawSend()">ابعت الصورة</button>' +
          '<button class="btn ghost" onclick="A.drawClose()">إلغاء</button></div></div>';
        document.body.appendChild(box);
        const cv = document.getElementById('drawCanvas');
        const ctx = cv.getContext('2d');
        ctx.drawImage(img, 0, 0, W, H);
        S.draw = { img, W, H, color: '#F0455F', strokes: [], cur: null, file };
        const pos = (ev) => {
          const r = cv.getBoundingClientRect();
          return { x: (ev.clientX - r.left) * (cv.width / r.width), y: (ev.clientY - r.top) * (cv.height / r.height) };
        };
        const redraw = () => {
          ctx.clearRect(0, 0, W, H);
          ctx.drawImage(img, 0, 0, W, H);
          ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          for (const st of S.draw.strokes) {
            ctx.strokeStyle = st.color; ctx.lineWidth = st.w;
            ctx.beginPath();
            st.pts.forEach((pt, i) => { i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y); });
            ctx.stroke();
          }
        };
        S.draw.redraw = redraw;
        cv.addEventListener('pointerdown', (ev) => {
          ev.preventDefault(); cv.setPointerCapture(ev.pointerId);
          S.draw.cur = { color: S.draw.color, w: Math.max(4, Math.round(W / 140)), pts: [pos(ev)] };
        });
        cv.addEventListener('pointermove', (ev) => {
          if (!S.draw.cur) return;
          ev.preventDefault();
          S.draw.cur.pts.push(pos(ev));
          const st = S.draw.cur, c = ctx;
          c.strokeStyle = st.color; c.lineWidth = st.w; c.lineCap = 'round'; c.lineJoin = 'round';
          const n = st.pts.length;
          c.beginPath();
          c.moveTo(st.pts[n - 2].x, st.pts[n - 2].y);
          c.lineTo(st.pts[n - 1].x, st.pts[n - 1].y);
          c.stroke();
        });
        const end = (ev) => {
          if (!S.draw.cur) return;
          S.draw.strokes.push(S.draw.cur); S.draw.cur = null;
        };
        cv.addEventListener('pointerup', end);
        cv.addEventListener('pointercancel', end);
        cv.addEventListener('pointerleave', end);
        resolve('open');
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
      img.src = url;
    });
  },
  drawColor(btn){
    document.querySelectorAll('.draw-color').forEach(b => b.classList.remove('on'));
    btn.classList.add('on');
    if (S.draw) S.draw.color = btn.getAttribute('data-c');
  },
  drawUndo(){ if (S.draw) { S.draw.strokes.pop(); S.draw.redraw(); } },
  drawClear(){ if (S.draw) { S.draw.strokes = []; S.draw.redraw(); } },
  drawClose(){ const b = document.getElementById('drawsheet'); if (b) b.remove(); S.draw = null; },
  async drawSend(){
    if (!S.draw) return;
    const cv = document.getElementById('drawCanvas');
    const btn = [...document.querySelectorAll('#drawsheet button')].find(x => x.textContent.trim() === 'ابعت الصورة');
    if (btn) { btn.disabled = true; btn.textContent = 'بيتبعت…'; }
    try {
      const blob = await new Promise(res => cv.toBlob(res, 'image/jpeg', 0.85));
      const url = await api.uploadImage(blob);
      const ta = document.querySelector('.chat-input textarea[name=body]');
      const body = ta ? ta.value.trim() : '';
      await api.groupSend(S.group.id, body, url);
      if (ta) ta.value = '';
      A.drawClose();
      render();
    } catch(e){
      if (btn) { btn.disabled = false; btn.textContent = 'ابعت الصورة'; }
      toast(e.message || 'مش عارفين نبعت الصورة');
    }
  },
  imgRetry(el){
    try {
      const n = parseInt(el.getAttribute('data-try') || '0', 10);
      const base = el.getAttribute('data-src') || '';
      if (!base) return;
      if (n >= 3) {
        const box = el.closest ? el.closest('.msg-img') : null;
        if (box) box.outerHTML = '<div class="ctext muted">مش قادر أرسم دلوقتي 😅 جرّب تاني بعد شوية.</div>';
        return;
      }
      el.setAttribute('data-try', String(n + 1));
      setTimeout(function(){
        try { el.src = base + (base.indexOf('?') >= 0 ? '&' : '?') + 'r=' + (n + 1); } catch(e){}
      }, 2500);
    } catch(e){}
  },
  aiBackHash(){
    try {
      if (S.chat && S.chat.id && String(((S.chat.peer || {}).username) || '').toLowerCase() === 'hamsa_ai') return '#/chat/' + S.chat.id;
    } catch(e){}
    return '#/chat';
  },
  aiApplyCustom(patch){
    const c = Object.assign({}, S.aiCust || {}, patch || {});
    S.aiCust = c; S._aiCustT = Date.now();
    const nm = (c.name && String(c.name).trim()) ? String(c.name).trim() : null;
    const av = (c.avatar && String(c.avatar).trim()) ? String(c.avatar).trim() : null;
    const isAI = function(u){ return String(u || '').toLowerCase() === 'hamsa_ai'; };
    try {
      if (S.chat && S.chat.peer && isAI(S.chat.peer.username)) {
        if (nm) S.chat.peer.name = nm;
        if (av) S.chat.peer.avatar = av;
      }
    } catch(e){}
    try {
      (S.chats || []).forEach(function(row){
        if (isAI(row.username)) { if (nm) row.name = nm; if (av) row.avatar = av; }
      });
    } catch(e){}
    try {
      const head = document.querySelector('.chat-head');
      if (head && S.chat && S.chat.peer && isAI(S.chat.peer.username)) {
        const img = head.querySelector('.cav img, .avatar img');
        if (img && av) img.src = av;
        const nmEl = head.querySelector('.cname');
        if (nmEl && nm) nmEl.textContent = nm + ' (AI)';
      }
    } catch(e){}
    render();
  },
  async aiLoadCustom(){
    if (S._aiCustT && Date.now() - S._aiCustT < 60000) return;
    S._aiCustT = Date.now();
    try {
      const r = await Promise.race([
        api.aiCustomGet(),
        new Promise(function(res){ setTimeout(function(){ res(null); }, 4000); })
      ]);
      if (r && typeof r === 'object') {
        S.aiCust = r;
        if (String((location.hash||'')).indexOf('hamsa_ai') >= 0) render();
      }
    } catch(e){}
  },
  aiLocked(need){
    const old = document.getElementById('ailock'); if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'ailock'; box.className = 'achv-back';
    const label = need === 'platinum' ? 'الباقة البلاتينية' : 'الباقة الذهبية';
    box.innerHTML = '<div class="achv-card" style="text-align:right">' +
      '<div class="achv-emoji">🔒</div>' +
      '<h3 style="margin:8px 0 6px">الميزة دي مع ' + label + '</h3>' +
      '<p class="muted" style="margin:0 0 14px;font-size:14px;line-height:1.8">عشان تخصص همسة AI، الميزة دي بتتفتح مع ' + label + '.</p>' +
      '<div class="achv-btns"><button class="btn" onclick="document.getElementById(\'ailock\').remove();A.go(\'#/subscribe\')">اذهب إلى الاشتراكات</button>' +
      '<button class="btn ghost" onclick="document.getElementById(\'ailock\').remove()">لاحقًا</button></div></div>';
    document.body.appendChild(box);
  },
  async aiNameAsk(){
    let c = null; try { c = await api.aiCustomGet(); } catch(e){}
    const tier = (c && c.tier) || 'free';
    if (!(tier === 'gold' || tier === 'platinum')) { A.aiLocked('gold'); return; }
    const old = document.getElementById('ainame'); if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'ainame'; box.className = 'achv-back';
    box.innerHTML = '<div class="achv-card" style="text-align:right">' +
      '<h3 style="margin:0 0 8px">اسم همسة AI</h3>' +
      '<p class="muted" style="margin:0 0 10px;font-size:13px">من ٢ لـ ٢٠ حرف. كلمة «(AI)» بتفضل جنب الاسم دايمًا.</p>' +
      '<input class="input" id="aiNameInput" maxlength="20" value="' + esc((c && c.name) || '') + '" placeholder="مثال: نجم">' +
      '<div class="achv-btns" style="margin-top:12px"><button class="btn" onclick="A.aiNameSave()">حفظ</button>' +
      '<button class="btn ghost" onclick="document.getElementById(\'ainame\').remove()">إلغاء</button></div></div>';
    document.body.appendChild(box);
  },
  async aiNameSave(){
    const inp = document.getElementById('aiNameInput');
    const v = ((inp && inp.value) || '').trim();
    if (v.length < 2) { toast('الاسم قصير — ٢ حروف على الأقل'); return; }
    try {
      const r = await api.aiCustomSet(v, undefined);
      if (r && r.error === 'tier') { A.aiLocked(r.need || 'gold'); return; }
      if (r && r.error === 'name_len') { toast('الاسم لازم يكون من ٢ لـ ٢٠ حرف'); return; }
      const b = document.getElementById('ainame'); if (b) b.remove();
      toast('اسم همسة AI اتغير ✅');
      A.aiApplyCustom({ name: v });
    } catch(e){ toast(e.message || 'مش عارفين نحفظ'); }
  },
  aiAvatarGate(){
    const tier = (S.me && S.me.tier) || 'free';
    if (tier !== 'platinum') { A.aiLocked('platinum'); return false; }
    return true;
  },
  async aiAvatarAsk(){
    let c = null; try { c = await api.aiCustomGet(); } catch(e){}
    if (((c && c.tier) || 'free') !== 'platinum') { A.aiLocked('platinum'); return; }
    let f = document.getElementById('aiAvInput');
    if (!f) {
      f = document.createElement('input');
      f.type = 'file'; f.accept = 'image/*'; f.id = 'aiAvInput'; f.style.display = 'none';
      f.onchange = function(ev){ A.aiAvatarPick(ev); };
      document.body.appendChild(f);
    }
    f.value = ''; f.click();
  },
  async aiAvatarPick(ev){
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    if (!/^image\//.test(file.type)) { toast('اختار صورة بس'); return; }
    if (file.size > 2 * 1024 * 1024) { toast('الصورة كبيرة — ٢ ميجا كحد أقصى'); return; }
    toast('بنرفع الصورة…');
    try {
      const blob = await resizeImage(file, 480, 0.85);
      let url = null, r = null;
      try {
        url = await api.uploadAiAvatar(blob);
        r = await api.aiCustomSet(undefined, url);
        if (r && r.error) { url = null; r = null; }
      } catch(e){ url = null; r = null; }
      if (!url) {
        // لو التخزين رفض، نحفظها كصورة مضمّنة
        const dataUrl = await new Promise(function(res){ const fr = new FileReader(); fr.onload = function(){ res(String(fr.result||'')); }; fr.readAsDataURL(blob); });
        if (!dataUrl || dataUrl.length > 380000) { toast('الصورة كبيرة — جرّب صورة أصغر'); return; }
        r = await api.aiCustomSet(undefined, dataUrl);
        if (r && r.error === 'tier') { A.aiLocked(r.need || 'platinum'); return; }
        if (!r || r.error) { toast('مش عارفين نحفظ الصورة'); return; }
        url = dataUrl;
      }
      toast('صورة همسة AI اتغيرت ✅');
      A.aiApplyCustom({ avatar: (r && r.avatar) ? r.avatar : url });
    } catch(e){ toast(e.message || 'مش عارفين نرفع الصورة'); }
  },
  authGo(h){
    try { if (!isNativeApp()) { location.href = 'https://www.mediafire.com/file/z90h3ov3e0ivcx6/hamsa-1.9.14.apk/file'; return false; } } catch(e){}
    location.hash = h; return false;
  },
  imgOpen(url){
    const old = document.getElementById('imgview'); if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'imgview'; box.className = 'imgview';
    box.innerHTML = '<img src="' + esc(url) + '" alt="" draggable="false" oncontextmenu="return false">' +
      '<a class="icon-btn imgview-dl" href="' + esc(url) + '" download="hamsa-image.jpg" target="_blank" rel="noopener" aria-label="نزّل الصورة" onclick="event.stopPropagation()">⤓</a>' +
      '<button class="icon-btn imgview-x" onclick="document.getElementById(\'imgview\').remove()" aria-label="اقفل">✕</button>';
    box.addEventListener('click', (ev) => { if (ev.target.tagName !== 'IMG') box.remove(); });
    document.body.appendChild(box);
  },
  pollOpen(groupId){
    const old = document.getElementById('pollsheet'); if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'pollsheet'; box.className = 'achv-back';
    box.innerHTML = '<div class="achv-card" style="text-align:right">' +
      '<h3 style="margin:0 0 4px">تصويت جديد</h3>' +
      '<p class="muted" style="font-size:13px;margin:0 0 12px">اكتب السؤال، وكل سطر تحته يبقى اختيار. من غير حد أقصى.</p>' +
      '<input class="input" id="pollQ" maxlength="300" placeholder="السؤال (مثال: رأيكم في التحديث الجديد؟)">' +
      '<textarea class="input" id="pollOpts" rows="5" placeholder="موافق&#10;مش موافق&#10;مش متأكد" style="margin-top:10px"></textarea>' +
      '<div class="achv-btns"><button class="btn" onclick="A.pollSubmit(\'' + groupId + '\')">انشر التصويت</button>' +
      '<button class="btn ghost" onclick="document.getElementById(\'pollsheet\').remove()">إلغاء</button></div></div>';
    document.body.appendChild(box);
  },
  async pollSubmit(groupId){
    const q = ((document.getElementById('pollQ') || {}).value || '').trim();
    const raw = ((document.getElementById('pollOpts') || {}).value || '');
    const opts = raw.split('\n').map(x => x.trim()).filter(Boolean);
    if (!q) { toast('اكتب سؤال التصويت'); return; }
    if (opts.length < 2) { toast('لازم اختيارين على الأقل'); return; }
    try {
      const r = await api.pollCreate(groupId, q, opts);
      if (!r || r.ok === false) { toast('مش عارفين ننشر التصويت'); return; }
      const b = document.getElementById('pollsheet'); if (b) b.remove();
      toast('التصويت اتنشر 📊'); render();
    } catch(e){ toast(e.message || 'مش عارفين ننشر التصويت'); }
  },
  async pollVote(id, opt){
    try { await api.pollVote(id, opt); render(); }
    catch(e){ toast(e.message || 'مش عارفين نسجل صوتك'); }
  },
  async pollClose(id){
    try { await api.pollClose(id); toast('التصويت اتقفل'); render(); }
    catch(e){ toast(e.message || 'مش عارفين نقفل التصويت'); }
  },
  aiOpen(){
    if (document.getElementById('aisheet')) return;
    const box = document.createElement('div');
    box.id = 'aisheet'; box.className = 'ai-back';
    box.innerHTML = '<div class="ai-card">' +
      '<div class="ai-head"><b>مساعد همسة ✦</b><button class="icon-btn" onclick="A.aiClose()" aria-label="اقفل">✕</button></div>' +
      '<div class="ai-log" id="aiLog"></div>' +
      '<div class="ai-chips" id="aiChips"></div>' +
      '<form class="ai-form" onsubmit="return A.aiSubmit(event)">' +
        '<textarea class="input composer aiq" name="q" rows="1" placeholder="اسألني عن همسة…" autocomplete="off" maxlength="200" oninput="A.grow(this)" onkeydown="return A.compKey(event)"></textarea>' +
        '<button class="btn" type="submit">اسأل</button></form>' +
      '</div>';
    document.body.appendChild(box);
    document.body.classList.add('ai-open');
    A.aiBot('أهلاً! أنا مساعد همسة. اسألني أي حاجة عن التطبيق — اللينك، الرسايل، الاختبارات، المرتبطين، الشات والجروبات، الحقيبة والإطارات، الباقات — وأنا أشرحلك خطوة بخطوة، وأوديك على المكان على طول. ولو سؤالك مش واضح، أقرب موضوع هبدأ منه وأكمل معاك.', [],
      ['إزاي أجيب اللينك بتاعي؟', 'الباقات والأسعار', 'إزاي أعمل جروب؟']);
  },
  aiClose(){ const b = document.getElementById('aisheet'); if (b) b.remove(); document.body.classList.remove('ai-open'); },
  aiBubble(text, mine){
    const log = document.getElementById('aiLog'); if (!log) return null;
    const d = document.createElement('div');
    d.className = 'ai-msg ' + (mine ? 'me' : 'bot');
    d.textContent = text;
    log.appendChild(d); log.scrollTop = log.scrollHeight;
    return d;
  },
  aiBot(text, acts, chips){
    const d = A.aiBubble(text, false);
    if (d && acts && acts.length) {
      const row = document.createElement('div'); row.className = 'ai-acts';
      acts.forEach(x => {
        const b = document.createElement('button');
        b.className = 'btn small'; b.textContent = x.l;
        b.onclick = function(){ A.aiClose(); A.go(x.r); };
        row.appendChild(b);
      });
      d.appendChild(row);
      const log = document.getElementById('aiLog'); log.scrollTop = log.scrollHeight;
    }
    const box = document.getElementById('aiChips');
    if (box) {
      box.innerHTML = '';
      (chips || []).forEach(c => {
        const b = document.createElement('button');
        b.className = 'ai-chip'; b.textContent = c;
        b.onclick = function(){ A.aiAsk(c); };
        box.appendChild(b);
      });
    }
  },
  aiAsk(q){
    A.aiBubble(q, true);
    let res;
    try { res = (window.AI && AI.ask) ? AI.ask(q) : { answer: 'المساعد مش متاح دلوقتي.', acts: [], chips: [] }; }
    catch(e){ res = { answer: 'حصلت مشكلة، جرّب تاني.', acts: [], chips: [] }; }
    setTimeout(function(){ A.aiBot(res.answer, res.acts, res.chips); }, 120);
  },
  aiSubmit(ev){
    ev.preventDefault();
    const inp = ev.target.q;
    const q = (inp.value || '').trim();
    if (!q) return false;
    inp.value = ''; A.grow(inp);
    A.aiAsk(q);
    return false;
  },
  gCopy(){
    if (!S.ginfo) return;
    copyText('https://hamsaapp.duckdns.org/#/join-group/' + S.ginfo.invite_code);
  },
  async gNewInvite(){
    if (!S.ginfo) return;
    try { const c = await api.groupNewInvite(S.ginfo.id); S.ginfo.invite_code = c; toast('بقى فيه لينك جديد'); render(); }
    catch(e){ toast(e.message || 'مش عارفين'); }
  },
  gAddOpen(){ S.gAdd = true; render(); },
  async gAdd(){
    if (!S.ginfo) return;
    const el = document.getElementById('gAddUser');
    const u = el ? el.value.trim() : '';
    if (!u) { toast('اكتب اليوزرنيم'); return; }
    try { await api.groupAdd(S.ginfo.id, [u]); S.gAdd = false; toast('اتضاف'); render(); }
    catch(e){ toast(e.message || 'مش عارفين نضيف'); }
  },
  async gRole(username, role){
    if (!S.ginfo) return;
    try { await api.groupSetRole(S.ginfo.id, username, role); toast(role === 'admin' ? 'بقى أدمن' : 'بقى عضو'); render(); }
    catch(e){ toast(e.message || 'مش مسموح'); }
  },
  async gRemove(username){
    if (!S.ginfo) return;
    try { await api.groupRemove(S.ginfo.id, username); toast('اتشال من الجروب'); render(); }
    catch(e){ toast(e.message || 'مش مسموح'); }
  },
  async chatWith(username){
    try { const id = await api.chatOpen(username); A.go('#/chat/' + id); }
    catch(e){ toast(e.message || 'مش عارفين نفتح الشات'); }
  },
  async assistOpen(){
    try { const id = await api.chatOpen('hamsa_helper'); A.go('#/chat/' + id); }
    catch(e){ toast(e.message || 'مش عارفين نفتح الشات'); }
  },
  async chatStart(){
    const el = document.getElementById('chatUser');
    const u = el ? el.value.trim() : '';
    if (!u) { toast('اكتب اسم المستخدم'); return; }
    try { const id = await api.chatOpen(u); A.go('#/chat/' + id); }
    catch(e){ toast(e.message || 'مش عارفين نفتح الشات'); }
  },
  async chatSend(ev){
    ev.preventDefault();
    const f = ev.target, input = f.querySelector('[name=body]');
    const body = input.value.trim();
    if (!body || !S.chat) return false;
    input.value = ''; A.grow(input);
    try {
      const m = await api.chatSend(S.chat.id, body);
      S.chat.messages.push(m); S.chat.lastId = m.id;
      A.chatAppend([m]);
      try { if (S.chat.peer && S.chat.peer.username === 'hamsa_ai') A.chatTyping(true); } catch(e){}
    } catch(e){ toast(e.message || 'مش عارفين نبعت'); input.value = body; A.grow(input); }
    return false;
  },
  chatTyping(on){
    const box = document.getElementById('chatBody');
    if (!box) return;
    const old = document.getElementById('aiTyping');
    if (!on) { if (old) old.remove(); return; }
    if (old) return;
    box.insertAdjacentHTML('beforeend', '<div class="crow" id="aiTyping"><div class="cmsg typing"><span class="tdot"></span><span class="tdot"></span><span class="tdot"></span> همسة AI بيكتب…</div></div>');
    box.scrollTop = box.scrollHeight;
  },
  chatAppend(list){
    const box = document.getElementById('chatBody');
    if (!box || !list || !list.length) return;
    try { if (S.chat && S.chat.peer && S.chat.peer.username === 'hamsa_ai') A.chatTyping(false); } catch(e){}
    let day = '';
    if (S.chat && S.chat.messages.length > list.length) {
      const prev = S.chat.messages[S.chat.messages.length - list.length - 1];
      if (prev) day = chatDay(prev.created_at);
    }
    const html = list.map(m => {
      const dd = chatDay(m.created_at);
      const sep = dd !== day ? '<div class="chat-day">' + dd + '</div>' : '';
      day = dd;
      const who = m.mine ? (S.chat.me || chatWho(S.me || {})) : (S.chat.peer || chatWho({}));
      return sep + msgRow(m, who, 'chat', m.mine);
    }).join('');
    const wasEmpty = box.querySelector('.muted');
    if (wasEmpty) box.innerHTML = '';
    box.insertAdjacentHTML('beforeend', html);
    box.scrollTop = box.scrollHeight;
  },
  bcTarget(t){
    const bodyEl = document.getElementById('bcBody'); const userEl = document.getElementById('bcUser');
    S.bcBody = bodyEl ? bodyEl.value : (S.bcBody || '');
    S.bcUser = userEl ? userEl.value : (S.bcUser || '');
    S.bcTarget = t; S.bcResult = ''; render();
  },
  async bcSend(){
    const bodyEl = document.getElementById('bcBody'); const userEl = document.getElementById('bcUser');
    const body = bodyEl ? bodyEl.value : '';
    const user = userEl ? userEl.value : '';
    if (!String(body).trim()) { toast('اكتب الرسالة الأول'); return; }
    if (S.bcTarget === 'one' && !String(user).trim()) { toast('اكتب اسم المستخدم'); return; }
    try {
      const n = await api.adminBroadcast(S.bcTarget === 'one' ? user : null, body);
      S.bcBody = ''; S.bcUser = ''; S.bcResult = 'اتبعتت لـ ' + n + ' حساب';
      toast('اتبعتت لـ ' + n + ' حساب');
      S.adminRows = null; render();
    } catch(e) { toast(e.message || 'مش عارفين نبعت'); }
  },
  msgClose(){ const b = document.getElementById('msgmodal'); if (b) b.remove(); const r = route().name; if (r === 'notifications' || r === 'inbox') render(); },
  msgStory(id){ A.msgClose(); A.statusFrom(id); },
  msgReport(id){ A.msgClose(); A.reportMsg(id); },
  msgDelete(id){ A.msgClose(); A.delMsg(id); },
  async reportMsg(id){
    try { await api.reportMessage(id); toast('وصلنا البلاغ، شكرًا 💜'); render(); }
    catch(e){ toast('مش عارفين نبلّغ دلوقتي'); }
  },
  async blockMsg(id, token){
    if (!token) { toast('الرسالة دي مش فيها معرّف مرسل'); return; }
    if (!await confirmBox({ icon: '🚫', title: 'تحظر المرسل ده؟', body: 'الرسالة هتتشال، ومش هيقدر يبعتلك تاني من نفس الجهاز.', ok: 'احظر' })) return;
    try { await api.blockSender(id, token); toast('اتحظر'); render(); }
    catch(e){ toast('مش عارفين نحظر دلوقتي'); }
  },

  async blockReported(token){
    if (!await confirmBox({ icon: '🚫', title: 'تحظر الجهاز ده؟', body: 'مش هيقدر يبعتلك رسايل تاني.', ok: 'احظر' })) return;
    try { await api.blockSender(null, token); toast('اتحظر'); render(); }
    catch(e){ toast('مش عارفين نحظر دلوقتي'); }
  },
  async unblock(token){
    try { await api.unblockSender(token); toast('اتشال الحظر'); render(); }
    catch(e){ toast('مش عارفين نشيل الحظر'); }
  },

  codeDone(){ const h = S.afterCode || '#/'; S.afterCode = null; A.go(h); },
  async bcastDone(id){
    const el = document.getElementById('bcastBox'); if (el) el.remove();
    try { await api.broadcastAck(id); } catch(e){}
  },
  editProfile(){
    const old = document.getElementById('editprof'); if (old) old.remove();
    const me = S.me || {};
    const box = document.createElement('div');
    box.id = 'editprof'; box.className = 'achv-back';
    box.innerHTML = '<div class="achv-card" style="text-align:right">' +
      '<div class="row" style="border:0;padding:0;align-items:center"><div class="grow"><h3 style="margin:0">تعديل بياناتك</h3></div>' +
      '<button class="icon-btn" onclick="A.closeEdit()" aria-label="اقفل">✕</button></div>' +
      '<div class="center" style="margin:16px 0 4px"><div class="av-wrap' + photoFrameClass(me) + '" style="margin:0 auto">' + avHtml(me.display_name, me.avatar_url, 'avatar lg') + photoFrameSvg(me) +
      '<label class="av-cam" title="غيّر الصورة">📷<input type="file" accept="image/*" hidden onchange="A.uploadAvatar(event)"></label></div></div>' +
      '<form onsubmit="return A.saveProfileSheet(event)">' +
      '<div class="field"><label>الاسم اللي بيظهر</label><input class="input" name="display" maxlength="60" value="' + esc(me.display_name) + '"></div>' +
      '<div class="field"><label>نبذة قصيرة</label><textarea class="input" name="bio" maxlength="160" style="min-height:80px">' + esc(me.bio || '') + '</textarea></div>' +
      '<div class="field"><label>إيميلك</label><input class="input" name="email" type="email" dir="ltr" autocapitalize="none" autocorrect="off" placeholder="you@mail.com" value="' + esc(me.contact_email || '') + '"><div class="sub" style="font-size:12px;color:var(--ink-3);margin-top:4px">مش بيظهر لأي حد. عليه هتسترجع كلمة السر لو نسيتها.</div></div>' +
      '<div class="achv-btns" style="flex-direction:column"><button class="btn" type="submit">حفظ</button>' +
      '<button class="btn ghost" type="button" onclick="A.closeEdit()">إلغاء</button></div></form></div>';
    document.body.appendChild(box);
  },
  closeEdit(){ const b = document.getElementById('editprof'); if (b) b.remove(); },
  async saveProfileSheet(ev){
    ev.preventDefault();
    const f = ev.target;
    const btn = f.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'بيتحفظ…';
    try {
      const p = await api.updateProfile({ displayName: f.display.value, bio: f.bio.value });
      S.me = Object.assign({}, S.me, p);
      if (f.email) {
        const emNew = String(f.email.value || '').trim();
        if (!emNew) {
          btn.disabled = false; btn.textContent = 'حفظ';
          toast('لازم تكتب إيميل عشان تكمّل');
          return false;
        }
        await api.setContactEmail(emNew);
        S.me.contact_email = emNew.toLowerCase() || null;
      }
      A.closeEdit(); toast('اتحفظ ✅'); render();
    } catch(e){ toast(e.message || 'مش عارفين نحفظ'); btn.disabled = false; btn.textContent = 'حفظ'; }
    return false;
  },
  async saveProfile(ev){
    ev.preventDefault();
    try {
      const p = await api.updateProfile({ displayName: ev.target.display.value, bio: ev.target.bio.value });
      S.me = Object.assign({}, S.me, p); toast('اتحفظ ✅'); render();
    } catch(e){ toast(e.message || 'مش عارفين نحفظ'); }
    return false;
  },

  newTest(kind){ S.create = { step: 'pick', kind: kind || 'friendship', count: 8, pick: 20, qs: [], answers: [], idx: 0, title: '' }; location.hash = '#/tests/new'; render(); },
  setPick(n){ if (!S.create) return; S.create.pick = (n === 10 || n === 20 || n === 30) ? n : 20; render(); },
  setCount(n){ S.create.count = n; render(); },
  pickKind(k){ S.create.kind = k; render(); },
  startCreate(){
    const c = S.create;
    const titleEl = el('quizTitle');
    c.title = (titleEl && titleEl.value.trim()) || (window.HAMSA_TEST_BY_ID(c.kind).name + ' — ' + S.me.display_name);
    const T = window.HAMSA_TEST_BY_ID(c.kind);
    const bank = (window.HAMSA_TEST_BANK && window.HAMSA_TEST_BANK(c.kind)) || [];
    const pool = (bank.length ? bank : (T.questions || QS)).slice();
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
    const want = Math.min(Math.max(c.pick || 20, 1), 30);
    c.qs = pool.slice(0, Math.min(want, pool.length));
    c.answers = new Array(c.qs.length).fill(undefined);
    c.idx = 0; c.step = 'answer'; render();
  },
  pick(i){
    const c = S.create; if (!c) return;
    c.answers[c.idx] = i;
    if (c.idx < c.qs.length - 1) { render(); setTimeout(function(){ if (S.create && S.create.idx === c.idx) A.nextCreate(); }, 180); return; }
    render();
  },
  prevCreate(){ const c = S.create; if (!c || c.idx === 0) return; c.idx--; render(); },
  async nextCreate(){
    const c = S.create;
    if (c.idx < c.qs.length - 1) { c.idx++; render(); return; }
    try {
      const questions = c.qs.map((q, i) => ({ q: q.q, options: q.options, answer: c.answers[i] }));
      const id = await api.createQuiz({ title: c.title, questions, kind: c.kind });
      S.create = null; toast('الاختبار جاهز 🎉'); location.hash = '#/t/' + id; render();
    } catch(e){ toast(e.message || 'مش عارفين ننشر'); }
  },
  cancelCreate(){ S.create = null; location.hash = '#/tests'; render(); },

  async delQuiz(id){ if (!await confirmBox({ icon: '🗑️', title: 'تمسح الاختبار ده؟', body: 'الاختبار ونتايجه هيتشالوا.', ok: 'امسح' })) return; try { await api.deleteQuiz(id); toast('اتمسح'); location.hash = '#/tests'; render(); } catch(e){ toast('مش عارفين نمسحه'); } },

  attemptOpen(ai){
    const o = S.ownerQuiz;
    if (!o || !o.attempts || !o.attempts[ai]) return;
    const a = o.attempts[ai];
    const all = (o.quiz && o.quiz.questions) || [];
    const pick = Array.isArray(a.pick) && a.pick.length ? a.pick : all.map((x, i) => i);
    const qs = pick.map(i => all[i]).filter(Boolean);
    const ans = Array.isArray(a.answers) ? a.answers : [];
    const total = a.total || qs.length || 0;
    const pct = total ? Math.round((a.score / total) * 100) : 0;
    const old = document.getElementById('attemptSheet'); if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'attemptSheet';
    box.className = 'detail-sheet';
    box.innerHTML = '<div class="ds-head"><button class="icon-btn" onclick="A.attemptClose()" aria-label="رجوع">✕</button>' +
      '<div class="ds-title">إجابات ' + esc(a.guesser_name) + '</div>' +
      '<span class="pill ' + (a.score / total >= .75 ? 'green' : a.score / total >= .5 ? 'amber' : 'gray') + '">' + a.score + '/' + total + '</span></div>' +
      '<div class="ds-body">' +
        '<p class="muted" style="margin:0 0 12px;font-size:13px">' + esc(o.quiz.title || '') + ' · ' + timeAgo(a.created_at) + '</p>' +
        qs.map(function(q, i){
          const chosen = (ans[i] === null || ans[i] === undefined) ? null : Number(ans[i]);
          const right = Number(q.answer);
          const ok = chosen !== null && chosen === right;
          return '<div class="q-card">' +
            '<div class="q-top"><span class="q-no">' + (i + 1) + '</span>' +
              '<div class="q-txt">' + esc(q.q) + '</div>' +
              '<span class="q-mark ' + (chosen === null ? 'skip' : (ok ? 'ok' : 'bad')) + '">' + (chosen === null ? '—' : (ok ? '✅' : '❌')) + '</span></div>' +
            '<div class="q-line"><span class="q-lab">إجابته</span><span class="q-val' + (ok ? ' ok' : (chosen === null ? ' skip' : ' bad')) + '">' +
              (chosen === null ? 'مجاوبش' : esc((q.options && q.options[chosen] !== undefined) ? q.options[chosen] : '—')) + '</span></div>' +
            '<div class="q-line"><span class="q-lab">الإجابة الصح</span><span class="q-val ok">' +
              esc((q.options && q.options[right] !== undefined) ? q.options[right] : '—') + '</span></div>' +
          '</div>';
        }).join('') +
        '<div class="card" style="margin-top:14px"><h3 style="margin:0 0 10px">الملخص</h3>' +
          '<div class="stats"><div class="stat"><b>' + a.score + '/' + total + '</b><span>الدرجة</span></div>' +
          '<div class="stat"><b>' + pct + '%</b><span>النسبة</span></div>' +
          '<div class="stat"><b style="font-size:15px">' + esc(tookText(a.took_seconds)) + '</b><span>الوقت</span></div></div></div>' +
      '</div>';
    document.body.appendChild(box);
    document.body.style.overflow = 'hidden';
  },
  attemptClose(){
    const b = document.getElementById('attemptSheet'); if (b) b.remove();
    document.body.style.overflow = '';
  },

  startPlay(ev){
    ev.preventDefault();
    const n = ev.target.name.value.trim();
    if (!n) return false;
    S.play.name = n.slice(0, 30); S.play.idx = 0; S.play.t0 = Date.now();
    api.getQuizPublic(S.play.id, 8, S.play.name).then(function(fresh){
      if (!fresh || !S.play) return;
      S.play.quiz = fresh;
      S.play.step = 'q';
      S.play.answers = new Array(fresh.questions.length).fill(undefined);
      render();
    }).catch(function(){ S.play.step = 'q'; S.play.answers = new Array(S.play.quiz.questions.length).fill(undefined); render(); });
    return false;
  },
  pickPlay(i){ S.play.answers[S.play.idx] = i; render(); },
  async nextPlay(){
    const p = S.play;
    if (p.idx < p.quiz.questions.length - 1) { p.idx++; render(); return; }
    try {
      const bank = (window.HAMSA_BANKS || []).some(function(b){ return b.id === p.quiz.kind; });
      const r = bank
        ? await api.bankSubmit({ kind: p.quiz.kind, name: p.name, answers: p.answers, quiz: p.id })
        : await api.submitAttempt({ quizId: p.id, name: p.name, answers: p.answers,
            pick: (p.quiz && p.quiz.pick) || null,
            took: p.t0 ? Math.max(1, Math.round((Date.now() - p.t0) / 1000)) : null });
      p.result = r; p.step = 'done'; render();
    } catch(e){ toast(e.message || 'مش عارفين نحسب النتيجة'); }
  },
  retakePlay(){
    const p = S.play; if (!p || !p.quiz) return;
    p.step = 'q'; p.idx = 0; p.result = null; p.t0 = Date.now();
    p.answers = new Array(p.quiz.questions.length).fill(undefined);
    window.scrollTo(0, 0); render();
  }
};

/* ---------- gift popup ---------- */
async function giftCheck(){
  if (!S.me || S._giftDone) return;
  S._giftDone = true;
  let rows = [];
  try { rows = await api.notificationsFeed(); } catch(e){ return; }
  const rows2 = (rows || []).filter(r => r.unread && (r.kind === 'gift' || r.kind === 'warn' || r.kind === 'report' || r.kind === 'feedback' || r.kind === 'support'));
  if (!rows2.length) return;
  const warn = rows2.filter(r => r.kind === 'warn')[0] || rows2.filter(r => r.kind === 'report')[0];
  const gift = warn || rows2[0];
  const isWarn = gift.kind !== 'gift' && gift.kind !== 'support';
  const old = document.getElementById('giftbox'); if (old) old.remove();
  const box = document.createElement('div');
  box.id = 'giftbox'; box.className = 'achv-back';
  box.innerHTML = '<div class="achv-card" style="text-align:center">' +
    '<div class="achv-emoji">' + (gift.kind === 'warn' ? '⚠️' : gift.kind === 'report' ? '📋' : gift.kind === 'feedback' ? '📩' : gift.kind === 'support' ? '💬' : '🎁') + '</div>' +
    '<h3 style="margin:8px 0 6px">' + esc(gift.title || (isWarn ? 'إنذار' : 'تم استلام هدية')) + '</h3>' +
    '<p class="muted" style="margin:0 0 14px;line-height:1.7">' + esc(gift.body || '') + '</p>' +
    '<div class="achv-btns">' +
    (isWarn ? '<button class="btn" onclick="A.giftClose2(\'' + gift.id + '\')">' + (gift.kind === 'warn' ? 'تمام، فهمت' : 'تمام') + '</button>'
            : gift.kind === 'support' ? '<button class="btn" onclick="A.giftClose(\'' + gift.id + '\');A.go(\'#/support\')">افتح الشات</button>'
            : '<button class="btn" onclick="A.giftGo(\'' + gift.id + '\')">اذهب إلى حقيبتك</button>') +
    '<button class="btn ghost" onclick="A.giftClose(\'' + gift.id + '\')">' + (isWarn ? 'اقفل' : 'بعدين') + '</button></div></div>';
  document.body.appendChild(box);
  // once seen, it never comes back: mark it read on the server right away
  try { api.noticeRead(gift.id); } catch(e){}
}

/* ---------- boot ---------- */
function bannedView(){
  return '<div class="screen"><div class="card empty" style="margin-top:40px">' +
    '<div class="big">🚫</div><h2>مش قادرين نكمل</h2>' +
    '<p class="muted" style="line-height:1.8;margin-top:10px">' + esc(S.banned || 'حسابك محظور في همسة') + '</p>' +
    '<p class="muted" style="line-height:1.8">لو في حاجة غلط، كلّم فريق همسة وهنراجع الموضوع.</p>' +
    '<button class="btn" style="margin-top:14px" onclick="A.go(\'#/support\')">تواصل مع فريق همسة</button></div></div>';
}
/* ---------- تسجيل نسخة التطبيق اللي المستخدم داخل بيها ---------- */
function encSemver(str){
  const m = String(str || '').match(/(\d+)\.(\d+)\.(\d+)/);
  if (!m) return 0;
  return (parseInt(m[1], 10) || 0) * 10000 + (parseInt(m[2], 10) || 0) * 100 + (parseInt(m[3], 10) || 0);
}
function codeFromValue(v){
  if (v == null) return 0;
  const s = String(v);
  const sem = encSemver(s);
  if (sem) return sem;                       // "1.9.8" -> 10908
  const n = parseInt(s.replace(/[^0-9]/g, ''), 10);   // "22" -> 22
  return n || 0;
}
/* رقم النسخة المثبَّتة على الموبايل من جسر HamsaNative (مش رقم السيرفر) */
function nativeVersion(){
  const out = { ver: '', code: 0 };
  const N = window.HamsaNative || null;
  const ua = String(navigator.userAgent || '');
  if (!N) {
    const um = ua.match(/HamsaApp\/([\d.]+)/i);
    if (um) out.ver = um[1];
    return out;
  }
  const vs = ['appVersion', 'versionName', 'appVersionName', 'version', 'getAppVersion'];
  for (let i = 0; i < vs.length; i++) {
    try {
      const v = N[vs[i]];
      const raw = typeof v === 'function' ? v.call(N) : v;
      const m = String(raw == null ? '' : raw).match(/(\d+\.\d+\.\d+)/);
      if (m) { out.ver = m[1]; break; }
    } catch(e){}
  }
  const cs = ['appVersionCode', 'versionCode', 'getAppVersionCode', 'getVersionCode'];
  for (let i = 0; i < cs.length; i++) {
    try {
      const v = N[cs[i]];
      const raw = typeof v === 'function' ? v.call(N) : v;
      const s = String(raw == null ? '' : raw).trim();
      if (/^\d+$/.test(s)) { out.code = parseInt(s, 10) || 0; break; }
    } catch(e){}
  }
  if (!out.ver) {
    const um = ua.match(/HamsaApp\/([\d.]+)/i);
    if (um) out.ver = um[1];
  }
  return out;
}
function appVersionInfo(){
  const ua = String(navigator.userAgent || '');
  const N = window.HamsaNative || null;
  const cands = [];
  if (N) {
    const names = ['appVersionCode', 'versionCode', 'appVersion', 'version', 'getAppVersionCode', 'getVersionCode', 'getAppVersion'];
    for (let i = 0; i < names.length; i++) {
      try {
        const v = N[names[i]];
        const raw = typeof v === 'function' ? v.call(N) : v;
        const c = codeFromValue(raw);
        if (c) cands.push(c);
      } catch(e){}
    }
  }
  const um = ua.match(/HamsaApp\/([\d.]+)/i);
  if (um) { const c = codeFromValue(um[1]); if (c) cands.push(c); }
  const code = cands.length ? Math.max.apply(null, cands) : 0;
  const isApk = !!N || /; wv\)/i.test(ua) || /HamsaApp/i.test(ua) || !!window.__hamsaNative;
  return { code: code, app: isApk ? 'apk' : 'web' };
}
async function reportAppVersion(){
  try {
    if (!S.me) return;
    const v = appVersionInfo();
    await api.appPing(v.code, v.app);
  } catch(e){}
}
function offlineView(){
  return '<div class="screen"><div class="card empty" style="margin-top:40px">' +
    '<div class="big">📶</div><h2>النت وقع شوية</h2>' +
    '<p class="muted" style="line-height:1.8;margin-top:10px">إنت لسه مسجّل دخول عادي — جرّب تاني وهترجع على طول.</p>' +
    '<button class="btn" style="margin-top:14px" onclick="A.retryBoot()">جرّب تاني</button></div></div>';
}
async function boot(){
  applyMode(currentMode());
  try { await api.init(); } catch(e){}
  try { await api.gate(device()); }
  catch(e){
    if (String(e.message || '').indexOf('محظور') >= 0) {
      S.banned = e.message || 'حسابك محظور في همسة';
    }
  }
  try { S.me = S.banned ? null : await api.me(); }
  catch(e){
    S.me = null;
    for (let i = 0; i < 2 && !S.me; i++) { await new Promise(r => setTimeout(r, 1200)); try { S.me = await api.me(); } catch(_){} }
    if (!S.me) { const c = api.cachedMe(); if (c) S.me = c; else if (api.session) S.offline = true; }
  }
  if (S.me) { try { S.staff = await api.isStaff(); } catch(e){ S.staff = false; } try { await api.touchSeen(); } catch(e){}
    try { const cts = await api.customTitles(); (cts || []).forEach(t => { CT[t.id] = t; }); } catch(e){}
    if (!S.banned) setTimeout(giftCheck, 1200); }
  window.addEventListener('hashchange', render);
  document.addEventListener('input', (e) => {
    if (e.target.name === 'body' && e.target.maxLength > 0) {
      const c = el('counter'); if (c) c.textContent = (e.target.maxLength - e.target.value.length) + ' حرف فاضل';
    }
  });
  if (!location.hash) location.hash = '#/';
  if (S.me) setTimeout(reportAppVersion, 900);
  setInterval(function(){ if (S.me) api.keepAlive(); }, 20 * 60 * 1000);
  document.addEventListener('visibilitychange', function(){
    if (document.visibilityState === 'visible' && S.me) api.keepAlive();
  });
  await render();
  setTimeout(checkBroadcast, 800);
}
Object.assign(A, (window.COUPLES && window.COUPLES.actions) || {});
window.HAMSA_API = api;
window.toast = toast;
/* ---------- رسالة من النظام ---------- */
function bcastBox(b){
  const old = document.getElementById('bcastBox'); if (old) old.remove();
  const box = document.createElement('div');
  box.id = 'bcastBox'; box.className = 'achv-back';
  box.innerHTML = '<div class="achv-card" style="text-align:right;max-height:86vh;display:flex;flex-direction:column">' +
    '<div class="row" style="border:0;padding:0;align-items:flex-start"><div class="grow">' +
      '<h3 style="margin:0 0 4px">' + esc(b.subject || 'رسالة من همسة') + '</h3>' +
      '<div class="sub">' + timeAgo(b.created_at) + '</div></div>' +
      '<span style="font-size:22px">📣</span></div>' +
    '<div style="overflow:auto;flex:1;min-height:0;margin:14px 0;font-size:15px;line-height:1.9;white-space:pre-wrap;word-break:break-word">' + esc(b.body || '') + '</div>' +
    '<button class="btn" onclick="A.bcastDone(' + Number(b.id) + ')">تمام</button></div>';
  document.body.appendChild(box);
}
async function checkBroadcast(){
  if (!S.me || S.banned) return;
  if (S._bcastBusy) return;
  if (document.getElementById('bcastBox')) return;
  S._bcastBusy = true;
  try {
    const b = await api.broadcastLatest();
    if (b && b.id && !document.getElementById('bcastBox')) bcastBox(b);
  } catch(e){}
  S._bcastBusy = false;
}
setInterval(function(){ if (document.visibilityState === 'visible') checkBroadcast(); }, 60000);
document.addEventListener('visibilitychange', function(){ if (document.visibilityState === 'visible') checkBroadcast(); });
window.addEventListener('focus', function(){ checkBroadcast(); });

/* ---------- الستريك ---------- */
/* ===== كتاكوت الستريك: جسم مرسوم بنقاط تثبيت (anchors) واللبس بيتركّب عليها ===== */
const STREAK_KINDS = [
  { id: 'egg', label: 'بيضة' },
  { id: 'chick', label: 'كتكوت' },
  { id: 'flame', label: 'لهب' },
  { id: 'rabbit', label: 'أرنب' },
  { id: 'heart', label: 'قلب' },
  { id: 'fox', label: 'تعلب' },
  { id: 'robot', label: 'روبوت' },
  { id: 'person', label: 'شخص' }
];
/* كل شكل: نقطة العين، مركز الراس ونصف قطره، الرقبة، الجسم، الرجلين، وميل الراس */
const PET_GEO = {
  egg:    { eye:{y:64,dx:12,r:5.5}, head:{cy:58,rx:34,ry:32,rot:0},   neck:{y:84,w:30}, torso:{y:86,w:62,h:34}, legs:null,           headRot:0  },
  chick:  { eye:{y:48,dx:10,r:5},   head:{cy:50,rx:26,ry:24,rot:-7},  neck:{y:76,w:26}, torso:{y:82,w:56,h:32}, legs:{y:106,w:34}, headRot:-7 },
  flame:  { eye:{y:66,dx:9,r:4.5},  head:{cy:64,rx:24,ry:26,rot:-5},  neck:{y:88,w:24}, torso:{y:90,w:52,h:28}, legs:null,           headRot:-5 },
  rabbit: { eye:{y:52,dx:10,r:5},   head:{cy:52,rx:24,ry:22,rot:-4},  neck:{y:78,w:24}, torso:{y:84,w:54,h:32}, legs:{y:106,w:32}, headRot:-4 },
  heart:  { eye:{y:62,dx:10,r:5},   head:{cy:60,rx:30,ry:26,rot:0},   neck:{y:86,w:26}, torso:{y:88,w:56,h:28}, legs:null,           headRot:0  },
  fox:    { eye:{y:56,dx:10,r:4.8}, head:{cy:56,rx:26,ry:22,rot:-6},  neck:{y:80,w:26}, torso:{y:86,w:56,h:30}, legs:{y:106,w:32}, headRot:-6 },
  robot:  { eye:{y:50,dx:11,r:5},   head:{cy:50,rx:24,ry:22,rot:0},   neck:{y:76,w:24}, torso:{y:82,w:54,h:32}, legs:{y:106,w:32}, headRot:0  },
  person: { eye:{y:42,dx:8,r:4},    head:{cy:42,rx:18,ry:18,rot:-3},  neck:{y:64,w:18}, torso:{y:70,w:46,h:34}, legs:{y:104,w:28}, headRot:-3 }
};
function streakKind(id){ return STREAK_KINDS.find(function(k){ return k.id === id; }) || STREAK_KINDS[0]; }

/* الأجسام: كلها في نفس مساحة 100×120 عشان اللبس يتحسب بنفس الوحدات */
function petBody(id, rot){
  const head = function(inner, cx, cy){
    return '<g transform="rotate(' + rot + ' ' + cx + ' ' + cy + ')">' + inner + '</g>';
  };
  const eyes = function(y, dx, r){
    return '<ellipse cx="' + (50 - dx) + '" cy="' + y + '" rx="' + (r * 0.82) + '" ry="' + r + '" fill="#2B2350"/>' +
           '<ellipse cx="' + (50 + dx) + '" cy="' + y + '" rx="' + (r * 0.82) + '" ry="' + r + '" fill="#2B2350"/>' +
           '<circle cx="' + (50 - dx + 1.4) + '" cy="' + (y - 1.6) + '" r="1.5" fill="#fff"/>' +
           '<circle cx="' + (50 + dx + 1.4) + '" cy="' + (y - 1.6) + '" r="1.5" fill="#fff"/>';
  };
  if (id === 'egg') {
    return '<ellipse cx="50" cy="70" rx="34" ry="40" fill="#FFF6E3" stroke="#E8D6AE" stroke-width="2.6"/>' +
      eyes(64, 12, 5.5) + '<path d="M42 80q8 7 16 0" stroke="#2B2350" stroke-width="2.8" fill="none" stroke-linecap="round"/>';
  }
  if (id === 'chick') {
    return '<ellipse cx="50" cy="94" rx="26" ry="24" fill="#FFE066"/>' +
      '<path d="M42 112v8M58 112v8" stroke="#F2A03D" stroke-width="4" stroke-linecap="round"/>' +
      head('<circle cx="50" cy="50" r="26" fill="#FFE066"/>' +
        '<path d="M50 30q-4-10 3-14 2 8-1 14z" fill="#FFD23F"/>' +
        eyes(48, 10, 5) +
        '<path d="M44 60h12l-6 8z" fill="#F2A03D"/>', 50, 50);
  }
  if (id === 'flame') {
    return '<path d="M50 8c16 22 34 28 34 52 0 24-15 40-34 40S16 84 16 60C16 36 34 30 50 8z" fill="#ff7a3d"/>' +
      '<path d="M50 36c9 14 19 18 19 32 0 14-9 22-19 22s-19-8-19-22c0-14 10-18 19-32z" fill="#ffc247"/>' +
      eyes(66, 9, 4.5) + '<path d="M43 82q7 6 14 0" stroke="#2B2350" stroke-width="2.6" fill="none" stroke-linecap="round"/>';
  }
  if (id === 'rabbit') {
    return '<ellipse cx="50" cy="94" rx="24" ry="22" fill="#F3EDFF"/>' +
      '<path d="M42 112v8M58 112v8" stroke="#C9BDFF" stroke-width="4" stroke-linecap="round"/>' +
      head('<ellipse cx="40" cy="24" rx="7" ry="18" fill="#F3EDFF" stroke="#D9CDFB" stroke-width="2"/>' +
        '<ellipse cx="60" cy="22" rx="7" ry="19" fill="#F3EDFF" stroke="#D9CDFB" stroke-width="2"/>' +
        '<circle cx="50" cy="52" r="24" fill="#F3EDFF"/>' +
        eyes(50, 10, 5) + '<path d="M46 62q4 4 8 0" stroke="#C97BA8" stroke-width="2.6" fill="none" stroke-linecap="round"/>', 50, 52);
  }
  if (id === 'heart') {
    return '<path d="M50 108C22 88 14 70 14 54c0-16 12-28 27-28 6 0 9 2 9 2s3-2 9-2c15 0 27 12 27 28 0 16-8 34-36 54z" fill="#F45B8A"/>' +
      eyes(62, 10, 5) + '<path d="M42 78q8 7 16 0" stroke="#8E1E45" stroke-width="2.8" fill="none" stroke-linecap="round"/>';
  }
  if (id === 'fox') {
    return '<ellipse cx="50" cy="94" rx="26" ry="22" fill="#F79A3E"/>' +
      '<path d="M42 112v8M58 112v8" stroke="#B4611F" stroke-width="4" stroke-linecap="round"/>' +
      head('<path d="M26 34 34 12l16 12z" fill="#F79A3E"/><path d="M74 34 66 12 50 24z" fill="#F79A3E"/>' +
        '<circle cx="50" cy="56" r="25" fill="#F79A3E"/>' +
        '<path d="M50 60q-16 0-16 14 8 8 16 8t16-8q0-14-16-14z" fill="#FFF6EC"/>' +
        eyes(52, 10, 4.8) + '<path d="M50 66l-5 4h10z" fill="#2B2350"/>', 50, 56);
  }
  if (id === 'robot') {
    return '<rect x="36" y="78" width="28" height="30" rx="6" fill="#9FB4D8"/>' +
      '<rect x="38" y="104" width="8" height="16" rx="3" fill="#6C86B0"/><rect x="54" y="104" width="8" height="16" rx="3" fill="#6C86B0"/>' +
      head('<rect x="26" y="28" width="48" height="44" rx="10" fill="#C7D6EE" stroke="#7C93B8" stroke-width="2.5"/>' +
        '<path d="M50 20v8" stroke="#7C93B8" stroke-width="3"/><circle cx="50" cy="17" r="4" fill="#FF6B6B"/>' +
        eyes(50, 11, 5) + '<rect x="42" y="60" width="16" height="4" rx="2" fill="#7C93B8"/>', 50, 50);
  }
  /* person */
  return '<path d="M34 104h8v20h-8zM58 104h8v20h-8z" fill="#6C4CF1"/>' +
    '<rect x="30" y="70" width="40" height="38" rx="12" fill="#8B5CF6"/>' +
    head('<circle cx="50" cy="42" r="19" fill="#FFD8B0"/>' +
      '<path d="M31 40q2-18 19-18t19 18q-6-8-19-8t-19 8z" fill="#2B2350"/>' +
      eyes(42, 8, 4) + '<path d="M45 52q5 4 10 0" stroke="#B5654A" stroke-width="2.4" fill="none" stroke-linecap="round"/>', 50, 42);
}

/* اللبس: بيتحسب من نقاط الجسم، بيتقاس معاه، ويميل مع الراس */
const CLOTH_SPEC = {
  glasses: { anchor: 'eye',    wf: 3.9, yf: -0.5,  rot: true  },
  hat:     { anchor: 'headTop', wf: 1.28, yf: -0.88, rot: true  },
  scarf:   { anchor: 'neck',   wf: 1.7, yf: -0.3,  rot: false },
  shirt:   { anchor: 'torso',  wf: 1.42, yf: -0.12, rot: false },
  pants:   { anchor: 'legs',   wf: 1.7, yf: -0.07, rot: false }
};
function clothPlacement(kind, slot){
  const g = PET_GEO[kind] || PET_GEO.egg;
  const spec = CLOTH_SPEC[slot];
  if (!spec) return null;
  if (slot === 'glasses') { if (!g.eye) return null; return { w: g.eye.dx * spec.wf, cx: 50, cy: g.eye.y, rot: spec.rot ? g.headRot : 0 }; }
  if (slot === 'hat')     { if (!g.head) return null; const top = g.head.cy - g.head.ry; return { w: g.head.rx * 2 * spec.wf, cx: 50, cy: top + 4, rot: spec.rot ? g.headRot : 0 }; }
  if (slot === 'scarf')   { if (!g.neck) return null; return { w: g.neck.w * spec.wf, cx: 50, cy: g.neck.y, rot: 0 }; }
  if (slot === 'shirt')   { if (!g.torso) return null; return { w: g.torso.w * spec.wf, cx: 50, cy: g.torso.y, rot: 0 }; }
  if (slot === 'pants')   { if (!g.legs) return null; return { w: g.legs.w * spec.wf, cx: 50, cy: g.legs.y, rot: 0 }; }
  return null;
}
function clothLayer(kind, c){
  if (!c || !c.image || !c.slot) return '';
  const spec = CLOTH_SPEC[c.slot];
  const pl = clothPlacement(kind, c.slot);
  if (!spec || !pl) return '';   /* لبس مش مناسب للشكل ده: ميتلبسشش خالص */
  const h = pl.w * 0.6;
  const x = pl.cx - pl.w / 2;
  const y = pl.cy + spec.yf * h;
  const rot = pl.rot ? 'transform:rotate(' + pl.rot + 'deg);transform-origin:' + (pl.cx).toFixed(2) + '% ' + (pl.cy / 1.2).toFixed(2) + '%;' : '';
  return '<img class="cloth" src="' + esc(c.image) + '" alt="" style="position:absolute;left:' + x.toFixed(2) + '%;top:' +
    (y / 1.2).toFixed(2) + '%;width:' + pl.w.toFixed(2) + '%;height:auto;pointer-events:none;' + rot + '">';
}
function streakArt(kind, level, active, clothes){
  const k = streakKind(kind);
  const daysN = Math.max(0, Number(level) || 0);
  const lv = Math.min(20, Math.max(1, daysN || 1));
  const extra = Math.min(24, Math.max(0, daysN - 20) * 0.4);
  const size = Math.round(48 + lv * 3 + extra);
  const g = PET_GEO[k.id] || PET_GEO.egg;
  const worn = (clothes || []).map(function(c){ return clothLayer(k.id, c); }).join('');
  return '<span class="streak-art' + (active ? '' : ' off') + '" style="width:' + size + 'px;height:' + Math.round(size * 1.2) + 'px">' +
    '<svg viewBox="0 0 100 120" width="100%" height="100%" aria-hidden="true" style="display:block">' +
      petBody(k.id, g.headRot) +
    '</svg>' + worn + '</span>';
}

const STREAK = {
  async load(chatId){
    S.streakChat = chatId;
    let d = null;
    try { d = await api.streakGet(chatId); } catch(e){ d = null; }
    if (S.streakChat !== chatId) return;
    S.streak = d;
    STREAK.paint();
  },
  paint(){
    const d = S.streak;
    const flame = document.getElementById('streakFlame');
    if (flame) {
      // الرقم = عدد أيام الاستريك الحقيقي (flame من السيرفر) — يظهر حتى من غير ستريك مخصص
      const days = d ? Math.max(0, Number(d.flame != null ? d.flame : d.days) || 0) : 0;
      if (days > 0) {
        // المستوى: كل 7 أيام متصلة = مستوى، من غير سقف
        const lvl = Math.max(1, Math.ceil(days / 7));
        const frz = !!(d && d.frozen);
        const left = (d && d.window_left != null) ? Math.max(0, Number(d.window_left) || 0) : 0;
        flame.innerHTML = '<span class="fl">🔥 ' + days + '</span>' +
          '<span class="fl-lv">' + (frz ? ('متجمّد — فاضل ' + left + (left === 1 ? ' يوم' : ' أيام')) : ('المستوى ' + lvl)) + '</span>';
        flame.classList.add('on');
        flame.classList.toggle('frozen', frz);
      } else { flame.innerHTML = ''; flame.classList.remove('on'); flame.classList.remove('frozen'); }
    }
    const layer = document.getElementById('streakLayer');
    if (!layer) return;
    if (S.chat && S.chat.peer && S.chat.peer.username === 'hamsa_ai') { layer.innerHTML = ''; return; }
    if (!d) { layer.innerHTML = ''; return; }
    const req = (d.request ? STREAK.reqCard(d.request) : '') + (d.wear ? STREAK.wearCard(d.wear) : '');
    const p = d.pos || { x: 78, y: 14 };
    if (!d.streak) {
      layer.innerHTML = req +
        '<button class="streak-add" id="streakAdd" onclick="A.streakOpen()" aria-label="اعمل ستريك">' +
        '<span class="plus">＋</span><b>ستريك</b></button>';
      return;
    }
    const s2 = d.streak;
    layer.innerHTML = req +
      '<div class="streak-float' + (d.active ? '' : ' off') + '" id="streakFloat" style="left:' + p.x + '%;top:' + p.y + '%" data-x="' + p.x + '" data-y="' + p.y + '">' +
        '<div class="streak-figure" onclick="A.streakOpen()" title="' + esc(s2.name || '') + '">' + streakArt(s2.kind, (d.flame != null ? d.flame : d.days), d.active, s2.clothes) + '</div>' +
        '<div class="streak-name">' + esc(s2.name || '') + '</div>' +
      '</div>';
    const el = document.getElementById('streakFloat');
    if (el) STREAK.drag(el);
  },
  wearCard(w){
    const names = (w.items || []).map(function(c){ return c && c.label ? c.label : ''; }).filter(Boolean).join(' + ');
    return '<div class="streak-req wear"><div class="sr-top"><b>طلب لبس</b><span>' + esc(names || 'لبسة جديدة') + '</span></div>' +
      '<div class="row" style="border:0;padding:0;gap:8px;margin-top:8px">' +
      '<button class="btn small" onclick="A.streakWearDecide(' + Number(w.id) + ',1)">موافق</button>' +
      '<button class="btn small ghost" onclick="A.streakWearDecide(' + Number(w.id) + ',0)">رفض</button></div></div>';
  },
  reqCard(r){
    const k = streakKind(r.kind);
    return '<div class="streak-req"><div class="sr-top"><b>طلب ستريك</b><span>' + (k.emoji || '🥚') + ' ' + esc(r.name) + '</span></div>' +
      '<div class="row" style="border:0;padding:0;gap:8px;margin-top:8px">' +
      '<button class="btn small" onclick="A.streakDecide(' + Number(r.id) + ',1)">قبول</button>' +
      '<button class="btn small ghost" onclick="A.streakDecide(' + Number(r.id) + ',0)">رفض</button></div></div>';
  },
  drag(el){
    let sx = 0, sy = 0, ox = 0, oy = 0, dragging = false, moved = false;
    const screen = el.closest('.chat-screen');
    el.addEventListener('pointerdown', function(e){
      if (!screen) return;
      dragging = true; moved = false;
      try { el.setPointerCapture(e.pointerId); } catch(_){}
      sx = e.clientX; sy = e.clientY;
      ox = parseFloat(el.dataset.x) || 78; oy = parseFloat(el.dataset.y) || 14;
      el.classList.add('dragging');
    });
    el.addEventListener('pointermove', function(e){
      if (!dragging || !screen) return;
      const r = screen.getBoundingClientRect();
      const nx = ox + ((e.clientX - sx) / r.width) * 100;
      const ny = oy + ((e.clientY - sy) / r.height) * 100;
      const cx = Math.min(94, Math.max(6, nx)), cy = Math.min(92, Math.max(6, ny));
      if (Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 6) moved = true;
      el.dataset.x = cx; el.dataset.y = cy;
      el.style.left = cx + '%'; el.style.top = cy + '%';
    });
    function end(){
      if (!dragging) return;
      dragging = false;
      el.classList.remove('dragging');
      if (moved && S.streakChat) api.streakMove(S.streakChat, parseFloat(el.dataset.x), parseFloat(el.dataset.y));
      if (!moved) A.streakOpen();
    }
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }
};
/* ---------- السحب لتحت: تحديث شامل للتطبيق من أي صفحة ---------- */
function fullRefresh(){
  // بنحمّل التطبيق من جديد من السيرفر (مش من الكاش) وبنفضل في نفس الصفحة
  const u = location.pathname + '?r=' + Date.now() + (location.hash || '');
  location.replace(u);
}
(function pullToRefresh(){
  if (!('ontouchstart' in window)) return;
  const THRESH = 90;
  let sy = 0, dy = 0, armed = false, ind = null;
  function scrolledToTop(el){
    let n = el;
    while (n && n !== document.body && n !== document.documentElement){
      if (n.scrollHeight > n.clientHeight + 2){
        const oy = getComputedStyle(n).overflowY;
        if ((oy === 'auto' || oy === 'scroll') && n.scrollTop > 0) return false;
      }
      n = n.parentElement;
    }
    return (window.scrollY || document.documentElement.scrollTop || 0) <= 0;
  }
  function dot(){
    if (ind && ind.isConnected) return ind;
    ind = document.createElement('div');
    ind.id = 'ptr';
    ind.innerHTML = '<span class="ptr-ring"></span><span class="ptr-txt">اسحب للتحديث</span>';
    document.body.appendChild(ind);
    return ind;
  }
  document.addEventListener('touchstart', function(e){
    if (e.touches.length !== 1) { armed = false; return; }
    if (document.querySelector('.achv-back')) { armed = false; return; }
    sy = e.touches[0].clientY; dy = 0;
    armed = scrolledToTop(e.target);
  }, { passive: true });
  document.addEventListener('touchmove', function(e){
    if (!armed || e.touches.length !== 1) return;
    dy = e.touches[0].clientY - sy;
    if (dy <= 0) { if (ind) ind.style.opacity = 0; return; }
    if (!scrolledToTop(e.target)) { armed = false; if (ind) ind.style.opacity = 0; return; }
    e.preventDefault();
    const d = Math.min(dy, 140);
    const el = dot();
    el.style.opacity = String(Math.min(1, d / 60));
    el.style.transform = 'translate(-50%, ' + Math.round(d * 0.45 - 46) + 'px)';
    el.classList.toggle('ready', d >= THRESH);
    el.querySelector('.ptr-txt').textContent = d >= THRESH ? 'سيب عشان يحدّث' : 'اسحب للتحديث';
  }, { passive: false });
  document.addEventListener('touchend', function(){
    if (!armed) return;
    const fire = dy >= THRESH;
    armed = false;
    if (!fire) { if (ind) { ind.style.opacity = 0; ind.style.transform = 'translate(-50%, -46px)'; } return; }
    const el = dot();
    el.classList.add('ready', 'spin');
    el.style.opacity = '1';
    el.style.transform = 'translate(-50%, 12px)';
    el.querySelector('.ptr-txt').textContent = 'بيحدّث التطبيق…';
    setTimeout(fullRefresh, 220);
  });
  document.addEventListener('touchcancel', function(){ armed = false; if (ind) ind.style.opacity = 0; });
})();
window.__fullRefresh = fullRefresh;
window.__rerender = () => render();
window.A = A;
window.HAMSA_DATA = { PLANS: PLANS, TIER_MAX: TIER_MAX, TIERS: TIERS };
boot();
})();
