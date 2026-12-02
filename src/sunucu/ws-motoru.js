'use strict';

const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');

const WS_SIHIRLI_ANAHTAR = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAKS_CERCEVE_BOYUTU = 16 * 1024 * 1024; // Resim ve dosya paylaşımı için 16 MB

/**
 * Oyun ve gerçek zamanlı ses sinyalizasyonu için optimize edilmiş,
 * sıfır dış bağımlılıklı, TCP_NODELAY aktif RFC 6455 WebSocket bağlantı sınıfı.
 */
class WebSocketBaglantisi extends EventEmitter {
  constructor(soket, istek) {
    super();
    this.soket = soket;
    this.istek = istek;
    this.acik = true;
    this.tampon = Buffer.alloc(0);
    this.parcaliTamponlar = [];
    this.parcaliOpcode = 0;
    this.sonCanlilikZamani = Date.now();

    // Nagle algoritmasını kapat: küçük sinyalizasyon ve mesaj paketleri beklemeden anında çıkar
    this.soket.setNoDelay(true);
    this.soket.setKeepAlive(true, 15000);

    this.soket.on('data', (veri) => this._veriIsle(veri));
    this.soket.on('close', () => this._kapatildi());
    this.soket.on('end', () => this._kapatildi());
    this.soket.on('error', (hata) => {
      this.emit('hata', hata);
      this._kapatildi();
    });
  }

  gonder(nesneVeyaMetin) {
    if (!this.acik || this.soket.destroyed) return false;
    const metin = typeof nesneVeyaMetin === 'string'
      ? nesneVeyaMetin
      : JSON.stringify(nesneVeyaMetin);
    const govde = Buffer.from(metin, 'utf8');
    const cerceve = this._cerceveOlustur(0x01, govde);
    try {
      return this.soket.write(cerceve);
    } catch {
      this._kapatildi();
      return false;
    }
  }

  pingGonder() {
    if (!this.acik || this.soket.destroyed) return;
    try {
      this.soket.write(this._cerceveOlustur(0x09, Buffer.alloc(0)));
    } catch {
      this._kapatildi();
    }
  }

  kapat(kod = 1000, neden = 'Normal kapanis') {
    if (!this.acik) return;
    this.acik = false;
    try {
      const nedenBuf = Buffer.from(neden, 'utf8');
      const govde = Buffer.alloc(2 + nedenBuf.length);
      govde.writeUInt16BE(kod, 0);
      nedenBuf.copy(govde, 2);
      this.soket.write(this._cerceveOlustur(0x08, govde));
      this.soket.end();
    } catch {
      this.soket.destroy();
    }
    this.emit('kapandi');
  }

  _kapatildi() {
    if (!this.acik) return;
    this.acik = false;
    try {
      this.soket.destroy();
    } catch {}
    this.emit('kapandi');
  }

  _cerceveOlustur(opcode, govde) {
    const uzunluk = govde.length;
    let baslikBoyutu = 2;
    if (uzunluk >= 126 && uzunluk < 65536) {
      baslikBoyutu = 4;
    } else if (uzunluk >= 65536) {
      baslikBoyutu = 10;
    }

    const cerceve = Buffer.allocUnsafe(baslikBoyutu + uzunluk);
    cerceve[0] = 0x80 | (opcode & 0x0f);

    if (uzunluk < 126) {
      cerceve[1] = uzunluk;
      govde.copy(cerceve, 2);
    } else if (uzunluk < 65536) {
      cerceve[1] = 126;
      cerceve.writeUInt16BE(uzunluk, 2);
      govde.copy(cerceve, 4);
    } else {
      cerceve[1] = 127;
      cerceve.writeBigUInt64BE(BigInt(uzunluk), 2);
      govde.copy(cerceve, 10);
    }

    return cerceve;
  }

