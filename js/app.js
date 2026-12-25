/* Arayüz: sayfalar, formlar, hatırlatmalar. İş kuralları core.js içindedir. */
(function () {
'use strict';
var C = window.MT, D = window.MTData, AI = window.MTAI;
var $ = function (s, k) { return (k || document).querySelector(s); };
var $$ = function (s, k) { return Array.from((k || document).querySelectorAll(s)); };
function esc(x) { return String(x === null || x === undefined ? '' : x).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
function ikon(ad) { return '<svg aria-hidden="true"><use href="#i-' + ad + '"/></svg>'; }

var GUN = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
var GUN_K = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
var HAFTA = [1, 2, 3, 4, 5, 6, 0];
function tarih(d, o) { return new Date(d).toLocaleDateString('tr-TR', o || { day: 'numeric', month: 'long', year: 'numeric' }); }
function gunAdi(k) { return tarih(C.keyTarih(k), { day: 'numeric', month: 'long' }); }
function saat(d) { return new Date(d).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }); }
function sure(dk) {
  dk = Math.max(0, Math.round(dk));
  if (dk < 60) return dk + ' dk';
  if (dk < 1440) return Math.floor(dk / 60) + ' sa' + (dk % 60 ? ' ' + dk % 60 + ' dk' : '');
  return Math.round(dk / 1440) + ' gün';
}
function sayiYaz(n) { return Number(n).toLocaleString('tr-TR', { maximumFractionDigits: 3 }); }

// ============ DURUM ============
var DB = 'medtrack_db', db = C.bosDB(), yazilabilir = true;
var hafta = 0, ilacSekme = 'guncel', trendKey = null, tahlilDuzenle = null, tahlilAcik = false, mesgul = {};

function yukle() {
  var ham = null;
  try { ham = localStorage.getItem(DB); } catch (e) { yazilabilir = false; }
  if (!ham) { db = C.bosDB(); return; }
  try { db = C.duzelt(JSON.parse(ham)); }
  catch (e) {
    // Okunamayan kaydın üstüne yazmadan önce kopyasını sakla
    try { localStorage.setItem(DB + '_bozuk', ham); } catch (x) {}
    db = C.bosDB();
    bildir('Kayıtlar okunamadı', 'Eski verinin bir kopyası tarayıcıda saklandı. Yedeğiniz varsa Ayarlar’dan geri yükleyebilirsiniz.', { tur: 'tehlike', sure: 0 });
  }
}
function kaydet() {
  $$('.bildirim[data-geri]').forEach(function (b) { b.remove(); }); // artık güvenle geri alınamaz
  try { localStorage.setItem(DB, JSON.stringify(db)); yazilabilir = true; }
  catch (e) {
    if (yazilabilir) bildir('Kaydedilemedi', 'Tarayıcı veri saklamaya izin vermiyor veya alan dolu. Ayarlar’dan yedek indirin.', { tur: 'tehlike', sure: 0 });
    yazilabilir = false;
  }
}
function tumIlaclar() { return db.meds.concat(db.pastMeds); }
function ilacBul(id) { return tumIlaclar().find(function (m) { return String(m.id) === String(id); }); }

/* Silme gibi işlemler: önce yap, "Geri al" sun. */
function geriAlinabilir(baslik, metin, is) {
  var once = JSON.stringify(db);
  is(); kaydet(); ciz();
  bildir(baslik, metin, { geri: true, sure: 10000, dugme: 'Geri al', is: function () { db = C.duzelt(JSON.parse(once)); kaydet(); ciz(); } });
}

// ============ BİLDİRİM VE PENCERE ============
function bildir(baslik, metin, o) {
  o = o || {};
  var el = document.createElement('div');
  el.className = 'bildirim ' + (o.tur || '');
  if (o.geri) el.dataset.geri = '1';
  el.innerHTML = '<div><strong>' + esc(baslik) + '</strong>' + (metin ? '<p>' + esc(metin) + '</p>' : '') + '</div>' +
    (o.dugme ? '<button type="button" class="dugme kucuk">' + esc(o.dugme) + '</button>' : '') +
    '<button type="button" class="simge" aria-label="Bildirimi kapat">' + ikon('kapat') + '</button>';
  if (o.dugme) $('.dugme', el).onclick = function () { el.remove(); o.is(); };
  $('.simge', el).onclick = function () { el.remove(); };
  $('#bildirimler').appendChild(el);
  if (o.sure !== 0) setTimeout(function () { el.remove(); }, o.sure || 5000);
  return el;
}
/* <dialog> odak kapanı ve Esc'yi kendisi sağlar. */
function pencere(baslik, icerik, sinif) {
  var d = document.createElement('dialog');
  d.className = sinif || '';
  d.setAttribute('aria-labelledby', 'pencere-baslik');
  d.innerHTML = '<div class="pencere-ust"><h2 id="pencere-baslik">' + esc(baslik) + '</h2><button type="button" class="simge" data-kapat aria-label="Kapat">' + ikon('kapat') + '</button></div>' + icerik;
  d.addEventListener('click', function (e) { if (e.target.closest('[data-kapat]')) d.close(); });
  d.addEventListener('close', function () { d.remove(); });
  document.body.appendChild(d);
  d.showModal();
  return d;
}
function sor(baslik, icerik, evet, hayir) {
  return new Promise(function (bitir) {
    var d = pencere(baslik, icerik + '<div class="dugmeler"><button type="button" class="dugme ikincil" data-kapat autofocus>' + esc(hayir || 'Vazgeç') + '</button><button type="button" class="dugme" data-evet>' + esc(evet) + '</button></div>', 'dar');
    var sonuc = false;
    $('[data-evet]', d).onclick = function () { sonuc = true; d.close(); };
    d.addEventListener('close', function () { bitir(sonuc); });
  });
}
async function onayIste(tur) {
  if (AI.onayVar(tur)) return true;
  var dosya = tur === 'dosya';
  var tamam = await sor(dosya ? 'Bu dosya Google’a gönderilecek' : 'Sağlık bilgileriniz Google’a gönderilecek',
    (dosya
      ? '<p>Değerlerin okunması için dosyanın <strong>tamamı</strong> Google Gemini’ye gider. İçinde adınız, TC kimlik numaranız ya da doktor bilginiz varsa onlar da gider.</p><p>İstemezseniz değerleri elle girebilirsiniz.</p>'
      : '<p>Yapay zekâ özelliklerini kullandığınızda yaş, cinsiyet, boy, kilo, hastalıklar, alerjiler, ilaçlar ve tahlil değerleriniz Google Gemini’ye gider. Adınız gönderilmez.</p><p>Yan etki takibi açık bir ilacı “Aldım” diye işaretlediğinizde de kontrol takvimi için bu bilgiler gönderilebilir.</p>') +
    '<p>Google, ücretsiz anahtarla gönderilen verileri ürünlerini geliştirmek için kullanabilir ve insanlara inceletebilir. <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noopener noreferrer">Google’ın koşulları</a></p><p>Onayınızı Ayarlar bölümünden geri alabilirsiniz.</p>',
    'Kabul ediyorum', 'Gönderme');
  if (tamam) AI.onayla(tur);
  return tamam;
}
/* Anahtar ve onay hazır mı? Değilse kullanıcıyı yönlendirir. */
async function aiHazir(tur) {
  if (!AI.anahtar()) {
    if (await sor('Yapay zekâ bağlı değil', '<p>Bu özellik için ücretsiz bir Gemini API anahtarı gerekiyor. Uygulamanın geri kalanı anahtarsız çalışır.</p>', 'Ayarlara git')) location.hash = 'ayarlar';
    return false;
  }
  return onayIste(tur);
}

// ============ SAYFALAR ============
var SAYFA = { bugun: ['Bugün', cizBugun], ilaclar: ['İlaçlar', cizIlaclar], risk: ['Risk', cizRisk], tahlil: ['Tahlil', cizTahlil], profil: ['Profil', cizProfil], ayarlar: ['Ayarlar', cizAyarlar] };
function sayfa() { var s = location.hash.slice(1); return SAYFA[s] ? s : 'bugun'; }
function sayfaAc(odakla) {
  var s = sayfa();
  Object.keys(SAYFA).forEach(function (k) { $('#s-' + k).hidden = k !== s; });
  $$('.ray a[href]').forEach(function (a) {
    if (!a.classList.contains('marka') && a.getAttribute('href') === '#' + s) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  document.title = SAYFA[s][0] + ' — MEDtrack';
  ciz();
  if (odakla) { window.scrollTo(0, 0); $('#icerik').focus({ preventScroll: true }); }
}
function ciz() { SAYFA[sayfa()][1]($('#s-' + sayfa())); }
/* İçerik aynıysa dokunmaz; değiştiyse klavye odağını aynı öğeye geri koyar. */
function yaz(el, html) {
  if (el._html === html) return;
  var a = document.activeElement, k = a && el.contains(a) && a.dataset.k;
  el._html = html; el.innerHTML = html;
  if (k) { var y = $$('[data-k]', el).find(function (x) { return x.dataset.k === k; }); if (y) y.focus({ preventScroll: true }); }
}
function baslik(ad, alt, sag) { return '<div class="sayfa-ust"><div><h1>' + ad + '</h1>' + (alt ? '<p>' + alt + '</p>' : '') + '</div>' + (sag || '') + '</div>'; }
function bos(metin, dugme) { return '<div class="bos"><p>' + metin + '</p>' + (dugme || '') + '</div>'; }
function hap(m) { return '<i class="hap r' + m.renk + '" aria-hidden="true"></i>'; }
var EKLE = '<button type="button" class="dugme" data-is="ilac-ekle" data-k="ekle">' + ikon('arti') + 'İlaç ekle</button>';

// ============ BUGÜN ============
function dozDugme(d, buyuk) {
  var v = ' data-is="doz" data-id="' + d.med.id + '" data-gun="' + d.key + '" data-i="' + d.i + '" data-k="doz-' + d.med.id + '-' + d.key + '-' + d.i + (buyuk ? '-b' : '') + '"';
  return d.durum === 'alindi'
    ? '<button type="button" class="dugme kucuk alindi" aria-pressed="true"' + v + ' aria-label="' + esc(d.med.name) + ' ' + d.time + ' alındı. İşareti kaldır">' + ikon('tik') + 'Alındı</button>'
    : '<button type="button" class="dugme ' + (buyuk ? 'buyuk' : 'kucuk ikincil') + '" aria-pressed="false"' + v + ' aria-label="' + esc(d.med.name) + ' ' + d.time + ' dozunu aldım">Aldım</button>';
}
function cizBugun(el) {
  var simdi = new Date(), bugun = C.gunKey(simdi), dozlar = C.gunDozlari(db.meds, bugun, simdi);
  var ad = (db.profile.name || '').split(' ')[0];
  var h = baslik('Merhaba' + (ad ? ', ' + esc(ad) : ''), esc(tarih(simdi, { weekday: 'long', day: 'numeric', month: 'long' })), tumIlaclar().length ? EKLE.replace('dugme"', 'dugme ikincil"') : '');

  if (!db.meds.length && !db.pastMeds.length) {
    yaz(el, h + '<div class="siradaki"><h2>İlk ilacınızı ekleyin</h2><p>Adını ve saatlerini girin; MEDtrack her dozu burada sıralar, saati gelince hatırlatır ve haftanızı gösterir.</p>' + EKLE +
      '</div><p class="soluk">Kayıtlarınız yalnızca bu tarayıcıda tutulur. Hesap açmanız gerekmez.</p>');
    return;
  }

  // Profille ciddi çakışan ilaç, "almanız gereken" çağrısından önce görünmeli
  C.risk(db.meds, db.profile).ilaclar.forEach(function (i) {
    if (i.id === null || i.seviye < 3) return;
    h += '<div class="serit ciddi" role="alert"><span><strong>' + esc(i.ad) + ':</strong> ' + i.uyarilar.find(function (u) { return u.seviye === 3; }).msg + '</span><a class="dugme kucuk ikincil" href="#risk">Riske bak</a></div>';
  });

  // Sıradaki
  var geciken = dozlar.filter(function (d) { return d.durum === 'gecikti'; });
  var bekleyen = dozlar.filter(function (d) { return d.durum === 'bekliyor'; });
  var one = geciken.length ? geciken : bekleyen.filter(function (d) { return d.time === bekleyen[0].time; });
  h += '<div class="siradaki' + (geciken.length ? ' gec' : '') + '">';
  if (one.length) {
    h += '<h2>' + (geciken.length ? 'Almanız gereken' : 'Sıradaki, ' + sure((one[0].an - simdi) / 60000 + .5) + ' sonra') + '</h2>';
    h += one.map(function (d) {
      return '<div class="one-doz"><span class="saat">' + d.time + '</span><div><strong>' + esc(d.med.name) + '</strong><span>' +
        [esc(d.med.dose), esc(d.med.notes), geciken.length ? sure((simdi - d.an) / 60000) + ' geçti' : ''].filter(Boolean).join(' · ') + '</span></div>' + dozDugme(d, true) + '</div>';
    }).join('');
  } else if (dozlar.some(function (d) { return d.durum === 'alindi'; })) h += '<h2>Bugünün ilaçları tamam</h2><p>Alınacak başka doz kalmadı.</p>';
  else h += '<h2>Bugün için planlı doz yok</h2><p>' + (db.meds.length ? 'Sonraki dozları haftalık planda görebilirsiniz.' : 'Aktif ilacınız bulunmuyor.') + '</p>';
  h += '</div>';

  // Yan etki soruları
  bekleyenKontroller().forEach(function (x) {
    h += '<div class="kart soru ' + (x.c.severity === 'danger' ? 'tehlike' : '') + '"><h2>' + esc(x.w.medName) + ' sonrası nasılsınız?</h2><p>' + esc(x.c.message) + '</p><p>Beklenmedik bir belirti fark ettiniz mi?</p><div class="dugmeler">' +
      '<button type="button" class="dugme ikincil" data-is="belirti-yok" data-id="' + x.w.medId + '">Hayır, iyiyim</button>' +
      '<button type="button" class="dugme" data-is="belirti-var" data-id="' + x.w.medId + '">Evet, not al</button></div></div>';
  });

  // Az kalan kutular
  db.meds.forEach(function (m) {
    var g = C.stokGun(m, simdi);
    if (g !== null && g <= 5) h += '<p class="serit">' + hap(m) + '<span><strong>' + esc(m.name) + '</strong> ' + (g === 0 ? 'bugün yetmeyecek.' : g + ' gün yetecek kadar kaldı.') + '</span><button type="button" class="dugme kucuk ikincil" data-is="ilac-duzenle" data-id="' + m.id + '">Kutuyu güncelle</button></p>';
  });

  h += '<div class="iki">';
  h += '<div class="kart"><h2>Bugünün dozları</h2>' + (dozlar.length ? '<ul class="dozlar">' + dozlar.map(function (d) {
    var not = { alindi: d.alindi ? saat(d.alindi) + ' alındı' : 'Alındı', gecikti: 'Saati geçti', bekliyor: 'Bekliyor', serbest: C.program(d.med, d.key).flexible ? 'Haftada 3–4 kez' : 'Eklenmeden önceki saat', kacti: '' }[d.durum];
    return '<li class="' + d.durum + '"><span class="saat">' + d.time + '</span>' + hap(d.med) + '<div><strong>' + esc(d.med.name) + '</strong><span>' + esc(d.med.dose) + (d.med.dose ? ' · ' : '') + not + '</span></div>' + dozDugme(d) + '</li>';
  }).join('') + '</ul>' : bos('Bugün doz yok.')) + '</div>';

  h += '<div class="kart"><div class="kart-ust"><h2>Belirtiler</h2><button type="button" class="dugme kucuk ikincil" data-is="belirti-ekle" data-k="belirti-ekle">' + ikon('arti') + 'Not ekle</button></div>';
  db.watchers.forEach(function (w) {
    var s = w.checks.find(function (c) { return !c.shown; });
    if (s) h += '<div class="izleme"><div><strong>' + esc(w.medName) + ' izleniyor</strong><span>Sonraki kontrol ' + sure((w.startedAt + s.minutesAfter * 60000 - simdi) / 60000) + ' sonra</span></div><button type="button" class="dugme kucuk ikincil" data-is="izleme-dur" data-id="' + w.medId + '">Durdur</button></div>';
  });
  h += db.symptomNotes.length ? '<ul class="notlar">' + db.symptomNotes.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, mesgul.tumNotlar ? 999 : 4).map(function (n) {
    return '<li><div><strong>' + esc(n.med || 'Genel') + '</strong><span>' + tarih(n.date, { day: 'numeric', month: 'long' }) + ' ' + saat(n.date) + (n.minute ? ' · ilaçtan ' + sure(n.minute) + ' sonra' : '') + '</span><p>' + esc(n.note) + '</p></div><button type="button" class="simge" data-is="belirti-sil" data-id="' + n.id + '" aria-label="Notu sil">' + ikon('kapat') + '</button></li>';
  }).join('') + '</ul>' + (db.symptomNotes.length > 4 && !mesgul.tumNotlar ? '<button type="button" class="metin-dugme" data-is="tum-notlar">Tüm notlar (' + db.symptomNotes.length + ')</button>' : '')
    : '<p class="soluk">Fark ettiğiniz belirtileri not alın; doktor özetinizde yer alır.</p>';
  h += '</div></div>' + haftaHtml(simdi);
  yaz(el, h);
}

/* Haftalık plan, bir ilaç blisteri gibi: her göz bir doz, alınan doz blisterden çıkmış görünür. */
function haftaHtml(simdi) {
  var bugun = C.gunKey(simdi), bas = C.gunEkle(C.haftaBasi(bugun), hafta * 7), gunler = [0, 1, 2, 3, 4, 5, 6].map(function (i) { return C.gunEkle(bas, i); });
  var h = '<div class="kart blister"><div class="kart-ust"><h2>' + (hafta === 0 ? 'Bu hafta' : gunAdi(gunler[0]) + ' – ' + gunAdi(gunler[6])) + '</h2><div class="hafta-nav">' +
    (hafta ? '<button type="button" class="dugme kucuk ikincil" data-is="hafta" data-n="0">Bu hafta</button>' : '') +
    '<button type="button" class="simge" data-is="hafta" data-n="' + (hafta - 1) + '" data-k="h-" aria-label="Önceki hafta">' + ikon('sol') + '</button>' +
    '<button type="button" class="simge" data-is="hafta" data-n="' + (hafta + 1) + '" data-k="h+" aria-label="Sonraki hafta">' + ikon('sag') + '</button></div></div>';
  var satir = '';
  tumIlaclar().forEach(function (m) {
    var g = gunler.map(function (k) { return C.dozlar(m, k, simdi); });
    if (!g.some(function (x) { return x.length; })) return;
    var saatler = [];
    g.forEach(function (x) { x.forEach(function (d) { if (saatler.indexOf(d.time) < 0) saatler.push(d.time); }); });
    saatler.sort().forEach(function (t, si) {
      satir += '<div class="b-satir' + (si ? '' : ' ilk') + '" role="row"><div class="b-ad" role="rowheader">' + '<strong' + (si ? ' class="sr"' : '') + '>' + esc(m.name) + '</strong> <span>' + t + '</span></div>';
      g.forEach(function (x, gi) {
        var d = x.find(function (y) { return y.time === t; }), k = gunler[gi];
        if (!d) { satir += '<div class="goz yok" role="cell"><span class="sr">Doz yok</span></div>'; return; }
        var ne = { alindi: 'alındı', gecikti: 'saati geçti', kacti: 'alınmadı', bekliyor: 'bekliyor', serbest: 'isteğe bağlı' }[d.durum];
        satir += '<div role="cell"><button type="button" class="goz ' + d.durum + ' r' + m.renk + '" data-is="doz" data-id="' + m.id + '" data-gun="' + k + '" data-i="' + d.i + '" data-k="g-' + m.id + '-' + k + '-' + d.i + '"' + (k > bugun ? ' disabled' : '') +
          ' aria-label="' + esc(m.name) + ', ' + gunAdi(k) + ' ' + t + ', ' + ne + '" title="' + gunAdi(k) + ' ' + t + ', ' + ne + '"><i></i>' + (d.durum === 'alindi' ? ikon('tik') : d.durum === 'kacti' ? '<b aria-hidden="true">!</b>' : '') + '</button></div>';
      });
      satir += '</div>';
    });
  });
  if (!satir) return h + '<p class="soluk">Bu haftada planlı doz yok.</p></div>';
  h += '<div role="table" aria-label="Haftalık doz planı"><div class="b-satir b-bas" role="row"><div class="b-ad" role="columnheader"><span class="sr">İlaç</span></div>' + gunler.map(function (k) {
    var d = C.keyTarih(k); return '<div role="columnheader"' + (k === bugun ? ' class="bugun"' : '') + '>' + GUN_K[d.getDay()] + '<b>' + d.getDate() + '</b></div>';
  }).join('') + '</div>' + satir + '</div>';
  var u = C.uyum(tumIlaclar(), 7, simdi);
  h += '<div class="b-alt"><ul class="aciklama"><li><span class="goz alindi r0"><i></i>' + ikon('tik') + '</span>Alındı</li><li><span class="goz bekliyor r0"><i></i></span>Bekliyor</li><li><span class="goz kacti r0"><i></i><b>!</b></span>Alınmadı</li></ul><p>' +
    (u.yuzde === null ? '' : 'Son 7 günde ' + u.beklenen + ' dozun ' + u.alinan + ' tanesi alındı (%' + u.yuzde + '). ') + 'Unuttuğunuz bir işareti geçmiş güne dokunarak düzeltebilirsiniz.</p></div>';
  return h + '</div>';
}

function dozIsaretle(id, gun, i, zorla) {
  var m = ilacBul(id), simdi = new Date();
  if (!m || gun > C.gunKey(simdi)) return;
  var alindi = zorla || !(m.takenDates[gun] && m.takenDates[gun][i]);
  if (!C.isaretle(m, gun, i, alindi, simdi)) return;
  var bugunMu = gun === C.gunKey(simdi), dozKey = gun + '#' + i;
  if (!alindi) db.watchers = db.watchers.filter(function (w) { return !(String(w.medId) === String(id) && w.doseKey === dozKey); });
  kaydet(); ciz();
  $$('.bildirim').forEach(function (b) { if (b.dataset.doz === id + '|' + gun + '|' + i) b.remove(); });
  bildir(m.name + (alindi ? ' alındı' : ' işareti kaldırıldı'), alindi && !bugunMu ? gunAdi(gun) + ' için işaretlendi.' : '', { dugme: 'Geri al', is: function () { dozIsaretle(id, gun, i); } });
  if (alindi && bugunMu && m.watch && !db.watchers.some(function (w) { return String(w.medId) === String(id); })) izlemeBaslat(m, dozKey);
}

// ============ YAN ETKİ İZLEME ============
function yedekTakvim(m) {
  var s = C.sinifBul(m.name + ' ' + m.type), t = C.sade(m.type), var_ = function (l) { return l.some(function (k) { return s.indexOf(k) >= 0; }); };
  function c(d, sv, msg) { return { minutesAfter: d, severity: sv, message: msg }; }
  if (var_(['penisilin', 'sefalosporin', 'sulfonamid', 'makrolid']) || t.indexOf('antibiyotik') >= 0) return [
    c(30, 'warn', 'Döküntü, kaşıntı veya şişlik olursa bir sonraki dozu almadan doktorunuzu arayın.'),
    c(240, 'info', 'Mide bulantısı veya ishal görülebilir. Bol su için.')];
  if (var_(['nsaid', 'aspirin', 'parasetamol']) || t.indexOf('agri') >= 0) return [
    c(60, 'info', 'Mide yanması veya ağrısı olursa not alın.'),
    c(360, 'info', 'Şikâyetiniz sürüyorsa yeni dozdan önce prospektüsteki en az aralığa ve günlük sınıra bakın.')];
  if (var_(['rasblokeri', 'spironolakton']) || /tansiyon|kalp/.test(t)) return [
    c(60, 'warn', 'Ayağa kalkarken baş dönmesi olabilir. Yavaş hareket edin.'),
    c(180, 'info', 'Tansiyonunuzu ölçüp not alabilirsiniz.')];
  return [c(60, 'info', 'İlk saatte kendinizi gözlemleyin.'), c(240, 'info', 'Beklenmedik bir belirti olduysa not alın.')];
}
async function izlemeBaslat(m, dozKey) {
  var p = db.profile, imza = [m.name, m.dose, m.type, p.age, p.gender, p.weight, p.height, p.diseases, p.allergies].join('|'), bas = Date.now(), id = m.id, fx = m.sideFx;
  if (!(fx && fx.imza === imza)) {
    fx = null;
    if (AI.anahtar() && AI.onayVar('genel')) try {
      var y = await AI.sorJSON([{ text: 'Bir farmakolog olarak aşağıdaki hasta ve ilaç için yan etki izleme takvimi oluştur.\n\nİlaç: ' + m.name + ' ' + m.dose + ' (' + (m.type || 'tür belirtilmemiş') + ')\n' + profilMetni() +
        '\n\nYalnızca şu JSON biçiminde yanıt ver:\n{"checks":[{"minutesAfter":<sayı>,"severity":"info"|"warn"|"danger","message":"<kısa, sade Türkçe uyarı>"}],"summary":"<1 cümle>"}\n2–4 kontrol olsun. minutesAfter, ilaç alındıktan sonra gerçekçi bir süre olsun. Doz değiştirmeyi veya ek doz almayı önerme.' }]);
      var k = C.kontroller(y.checks);
      if (k.length) fx = { imza: imza, checks: k, summary: String(y.summary || '').slice(0, 600) };
    } catch (e) { console.warn('Yan etki takvimi alınamadı, yerel takvim kullanılıyor:', e.message); }
  }
  // Yanıt beklenirken kullanıcı işareti kaldırmış veya ilacı silmiş olabilir
  m = ilacBul(id);
  var q = dozKey.split('#');
  if (!m || !(m.takenDates[q[0]] && m.takenDates[q[0]][q[1]]) || db.watchers.some(function (w) { return w.medId === id; })) return;
  if (fx) m.sideFx = fx; // aynı ilaç için her dozda yeniden istek atılmaz
  db.watchers.push({ medId: id, medName: m.name, doseKey: dozKey, summary: fx ? fx.summary : '', startedAt: bas,
    checks: C.kontroller(fx ? fx.checks : yedekTakvim(m)).sort(function (a, b) { return a.minutesAfter - b.minutesAfter; }) });
  kaydet(); if (sayfa() === 'bugun') ciz();
}
function bekleyenKontroller() {
  return db.watchers.map(function (w) {
    var l = w.checks.filter(function (c) { return c.shown && !c.answered; });
    return l.length ? { w: w, c: l[l.length - 1] } : null; // birikenlerden yalnızca sonuncusu sorulur
  }).filter(Boolean);
}
function kontrolYanitla(id) {
  var x = bekleyenKontroller().find(function (y) { return String(y.w.medId) === String(id); });
  if (!x) return null;
  x.w.checks.forEach(function (c) { if (c.shown) c.answered = true; });
  izlemeleriTemizle(); kaydet(); ciz();
  return x;
}
function izlemeleriTemizle() {
  var n = db.watchers.length, simdi = Date.now();
  db.watchers = db.watchers.filter(function (w) {
    var son = w.checks.reduce(function (a, c) { return Math.max(a, c.minutesAfter); }, 0);
    return w.checks.some(function (c) { return !c.answered; }) && simdi < w.startedAt + (son + 2880) * 60000;
  });
  return n !== db.watchers.length;
}
function belirtiPenceresi(ilac, dakika) {
  var d = pencere('Belirti notu', '<form><label>İlaç<select name="med"><option value="">Genel, ilaçla ilgisiz</option>' + tumIlaclar().map(function (m) { return m.name; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).map(function (n) {
    return '<option' + (n === ilac ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select></label>' +
    '<label>Ne fark ettiniz?<textarea name="note" rows="4" required maxlength="2000" placeholder="örn. Kollarımda kaşıntı başladı"></textarea></label>' +
    '<p class="uyari tehlike">Nefes darlığı, yüzde veya dilde şişme, bayılma ya da göğüs ağrısı varsa not almayı bırakın ve <a href="tel:112">112’yi arayın</a>.</p>' +
    '<div class="dugmeler"><button type="button" class="dugme ikincil" data-kapat>Vazgeç</button><button class="dugme">Notu kaydet</button></div></form>', 'dar');
  $('textarea', d).focus();
  $('form', d).onsubmit = function (e) {
    e.preventDefault();
    var not = this.elements.note.value.trim();
    if (!not) return;
    db.symptomNotes.push({ id: C.yeniId(), date: new Date().toISOString(), med: this.elements.med.value, minute: dakika || null, note: not });
    kaydet(); d.close(); ciz(); bildir('Not kaydedildi');
  };
}

// ============ İLAÇLAR ============
function siklik(m) {
  if (m.flexible) return 'Haftada 3–4 kez, ' + m.times.join(', ');
  return (m.weekdays ? HAFTA.filter(function (g) { return m.weekdays.indexOf(g) >= 0; }).map(function (g) { return GUN_K[g]; }).join(', ') : 'Her gün') + ' · ' + m.times.join(', ');
}
function cizIlaclar(el) {
  var simdi = new Date(), h = baslik('İlaçlar', '', EKLE);
  h += '<div class="sekmeler" role="group" aria-label="İlaç listesi">' + [['guncel', 'Kullandıklarım', db.meds.length], ['gecmis', 'Bitenler', db.pastMeds.length]].map(function (s) {
    return '<button type="button" data-is="ilac-sekme" data-s="' + s[0] + '" data-k="s-' + s[0] + '" aria-pressed="' + (ilacSekme === s[0]) + '">' + s[1] + ' <span>' + s[2] + '</span></button>'; }).join('') + '</div>';
  if (ilacSekme === 'guncel') {
    h += db.meds.length ? '<div class="ilaclar">' + db.meds.map(function (m) {
      var u = C.uyum([m], 14, simdi), g = C.stokGun(m, simdi);
      return '<article class="kart ilac"><div class="ilac-ust">' + hap(m) + '<div><h2>' + esc(m.name) + '</h2><p>' + [esc(m.dose), esc(m.type)].filter(Boolean).join(' · ') + '</p></div></div><dl>' +
        '<div><dt>Saatler</dt><dd>' + siklik(m) + '</dd></div>' +
        '<div><dt>Süre</dt><dd>' + (m.endDate ? gunAdi(m.startDate) + ' – ' + gunAdi(m.endDate) : gunAdi(m.startDate) + ' tarihinden beri, sürekli') + '</dd></div>' +
        (m.notes ? '<div><dt>Not</dt><dd>' + esc(m.notes) + '</dd></div>' : '') +
        (m.stock !== null ? '<div><dt>Kutuda</dt><dd>' + sayiYaz(Math.max(0, m.stock)) + ' adet' + (g !== null && g < 366 ? ', ' + (g ? g + ' gün yeter' : 'bugün yetmez') : '') + '</dd></div>' : '') +
        '<div><dt>Alınan</dt><dd>' + C.toplamAlim(m) + ' doz' + (u.yuzde !== null ? ', son 14 günde %' + u.yuzde : '') + '</dd></div></dl>' +
        (m.flexible ? '<p class="uyari">Bu ilacın günleri belli değil. Hatırlatma alabilmek için düzenleyip günleri seçin.</p>' : '') +
        '<div class="dugmeler"><button type="button" class="dugme kucuk ikincil" data-is="ilac-duzenle" data-id="' + m.id + '" data-k="d-' + m.id + '">Düzenle</button><button type="button" class="dugme kucuk ikincil" data-is="ilac-bitir" data-id="' + m.id + '">İlacı bitir</button></div></article>';
    }).join('') + '</div>' : bos('Kullandığınız ilaç yok.');
  } else {
    h += db.pastMeds.length ? '<div class="kart"><ul class="notlar">' + db.pastMeds.slice().sort(function (a, b) { return a.endedAt < b.endedAt ? 1 : -1; }).map(function (m) {
      return '<li>' + hap(m) + '<div><strong>' + esc(m.name) + ' ' + esc(m.dose) + '</strong><span>' + gunAdi(m.startDate) + ' – ' + tarih(m.endedAt) + ' · ' + C.toplamAlim(m) + ' doz alındı</span></div><button type="button" class="dugme kucuk ikincil" data-is="ilac-tekrar" data-id="' + m.id + '">Yeniden kullan</button><button type="button" class="simge" data-is="ilac-sil" data-id="' + m.id + '" aria-label="' + esc(m.name) + ' kaydını sil">' + ikon('kapat') + '</button></li>';
    }).join('') + '</ul><button type="button" class="metin-dugme kirmizi" data-is="gecmis-sil">Biten ilaçların tümünü sil</button></div>' : bos('Bitirdiğiniz ilaçlar burada saklanır.');
  }
  yaz(el, h);
}

/* kaynak: düzenlenecek ya da örnek alınacak ilaç; tekrar: yeni kayıt olarak aç */
function ilacFormu(kaynak, tekrar) {
  var yeni = !kaynak || tekrar, m = kaynak || { times: ['08:00'], perDose: 1, watch: true, stock: null, weekdays: null }, bugun = C.gunKey(new Date());
  var varsayilan = ['08:00', '20:00', '14:00', '23:00', '11:00', '17:00'];
  var d = pencere(yeni ? 'İlaç ekle' : m.name, '<form novalidate>' +
    '<div class="iki-alan"><label>İlaç adı<input name="name" required maxlength="80" autocomplete="off" value="' + esc(m.name) + '" placeholder="örn. Augmentin"></label>' +
    '<label>Doz<input name="dose" required maxlength="40" autocomplete="off" value="' + esc(m.dose) + '" placeholder="örn. 1000 mg"></label></div>' +
    '<label>Etken madde veya tür <small>Risk kontrolü bunu kullanır</small><input name="type" maxlength="80" list="turler" autocomplete="off" value="' + esc(m.type) + '" placeholder="örn. Amoksisilin, antibiyotik"></label>' +
    '<datalist id="turler"><option>Antibiyotik</option><option>Ağrı kesici</option><option>Tansiyon ilacı</option><option>Kan sulandırıcı</option><option>Vitamin</option><option>Tiroid ilacı</option><option>Diyabet ilacı</option></datalist>' +
    '<fieldset><legend>Saatler</legend><div class="saatler"></div><button type="button" class="metin-dugme" data-saat-ekle>' + ikon('arti') + 'Saat ekle</button></fieldset>' +
    '<fieldset><legend>Günler <small>Hepsi seçiliyse her gün</small></legend><div class="gunler">' + HAFTA.map(function (g) {
      return '<label><input type="checkbox" name="gun" value="' + g + '"' + (!m.flexible && (!m.weekdays || m.weekdays.indexOf(g) >= 0) ? ' checked' : '') + '><span title="' + GUN[g] + '">' + GUN_K[g] + '</span></label>'; }).join('') + '</div></fieldset>' +
    '<div class="iki-alan"><label>Başlangıç<input type="date" name="start" required value="' + (yeni ? bugun : m.startDate) + '"></label><label>Bitiş <small>Sürekliyse boş bırakın</small><input type="date" name="end" value="' + (yeni ? '' : m.endDate || '') + '"></label></div>' +
    '<label>Not<input name="notes" maxlength="300" value="' + esc(m.notes) + '" placeholder="örn. Tok karnına"></label>' +
    '<div class="iki-alan"><label>Kutuda kalan adet <small>İsteğe bağlı</small><input name="stock" inputmode="decimal" value="' + (m.stock === null || tekrar ? '' : Math.max(0, m.stock)) + '" placeholder="örn. 28"></label><label>Her dozda kaç adet<input name="per" inputmode="decimal" value="' + String(m.perDose).replace('.', ',') + '"></label></div>' +
    '<label class="onay-kutu"><input type="checkbox" name="watch"' + (m.watch ? ' checked' : '') + '><span>Aldıktan sonra yan etki sor</span></label>' +
    '<p class="hata" role="alert"></p><div class="dugmeler"><button type="button" class="dugme ikincil" data-kapat>Vazgeç</button><button class="dugme">' + (yeni ? 'İlacı ekle' : 'Değişiklikleri kaydet') + '</button></div></form>');
  var f = $('form', d), kutu = $('.saatler', d);
  function saatEkle(v) {
    var s = document.createElement('div');
    s.innerHTML = '<input type="time" name="saat" required aria-label="Doz saati" value="' + v + '"><button type="button" class="simge" aria-label="Bu saati kaldır">' + ikon('kapat') + '</button>';
    $('button', s).onclick = function () { s.remove(); durum(); };
    kutu.appendChild(s); durum();
  }
  function durum() { var n = kutu.children.length; $$('button', kutu).forEach(function (b) { b.hidden = n === 1; }); $('[data-saat-ekle]', d).hidden = n >= 8; }
  m.times.forEach(saatEkle);
  $('[data-saat-ekle]', d).onclick = function () {
    var dolu = $$('[name=saat]', f).map(function (x) { return x.value; });
    saatEkle(varsayilan.find(function (v) { return dolu.indexOf(v) < 0; }) || '12:00');
    kutu.lastElementChild.firstElementChild.focus();
  };
  f.onsubmit = function (e) {
    e.preventDefault();
    var g = f.elements, ad = g.name.value.trim(), doz = g.dose.value.trim();
    var saatler = $$('[name=saat]', f).map(function (x) { return x.value; }), gunler = $$('[name=gun]:checked', f).map(function (x) { return +x.value; }).sort();
    var stok = g.stock.value.trim() ? C.sayi(g.stock.value) : null, adet = C.sayi(g.per.value);
    function hata(msg, alan) { $('.hata', d).textContent = msg; if (alan) alan.focus(); }
    if (!ad) return hata('İlaç adını yazın.', g.name);
    if (!doz) return hata('Dozu yazın, örneğin 500 mg.', g.dose);
    if (saatler.some(function (s) { return !s; })) return hata('Her doz için saat seçin.');
    if (saatler.some(function (s, i) { return saatler.indexOf(s) !== i; })) return hata('Aynı saat iki kez girilmiş.');
    if (!gunler.length) return hata('En az bir gün seçin.');
    if (!g.start.value) return hata('Başlangıç tarihini seçin.', g.start);
    if (g.end.value && g.end.value < g.start.value) return hata('Bitiş tarihi başlangıçtan önce olamaz.', g.end);
    if (g.end.value && g.end.value < bugun) return hata('Bitiş tarihi geçmişte. İlacı bitirmek için listedeki “İlacı bitir” düğmesini kullanın.', g.end);
    if (g.stock.value.trim() && (stok === null || stok < 0)) return hata('Kalan adedi sayı olarak yazın.', g.stock);
    if (!(adet > 0)) return hata('Her dozdaki adedi sayı olarak yazın.', g.per);
    if (db.meds.some(function (x) { return (yeni || x.id !== m.id) && C.kucuk(x.name) === C.kucuk(ad) && C.kucuk(x.dose) === C.kucuk(doz); })) return hata(ad + ' ' + doz + ' zaten listenizde. Saat eklemek için o kaydı düzenleyin.', g.name);
    saatler.sort();
    var program = { times: saatler, weekdays: gunler.length === 7 ? null : gunler };
    // Form açıkken veri yenilenmiş olabilir; kaydı kimliğiyle yeniden bul
    var h = yeni ? { id: C.yeniId(), addedAt: new Date().toISOString(), endedAt: null, takenDates: {}, revisions: [], baseCount: 0, flexible: false, sideFx: null, times: saatler, weekdays: program.weekdays, startDate: g.start.value } : ilacBul(m.id);
    if (!h) { d.close(); return; }
    if (yeni) {
      var say = [0, 0, 0, 0, 0, 0]; db.meds.forEach(function (x) { say[x.renk]++; });
      h.renk = say.indexOf(Math.min.apply(null, say)); db.meds.push(h);
    } else C.programDegistir(h, program, new Date());
    h.name = ad; h.dose = doz; h.type = g.type.value.trim(); h.notes = g.notes.value.trim(); h.startDate = g.start.value; h.endDate = g.end.value || null;
    h.stock = stok; h.perDose = adet; h.watch = g.watch.checked;
    if (!h.watch) db.watchers = db.watchers.filter(function (w) { return w.medId !== h.id; });
    ilacSekme = 'guncel'; kaydet(); d.close(); ciz(); bildir(ad + (yeni ? ' eklendi' : ' güncellendi'));
    var r = C.risk(db.meds, db.profile), en = r.ilaclar.find(function (x) { return x.id === h.id && x.seviye === 3; }), cift = r.etkilesimler.find(function (x) { return x.seviye === 3 && (x.a === ad || x.b === ad); });
    if (en || cift) bildir('Bu ilaç için önemli bir uyarı var', en ? en.uyarilar.find(function (u) { return u.seviye === 3; }).msg : cift.a + ' + ' + cift.b + ': ' + cift.msg, { tur: 'tehlike', sure: 0, dugme: 'Riske bak', is: function () { location.hash = 'risk'; } });
  };
  if (yeni) f.elements.name.focus();
}

// ============ RİSK ============
function profilMetni() {
  var p = db.profile;
  return 'Yaş: ' + (p.age || 'bilinmiyor') + ' | Cinsiyet: ' + (p.gender || 'bilinmiyor') + ' | Boy: ' + (p.height || '?') + ' cm | Kilo: ' + (p.weight || '?') + ' kg\nKronik hastalıklar: ' + (p.diseases || 'belirtilmemiş') +
    '\nAlerjiler: ' + (p.allergies || 'belirtilmemiş') + '\nSürekli kullandığı diğer ilaçlar: ' + (p.chronicMeds || 'belirtilmemiş');
}
function aiKutusu(tur, dugme, aciklama) {
  var a = db.ai[tur], m = mesgul[tur];
  return '<div class="kart ai"><h2>Yapay zekâ değerlendirmesi</h2><p class="soluk">' + aciklama + '</p>' + (mesgul[tur + 'Hata'] ? '<p class="uyari tehlike" role="alert">' + esc(mesgul[tur + 'Hata']) + '</p>' : '') +
    '<button type="button" class="dugme" data-is="ai-' + tur + '" data-k="ai-' + tur + '"' + (m ? ' aria-disabled="true"' : '') + '>' + (m ? '<span class="donen" aria-hidden="true"></span>Hazırlanıyor…' : a ? 'Yeniden değerlendir' : dugme) + '</button>' +
    (a ? '<div class="ai-yanit"><p class="soluk">' + tarih(a.date) + ' ' + saat(a.date) + ' tarihli değerlendirme. Sonradan yaptığınız değişiklikleri içermez.</p><div data-ai="' + tur + '"></div><p class="uyari">Yapay zekâ hata yapabilir. Bu metne dayanarak ilaç bırakmayın, doz değiştirmeyin.</p></div>' : '') + '</div>';
}
function aiDoldur(el) { $$('[data-ai]', el).forEach(function (x) { if (!x.firstChild) x.appendChild(AI.metin(db.ai[x.dataset.ai].text)); }); }
async function aiCalistir(tur, istem) {
  if (mesgul[tur] || !(await aiHazir('genel')) || mesgul[tur]) return;
  mesgul[tur] = true; mesgul[tur + 'Hata'] = ''; ciz();
  try { db.ai[tur] = { text: await AI.sor([{ text: istem() }]), date: new Date().toISOString() }; mesgul[tur] = false; kaydet(); }
  catch (e) { mesgul[tur] = false; mesgul[tur + 'Hata'] = e.message; }
  ciz();
}
var SEVIYE = ['', ['bilgi', 'Bilgi'], ['dikkat', 'Dikkat'], ['tehlike', 'Ciddi']];
function rozet(s) { return '<span class="rozet ' + SEVIYE[s][0] + '">' + SEVIYE[s][1] + '</span>'; }
function cizRisk(el) {
  var r = C.risk(db.meds, db.profile), p = db.profile, h = baslik('Risk kontrolü', 'İlaçlarınız birbirleriyle ve profilinizle karşılaştırılır.');
  if (!r.ilaclar.length) { yaz(el, h + bos('Kontrol için önce ilaç ekleyin.', EKLE)); return; }
  var eksik = [!p.age && 'yaş', !p.allergies && 'alerjiler', !p.diseases && 'kronik hastalıklar'].filter(Boolean);
  if (eksik.length) h += '<p class="serit"><span>Profilinizde eksik: <strong>' + eksik.join(', ') + '</strong>. Bunlar olmadan bazı uyarılar çıkmaz. Yoksa “yok” yazın.</span><a class="dugme kucuk ikincil" href="#profil">Profili tamamla</a></p>';
  if (r.etkilesimler.length) h += '<div class="kart"><h2>Birlikte kullanım</h2><ul class="riskler">' + r.etkilesimler.map(function (e) {
    return '<li class="' + SEVIYE[e.seviye][0] + '">' + rozet(e.seviye) + '<div><strong>' + esc(e.a) + ' + ' + esc(e.b) + '</strong><p>' + e.msg + '</p></div></li>'; }).join('') + '</ul></div>';
  h += '<div class="kart"><h2>İlaç ilaç</h2><ul class="riskler">' + r.ilaclar.slice().sort(function (a, b) { return b.seviye - a.seviye; }).map(function (i) {
    var ic = i.uyarilar.length ? i.uyarilar.map(function (u) { return '<p>' + u.msg + '</p>'; }).join('')
      : i.sinif.length ? '<p>Listemizdeki kurallara takılmadı.</p>' : '<p>Bu ilaç listemizde yok, kontrol edilemedi. Etken maddesini yazarsanız tanınabilir.</p>';
    return '<li class="' + (i.seviye ? SEVIYE[i.seviye][0] : '') + '">' + (i.seviye ? rozet(i.seviye) : '<span class="rozet">' + (i.sinif.length ? 'Uyarı yok' : 'Tanınmadı') + '</span>') + '<div><strong>' + esc(i.ad) + ' ' + esc(i.dose) + '</strong>' +
      '<span>' + i.sinif.map(function (s) { return D.siniflar[s].ad; }).join(', ') + (i.id === null ? (i.sinif.length ? ' · ' : '') + 'profilden' : '') + '</span>' + ic + '</div></li>'; }).join('') + '</ul>' +
    '<p class="soluk">Bu kontrol sık kullanılan ilaç gruplarını içeren kısa bir listeye dayanır. Uyarı çıkmaması ilacın güvenli olduğu anlamına gelmez.</p></div>' +
    aiKutusu('risk', 'Değerlendirme iste', 'Doz, hastalık, alerji ve ilaç etkileşimlerini Gemini’ye yorumlatın.');
  yaz(el, h); aiDoldur(el);
}
function riskIstemi() {
  return 'Deneyimli bir klinik eczacı gibi, aşağıdaki kişinin ilaçlarını kendi bilgilerine göre değerlendir.\n\nPROFİL\n' + profilMetni() + '\n\nİLAÇLAR\n' + db.meds.map(function (m, i) {
    return (i + 1) + '. ' + m.name + ' ' + m.dose + ' | tür: ' + (m.type || 'belirtilmemiş') + ' | ' + siklik(m) + ' | her dozda ' + m.perDose + ' adet' + (m.notes ? ' | not: ' + m.notes : ''); }).join('\n') +
    '\n\nHer ilaç için ayrı bir ### başlık aç; doz ve sıklık, hastalıklarla uyum, alerjiyle çakışma ve risk düzeyini (düşük / orta / yüksek / kritik) kısa maddelerle yaz. Birden fazla ilaç varsa sonda "### İlaç etkileşimleri" bölümü ekle. Sonra "### Doktorunuza sorun" altında 2–4 soru öner. ' +
    'Türkçe, sade Markdown kullan; tablo ve HTML kullanma. Bilmediğin ilaç için tahmin yürütme, bilmediğini söyle. İlaç bırakma veya doz değiştirme talimatı verme.';
}

// ============ TAHLİL ============
var PARAM = {}; D.tahlilParams.forEach(function (p) { PARAM[p.key] = p; });
function normalYaz(p) {
  var a = C.aralik(p, db.profile.gender);
  if (!a) return (p.normal || '—').replace('E:', 'Erkek ').replace(' K:', ', kadın ').replace('K:', 'Kadın ');
  return a.alt === null ? '<' + sayiYaz(a.ust) : a.ust === null ? '>' + sayiYaz(a.alt) : sayiYaz(a.alt) + '–' + sayiYaz(a.ust);
}
function tahliller() { return db.tahliller.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }); }
function cizTahlil(el) {
  if (!el.firstChild) {
    el.innerHTML = '<div></div><div></div><div></div>';
    el.children[1].innerHTML = tahlilFormu();
    tahlilFormBagla(el.children[1]);
  }
  var form = $('#tahlil-form'), l = tahliller();
  form.hidden = !tahlilAcik;
  yaz(el.children[0], baslik('Kan tahlili', 'Sonuçlarınızı kaydedin, zaman içindeki değişimi izleyin.') +
    '<div class="yukle" data-birak><div><strong>Tahlil raporunu yükleyin</strong><p>PDF veya fotoğraf. Dosyayı buraya sürükleyebilirsiniz; değerleri yapay zekâ okur, siz kontrol edip kaydedersiniz.</p></div><div class="dugmeler"><button type="button" class="dugme" data-is="dosya-sec" data-k="dosya"' + (mesgul.dosya ? ' aria-disabled="true"' : '') + '>' +
    (mesgul.dosya ? '<span class="donen" aria-hidden="true"></span>Okunuyor…' : ikon('dosya') + 'Dosya seç') + '</button><button type="button" class="dugme ikincil" data-is="tahlil-elle" data-k="elle">Elle gir</button></div></div>');
  var h = '';
  if (!l.length) h = bos('Henüz kayıtlı tahlil yok.');
  else {
    if (l.some(function (t) { return Object.keys(t.values).some(function (k) { return /[EK]:/.test(PARAM[k].normal); }); }) && ['erkek', 'kadin'].indexOf(db.profile.gender) < 0)
      h += '<p class="serit"><span>Bazı değerlerin normal aralığı cinsiyete göre değişir. Profilinizde seçmediğiniz için bu değerler işaretlenmez.</span><a class="dugme kucuk ikincil" href="#profil">Profile git</a></p>';
    var cok = D.tahlilParams.filter(function (p) { return l.filter(function (t) { return p.key in t.values; }).length > 1; });
    if (cok.length) {
      if (!cok.some(function (p) { return p.key === trendKey; })) trendKey = cok[0].key;
      h += '<div class="kart"><div class="kart-ust"><h2>Değişim</h2><label class="satir-ici"><span class="sr">Gösterilecek değer</span><select data-degis="trend" data-k="trend">' + cok.map(function (p) { return '<option value="' + p.key + '"' + (p.key === trendKey ? ' selected' : '') + '>' + esc(p.label) + '</option>'; }).join('') + '</select></label></div><div id="grafik"></div></div>';
    }
    h += '<div class="kart"><h2>Kayıtlı tahliller</h2>' + l.slice().reverse().map(function (t, i, a) {
      var satirlar = D.tahlilParams.filter(function (p) { return p.key in t.values; }).map(function (p) {
        var v = t.values[p.key], once = a.slice(i + 1).find(function (x) { return p.key in x.values; }), f = once ? Math.round((v - once.values[p.key]) * 1000) / 1000 : null;
        return { p: p, v: v, f: f, d: C.tahlilDurum(p, v, db.profile.gender) };
      });
      var disi = satirlar.filter(function (s) { return s.d === 'dusuk' || s.d === 'yuksek'; });
      satirlar = disi.concat(satirlar.filter(function (s) { return disi.indexOf(s) < 0; }));
      return '<details class="tahlil"' + (i === 0 ? ' open' : '') + '><summary><strong>' + tarih(t.date) + '</strong><span>' + satirlar.length + ' değer' + (disi.length ? ', ' + disi.length + ' tanesi aralık dışı' : '') + '</span></summary><div class="tablo"><table><thead><tr><th>Değer</th><th>Sonuç</th><th>Önceki tahlile göre</th><th>Normal aralık</th></tr></thead><tbody>' +
        satirlar.map(function (s) {
          return '<tr><th scope="row">' + esc(s.p.label) + '</th><td><strong>' + sayiYaz(s.v) + '</strong> ' + esc(s.p.unit) + (s.d === 'dusuk' ? ' <span class="rozet dikkat">Düşük</span>' : s.d === 'yuksek' ? ' <span class="rozet dikkat">Yüksek</span>' : '') + '</td><td>' +
            (s.f === null ? '—' : s.f === 0 ? 'Aynı' : (s.f > 0 ? '↑ ' : '↓ ') + sayiYaz(Math.abs(s.f))) + '</td><td>' + esc(normalYaz(s.p)) + '</td></tr>'; }).join('') +
        '</tbody></table></div><div class="dugmeler"><button type="button" class="dugme kucuk ikincil" data-is="tahlil-duzenle" data-id="' + t.id + '">Düzenle</button><button type="button" class="dugme kucuk ikincil" data-is="tahlil-sil" data-id="' + t.id + '">Sil</button></div></details>'; }).join('') +
      '<p class="soluk">Aralıklar geneldir. Laboratuvarınızın raporunda yazan referans değerleri esas alın.</p></div>' +
      aiKutusu('tahlil', 'Beslenme önerisi iste', 'Son iki tahlilinizi, alerjilerinizi ve hastalıklarınızı dikkate alan beslenme önerisi.');
  }
  yaz(el.children[2], h); aiDoldur(el);
  if ($('#grafik')) grafikCiz($('#grafik'), l);
}
function tahlilFormu() {
  return '<form id="tahlil-form" class="kart" novalidate hidden><div class="kart-ust"><h2>Tahlil değerleri</h2><button type="button" class="simge" data-is="tahlil-kapat" aria-label="Formu kapat">' + ikon('kapat') + '</button></div>' +
    '<div class="iki-alan"><label>Tahlil tarihi<input type="date" name="tarih" required></label><label>Değer ara<input type="search" name="ara" placeholder="örn. demir, B12" autocomplete="off"></label></div>' +
    D.tahlilGruplari.map(function (g, i) {
      return '<details' + (i ? '' : ' open') + '><summary><strong>' + g.label + '</strong><span></span></summary><div class="degerler">' + D.tahlilParams.filter(function (p) { return p.group === g.key; }).map(function (p) {
        return '<label data-ara="' + esc(C.sade(p.label)) + '"><span>' + esc(p.label) + '</span><small>' + esc([p.unit, p.normal && 'normal ' + p.normal].filter(Boolean).join(', ')) + '</small><input inputmode="decimal" name="v-' + p.key + '" autocomplete="off"></label>'; }).join('') + '</div></details>'; }).join('') +
    '<p class="hata" role="alert"></p><div class="dugmeler"><button type="button" class="dugme ikincil" data-is="tahlil-kapat">Vazgeç</button><button class="dugme">Tahlili kaydet</button></div></form>';
}
function dolulukYaz() {
  $$('#tahlil-form details').forEach(function (x) { var n = $$('input', x).filter(function (i) { return i.value.trim(); }).length; $('summary span', x).textContent = n ? n + ' değer girildi' : ''; });
}
function tahlilFormBagla(k) {
  var f = $('form', k);
  f.addEventListener('input', function (e) {
    if (e.target.name !== 'ara') { e.target.removeAttribute('aria-invalid'); dolulukYaz(); return; }
    var a = C.sade(e.target.value.trim());
    $$('details', f).forEach(function (x, i) {
      var n = 0; $$('[data-ara]', x).forEach(function (l) { l.hidden = a && l.dataset.ara.indexOf(a) < 0; if (!l.hidden) n++; });
      x.hidden = !n; x.open = a ? true : i === 0;
    });
  });
  f.onsubmit = function (e) {
    e.preventDefault();
    var v = {}, kotu = null, gun = f.elements.tarih.value, hata = $('.hata', f);
    D.tahlilParams.forEach(function (p) {
      var g = f.elements['v-' + p.key], s = C.sayi(g.value);
      if (!g.value.trim()) return;
      if (s === null || s < 0) { g.setAttribute('aria-invalid', 'true'); kotu = kotu || g; } else v[p.key] = s;
    });
    if (kotu) { hata.textContent = 'İşaretli alanlara yalnızca sayı yazın, örneğin 4,5.'; kotu.closest('details').hidden = false; kotu.closest('details').open = true; kotu.closest('label').hidden = false; kotu.focus(); return; }
    if (!Object.keys(v).length) { hata.textContent = 'En az bir değer girin.'; return; }
    if (!gun || gun > C.gunKey(new Date())) { hata.textContent = 'Geçerli bir tahlil tarihi seçin.'; f.elements.tarih.focus(); return; }
    var t = db.tahliller.find(function (x) { return x.id === tahlilDuzenle; });
    if (t) { t.date = C.an(gun, '12:00').toISOString(); t.values = v; } else db.tahliller.push({ id: C.yeniId(), date: C.an(gun, '12:00').toISOString(), values: v });
    kaydet(); tahlilAc(null, false); bildir('Tahlil kaydedildi');
  };
}
function tahlilAc(t, acik) {
  if (sayfa() === 'tahlil') { tahlilAcik = acik; ciz(); } else { tahlilAcik = acik; cizTahlil($('#s-tahlil')); }
  var f = $('#tahlil-form'); f.reset(); $('.hata', f).textContent = '';
  $$('[aria-invalid]', f).forEach(function (x) { x.removeAttribute('aria-invalid'); });
  $$('[data-ara]', f).forEach(function (l) { l.hidden = false; }); $$('details', f).forEach(function (x, i) { x.hidden = false; x.open = i === 0; });
  tahlilDuzenle = t && t.id || null;
  f.elements.tarih.value = C.gunKey(t && t.date ? new Date(t.date) : new Date()); f.elements.tarih.max = C.gunKey(new Date());
  if (t) Object.keys(t.values).forEach(function (k) { var i = f.elements['v-' + k]; i.value = String(t.values[k]).replace('.', ','); i.closest('details').open = true; });
  dolulukYaz();
  if (acik) f.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}
async function dosyaOku(dosya) {
  if (!dosya || mesgul.dosya) return;
  if (['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].indexOf(dosya.type) < 0) return bildir('Bu dosya türü okunamıyor', 'PDF, JPG, PNG veya WebP seçin.', { tur: 'tehlike' });
  if (dosya.size > 14 * 1048576) return bildir('Dosya çok büyük', 'En fazla 14 MB olabilir.', { tur: 'tehlike' });
  if (!(await aiHazir('dosya')) || mesgul.dosya) return;
  mesgul.dosya = true; ciz();
  try {
    var b64 = await new Promise(function (tamam, hata) { var r = new FileReader(); r.onload = function () { tamam(r.result.split(',')[1]); }; r.onerror = function () { hata(new Error('Dosya açılamadı.')); }; r.readAsDataURL(dosya); });
    var y = await AI.sorJSON([{ inline_data: { mime_type: dosya.type, data: b64 } }, { text: 'Bu bir kan tahlili raporu. Hastanın SONUÇ sütunundaki değerleri oku; referans aralıklarını ve önceki sonuçları alma. Yalnızca JSON döndür: {"tarih":"YYYY-AA-GG veya null","degerler":{"<anahtar>":<sayı>}}. ' +
      'Raporda olmayan anahtarı yazma, tahmin etme. Rapordaki birim aşağıdakinden farklıysa değeri bu birime çevir. Ondalık ayırıcı nokta olsun.\nAnahtarlar:\n' + D.tahlilParams.map(function (p) { return p.key + ' = ' + p.label + (p.unit ? ' [' + p.unit + ']' : ''); }).join('\n') }], { onay: 'dosya' });
    var v = {}; Object.keys(y.degerler || {}).forEach(function (k) { var s = C.sayi(y.degerler[k]); if (PARAM[k] && s !== null && s >= 0) v[k] = s; });
    if (!Object.keys(v).length) throw new Error('Bu dosyada tanınan bir tahlil değeri bulunamadı.');
    var g = /^\d{4}-\d\d-\d\d$/.test(y.tarih) && y.tarih <= C.gunKey(new Date()) && !isNaN(C.keyTarih(y.tarih)) ? C.an(y.tarih, '12:00') : null;
    mesgul.dosya = false; tahlilAc({ values: v, date: g }, true);
    bildir(Object.keys(v).length + ' değer okundu', 'Henüz kaydedilmedi. Raporla karşılaştırın' + (g ? '' : ', tarihi seçin') + ' ve kaydedin.', { sure: 12000 });
  } catch (e) { mesgul.dosya = false; ciz(); bildir('Dosya okunamadı', e.message + ' Değerleri elle de girebilirsiniz.', { tur: 'tehlike', sure: 10000 }); }
}
function grafikCiz(el, l) {
  var p = PARAM[trendKey], n = l.filter(function (t) { return trendKey in t.values; }).map(function (t) { return { x: +new Date(t.date), v: t.values[trendKey] }; });
  var a = C.aralik(p, db.profile.gender), W = Math.max(260, el.clientWidth), H = 220, sol = 46, sag = 52, ust = 18, alt = 30;
  var vs = n.map(function (q) { return q.v; }).concat(a ? [a.alt, a.ust].filter(function (q) { return q !== null; }) : []);
  var mn = Math.min.apply(null, vs), mx = Math.max.apply(null, vs), pay = (mx - mn || Math.abs(mx) || 1) * .15;
  mn = Math.max(0, mn - pay); mx += pay;
  var x0 = n[0].x, x1 = n[n.length - 1].x;
  n.forEach(function (q, i) { q.px = x1 === x0 ? sol + (W - sol - sag) * i / (n.length - 1) : sol + (W - sol - sag) * (q.x - x0) / (x1 - x0); q.py = y(q.v); });
  function y(v) { return ust + (H - ust - alt) * (1 - (v - mn) / (mx - mn)); }
  function g(ms) { return tarih(ms, { month: 'short', year: '2-digit' }); }
  var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="' + esc(p.label) + ': ' + n.map(function (q) { return tarih(q.x) + ' ' + sayiYaz(q.v); }).join(', ') + '">';
  if (a) { var yu = a.ust === null ? ust : y(a.ust), ya = a.alt === null ? H - alt : y(a.alt); s += '<rect class="g-bant" x="' + sol + '" y="' + yu + '" width="' + (W - sol - sag) + '" height="' + Math.max(0, ya - yu) + '"/>'; }
  var adim = Math.pow(10, Math.floor(Math.log10((mx - mn) / 3))); adim *= (mx - mn) / adim > 12 ? 5 : (mx - mn) / adim > 6 ? 2 : 1;
  for (var t = Math.ceil(mn / adim) * adim; t <= mx; t += adim) s += '<line class="g-cizgi" x1="' + sol + '" x2="' + (W - sag) + '" y1="' + y(t) + '" y2="' + y(t) + '"/><text x="' + (sol - 8) + '" y="' + (y(t) + 4) + '" text-anchor="end">' + sayiYaz(t) + '</text>';
  s += '<polyline class="g-hat" points="' + n.map(function (q) { return q.px + ',' + q.py; }).join(' ') + '"/>' + n.map(function (q) { return '<circle class="g-nokta" cx="' + q.px + '" cy="' + q.py + '" r="4.5"/>'; }).join('');
  var son = n[n.length - 1];
  s += '<text class="g-son" x="' + (son.px + 10) + '" y="' + (son.py + 5) + '">' + sayiYaz(son.v) + '</text><text x="' + sol + '" y="' + (H - 8) + '">' + g(x0) + '</text>' + (g(x0) !== g(x1) ? '<text x="' + (W - sag) + '" y="' + (H - 8) + '" text-anchor="end">' + g(x1) + '</text>' : '') + '<line class="g-imlec" y1="' + ust + '" y2="' + (H - alt) + '" visibility="hidden"/></svg><div class="g-ipucu" hidden></div>';
  el.innerHTML = s + '<p class="soluk">' + (p.unit ? 'Birim: ' + esc(p.unit) + '. ' : '') + (a ? 'Yeşil alan normal aralık (' + esc(normalYaz(p)) + ').' : '') + '</p>';
  var svg = $('svg', el), ip = $('.g-ipucu', el), im = $('.g-imlec', el);
  svg.onpointermove = svg.onpointerdown = function (e) {
    var mxp = e.clientX - svg.getBoundingClientRect().left, q = n.reduce(function (b, c) { return Math.abs(c.px - mxp) < Math.abs(b.px - mxp) ? c : b; });
    im.setAttribute('x1', q.px); im.setAttribute('x2', q.px); im.setAttribute('visibility', 'visible');
    ip.hidden = false; ip.innerHTML = '<strong>' + sayiYaz(q.v) + ' ' + esc(p.unit) + '</strong>' + tarih(q.x);
    ip.style.left = Math.min(Math.max(q.px - ip.offsetWidth / 2, 0), W - ip.offsetWidth) + 'px'; ip.style.top = (q.py > 80 ? q.py - ip.offsetHeight - 12 : q.py + 14) + 'px';
  };
  svg.onpointerleave = function () { ip.hidden = true; im.setAttribute('visibility', 'hidden'); };
}
function tahlilIstemi() {
  var l = tahliller(), son = l[l.length - 1], once = l[l.length - 2];
  function d(t) { return D.tahlilParams.filter(function (p) { return p.key in t.values; }).map(function (p) { return p.label + ': ' + t.values[p.key] + ' ' + p.unit + (p.normal ? ' (normal ' + p.normal + ')' : ''); }).join('\n'); }
  return 'Bir diyetisyen gibi aşağıdaki kan tahlilini yorumla ve beslenme önerisi ver.\n\nPROFİL\n' + profilMetni() + '\nİlaçlar: ' + (db.meds.map(function (m) { return m.name + ' ' + m.dose; }).join(', ') || 'yok') +
    '\n\nSON TAHLİL (' + tarih(son.date) + ')\n' + d(son) + '\n\nÖNCEKİ TAHLİL' + (once ? ' (' + tarih(once.date) + ')\n' + d(once) : ': yok') +
    '\n\n### Dikkat çeken değerler, ' + (once ? '### Değişimler, ' : '') + '### Beslenme önerileri ve ### Doktorunuza sorun başlıklarıyla yaz. Alerjenleri kesinlikle önerme; ilaçlarla etkileşen besinleri belirt. Türkçe, sade Markdown kullan; tablo ve HTML kullanma. Teşhis koyma, takviye dozu verme.';
}

// ============ PROFİL ============
function cizProfil(el) {
  if (!el.firstChild) {
    el.innerHTML = baslik('Profil', 'Risk kontrolü ve tahlil aralıkları bu bilgileri kullanır.', '<button type="button" class="dugme ikincil" data-is="rapor">Doktor özeti yazdır</button>') +
      '<form class="kart" id="profil-form" novalidate><label>Ad soyad<input name="name" autocomplete="name" maxlength="80"></label>' +
      '<div class="dort"><label>Yaş<input name="age" inputmode="numeric" maxlength="3"></label><label>Boy (cm)<input name="height" inputmode="decimal" maxlength="5"></label><label>Kilo (kg)<input name="weight" inputmode="decimal" maxlength="5"></label>' +
      '<label>Kan grubu<select name="blood"><option value="">Seçin</option>' + ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', '0+', '0-'].map(function (k) { return '<option value="' + k + '">' + k.replace(/([+-])/, ' Rh$1') + '</option>'; }).join('') + '</select></label></div>' +
      '<label>Cinsiyet<select name="gender"><option value="">Seçin</option><option value="kadin">Kadın</option><option value="erkek">Erkek</option><option value="diger">Diğer</option></select></label>' +
      '<label>Alerjiler <small>Virgülle ayırın, yoksa “yok” yazın</small><input name="allergies" maxlength="300" placeholder="örn. Penisilin, fıstık"></label>' +
      '<label>Kronik hastalıklar <small>Virgülle ayırın, yoksa “yok” yazın</small><input name="diseases" maxlength="300" placeholder="örn. Diyabet, hipertansiyon"></label>' +
      '<label>Takip listenizde olmayan sürekli ilaçlar <small>Etkileşim kontrolüne katılır</small><input name="chronicMeds" maxlength="300" placeholder="örn. Coumadin, Metformin"></label>' +
      '<p class="hata" role="alert"></p><div class="dugmeler"><button class="dugme">Profili kaydet</button></div></form><div></div>';
    var f = $('form', el);
    f.addEventListener('input', function () { f.dataset.degisti = '1'; });
    f.onsubmit = function (e) {
      e.preventDefault();
      var g = f.elements, p = {}, sinir = { age: [0, 120, 'Yaş'], height: [40, 250, 'Boy'], weight: [2, 400, 'Kilo'] }, k;
      for (k in sinir) {
        var ham = g[k].value.trim(), s = C.sayi(ham);
        if (ham && (s === null || s < sinir[k][0] || s > sinir[k][1])) { $('.hata', f).textContent = sinir[k][2] + ' ' + sinir[k][0] + ' ile ' + sinir[k][1] + ' arasında bir sayı olmalı.'; g[k].focus(); return; }
        if (ham) p[k] = String(s);
      }
      ['name', 'blood', 'gender', 'diseases', 'allergies', 'chronicMeds'].forEach(function (x) { var v = g[x].value.trim(); if (v) p[x] = v; });
      $('.hata', f).textContent = ''; delete f.dataset.degisti; db.profile = p; kaydet(); ciz(); bildir('Profil kaydedildi');
    };
  }
  var fr = $('form', el), p = db.profile;
  if (!fr.dataset.degisti) ['name', 'age', 'height', 'weight', 'blood', 'gender', 'diseases', 'allergies', 'chronicMeds'].forEach(function (k) { fr.elements[k].value = p[k] || ''; });
  var b = p.height && p.weight && !(p.age && +p.age < 18) ? p.weight / Math.pow(p.height / 100, 2) : null;
  yaz(el.lastChild, b ? '<div class="kart"><h2>Vücut kitle indeksi</h2><p><strong>' + sayiYaz(Math.round(b * 10) / 10) + '</strong> · ' + (b < 18.5 ? 'Zayıf' : b < 25 ? 'Normal' : b < 30 ? 'Fazla kilolu' : 'Obez') + ' aralığında</p></div>' : '');
}
function raporYazdir() {
  var s = new Date(), p = db.profile, l = tahliller(), t = l[l.length - 1], u = C.uyum(tumIlaclar(), 30, s), r = C.risk(db.meds, p);
  function sat(a, b) { return '<tr><th>' + a + '</th><td>' + esc(b || '—') + '</td></tr>'; }
  $('#rapor').innerHTML = '<h1>Sağlık özeti</h1><p>' + tarih(s) + ' tarihinde MEDtrack ile hazırlandı. Kişinin kendi beyanıdır.</p><table>' + sat('Ad soyad', p.name) + sat('Yaş, cinsiyet', [p.age, { erkek: 'Erkek', kadin: 'Kadın', diger: 'Diğer' }[p.gender]].filter(Boolean).join(', ')) + sat('Boy, kilo', [p.height && p.height + ' cm', p.weight && p.weight + ' kg'].filter(Boolean).join(', ')) + sat('Kan grubu', p.blood) + sat('Alerjiler', p.allergies) + sat('Kronik hastalıklar', p.diseases) + sat('Diğer sürekli ilaçlar', p.chronicMeds) + '</table>' +
    '<h2>Kullandığı ilaçlar</h2>' + (db.meds.length ? '<table><tr><th>İlaç</th><th>Kullanım</th><th>Başlangıç</th><th>Son 30 gün</th></tr>' + db.meds.map(function (m) { var k = C.uyum([m], 30, s); return '<tr><td>' + esc(m.name + ' ' + m.dose) + (m.type ? '<br>' + esc(m.type) : '') + '</td><td>' + esc(siklik(m)) + (m.notes ? '<br>' + esc(m.notes) : '') + '</td><td>' + tarih(C.keyTarih(m.startDate)) + '</td><td>' + (k.yuzde === null ? '—' : k.alinan + ' / ' + k.beklenen + ' doz') + '</td></tr>'; }).join('') + '</table>' : '<p>Kayıtlı ilaç yok.</p>') +
    (u.yuzde !== null ? '<p>Son 30 günde planlanan ' + u.beklenen + ' dozun ' + u.alinan + ' tanesi alındı (%' + u.yuzde + ').</p>' : '') +
    (r.etkilesimler.length ? '<h2>Sorulması önerilen birlikte kullanımlar</h2><ul>' + r.etkilesimler.map(function (e) { return '<li>' + esc(e.a) + ' + ' + esc(e.b) + ': ' + e.msg + '</li>'; }).join('') + '</ul>' : '') +
    (db.symptomNotes.length ? '<h2>Belirti notları</h2><ul>' + db.symptomNotes.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 20).map(function (n) { return '<li>' + tarih(n.date) + ' ' + saat(n.date) + (n.med ? ', ' + esc(n.med) : '') + ': ' + esc(n.note) + '</li>'; }).join('') + '</ul>' : '') +
    (t ? '<h2>Son kan tahlili, ' + tarih(t.date) + '</h2><table><tr><th>Değer</th><th>Sonuç</th><th>Genel aralık</th></tr>' + D.tahlilParams.filter(function (q) { return q.key in t.values; }).map(function (q) { var d = C.tahlilDurum(q, t.values[q.key], p.gender); return '<tr><td>' + esc(q.label) + '</td><td>' + sayiYaz(t.values[q.key]) + ' ' + esc(q.unit) + (d === 'dusuk' ? ' (düşük)' : d === 'yuksek' ? ' (yüksek)' : '') + '</td><td>' + esc(normalYaz(q)) + '</td></tr>'; }).join('') + '</table>' : '');
  window.print();
}

// ============ AYARLAR ============
function bildirimAcik() { try { return 'Notification' in window && Notification.permission === 'granted' && localStorage.getItem('medtrack_bildirim') === '1'; } catch (e) { return false; } }
function cizAyarlar(el) {
  var tema = document.documentElement.getAttribute('data-theme') || 'auto', acik = bildirimAcik(), bag = !!AI.anahtar();
  yaz(el, baslik('Ayarlar') +
    '<div class="kart"><h2>Hatırlatmalar</h2><p>Saati gelen dozlar, MEDtrack açıkken ekranda gösterilir. İsterseniz cihaz bildirimi de alırsınız.</p>' +
    (!('Notification' in window) ? '<p class="uyari">Bu tarayıcı cihaz bildirimini desteklemiyor. iPhone’da önce MEDtrack’i ana ekrana ekleyin.</p>' : Notification.permission === 'denied' ? '<p class="uyari">Bildirimler tarayıcı ayarlarından engellenmiş. Açmak için site izinlerini değiştirin.</p>'
      : '<button type="button" class="dugme ' + (acik ? 'ikincil' : '') + '" data-is="bildirim" data-k="bildirim">' + (acik ? 'Cihaz bildirimlerini kapat' : 'Cihaz bildirimlerini aç') + '</button>') +
    '<p>Sayfa kapalıyken de hatırlatma için ilaç saatlerini telefonunuzun takvimine ekleyin. İlaç programınız değişirse eski kayıtları silip dosyayı yeniden ekleyin.</p><button type="button" class="dugme ikincil" data-is="takvim"' + (db.meds.some(function (m) { return !m.flexible; }) ? '' : ' disabled') + '>Takvim dosyası indir (.ics)</button></div>' +
    '<div class="kart"><h2>Yapay zekâ <span class="rozet ' + (bag ? 'iyi' : '') + '">' + (bag ? 'Bağlı' : 'Bağlı değil') + '</span></h2><p>Risk yorumu, beslenme önerisi ve tahlil raporu okuma Google Gemini ile çalışır. Ücretsiz anahtarı <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">aistudio.google.com/apikey</a> adresinden alabilirsiniz.</p>' +
    '<form id="anahtar-form"><label>Gemini API anahtarı<input type="password" name="anahtar" autocomplete="off" spellcheck="false" placeholder="' + (bag ? 'Kayıtlı. Değiştirmek için yenisini yapıştırın' : 'Anahtarı yapıştırın') + '"></label><div class="dugmeler">' + (bag ? '<button type="button" class="dugme ikincil" data-is="ai-kes">Anahtarı sil, onayı geri al</button>' : '') + '<button class="dugme">Anahtarı kaydet</button></div></form>' +
    '<p class="soluk">Anahtar yalnızca bu tarayıcıda saklanır. Ortak bilgisayarda kullanmayın.</p></div>' +
    '<div class="kart"><h2>Görünüm</h2><div class="sekmeler" role="group" aria-label="Tema">' + [['auto', 'Cihaza uy'], ['light', 'Açık'], ['dark', 'Koyu']].map(function (t) { return '<button type="button" data-is="tema" data-t="' + t[0] + '" data-k="t-' + t[0] + '" aria-pressed="' + (tema === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div></div>' +
    '<div class="kart"><h2>Verileriniz</h2><p>Kayıtlarınız yalnızca bu tarayıcıda durur; tarayıcı verileri silinirse kaybolur. Ara sıra yedek alın, telefon değiştirirken bu dosyayı kullanın.</p><div class="dugmeler sol"><button type="button" class="dugme" data-is="yedek-al">Yedek indir</button><button type="button" class="dugme ikincil" data-is="yedek-yukle">Yedekten geri yükle</button></div><p class="soluk">Yedek dosyası sağlık bilgilerinizi şifresiz içerir, API anahtarınızı içermez.</p><button type="button" class="metin-dugme kirmizi" data-is="hepsini-sil">Tüm verilerimi sil</button></div>');
  var f = $('#anahtar-form'); f.onsubmit = async function (e) {
    e.preventDefault();
    var v = f.elements.anahtar.value.trim();
    if (!v) { f.elements.anahtar.focus(); return; }
    try { AI.anahtarKaydet(v); } catch (x) { bildir('Anahtar kaydedilemedi', 'Tarayıcı veri saklamaya izin vermiyor.', { tur: 'tehlike' }); return; }
    ciz(); var t = await onayIste('genel');
    bildir('Anahtar kaydedildi', t ? 'Yapay zekâ özelliklerini kullanabilirsiniz.' : 'Onay vermediniz; bilgi gönderilmeyecek. Kullanmak istediğinizde yeniden sorulur.');
  };
}
function indir(ad, icerik, tur) {
  var a = document.createElement('a'), u = URL.createObjectURL(new Blob([icerik], { type: tur }));
  a.href = u; a.download = ad; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 5000);
}
async function yedekYukle(dosya) {
  var h;
  try { h = JSON.parse(await dosya.text()); h = h.medtrack || h; if (!h || !Array.isArray(h.meds)) throw 0; } catch (e) { bildir('Yedek açılamadı', 'Bu dosya bir MEDtrack yedeği değil.', { tur: 'tehlike' }); return; }
  var y = C.duzelt(h);
  if (await sor('Yedek geri yüklensin mi?', '<p>Yedekte ' + (y.meds.length + y.pastMeds.length) + ' ilaç, ' + y.tahliller.length + ' tahlil ve ' + y.symptomNotes.length + ' belirti notu var. Bu tarayıcıdaki mevcut kayıtların yerine geçer.</p>', 'Geri yükle')) {
    geriAlinabilir('Yedek geri yüklendi', '', function () { db = y; delete ($('#profil-form') || { dataset: {} }).dataset.degisti; bitenleriTasi(); });
  }
}

// ============ HATIRLATMA VE ZAMANLAYICI ============
function sistemBildirimi(baslik, metin, etiket) {
  if (!bildirimAcik()) return;
  var o = { body: metin, tag: etiket, icon: 'icons/icon-192.png', lang: 'tr' };
  // Android'de new Notification() çalışmaz; service worker üzerinden gösterilir
  var sw = 'serviceWorker' in navigator ? navigator.serviceWorker.getRegistration() : Promise.resolve(null);
  sw.then(function (r) { if (r) return r.showNotification(baslik, o); new Notification(baslik, o); }).catch(function (e) { console.warn('Bildirim gösterilemedi:', e.message); });
}
var HATIR = 'medtrack_hatirlatildi';
function hatirlat(simdi) {
  var bugun = C.gunKey(simdi), k = { gun: bugun, l: [] };
  try { var o = JSON.parse(localStorage.getItem(HATIR)); if (o && o.gun === bugun && Array.isArray(o.l)) k = o; } catch (e) {}
  var yeni = false;
  C.gunDozlari(db.meds, bugun, simdi).forEach(function (d) {
    var id = d.med.id + '|' + bugun + '|' + d.i, anahtar = id + '|' + d.time;
    // Uyuyan sekme veya bilgisayar için bir saatlik pencere
    if (d.durum !== 'gecikti' || simdi - d.an > 3600000 || k.l.indexOf(anahtar) >= 0) return;
    k.l.push(anahtar); yeni = true;
    var m = [d.med.dose, d.med.notes].filter(Boolean).join(' · ');
    bildir(d.time + ' ' + d.med.name, m, { tur: 'hatirlat', sure: 0, dugme: 'Aldım', is: function () { dozIsaretle(d.med.id, bugun, d.i, true); } }).dataset.doz = id;
    sistemBildirimi('İlaç zamanı: ' + d.med.name, d.time + (m ? ' · ' + m : ''), anahtar);
  });
  if (yeni) try { localStorage.setItem(HATIR, JSON.stringify(k)); } catch (e) {}
}
function bitenleriTasi() {
  var bugun = C.gunKey(new Date()), biten = db.meds.filter(function (m) { return m.endDate && m.endDate < bugun; });
  if (!biten.length) return;
  biten.forEach(function (m) { m.endedAt = new Date(C.an(C.gunEkle(m.endDate, 1), '00:00') - 1).toISOString(); db.pastMeds.push(m); });
  db.meds = db.meds.filter(function (m) { return biten.indexOf(m) < 0; });
  kaydet();
}
function tik() {
  var simdi = new Date(), degisti = izlemeleriTemizle();
  db.watchers.forEach(function (w) {
    w.checks.forEach(function (c) {
      if (c.shown || simdi - w.startedAt < c.minutesAfter * 60000) return;
      c.shown = degisti = true; sistemBildirimi(w.medName + ' sonrası nasılsınız?', c.message, 'k' + w.medId);
    });
  });
  if (degisti) kaydet();
  bitenleriTasi(); hatirlat(simdi);
  if (sayfa() === 'bugun' || sayfa() === 'ilaclar') ciz();
}

// ============ OLAYLAR ============
var IS = {
  'ilac-ekle': function () { ilacFormu(); },
  'ilac-duzenle': function (v) { ilacFormu(ilacBul(v.id)); },
  'ilac-tekrar': function (v) { ilacFormu(ilacBul(v.id), true); },
  'ilac-sekme': function (v) { ilacSekme = v.s; ciz(); },
  'ilac-bitir': function (v) { var m = ilacBul(v.id); geriAlinabilir(m.name + ' bitenlere taşındı', '', function () { m.endedAt = new Date().toISOString(); db.meds = db.meds.filter(function (x) { return x !== m; }); db.pastMeds.push(m); db.watchers = db.watchers.filter(function (w) { return w.medId !== m.id; }); }); },
  'ilac-sil': function (v) { var m = ilacBul(v.id); geriAlinabilir(m.name + ' kaydı silindi', '', function () { db.pastMeds = db.pastMeds.filter(function (x) { return x !== m; }); }); },
  'gecmis-sil': async function () { if (await sor('Biten ilaçlar silinsin mi?', '<p>' + db.pastMeds.length + ' ilacın kullanım geçmişi silinir.</p>', 'Tümünü sil')) geriAlinabilir('Biten ilaçlar silindi', '', function () { db.pastMeds = []; }); },
  'doz': function (v) { dozIsaretle(v.id, v.gun, +v.i); },
  'hafta': function (v) { hafta = +v.n; ciz(); },
  'tum-notlar': function () { mesgul.tumNotlar = true; ciz(); },
  'belirti-ekle': function () { belirtiPenceresi(); },
  'belirti-yok': function (v) { kontrolYanitla(v.id); },
  'belirti-var': function (v) { var x = kontrolYanitla(v.id); if (x) belirtiPenceresi(x.w.medName, Math.round((Date.now() - x.w.startedAt) / 60000)); },
  'belirti-sil': function (v) { geriAlinabilir('Not silindi', '', function () { db.symptomNotes = db.symptomNotes.filter(function (n) { return String(n.id) !== v.id; }); }); },
  'izleme-dur': function (v) { geriAlinabilir('İzleme durduruldu', '', function () { db.watchers = db.watchers.filter(function (w) { return String(w.medId) !== v.id; }); }); },
  'ai-risk': function () { if (!db.meds.length) return bildir('Önce ilaç ekleyin', 'Değerlendirme takip listenizdeki ilaçlar için yapılır.'); aiCalistir('risk', riskIstemi); },
  'ai-tahlil': function () { aiCalistir('tahlil', tahlilIstemi); },
  'dosya-sec': function () { if (!mesgul.dosya) $('#tahlil-dosya').click(); },
  'tahlil-elle': function () { tahlilAc(null, true); },
  'tahlil-kapat': function () { tahlilAc(null, false); },
  'tahlil-duzenle': function (v) { tahlilAc(db.tahliller.find(function (t) { return String(t.id) === v.id; }), true); },
  'tahlil-sil': function (v) { geriAlinabilir('Tahlil silindi', '', function () { db.tahliller = db.tahliller.filter(function (t) { return String(t.id) !== v.id; }); }); },
  'rapor': raporYazdir,
  'tema': function (v) { try { if (v.t === 'auto') localStorage.removeItem('medtrack_tema'); else localStorage.setItem('medtrack_tema', v.t); } catch (e) {} if (v.t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', v.t); ciz(); },
  'bildirim': async function () {
    if (bildirimAcik()) localStorage.setItem('medtrack_bildirim', '0');
    else if (await Notification.requestPermission() === 'granted') { localStorage.setItem('medtrack_bildirim', '1'); sistemBildirimi('Bildirimler açık', 'İlaç saatlerinde böyle görünecek.', 'deneme'); }
    ciz();
  },
  'takvim': function () { indir('medtrack-ilac-saatleri.ics', C.ics(db.meds, new Date()), 'text/calendar;charset=utf-8'); },
  'ai-kes': function () { AI.kes(); ciz(); bildir('Yapay zekâ bağlantısı kesildi', 'Anahtar ve onaylar silindi. Google’a artık bilgi gönderilmez.'); },
  'yedek-al': function () { indir('medtrack-yedek-' + C.gunKey(new Date()) + '.json', JSON.stringify({ medtrack: db }, null, 1), 'application/json'); },
  'yedek-yukle': function () { $('#yedek-dosya').click(); },
  'hepsini-sil': async function () {
    if (!(await sor('Tüm verileriniz silinsin mi?', '<p>İlaçlar, tahliller, notlar, profil, API anahtarı ve onaylar bu tarayıcıdan kalıcı olarak silinir. Bu işlem geri alınamaz.</p>', 'Hepsini sil'))) return;
    Object.keys(localStorage).filter(function (k) { return k.indexOf('medtrack_') === 0; }).forEach(function (k) { localStorage.removeItem(k); });
    location.hash = 'bugun'; location.reload();
  }
};
document.addEventListener('click', function (e) {
  var b = e.target.closest('[data-is]');
  if (b && !b.disabled && b.getAttribute('aria-disabled') !== 'true') IS[b.dataset.is](b.dataset);
});
document.addEventListener('change', function (e) {
  if (e.target.dataset.degis === 'trend') { trendKey = e.target.value; ciz(); }
  if (e.target.id === 'tahlil-dosya') { dosyaOku(e.target.files[0]); e.target.value = ''; }
  if (e.target.id === 'yedek-dosya' && e.target.files[0]) { yedekYukle(e.target.files[0]); e.target.value = ''; }
});
['dragover', 'dragleave', 'drop'].forEach(function (t) {
  document.addEventListener(t, function (e) {
    if (!e.dataTransfer || Array.from(e.dataTransfer.types).indexOf('Files') < 0) return;
    e.preventDefault(); // yanlış yere bırakılan dosya sayfanın yerine açılmasın
    var k = e.target.closest && e.target.closest('[data-birak]'); $$('.surukle').forEach(function (x) { x.classList.remove('surukle'); });
    if (k && t === 'dragover') k.classList.add('surukle');
    if (k && t === 'drop') dosyaOku(e.dataTransfer.files[0]);
  });
});
window.addEventListener('hashchange', function () { if (location.hash !== '#icerik') sayfaAc(true); });
$('.atla').addEventListener('click', function (e) { e.preventDefault(); $('#icerik').focus(); });
window.addEventListener('storage', function (e) { if (e.key === DB) { yukle(); ciz(); } }); // başka sekmede değişti
document.addEventListener('visibilitychange', function () { if (!document.hidden) tik(); });
var gecikme; window.addEventListener('resize', function () { clearTimeout(gecikme); gecikme = setTimeout(function () { if ($('#grafik') && sayfa() === 'tahlil') grafikCiz($('#grafik'), tahliller()); }, 150); });

// ============ BAŞLANGIÇ ============
yukle();
try { Object.keys(localStorage).filter(function (k) { return k.indexOf('reminded_') === 0 || k === 'medtrack_day'; }).forEach(function (k) { localStorage.removeItem(k); }); } catch (e) {}
sayfaAc(false); tik(); setInterval(tik, 20000);
if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').catch(function (e) { console.warn('Çevrimdışı kullanım açılamadı:', e.message); });
if (navigator.storage && navigator.storage.persist && tumIlaclar().length) navigator.storage.persist().catch(function () {});
})();
