'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('BizBizeMasaustu', {
  bagimsizUygulamaMi: true,
  pencereKucult: () => ipcRenderer.send('pencere:kucult'),
  pencereBuyutKucult: () => ipcRenderer.send('pencere:buyut-kucult'),
  pencereTepsiyeGizle: () => ipcRenderer.send('pencere:tepsiye-gizle'),
  oyunOverlayDegistir: () => ipcRenderer.invoke('overlay:degistir'),
  oyunOverlayVeriGonder: (veri) => ipcRenderer.send('overlay:guncelle', veri)
});
