'use strict';

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { bizBizeSunucusuOlustur } = require('../sunucu/sunucu');

/**
 * BizBize PC Masaüstü Başlatıcısı:
 * 1. Yerel düşük gecikmeli WebSocket + SQLite sunucusunu başlatır.
 * 2. Windows'ta 1ms ses zamanlayıcısı (WINMM) ve oyun içi global kısayol köprüsünü çalıştırır.
 * 3. Sekmesiz ve adres çubuksuz yerel masaüstü uygulama penceresini (--app modu) açar.
 */
function masaustuTarayicisiBul() {
  if (process.platform !== 'win32') return null;

  const adayYollar = [
    path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Microsoft\\Edge\\Application\\msedge.exe'),
    path.join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Microsoft\\Edge\\Application\\msedge.exe'),
    path.join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Google\\Chrome\\Application\\chrome.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe')
  ];

  for (const yol of adayYollar) {
    if (yol && fs.existsSync(yol)) return yol;
  }
  return null;
}

async function baslat() {
  const sunucu = bizBizeSunucusuOlustur();
  const { port, yerelAdresler } = await sunucu.baslat();
  const uygulamaUrl = `http://127.0.0.1:${port}`;

  console.log('\n======================================================');
  console.log('  ⚡ BizBize — PC Masaüstü Oyun & Sohbet Modu Aktif');
  console.log('======================================================');
  console.log(`  • Masaüstü Adresi    : ${uygulamaUrl}`);
  for (const a of yerelAdresler) {
    console.log(`  • Arkadaş Davet Ağı  : ws://${a.ip}:${port}/ws  (${a.agAdi})`);
  }
  console.log('  • Oyun Kısayolları   : F9 (Mikrofon) | F10 (Kulaklık) | Mouse4/SağCtrl (Bas-Konuş)');
  console.log('======================================================\n');

  let kisayolSureci = null;

  // Windows arka plan oyun kısayol köprüsünü başlat
  if (process.platform === 'win32' && process.env.BIZBIZE_TEST_MODU !== '1') {
    const psBetikYolu = path.join(__dirname, 'oyun-kisayol-koprusu.ps1');
    kisayolSureci = spawn(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psBetikYolu, '-Port', String(port)],
      { stdio: 'ignore', windowsHide: true }
    );
    kisayolSureci.unref();

    // Gerçek masaüstü uygulama penceresi olarak aç
    const tarayiciYolu = masaustuTarayicisiBul();
    if (tarayiciYolu) {
      const profilDizini = path.join(__dirname, '..', '..', 'veri', 'masaustu-pencere-profili');
      const pencere = spawn(
        tarayiciYolu,
        [
          `--app=${uygulamaUrl}`,
          `--user-data-dir=${profilDizini}`,
          '--window-size=1120,740',
          '--autoplay-policy=no-user-gesture-required',
          '--disable-background-timer-throttling',
          '--disable-renderer-backgrounding'
        ],
        { detached: true, stdio: 'ignore' }
      );
      pencere.unref();
    } else {
      spawn('cmd.exe', ['/c', 'start', '', uygulamaUrl], { detached: true, stdio: 'ignore' }).unref();
    }
  }

  const temizKapat = async () => {
    if (kisayolSureci && !kisayolSureci.killed) {
      try { kisayolSureci.kill(); } catch {}
    }
    await sunucu.durdur();
    process.exit(0);
  };

  process.on('SIGINT', temizKapat);
  process.on('SIGTERM', temizKapat);
}

baslat().catch((hata) => {
  console.error('BizBize başlatılamadı:', hata.message);
  process.exit(1);
});
