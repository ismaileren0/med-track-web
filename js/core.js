/* Arayüzden bağımsız mantık: tarih, doz programı, veri göçü, risk kuralları, tahlil aralıkları, takvim çıktısı. */
(function (kok) {
'use strict';
var D = (typeof module !== 'undefined' && module.exports) ? require('./data.js') : kok.MTData;
var C = {};

// ---------- Tarih ----------
// Gün anahtarı her zaman YEREL tarihtir. toISOString() UTC verdiği için Türkiye'de bir gün kayar; burada kullanılmaz.
function iki(n) { return String(n).padStart(2, '0'); }
C.gunKey = function (d) { return d.getFullYear() + '-' + iki(d.getMonth() + 1) + '-' + iki(d.getDate()); };
C.keyTarih = function (k) { var p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); };
C.gunEkle = function (k, n) { var d = C.keyTarih(k); d.setDate(d.getDate() + n); return C.gunKey(d); };
C.haftaBasi = function (k) { return C.gunEkle(k, -((C.keyTarih(k).getDay() + 6) % 7)); };
C.an = function (k, saat) { var d = C.keyTarih(k), p = saat.split(':'); d.setHours(+p[0], +p[1], 0, 0); return d; };

// ---------- Metin ----------
C.kucuk = function (s) { return String(s || '').toLocaleLowerCase('tr'); };
C.sade = function (s) {
  return C.kucuk(s).replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
};
function gecer(metin, kelime) {
  var i = metin.indexOf(kelime);
  while (i >= 0) {
    if (i === 0 || !/[a-z0-9]/.test(metin[i - 1])) return true;
    i = metin.indexOf(kelime, i + 1);
  }
  return false;
}
C.sayi = function (v) {
  var s = String(v === null || v === undefined ? '' : v).trim().replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(s) ? parseFloat(s) : null;
};

// ---------- Veri göçü ve doğrulama ----------
var SAAT = /^([01]\d|2[0-3]):[0-5]\d$/, GUN = /^\d{4}-\d\d-\d\d$/;
function yazi(v, n) { return typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, n || 200) : ''; }
function dizi(v) { return Array.isArray(v) ? v.filter(function (x) { return x && typeof x === 'object'; }) : []; }
function zaman(v) { var t = typeof v === 'string' ? Date.parse(v) : NaN; return isNaN(t) ? null : new Date(t).toISOString(); }
function gunler(v) {
  var g = Array.isArray(v) ? v.filter(function (x, i, a) { return x >= 0 && x <= 6 && x === Math.floor(x) && a.indexOf(x) === i; }) : [];
  return g.length && g.length < 7 ? g.sort() : null;
}
var sayac = 0;
C.yeniId = function () { return Date.now() * 100 + (sayac++ % 100); };

function ilacDuzelt(m, gecmis) {
  var saatler = (Array.isArray(m.times) && m.times.length ? m.times : [m.time]).filter(function (t) { return SAAT.test(t); });
  if (!saatler.length) saatler = ['08:00'];
  var y = {
    id: typeof m.id === 'number' && isFinite(m.id) ? m.id : C.yeniId(),
    name: yazi(m.name, 80) || 'Adsız ilaç',
    type: m.type === 'default' ? '' : yazi(m.type, 80),
    dose: yazi(m.dose, 40),
    times: saatler.slice(0, 8),
    weekdays: gunler(m.weekdays),
    // Eski sürümdeki "haftada 3–4 kez": gün bilgisi yok, bu yüzden "kaçırıldı" sayılmaz.
    flexible: m.flexible === true || (typeof m.freq === 'number' && m.freq < 1 && !m.weekdays),
    startDate: GUN.test(m.startDate) ? m.startDate : null,
    endDate: !m.forever && GUN.test(m.endDate) ? m.endDate : null,
    notes: yazi(m.notes, 300),
    addedAt: zaman(m.addedAt) || new Date().toISOString(),
    endedAt: gecmis ? (zaman(m.endedAt) || new Date().toISOString()) : null,
    stock: typeof m.stock === 'number' && isFinite(m.stock) ? m.stock : null,
    renk: m.renk >= 0 && m.renk <= 5 && m.renk === Math.floor(m.renk) ? m.renk : null,
    perDose: m.perDose > 0 ? Number(m.perDose) : 1,
    watch: m.watch !== false,
    takenDates: {},
    revisions: dizi(m.revisions).filter(function (r) { return GUN.test(r.until) && Array.isArray(r.times); }).map(function (r) {
      return { until: r.until, times: r.times.filter(function (t) { return SAAT.test(t); }), weekdays: gunler(r.weekdays), flexible: r.flexible === true };
    }),
    sideFx: m.sideFx && typeof m.sideFx === 'object' && Array.isArray(m.sideFx.checks) ? m.sideFx : null
  };
  if (!y.startDate) y.startDate = C.gunKey(new Date(y.addedAt));
  Object.keys(m.takenDates || {}).forEach(function (k) {
    if (!GUN.test(k)) return;
    var v = m.takenDates[k];
    if (v === true) v = saatler.map(function () { return true; });
    if (Array.isArray(v)) y.takenDates[k] = v.map(function (x) { return x === true ? true : (zaman(x) || false); });
  });
  y.baseCount = typeof m.baseCount === 'number' ? m.baseCount : Math.max(0, (Number(m.takenCount) || 0) - alinan(y));
  return y;
}
function alinan(m) {
  return Object.keys(m.takenDates).reduce(function (n, k) { return n + m.takenDates[k].filter(Boolean).length; }, 0);
}
C.toplamAlim = function (m) { return (m.baseCount || 0) + alinan(m); };

