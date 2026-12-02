param(
  [int]$Port = 3456
)

# Discord'un WINMM.dll (timeBeginPeriod) ve düşük seviyeli tuş okuma mimarisinden esinlenen
# Windows Oyun İçi Global Kısayol ve 1ms Zamanlayıcı Köprüsü.
# Tam ekran oyundayken bile F9 (Mikrofon), F10 (Kulaklık) ve Mouse4 / Sağ Alt (Bas-Konuş) tuşlarını yakalar.

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

public static class OyunZamanlayiciVeGiris {
    [DllImport("winmm.dll", EntryPoint = "timeBeginPeriod")]
    public static extern uint ZamanlayiciBaslat(uint uMilliseconds);

    [DllImport("winmm.dll", EntryPoint = "timeEndPeriod")]
    public static extern uint ZamanlayiciBitir(uint uMilliseconds);

    [DllImport("user32.dll")]
    public static extern short GetAsyncKeyState(int vKey);

    public static bool TusBasiliMi(int vKey) {
        return (GetAsyncKeyState(vKey) & 0x8000) != 0;
    }
}
"@

# Windows çekirdek zamanlayıcısını 1ms düşük gecikme moduna geçir
[OyunZamanlayiciVeGiris]::ZamanlayiciBaslat(1) | Out-Null

$HedefUrl = "http://127.0.0.1:$Port/api/yerel-kisayol"
$OncekiF9 = $false
$OncekiF10 = $false
$OncekiBasKonus = $false

# Sanal Tuş Kodları:
# 0x78 = F9 (Mikrofon Kapat/Aç)
# 0x79 = F10 (Kulaklık Sağırlaştır/Aç)
# 0x05 = Mouse XButton1 (Fare Yan Tuş 4 - Oyunlarda en rahat Bas-Konuş tuşu!)
# 0x56 = V Tuşu (Ctrl+Alt basılı değilken veya Mouse4 ile birlikte)

function KisayolBildir([string]$Eylem, [bool]$Aktif) {
  try {
    $Govde = @{ eylem = $Eylem; aktif = $Aktif } | ConvertTo-Json -Compress
    Invoke-RestMethod -Uri $HedefUrl -Method Post -Body $Govde -ContentType "application/json" -TimeoutSec 1 | Out-Null
  } catch {}
}

try {
  while ($true) {
    $SimdiF9 = [OyunZamanlayiciVeGiris]::TusBasiliMi(0x78)
    if ($SimdiF9 -and -not $OncekiF9) {
      KisayolBildir "mikrofon-degistir" $true
    }
    $OncekiF9 = $SimdiF9

    $SimdiF10 = [OyunZamanlayiciVeGiris]::TusBasiliMi(0x79)
    if ($SimdiF10 -and -not $OncekiF10) {
      KisayolBildir "kulaklik-degistir" $true
    }
    $OncekiF10 = $SimdiF10

    # Fare Yan Tuş (Mouse4) veya Sağ-Ctrl ile oyun içi Bas-Konuş
    $SimdiBasKonus = [OyunZamanlayiciVeGiris]::TusBasiliMi(0x05) -or [OyunZamanlayiciVeGiris]::TusBasiliMi(0xA3)
    if ($SimdiBasKonus -ne $OncekiBasKonus) {
      KisayolBildir "bas-konus" $SimdiBasKonus
      $OncekiBasKonus = $SimdiBasKonus
    }

    Start-Sleep -Milliseconds 12
  }
} finally {
  [OyunZamanlayiciVeGiris]::ZamanlayiciBitir(1) | Out-Null
}
