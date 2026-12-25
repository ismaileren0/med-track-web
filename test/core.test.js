// Çalıştırma: node --test
process.env.TZ = 'Europe/Istanbul';
const test = require('node:test'), a = require('node:assert/strict');
const C = require('../js/core.js'), D = require('../js/data.js');
const ilac = o => C.duzelt({ meds: [{ id: 1, name: 'Parol', dose: '500 mg', times: ['08:00', '20:00'], startDate: '2026-12-01', addedAt: '2026-12-01T00:00:00+03:00', ...o }] }).meds[0];
const D25 = new Date(2026, 11, 25, 15, 0);

test('gün anahtarı yerel tarihtir (gece yarısından sonra da)', () => {
  a.equal(C.gunKey(new Date(2026, 11, 25, 0, 30)), '2026-12-25');
  a.equal(C.gunEkle('2026-12-31', 1), '2027-01-01');
  a.equal(C.haftaBasi('2026-12-27'), '2026-12-21');
});
test('doz durumları ve geri alma', () => {
  const m = ilac({ stock: 10 });
  a.deepEqual(C.dozlar(m, '2026-12-25', D25).map(d => d.durum), ['gecikti', 'bekliyor']);
  a.equal(C.isaretle(m, '2026-12-25', 0, true, D25), true);
  a.equal(C.isaretle(m, '2026-12-25', 0, true, D25), false, 'çift tıklama iki kez saymaz');
  a.equal(m.stock, 9); a.equal(C.toplamAlim(m), 1);
  C.isaretle(m, '2026-12-25', 0, false, D25);
  a.equal(m.stock, 10); a.equal(C.toplamAlim(m), 0);
  a.equal(C.dozlar(m, '2026-12-24', D25)[0].durum, 'kacti');
});
test('ilaç eklenmeden önceki saatler kaçırılmış sayılmaz', () => {
  const m = ilac({ addedAt: D25.toISOString(), startDate: '2026-12-25' });
  a.deepEqual(C.dozlar(m, '2026-12-25', D25).map(d => d.durum), ['serbest', 'bekliyor']);
  a.equal(C.uyum([m], 7, D25).yuzde, null);
});
test('haftanın seçili günleri', () => {
  const m = ilac({ weekdays: [1, 3, 5] });
  a.equal(C.gunVar(m, '2026-12-25'), true); a.equal(C.gunVar(m, '2026-12-26'), false);
});
test('eski sürüm verisi kayıpsız taşınır', () => {
  const m = C.duzelt({ meds: [{ id: 5, name: 'X', type: 'default', dose: '1', freq: 0.5, time: '09:00', times: ['09:00'], takenCount: 7, takenDates: { '2026-12-20': true, '2026-12-21': [true] }, addedAt: '2026-12-01T00:00:00Z' }] }).meds[0];
  a.equal(C.toplamAlim(m), 7); a.equal(m.flexible, true); a.equal(m.type, '');
  a.equal(C.dozlar(m, '2026-12-22', D25)[0].durum, 'serbest');
  const tekrar = C.duzelt(JSON.parse(JSON.stringify({ meds: [m] }))).meds[0];
  a.equal(C.toplamAlim(tekrar), 7, 'ikinci yüklemede sayı değişmez');
});
test('bozuk yedek uygulamayı çökertmez', () => {
  for (const x of [null, 3, [], { meds: 'a', profile: null, tahliller: [null, {}], watchers: [{}] }]) a.deepEqual(C.duzelt(x), C.bosDB());
});
test('program değişince geçmiş korunur', () => {
  const m = ilac({ takenDates: { '2026-12-24': [true, true], '2026-12-25': [true, false] } });
  C.programDegistir(m, { times: ['08:00', '14:00', '20:00'], weekdays: null }, D25);
  a.equal(C.dozlar(m, '2026-12-24', D25).length, 2);
  a.deepEqual(C.dozlar(m, '2026-12-25', D25).map(d => d.durum), ['alindi', 'gecikti', 'bekliyor']);
  C.programDegistir(m, { times: ['09:00'], weekdays: null }, D25);
  a.equal(C.dozlar(m, '2026-12-25', D25)[0].durum, 'alindi');
});
test('stok tahmini', () => {
  a.equal(C.stokGun(ilac({ stock: 0 }), D25), 0);
  a.equal(C.stokGun(ilac({ stock: 4 }), D25), 2);
  a.equal(C.stokGun(ilac({ stock: 40, endDate: '2026-12-26' }), D25), null);
});
test('risk: marka adından alerji, etkileşim ve bilinmeyen ilaç', () => {
  const m = (id, name, type = '') => ilac({ id, name, type });
  a.equal(C.risk([m(1, 'AUGMENTİN')], { allergies: 'Penisilin' }).ilaclar[0].seviye, 3);
  a.equal(C.risk([m(1, 'Zitromax', 'Antibiyotik')], { allergies: 'penisilin' }).ilaclar[0].seviye, 0);
  a.equal(C.risk([m(1, 'Arveles')], { chronicMeds: 'Coumadin' }).etkilesimler[0].seviye, 3);
  a.equal(C.risk([m(1, 'Coumadin')], { chronicMeds: 'Coumadin 5 mg' }).ilaclar.length, 1);
  a.equal(C.risk([m(1, 'Bilinmez')], { allergies: 'yok' }).ilaclar[0].sinif.length, 0);
  a.deepEqual(C.sinifBul('Rosuvator'), []);
});
test('tahlil aralıkları', () => {
  const p = k => D.tahlilParams.find(x => x.key === k);
  a.equal(C.tahlilDurum(p('hgb'), 12, 'kadin'), 'normal'); a.equal(C.tahlilDurum(p('hgb'), 12, 'erkek'), 'dusuk');
  a.equal(C.tahlilDurum(p('hgb'), 12, ''), null); a.equal(C.tahlilDurum(p('ldl'), 160), 'yuksek');
  a.equal(C.tahlilDurum(p('lh'), 5, 'kadin'), null); a.equal(C.sayi('1,25'), 1.25); a.equal(C.sayi('abc'), null);
});
test('takvim dosyası', () => {
  const s = C.ics([ilac({ weekdays: [1], endDate: '2027-01-30', notes: 'Tok, karnına' })], D25);
  a.match(s, /DTSTART:20261228T080000/); a.match(s, /BYDAY=MO;UNTIL=20270130T235959/); a.match(s, /Tok\\, karnına/);
});