C.bosDB = function () { return { surum: 2, meds: [], pastMeds: [], tahliller: [], watchers: [], symptomNotes: [], profile: {}, ai: {} }; };
C.duzelt = function (h) {
  var db = C.bosDB();
  if (!h || typeof h !== 'object') return db;
  db.meds = dizi(h.meds).map(function (m) { return ilacDuzelt(m, false); });
  db.pastMeds = dizi(h.pastMeds).map(function (m) { return ilacDuzelt(m, true); });
  // Aynı kimlik iki kayıtta varsa düğmeler yanlış ilaca gider
  var gorulen = {};
  db.meds.concat(db.pastMeds).forEach(function (m) { if (gorulen[m.id]) m.id = C.yeniId(); gorulen[m.id] = true; });
  db.meds.concat(db.pastMeds).forEach(function (m, i) { if (m.renk === null) m.renk = i % 6; });
  db.tahliller = dizi(h.tahliller).map(function (t) {
    var v = {};
    D.tahlilParams.forEach(function (p) { var s = t.values && C.sayi(t.values[p.key]); if (typeof s === 'number') v[p.key] = s; });
    return { id: typeof t.id === 'number' ? t.id : C.yeniId(), date: zaman(t.date) || new Date().toISOString(), values: v };
  }).filter(function (t) { return Object.keys(t.values).length; });
  db.watchers = dizi(h.watchers).filter(function (w) { return typeof w.startedAt === 'number'; }).map(function (w) {
    return {
      medId: w.medId, medName: yazi(w.medName, 80), doseKey: yazi(w.doseKey, 40), summary: yazi(w.summary, 600), startedAt: w.startedAt,
      checks: C.kontroller(w.checks).map(function (c, i) {
        var e = dizi(w.checks)[i] || {};
        c.shown = !!e.shown; c.answered = e.answered === undefined ? !!e.shown : !!e.answered;
        return c;
      })
    };
  });
  db.symptomNotes = dizi(h.symptomNotes).map(function (n) {
    return { id: typeof n.id === 'number' ? n.id : C.yeniId(), date: zaman(n.date) || new Date().toISOString(), med: yazi(n.med, 80), minute: Number(n.minute) || null, note: yazi(n.note, 2000) };
  });
  var p = h.profile && typeof h.profile === 'object' ? h.profile : {};
  ['name', 'age', 'height', 'weight', 'blood', 'gender', 'diseases', 'allergies', 'chronicMeds'].forEach(function (k) { if (p[k]) db.profile[k] = yazi(p[k], 300); });
  ['risk', 'tahlil'].forEach(function (k) {
    var a = h.ai && h.ai[k];
    if (a && typeof a.text === 'string') db.ai[k] = { text: a.text.slice(0, 20000), date: zaman(a.date) || new Date().toISOString() };
  });
  return db;
};
C.kontroller = function (l) {
  return dizi(l).slice(0, 6).map(function (c) {
    return {
      minutesAfter: Math.max(1, Math.min(10080, Math.round(Number(c.minutesAfter)) || 60)),
      severity: ['info', 'warn', 'danger'].indexOf(c.severity) >= 0 ? c.severity : 'info',
      message: yazi(c.message, 400), shown: false, answered: false
    };
  });
};

