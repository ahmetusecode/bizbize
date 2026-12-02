'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { bizBizeSunucusuOlustur } = require('../src/sunucu/sunucu');

/**
 * Node.js yerleşik WebSocket istemcisi ile paket bekleme yardımcısı.
 */
function istemciAc(port) {
  return new Promise((coz, reddet) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const kuyruk = [];
    const bekleyenler = [];

    ws.addEventListener('message', (olay) => {
      const veri = JSON.parse(String(olay.data));
      const eslesenIndeks = bekleyenler.findIndex((b) => b.kosul(veri));
      if (eslesenIndeks >= 0) {
        const [bekleyen] = bekleyenler.splice(eslesenIndeks, 1);
        clearTimeout(bekleyen.zamanlayici);
        bekleyen.coz(veri);
      } else {
        kuyruk.push(veri);
      }
    });

    ws.paketBekle = (tipVeyaFonksiyon, zamanAsimiMs = 3000) => {
      const kosul = typeof tipVeyaFonksiyon === 'function'
        ? tipVeyaFonksiyon
        : (p) => p.tip === tipVeyaFonksiyon;

      const kuyrukIndeksi = kuyruk.findIndex(kosul);
      if (kuyrukIndeksi >= 0) {
        return Promise.resolve(kuyruk.splice(kuyrukIndeksi, 1)[0]);
      }

      return new Promise((pCoz, pReddet) => {
        const zamanlayici = setTimeout(() => {
          pReddet(new Error(`Paket zaman aşımına uğradı: ${tipVeyaFonksiyon}`));
        }, zamanAsimiMs);
        bekleyenler.push({ kosul, coz: pCoz, zamanlayici });
      });
    };

    ws.gonderJson = (nesne) => ws.send(JSON.stringify(nesne));

    ws.addEventListener('open', () => coz(ws));
    ws.addEventListener('error', (err) => reddet(err));
  });
}

