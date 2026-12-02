'use strict';

const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');

const KOK_DIZIN = path.resolve(__dirname, '..', '..');
// GitHub Resmi CLI Cihaz Akışı (RFC 8628 OAuth Device Flow) İstemci Kimliği
const GITHUB_OAUTH_ISTEMCI_ID = '178c6fc778ccc68e1d6a';
const YOKSAYILANLAR = new Set([
  'node_modules',
  'dist',
  'veri',
  '.git',
  '.DS_Store',
  'Thumbs.db',
  '.env'
]);

function dosyalariTopla(dizin, goreliOnEk = '') {
  const girdiler = fs.readdirSync(dizin, { withFileTypes: true });
  const dosyalar = [];

  for (const girdi of girdiler) {
    if (YOKSAYILANLAR.has(girdi.name)) continue;
    if (girdi.name.endsWith('.sqlite') || girdi.name.endsWith('.sqlite-wal') || girdi.name.endsWith('.sqlite-shm')) {
      continue;
    }

    const tamYol = path.join(dizin, girdi.name);
    const goreliYol = goreliOnEk ? `${goreliOnEk}/${girdi.name}` : girdi.name;

    if (girdi.isDirectory()) {
      dosyalar.push(...dosyalariTopla(tamYol, goreliYol));
    } else if (girdi.isFile()) {
      dosyalar.push({
        yol: goreliYol,
        icerikBase64: fs.readFileSync(tamYol).toString('base64')
      });
    }
  }
  return dosyalar;
}

