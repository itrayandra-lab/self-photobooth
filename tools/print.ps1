# -Cols/-Rows 0 = OTOMATIS: pilih jumlah salinan (maks -Max) + orientasi kertas yang paling memenuhi lembar sesuai rasio gambar.
# -Preview out.png = SIMULASI: gambar lembar persis seperti yang akan dicetak (kertas, orientasi, tata letak, garis potong) ke PNG, tanpa printer.
# Cetak satu gambar ke printer Windows mana pun. -Cols/-Rows: ulangi gambar di kertas (A5 3 strip = 3x1 landscape, A4 6 strip = 3x2, 4x6 2 strip = 2x1) dengan garis potong tipis.
# -Mode color (warna biasa) | vintage (hitam putih) | eco (draft hemat tinta, tetap rapi).
# Pakai: print.ps1 -File x.jpg [-Printer nama] [-Paper A5] [-Copies 1] [-Cols 3 -Rows 1]  |  print.ps1 -List
param([string]$File, [string]$Printer = '', [string]$Paper = '', [int]$Copies = 1, [int]$Cols = 0, [int]$Rows = 0, [int]$Max = 6, [string]$Preview = '', [string]$Mode = 'color', [switch]$List)
Add-Type -AssemblyName System.Drawing
$pd = New-Object System.Drawing.Printing.PrintDocument
if ($List) {
    foreach ($n in [System.Drawing.Printing.PrinterSettings]::InstalledPrinters) {
        $pd.PrinterSettings.PrinterName = $n
        "$n :: " + (($pd.PrinterSettings.PaperSizes | ForEach-Object { $_.PaperName.Trim() }) -join ' | ')
    }
    exit 0
}
function Fail($m, $c) { Write-Output "ERR: $m"; exit $c }
if (-not (Test-Path -LiteralPath $File)) { Fail 'berkas foto tidak ditemukan' 2 }
# printer: yang diminta admin bila terpasang; kalau tidak, bawaan Windows bila fisik; kalau tidak, printer fisik pertama (bukan PDF/XPS/OneNote/Fax)
$virt = 'PDF|XPS|OneNote|Fax|Send To'; $inst = @([System.Drawing.Printing.PrinterSettings]::InstalledPrinters)
$defName = (New-Object System.Drawing.Printing.PrinterSettings).PrinterName
$pick = if ($Printer -and ($inst -contains $Printer)) { $Printer } elseif ($defName -and $defName -notmatch $virt) { $defName } else { $inst | Where-Object { $_ -notmatch $virt } | Select-Object -First 1 }
if (-not $pick) { $pick = if ($Printer -and ($inst -contains $Printer)) { $Printer } else { $defName } }
if (-not $pick) { Fail 'tidak ada printer terpasang di komputer ini' 3 }
$pd.PrinterSettings.PrinterName = $pick
if (-not $pd.PrinterSettings.IsValid) { Fail "printer '$pick' tidak valid" 3 }
$cim = Get-CimInstance Win32_Printer -Filter ("Name='" + $pick.Replace("'", "''") + "'") -ErrorAction SilentlyContinue
if ($cim -and ($cim.WorkOffline -or $cim.PrinterStatus -eq 7)) { Fail "printer '$pick' offline: nyalakan printer dan cek kabel USB/WiFi" 5 }
# kertas: yang diminta bila ada, jika tidak A4, lalu Letter, lalu bawaan printer (tidak pernah gagal hanya karena ukuran)
$all = @($pd.PrinterSettings.PaperSizes); $ps = $null
foreach ($want in @($Paper, 'A4', 'Letter')) { if (-not $want) { continue }
    $ps = $all | Where-Object { $_.PaperName.Trim() -eq $want -or $_.PaperName -like "$want *" } | Select-Object -First 1
    if ($ps) { break } }