// ---------- Doz programı ----------
C.program = function (m, key) {
  var r = (m.revisions || []).filter(function (x) { return key <= x.until; }).sort(function (a, b) { return a.until < b.until ? -1 : 1; })[0];
  return r || m;
};
C.gunVar = function (m, key) {
  if (key < m.startDate || (m.endDate && key > m.endDate)) return false;
  if (m.endedAt && key > C.gunKey(new Date(m.endedAt))) return false;
  var p = C.program(m, key);
  return !p.weekdays || p.weekdays.indexOf(C.keyTarih(key).getDay()) >= 0;
};
/* durum: alindi | gecikti (bugün, saati geçti) | bekliyor | kacti (geçmiş gün) | serbest (sayılmaz) */
C.dozlar = function (m, key, simdi) {
  if (!C.gunVar(m, key)) return [];
  var p = C.program(m, key), bugun = C.gunKey(simdi), kayit = m.takenDates[key] || [];
  return p.times.map(function (t, i) {
    var an = C.an(key, t), durum;
    if (kayit[i]) durum = 'alindi';
    else if (p.flexible || an < new Date(m.addedAt)) durum = an > simdi && !p.flexible ? 'bekliyor' : 'serbest';
    else if (m.endedAt && an > new Date(m.endedAt)) return null;
    else if (key < bugun) durum = 'kacti';
    else durum = an <= simdi ? 'gecikti' : 'bekliyor';
    return { med: m, key: key, i: i, time: t, an: an, durum: durum, alindi: typeof kayit[i] === 'string' ? kayit[i] : null };
  }).filter(Boolean);
};
C.gunDozlari = function (meds, key, simdi) {
  return meds.reduce(function (l, m) { return l.concat(C.dozlar(m, key, simdi)); }, [])
    .sort(function (a, b) { return a.time.localeCompare(b.time) || a.med.name.localeCompare(b.med.name, 'tr'); });
};
C.isaretle = function (m, key, i, alindi, simdi) {
  var n = C.program(m, key).times.length, l = (m.takenDates[key] || []).slice();
  while (l.length < n) l.push(false);
  if (!!l[i] === alindi) return false;
  // Geçmiş gün için saat bilinmez; yalnızca "alındı" yazılır
  l[i] = alindi ? (key === C.gunKey(simdi) ? simdi.toISOString() : true) : false;
  if (l.some(Boolean)) m.takenDates[key] = l; else delete m.takenDates[key];
  if (m.stock !== null) m.stock = Math.round((m.stock + (alindi ? -m.perDose : m.perDose)) * 100) / 100;
  return true;
};
/* Program değişince geçmiş günler eski programla değerlendirilmeye devam eder. */
C.programDegistir = function (m, yeni, simdi) {
  var ayni = JSON.stringify([m.times, m.weekdays, m.flexible]) === JSON.stringify([yeni.times, yeni.weekdays, false]);
  if (!ayni) {
    var bugun = C.gunKey(simdi), dun = C.gunEkle(bugun, -1), eski = m.takenDates[bugun];
    if (m.startDate <= dun) {
      m.revisions = (m.revisions || []).filter(function (r) { return r.until !== dun; });
      m.revisions.push({ until: dun, times: m.times, weekdays: m.weekdays, flexible: m.flexible });
    }
    if (eski) {
      // Bugün alınmış doz: aynı saat varsa ona, yoksa aynı sıradakine taşınır
      var l = yeni.times.map(function () { return false; });
      eski.forEach(function (v, i) {
        if (!v) return;
        var j = yeni.times.indexOf(m.times[i]);
        if (j < 0 || l[j]) j = l.findIndex(function (x, k) { return !x && k >= Math.min(i, l.length - 1); });
        if (j < 0) j = l.indexOf(false);
        if (j >= 0) l[j] = v;
      });
      m.takenDates[bugun] = l;
    }
    m.times = yeni.times; m.weekdays = yeni.weekdays; m.flexible = false;
  }
};
/* Son n günde beklenen dozların kaçı alındı. Saati henüz gelmemiş ve "serbest" dozlar sayılmaz. */
C.uyum = function (meds, n, simdi) {
  var bugun = C.gunKey(simdi), a = 0, b = 0;
  for (var g = 0; g < n; g++) C.gunDozlari(meds, C.gunEkle(bugun, -g), simdi).forEach(function (d) {
    if (d.durum === 'alindi') { a++; b++; } else if (d.durum === 'kacti' || d.durum === 'gecikti') b++;
  });
  return { alinan: a, beklenen: b, yuzde: b ? Math.round(a / b * 100) : null };
};
C.stokGun = function (m, simdi) {
  if (m.stock === null) return null;
  if (m.stock < m.perDose) return 0;
  var doz = Math.floor(m.stock / m.perDose), key = C.gunKey(simdi);
  for (var g = 0; g < 366; g++, key = C.gunEkle(key, 1)) {
    if (m.endDate && key > m.endDate) return null; // kutu tedavi bitene kadar yetiyor
    doz -= C.dozlar(m, key, simdi).filter(function (d) { return d.durum !== 'alindi'; }).length;
    if (doz < 0) return g;
  }
  return 366;
};

