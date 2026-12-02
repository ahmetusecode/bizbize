# 🔍 Discord Masaüstü İstemcisi Tersine Mühendislik Raporu ve Mimari Çıkarım

Bu rapor, yerel makinedeki **Discord Masaüstü İstemcisi (`1.0.9256`)** üzerinde **REA (Reverse Engineer Anything)** araçlarıyla yürütülen statik ikili/paket incelemesini ve bu incelemeden yola çıkarak **BizBize** uygulamasında yapılan düşük pingli mimari sadeleştirmeleri belgelemektedir.

---

## 1. İncelenen Yerel Hedefler ve Kanıt Kimlikleri (Evidence Ledger)

| İncelenen Hedef | İşlem | Kanıt Kimliği (Evidence ID) | Güven / Kapsam |
| :--- | :--- | :--- | :--- |
| `C:\Users\ahmet\AppData\Local\Discord` | `inspect_desktop_application` | `ev_699565bdb5bb182b8f707caffadaef5ed1c02b4e3fc78a1c901adb00df16af02` (Görünüm: `ev_641e6c5f08639dd278e713f917637d17f0bf09aae8a7765d11a55b274854165b`) | **Gözlemlenen** (`complete-within-scan`, 89 girdi) |
| `Discord.exe` (`SHA-256: f561446c...2d3e356`) | `inspect_electron_fuses` | `ev_0d3cdbd60ad35b4af00a137cbf5a50e2547beedd905fb8ec26d82d43f502fc4d` | **Gözlemlenen** (207.459.768 bayt PE32+ x86_64) |
| `Discord.exe` (`SHA-256: f561446c...2d3e356`) | `inspect_pe_imports` | `ev_f706a904cebf99d875e7fb63931b5fa8be64db69e4ac06d9db8d34a8952fec08` | **Gözlemlenen** (PE32+ Import & Delay-Import Tabloları) |
| `app-1.0.9256\resources\app.asar` (`SHA-256: b98abb5f...018d4`) | `analyze_javascript_application` | `ev_e5bf66600f9818cd871c6b75d464ae5083bfa22583a482b24626b8eb4714d3df` ve `ev_32c801e5f4489ddd04ca4e49b7ba1d62329c45907418777cc5f7e663a1753495` | **Türetilmiş Statik Analiz** (`partial` kapsam) |
| `C:\Users\ahmet\AppData\Roaming\discord` | `inspect_desktop_application` | `ev_b7a17d5b7691bff482e18b217f46fac2fbff7d574ad8e6fad1c6efe76363b38a` | **Gözlemlenen** (`partial`, ilk 120 önbellek/profil girdisi) |

---

## 2. Gözlemlenen Bulgular (Observations)

1. **Ağır Masaüstü Paket Yapısı (`ev_641e6c5f...`):**
   - `Discord.exe` tek başına **207,4 MB** boyutunda 64-bit PE32+ Electron çalıştırılabilir dosyasıdır; yanında Squirrel güncelleyici (`Update.exe` .NET CLI meclisi, `updater.node` 4,4 MB), DirectX derleyicileri (`dxcompiler.dll` 25,6 MB), SwiftShader/ANGLE grafik kütüphaneleri ve 50'den fazla dil paketi (`.pak`) yer alır.
   - `resources/app.asar` (**3,61 MB**, `ev_e5bf6660...`) içerisinde tek bir `bundle.js` altında **972+ modül** ve **1.389 düğüm** barındıran devasa bir önyükleme/istemci paketi tespit edilmiştir.
2. **Electron Fuse Güvenlik ve Çalışma Yapılandırması (`ev_0d3cdbd6...`):**
   - `RunAsNode: disabled`, `EnableNodeCliInspectArguments: disabled`, `WasmTrapHandlers: enabled`, `GrantFileProtocolExtraPrivileges: enabled`.
3. **Düşük Gecikmeli Ses ve Ağ İçin Kritik Windows API İçe Aktarımları (`ev_f706a904...`):**
   - **`WINMM.dll`:** `timeBeginPeriod` ve `timeEndPeriod` fonksiyonları doğrudan içe aktarılmaktadır. Bu çağrılar Windows çekirdek zamanlayıcısını varsayılan ~15,6 ms'den **1 ms** çözünürlüğe çekerek tam ekran oyun oynarken arka plandaki ses iş parçacıklarının gecikmesini engeller.
   - **`WS2_32.dll`:** `WSASocketW`, `WSASendTo`, `WSARecvFrom` ve `WSAEventSelect` ile olay güdümlü ham UDP soket iletişimi kullanılmaktadır.

---

## 3. Bilinmeyenler ve Sınırlar (Limitations & Unknowns)

- Statik ikili ve ASAR incelemesi kodu **çalıştırmaz**; çalışma zamanı ağ trafiği veya dinamik yüklenen ikincil modüller doğrudan gözlemlenmemiştir.
- `app.asar` içerisindeki büyük `bundle.js` üzerinde tam semantik veri akışı analizi süre sınırı nedeniyle kısmi (`partial`) kapsamda tutulmuş; seçili kaynak analizi (`ev_32c801e5...`) ile yapı doğrulanmıştır.

---

## 4. BizBize Mimarisinde Uygulanan Tasarım Kararları

Discord'daki topluluk/sunucu/kanal/mağaza katmanlarının tamamı kaldırılarak yalnızca **oyun içi düşük pingli ses** ve **birebir mesajlaşma** çekirdeği yeniden inşa edilmiştir:

1. **SFU Sunucu Rölesi Yerine Doğrudan P2P UDP (WebRTC):** 2 kişilik senaryoda ses sunucusuna (SFU) ihtiyaç yoktur. Ses paketleri doğrudan iki PC arasında UDP üzerinden taşınır; böylece aracı sunucu gecikmesi tamamen sıfırlanır.
2. **Opus 10ms + DTX + PlayoutDelay=0:** Ses çerçeve süresi 10 ms'ye indirilmiş, sessizlik anlarında paket gönderimi (`usedtx=1`) kapatılarak online oyunlarda bant genişliği ve ping etkisi sıfırlanmıştır.
3. **WINMM 1ms Zamanlayıcı + Global Oyun Kısayol Köprüsü:** `Discord.exe` PE analizinde gözlemlenen `WINMM.dll -> timeBeginPeriod(1)` tekniği `src/masaustu/oyun-kisayol-koprusu.ps1` içine doğrudan uygulanmış ve `user32.dll -> GetAsyncKeyState` ile tam ekran oyunlarda arka plan Bas-Konuş / Mikrofon / Kulaklık kısayolları sağlanmıştır.
4. **Sıfır Şişkinlik & Katı 2 Kişi Kilidi:** ~350 MB kurulum boyutu yerine sıfır dış bağımlılıkla birkaç yüz kilobaytlık saf kod tabanı ve yerleşik SQLite WAL mesaj veritabanı kullanılmıştır.