if ($ps) { $pd.DefaultPageSettings.PaperSize = $ps }
"printer $pick, kertas " + $pd.DefaultPageSettings.PaperSize.PaperName
$pd.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(0, 0, 0, 0)
$pd.PrinterSettings.Copies = [int16][Math]::Max(1, $Copies)
# mode cetak: vintage = hitam putih (driver Color=false + gambar digrayscale supaya sama di semua driver); eco = resolusi Draft bila driver punya
$ia = New-Object System.Drawing.Imaging.ImageAttributes
if ($Mode -eq 'vintage') {
    $pd.DefaultPageSettings.Color = $false
    $ia.SetColorMatrix((New-Object System.Drawing.Imaging.ColorMatrix(,[single[][]]@(@(.299,.299,.299,0,0),@(.587,.587,.587,0,0),@(.114,.114,.114,0,0),@(0,0,0,1,0),@(0,0,0,0,1)))))
} elseif ($Mode -eq 'eco') {
    $dr = @($pd.PrinterSettings.PrinterResolutions) | Where-Object { $_.Kind -eq 'Draft' } | Select-Object -First 1
    if ($dr) { $pd.DefaultPageSettings.PrinterResolution = $dr }
    $ia.SetColorMatrix((New-Object System.Drawing.Imaging.ColorMatrix(,[single[][]]@(@(.92,0,0,0,0),@(0,.92,0,0,0),@(0,0,.92,0,0),@(0,0,0,1,0),@(.04,.04,.04,0,1))))) # sedikit lebih terang = hemat tinta (hanya untuk simulasi dan draft)
}
"mode $Mode"
$img = [System.Drawing.Image]::FromFile((Resolve-Path -LiteralPath $File).Path)
$pw = $pd.DefaultPageSettings.PaperSize.Width; $ph = $pd.DefaultPageSettings.PaperSize.Height
$cands = New-Object System.Collections.ArrayList
if ($Cols -gt 0 -and $Rows -gt 0) { [void]$cands.Add(@($Cols, $Rows)) }
else { foreach ($c in 1..4) { foreach ($r in 1..3) { if ($c * $r -le $Max) { [void]$cands.Add(@($c, $r)) } } } }
$best = $null
foreach ($cr in $cands) { foreach ($land in $false, $true) {
    $W = if ($land) { $ph } else { $pw }; $H = if ($land) { $pw } else { $ph }
    $k = [Math]::Min(($W / $cr[0]) / $img.Width, ($H / $cr[1]) / $img.Height)
    $u = $cr[0] * $cr[1] * $k * $k * $img.Width * $img.Height / ($W * $H)
    if (-not $best -or $u -gt $best.u + 0.02) { $best = @{ u = $u; c = $cr[0]; r = $cr[1]; land = $land } }
} }
$Cols = $best.c; $Rows = $best.r
$pd.DefaultPageSettings.Landscape = $best.land
"layout ${Cols}x${Rows} " + $(if ($best.land) { 'landscape' } else { 'portrait' })
$draw = {
    param($g, $W, $H)
    $n = $Cols * $Rows; $mm = 3.937 # 1 mm dalam 1/100 inci
    # banyak salinan: sisakan tepi aman printer (5 mm) + jarak antar salinan (6 mm), lalu sebar sisa ruang MERATA (tanpa crop, tanpa stretch) dan beri tanda potong kecil di sudut
    $m = 5 * $mm; $gp = if ($n -gt 1) { 6 * $mm } else { 0 }
    $k = [Math]::Min(($W - 2 * $m - ($Cols - 1) * $gp) / $Cols / $img.Width, ($H - 2 * $m - ($Rows - 1) * $gp) / $Rows / $img.Height)
    $fw = $img.Width * $k; $fh = $img.Height * $k
    $sx = ($W - $Cols * $fw) / ($Cols + 1); $sy = ($H - $Rows * $fh) / ($Rows + 1)
    $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(120, 120, 120), 1); $t = 3 * $mm
    for ($r = 0; $r -lt $Rows; $r++) { for ($c = 0; $c -lt $Cols; $c++) {
        $x = $sx + $c * ($fw + $sx); $y = $sy + $r * ($fh + $sy)
        $g.DrawImage($img, (New-Object System.Drawing.Rectangle([int]$x, [int]$y, [int]$fw, [int]$fh)), 0, 0, $img.Width, $img.Height, [System.Drawing.GraphicsUnit]::Pixel, $ia)
        foreach ($px in $x, ($x + $fw)) { foreach ($py in $y, ($y + $fh)) {
            $dx = if ($px -eq $x) { -1 } else { 1 }; $dy = if ($py -eq $y) { -1 } else { 1 }
            $g.DrawLine($pen, $px + $dx * 1.2 * $mm, $py, $px + $dx * (1.2 * $mm + $t), $py)
            $g.DrawLine($pen, $px, $py + $dy * 1.2 * $mm, $px, $py + $dy * (1.2 * $mm + $t))
        } }
    } }
}
if ($Preview) {
    $W = if ($best.land) { $ph } else { $pw }; $H = if ($best.land) { $pw } else { $ph }
    $bm = New-Object System.Drawing.Bitmap([int]($W * 2), [int]($H * 2)); $g = [System.Drawing.Graphics]::FromImage($bm)
    $g.Clear([System.Drawing.Color]::White); $g.ScaleTransform(2, 2); $g.InterpolationMode = 'HighQualityBicubic'
    & $draw $g $W $H; $bm.Save($Preview, [System.Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bm.Dispose(); $img.Dispose()
    "preview $Preview (kertas $([int]($W*0.254)) x $([int]($H*0.254)) mm)"; exit 0
}
$pd.add_PrintPage({
    param($s, $e)
    & $draw $e.Graphics $e.PageBounds.Width $e.PageBounds.Height
    $e.HasMorePages = $false
})
try { $pd.Print(); 'ok' } catch { Fail ('gagal mengirim ke printer: ' + $_.Exception.Message) 6 } finally { $img.Dispose() }