  _veriIsle(yeniVeri) {
    this.sonCanlilikZamani = Date.now();
    this.tampon = this.tampon.length === 0
      ? yeniVeri
      : Buffer.concat([this.tampon, yeniVeri]);

    while (this.tampon.length >= 2) {
      const ilkBayt = this.tampon[0];
      const ikinciBayt = this.tampon[1];
      const bittiMi = (ilkBayt & 0x80) !== 0;
      const opcode = ilkBayt & 0x0f;
      const maskeliMi = (ikinciBayt & 0x80) !== 0;
      let veriUzunlugu = ikinciBayt & 0x7f;
      let imlec = 2;

      if (!maskeliMi) {
        // İstemciden gelen çerçeveler RFC 6455 gereği maskeli olmalıdır
        this.kapat(1002, 'Maskesiz istemci cercevesi');
        return;
      }

      if (veriUzunlugu === 126) {
        if (this.tampon.length < 4) return;
        veriUzunlugu = this.tampon.readUInt16BE(2);
        imlec = 4;
      } else if (veriUzunlugu === 127) {
        if (this.tampon.length < 10) return;
        const buyukUzunluk = this.tampon.readBigUInt64BE(2);
        if (buyukUzunluk > BigInt(MAKS_CERCEVE_BOYUTU)) {
          this.kapat(1009, 'Cerceve cok buyuk');
          return;
        }
        veriUzunlugu = Number(buyukUzunluk);
        imlec = 10;
      }

      if (veriUzunlugu > MAKS_CERCEVE_BOYUTU) {
        this.kapat(1009, 'Cerceve siniri asildi');
        return;
      }

      const toplamGerekli = imlec + 4 + veriUzunlugu;
      if (this.tampon.length < toplamGerekli) return;

      const maske = this.tampon.subarray(imlec, imlec + 4);
      const sifreliGovde = this.tampon.subarray(imlec + 4, toplamGerekli);
      const cozulmus = Buffer.allocUnsafe(veriUzunlugu);

      for (let i = 0; i < veriUzunlugu; i++) {
        cozulmus[i] = sifreliGovde[i] ^ maske[i & 3];
      }

      this.tampon = this.tampon.subarray(toplamGerekli);

      // Kontrol çerçeveleri (Kapat, Ping, Pong)
      if (opcode === 0x08) {
        this.kapat(1000, 'Karsi taraf kapatti');
        return;
      }
      if (opcode === 0x09) {
        // Ping -> anında Pong yanıtla
        if (this.acik && !this.soket.destroyed) {
          this.soket.write(this._cerceveOlustur(0x0a, cozulmus));
        }
        continue;
      }
      if (opcode === 0x0a) {
        // Pong alındı
        continue;
      }

      // Veri çerçeveleri (Metin / İkili / Parçalı devam)
      if (opcode === 0x00) {
        this.parcaliTamponlar.push(cozulmus);
        const toplamParcaBoyutu = this.parcaliTamponlar.reduce((t, b) => t + b.length, 0);
        if (toplamParcaBoyutu > MAKS_CERCEVE_BOYUTU) {
          this.kapat(1009, 'Parcali mesaj cok buyuk');
          return;
        }
        if (bittiMi) {
          const tamVeri = Buffer.concat(this.parcaliTamponlar);
          const sonOpcode = this.parcaliOpcode;
          this.parcaliTamponlar = [];
          this.parcaliOpcode = 0;
          this._mesajYayinla(sonOpcode, tamVeri);
        }
      } else if (opcode === 0x01 || opcode === 0x02) {
        if (bittiMi) {
          this._mesajYayinla(opcode, cozulmus);
        } else {
          this.parcaliOpcode = opcode;
          this.parcaliTamponlar = [cozulmus];
        }
      }
    }
  }

  _mesajYayinla(opcode, tamVeri) {
    if (opcode === 0x01) {
      const metin = tamVeri.toString('utf8');
      this.emit('mesaj', metin);
    } else {
      this.emit('ikili', tamVeri);
    }
  }
}

/**
 * HTTP Upgrade isteğini WebSocket bağlantısına yükseltir.
 */
function webSocketYukselt(istek, soket, baslikTamponu, basariliGeriCagirim) {
  const anahtar = istek.headers['sec-websocket-key'];
  if (!anahtar || typeof anahtar !== 'string') {
    soket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
    soket.destroy();
    return;
  }

  const kabulAnahtari = crypto
    .createHash('sha1')
    .update(anahtar.trim() + WS_SIHIRLI_ANAHTAR)
    .digest('base64');

  const yanitBasliklari = [
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${kabulAnahtari}`,
    '\r\n'
  ].join('\r\n');

  soket.write(yanitBasliklari);
  const baglanti = new WebSocketBaglantisi(soket, istek);
  if (baslikTamponu && baslikTamponu.length > 0) {
    baglanti._veriIsle(baslikTamponu);
  }
  basariliGeriCagirim(baglanti);
}

module.exports = {
  WebSocketBaglantisi,
  webSocketYukselt
};