async function githubIstek(yol, secenekler, token) {
  const yanit = await fetch(`https://api.github.com${yol}`, {
    ...secenekler,
    headers: {
      'Accept': 'application/vnd.github+json',
      'Authorization': `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'BizBize-Yukleyici/1.0',
      'Content-Type': 'application/json',
      ...(secenekler?.headers || {})
    }
  });

  const metin = await yanit.text();
  let veri = null;
  try {
    veri = metin ? JSON.parse(metin) : null;
  } catch {
    veri = { ham: metin };
  }

  if (!yanit.ok) {
    const hata = new Error(veri?.message || `GitHub API hatası (${yanit.status})`);
    hata.durumKodu = yanit.status;
    hata.detay = veri;
    throw hata;
  }
  return veri;
}

async function repoyaYukle({ token, repoAdi = 'bizbize', gizliMi = false, aciklama }) {
  const kullanici = await githubIstek('/user', { method: 'GET' }, token);
  const sahip = kullanici.login;
  console.log(`✓ GitHub hesabı doğrulandı: @${sahip}`);

  let repoBilgi;
  let yeniOlustu = false;
  try {
    repoBilgi = await githubIstek(`/repos/${sahip}/${repoAdi}`, { method: 'GET' }, token);
    console.log(`• Mevcut depo bulundu: ${repoBilgi.html_url}`);
  } catch (err) {
    if (err.durumKodu !== 404) throw err;
    repoBilgi = await githubIstek('/user/repos', {
      method: 'POST',
      body: JSON.stringify({
        name: repoAdi,
        description: aciklama || 'Sadece 2 kişilik, topluluksuz, WhatsApp tarzı mesajlaşmalı ve oyun içi düşük pingli PC sesli konuşma uygulaması.',
        private: Boolean(gizliMi),
        auto_init: true
      })
    }, token);
    yeniOlustu = true;
    console.log(`✓ Yeni GitHub deposu oluşturuldu: ${repoBilgi.html_url}`);
    // auto_init sonrası ana dal referansının hazır olması için kısa bekleme
    await new Promise((r) => setTimeout(r, 1500));
  }

  const varsayilanDal = repoBilgi.default_branch || 'main';
  let ustCommitSha = null;
  try {
    const dalRef = await githubIstek(`/repos/${sahip}/${repoAdi}/git/ref/heads/${varsayilanDal}`, { method: 'GET' }, token);
    ustCommitSha = dalRef.object.sha;
  } catch {}

  // Boş depoysa önce README ile başlatıp Git veritabanını etkinleştir
  if (!ustCommitSha) {
    const readmeDosya = Buffer.from('# BizBize\n', 'utf8').toString('base64');
    await githubIstek(`/repos/${sahip}/${repoAdi}/contents/README.md`, {
      method: 'PUT',
      body: JSON.stringify({
        message: 'İlk kurulum',
        content: readmeDosya
      })
    }, token);
    const dalRef = await githubIstek(`/repos/${sahip}/${repoAdi}/git/ref/heads/${varsayilanDal}`, { method: 'GET' }, token);
    ustCommitSha = dalRef.object.sha;
  }

  const dosyalar = dosyalariTopla(KOK_DIZIN);
  console.log(`• ${dosyalar.length} proje dosyası GitHub'a yükleniyor...`);

  const agacOgeleri = [];
  for (const d of dosyalar) {
    const blob = await githubIstek(`/repos/${sahip}/${repoAdi}/git/blobs`, {
      method: 'POST',
      body: JSON.stringify({
        content: d.icerikBase64,
        encoding: 'base64'
      })
    }, token);

    agacOgeleri.push({
      path: d.yol,
      mode: '100644',
      type: 'blob',
      sha: blob.sha
    });
  }

  const yeniAgac = await githubIstek(`/repos/${sahip}/${repoAdi}/git/trees`, {
    method: 'POST',
    body: JSON.stringify({
      tree: agacOgeleri
    })
  }, token);

  const yeniCommit = await githubIstek(`/repos/${sahip}/${repoAdi}/git/commits`, {
    method: 'POST',
    body: JSON.stringify({
      message: '⚡ BizBize: 2 kişilik düşük pingli PC sesli konuşma ve mesajlaşma uygulaması',
      tree: yeniAgac.sha,
      parents: ustCommitSha ? [ustCommitSha] : []
    })
  }, token);

  await githubIstek(`/repos/${sahip}/${repoAdi}/git/refs/heads/${varsayilanDal}`, {
    method: 'PATCH',
    body: JSON.stringify({
      sha: yeniCommit.sha,
      force: true
    })
  }, token);

  console.log('\n======================================================');
  console.log('  🎉 PROJE GITHUB HESABINA BAŞARIYLA KAYDEDİLDİ!');
  console.log(`  🔗 Depo Adresi: ${repoBilgi.html_url}`);
  console.log(`  📦 Yüklenen Dosya Sayısı: ${dosyalar.length}`);
  console.log(`  🔒 Görünürlük: ${repoBilgi.private ? 'Özel (Private)' : 'Herkese Açık (Public)'}`);
  console.log('======================================================\n');

  return {
    url: repoBilgi.html_url,
    sahip,
    repoAdi,
    yeniOlustu,
    dosyaSayisi: dosyalar.length
  };
}

function soruSor(rl, metin) {
  return new Promise((coz) => rl.question(metin, (cevap) => coz(cevap.trim())));
}

async function cihazKoduBaslat() {
  const yanit = await fetch('https://github.com/login/device/code', {
    method: 'POST',
    headers: {
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      'User-Agent': 'BizBize-Yukleyici/1.0'
    },
    body: JSON.stringify({
      client_id: GITHUB_OAUTH_ISTEMCI_ID,
      scope: 'repo'
    })
  });
  if (!yanit.ok) {
    throw new Error(`GitHub cihaz kodu alınamadı (${yanit.status})`);
  }
  return yanit.json();
}

async function cihazOnayiBekle(deviceCode, aralikSn = 5, sureSn = 600) {
  const bitis = Date.now() + sureSn * 1000;
  let beklemeMs = Math.max(5, aralikSn) * 1000;

  while (Date.now() < bitis) {
    await new Promise((r) => setTimeout(r, beklemeMs));
    let veri = null;
    try {
      const yanit = await fetch('https://github.com/login/device/access_token', {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          'User-Agent': 'BizBize-Yukleyici/1.0'
        },
        body: JSON.stringify({
          client_id: GITHUB_OAUTH_ISTEMCI_ID,
          device_code: deviceCode,
          grant_type: 'urn:ietf:params:oauth:grant-type:device_code'
        })
      });
      const hamMetin = await yanit.text();
      if (hamMetin.trim().startsWith('<')) {
        // GitHub geçici HTML yanıtı (502/503/504) döndürdüyse bir sonraki sorguyu bekle
        continue;
      }
      veri = JSON.parse(hamMetin);
    } catch (agHatasi) {
      const kod = agHatasi?.cause?.code;
      if (kod === 'EACCES' || kod === 'ENOTFOUND') {
        throw agHatasi;
      }
      continue;
    }
    if (veri.access_token) {
      return veri.access_token;
    }
    if (veri.error === 'slow_down') {
      beklemeMs += 5000;
    } else if (veri.error && veri.error !== 'authorization_pending') {
      throw new Error(`GitHub yetkilendirme hatası: ${veri.error_description || veri.error}`);
    }
  }
  throw new Error('GitHub cihaz onayı zaman aşımına uğradı.');
}

if (require.main === module) {
  (async () => {
    let token = process.env.GITHUB_TOKEN || '';
    let repoAdi = process.env.GITHUB_REPO || 'bizbize';
    let gizliMi = process.env.GITHUB_PRIVATE === '1' || process.env.GITHUB_PRIVATE === 'true';

    if (!token) {
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      console.log('\n📦 BizBize — GitHub Otomatik Repo Kaydedici (Git kurulumu gerektirmez)\n');
      token = await soruSor(rl, 'GitHub Kişisel Erişim Anahtarın (Token): ');
      const girilenAd = await soruSor(rl, 'Depo adı (Varsayılan: bizbize): ');
      if (girilenAd) repoAdi = girilenAd;
      const gizliCevap = await soruSor(rl, 'Depo gizli (Private) olsun mu? (e/H): ');
      gizliMi = gizliCevap.toLowerCase().startsWith('e');
      rl.close();
    }

    if (!token) {
      console.error('Hata: GitHub erişim anahtarı (GITHUB_TOKEN) girilmedi.');
      process.exit(1);
    }

    await repoyaYukle({ token, repoAdi, gizliMi });
  })().catch((hata) => {
    console.error('GitHub yükleme hatası:', hata.message);
    process.exit(1);
  });
}

module.exports = { repoyaYukle, dosyalariTopla, cihazKoduBaslat, cihazOnayiBekle };
