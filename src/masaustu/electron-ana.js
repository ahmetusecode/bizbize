'use strict';

/**
 * BizBize — Bağımsız Windows Masaüstü Uygulaması (Chrome/Tarayıcı Bağımsız!)
 *
 * Özellikler:
 * 1. Kendi özel çerçevesiz koyu penceresi (Frameless Custom Titlebar)
 * 2. Sağ alt Sistem Tepsisi (System Tray — oyundayken çarpıya basınca arka planda çalışmaya devam eder)
 * 3. Her zaman oyunun üstünde duran şeffaf Mini Oyun Gösterge Penceresi (Overlay)
 * 4. 60 FPS yerleşik ekran/oyun yakalama (desktopCapturer)
 * 5. WINMM 1ms çekirdek zamanlayıcısı + F9 / F10 / Mouse4 global oyun kısayolları
 */
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  ipcMain,
  globalShortcut,
  desktopCapturer,
  session,
  nativeImage
} = require('electron');
const { bizBizeSunucusuOlustur } = require('../sunucu/sunucu');
const { bizBizeIkonOlustur } = require('./ikon-uret');

// Oyun arka planında sesin asla kesilmemesi ve sıfır gecikme için Chromium bayrakları
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('enable-features', 'WebRTCPipeWireCapturer');

let anaPencere = null;
let overlayPencere = null;
let tepsi = null;
let sunucu = null;
let aktifPort = 3456;
let kisayolSureci = null;
let gercekCikisYapiliyorMu = false;

function ikonYoluHazirla() {
  const veriDizini = app.isPackaged ? app.getPath('userData') : __dirname;
  const ikonYolu = path.join(veriDizini, 'bizbize.ico');
  if (!fs.existsSync(ikonYolu)) {
    try {
      bizBizeIkonOlustur(ikonYolu);
    } catch {}
  }
  return ikonYolu;
}

function yerelKisayolTetikle(eylem, aktif = true) {
  fetch(`http://127.0.0.1:${aktifPort}/api/yerel-kisayol`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eylem, aktif })
  }).catch(() => {});
}

function overlayPenceresiAcKapat() {
  if (overlayPencere && !overlayPencere.isDestroyed()) {
    overlayPencere.close();
    overlayPencere = null;
    return false;
  }

  overlayPencere = new BrowserWindow({
    width: 265,
    height: 92,
    x: 24,
    y: 24,
    frame: false,
    transparent: true,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  overlayPencere.setAlwaysOnTop(true, 'screen-saver');
  overlayPencere.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlayPencere.setIgnoreMouseEvents(true);

  const overlayHtml = `<!DOCTYPE html>
  <html lang="tr"><head><meta charset="UTF-8"><style>
    body {
      margin: 0; padding: 10px 12px;
      background: rgba(11, 14, 20, 0.82);
      border: 1px solid rgba(52, 211, 153, 0.35);
      border-radius: 12px;
      font-family: 'Segoe UI', sans-serif;
      color: #f1f5f9;
      overflow: hidden;
    }
    .ust { display: flex; justify-content: space-between; font-size: 11.5px; margin-bottom: 8px; }
    .marka { color: #34d399; font-weight: 700; }
    .ping { color: #38bdf8; font-weight: 800; }
    .kisiler { display: flex; gap: 8px; font-size: 12px; }
    .kutu { padding: 4px 9px; border-radius: 8px; background: rgba(24, 31, 46, 0.9); border: 1px solid transparent; }
    .konusuyor { border-color: #34d399; box-shadow: 0 0 8px rgba(16, 185, 129, 0.55); }
  </style></head><body>
    <div class="ust"><span class="marka">⚡ BizBize</span><span id="ov-ping" class="ping">-- ms</span></div>
    <div class="kisiler">
      <div id="ov-sen" class="kutu">🎙️ Sen</div>
      <div id="ov-ark" class="kutu">🎧 Arkadaş</div>
    </div>
  </body></html>`;

  overlayPencere.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(overlayHtml)}`);
  return true;
}

function sistemTepsisiOlustur(ikonYolu) {
  try {
    const gorsel = nativeImage.createFromPath(ikonYolu);
    tepsi = new Tray(gorsel);
    tepsi.setToolTip('BizBize — 2 Kişilik Düşük Pingli PC Ses & Sohbet');

    const baglamMenusu = Menu.buildFromTemplate([
      {
        label: '⚡ BizBize Penceresini Aç',
        click: () => {
          if (anaPencere) {
            anaPencere.show();
            anaPencere.focus();
          }
        }
      },
      {
        label: '🪟 Oyun Üstü Mini Göstergeyi Aç/Kapat',
        click: () => overlayPenceresiAcKapat()
      },
      { type: 'separator' },
      {
        label: '🎙️ Mikrofonu Kapat / Aç (F9)',
        click: () => yerelKisayolTetikle('mikrofon-degistir')
      },
      {
        label: '🎧 Kulaklığı Sağırlaştır / Aç (F10)',
        click: () => yerelKisayolTetikle('kulaklik-degistir')
      },
      { type: 'separator' },
      {
        label: '🚪 Tamamen Çık',
        click: () => {
          gercekCikisYapiliyorMu = true;
          app.quit();
        }
      }
    ]);

    tepsi.setContextMenu(baglamMenusu);
    tepsi.on('double-click', () => {
      if (anaPencere) {
        anaPencere.show();
        anaPencere.focus();
      }
    });
  } catch {}
}

async function uygulamayiBaslat() {
  const ikonYolu = ikonYoluHazirla();
  const veritabaniDizini = app.getPath('userData');
  const veritabaniYolu = path.join(veritabaniDizini, 'sohbet.sqlite');

  // Tercihen 3456 portunu aç, meşgulse otomatik boş port bul
  try {
    sunucu = bizBizeSunucusuOlustur({ port: 3456, veritabaniYolu });
    const bilgi = await sunucu.baslat();
    aktifPort = bilgi.port;
  } catch {
    sunucu = bizBizeSunucusuOlustur({ port: 0, veritabaniYolu });
    const bilgi = await sunucu.baslat();
    aktifPort = bilgi.port;
  }

  // Medya (Mikrofon) ve 60 FPS Ekran/Oyun Paylaşımı izinlerini otomatik onayla
  session.defaultSession.setPermissionRequestHandler((_wc, izin, geriCagirim) => {
    const izinli = ['media', 'display-capture', 'notifications', 'clipboard-sanitized-write'];
    geriCagirim(izinli.includes(izin));
  });

  session.defaultSession.setDisplayMediaRequestHandler(async (_istek, geriCagirim) => {
    try {
      const kaynaklar = await desktopCapturer.getSources({ types: ['screen', 'window'] });
      if (kaynaklar.length > 0) {
        geriCagirim({ video: kaynaklar[0], audio: 'loopback' });
      } else {
        geriCagirim({});
      }
    } catch {
      geriCagirim({});
    }
  });

  anaPencere = new BrowserWindow({
    width: 1150,
    height: 760,
    minWidth: 840,
    minHeight: 580,
    frame: false,
    icon: ikonYolu,
    title: 'BizBize',
    backgroundColor: '#0b0e14',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });

  anaPencere.on('close', (e) => {
    if (!gercekCikisYapiliyorMu && tepsi) {
      e.preventDefault();
      anaPencere.hide();
    }
  });

  await anaPencere.loadURL(`http://127.0.0.1:${aktifPort}`);

  sistemTepsisiOlustur(ikonYolu);

  // Sistem geneli kısayollar
  globalShortcut.register('F9', () => yerelKisayolTetikle('mikrofon-degistir'));
  globalShortcut.register('CommandOrControl+Shift+M', () => yerelKisayolTetikle('mikrofon-degistir'));
  globalShortcut.register('F10', () => yerelKisayolTetikle('kulaklik-degistir'));
  globalShortcut.register('CommandOrControl+Shift+D', () => yerelKisayolTetikle('kulaklik-degistir'));

  // WINMM 1ms zamanlayıcı ve Fare Yan Tuş (Mouse4) Bas-Konuş köprüsü
  if (process.platform === 'win32') {
    const psYolu = path.join(__dirname, 'oyun-kisayol-koprusu.ps1');
    if (fs.existsSync(psYolu)) {
      kisayolSureci = spawn(
        'powershell.exe',
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psYolu, '-Port', String(aktifPort)],
        { stdio: 'ignore', windowsHide: true }
      );
      kisayolSureci.unref();
    }
  }

  // Test modunda başlatıldıysa pencere açıldığını doğrulayıp temiz çıkış yap
  if (process.env.BIZBIZE_DOGRULAMA_TESTI === '1') {
    console.log('BAGIMSIZ_MASAUSTU_HAZIR:' + aktifPort);
    setTimeout(() => {
      gercekCikisYapiliyorMu = true;
      app.quit();
    }, 1200);
  }
}

