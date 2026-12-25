# MEDtrack

İlaç saatleri, yan etki izleme, risk kontrolü ve kan tahlili takibi. Sunucu ve hesap gerektirmez; kayıtlar kullanıcının kendi tarayıcısında kalır.

> MEDtrack tıbbi tavsiye vermez. İlaç kararlarınızı doktorunuz veya eczacınızla alın.

## Özellikler

- **Bugün:** sıradaki doz, günün listesi ve haftalık plan. Geçmiş günler de düzeltilebilir.
- **İlaçlar:** günde 8 saate kadar doz, haftanın seçili günleri, kutuda kalan adet, düzenleme ve geçmiş.
- **Hatırlatma:** uygulama açıkken ekran ve cihaz bildirimi. Kapalıyken hatırlatma için takvim dosyası (.ics).
- **Risk:** alerji, hastalık, yaş ve ilaç etkileşimi kuralları (API anahtarı gerekmez).
- **Tahlil:** elle giriş, PDF veya fotoğraftan okuma, aralık dışı değerler ve değişim grafiği.
- **Doktor özeti:** yazdırılabilir tek belge.
- **Yedek:** dosyaya indirme ve geri yükleme.

## Yapay zekâ

Risk yorumu, beslenme önerisi ve tahlil raporu okuma için ücretsiz bir [Gemini API anahtarı](https://aistudio.google.com/apikey) gerekir; **Ayarlar** sayfasından girilir. Diğer her şey anahtarsız çalışır. Onay verilmeden Google'a bilgi gönderilmez.

## Çalıştırma

`index.html` doğrudan açılabilir. Çevrimdışı kullanım, ana ekrana ekleme ve telefonda bildirim için dosyaların **tamamı** HTTPS üzerinden yayınlanmalıdır (ör. GitHub Pages). Derleme adımı ve bağımlılık yoktur.

| Dosya | İçerik |
|---|---|
| `js/data.js` | Tahlil parametreleri, ilaç sınıfları, etkileşimler |
| `js/core.js` | Tarih, doz, risk, tahlil ve veri göçü mantığı |
| `js/ai.js` | Gemini bağlantısı ve onay |
| `js/app.js` | Arayüz |
| `sw.js` | Çevrimdışı kullanım |

Testler: `node --test`

Yazı tipi: Atkinson Hyperlegible Next (SIL Open Font License, `fonts/LICENSE.txt`).

Made by İsmail Eren Uruç
