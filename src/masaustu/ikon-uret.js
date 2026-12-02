'use strict';

const fs = require('node:fs');
const path = require('node:path');

/**
 * Harici görüntü kütüphanesi gerektirmeden 64x64 32-bit BGRA gerçek Windows .ico dosyası üretir.
 * Koyu antrasit-zümrüt yuvarlatılmış kare üzerinde parlak şimşek (⚡) simgesi çizer.
 */
function bizBizeIkonOlustur(ciktiYolu) {
  const G = 64;
  const Y = 64;
  const pikselBaytlari = Buffer.alloc(G * Y * 4, 0);

  function pikselYaz(x, y, r, g, b, a = 255) {
    if (x < 0 || x >= G || y < 0 || y >= Y) return;
    // BMP/ICO içinde satırlar aşağıdan yukarıya (bottom-up) saklanır
    const tersY = Y - 1 - y;
    const i = (tersY * G + x) * 4;
    pikselBaytlari[i] = b;
    pikselBaytlari[i + 1] = g;
    pikselBaytlari[i + 2] = r;
    pikselBaytlari[i + 3] = a;
  }

  // Yuvarlatılmış kare + gradyan arka plan
  const yariCap = 14;
  for (let y = 2; y < Y - 2; y++) {
    for (let x = 2; x < G - 2; x++) {
      let iceride = true;
      let dx = 0;
      let dy = 0;
      if (x < 2 + yariCap && y < 2 + yariCap) {
        dx = 2 + yariCap - x;
        dy = 2 + yariCap - y;
      } else if (x >= G - 2 - yariCap && y < 2 + yariCap) {
        dx = x - (G - 3 - yariCap);
        dy = 2 + yariCap - y;
      } else if (x < 2 + yariCap && y >= Y - 2 - yariCap) {
        dx = 2 + yariCap - x;
        dy = y - (Y - 3 - yariCap);
      } else if (x >= G - 2 - yariCap && y >= Y - 2 - yariCap) {
        dx = x - (G - 3 - yariCap);
        dy = y - (Y - 3 - yariCap);
      }
      if (dx * dx + dy * dy > yariCap * yariCap) iceride = false;

      if (iceride) {
        const t = (x + y) / (G + Y);
        const r = Math.round(16 * (1 - t) + 79 * t);
        const g = Math.round(185 * (1 - t) + 70 * t);
        const b = Math.round(129 * (1 - t) + 229 * t);
        pikselYaz(x, y, r, g, b, 255);
      }
    }
  }

  // Üçgen doldurma yardımcısı (parlak beyaz-altın şimşek simgesi için)
  function ucgenIcindeMi(px, py, ax, ay, bx, by, cx, cy) {
    const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
    const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
    const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
    const negVar = (d1 < 0) || (d2 < 0) || (d3 < 0);
    const pozVar = (d1 > 0) || (d2 > 0) || (d3 > 0);
    return !(negVar && pozVar);
  }

  for (let y = 10; y <= 54; y++) {
    for (let x = 16; x <= 48; x++) {
      const ustParca = ucgenIcindeMi(x, y, 36, 11, 19, 35, 34, 35);
      const altParca = ucgenIcindeMi(x, y, 30, 29, 45, 29, 28, 53);
      if (ustParca || altParca) {
        pikselYaz(x, y, 255, 255, 255, 255);
      }
    }
  }

  const maskeSatirBayt = Math.ceil(G / 32) * 4;
  const maskeBaytlari = Buffer.alloc(maskeSatirBayt * Y, 0);

  // BITMAPINFOHEADER (40 bayt)
  const bmpBaslik = Buffer.alloc(40);
  bmpBaslik.writeUInt32LE(40, 0);
  bmpBaslik.writeInt32LE(G, 4);
  bmpBaslik.writeInt32LE(Y * 2, 8); // XOR + AND maskesi yüksekliği
  bmpBaslik.writeUInt16LE(1, 12);
  bmpBaslik.writeUInt16LE(32, 14);
  bmpBaslik.writeUInt32LE(0, 16);
  bmpBaslik.writeUInt32LE(pikselBaytlari.length + maskeBaytlari.length, 20);

  const goruntuVerisi = Buffer.concat([bmpBaslik, pikselBaytlari, maskeBaytlari]);

  // ICONDIR (6 bayt) + ICONDIRENTRY (16 bayt)
  const icoBaslik = Buffer.alloc(22);
  icoBaslik.writeUInt16LE(0, 0);
  icoBaslik.writeUInt16LE(1, 2); // 1 = ICO
  icoBaslik.writeUInt16LE(1, 4); // 1 görüntü
  icoBaslik.writeUInt8(G, 6);
  icoBaslik.writeUInt8(Y, 7);
  icoBaslik.writeUInt8(0, 8);
  icoBaslik.writeUInt8(0, 9);
  icoBaslik.writeUInt16LE(1, 10);
  icoBaslik.writeUInt16LE(32, 12);
  icoBaslik.writeUInt32LE(goruntuVerisi.length, 14);
  icoBaslik.writeUInt32LE(22, 18);

  const tamIco = Buffer.concat([icoBaslik, goruntuVerisi]);
  fs.mkdirSync(path.dirname(ciktiYolu), { recursive: true });
  fs.writeFileSync(ciktiYolu, tamIco);
  return ciktiYolu;
}

if (require.main === module) {
  const hedef = path.join(__dirname, 'bizbize.ico');
  bizBizeIkonOlustur(hedef);
  console.log('İkon üretildi:', hedef);
}

module.exports = { bizBizeIkonOlustur };
