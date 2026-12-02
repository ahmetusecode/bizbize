'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { webSocketYukselt } = require('./ws-motoru');
const { SohbetVeritabani } = require('./veritabani');

const MAKSIMUM_ODA_KISI_SAYISI = 2; // Sadece SEN ve ARKADAŞIN! 3. kişiye kesinlikle kapalı.

const MIME_TURLERI = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function odaAnahtariOzetle(hamAnahtar) {
  return crypto
    .createHash('sha256')
    .update(`bizbize-ozel-hat-v1:${String(hamAnahtar).trim()}`)
    .digest('hex');
}

function yerelIpAdresleriniBul() {
  const aglar = os.networkInterfaces();
  const adresler = [];
  for (const [ad, liste] of Object.entries(aglar)) {
    if (!liste) continue;
    for (const bilgi of liste) {
      if (bilgi.family === 'IPv4' && !bilgi.internal) {
        adresler.push({ agAdi: ad, ip: bilgi.address });
      }
    }
  }
  return adresler;
}

function bizBizeSunucusuOlustur(secenekler = {}) {
  const port = secenekler.port ?? Number(process.env.PORT || 3456);
  const adres = secenekler.adres ?? process.env.HOST ?? '0.0.0.0';
  const istemciDizini = path.join(__dirname, '..', 'istemci');
  const veriYolu = secenekler.veritabaniYolu
    ?? path.join(__dirname, '..', '..', 'veri', 'sohbet.sqlite');

  const veritabani = new SohbetVeritabani(veriYolu);

  // odaOzeti -> Map<istemciKimlik, IstemciBilgisi>
  const odalar = new Map();
  // Yerel masaüstü oyun kısayolu köprüsü için bağlı yerel istemciler
  const tumIstemciler = new Set();

  function odaGetir(odaOzeti) {
    if (!odalar.has(odaOzeti)) {
      odalar.set(odaOzeti, new Map());
    }
    return odalar.get(odaOzeti);
  }

  function odadakiDigerKisi(odaOzeti, kendiBaglantiNo) {
    const oda = odalar.get(odaOzeti);
    if (!oda) return null;
    for (const uye of oda.values()) {
      if (uye.baglantiNo !== kendiBaglantiNo) {
        return uye;
      }
    }
    return null;
  }

  function odayaYayinla(odaOzeti, veri, haricBaglantiNo = null) {
    const oda = odalar.get(odaOzeti);
    if (!oda) return;
    for (const uye of oda.values()) {
      if (uye.baglantiNo !== haricBaglantiNo) {
        uye.ws.gonder(veri);
      }
    }
  }

  function katilimciOzeti(uye) {
    return {
      baglantiNo: uye.baglantiNo,
      kullaniciKimlik: uye.kullaniciKimlik,
      ad: uye.ad,
      sesliHattaMi: uye.sesliHattaMi,
      mikrofonKapaliMi: uye.mikrofonKapaliMi,
      kulaklikKapaliMi: uye.kulaklikKapaliMi,
      ekranPaylasiyorMu: uye.ekranPaylasiyorMu,
      pingMs: uye.pingMs
    };
  }

  const httpSunucu = http.createServer((istek, yanit) => {
    const urlNesnesi = new URL(istek.url || '/', 'http://localhost');
    const istekYolu = urlNesnesi.pathname;

    // Sağlık ve yerel bilgi uç noktası
    if (istek.method === 'GET' && istekYolu === '/api/durum') {
      const govde = JSON.stringify({
        durum: 'aktif',
        uygulama: 'BizBize',
        maksimumKisi: MAKSIMUM_ODA_KISI_SAYISI,
        yerelAdresler: yerelIpAdresleriniBul(),
        port: httpSunucu.address()?.port || port
      });
      yanit.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      yanit.end(govde);
      return;
    }

    // Oyun içi arka plan global kısayol köprüsü (yalnızca yerel makineden 127.0.0.1 kabul edilir!)
    if (istek.method === 'POST' && istekYolu === '/api/yerel-kisayol') {
      const uzakIp = istek.socket.remoteAddress || '';
      const yerelMi = uzakIp === '127.0.0.1' || uzakIp === '::1' || uzakIp === '::ffff:127.0.0.1';
      if (!yerelMi) {
        yanit.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
        yanit.end(JSON.stringify({ hata: 'Yalnizca yerel masaustu erisebilir' }));
        return;
      }

      let govdeMetni = '';
      istek.on('data', (parca) => {
        govdeMetni += parca;
        if (govdeMetni.length > 4096) istek.destroy();
      });
      istek.on('end', () => {
        try {
          const veri = JSON.parse(govdeMetni || '{}');
          for (const istemci of tumIstemciler) {
            if (istemci.yerelMi) {
              istemci.ws.gonder({
                tip: 'global-kisayol',
                eylem: veri.eylem,
                aktif: Boolean(veri.aktif)
              });
            }
          }
          yanit.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          yanit.end(JSON.stringify({ tamam: true }));
        } catch {
          yanit.writeHead(400);
          yanit.end();
        }
      });
      return;
    }

    // Statik istemci dosyaları
    const temizYol = istekYolu === '/' ? '/index.html' : istekYolu;
    const tamDosyaYolu = path.normalize(path.join(istemciDizini, temizYol));

    if (!tamDosyaYolu.startsWith(istemciDizini)) {
      yanit.writeHead(403);
      yanit.end('Erisim reddedildi');
      return;
    }

    fs.readFile(tamDosyaYolu, (hata, icerik) => {
      if (hata) {
        yanit.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        yanit.end('Sayfa bulunamadi');
        return;
      }
      const uzanti = path.extname(tamDosyaYolu).toLowerCase();
      yanit.writeHead(200, {
        'Content-Type': MIME_TURLERI[uzanti] || 'application/octet-stream',
        'Cache-Control': 'no-cache'
      });
      yanit.end(icerik);
    });
  });

  httpSunucu.on('upgrade', (istek, soket, baslikTamponu) => {
    const urlNesnesi = new URL(istek.url || '/', 'http://localhost');
    if (urlNesnesi.pathname !== '/ws') {
      soket.destroy();
      return;
    }

    webSocketYukselt(istek, soket, baslikTamponu, (ws) => {
      const uzakIp = istek.socket.remoteAddress || '';
      const yerelMi = uzakIp === '127.0.0.1' || uzakIp === '::1' || uzakIp === '::ffff:127.0.0.1';

      const uye = {
        baglantiNo: crypto.randomUUID(),
        kullaniciKimlik: null,
        ad: null,
        odaOzeti: null,
        yerelMi,
        ws,
        sesliHattaMi: false,
        mikrofonKapaliMi: false,
        kulaklikKapaliMi: false,
        ekranPaylasiyorMu: false,
        pingMs: null
      };

      tumIstemciler.add(uye);

      ws.on('mesaj', (hamMetin) => {
        let paket;
        try {
          paket = JSON.parse(hamMetin);
        } catch {
          return;
        }

        if (!paket || typeof paket.tip !== 'string') return;

        // 1) Düşük gecikmeli sunucu ping ölçümü
        if (paket.tip === 'sunucu-ping') {
          ws.gonder({
            tip: 'sunucu-pong',
            istemciZamani: paket.istemciZamani
          });
          if (typeof paket.sonOlculenPingMs === 'number' && uye.odaOzeti) {
            uye.pingMs = Math.max(0, Math.round(paket.sonOlculenPingMs));
            odayaYayinla(uye.odaOzeti, {
              tip: 'arkadas-ping',
              baglantiNo: uye.baglantiNo,
              pingMs: uye.pingMs
            }, uye.baglantiNo);
          }
          return;
        }

        // 2) Odaya Giriş (Kesin 2 Kişi Sınırı!)
        if (paket.tip === 'odaya-katil') {
          const ad = String(paket.ad || '').trim().slice(0, 32);
          const odaAnahtari = String(paket.odaAnahtari || '').trim();
          const kullaniciKimlik = String(paket.kullaniciKimlik || '').trim().slice(0, 64) || crypto.randomUUID();

          if (!ad || odaAnahtari.length < 4) {
            ws.gonder({
              tip: 'giris-reddedildi',
              sebep: 'Lütfen geçerli bir takma ad ve en az 4 karakterli Özel Oda Anahtarı girin.'
            });
            return;
          }

          const odaOzeti = odaAnahtariOzetle(odaAnahtari);
          const oda = odaGetir(odaOzeti);

          // Aynı kullanıcının sekme yenilemesi varsa eski askıdaki bağlantısını temizle
          for (const [mevcutNo, mevcutUye] of oda.entries()) {
            if (mevcutUye.kullaniciKimlik === kullaniciKimlik && mevcutNo !== uye.baglantiNo) {
              oda.delete(mevcutNo);
              mevcutUye.odaOzeti = null;
              mevcutUye.ws.kapat(4001, 'Yeni oturum acildi');
            }
          }

          if (!oda.has(uye.baglantiNo) && oda.size >= MAKSIMUM_ODA_KISI_SAYISI) {
            ws.gonder({
              tip: 'giris-reddedildi',
              kod: 'ODA_DOLU',
              sebep: 'Bu özel hat dolu (2/2)! BizBize yalnızca sen ve arkadaşının girebileceği şekilde kilitlidir.'
            });
            return;
          }

          uye.kullaniciKimlik = kullaniciKimlik;
          uye.ad = ad;
          uye.odaOzeti = odaOzeti;
          oda.set(uye.baglantiNo, uye);

          const digerKisi = odadakiDigerKisi(odaOzeti, uye.baglantiNo);
          const gecmisMesajlar = veritabani.gecmisiListele(odaOzeti, 150);
          const okunduOlanlar = veritabani.okunduYap(odaOzeti, uye.kullaniciKimlik);

          ws.gonder({
            tip: 'giris-onaylandi',
            sen: katilimciOzeti(uye),
            arkadas: digerKisi ? katilimciOzeti(digerKisi) : null,
            mesajlar: gecmisMesajlar,
            sunucuBilgisi: {
              yerelAdresler: yerelIpAdresleriniBul(),
              port: httpSunucu.address()?.port || port
            }
          });

          if (digerKisi) {
            digerKisi.ws.gonder({
              tip: 'arkadas-katildi',
              arkadas: katilimciOzeti(uye)
            });
            if (okunduOlanlar.length > 0) {
              digerKisi.ws.gonder({
                tip: 'mesajlar-okundu',
                mesajKimlikleri: okunduOlanlar
              });
            }
          }
          return;
        }

        // Buradan sonraki tüm işlemler aktif oda üyeliği gerektirir
        if (!uye.odaOzeti) return;

        // 3) WhatsApp Tarzı Anlık Mesaj Gönderme
        if (paket.tip === 'mesaj-gonder') {
          const tur = paket.tur === 'dosya' || paket.tur === 'resim' ? paket.tur : 'metin';
          const icerik = String(paket.icerik || '').slice(0, 16000);
          if (tur === 'metin' && !icerik.trim()) return;

          const digerKisi = odadakiDigerKisi(uye.odaOzeti, uye.baglantiNo);
          const kaydedilen = veritabani.mesajKaydet({
            kimlik: paket.kimlik || crypto.randomUUID(),
            odaOzeti: uye.odaOzeti,
            gonderenKimlik: uye.kullaniciKimlik,
            gonderenAd: uye.ad,
            icerik,
            sifreliMi: Boolean(paket.sifreliMi),
            tur,
            dosyaAdi: paket.dosyaAdi ? String(paket.dosyaAdi).slice(0, 180) : null,
            dosyaBoyutu: typeof paket.dosyaBoyutu === 'number' ? paket.dosyaBoyutu : null,
            dosyaVeri: paket.dosyaVeri ? String(paket.dosyaVeri) : null,
            yanitKimlik: paket.yanit?.kimlik || null,
            yanitOzet: paket.yanit?.ozet ? String(paket.yanit.ozet).slice(0, 240) : null,
            yanitGonderen: paket.yanit?.gonderen ? String(paket.yanit.gonderen).slice(0, 32) : null,
            durum: 'iletildi',
            olusturulmaZamani: Date.now()
          });

          // Hem gönderene hem arkadaşına anında ilet
          odayaYayinla(uye.odaOzeti, {
            tip: 'yeni-mesaj',
            mesaj: kaydedilen,
            arkadasCevrimiciMi: Boolean(digerKisi)
          });
          return;
        }

        // 4) Okundu Bilgisi (✓✓ Mavi Tık)
        if (paket.tip === 'mesaj-okundu-bildir') {
          const okunanKimlikler = veritabani.okunduYap(uye.odaOzeti, uye.kullaniciKimlik);
          if (okunanKimlikler.length > 0) {
            odayaYayinla(uye.odaOzeti, {
              tip: 'mesajlar-okundu',
              mesajKimlikleri: okunanKimlikler
            }, uye.baglantiNo);
          }
          return;
        }

        // 5) Yazıyor... Göstergesi
        if (paket.tip === 'yaziyor') {
          odayaYayinla(uye.odaOzeti, {
            tip: 'arkadas-yaziyor',
            ad: uye.ad,
            yaziyorMu: Boolean(paket.yaziyorMu)
          }, uye.baglantiNo);
          return;
        }

        // 6) Emoji Tepkisi
        if (paket.tip === 'mesaj-tepki') {
          const emoji = String(paket.emoji || '').trim().slice(0, 12);
          const mesajKimlik = String(paket.mesajKimlik || '');
          if (!emoji || !mesajKimlik) return;

          const guncelTepkiler = veritabani.tepkiDegistir(uye.odaOzeti, mesajKimlik, uye.ad, emoji);
          if (guncelTepkiler) {
            odayaYayinla(uye.odaOzeti, {
              tip: 'tepki-guncellendi',
              mesajKimlik,
              tepkiler: guncelTepkiler
            });
          }
          return;
        }

        // 7) Mesaj Silme
        if (paket.tip === 'mesaj-sil') {
          const mesajKimlik = String(paket.mesajKimlik || '');
          if (veritabani.mesajSil(uye.odaOzeti, mesajKimlik, uye.kullaniciKimlik)) {
            odayaYayinla(uye.odaOzeti, {
              tip: 'mesaj-silindi',
              mesajKimlik
            });
          }
          return;
        }

        // 8) Sesli Hat Durumu (Katılma, Ayrılma, Mikrofon/Kulaklık/Ekran Paylaşımı)
        if (paket.tip === 'ses-durumu-guncelle') {
          const oncekiSesDurumu = uye.sesliHattaMi;
          uye.sesliHattaMi = Boolean(paket.sesliHattaMi);
          uye.mikrofonKapaliMi = Boolean(paket.mikrofonKapaliMi);
          uye.kulaklikKapaliMi = Boolean(paket.kulaklikKapaliMi);
          uye.ekranPaylasiyorMu = Boolean(paket.ekranPaylasiyorMu);

          const digerKisi = odadakiDigerKisi(uye.odaOzeti, uye.baglantiNo);

          odayaYayinla(uye.odaOzeti, {
            tip: 'arkadas-ses-durumu',
            arkadas: katilimciOzeti(uye)
          }, uye.baglantiNo);

          // İki arkadaş da sesli hattaysa doğrudan P2P WebRTC bağlantısını başlatması için yeni katılana işaret ver
          if (!oncekiSesDurumu && uye.sesliHattaMi && digerKisi && digerKisi.sesliHattaMi) {
            ws.gonder({
              tip: 'webrtc-baslat',
              hedefBaglantiNo: digerKisi.baglantiNo
            });
          }
          return;
        }

        // 9) Doğrudan Uçtan Uca (P2P) WebRTC Sinyalizasyon Rölesi (Sıfır Gecikme ile Anında İletim)
        if (
          paket.tip === 'webrtc-teklif' ||
          paket.tip === 'webrtc-yanit' ||
          paket.tip === 'webrtc-aday' ||
          paket.tip === 'sesli-arama-caldir'
        ) {
          const digerKisi = odadakiDigerKisi(uye.odaOzeti, uye.baglantiNo);
          if (digerKisi) {
            digerKisi.ws.gonder({
              ...paket,
              gonderenBaglantiNo: uye.baglantiNo,
              gonderenAd: uye.ad
            });
          }
        }
      });

      ws.on('kapandi', () => {
        tumIstemciler.delete(uye);
        if (uye.odaOzeti) {
          const oda = odalar.get(uye.odaOzeti);
          if (oda) {
            oda.delete(uye.baglantiNo);
            if (oda.size === 0) {
              odalar.delete(uye.odaOzeti);
            } else {
              odayaYayinla(uye.odaOzeti, {
                tip: 'arkadas-ayrildi',
                baglantiNo: uye.baglantiNo,
                ad: uye.ad
              });
            }
          }
        }
      });
    });
  });

  // Bağlantı canlılık kontrolü (20 saniyede bir hafif ping)
  const canlilikSayaci = setInterval(() => {
    const simdi = Date.now();
    for (const uye of tumIstemciler) {
      if (simdi - uye.ws.sonCanlilikZamani > 65000) {
        uye.ws.kapat(1001, 'Zaman asimi');
      } else {
        uye.ws.pingGonder();
      }
    }
  }, 20000);
  canlilikSayaci.unref();

  return {
    httpSunucu,
    veritabani,
    baslat() {
      return new Promise((coz, reddet) => {
        httpSunucu.once('error', reddet);
        httpSunucu.listen(port, adres, () => {
          const gercekPort = httpSunucu.address().port;
          coz({ port: gercekPort, yerelAdresler: yerelIpAdresleriniBul() });
        });
      });
    },
    async durdur() {
      clearInterval(canlilikSayaci);
      for (const uye of tumIstemciler) {
        uye.ws.kapat(1001, 'Sunucu kapaniyor');
      }
      await new Promise((coz) => httpSunucu.close(() => coz()));
      veritabani.kapat();
    }
  };
}

if (require.main === module) {
  const sunucu = bizBizeSunucusuOlustur();
  sunucu.baslat().then(({ port, yerelAdresler }) => {
    console.log('\n======================================================');
    console.log('  🎮 BizBize — 2 Kişilik Düşük Pingli PC Ses & Sohbet');
    console.log('======================================================');
    console.log(`  • Senin Bilgisayarın : http://127.0.0.1:${port}`);
    for (const a of yerelAdresler) {
      console.log(`  • Yerel Ağ (LAN/VPN) : http://${a.ip}:${port}  (${a.agAdi})`);
    }
    console.log('  • Kapasite Kilidi    : Yalnızca 2 Kişi (Topluluksuz)');
    console.log('======================================================\n');
  });
}

module.exports = {
  bizBizeSunucusuOlustur,
  odaAnahtariOzetle
};
