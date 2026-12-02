# ⚡ BizBize — 2 Kişilik Düşük Pingli PC Ses & Mesajlaşma Uygulaması

> ### 📥 [HAZIR MASAÜSTÜ UYGULAMASINI İNDİR (`BizBize-Windows-x64.zip` — Kurulumsuz `BizBize.exe`)](https://github.com/ahmetusecode/bizbize/releases/download/v1.0.0/BizBize-Windows-x64.zip)
> **Node.js veya ek kurulum gerekmez:** Yukarıdaki bağlantıya (veya sağ taraftaki **[Releases](https://github.com/ahmetusecode/bizbize/releases/latest)** bölümüne) tıklayıp `.zip` dosyasını indir, klasöre çıkart ve içindeki **`BizBize.exe`** dosyasına çift tıkla!

**BizBize**, Discord'un sunucu, topluluk, kanal ağacı, botlar ve gereksiz arka plan yüklerinden tamamen arındırılmış; **yalnızca sen ve arkadaşının (maksimum 2 kişi)** PC üzerinden WhatsApp gibi mesajlaşabileceği ve oyun oynarken **ultra düşük ping ile** konuşabileceği özel masaüstü iletişim hattıdır.

---

## 🎯 Neden Düşük Ping?

1. **Doğrudan Uçtan Uca (P2P) UDP Ses Hattı:** Discord'da ses paketleri önce merkezi bir ses sunucusuna (SFU) gider, oradan arkadaşına döner. **BizBize**'de sinyalizasyon tamamlandığı anda ses paketleri sunucuya uğramadan **doğrudan senin PC'n ile arkadaşının PC'si arasında UDP üzerinden** akar.
2. **Opus 10ms Oyun Modu:** Standart 20–60 ms ses çerçeveleri yerine SDP üzerinde **`ptime=10` (10 ms çerçeve)**, **`usedtx=1` (konuşmadığında 0 paket — oynadığın oyunun pingini etkilemez!)** ve **`useinbandfec=1` (anlık paket kaybı telafisi)** aktiftir.
3. **Sıfır Tampon Gecikmesi (`playoutDelayHint = 0`):** Alıcı tarafında ekstra tampon bekletmesi kapatılmıştır.
4. **Windows 1ms Çekirdek Zamanlayıcısı (`WINMM timeBeginPeriod(1)`):** Masaüstü başlatıcısı açıkken arka planda tam ekran oyun oynasan bile işletim sistemi zamanlayıcısı 1 ms hassasiyette tutularak ses kesilmesi önlenir.
5. **TCP_NODELAY Aktif WebSocket Motoru:** Mesajlaşma ve sinyalizasyon paketlerinde Nagle biriktirme gecikmesi kapalıdır.

---

## ✨ Özellikler

- **🚫 Sıfır Topluluk Kalabalığı:** Sunucu listesi, keşfet, mağaza, kanal karmaşası yok. Sadece ikiniz varsınız (`MAKSIMUM_KISI = 2` kilidi ile 3. kişi odaya giremez).
- **💬 WhatsApp Tarzı Birebir Mesajlaşma:**
  - Kalıcı mesaj geçmişi (yerleşik SQLite WAL veritabanı)
  - İletildi (`✓`) ve Okundu (`✓✓` mavi tık) bilgisi
  - Canlı *"yazıyor..."* göstergesi
  - Mesaj yanıtlama (alıntılama), emoji tepkileri (`👍 ❤️ 😂 🔥 🎮`), mesaj silme ve mesaj içi arama
  - Panodan (`Ctrl+V`) doğrudan ekran görüntüsü yapıştırma ve sürükle-bırak dosya paylaşımı
- **🔒 Uçtan Uca Şifreleme (`AES-256-GCM`):** Mesajlar belirlediğiniz Özel Oda Anahtarından türetilen anahtarla istemcide şifrelenir.
- **🎮 Oyundayken Konuşma Araçları:**
  - **Oyun İçi Global Kısayollar:** Tam ekran oyundayken bile **`F9`** (Mikrofon Kapat/Aç), **`F10`** (Kulaklık Sağırlaştır/Aç) ve **`Mouse4` / `Sağ Ctrl`** (Bas-Konuş) çalışır.
  - **Mekanik Klavye & Fan Filtresi:** 85 Hz Yüksek Geçiren Filtre + Hassasiyet ayarlı Gürültü Kapısı (VAD).
  - **%0 – %200 Arkadaş Ses Güçlendirme:** Arkadaşının mikrofonu kısık olsa bile sesini %200'e kadar yükseltebilirsin.
  - **60 FPS P2P Oyun/Ekran Paylaşımı:** Sunucusuz doğrudan arkadaşına ekranını izlet.
  - **Oyun Üstü Mini Pencere (PiP):** Her zaman üstte duran minik ping ve konuşan kişi göstergesi.

---

## 🚀 Hızlı Kurulum ve Bağımsız Masaüstü Uygulaması (`BizBize.exe`)

**BizBize**, Chrome veya herhangi bir tarayıcıya ihtiyaç duymadan **tamamen kendi bağımsız masaüstü penceresinde** (özel koyu başlık çubuğu, sağ alt **Sistem Tepsisi / System Tray** ve tam ekran oyunların üzerinde duran **Şeffaf Mini Oyun Göstergesi** ile) çalışır!

### 1. Bilgisayarında Başlatmak İçin
- Doğrudan derlenmiş bağımsız uygulama: `dist\BizBize-win32-x64\BizBize.exe` veya `Baslat-BizBize.bat` dosyasına çift tıkla!
- Kaynak koddan ilk kez indirdiysen terminalde:

```bash
npm install
npm start        # Doğrudan bağımsız masaüstü uygulamasını açar
npm run paketle  # dist/BizBize-win32-x64/BizBize.exe taşınabilir paketini üretir
```

### 2. Arkadaşınla Bağlanmak İçin
- **Aynı Ev / Yerel Ağ (LAN) veya Radmin VPN / Tailscale / ZeroTier kullanıyorsanız:**
  1. Sen `Baslat-BizBize.bat` ile uygulamayı aç, bir **Özel Oda Anahtarı** üret ve **"📋 Arkadaş Davet Bilgisini Kopyala"** tuşuna bas.
  2. Arkadaşın kendi bilgisayarında tarayıcıdan veya masaüstü modunda senin ağ adresini (`http://SENIN_IP_ADRESIN:3456`) açar, aynı **Özel Oda Anahtarını** yazar ve anında bağlanırsınız!
- **Farklı Şehirlerde / İnternet Üzerinden VPN'siz Bağlanmak İsterseniz:**
  - Modemden `3456` portunu yönlendirebilir **veya** ücretsiz `cloudflared tunnel --url http://127.0.0.1:3456` / herhangi bir küçük VPS üzerinde `npm run sunucu` çalıştırabilirsiniz. Ses trafiği yine sunucudan değil **doğrudan iki PC arasından (UDP P2P)** akacağı için pinginiz en düşük seviyede kalır!

---

## 🧪 Testleri Çalıştırma

```bash
npm test
```

Detaylı Discord tersine mühendislik analiz bulguları için [TERSINE-MUHENDISLIK-RAPORU.md](./TERSINE-MUHENDISLIK-RAPORU.md) dosyasına göz atabilirsiniz.
