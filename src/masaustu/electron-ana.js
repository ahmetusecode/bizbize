'use strict';

/**
 * İsteğe bağlı bağımsız Electron sarmalayıcısı (`npm install -D electron && npm run electron`).
 * Arka planda ses kesilmemesi için Chromium zamanlayıcı kısıtlamalarını kapatır
 * ve sistem genelinde F9 / F10 kısayollarını kaydeder.
 */
const { app, BrowserWindow, globalShortcut, session } = require('electron');
const { bizBizeSunucusuOlustur } = require('../sunucu/sunucu');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

let anaPencere = null;
let sunucu = null;

async function pencereOlustur() {
  sunucu = bizBizeSunucusuOlustur({ port: 0 });
  const { port } = await sunucu.baslat();

  session.defaultSession.setPermissionRequestHandler((_wc, izin, geriCagirim) => {
    const izinli = ['media', 'display-capture', 'notifications', 'clipboard-sanitized-write'];
    geriCagirim(izinli.includes(izin));
  });

  anaPencere = new BrowserWindow({
    width: 1120,
    height: 740,
    minWidth: 820,
    minHeight: 560,
    title: 'BizBize — 2 Kişilik Düşük Pingli PC Ses & Sohbet',
    backgroundColor: '#0b0e14',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });

  await anaPencere.loadURL(`http://127.0.0.1:${port}`);

  const kisayolGonder = (eylem) => {
    fetch(`http://127.0.0.1:${port}/api/yerel-kisayol`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eylem, aktif: true })
    }).catch(() => {});
  };

  globalShortcut.register('F9', () => kisayolGonder('mikrofon-degistir'));
  globalShortcut.register('CommandOrControl+Shift+M', () => kisayolGonder('mikrofon-degistir'));
  globalShortcut.register('F10', () => kisayolGonder('kulaklik-degistir'));
  globalShortcut.register('CommandOrControl+Shift+D', () => kisayolGonder('kulaklik-degistir'));
}

app.whenReady().then(pencereOlustur);

app.on('will-quit', async () => {
  globalShortcut.unregisterAll();
  if (sunucu) await sunucu.durdur();
});
