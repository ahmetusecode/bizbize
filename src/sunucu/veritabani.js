'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

/**
 * WhatsApp tarzı kalıcı mesaj geçmişi, okundu bilgisi, yanıt (alıntı) ve emoji tepkileri için
 * yerleşik SQLite (WAL modlu, sıfır gecikmeli) veritabanı katmanı.
 */
class SohbetVeritabani {
  constructor(dosyaYolu) {
    if (dosyaYolu !== ':memory:') {
      fs.mkdirSync(path.dirname(dosyaYolu), { recursive: true });
    }
    this.vt = new DatabaseSync(dosyaYolu);
    this._hazirla();
  }

  _hazirla() {
    this.vt.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA temp_store = MEMORY;

      CREATE TABLE IF NOT EXISTS mesajlar (
        kimlik TEXT PRIMARY KEY,
        oda_ozeti TEXT NOT NULL,
        gonderen_kimlik TEXT NOT NULL,
        gonderen_ad TEXT NOT NULL,
        icerik TEXT NOT NULL,
        sifreli_mi INTEGER NOT NULL DEFAULT 0,
        tur TEXT NOT NULL DEFAULT 'metin',
        dosya_adi TEXT,
        dosya_boyutu INTEGER,
        dosya_veri TEXT,
        yanit_kimlik TEXT,
        yanit_ozet TEXT,
        yanit_gonderen TEXT,
        durum TEXT NOT NULL DEFAULT 'iletildi',
        tepkiler_json TEXT NOT NULL DEFAULT '{}',
        olusturulma_zamani INTEGER NOT NULL,
        silindi_mi INTEGER NOT NULL DEFAULT 0
      );

      CREATE INDEX IF NOT EXISTS dizin_mesajlar_oda_zaman
        ON mesajlar (oda_ozeti, olusturulma_zamani ASC);
    `);

    this.sorgular = {
      ekle: this.vt.prepare(`
        INSERT INTO mesajlar (
          kimlik, oda_ozeti, gonderen_kimlik, gonderen_ad, icerik, sifreli_mi,
          tur, dosya_adi, dosya_boyutu, dosya_veri,
          yanit_kimlik, yanit_ozet, yanit_gonderen,
          durum, tepkiler_json, olusturulma_zamani, silindi_mi
        ) VALUES (
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?, 0
        )
      `),
      gecmisiGetir: this.vt.prepare(`
        SELECT * FROM mesajlar
        WHERE oda_ozeti = ? AND silindi_mi = 0
        ORDER BY olusturulma_zamani DESC
        LIMIT ?
      `),
      tekGetir: this.vt.prepare(`
        SELECT * FROM mesajlar WHERE kimlik = ? AND oda_ozeti = ?
      `),
      okunduIsaretle: this.vt.prepare(`
        UPDATE mesajlar
        SET durum = 'okundu'
        WHERE oda_ozeti = ? AND gonderen_kimlik != ? AND durum != 'okundu' AND silindi_mi = 0
      `),
      okunmamislariGetir: this.vt.prepare(`
        SELECT kimlik FROM mesajlar
        WHERE oda_ozeti = ? AND gonderen_kimlik != ? AND durum != 'okundu' AND silindi_mi = 0
      `),
      tepkiGuncelle: this.vt.prepare(`
        UPDATE mesajlar SET tepkiler_json = ? WHERE kimlik = ? AND oda_ozeti = ?
      `),
      mesajSil: this.vt.prepare(`
        UPDATE mesajlar
        SET silindi_mi = 1, icerik = '', dosya_veri = NULL
        WHERE kimlik = ? AND oda_ozeti = ? AND gonderen_kimlik = ?
      `)
    };
  }

  mesajKaydet(m) {
    this.sorgular.ekle.run(
      m.kimlik,
      m.odaOzeti,
      m.gonderenKimlik,
      m.gonderenAd,
      m.icerik || '',
      m.sifreliMi ? 1 : 0,
      m.tur || 'metin',
      m.dosyaAdi || null,
      m.dosyaBoyutu || null,
      m.dosyaVeri || null,
      m.yanitKimlik || null,
      m.yanitOzet || null,
      m.yanitGonderen || null,
      m.durum || 'iletildi',
      JSON.stringify(m.tepkiler || {}),
      m.olusturulmaZamani
    );
    return this._satiriDonustur(this.sorgular.tekGetir.get(m.kimlik, m.odaOzeti));
  }

  gecmisiListele(odaOzeti, sinir = 150) {
    const satirlar = this.sorgular.gecmisiGetir.all(odaOzeti, sinir);
    return satirlar.reverse().map((s) => this._satiriDonustur(s));
  }

  okunduYap(odaOzeti, okuyanKimlik) {
    const etkilenenler = this.sorgular.okunmamislariGetir
      .all(odaOzeti, okuyanKimlik)
      .map((s) => s.kimlik);
    if (etkilenenler.length > 0) {
      this.sorgular.okunduIsaretle.run(odaOzeti, okuyanKimlik);
    }
    return etkilenenler;
  }

  tepkiDegistir(odaOzeti, mesajKimlik, kullaniciAd, emoji) {
    const mevcut = this.sorgular.tekGetir.get(mesajKimlik, odaOzeti);
    if (!mevcut || mevcut.silindi_mi) return null;

    let tepkiler = {};
    try {
      tepkiler = JSON.parse(mevcut.tepkiler_json || '{}');
    } catch {
      tepkiler = {};
    }

    if (!Array.isArray(tepkiler[emoji])) {
      tepkiler[emoji] = [];
    }

    const dizin = tepkiler[emoji].indexOf(kullaniciAd);
    if (dizin >= 0) {
      tepkiler[emoji].splice(dizin, 1);
      if (tepkiler[emoji].length === 0) {
        delete tepkiler[emoji];
      }
    } else {
      tepkiler[emoji].push(kullaniciAd);
    }

    this.sorgular.tepkiGuncelle.run(JSON.stringify(tepkiler), mesajKimlik, odaOzeti);
    return tepkiler;
  }

  mesajSil(odaOzeti, mesajKimlik, isteyenKimlik) {
    const sonuc = this.sorgular.mesajSil.run(mesajKimlik, odaOzeti, isteyenKimlik);
    return sonuc.changes > 0;
  }

  kapat() {
    try {
      this.vt.close();
    } catch {}
  }

  _satiriDonustur(satir) {
    if (!satir) return null;
    let tepkiler = {};
    try {
      tepkiler = JSON.parse(satir.tepkiler_json || '{}');
    } catch {}

    return {
      kimlik: satir.kimlik,
      gonderenKimlik: satir.gonderen_kimlik,
      gonderenAd: satir.gonderen_ad,
      icerik: satir.icerik,
      sifreliMi: Boolean(satir.sifreli_mi),
      tur: satir.tur,
      dosyaAdi: satir.dosya_adi,
      dosyaBoyutu: satir.dosya_boyutu,
      dosyaVeri: satir.dosya_veri,
      yanit: satir.yanit_kimlik
        ? {
            kimlik: satir.yanit_kimlik,
            ozet: satir.yanit_ozet,
            gonderen: satir.yanit_gonderen
          }
        : null,
      durum: satir.durum,
      tepkiler,
      olusturulmaZamani: satir.olusturulma_zamani
    };
  }
}

module.exports = { SohbetVeritabani };
