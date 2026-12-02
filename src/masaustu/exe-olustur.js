'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { packager } = require('@electron/packager');
const { bizBizeIkonOlustur } = require('./ikon-uret');

async function exeDerle() {
  const kokDizin = path.resolve(__dirname, '..', '..');
  const electronPaket = require(path.join(kokDizin, 'node_modules', 'electron', 'package.json'));
  const surum = electronPaket.version;
  const ikonYolu = path.join(__dirname, 'bizbize.ico');
  bizBizeIkonOlustur(ikonYolu);

  const onbellekDizini = path.join(kokDizin, 'veri', 'electron-onbellek');
  fs.mkdirSync(onbellekDizini, { recursive: true });
  const zipAdi = `electron-v${surum}-win32-x64.zip`;
  const zipYolu = path.join(onbellekDizini, zipAdi);

  if (!fs.existsSync(zipYolu) || fs.statSync(zipYolu).size < 50 * 1024 * 1024) {
    const indirmeUrl = `https://github.com/electron/electron/releases/download/v${surum}/${zipAdi}`;
    console.log(`⬇️ Electron v${surum} çalışma motoru indiriliyor (HTTP/1.1 kararlı bağlantı)...`);
    execFileSync(
      'curl.exe',
      ['--http1.1', '-fL', '--retry', '3', '-o', zipYolu, indirmeUrl],
      { stdio: 'inherit' }
    );
  }

  console.log('⚡ BizBize bağımsız Windows masaüstü uygulaması (BizBize.exe) paketleniyor...');

  const ciktiYollari = await packager({
    dir: kokDizin,
    name: 'BizBize',
    platform: 'win32',
    arch: 'x64',
    electronVersion: surum,
    electronZipDir: onbellekDizini,
    out: path.join(kokDizin, 'dist'),
    overwrite: true,
    asar: false,
    icon: ikonYolu,
    win32metadata: {
      CompanyName: 'BizBize',
      FileDescription: 'BizBize — 2 Kisilik Dusuk Pingli PC Ses ve Sohbet',
      ProductName: 'BizBize',
      InternalName: 'BizBize'
    },
    ignore: [
      /^\/dist($|\/)/,
      /^\/veri($|\/)/,
      /^\/test($|\/)/,
      /^\/node_modules($|\/)/
    ]
  });

  const exeYolu = path.join(ciktiYollari[0], 'BizBize.exe');
  console.log('✓ Paketleme tamamlandı:', ciktiYollari[0]);
  console.log('✓ Çalıştırılabilir uygulama:', exeYolu);
}

exeDerle().catch((hata) => {
  console.error('Paketleme hatası:', hata);
  process.exit(1);
});