// ---------- Risk kuralları ----------
C.sinifBul = function (ad) {
  var s = C.sade(ad);
  return Object.keys(D.siniflar).filter(function (k) { return D.siniflar[k].ara.some(function (a) { return gecer(s, a); }); });
};
function listele(s) {
  return String(s || '').split(/[,;\n\/]+/).map(function (x) { return x.trim(); })
    .filter(function (x) { return x && ['yok', 'hayir', 'bilinmiyor', '-', 'yoktur'].indexOf(C.sade(x)) < 0; });
}
C.listele = listele;
C.risk = function (meds, prof) {
  var alerji = listele(prof.allergies).map(C.sade), hasta = C.sade(prof.diseases), yas = parseInt(prof.age, 10) || null;
  var hepsi = meds.map(function (m) { return { id: m.id, ad: m.name, dose: m.dose, metin: m.name + ' ' + m.type, sinif: C.sinifBul(m.name + ' ' + m.type) }; });
  listele(prof.chronicMeds).forEach(function (ad) {
    var s = C.sade(ad);
    // "Coumadin 5 mg" ile listedeki "Coumadin" aynı ilaçtır; iki kez sayılmaz
    if (hepsi.some(function (x) { return s.indexOf(C.sade(x.ad)) === 0 || C.sade(x.ad).indexOf(s) === 0; })) return;
    hepsi.push({ id: null, ad: ad, dose: '', metin: ad, sinif: C.sinifBul(ad) });
  });
  function v(x) { return x.some(function (k) { return hasta.indexOf(k) >= 0; }); }
  function al(x) { return alerji.some(function (a) { return x.some(function (k) { return a.indexOf(k) >= 0; }); }); }
  hepsi.forEach(function (i) {
    var u = i.uyarilar = [], s = function (k) { return i.sinif.indexOf(k) >= 0; }, e = function (n, t) { u.push({ seviye: n, msg: t }); };
    var ad = C.sade(i.metin);
    var penAl = al(['penisilin', 'amoksisilin', 'ampisilin', 'augmentin']);
    if (s('penisilin') && penAl) e(3, 'Penisilin alerjiniz kayıtlı ve bu ilaç penisilin grubundan. Almadan önce doktorunuzu arayın.');
    else if (s('sefalosporin') && penAl) e(2, 'Penisilin alerjisi olanlarda bu gruba da tepki görülebilir. Doktorunuza alerjinizi hatırlatın.');
    else if ((s('nsaid') || s('aspirin')) && al(['aspirin', 'nsaid', 'agri kesici', 'ibuprofen', 'naproksen', 'diklofenak'])) e(3, 'Aspirin veya ağrı kesici alerjiniz kayıtlı. Bu ilaç aynı ya da yakın gruptan.');
    else if (s('sulfonamid') && al(['sulf', 'bactrim', 'trimetoprim'])) e(3, 'Sülfonamid alerjiniz kayıtlı ve bu ilaç o gruptan.');
    else if (alerji.some(function (a) { return a.length > 3 && gecer(ad, a); })) e(3, 'Bu ilacın adı alerji listenizde geçiyor.');
    if (s('nsaid') || s('aspirin')) {
      if (v(['mide', 'ulser', 'gastrit', 'reflu'])) e(2, 'Mide rahatsızlığını artırabilir, kanama riski vardır.');
      if (yas && yas < 18 && s('aspirin')) e(3, '18 yaş altında aspirin yalnızca doktor önerisiyle kullanılır (Reye sendromu).');
    }
    if (s('nsaid')) {
      if (v(['bobrek'])) e(3, 'Böbrek hastalığında ağrı kesiciler böbreğe zarar verebilir.');
      if (v(['kalp yetmez', 'kalp yetersiz'])) e(3, 'Kalp yetmezliğini kötüleştirebilir.');
      if (v(['hipertansiyon', 'tansiyon'])) e(2, 'Tansiyonu yükseltebilir.');
      if (yas >= 65) e(2, '65 yaş üstünde mide kanaması ve böbrek yan etkisi daha sık görülür.');
    }
    if (s('metformin') && v(['bobrek'])) e(2, 'Böbrek işlevine göre doz ayarı gerekebilir.');
    if (s('rasblokeri') && v(['bobrek'])) e(1, 'Böbrek işlevi ve potasyum düzenli izlenmelidir.');
    if (s('parasetamol') && v(['karaciger', 'siroz', 'hepatit'])) e(3, 'Karaciğer hastalığında güvenli doz daha düşüktür.');
  });
  var cift = [];
  for (var x = 0; x < hepsi.length; x++) for (var y = x + 1; y < hepsi.length; y++) D.etkilesimler.forEach(function (k) {
    var p = hepsi[x].sinif, q = hepsi[y].sinif;
    // Aynı ilacın farklı dozları "iki ayrı ağrı kesici" değildir
    if (k.a === k.b && C.sade(hepsi[x].ad) === C.sade(hepsi[y].ad)) return;
    if ((p.indexOf(k.a) >= 0 && q.indexOf(k.b) >= 0) || (p.indexOf(k.b) >= 0 && q.indexOf(k.a) >= 0))
      cift.push({ a: hepsi[x].ad, b: hepsi[y].ad, seviye: k.seviye, msg: k.msg });
  });
  cift.sort(function (a, b) { return b.seviye - a.seviye; });
  hepsi.forEach(function (i) { i.seviye = i.uyarilar.reduce(function (n, u) { return Math.max(n, u.seviye); }, 0); });
  return { ilaclar: hepsi, etkilesimler: cift };
};

