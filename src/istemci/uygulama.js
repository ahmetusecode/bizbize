'use strict';

(() => {
  const DEPO_ANAHTARI = 'bizbize_kullanici_ayarlari_v1';
  const MAKS_DOSYA_BOYUTU = 8 * 1024 * 1024; // 8 MB hızlı P2P/WS dosya ve ekran görüntüsü sınırı

  // Durum değişkenleri
  const durum = {
    ws: null,
    bagliMi: false,
    manuelCikisMi: false,
    yenidenBaglanmaSayaci: null,
    pingSayaci: null,
    sunucuPingMs: null,
    webrtcPingMs: null,
    aesAnahtari: null,
    odaAnahtariHam: '',
    sunucuWsAdresi: '',
    kullaniciKimlik: '',
    sen: null,
    arkadas: null,
    mesajlar: new Map(), // kimlik -> mesaj nesnesi
    aktifYanit: null,
    aramaMetni: '',
    yaziyorZamanlayici: null,
    yerelYaziyorGonderildiMi: false,
    pttTusu: 'KeyV',
    tusAtamaBekleniyorMu: false,
    sunucuBilgisi: null,
    miniPencere: null
  };

  // DOM Elemanları
  const el = {
    girisEkrani: document.getElementById('giris-ekrani'),
    anaEkran: document.getElementById('ana-ekran'),
    girisFormu: document.getElementById('giris-formu'),
    girdiAd: document.getElementById('girdi-ad'),
    girdiAnahtar: document.getElementById('girdi-anahtar'),
    girdiSunucu: document.getElementById('girdi-sunucu'),
    yerelAgBilgisi: document.getElementById('yerel-ag-bilgisi'),
    btnAnahtarGoster: document.getElementById('btn-anahtar-goster'),
    btnAnahtarUret: document.getElementById('btn-anahtar-uret'),
    btnDavetKopyala: document.getElementById('btn-davet-kopyala'),
    girisHata: document.getElementById('giris-hata'),

    kisiSayaci: document.getElementById('kisi-sayaci'),
    btnMiniPencere: document.getElementById('btn-mini-pencere'),
    btnCikis: document.getElementById('btn-cikis'),

    kartSen: document.getElementById('kart-sen'),
    avatarSen: document.getElementById('avatar-sen'),
    etiketSenAd: document.getElementById('etiket-sen-ad'),
    etiketSenDurum: document.getElementById('etiket-sen-durum'),
    durumIkonlariSen: document.getElementById('durum-ikonlari-sen'),

    kartArkadas: document.getElementById('kart-arkadas'),
    avatarArkadas: document.getElementById('avatar-arkadas'),
    etiketArkadasAd: document.getElementById('etiket-arkadas-ad'),
    etiketArkadasPing: document.getElementById('etiket-arkadas-ping'),
    etiketArkadasDurum: document.getElementById('etiket-arkadas-durum'),
    durumIkonlariArkadas: document.getElementById('durum-ikonlari-arkadas'),
    kutuArkadasSes: document.getElementById('kutu-arkadas-ses'),
    kaydiriciArkadasSes: document.getElementById('kaydirici-arkadas-ses'),
    degerArkadasSes: document.getElementById('deger-arkadas-ses'),

    baglantiTuruRozet: document.getElementById('baglanti-turu-rozet'),
    metrikPing: document.getElementById('metrik-ping'),
    metrikJitter: document.getElementById('metrik-jitter'),
    metrikKayip: document.getElementById('metrik-kayip'),

    etiketKonusmaModu: document.getElementById('etiket-konusma-modu'),
    etiketKapiDurumu: document.getElementById('etiket-kapi-durumu'),
    seviyeCubuguIc: document.getElementById('seviye-cubugu-ic'),
    seviyeEsikCizgisi: document.getElementById('seviye-esik-cizgisi'),

    btnSesKatil: document.getElementById('btn-ses-katil'),
    btnArkadasiCaldir: document.getElementById('btn-arkadasi-caldir'),
    btnEkranPaylas: document.getElementById('btn-ekran-paylas'),
    btnMikrofon: document.getElementById('btn-mikrofon'),
    ikonMikrofon: document.getElementById('ikon-mikrofon'),
    btnKulaklik: document.getElementById('btn-kulaklik'),
    ikonKulaklik: document.getElementById('ikon-kulaklik'),
    btnAyarlar: document.getElementById('btn-ayarlar'),

    ustDurumNokta: document.getElementById('ust-durum-nokta'),
    sohbetBaslikAd: document.getElementById('sohbet-baslik-ad'),
    sohbetAltDurum: document.getElementById('sohbet-alt-durum'),
    girdiMesajAra: document.getElementById('girdi-mesaj-ara'),
    btnBaglantiBilgi: document.getElementById('btn-baglanti-bilgi'),

    ekranYayiniPaneli: document.getElementById('ekran-yayini-paneli'),
    uzakEkranVideo: document.getElementById('uzak-ekran-video'),
    btnYayinTamEkran: document.getElementById('btn-yayin-tam-ekran'),
    btnYayinGizle: document.getElementById('btn-yayin-gizle'),

    mesajListesi: document.getElementById('mesaj-listesi'),
    bosSohbetBilgisi: document.getElementById('bos-sohbet-bilgisi'),
    yaziyorCubugu: document.getElementById('yaziyor-cubugu'),
    yaziyorMetni: document.getElementById('yaziyor-metni'),

    yanitOnizlemeCubugu: document.getElementById('yanit-onizleme-cubugu'),
    yanitHedefAd: document.getElementById('yanit-hedef-ad'),
    yanitHedefOzet: document.getElementById('yanit-hedef-ozet'),
    btnYanitIptal: document.getElementById('btn-yanit-iptal'),

    emojiCekmecesi: document.getElementById('emoji-cekmecesi'),
    mesajFormu: document.getElementById('mesaj-formu'),
    girdiDosya: document.getElementById('girdi-dosya'),
    btnDosyaEkle: document.getElementById('btn-dosya-ekle'),
    btnEmojiAc: document.getElementById('btn-emoji-ac'),
    girdiMesaj: document.getElementById('girdi-mesaj'),

    surukleBirakAlani: document.getElementById('surukle-birak-alani'),
    surukleKaplama: document.getElementById('surukle-kaplama'),

    ayarlarModal: document.getElementById('ayarlar-modal'),
    btnAyarlarKapat: document.getElementById('btn-ayarlar-kapat'),
    btnAyarlarKaydet: document.getElementById('btn-ayarlar-kaydet'),
    secimGirisCihazi: document.getElementById('secim-giris-cihazi'),
    secimCikisCihazi: document.getElementById('secim-cikis-cihazi'),
    alanVadEsigi: document.getElementById('alan-vad-esigi'),
    kaydiriciVadEsigi: document.getElementById('kaydirici-vad-esigi'),
    degerVadEsigi: document.getElementById('deger-vad-esigi'),
    alanPttTusu: document.getElementById('alan-ptt-tusu'),
    girdiPttTusu: document.getElementById('girdi-ptt-tusu'),
    btnPttAta: document.getElementById('btn-ptt-ata'),
    onayGurultu: document.getElementById('onay-gurultu'),
    onayYanki: document.getElementById('onay-yanki'),
    onayKazanc: document.getElementById('onay-kazanc'),

    resimModal: document.getElementById('resim-modal'),
    buyukResim: document.getElementById('buyuk-resim'),
    btnResimKapat: document.getElementById('btn-resim-kapat'),
    bildirimAlani: document.getElementById('bildirim-alani')
  };

  // Ses Yöneticisini Başlat
  const sesYoneticisi = new window.BizBizeSesMotoru.OyunSesYoneticisi({
    onSinyalGonder(paket) {
      wsGonder(paket);
    },
    onSesSeviyesi({ senSeviye, senKonusuyor, arkadasKonusuyor }) {
      el.seviyeCubuguIc.style.width = `${senSeviye}%`;
      el.kartSen.classList.toggle('konusuyor', Boolean(senKonusuyor));
      el.kartArkadas.classList.toggle('konusuyor', Boolean(arkadasKonusuyor));
      el.etiketKapiDurumu.textContent = senKonusuyor ? 'İletiliyor' : 'Sessiz';
      el.etiketKapiDurumu.classList.toggle('acik', Boolean(senKonusuyor));
      miniPencereGuncelle({ senKonusuyor, arkadasKonusuyor });
    },
    onBaglantiDurumu({ durum: bagDurum, pingMs, jitterMs, kayipYuzde, tur }) {
      durum.webrtcPingMs = pingMs;
      pingMetrikleriniGuncelle(pingMs ?? durum.sunucuPingMs, jitterMs, kayipYuzde, tur, bagDurum);
    },
    onUzakEkranYayini(akis) {
      if (akis) {
        el.uzakEkranVideo.srcObject = akis;
        el.ekranYayiniPaneli.classList.remove('gizli');
        bildirimGoster('🖥️ Arkadaşın canlı ekran paylaşımı başlattı!');
      } else {
        el.uzakEkranVideo.srcObject = null;
        el.ekranYayiniPaneli.classList.add('gizli');
      }
    },
    onEkranDurumuDegisti(aktifMi) {
      if (durum.sen) {
        durum.sen.ekranPaylasiyorMu = aktifMi;
        sesDurumuSunucuyaBildir();
        ekranPaylasButonuGuncelle();
      }
    }
  });

  // ==================== YARDIMCI FONKSİYONLAR ====================

  function bildirimGoster(metin) {
    const kart = document.createElement('div');
    kart.className = 'bildirim-karti';
    kart.textContent = metin;
    el.bildirimAlani.appendChild(kart);
    setTimeout(() => kart.remove(), 3400);
  }

  function varsayilanWsAdresi() {
    const protokol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const sunucu = window.location.host || '127.0.0.1:3456';
    return `${protokol}//${sunucu}/ws`;
  }

  function ayarlariYukle() {
    let kayitli = {};
    try {
      kayitli = JSON.parse(localStorage.getItem(DEPO_ANAHTARI) || '{}');
    } catch {}

    // URL parametresi ile hızlı davet linki desteği (?oda=...&sunucu=...)
    const parametreler = new URLSearchParams(window.location.search);
    if (parametreler.get('oda')) {
      kayitli.odaAnahtari = parametreler.get('oda');
    }
    if (parametreler.get('sunucu')) {
      kayitli.sunucu = parametreler.get('sunucu');
    }

    durum.kullaniciKimlik = kayitli.kullaniciKimlik || (crypto.randomUUID ? crypto.randomUUID() : `k_${Date.now()}_${Math.random()}`);
    el.girdiAd.value = kayitli.ad || '';
    el.girdiAnahtar.value = kayitli.odaAnahtari || '';
    el.girdiSunucu.value = kayitli.sunucu || varsayilanWsAdresi();

    if (typeof kayitli.vadEsigi === 'number') {
      sesYoneticisi.vadEsigi = kayitli.vadEsigi;
      el.kaydiriciVadEsigi.value = String(kayitli.vadEsigi);
      el.degerVadEsigi.textContent = `%${kayitli.vadEsigi}`;
      el.seviyeEsikCizgisi.style.left = `${kayitli.vadEsigi}%`;
    }
    if (kayitli.pttTusu) {
      durum.pttTusu = kayitli.pttTusu;
      el.girdiPttTusu.value = kayitli.pttTusu;
    }
    if (kayitli.konusmaModu === 'ptt') {
      sesYoneticisi.basKonusModuMu = true;
      const radyo = document.querySelector('input[name="konusma-modu"][value="ptt"]');
      if (radyo) radyo.checked = true;
      konusmaModuEtiketiGuncelle();
    }

    // Yerel ağ IP bilgisini sunucudan öğrenip giriş ekranında göster
    fetch('/api/durum')
      .then((y) => y.json())
      .then((bilgi) => {
        durum.sunucuBilgisi = bilgi;
        if (bilgi.yerelAdresler && bilgi.yerelAdresler.length > 0) {
          const ornek = bilgi.yerelAdresler[0];
          el.yerelAgBilgisi.textContent = `Senin Ağ Adresin: ws://${ornek.ip}:${bilgi.port}/ws (${ornek.agAdi}) — Arkadaşın bağlanırken bu adresi girebilir.`;
        }
      })
      .catch(() => {});
  }

  function ayarlariKaydet() {
    const veri = {
      kullaniciKimlik: durum.kullaniciKimlik,
      ad: el.girdiAd.value.trim(),
      odaAnahtari: el.girdiAnahtar.value.trim(),
      sunucu: el.girdiSunucu.value.trim(),
      vadEsigi: sesYoneticisi.vadEsigi,
      pttTusu: durum.pttTusu,
      konusmaModu: sesYoneticisi.basKonusModuMu ? 'ptt' : 'vad'
    };
    try {
      localStorage.setItem(DEPO_ANAHTARI, JSON.stringify(veri));
    } catch {}
  }

  function saatFormatla(zamanDamgasi) {
    return new Date(zamanDamgasi).toLocaleTimeString('tr-TR', {
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function tarihBasligiFormatla(zamanDamgasi) {
    const bugun = new Date();
    const tarih = new Date(zamanDamgasi);
    const ayniGun = (a, b) =>
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate();

    if (ayniGun(bugun, tarih)) return 'Bugün';
    const dun = new Date(bugun);
    dun.setDate(bugun.getDate() - 1);
    if (ayniGun(dun, tarih)) return 'Dün';
    return tarih.toLocaleDateString('tr-TR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  }

  function boyutFormatla(bayt) {
    if (!bayt) return '';
    if (bayt < 1024) return `${bayt} B`;
    if (bayt < 1024 * 1024) return `${(bayt / 1024).toFixed(1)} KB`;
    return `${(bayt / (1024 * 1024)).toFixed(2)} MB`;
  }

  // ==================== WEBSOCKET VE BAĞLANTI YÖNETİMİ ====================

  function wsGonder(nesne) {
    if (durum.ws && durum.ws.readyState === WebSocket.OPEN) {
      durum.ws.send(JSON.stringify(nesne));
      return true;
    }
    return false;
  }

  async function odayaBaglan(ad, odaAnahtari, wsAdresi) {
    el.girisHata.classList.add('gizli');
    durum.manuelCikisMi = false;
    durum.odaAnahtariHam = odaAnahtari;
    durum.sunucuWsAdresi = wsAdresi;
    durum.aesAnahtari = await window.BizBizeKripto.anahtarTuret(odaAnahtari);
    ayarlariKaydet();

    if (durum.ws) {
      try { durum.ws.close(); } catch {}
    }

    let ws;
    try {
      ws = new WebSocket(wsAdresi);
    } catch {
      girisHatasiGoster('Geçersiz sunucu adresi! Örn: ws://127.0.0.1:3456/ws');
      return;
    }

    durum.ws = ws;

    ws.onopen = () => {
      durum.bagliMi = true;
      wsGonder({
        tip: 'odaya-katil',
        ad,
        odaAnahtari,
        kullaniciKimlik: durum.kullaniciKimlik
      });
      sunucuPingDongusunuBaslat();
    };

    ws.onmessage = async (olay) => {
      let paket;
      try {
        paket = JSON.parse(olay.data);
      } catch {
        return;
      }
      await sunucuPaketiniIsle(paket);
    };

    ws.onerror = () => {
      if (!durum.bagliMi) {
        girisHatasiGoster('Sunucuya ulaşılamadı. Sunucunun açık olduğundan ve adresin doğru olduğundan emin ol.');
      }
    };

    ws.onclose = () => {
      durum.bagliMi = false;
      if (durum.pingSayaci) {
        clearInterval(durum.pingSayaci);
        durum.pingSayaci = null;
      }
      if (!durum.manuelCikisMi && el.anaEkran.classList.contains('aktif')) {
        el.baglantiTuruRozet.textContent = 'Yeniden Bağlanıyor...';
        clearTimeout(durum.yenidenBaglanmaSayaci);
        durum.yenidenBaglanmaSayaci = setTimeout(() => {
          odayaBaglan(ad, odaAnahtari, wsAdresi);
        }, 2000);
      }
    };
  }

  function girisHatasiGoster(mesaj) {
    el.girisHata.textContent = mesaj;
    el.girisHata.classList.remove('gizli');
  }

  function sunucuPingDongusunuBaslat() {
    if (durum.pingSayaci) clearInterval(durum.pingSayaci);
    const olc = () => {
      wsGonder({
        tip: 'sunucu-ping',
        istemciZamani: performance.now(),
        sonOlculenPingMs: durum.webrtcPingMs ?? durum.sunucuPingMs
      });
    };
    olc();
    durum.pingSayaci = setInterval(olc, 2500);
  }

  async function sunucuPaketiniIsle(paket) {
    switch (paket.tip) {
      case 'sunucu-pong': {
        if (typeof paket.istemciZamani === 'number') {
          durum.sunucuPingMs = Math.max(1, Math.round(performance.now() - paket.istemciZamani));
          if (!sesYoneticisi.sesliHattaMi || durum.webrtcPingMs === null) {
            pingMetrikleriniGuncelle(durum.sunucuPingMs, 0, 0, 'Sinyalizasyon Hazır', 'hazir');
          }
        }
        break;
      }

      case 'giris-reddedildi': {
        durum.manuelCikisMi = true;
        girisHatasiGoster(paket.sebep || 'Odaya giriş reddedildi.');
        break;
      }

      case 'giris-onaylandi': {
        durum.sen = paket.sen;
        durum.arkadas = paket.arkadas;
        durum.sunucuBilgisi = paket.sunucuBilgisi || durum.sunucuBilgisi;

        el.girisEkrani.classList.remove('aktif');
        el.anaEkran.classList.add('aktif');

        durum.mesajlar.clear();
        for (const m of paket.mesajlar || []) {
          await mesajiCozVeSakla(m);
        }
        mesajListesiniCiz(true);
        katilimciKartlariniGuncelle();

        // Yeniden bağlanmada önceden sesli hattaysak durumu geri bildir
        if (sesYoneticisi.sesliHattaMi) {
          sesDurumuSunucuyaBildir();
        }
        break;
      }

      case 'arkadas-katildi': {
        durum.arkadas = paket.arkadas;
        katilimciKartlariniGuncelle();
        bildirimGoster(`👋 ${paket.arkadas.ad} özel hatta bağlandı!`);
        break;
      }

      case 'arkadas-ayrildi': {
        const ayrilanAd = durum.arkadas?.ad || paket.ad || 'Arkadaşın';
        durum.arkadas = null;
        sesYoneticisi.peerBaglantisiniKapat();
        el.yaziyorCubugu.classList.add('gizli');
        katilimciKartlariniGuncelle();
        bildirimGoster(`${ayrilanAd} çevrimdışı oldu.`);
        break;
      }

      case 'arkadas-ping': {
        if (durum.arkadas) {
          durum.arkadas.pingMs = paket.pingMs;
          katilimciKartlariniGuncelle();
        }
        break;
      }

      case 'arkadas-ses-durumu': {
        const oncekiSes = durum.arkadas?.sesliHattaMi;
        durum.arkadas = paket.arkadas;
        katilimciKartlariniGuncelle();
        if (oncekiSes && !paket.arkadas.sesliHattaMi) {
          sesYoneticisi.peerBaglantisiniKapat();
        }
        break;
      }

      case 'webrtc-baslat': {
        if (sesYoneticisi.sesliHattaMi) {
          await sesYoneticisi.teklifOlusturVeGonder();
        }
        break;
      }

      case 'webrtc-teklif': {
        if (sesYoneticisi.sesliHattaMi) {
          await sesYoneticisi.teklifAlVeYanitla(paket.teklif);
        }
        break;
      }

      case 'webrtc-yanit': {
        await sesYoneticisi.yanitAl(paket.yanit);
        break;
      }

      case 'webrtc-aday': {
        await sesYoneticisi.buzAdayiEkle(paket.aday);
        break;
      }

      case 'sesli-arama-caldir': {
        sesYoneticisi.sentez.cagriZili();
        bildirimGoster(`🔔 ${paket.gonderenAd || 'Arkadaşın'} seni sesli hatta çağırıyor!`);
        break;
      }

      case 'yeni-mesaj': {
        const m = await mesajiCozVeSakla(paket.mesaj);
        const bendenMi = m.gonderenKimlik === durum.kullaniciKimlik;
        mesajListesiniCiz(true);

        if (!bendenMi) {
          el.yaziyorCubugu.classList.add('gizli');
          sesYoneticisi.sentez.mesajSesi();
          if (document.visibilityState === 'visible') {
            wsGonder({ tip: 'mesaj-okundu-bildir' });
          }
        }
        break;
      }

      case 'mesajlar-okundu': {
        let degisti = false;
        for (const kimlik of paket.mesajKimlikleri || []) {
          const mevcut = durum.mesajlar.get(kimlik);
          if (mevcut && mevcut.durum !== 'okundu') {
            mevcut.durum = 'okundu';
            degisti = true;
          }
        }
        if (degisti) mesajListesiniCiz(false);
        break;
      }

      case 'arkadas-yaziyor': {
        if (paket.yaziyorMu) {
          el.yaziyorMetni.textContent = `${paket.ad} yazıyor...`;
          el.yaziyorCubugu.classList.remove('gizli');
        } else {
          el.yaziyorCubugu.classList.add('gizli');
        }
        break;
      }

      case 'tepki-guncellendi': {
        const mevcut = durum.mesajlar.get(paket.mesajKimlik);
        if (mevcut) {
          mevcut.tepkiler = paket.tepkiler || {};
          mesajListesiniCiz(false);
        }
        break;
      }

      case 'mesaj-silindi': {
        if (durum.mesajlar.delete(paket.mesajKimlik)) {
          mesajListesiniCiz(false);
        }
        break;
      }

      // Masaüstü Arka Plan Oyun Kısayolu Köprüsü Komutları
      case 'global-kisayol': {
        if (paket.eylem === 'mikrofon-degistir') {
          mikrofonButonuTiklandi();
        } else if (paket.eylem === 'kulaklik-degistir') {
          kulaklikButonuTiklandi();
        } else if (paket.eylem === 'bas-konus') {
          sesYoneticisi.basKonusBasildi(Boolean(paket.aktif));
        }
        break;
      }
    }
  }

  // ==================== ARAYÜZ GÜNCELLEMELERİ ====================

  function katilimciKartlariniGuncelle() {
    if (durum.sen) {
      el.avatarSen.textContent = durum.sen.ad.slice(0, 1).toUpperCase();
      el.etiketSenAd.textContent = durum.sen.ad;
      el.etiketSenDurum.textContent = sesYoneticisi.sesliHattaMi
        ? (sesYoneticisi.ekranAkisi ? 'Sesli Hatta • 🖥️ Yayında' : 'Sesli Hatta • Bağlı')
        : 'Sohbette • Ses Kapalı';

      const ikonlar = [];
      if (sesYoneticisi.mikrofonKapaliMi) ikonlar.push('🔇');
      if (sesYoneticisi.kulaklikKapaliMi) ikonlar.push('🔕');
      if (sesYoneticisi.ekranAkisi) ikonlar.push('🖥️');
      el.durumIkonlariSen.textContent = ikonlar.join(' ');
    }

    if (durum.arkadas) {
      el.kisiSayaci.textContent = '2/2 Kişi';
      el.kartArkadas.classList.remove('pasif');
      el.kutuArkadasSes.classList.remove('gizli');
      el.avatarArkadas.textContent = durum.arkadas.ad.slice(0, 1).toUpperCase();
      el.etiketArkadasAd.textContent = durum.arkadas.ad;
      el.etiketArkadasDurum.textContent = durum.arkadas.sesliHattaMi
        ? (durum.arkadas.ekranPaylasiyorMu ? '🎧 Sesli Hatta • 🖥️ Ekran Paylaşıyor' : '🎧 Sesli Hatta • Konuşmaya Hazır')
        : 'Çevrimiçi • Sadece Yazışmada';

      if (typeof durum.arkadas.pingMs === 'number') {
        el.etiketArkadasPing.textContent = `${durum.arkadas.pingMs} ms`;
        el.etiketArkadasPing.classList.remove('gizli');
      } else {
        el.etiketArkadasPing.classList.add('gizli');
      }

      const arkIkon = [];
      if (durum.arkadas.mikrofonKapaliMi) arkIkon.push('🔇');
      if (durum.arkadas.kulaklikKapaliMi) arkIkon.push('🔕');
      if (durum.arkadas.ekranPaylasiyorMu) arkIkon.push('🖥️');
      el.durumIkonlariArkadas.textContent = arkIkon.join(' ');

      el.ustDurumNokta.className = 'nokta canli';
      el.sohbetBaslikAd.textContent = durum.arkadas.ad;
      el.sohbetAltDurum.textContent = durum.arkadas.sesliHattaMi
        ? '🟢 Çevrimiçi ve Sesli Hatta • 🔒 AES-256-GCM Şifreli'
        : '🟢 Çevrimiçi • 🔒 AES-256-GCM Şifreli';
    } else {
      el.kisiSayaci.textContent = '1/2 Kişi';
      el.kartArkadas.classList.add('pasif');
      el.kartArkadas.classList.remove('konusuyor');
      el.kutuArkadasSes.classList.add('gizli');
      el.avatarArkadas.textContent = '?';
      el.etiketArkadasAd.textContent = 'Arkadaşın Bekleniyor...';
      el.etiketArkadasDurum.textContent = 'Davet bilgisini göndererek çağır';
      el.etiketArkadasPing.classList.add('gizli');
      el.durumIkonlariArkadas.textContent = '';

      el.ustDurumNokta.className = 'nokta gri';
      el.sohbetBaslikAd.textContent = 'Özel Birebir Sohbet';
      el.sohbetAltDurum.textContent = '🔒 Uçtan uca AES-256-GCM şifreli • Arkadaşın çevrimdışıyken yazdıkların o gelince iletilir';
    }
  }

  function pingMetrikleriniGuncelle(pingMs, jitterMs, kayipYuzde, turEtiketi) {
    if (typeof pingMs === 'number') {
      el.metrikPing.textContent = `${pingMs} ms`;
      el.metrikPing.className = 'metrik-deger ' + (pingMs <= 30 ? '' : pingMs <= 70 ? 'orta' : 'yuksek');
    } else {
      el.metrikPing.textContent = '-- ms';
      el.metrikPing.className = 'metrik-deger';
    }

    el.metrikJitter.textContent = `${jitterMs ?? 0} ms`;
    el.metrikKayip.textContent = `%${kayipYuzde ?? 0}`;
    if (turEtiketi && turEtiketi !== '-') {
      el.baglantiTuruRozet.textContent = turEtiketi;
    }
    miniPencereGuncelle({ pingMs });
  }

  function sesDurumuSunucuyaBildir() {
    wsGonder({
      tip: 'ses-durumu-guncelle',
      sesliHattaMi: sesYoneticisi.sesliHattaMi,
      mikrofonKapaliMi: sesYoneticisi.mikrofonKapaliMi,
      kulaklikKapaliMi: sesYoneticisi.kulaklikKapaliMi,
      ekranPaylasiyorMu: Boolean(sesYoneticisi.ekranAkisi)
    });
    katilimciKartlariniGuncelle();
  }

  function ekranPaylasButonuGuncelle() {
    el.btnEkranPaylas.disabled = !sesYoneticisi.sesliHattaMi;
    el.btnEkranPaylas.textContent = sesYoneticisi.ekranAkisi ? '⏹️ Yayını Durdur' : '🖥️ Ekran Paylaş';
  }

  function konusmaModuEtiketiGuncelle() {
    if (sesYoneticisi.basKonusModuMu) {
      el.etiketKonusmaModu.textContent = `⌨️ Bas-Konuş (${durum.pttTusu})`;
      el.seviyeEsikCizgisi.classList.add('gizli');
    } else {
      el.etiketKonusmaModu.textContent = '🎙️ Otomatik Ses Algılama';
      el.seviyeEsikCizgisi.classList.remove('gizli');
    }
  }

  // ==================== WHATSAPP TARZI MESAJLAŞMA ====================

  async function mesajiCozVeSakla(hamMesaj) {
    const kopya = { ...hamMesaj };
    if (kopya.sifreliMi && kopya.icerik) {
      kopya.cozulmusIcerik = await window.BizBizeKripto.metinCoz(kopya.icerik, durum.aesAnahtari);
    } else {
      kopya.cozulmusIcerik = kopya.icerik || '';
    }
    if (kopya.yanit && kopya.sifreliMi && kopya.yanit.ozet) {
      kopya.yanit = {
        ...kopya.yanit,
        ozet: await window.BizBizeKripto.metinCoz(kopya.yanit.ozet, durum.aesAnahtari)
      };
    }
    durum.mesajlar.set(kopya.kimlik, kopya);
    return kopya;
  }

  function mesajListesiniCiz(altaKaydir = false) {
    const tumMesajlar = Array.from(durum.mesajlar.values()).sort(
      (a, b) => a.olusturulmaZamani - b.olusturulmaZamani
    );

    const aranan = durum.aramaMetni.trim().toLocaleLowerCase('tr-TR');
    const filtrelenmis = aranan
      ? tumMesajlar.filter((m) =>
          (m.cozulmusIcerik || '').toLocaleLowerCase('tr-TR').includes(aranan) ||
          (m.dosyaAdi || '').toLocaleLowerCase('tr-TR').includes(aranan)
        )
      : tumMesajlar;

    el.mesajListesi.innerHTML = '';
    if (filtrelenmis.length === 0) {
      el.mesajListesi.appendChild(el.bosSohbetBilgisi);
      el.bosSohbetBilgisi.classList.remove('gizli');
      return;
    }

    let sonTarihEtiketi = '';

    for (const m of filtrelenmis) {
      const tarihEtiketi = tarihBasligiFormatla(m.olusturulmaZamani);
      if (tarihEtiketi !== sonTarihEtiketi) {
        sonTarihEtiketi = tarihEtiketi;
        const ayrac = document.createElement('div');
        ayrac.className = 'tarih-ayraci';
        ayrac.textContent = tarihEtiketi;
        el.mesajListesi.appendChild(ayrac);
      }

      const bendenMi = m.gonderenKimlik === durum.kullaniciKimlik;
      const satir = document.createElement('div');
      satir.className = `mesaj-satiri ${bendenMi ? 'sen' : 'arkadas'}`;

      const balon = document.createElement('div');
      balon.className = 'mesaj-balonu';

      // Yanıt (Alıntı) Kutusu
      if (m.yanit) {
        const alinti = document.createElement('div');
        alinti.className = 'alinti-kutu';
        const alintiBaslik = document.createElement('strong');
        alintiBaslik.textContent = m.yanit.gonderen || 'Mesaj';
        const alintiMetin = document.createElement('span');
        alintiMetin.textContent = m.yanit.ozet || '';
        alinti.append(alintiBaslik, alintiMetin);
        balon.appendChild(alinti);
      }

      // Resim veya Dosya İçeriği
      if (m.tur === 'resim' && m.dosyaVeri) {
        const img = document.createElement('img');
        img.className = 'mesaj-resim';
        img.src = m.dosyaVeri;
        img.alt = m.dosyaAdi || 'Görsel';
        img.addEventListener('click', () => {
          el.buyukResim.src = m.dosyaVeri;
          el.resimModal.classList.remove('gizli');
        });
        balon.appendChild(img);
      } else if (m.tur === 'dosya' && m.dosyaVeri) {
        const dosyaBag = document.createElement('a');
        dosyaBag.className = 'mesaj-dosya-karti';
        dosyaBag.href = m.dosyaVeri;
        dosyaBag.download = m.dosyaAdi || 'dosya';
        dosyaBag.textContent = `📄 ${m.dosyaAdi || 'Dosya'} (${boyutFormatla(m.dosyaBoyutu)}) — İndir`;
        balon.appendChild(dosyaBag);
      }

      if (m.cozulmusIcerik) {
        const metinDiv = document.createElement('div');
        metinDiv.className = 'mesaj-metni';
        metinDiv.textContent = m.cozulmusIcerik;
        balon.appendChild(metinDiv);
      }

      // Alt Bilgi: Saat + WhatsApp İletildi (✓) / Okundu (✓✓ Mavi Tık)
      const altBilgi = document.createElement('div');
      altBilgi.className = 'mesaj-alt-bilgi';
      const saatSpan = document.createElement('span');
      saatSpan.textContent = saatFormatla(m.olusturulmaZamani);
      altBilgi.appendChild(saatSpan);

      if (bendenMi) {
        const tikSpan = document.createElement('span');
        const okunduMu = m.durum === 'okundu';
        tikSpan.className = `okundu-tik ${okunduMu ? 'mavi' : ''}`;
        tikSpan.textContent = okunduMu ? '✓✓' : '✓';
        tikSpan.title = okunduMu ? 'Okundu' : 'İletildi';
        altBilgi.appendChild(tikSpan);
      }

      balon.appendChild(altBilgi);
      satir.appendChild(balon);

      // Mevcut Tepkiler
      const tepkiAnahtarlari = Object.keys(m.tepkiler || {});
      if (tepkiAnahtarlari.length > 0) {
        const tepkiSatiri = document.createElement('div');
        tepkiSatiri.className = 'tepki-satiri';
        for (const emoji of tepkiAnahtarlari) {
          const kisiler = m.tepkiler[emoji];
          if (!Array.isArray(kisiler) || kisiler.length === 0) continue;
          const rozet = document.createElement('button');
          rozet.type = 'button';
          rozet.className = 'tepki-etiketi';
          rozet.textContent = `${emoji} ${kisiler.length}`;
          rozet.title = kisiler.join(', ');
          rozet.addEventListener('click', () => {
            wsGonder({ tip: 'mesaj-tepki', mesajKimlik: m.kimlik, emoji });
          });
          tepkiSatiri.appendChild(rozet);
        }
        satir.appendChild(tepkiSatiri);
      }

      // Mesaj Üzeri Hızlı Aksiyonlar (Yanıtla, Tepki, Sil)
      const aksiyonCubugu = document.createElement('div');
      aksiyonCubugu.className = 'mesaj-aksiyon-cubugu';

      const btnYanitla = document.createElement('button');
      btnYanitla.type = 'button';
      btnYanitla.textContent = '↩ Yanıtla';
      btnYanitla.addEventListener('click', () => yanitSec(m));
      aksiyonCubugu.appendChild(btnYanitla);

      for (const hizliEmoji of ['👍', '❤️', '😂', '🔥', '🎮']) {
        const btnTepki = document.createElement('button');
        btnTepki.type = 'button';
        btnTepki.textContent = hizliEmoji;
        btnTepki.addEventListener('click', () => {
          wsGonder({ tip: 'mesaj-tepki', mesajKimlik: m.kimlik, emoji: hizliEmoji });
        });
        aksiyonCubugu.appendChild(btnTepki);
      }

      if (bendenMi) {
        const btnSil = document.createElement('button');
        btnSil.type = 'button';
        btnSil.textContent = '🗑️';
        btnSil.title = 'Mesajı Sil';
        btnSil.addEventListener('click', () => {
          wsGonder({ tip: 'mesaj-sil', mesajKimlik: m.kimlik });
        });
        aksiyonCubugu.appendChild(btnSil);
      }

      satir.appendChild(aksiyonCubugu);
      el.mesajListesi.appendChild(satir);
    }

    if (altaKaydir) {
      el.mesajListesi.scrollTop = el.mesajListesi.scrollHeight;
    }
  }

  function yanitSec(mesaj) {
    const hamOzet = mesaj.cozulmusIcerik || (mesaj.tur === 'resim' ? '📷 Görsel' : `📄 ${mesaj.dosyaAdi || 'Dosya'}`);
    durum.aktifYanit = {
      kimlik: mesaj.kimlik,
      gonderen: mesaj.gonderenAd,
      ozet: hamOzet.slice(0, 120)
    };
    el.yanitHedefAd.textContent = `${mesaj.gonderenAd} adlı kişiye yanıt:`;
    el.yanitHedefOzet.textContent = durum.aktifYanit.ozet;
    el.yanitOnizlemeCubugu.classList.remove('gizli');
    el.girdiMesaj.focus();
  }

  function yanitTemizle() {
    durum.aktifYanit = null;
    el.yanitOnizlemeCubugu.classList.add('gizli');
  }

  async function metinMesajiGonder() {
    const hamMetin = el.girdiMesaj.value.trim();
    if (!hamMetin || !durum.bagliMi) return;

    const sifreliPaketi = await window.BizBizeKripto.metinSifrele(hamMetin, durum.aesAnahtari);
    let sifreliYanit = null;
    if (durum.aktifYanit) {
      const sifreliOzet = await window.BizBizeKripto.metinSifrele(durum.aktifYanit.ozet, durum.aesAnahtari);
      sifreliYanit = {
        kimlik: durum.aktifYanit.kimlik,
        gonderen: durum.aktifYanit.gonderen,
        ozet: sifreliOzet.icerik
      };
    }

    wsGonder({
      tip: 'mesaj-gonder',
      tur: 'metin',
      icerik: sifreliPaketi.icerik,
      sifreliMi: sifreliPaketi.sifreliMi,
      yanit: sifreliYanit
    });

    el.girdiMesaj.value = '';
    el.girdiMesaj.style.height = 'auto';
    yanitTemizle();
    yaziyorDurumuGonder(false);
  }

  function dosyaOkuVeGonder(dosya) {
    if (!dosya) return;
    if (dosya.size > MAKS_DOSYA_BOYUTU) {
      bildirimGoster('⚠️ Dosya boyutu en fazla 8 MB olabilir.');
      return;
    }

    const okuyucu = new FileReader();
    okuyucu.onload = async () => {
      const veriUrl = String(okuyucu.result || '');
      const resimMi = dosya.type.startsWith('image/');
      const aciklamaMetni = el.girdiMesaj.value.trim();
      const sifreliAciklama = aciklamaMetni
        ? await window.BizBizeKripto.metinSifrele(aciklamaMetni, durum.aesAnahtari)
        : { icerik: '', sifreliMi: Boolean(durum.aesAnahtari) };

      wsGonder({
        tip: 'mesaj-gonder',
        tur: resimMi ? 'resim' : 'dosya',
        icerik: sifreliAciklama.icerik,
        sifreliMi: sifreliAciklama.sifreliMi,
        dosyaAdi: dosya.name,
        dosyaBoyutu: dosya.size,
        dosyaVeri: veriUrl
      });

      el.girdiMesaj.value = '';
      yanitTemizle();
    };
    okuyucu.readAsDataURL(dosya);
  }

  function yaziyorDurumuGonder(aktifMi) {
    if (durum.yerelYaziyorGonderildiMi === aktifMi) return;
    durum.yerelYaziyorGonderildiMi = aktifMi;
    wsGonder({ tip: 'yaziyor', yaziyorMu: aktifMi });
  }

  // ==================== SES KONTROLLERİ & MİNİ OYUN PENCERESİ ====================

  function mikrofonButonuTiklandi() {
    const kapali = sesYoneticisi.mikrofonDurumuDegistir();
    el.btnMikrofon.classList.toggle('kapali', kapali);
    el.ikonMikrofon.textContent = kapali ? '🔇' : '🎙️';
    sesDurumuSunucuyaBildir();
  }

  function kulaklikButonuTiklandi() {
    const kapali = sesYoneticisi.kulaklikDurumuDegistir();
    el.btnKulaklik.classList.toggle('kapali', kapali);
    el.ikonKulaklik.textContent = kapali ? '🔕' : '🎧';
    el.btnMikrofon.classList.toggle('kapali', sesYoneticisi.mikrofonKapaliMi);
    el.ikonMikrofon.textContent = sesYoneticisi.mikrofonKapaliMi ? '🔇' : '🎙️';
    sesDurumuSunucuyaBildir();
  }

  async function miniOyunPenceresiAc() {
    // Bağımsız BizBize.exe masaüstü uygulamasındaysak gerçek her zaman üstte şeffaf Overlay penceresini aç!
    if (window.BizBizeMasaustu?.bagimsizUygulamaMi) {
      const acildiMi = await window.BizBizeMasaustu.oyunOverlayDegistir();
      if (acildiMi) {
        window.BizBizeMasaustu.oyunOverlayVeriGonder({
          pingMs: durum.webrtcPingMs ?? durum.sunucuPingMs,
          arkadasAd: durum.arkadas?.ad || 'Arkadaş'
        });
        bildirimGoster('🪟 Oyun üstü şeffaf mini gösterge açıldı (sol üst köşede).');
      } else {
        bildirimGoster('🪟 Oyun üstü mini gösterge kapatıldı.');
      }
      return;
    }

    if (!('documentPictureInPicture' in window)) {
      bildirimGoster('Bu tarayıcıda her zaman üstte PiP penceresi desteklenmiyor.');
      return;
    }
    try {
      const pip = await window.documentPictureInPicture.requestWindow({
        width: 290,
        height: 118
      });
      durum.miniPencere = pip;
      pip.document.body.style.cssText =
        'margin:0;background:#0b0e14;color:#f1f5f9;font-family:Segoe UI,sans-serif;padding:10px 12px;display:flex;flex-direction:column;justify-content:space-between;user-select:none;';
      pip.document.body.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;">
          <strong style="color:#34d399;">⚡ BizBize Oyun Modu</strong>
          <span id="pip-ping" style="font-weight:700;color:#38bdf8;">-- ms</span>
        </div>
        <div style="display:flex;gap:10px;align-items:center;font-size:12.5px;">
          <span id="pip-sen" style="padding:4px 8px;border-radius:8px;background:#181f2e;">🎙️ Sen</span>
          <span id="pip-arkadas" style="padding:4px 8px;border-radius:8px;background:#181f2e;">🎧 ${durum.arkadas ? durum.arkadas.ad : 'Arkadaş'}</span>
        </div>
        <div style="display:flex;gap:6px;">
          <button id="pip-mik" style="flex:1;background:#1e293b;color:#fff;border:none;padding:5px;border-radius:6px;cursor:pointer;font-size:11px;">Mikrofon (F9)</button>
          <button id="pip-kul" style="flex:1;background:#1e293b;color:#fff;border:none;padding:5px;border-radius:6px;cursor:pointer;font-size:11px;">Kulaklık (F10)</button>
        </div>
      `;
      pip.document.getElementById('pip-mik').onclick = () => mikrofonButonuTiklandi();
      pip.document.getElementById('pip-kul').onclick = () => kulaklikButonuTiklandi();
      pip.addEventListener('pagehide', () => { durum.miniPencere = null; });
    } catch {}
  }

  function miniPencereGuncelle(bilgi) {
    if (window.BizBizeMasaustu?.bagimsizUygulamaMi) {
      window.BizBizeMasaustu.oyunOverlayVeriGonder({
        ...bilgi,
        arkadasAd: durum.arkadas?.ad || 'Arkadaş'
      });
    }
    if (!durum.miniPencere || durum.miniPencere.closed) return;
    const d = durum.miniPencere.document;
    if (typeof bilgi.pingMs === 'number') {
      const p = d.getElementById('pip-ping');
      if (p) p.textContent = `${bilgi.pingMs} ms`;
    }
    if ('senKonusuyor' in bilgi) {
      const s = d.getElementById('pip-sen');
      if (s) s.style.boxShadow = bilgi.senKonusuyor ? '0 0 0 2px #34d399' : 'none';
    }
    if ('arkadasKonusuyor' in bilgi) {
      const a = d.getElementById('pip-arkadas');
      if (a) {
        a.textContent = `🎧 ${durum.arkadas ? durum.arkadas.ad : 'Arkadaş'}`;
        a.style.boxShadow = bilgi.arkadasKonusuyor ? '0 0 0 2px #34d399' : 'none';
      }
    }
  }

  function davetBilgisiniKopyala() {
    const anahtar = el.girdiAnahtar.value.trim() || durum.odaAnahtariHam;
    let paylasilacakAdres = el.girdiSunucu.value.trim() || durum.sunucuWsAdresi;

    if (durum.sunucuBilgisi?.yerelAdresler?.length > 0 && paylasilacakAdres.includes('127.0.0.1')) {
      const ip = durum.sunucuBilgisi.yerelAdresler[0].ip;
      const port = durum.sunucuBilgisi.port;
      paylasilacakAdres = `ws://${ip}:${port}/ws`;
    }

    const metin = [
      '⚡ BizBize — Özel 2 Kişilik Ses & Sohbet Daveti',
      `• Bağlantı Sunucusu: ${paylasilacakAdres}`,
      `• Özel Oda Anahtarı: ${anahtar || '(Henüz belirlenmedi)'}`
    ].join('\n');

    navigator.clipboard.writeText(metin).then(() => {
      bildirimGoster('📋 Davet bilgileri panoya kopyalandı! Arkadaşına gönderebilirsin.');
    }).catch(() => {
      bildirimGoster('Davet: ' + paylasilacakAdres);
    });
  }

  // ==================== OLAY DİNLEYİCİLERİ ====================

  el.btnAnahtarGoster.addEventListener('click', () => {
    el.girdiAnahtar.type = el.girdiAnahtar.type === 'password' ? 'text' : 'password';
  });

  el.btnAnahtarUret.addEventListener('click', () => {
    const parcalar = ['kurt', 'kartal', 'firtina', 'gece', 'kalkan', 'simsek', 'ates', 'buz'];
    const sec1 = parcalar[Math.floor(Math.random() * parcalar.length)];
    const sec2 = parcalar[Math.floor(Math.random() * parcalar.length)];
    const sayi = Math.floor(1000 + Math.random() * 9000);
    el.girdiAnahtar.type = 'text';
    el.girdiAnahtar.value = `${sec1}-${sec2}-${sayi}`;
  });

  el.btnDavetKopyala.addEventListener('click', davetBilgisiniKopyala);
  el.btnBaglantiBilgi.addEventListener('click', davetBilgisiniKopyala);

  el.girisFormu.addEventListener('submit', (e) => {
    e.preventDefault();
    const ad = el.girdiAd.value.trim();
    const anahtar = el.girdiAnahtar.value.trim();
    const sunucu = el.girdiSunucu.value.trim() || varsayilanWsAdresi();
    odayaBaglan(ad, anahtar, sunucu);
  });

  el.btnCikis.addEventListener('click', () => {
    durum.manuelCikisMi = true;
    sesYoneticisi.sesliHattanAyril();
    if (durum.ws) durum.ws.close();
    el.anaEkran.classList.remove('aktif');
    el.girisEkrani.classList.add('aktif');
  });

  el.btnMiniPencere.addEventListener('click', miniOyunPenceresiAc);

  el.btnSesKatil.addEventListener('click', async () => {
    if (!sesYoneticisi.sesliHattaMi) {
      try {
        await sesYoneticisi.sesliHattaKatil();
        el.btnSesKatil.textContent = '☎️ Sesli Hattan Ayrıl';
        el.btnSesKatil.className = 'ses-ana-btn ayril';
        ekranPaylasButonuGuncelle();
        sesDurumuSunucuyaBildir();
      } catch {
        bildirimGoster('⚠️ Mikrofon izni alınamadı! Lütfen mikrofon erişimine izin ver.');
      }
    } else {
      sesYoneticisi.sesliHattanAyril();
      el.btnSesKatil.textContent = '🎧 Sesli Hatta Katıl';
      el.btnSesKatil.className = 'ses-ana-btn katil';
      ekranPaylasButonuGuncelle();
      sesDurumuSunucuyaBildir();
    }
  });

  el.btnArkadasiCaldir.addEventListener('click', () => {
    if (!durum.arkadas) {
      bildirimGoster('Arkadaşın henüz çevrimiçi değil.');
      return;
    }
    wsGonder({ tip: 'sesli-arama-caldir' });
    sesYoneticisi.sentez.cagriZili();
    bildirimGoster(`🔔 ${durum.arkadas.ad} çağrılıyor...`);
  });

  el.btnEkranPaylas.addEventListener('click', async () => {
    if (sesYoneticisi.ekranAkisi) {
      sesYoneticisi.ekranPaylasiminiDurdur();
      ekranPaylasButonuGuncelle();
      sesDurumuSunucuyaBildir();
    } else {
      try {
        const basarili = await sesYoneticisi.ekranPaylasiminiBaslat();
        if (basarili) {
          ekranPaylasButonuGuncelle();
          sesDurumuSunucuyaBildir();
        }
      } catch {}
    }
  });

  el.btnYayinTamEkran.addEventListener('click', () => {
    el.uzakEkranVideo.requestFullscreen?.().catch(() => {});
  });

  el.btnYayinGizle.addEventListener('click', () => {
    el.ekranYayiniPaneli.classList.add('gizli');
  });

  el.btnMikrofon.addEventListener('click', mikrofonButonuTiklandi);
  el.btnKulaklik.addEventListener('click', kulaklikButonuTiklandi);

  el.kaydiriciArkadasSes.addEventListener('input', () => {
    const yuzde = Number(el.kaydiriciArkadasSes.value);
    el.degerArkadasSes.textContent = `%${yuzde}`;
    sesYoneticisi.arkadasSesSeviyesiAyarla(yuzde);
  });

  // Mesajlaşma Olayları
  el.mesajFormu.addEventListener('submit', (e) => {
    e.preventDefault();
    metinMesajiGonder();
  });

  el.girdiMesaj.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      metinMesajiGonder();
    }
  });

  el.girdiMesaj.addEventListener('input', () => {
    el.girdiMesaj.style.height = 'auto';
    el.girdiMesaj.style.height = `${Math.min(120, el.girdiMesaj.scrollHeight)}px`;

    yaziyorDurumuGonder(el.girdiMesaj.value.trim().length > 0);
    clearTimeout(durum.yaziyorZamanlayici);
    durum.yaziyorZamanlayici = setTimeout(() => yaziyorDurumuGonder(false), 2200);
  });

  // Panodan doğrudan ekran görüntüsü (Ctrl+V) yapıştırma
  el.girdiMesaj.addEventListener('paste', (e) => {
    const ogeler = e.clipboardData?.items || [];
    for (const oge of ogeler) {
      if (oge.kind === 'file') {
        const dosya = oge.getAsFile();
        if (dosya) {
          e.preventDefault();
          dosyaOkuVeGonder(dosya);
          return;
        }
      }
    }
  });

  el.btnYanitIptal.addEventListener('click', yanitTemizle);

  el.btnDosyaEkle.addEventListener('click', () => el.girdiDosya.click());
  el.girdiDosya.addEventListener('change', () => {
    if (el.girdiDosya.files?.[0]) {
      dosyaOkuVeGonder(el.girdiDosya.files[0]);
      el.girdiDosya.value = '';
    }
  });

  el.btnEmojiAc.addEventListener('click', () => {
    el.emojiCekmecesi.classList.toggle('gizli');
  });

  for (const dugme of document.querySelectorAll('.emoji-sec')) {
    dugme.addEventListener('click', () => {
      el.girdiMesaj.value += dugme.textContent;
      el.emojiCekmecesi.classList.add('gizli');
      el.girdiMesaj.focus();
    });
  }

  el.girdiMesajAra.addEventListener('input', () => {
    durum.aramaMetni = el.girdiMesajAra.value;
    mesajListesiniCiz(false);
  });

  // Sürükle ve Bırak Dosya Paylaşımı
  el.surukleBirakAlani.addEventListener('dragover', (e) => {
    e.preventDefault();
    el.surukleKaplama.classList.remove('gizli');
  });
  el.surukleKaplama.addEventListener('dragleave', () => {
    el.surukleKaplama.classList.add('gizli');
  });
  el.surukleBirakAlani.addEventListener('drop', (e) => {
    e.preventDefault();
    el.surukleKaplama.classList.add('gizli');
    const dosya = e.dataTransfer?.files?.[0];
    if (dosya) dosyaOkuVeGonder(dosya);
  });

  // Sekme tekrar görünür olunca okunmamış mesajları otomatik okundu (✓✓) yap
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && durum.bagliMi) {
      wsGonder({ tip: 'mesaj-okundu-bildir' });
    }
  });

  // Ayarlar Penceresi
  el.btnAyarlar.addEventListener('click', async () => {
    const { girisler, cikislar } = await sesYoneticisi.cihazlariListele();
    el.secimGirisCihazi.innerHTML = '<option value="">Varsayılan Mikrofon</option>';
    for (const c of girisler) {
      const opt = document.createElement('option');
      opt.value = c.deviceId;
      opt.textContent = c.label || `Mikrofon (${c.deviceId.slice(0, 6)})`;
      if (c.deviceId === sesYoneticisi.ayarlar.girisCihazId) opt.selected = true;
      el.secimGirisCihazi.appendChild(opt);
    }

    el.secimCikisCihazi.innerHTML = '<option value="">Varsayılan Kulaklık / Hoparlör</option>';
    for (const c of cikislar) {
      const opt = document.createElement('option');
      opt.value = c.deviceId;
      opt.textContent = c.label || `Çıkış Cihazı (${c.deviceId.slice(0, 6)})`;
      if (c.deviceId === sesYoneticisi.ayarlar.cikisCihazId) opt.selected = true;
      el.secimCikisCihazi.appendChild(opt);
    }

    el.ayarlarModal.classList.remove('gizli');
  });

  el.btnAyarlarKapat.addEventListener('click', () => el.ayarlarModal.classList.add('gizli'));

  for (const radyo of document.querySelectorAll('input[name="konusma-modu"]')) {
    radyo.addEventListener('change', () => {
      const pttMi = radyo.value === 'ptt' && radyo.checked;
      el.alanVadEsigi.classList.toggle('gizli', pttMi);
      el.alanPttTusu.classList.toggle('gizli', !pttMi);
    });
  }

  el.kaydiriciVadEsigi.addEventListener('input', () => {
    const esik = Number(el.kaydiriciVadEsigi.value);
    el.degerVadEsigi.textContent = `%${esik}`;
    el.seviyeEsikCizgisi.style.left = `${esik}%`;
    sesYoneticisi.vadEsigi = esik;
  });

  el.btnPttAta.addEventListener('click', () => {
    durum.tusAtamaBekleniyorMu = true;
    el.btnPttAta.textContent = 'Bir Tuşa Bas...';
  });

  el.btnAyarlarKaydet.addEventListener('click', async () => {
    const secilenMod = document.querySelector('input[name="konusma-modu"]:checked')?.value;
    sesYoneticisi.basKonusModuMu = secilenMod === 'ptt';
    sesYoneticisi.ayarlar.girisCihazId = el.secimGirisCihazi.value;
    sesYoneticisi.ayarlar.cikisCihazId = el.secimCikisCihazi.value;
    sesYoneticisi.ayarlar.gurultuAzaltma = el.onayGurultu.checked;
    sesYoneticisi.ayarlar.yankiEngelleme = el.onayYanki.checked;
    sesYoneticisi.ayarlar.otomatikKazanc = el.onayKazanc.checked;

    konusmaModuEtiketiGuncelle();
    ayarlariKaydet();
    el.ayarlarModal.classList.add('gizli');

    // Sesli hattaysak yeni cihaz/filtre ayarlarını canlı uygula
    if (sesYoneticisi.sesliHattaMi) {
      sesYoneticisi.sesliHattanAyril();
      await sesYoneticisi.sesliHattaKatil();
      sesDurumuSunucuyaBildir();
    }
    bildirimGoster('✅ Ses ve oyun ayarları kaydedildi.');
  });

  el.btnResimKapat.addEventListener('click', () => el.resimModal.classList.add('gizli'));

  // Pencere İçi Klavye Kısayolları (F9, F10, Ctrl+Shift+M/D ve Bas-Konuş)
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      el.ayarlarModal.classList.add('gizli');
      el.resimModal.classList.add('gizli');
      el.emojiCekmecesi.classList.add('gizli');
    }

    if (durum.tusAtamaBekleniyorMu) {
      e.preventDefault();
      durum.pttTusu = e.code;
      el.girdiPttTusu.value = e.code;
      el.btnPttAta.textContent = 'Tuş Ata';
      durum.tusAtamaBekleniyorMu = false;
      return;
    }

    if (e.key === 'F9' || (e.ctrlKey && e.shiftKey && e.code === 'KeyM')) {
      e.preventDefault();
      mikrofonButonuTiklandi();
      return;
    }

    if (e.key === 'F10' || (e.ctrlKey && e.shiftKey && e.code === 'KeyD')) {
      e.preventDefault();
      kulaklikButonuTiklandi();
      return;
    }

    // Yazı yazarken harf tuşunun Bas-Konuş tetiklemesini önle
    const yaziAlanindaMi = ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName);
    if (!yaziAlanindaMi && sesYoneticisi.basKonusModuMu && e.code === durum.pttTusu) {
      sesYoneticisi.basKonusBasildi(true);
    }
  });

  window.addEventListener('keyup', (e) => {
    if (sesYoneticisi.basKonusModuMu && e.code === durum.pttTusu) {
      sesYoneticisi.basKonusBasildi(false);
    }
  });

  // Bağımsız masaüstü uygulaması özel başlık çubuğunu etkinleştir
  if (window.BizBizeMasaustu?.bagimsizUygulamaMi) {
    const baslikCubugu = document.getElementById('masaustu-baslik-cubugu');
    baslikCubugu?.classList.remove('gizli');
    document.getElementById('pencere-kucult')?.addEventListener('click', () => window.BizBizeMasaustu.pencereKucult());
    document.getElementById('pencere-buyut')?.addEventListener('click', () => window.BizBizeMasaustu.pencereBuyutKucult());
    document.getElementById('pencere-kapat')?.addEventListener('click', () => window.BizBizeMasaustu.pencereTepsiyeGizle());
  }

  ayarlariYukle();
})();
