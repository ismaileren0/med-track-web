/* Gemini bağlantısı, gönderme onayı ve yanıtın güvenli gösterimi. */
(function () {
'use strict';
var AI = window.MTAI = {};
AI.MODEL = 'gemini-3.1-flash-lite';
var ANAHTAR = 'medtrack_gemini_key', ONAY = 'medtrack_onay_';
// Onay metni kapsam değiştirirse bu sayı artırılır; kullanıcıya yeniden sorulur.
var ONAY_SURUM = '2';

AI.anahtar = function () { try { return localStorage.getItem(ANAHTAR) || ''; } catch (e) { return ''; } };
AI.anahtarKaydet = function (v) { localStorage.setItem(ANAHTAR, v); };
AI.onayVar = function (tur) { try { return localStorage.getItem(ONAY + tur) === ONAY_SURUM; } catch (e) { return false; } };
AI.onayla = function (tur) { localStorage.setItem(ONAY + tur, ONAY_SURUM); };
AI.kes = function () { [ANAHTAR, ONAY + 'genel', ONAY + 'pdf', ONAY + 'dosya'].forEach(function (k) { localStorage.removeItem(k); }); };

function hataMetni(kod, mesaj) {
  if (kod === 400 && /api key/i.test(mesaj)) return 'API anahtarı geçersiz. Ayarlar bölümünden kontrol edin.';
  if (kod === 401 || kod === 403) return 'Google bu anahtara izin vermedi. Ayarlar bölümünden anahtarı kontrol edin.';
  if (kod === 404) return 'Yapay zekâ modeli bulunamadı (' + AI.MODEL + '). Uygulamanın güncellenmesi gerekiyor.';
  if (kod === 429) return 'Gemini kullanım sınırına ulaşıldı. Bir süre sonra yeniden deneyin.';
  if (kod >= 500) return 'Google tarafında geçici bir sorun var. Birazdan yeniden deneyin.';
  return 'İstek başarısız oldu (HTTP ' + kod + ').' + (mesaj ? ' ' + mesaj : '');
}

/* parcalar: [{text}] veya [{inline_data}]. secenek: { json, onay, uzunluk } */
AI.sor = async function (parcalar, secenek) {
  secenek = secenek || {};
  if (!AI.anahtar()) throw new Error('Gemini API anahtarı girilmemiş.');
  if (!AI.onayVar(secenek.onay || 'genel')) throw new Error('Onay vermediğiniz için bilgi gönderilmedi.');
  var kes = new AbortController(), sure = setTimeout(function () { kes.abort(); }, 90000), r;
  var ayar = { maxOutputTokens: secenek.uzunluk || 8192 };
  if (secenek.json) { ayar.responseMimeType = 'application/json'; ayar.temperature = 0; }
  try {
    r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + AI.MODEL + ':generateContent', {
      method: 'POST', signal: kes.signal,
      // Anahtar adres yerine başlıkta gider; geçmişe ve sunucu günlüklerine yazılmaz
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': AI.anahtar() },
      body: JSON.stringify({ contents: [{ parts: parcalar }], generationConfig: ayar })
    });
    var veri = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(hataMetni(r.status, veri.error && veri.error.message || ''));
    var aday = veri.candidates && veri.candidates[0];
    var metin = ((aday && aday.content && aday.content.parts) || []).filter(function (p) { return !p.thought; })
      .map(function (p) { return p.text || ''; }).join('');
    if (!metin) throw new Error('Yapay zekâ boş yanıt verdi. Yeniden deneyin.');
    if (aday.finishReason === 'MAX_TOKENS') {
      if (secenek.json) throw new Error('Yanıt yarıda kesildi. Yeniden deneyin.');
      metin += '\n\n*Yanıt uzunluk sınırında kesildi; eksik olabilir.*';
    }
    return metin;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Yanıt çok uzun sürdü. Yeniden deneyin.');
    if (e instanceof TypeError) throw new Error('Google’a ulaşılamadı. İnternet bağlantınızı kontrol edin.');
    throw e;
  } finally { clearTimeout(sure); }
};
AI.sorJSON = async function (parcalar, secenek) {
  var ham = await AI.sor(parcalar, Object.assign({ json: true }, secenek)), m = ham.match(/\{[\s\S]*\}/);
  try { return JSON.parse(m ? m[0] : ham); } catch (e) { throw new Error('Yanıt okunamadı. Yeniden deneyin.'); }
};

/* Markdown'ı yalnızca DOM düğümleriyle kurar: yanıttaki hiçbir şey HTML olarak yorumlanmaz. */
AI.metin = function (md) {
  var kok = document.createDocumentFragment(), liste = null;
  function ek(ad, m) { var e = document.createElement(ad); satirIci(e, m); return e; }
  function satirIci(yer, m) {
    m.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/).forEach(function (p) {
      var k = p.match(/^\*\*([^*]+)\*\*$/), i = p.match(/^\*([^*]+)\*$/);
      if (k || i) { var e = document.createElement(k ? 'strong' : 'em'); e.textContent = (k || i)[1]; yer.appendChild(e); }
      else if (p) yer.appendChild(document.createTextNode(p));
    });
  }
  String(md).replace(/^```\w*\s*$/gm, '').split(/\r?\n/).forEach(function (s) {
    var m;
    s = s.trim();
    if (!s) { return; }
    if ((m = s.match(/^#{1,6}\s+(.*)/))) { liste = null; kok.appendChild(ek('h4', m[1].replace(/\*\*/g, ''))); return; }
    if (/^([-*_])\1{2,}$/.test(s)) { liste = null; return; }
    if ((m = s.match(/^(?:([-*•])|\d+[.)])\s+(.*)/))) {
      var tur = m[1] ? 'UL' : 'OL';
      if (!liste || liste.nodeName !== tur) { liste = document.createElement(tur); if (tur === 'OL') liste.start = parseInt(s, 10); kok.appendChild(liste); }
      liste.appendChild(ek('li', m[2])); return;
    }
    liste = null; kok.appendChild(ek('p', s));
  });
  return kok;
};
})();