// ---------- Tahlil ----------
C.aralik = function (p, cinsiyet) {
  var n = (p.normal || '').replace(/\s*–\s*/g, '–'), m = n;
  if (/[EK]:/.test(n)) {
    var h = cinsiyet === 'erkek' ? 'E' : cinsiyet === 'kadin' ? 'K' : null;
    if (!h) return null;
    var g = n.match(new RegExp(h + ':(\\S+)'));
    m = g ? g[1] : '';
  }
  var r = m.match(/^([\d.]+)–([\d.]+)$/);
  if (r) return { alt: +r[1], ust: +r[2] };
  r = m.match(/^([<>])([\d.]+)$/);
  return r ? (r[1] === '<' ? { alt: null, ust: +r[2] } : { alt: +r[2], ust: null }) : null;
};
C.tahlilDurum = function (p, deger, cinsiyet) {
  var a = C.aralik(p, cinsiyet);
  if (!a) return null;
  if (a.alt !== null && deger < a.alt) return 'dusuk';
  if (a.ust !== null && deger > a.ust) return 'yuksek';
  return 'normal';
};

// ---------- Takvim dosyası (.ics) ----------
C.ics = function (meds, simdi) {
  function kacis(s) { return String(s).replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n'); }
  function kat(satir) { // RFC 5545: satır en çok 75 bayt
    var cikti = '', n = 0;
    Array.from(satir).forEach(function (h) {
      var b = unescape(encodeURIComponent(h)).length;
      if (n + b > 73) { cikti += '\r\n '; n = 1; }
      cikti += h; n += b;
    });
    return cikti;
  }
  var g = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'], bugun = C.gunKey(simdi);
  var l = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MEDtrack//TR', 'CALSCALE:GREGORIAN'];
  meds.forEach(function (m) {
    if (m.flexible) return;
    var bas = m.startDate > bugun ? m.startDate : bugun;
    for (var k = 0; k < 7 && m.weekdays && m.weekdays.indexOf(C.keyTarih(bas).getDay()) < 0; k++) bas = C.gunEkle(bas, 1);
    if (m.endDate && bas > m.endDate) return;
    m.times.forEach(function (t) {
      l.push('BEGIN:VEVENT', 'UID:' + m.id + '-' + t.replace(':', '') + '@medtrack',
        'DTSTAMP:' + simdi.toISOString().replace(/[-:]|\.\d+/g, ''),
        'DTSTART:' + bas.replace(/-/g, '') + 'T' + t.replace(':', '') + '00', 'DURATION:PT10M',
        'RRULE:' + (m.weekdays ? 'FREQ=WEEKLY;BYDAY=' + m.weekdays.map(function (x) { return g[x]; }).join(',') : 'FREQ=DAILY') +
          (m.endDate ? ';UNTIL=' + m.endDate.replace(/-/g, '') + 'T235959' : ''),
        kat('SUMMARY:' + kacis(m.name + ' ' + m.dose)));
      if (m.notes) l.push(kat('DESCRIPTION:' + kacis(m.notes)));
      l.push('BEGIN:VALARM', 'ACTION:DISPLAY', kat('DESCRIPTION:' + kacis(m.name + ' ' + m.dose)), 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT');
    });
  });
  l.push('END:VCALENDAR');
  return l.join('\r\n') + '\r\n';
};

if (typeof module !== 'undefined' && module.exports) module.exports = C;
else kok.MT = C;
})(typeof window !== 'undefined' ? window : this);
