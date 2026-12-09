# Aero Daily Tracker — Frutiger Aero Logseq Plugin

Frutiger Aero estetiğinde, **%100 çevrimdışı (offline)** çalışan Logseq günlük çalışma takibi, konsept bazlı seri takvimi (heatmap) ve isteğe bağlı sakin çalışma alanı arka planı eklentisi.

> **100% Offline & Local:** No external network requests, no analytics, no telemetry. All data stays strictly on your own device using graph-isolated local storage (see *Privacy & Storage* below).

![Aero Çalışma Serisi Menüsü](screenshots/streak-menu.png)

![Sakin Frutiger Aero Logseq Arka Planı](screenshots/workspace-bg.png)

## Özellikler / Features
- **Konsept Bazlı Çalışma Serisi (Heatmap):**
  - Sağ üst araç çubuğundaki takvim-grafik ikonundan açılan parlak Frutiger Aero cam menüsü.
  - **30 aktif konsepte** kadar ekleme, çıkarma, sıralama ve birim/adım özelleştirme (`dk`, `saat`, `soru`, `sayfa`, `oturum` vb.).
  - Arama çubuğuyla (Türkçe karakter duyarlı) istediğin konseptin **3 Ay / 6 Ay / 1 Yıl** çalışma serisini, en uzun serini ve toplam çalışma miktarını görüntüleme.
  - Çalışma miktarı arttıkça ısı haritası kareleri koyu safirden parlak kristal aqua tonuna doğru açılır.
  - Herhangi bir güne tıklayıp anında `Çalışıldı.` işaretleme, miktar düzenleme veya o günün Daily sayfasına gitme.
- **İsteğe Bağlı Not İçi Günlük Kartı:**
  - Notlara otomatik ekleme yapmaz. İstediğin bir gün veya sayfaya kendin eklemek için:
    - `{{renderer :aero-daily}}` *(bulunduğu Journal sayfasının tarihini otomatik algılar)*
    - `{{renderer :aero-daily, 2026-11-20}}` *(belirli bir tarihe sabitler)*
    - Veya blok içinde `/Aero Daily Takip` slash komutunu kullanabilirsin.
- **Sakin Frutiger Aero Logseq Arka Planı:**
  - Uzun süre not alırken göz yormayan düşük kontrastlı Frutiger Aero çalışma alanı arka planı (Dark & Light tema uyumlu).
  - **Konseptler** sekmesinin altındaki **Logseq arka planı (Sakin Aero)** kutucuğundan tek tıkla açılıp kapatılabilir.
- **Arşiv & Yedekleme:**
  - Günlük listeden çıkardığın konseptlerin geçmiş kayıtları arşivde korunur.
  - **JSON Dışa Aktar / İçe Aktar** ile yerel yedek alabilir; içe aktarma öncesinde şema doğrulaması ve mevcut/gelen kayıt sayısı önizlemesiyle onay vererek güvenle geri yükleyebilirsin.

## Kurulum / Installation (No Build Required)
1. Bu depoyu **Code → Download ZIP** diyerek indir ve bir klasöre çıkar *(veya `git clone` ile indir)*.
2. Logseq'te **Settings → Advanced → Developer mode** seçeneğini aç.
3. **Plugins** menüsüne gir (`t` `p` veya sağ üst `...` → **Plugins**).
4. **Load unpacked plugin** butonuna tıkla ve indirdiğin klasörü seç.
5. *(İsteğe bağlı)* Sağ üstteki yapboz (`🧩`) menüsünden **Aero Daily Tracker** ikonunu sabitleyerek (pin) doğrudan araç çubuğunda kullanabilirsin.

## Gizlilik, Depolama & Güvenlik / Privacy, Storage & Security
- Harici sunucu, CDN, font veya telemetri bağlantısı yoktur (`fetch`, `XMLHttpRequest`, `WebSocket` kullanılmaz).
- Tüm görseller ve Logseq eklenti SDK'sı (`lsplugin.user.js`, `@logseq/libs@0.3.6` / DOMPurify `3.4.18`) yerel olarak paketlenmiştir.
- **Veri Depolama Katmanları (Tamamı Yerel & Graph Bazlı İzole):**
  1. **Birincil Graph Deposu (`Assets.makeSandboxStorage`):** Veriler öncelikle aktif Logseq graph klasöründeki `assets/storages/aero-daily-tracker/aero-daily-data.json` dosyasına yazılır.
  2. **Yerel Tarayıcı Yedeği (`localStorage`):** Ani kapanma veya hızlı graph geçişlerinde veri kaybını önlemek için her kayıtta Logseq'in yerel `localStorage` alanına, graph yoluna özel hash'lenmiş bir anahtarla (`aero-daily-tracker-v2:<graph-hash>`) kopya yazılır.
  3. **Hata Durumu Yedek Dosya Deposu (`FileStorage`):** Yalnızca graph sandbox depolamasına erişilemediğinde veya yazma başarısız olduğunda, Logseq'in yerel eklenti depolama dizininde yine graph yoluna özel hash'lenmiş ayrı bir dosya (`aero-daily-data-<graph-hash>.json`) kullanılır. Farklı graph'lar aynı dosyayı veya anahtarı paylaşmaz; dosya yazımı tamamen başarısız olursa eklenti kullanıcıyı açıkça uyarır.

## Lisans / License
Bu proje [MIT Lisansı](LICENSE) ile lisanslanmıştır. Paket içinde yer alan `lsplugin.user.js` dosyasına ait üçüncü parti lisans bilgisi [lsplugin.user.js.LICENSE.txt](lsplugin.user.js.LICENSE.txt) dosyasında yer alır.
