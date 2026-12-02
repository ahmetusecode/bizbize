'use strict';

/**
 * Özel Oda Anahtarından türetilen uçtan uca AES-256-GCM şifreleme katmanı.
 * Mesaj içerikleri ağa çıkmadan önce şifrelenir; anahtarı bilmeyen hiç kimse okuyamaz.
 */
window.BizBizeKripto = (() => {
  const metinKodlayici = new TextEncoder();
  const metinCozucu = new TextDecoder();
  const SABIT_TUZ = metinKodlayici.encode('BizBize-2Kisilik-OzelHat-Tuz-v1');

  function baytlariBase64Yap(baytDizisi) {
    let ikili = '';
    const dilimBoyutu = 0x8000;
    for (let i = 0; i < baytDizisi.length; i += dilimBoyutu) {
      ikili += String.fromCharCode(...baytDizisi.subarray(i, i + dilimBoyutu));
    }
    return btoa(ikili);
  }

  function base64BaytlaraCevir(base64Metni) {
    const ikili = atob(base64Metni);
    const sonuc = new Uint8Array(ikili.length);
    for (let i = 0; i < ikili.length; i++) {
      sonuc[i] = ikili.charCodeAt(i);
    }
    return sonuc;
  }

  async function anahtarTuret(parola) {
    if (!window.crypto || !window.crypto.subtle) return null;
    const hamAnahtar = await window.crypto.subtle.importKey(
      'raw',
      metinKodlayici.encode(parola),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );

    return window.crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: SABIT_TUZ,
        iterations: 100000,
        hash: 'SHA-256'
      },
      hamAnahtar,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function metinSifrele(acikMetin, aesAnahtari) {
    if (!aesAnahtari || !acikMetin) return { icerik: acikMetin, sifreliMi: false };
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const sifreliTampon = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      aesAnahtari,
      metinKodlayici.encode(acikMetin)
    );
    const birlesik = new Uint8Array(iv.length + sifreliTampon.byteLength);
    birlesik.set(iv, 0);
    birlesik.set(new Uint8Array(sifreliTampon), iv.length);
    return {
      icerik: baytlariBase64Yap(birlesik),
      sifreliMi: true
    };
  }

  async function metinCoz(sifreliBase64, aesAnahtari) {
    if (!aesAnahtari || !sifreliBase64) return sifreliBase64;
    try {
      const birlesik = base64BaytlaraCevir(sifreliBase64);
      if (birlesik.length <= 12) return '[Şifre çözülemedi]';
      const iv = birlesik.subarray(0, 12);
      const govde = birlesik.subarray(12);
      const cozulmusTampon = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        aesAnahtari,
        govde
      );
      return metinCozucu.decode(cozulmusTampon);
    } catch {
      return '🔒 [Farklı oda parolası ile şifrelenmiş mesaj]';
    }
  }

  return {
    anahtarTuret,
    metinSifrele,
    metinCoz
  };
})();