// Özel Çerçevesiz Pencere Başlık Çubuğu IPC Olayları
ipcMain.on('pencere:kucult', () => anaPencere?.minimize());
ipcMain.on('pencere:buyut-kucult', () => {
  if (!anaPencere) return;
  if (anaPencere.isMaximized()) {
    anaPencere.unmaximize();
  } else {
    anaPencere.maximize();
  }
});
ipcMain.on('pencere:tepsiye-gizle', () => {
  if (tepsi && anaPencere) {
    anaPencere.hide();
  } else {
    gercekCikisYapiliyorMu = true;
    app.quit();
  }
});
ipcMain.handle('overlay:degistir', () => overlayPenceresiAcKapat());
ipcMain.on('overlay:guncelle', (_olay, bilgi) => {
  if (!overlayPencere || overlayPencere.isDestroyed()) return;
  const kod = `
    (() => {
      ${typeof bilgi?.pingMs === 'number' ? `document.getElementById('ov-ping').textContent = '${bilgi.pingMs} ms';` : ''}
      ${'senKonusuyor' in (bilgi || {}) ? `document.getElementById('ov-sen').className = 'kutu ${bilgi.senKonusuyor ? 'konusuyor' : ''}';` : ''}
      ${'arkadasKonusuyor' in (bilgi || {}) ? `document.getElementById('ov-ark').className = 'kutu ${bilgi.arkadasKonusuyor ? 'konusuyor' : ''}';` : ''}
      ${bilgi?.arkadasAd ? `document.getElementById('ov-ark').textContent = '🎧 ' + ${JSON.stringify(bilgi.arkadasAd)};` : ''}
    })();
  `;
  overlayPencere.webContents.executeJavaScript(kod).catch(() => {});
});

// Tek örnek kilidi (uygulamaya ikinci kez tıklanırsa mevcut pencereyi öne getirir)
const tekOrnekKilidi = app.requestSingleInstanceLock();
if (!tekOrnekKilidi) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (anaPencere) {
      anaPencere.show();
      if (anaPencere.isMinimized()) anaPencere.restore();
      anaPencere.focus();
    }
  });

  app.whenReady().then(uygulamayiBaslat);
}

app.on('will-quit', async () => {
  globalShortcut.unregisterAll();
  if (kisayolSureci && !kisayolSureci.killed) {
    try { kisayolSureci.kill(); } catch {}
  }
  if (sunucu) await sunucu.durdur();
});
