'use strict';

/**
 * BizBize Oyun Odaklı Ultra Düşük Pingli P2P Ses ve Ekran Paylaşım Motoru
 *
 * Mimari Özellikler:
 * 1. Ses trafiği sunucudan GEÇMEZ; WebRTC ICE/UDP ile doğrudan iki PC arasında akar.
 * 2. Opus kodeği SDP üzerinde ptime=10 (10ms çerçeve), usedtx=1 (sessizlikte sıfır paket),
 *    useinbandfec=1 (paket kaybı telafisi) ve 96 kbps net ses ile zorlanır.
 * 3. Alıcı playoutDelayHint = 0 ile tampon gecikmesi minimuma indirilir.
 * 4. Mekanik klavye ve fan gürültüsünü kesen 85 Hz Yüksek Geçiren Filtre + Gürültü Kapısı + Bas-Konuş.
 */
window.BizBizeSesMotoru = (() => {
  const VARSAYILAN_BUZ_SUNUCULARI = [
    { urls: 'stun:stun.cloudflare.com:3478' },
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ];

  /**
   * SDP içindeki Opus satırını oyun içi ultra düşük gecikme parametreleriyle optimize eder.
   */
  function opusDusukGecikmeSdpUygula(sdp) {
    if (!sdp || typeof sdp !== 'string') return sdp;
    const satirlar = sdp.split('\r\n');
    let opusYukTipi = null;

    for (const satir of satirlar) {
      const eslesme = satir.match(/^a=rtpmap:(\d+)\s+opus\/48000\/2/i);
      if (eslesme) {
        opusYukTipi = eslesme[1];
        break;
      }
    }

    if (!opusYukTipi) return sdp;

    const hedefAyarlar = 'minptime=10;ptime=10;useinbandfec=1;usedtx=1;stereo=0;sprop-stereo=0;maxaveragebitrate=96000;cbr=0';
    let fmtpBulundu = false;

    const yeniSatirlar = satirlar.map((satir) => {
      if (satir.startsWith(`a=fmtp:${opusYukTipi} `)) {
        fmtpBulundu = true;
        return `a=fmtp:${opusYukTipi} ${hedefAyarlar}`;
      }
      return satir;
    });

    if (!fmtpBulundu) {
      const indeks = yeniSatirlar.findIndex((s) => s.startsWith(`a=rtpmap:${opusYukTipi} `));
      if (indeks >= 0) {
        yeniSatirlar.splice(indeks + 1, 0, `a=fmtp:${opusYukTipi} ${hedefAyarlar}`);
      }
    }

    // Ses paketi süresini açıkça 10ms olarak bildir
    if (!yeniSatirlar.some((s) => s.startsWith('a=ptime:'))) {
      const sesIndeksi = yeniSatirlar.findIndex((s) => s.startsWith('m=audio '));
      if (sesIndeksi >= 0) {
        yeniSatirlar.splice(sesIndeksi + 1, 0, 'a=ptime:10', 'a=maxptime:20');
      }
    }

    return yeniSatirlar.join('\r\n');
  }

  /**
   * Harici ses dosyası gerektirmeyen temiz oyun içi bildirim tonları.
   */
  class BildirimSentezleyici {
    constructor() {
      this.baglam = null;
    }

    _baglamGetir() {
      if (!this.baglam) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.baglam = new AudioCtx({ latencyHint: 'interactive' });
        }
      }
      if (this.baglam && this.baglam.state === 'suspended') {
        this.baglam.resume().catch(() => {});
      }
      return this.baglam;
    }

    tonCal(notalar) {
      const ctx = this._baglamGetir();
      if (!ctx) return;
      const baslangic = ctx.currentTime;
      for (const n of notalar) {
        const osc = ctx.createOscillator();
        const kazanc = ctx.createGain();
        osc.type = n.tip || 'sine';
        osc.frequency.setValueAtTime(n.frekans, baslangic + n.gecikme);
        kazanc.gain.setValueAtTime(0.0001, baslangic + n.gecikme);
        kazanc.gain.exponentialRampToValueAtTime(n.seviye || 0.08, baslangic + n.gecikme + 0.015);
        kazanc.gain.exponentialRampToValueAtTime(0.0001, baslangic + n.gecikme + n.sure);
        osc.connect(kazanc);
        kazanc.connect(ctx.destination);
        osc.start(baslangic + n.gecikme);
        osc.stop(baslangic + n.gecikme + n.sure + 0.02);
      }
    }

    katilmaSesi() {
      this.tonCal([
        { frekans: 523.25, gecikme: 0, sure: 0.09, seviye: 0.08 },
        { frekans: 659.25, gecikme: 0.08, sure: 0.14, seviye: 0.09 }
      ]);
    }

    ayrilmaSesi() {
      this.tonCal([
        { frekans: 587.33, gecikme: 0, sure: 0.09, seviye: 0.07 },
        { frekans: 392.0, gecikme: 0.08, sure: 0.15, seviye: 0.07 }
      ]);
    }

    mikrofonKapatSesi() {
      this.tonCal([{ frekans: 340, gecikme: 0, sure: 0.09, seviye: 0.07, tip: 'triangle' }]);
    }

    mikrofonAcSesi() {
      this.tonCal([{ frekans: 540, gecikme: 0, sure: 0.08, seviye: 0.07, tip: 'triangle' }]);
    }

    mesajSesi() {
      this.tonCal([
        { frekans: 740, gecikme: 0, sure: 0.06, seviye: 0.05 },
        { frekans: 987.77, gecikme: 0.055, sure: 0.09, seviye: 0.05 }
      ]);
    }

    cagriZili() {
      this.tonCal([
        { frekans: 659.25, gecikme: 0, sure: 0.14, seviye: 0.09 },
        { frekans: 783.99, gecikme: 0.16, sure: 0.18, seviye: 0.09 }
      ]);
    }
  }

  class OyunSesYoneticisi {
    constructor(olaylar) {
      this.olaylar = olaylar;
      this.sentez = new BildirimSentezleyici();

      this.pc = null;
      this.sesBaglami = null;
      this.hamMikrofonAkisi = null;
      this.islenmisCikisHedefi = null;
      this.mikrofonKapisiKazanci = null;
      this.mikrofonAnalizor = null;
      this.uzakSesAnalizor = null;
      this.uzakSesKazanci = null;
      this.uzakSesElemani = null;
      this.ekranAkisi = null;
      this.ekranGonderici = null;
      this.bekleyenBuzAdaylari = [];

      this.sesliHattaMi = false;
      this.mikrofonKapaliMi = false;
      this.kulaklikKapaliMi = false;
      this.basKonusModuMu = false;
      this.basKonusBasiliMi = false;
      this.vadEsigi = 12; // 0 - 100 arası ses eşiği
      this.arkadasSesYuzdesi = 100; // 0 - 200 arası

      this.ayarlar = {
        girisCihazId: '',
        cikisCihazId: '',
        yankiEngelleme: true,
        gurultuAzaltma: true,
        otomatikKazanc: true
      };

      this._seviyeDongusu = null;
      this._istatistikSayaci = null;
      this._oncekiGelenPaket = 0;
      this._oncekiKayipPaket = 0;
    }

    async cihazlariListele() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
        return { girisler: [], cikislar: [] };
      }
      const liste = await navigator.mediaDevices.enumerateDevices();
      return {
        girisler: liste.filter((c) => c.kind === 'audioinput'),
        cikislar: liste.filter((c) => c.kind === 'audiooutput')
      };
    }

    async sesliHattaKatil() {
      if (this.sesliHattaMi) return true;

      const kisitlamalar = {
        audio: {
          deviceId: this.ayarlar.girisCihazId ? { exact: this.ayarlar.girisCihazId } : undefined,
          echoCancellation: this.ayarlar.yankiEngelleme,
          noiseSuppression: this.ayarlar.gurultuAzaltma,
          autoGainControl: this.ayarlar.otomatikKazanc,
          channelCount: 1,
          sampleRate: 48000,
          latency: 0.01
        },
        video: false
      };

      this.hamMikrofonAkisi = await navigator.mediaDevices.getUserMedia(kisitlamalar);

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.sesBaglami = new AudioCtx({
        latencyHint: 'interactive',
        sampleRate: 48000
      });

      const kaynak = this.sesBaglami.createMediaStreamSource(this.hamMikrofonAkisi);

      // Fan ve masa uğultusunu temizleyen 85 Hz yüksek geçiren filtre
      const yuksekGeciren = this.sesBaglami.createBiquadFilter();
      yuksekGeciren.type = 'highpass';
      yuksekGeciren.frequency.value = 85;

      this.mikrofonAnalizor = this.sesBaglami.createAnalyser();
      this.mikrofonAnalizor.fftSize = 512;
      this.mikrofonAnalizor.smoothingTimeConstant = 0.45;

      this.mikrofonKapisiKazanci = this.sesBaglami.createGain();
      this.mikrofonKapisiKazanci.gain.value = 1;

      this.islenmisCikisHedefi = this.sesBaglami.createMediaStreamDestination();

      kaynak.connect(yuksekGeciren);
      yuksekGeciren.connect(this.mikrofonAnalizor);
      this.mikrofonAnalizor.connect(this.mikrofonKapisiKazanci);
      this.mikrofonKapisiKazanci.connect(this.islenmisCikisHedefi);

      this.sesliHattaMi = true;
      this._sesSeviyeIzlemeyiBaslat();
      this.sentez.katilmaSesi();
      return true;
    }

    sesliHattanAyril() {
      this.ekranPaylasiminiDurdur();
      this.peerBaglantisiniKapat();

      if (this._seviyeDongusu) {
        cancelAnimationFrame(this._seviyeDongusu);
        this._seviyeDongusu = null;
      }

      if (this.hamMikrofonAkisi) {
        for (const iz of this.hamMikrofonAkisi.getTracks()) {
          iz.stop();
        }
        this.hamMikrofonAkisi = null;
      }

      if (this.sesBaglami) {
        this.sesBaglami.close().catch(() => {});
        this.sesBaglami = null;
      }

      const ayrildiMi = this.sesliHattaMi;
      this.sesliHattaMi = false;
      this.basKonusBasiliMi = false;
      if (ayrildiMi) {
        this.sentez.ayrilmaSesi();
      }
      this.olaylar.onSesSeviyesi?.({ senSeviye: 0, senKonusuyor: false, arkadasKonusuyor: false });
      this.olaylar.onBaglantiDurumu?.({ durum: 'kapali', pingMs: null, jitterMs: null, kayipYuzde: 0, tur: '-' });
    }

    peerBaglantisiHazirla() {
      if (this.pc) return this.pc;

      const pc = new RTCPeerConnection({
        iceServers: VARSAYILAN_BUZ_SUNUCULARI,
        bundlePolicy: 'max-bundle',
        rtcpMuxPolicy: 'require',
        iceCandidatePoolSize: 4
      });

      this.pc = pc;
      this.bekleyenBuzAdaylari = [];

      if (this.islenmisCikisHedefi) {
        for (const iz of this.islenmisCikisHedefi.stream.getAudioTracks()) {
          iz.contentHint = 'speech';
          const gonderici = pc.addTrack(iz, this.islenmisCikisHedefi.stream);
          this._gondericiOnceliginiAyarla(gonderici);
        }
      }

      if (this.ekranAkisi) {
        for (const iz of this.ekranAkisi.getTracks()) {
          this.ekranGonderici = pc.addTrack(iz, this.ekranAkisi);
        }
      }

      pc.onicecandidate = (olay) => {
        if (olay.candidate) {
          this.olaylar.onSinyalGonder?.({
            tip: 'webrtc-aday',
            aday: olay.candidate
          });
        }
      };

      pc.onconnectionstatechange = () => {
        const d = pc.connectionState;
        if (d === 'connected') {
          this._istatistikIzlemeyiBaslat();
        } else if (d === 'failed' || d === 'closed' || d === 'disconnected') {
          this.olaylar.onBaglantiDurumu?.({
            durum: d,
            pingMs: null,
            jitterMs: null,
            kayipYuzde: 0,
            tur: '-'
          });
        }
      };

      pc.ontrack = (olay) => {
        // Alıcı tampon gecikmesini minimuma çek (oyun içi anlık tepki için kritik!)
        if (olay.receiver) {
          try {
            if ('playoutDelayHint' in olay.receiver) {
              olay.receiver.playoutDelayHint = 0;
            }
            if ('jitterBufferTarget' in olay.receiver) {
              olay.receiver.jitterBufferTarget = 0;
            }
          } catch {}
        }

        if (olay.track.kind === 'audio') {
          const uzakAkis = olay.streams?.[0] || new MediaStream([olay.track]);
          this._uzakSesiBagla(uzakAkis);
        } else if (olay.track.kind === 'video') {
          const videoAkisi = olay.streams?.[0] || new MediaStream([olay.track]);
          olay.track.onended = () => this.olaylar.onUzakEkranYayini?.(null);
          this.olaylar.onUzakEkranYayini?.(videoAkisi);
        }
      };

      // Yeniden müzakere (ör. sonradan ekran paylaşımı açıldığında)
      pc.onnegotiationneeded = async () => {
        if (pc.signalingState !== 'stable') return;
        try {
          await this.teklifOlusturVeGonder();
        } catch {}
      };

      return pc;
    }

    _gondericiOnceliginiAyarla(gonderici) {
      try {
        const p = gonderici.getParameters();
        if (p.encodings && p.encodings.length > 0) {
          p.encodings[0].priority = 'high';
          p.encodings[0].networkPriority = 'high';
          p.encodings[0].maxBitrate = 96000;
          p.encodings[0].dtx = 'enabled';
          gonderici.setParameters(p).catch(() => {});
        }
      } catch {}
    }

    async teklifOlusturVeGonder() {
      const pc = this.peerBaglantisiHazirla();
      const teklif = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true
      });
      teklif.sdp = opusDusukGecikmeSdpUygula(teklif.sdp);
      await pc.setLocalDescription(teklif);

      this.olaylar.onSinyalGonder?.({
        tip: 'webrtc-teklif',
        teklif: pc.localDescription
      });
    }

    async teklifAlVeYanitla(teklif) {
      if (!this.sesliHattaMi) return;
      const pc = this.peerBaglantisiHazirla();

      // Çarpışma (glare) durumunda geri çekilme kontrolü
      if (pc.signalingState !== 'stable') {
        await Promise.all([
          pc.setLocalDescription({ type: 'rollback' }).catch(() => {}),
          pc.setRemoteDescription(new RTCSessionDescription(teklif))
        ]);
      } else {
        await pc.setRemoteDescription(new RTCSessionDescription(teklif));
      }

      await this._bekleyenBuzAdaylariniUygula();

      const yanit = await pc.createAnswer();
      yanit.sdp = opusDusukGecikmeSdpUygula(yanit.sdp);
      await pc.setLocalDescription(yanit);

      this.olaylar.onSinyalGonder?.({
        tip: 'webrtc-yanit',
        yanit: pc.localDescription
      });
    }

    async yanitAl(yanit) {
      if (!this.pc) return;
      await this.pc.setRemoteDescription(new RTCSessionDescription(yanit));
      await this._bekleyenBuzAdaylariniUygula();
    }

    async buzAdayiEkle(aday) {
      if (!this.pc || !aday) return;
      if (!this.pc.remoteDescription) {
        this.bekleyenBuzAdaylari.push(aday);
        return;
      }
      try {
        await this.pc.addIceCandidate(new RTCIceCandidate(aday));
      } catch {}
    }

    async _bekleyenBuzAdaylariniUygula() {
      if (!this.pc || !this.pc.remoteDescription) return;
      while (this.bekleyenBuzAdaylari.length > 0) {
        const aday = this.bekleyenBuzAdaylari.shift();
        try {
          await this.pc.addIceCandidate(new RTCIceCandidate(aday));
        } catch {}
      }
    }

    peerBaglantisiniKapat() {
      if (this._istatistikSayaci) {
        clearInterval(this._istatistikSayaci);
        this._istatistikSayaci = null;
      }
      if (this.pc) {
        try {
          this.pc.onnegotiationneeded = null;
          this.pc.onicecandidate = null;
          this.pc.ontrack = null;
          this.pc.close();
        } catch {}
        this.pc = null;
      }
      if (this.uzakSesElemani) {
        this.uzakSesElemani.srcObject = null;
      }
      this.uzakSesAnalizor = null;
      this.olaylar.onUzakEkranYayini?.(null);
    }

    _uzakSesiBagla(uzakAkis) {
      if (!this.uzakSesElemani) {
        this.uzakSesElemani = new Audio();
        this.uzakSesElemani.autoplay = true;
        this.uzakSesElemani.playsInline = true;
      }

      // Ses güçlendirme (%0 - %200) ve konuşma halkası analizi için WebAudio hattı
      if (this.sesBaglami) {
        try {
          // Tarayıcıda WebRTC uzak akışının çalışması için sessiz bir Audio elemanına da bağla
          this.uzakSesElemani.srcObject = uzakAkis;
          this.uzakSesElemani.muted = true;
          this.uzakSesElemani.play().catch(() => {});

          const uzakKaynak = this.sesBaglami.createMediaStreamSource(uzakAkis);
          this.uzakSesAnalizor = this.sesBaglami.createAnalyser();
          this.uzakSesAnalizor.fftSize = 512;
          this.uzakSesAnalizor.smoothingTimeConstant = 0.45;

          this.uzakSesKazanci = this.sesBaglami.createGain();
          this._uzakSesKazanciniGuncelle();

          uzakKaynak.connect(this.uzakSesAnalizor);
          this.uzakSesAnalizor.connect(this.uzakSesKazanci);
          this.uzakSesKazanci.connect(this.sesBaglami.destination);

          if (this.ayarlar.cikisCihazId && typeof this.sesBaglami.setSinkId === 'function') {
            this.sesBaglami.setSinkId(this.ayarlar.cikisCihazId).catch(() => {});
          }
          return;
        } catch {}
      }

      // Yedek doğrudan oynatıcı
      this.uzakSesElemani.muted = this.kulaklikKapaliMi;
      this.uzakSesElemani.volume = Math.min(1, this.arkadasSesYuzdesi / 100);
      this.uzakSesElemani.srcObject = uzakAkis;
      if (this.ayarlar.cikisCihazId && typeof this.uzakSesElemani.setSinkId === 'function') {
        this.uzakSesElemani.setSinkId(this.ayarlar.cikisCihazId).catch(() => {});
      }
      this.uzakSesElemani.play().catch(() => {});
    }

    _uzakSesKazanciniGuncelle() {
      const hedefKazanc = this.kulaklikKapaliMi ? 0 : this.arkadasSesYuzdesi / 100;
      if (this.uzakSesKazanci && this.sesBaglami) {
        this.uzakSesKazanci.gain.setTargetAtTime(hedefKazanc, this.sesBaglami.currentTime, 0.015);
      } else if (this.uzakSesElemani) {
        this.uzakSesElemani.muted = this.kulaklikKapaliMi;
        this.uzakSesElemani.volume = Math.min(1, hedefKazanc);
      }
    }

    mikrofonDurumuDegistir(yeniDurum) {
      this.mikrofonKapaliMi = typeof yeniDurum === 'boolean' ? yeniDurum : !this.mikrofonKapaliMi;
      if (this.mikrofonKapaliMi) {
        this.sentez.mikrofonKapatSesi();
      } else {
        this.sentez.mikrofonAcSesi();
      }
      return this.mikrofonKapaliMi;
    }

    kulaklikDurumuDegistir(yeniDurum) {
      this.kulaklikKapaliMi = typeof yeniDurum === 'boolean' ? yeniDurum : !this.kulaklikKapaliMi;
      if (this.kulaklikKapaliMi) {
        this.mikrofonKapaliMi = true;
        this.sentez.mikrofonKapatSesi();
      } else {
        this.sentez.mikrofonAcSesi();
      }
      this._uzakSesKazanciniGuncelle();
      return this.kulaklikKapaliMi;
    }

    basKonusBasildi(aktifMi) {
      this.basKonusBasiliMi = Boolean(aktifMi);
    }

    arkadasSesSeviyesiAyarla(yuzde) {
      this.arkadasSesYuzdesi = Math.max(0, Math.min(200, Number(yuzde) || 100));
      this._uzakSesKazanciniGuncelle();
    }

    async ekranPaylasiminiBaslat() {
      if (!this.sesliHattaMi || !navigator.mediaDevices?.getDisplayMedia) return false;
      this.ekranAkisi = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 60, max: 60 },
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        },
        audio: true
      });

      const videoIzi = this.ekranAkisi.getVideoTracks()[0];
      if (videoIzi) {
        videoIzi.contentHint = 'motion';
        videoIzi.onended = () => {
          this.ekranPaylasiminiDurdur();
          this.olaylar.onEkranDurumuDegisti?.(false);
        };
      }

      if (this.pc) {
        for (const iz of this.ekranAkisi.getTracks()) {
          this.ekranGonderici = this.pc.addTrack(iz, this.ekranAkisi);
        }
        await this.teklifOlusturVeGonder();
      }
      return true;
    }

    ekranPaylasiminiDurdur() {
      if (!this.ekranAkisi) return;
      for (const iz of this.ekranAkisi.getTracks()) {
        iz.stop();
      }
      if (this.pc && this.ekranGonderici) {
        try {
          this.pc.removeTrack(this.ekranGonderici);
        } catch {}
      }
      this.ekranGonderici = null;
      this.ekranAkisi = null;
    }

    _anlikSeviyeHesapla(analizor) {
      if (!analizor) return 0;
      const veri = new Uint8Array(analizor.fftSize);
      analizor.getByteTimeDomainData(veri);
      let kareToplam = 0;
      for (let i = 0; i < veri.length; i++) {
        const norm = (veri[i] - 128) / 128;
        kareToplam += norm * norm;
      }
      const rms = Math.sqrt(kareToplam / veri.length);
      return Math.min(100, Math.round(rms * 320));
    }

    _sesSeviyeIzlemeyiBaslat() {
      const dongu = () => {
        if (!this.sesliHattaMi) return;

        const hamSeviye = this._anlikSeviyeHesapla(this.mikrofonAnalizor);
        const uzakSeviye = this._anlikSeviyeHesapla(this.uzakSesAnalizor);

        let kapiAcikMi = false;
        if (!this.mikrofonKapaliMi && !this.kulaklikKapaliMi) {
          if (this.basKonusModuMu) {
            kapiAcikMi = this.basKonusBasiliMi;
          } else {
            kapiAcikMi = hamSeviye >= this.vadEsigi;
          }
        }

        if (this.mikrofonKapisiKazanci && this.sesBaglami) {
          const hedef = kapiAcikMi ? 1 : 0;
          this.mikrofonKapisiKazanci.gain.setTargetAtTime(
            hedef,
            this.sesBaglami.currentTime,
            kapiAcikMi ? 0.008 : 0.06
          );
        }

        this.olaylar.onSesSeviyesi?.({
          senSeviye: hamSeviye,
          senKonusuyor: kapiAcikMi && hamSeviye > 3,
          arkadasKonusuyor: !this.kulaklikKapaliMi && uzakSeviye > 5
        });

        this._seviyeDongusu = requestAnimationFrame(dongu);
      };
      this._seviyeDongusu = requestAnimationFrame(dongu);
    }

    _istatistikIzlemeyiBaslat() {
      if (this._istatistikSayaci) clearInterval(this._istatistikSayaci);
      this._oncekiGelenPaket = 0;
      this._oncekiKayipPaket = 0;

      this._istatistikSayaci = setInterval(async () => {
        if (!this.pc) return;
        try {
          const raporlar = await this.pc.getStats();
          let pingMs = null;
          let jitterMs = null;
          let kayipYuzde = 0;
          let yerelAdayId = null;
          const adaylar = new Map();

          raporlar.forEach((r) => {
            if (r.type === 'local-candidate') {
              adaylar.set(r.id, r);
            }
            if (r.type === 'candidate-pair' && r.state === 'succeeded' && r.nominated) {
              if (typeof r.currentRoundTripTime === 'number') {
                pingMs = Math.max(1, Math.round(r.currentRoundTripTime * 1000));
              }
              yerelAdayId = r.localCandidateId;
            }
            if (r.type === 'inbound-rtp' && r.kind === 'audio') {
              if (typeof r.jitter === 'number') {
                jitterMs = Math.round(r.jitter * 1000);
              }
              const yeniGelen = (r.packetsReceived || 0) - this._oncekiGelenPaket;
              const yeniKayip = Math.max(0, (r.packetsLost || 0) - this._oncekiKayipPaket);
              this._oncekiGelenPaket = r.packetsReceived || 0;
              this._oncekiKayipPaket = r.packetsLost || 0;
              const toplam = yeniGelen + yeniKayip;
              if (toplam > 0) {
                kayipYuzde = Number(((yeniKayip / toplam) * 100).toFixed(1));
              }
            }
          });

          let turEtiketi = 'Doğrudan UDP P2P';
          const yerelAday = yerelAdayId ? adaylar.get(yerelAdayId) : null;
          if (yerelAday) {
            if (yerelAday.candidateType === 'host') {
              turEtiketi = 'Doğrudan Yerel/UDP (Sıfır Röle)';
            } else if (yerelAday.candidateType === 'srflx' || yerelAday.candidateType === 'prflx') {
              turEtiketi = 'Doğrudan P2P UDP (STUN)';
            } else if (yerelAday.candidateType === 'relay') {
              turEtiketi = 'Röle (TURN)';
            }
          }

          this.olaylar.onBaglantiDurumu?.({
            durum: this.pc.connectionState,
            pingMs,
            jitterMs,
            kayipYuzde,
            tur: turEtiketi
          });
        } catch {}
      }, 1000);
    }
  }

  return {
    OyunSesYoneticisi,
    opusDusukGecikmeSdpUygula
  };
})();