test('BizBize uçtan uca sistem testleri (2 Kişi Kilidi, WhatsApp Mesajlaşma, P2P WebRTC ve Oyun Kısayolları)', async (t) => {
  const sunucu = bizBizeSunucusuOlustur({
    port: 0,
    adres: '127.0.0.1',
    veritabaniYolu: ':memory:'
  });

  const { port } = await sunucu.baslat();
  t.after(async () => {
    await sunucu.durdur();
  });

  await t.test('1) Statik istemci dosyaları ve durum API uç noktası eksiksiz sunuluyor', async () => {
    const durumYanit = await fetch(`http://127.0.0.1:${port}/api/durum`);
    assert.equal(durumYanit.status, 200);
    const durumJson = await durumYanit.json();
    assert.equal(durumJson.maksimumKisi, 2);
    assert.equal(durumJson.uygulama, 'BizBize');

    const htmlYanit = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(htmlYanit.status, 200);
    const html = await htmlYanit.text();
    assert.match(html, /BizBize/);
  });

  await t.test('2) Oda en fazla 2 kişi alır; 3. kişi ODA_DOLU hatasıyla reddedilir', async () => {
    const ahmet = await istemciAc(port);
    const arkadas = await istemciAc(port);
    const yabanci = await istemciAc(port);

    ahmet.gonderJson({ tip: 'odaya-katil', ad: 'Ahmet', odaAnahtari: 'gizli-oda-2026', kullaniciKimlik: 'u1' });
    const ahmetOnay = await ahmet.paketBekle('giris-onaylandi');
    assert.equal(ahmetOnay.sen.ad, 'Ahmet');
    assert.equal(ahmetOnay.arkadas, null);

    arkadas.gonderJson({ tip: 'odaya-katil', ad: 'Mert', odaAnahtari: 'gizli-oda-2026', kullaniciKimlik: 'u2' });
    const [mertOnay, ahmetBildirim] = await Promise.all([
      arkadas.paketBekle('giris-onaylandi'),
      ahmet.paketBekle('arkadas-katildi')
    ]);
    assert.equal(mertOnay.arkadas.ad, 'Ahmet');
    assert.equal(ahmetBildirim.arkadas.ad, 'Mert');

    // 3. kişi girmeye çalışır -> Kesinlikle reddedilmeli!
    yabanci.gonderJson({ tip: 'odaya-katil', ad: 'Davetsiz', odaAnahtari: 'gizli-oda-2026', kullaniciKimlik: 'u3' });
    const redPaketi = await yabanci.paketBekle('giris-reddedildi');
    assert.equal(redPaketi.kod, 'ODA_DOLU');

    // WhatsApp tarzı mesajlaşma, okundu (✓✓), tepki ve yanıt testi
    ahmet.gonderJson({
      tip: 'mesaj-gonder',
      tur: 'metin',
      icerik: 'Selam Mert, oyuna giriyor muyuz?',
      sifreliMi: false
    });

    const [ahmetMesaj, mertMesaj] = await Promise.all([
      ahmet.paketBekle('yeni-mesaj'),
      arkadas.paketBekle('yeni-mesaj')
    ]);
    assert.equal(mertMesaj.mesaj.icerik, 'Selam Mert, oyuna giriyor muyuz?');
    assert.equal(ahmetMesaj.mesaj.durum, 'iletildi');

    // Mert mesajı okur -> Ahmet'e ✓✓ mavi tık bildirimi gider
    arkadas.gonderJson({ tip: 'mesaj-okundu-bildir' });
    const okunduPaketi = await ahmet.paketBekle('mesajlar-okundu');
    assert.ok(okunduPaketi.mesajKimlikleri.includes(ahmetMesaj.mesaj.kimlik));

    // Mert mesaja 🎮 tepkisi bırakır
    arkadas.gonderJson({
      tip: 'mesaj-tepki',
      mesajKimlik: ahmetMesaj.mesaj.kimlik,
      emoji: '🎮'
    });
    const tepkiPaketi = await ahmet.paketBekle('tepki-guncellendi');
    assert.deepEqual(tepkiPaketi.tepkiler['🎮'], ['Mert']);

    // Doğrudan P2P WebRTC ses sinyalizasyon akışı testi
    ahmet.gonderJson({
      tip: 'ses-durumu-guncelle',
      sesliHattaMi: true,
      mikrofonKapaliMi: false,
      kulaklikKapaliMi: false
    });
    await arkadas.paketBekle('arkadas-ses-durumu');

    arkadas.gonderJson({
      tip: 'ses-durumu-guncelle',
      sesliHattaMi: true,
      mikrofonKapaliMi: false,
      kulaklikKapaliMi: false
    });
    const baslatSinyali = await arkadas.paketBekle('webrtc-baslat');
    assert.equal(baslatSinyali.hedefBaglantiNo, ahmetOnay.sen.baglantiNo);

    arkadas.gonderJson({ tip: 'webrtc-teklif', teklif: { type: 'offer', sdp: 'v=0...' } });
    const gelenTeklif = await ahmet.paketBekle('webrtc-teklif');
    assert.equal(gelenTeklif.teklif.type, 'offer');

    // Yerel masaüstü oyun içi global kısayol köprüsü testi
    const kisayolYanit = await fetch(`http://127.0.0.1:${port}/api/yerel-kisayol`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eylem: 'mikrofon-degistir', aktif: true })
    });
    assert.equal(kisayolYanit.status, 200);
    const kisayolPaketi = await ahmet.paketBekle('global-kisayol');
    assert.equal(kisayolPaketi.eylem, 'mikrofon-degistir');

    // Düşük ping ölçüm testi
    ahmet.gonderJson({ tip: 'sunucu-ping', istemciZamani: 1234.5, sonOlculenPingMs: 4 });
    const pong = await ahmet.paketBekle('sunucu-pong');
    assert.equal(pong.istemciZamani, 1234.5);

    ahmet.close();
    arkadas.close();
    yabanci.close();
  });

  await t.test('3) Opus 10ms düşük ping SDP optimizasyonu doğru parametreleri enjekte ediyor', () => {
    const sesMotoruKodu = fs.readFileSync(
      path.join(__dirname, '..', 'src', 'istemci', 'ses-motoru.js'),
      'utf8'
    );
    const baglam = { window: {} };
    vm.runInNewContext(sesMotoruKodu, baglam);

    const ornekSdp = [
      'v=0',
      'm=audio 9 UDP/TLS/RTP/SAVPF 111 103',
      'a=rtpmap:111 opus/48000/2',
      'a=fmtp:111 minptime=10;useinbandfec=1',
      ''
    ].join('\r\n');

    const optimizeEdilmis = baglam.window.BizBizeSesMotoru.opusDusukGecikmeSdpUygula(ornekSdp);
    assert.match(optimizeEdilmis, /ptime=10/);
    assert.match(optimizeEdilmis, /usedtx=1/);
    assert.match(optimizeEdilmis, /useinbandfec=1/);
    assert.match(optimizeEdilmis, /maxaveragebitrate=96000/);
  });
});
