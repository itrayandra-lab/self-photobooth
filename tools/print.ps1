# -Cols/-Rows 0 = OTOMATIS: pilih jumlah salinan (maks -Max) + orientasi kertas yang paling memenuhi lembar sesuai rasio gambar.
# -Preview out.png = SIMULASI: gambar lembar persis seperti yang akan dicetak (kertas, orientasi, tata letak, garis potong) ke PNG, tanpa printer.
# Cetak satu gambar ke printer Windows mana pun. -Cols/-Rows: ulangi gambar di kertas (A5 3 strip = 3x1 landscape, A4 6 strip = 3x2, 4x6 2 strip = 2x1) dengan garis potong tipis.
# Pakai: print.ps1 -File x.jpg [-Printer nama] [-Paper A5] [-Copies 1] [-Cols 3 -Rows 1]  |  print.ps1 -List
param([string]$File, [string]$Printer = '', [string]$Paper = '', [int]$Copies = 1, [int]$Cols = 0, [int]$Rows = 0, [int]$Max = 6, [string]$Preview = '', [switch]$List)
Add-Type -AssemblyName System.Drawing
$pd = New-Object System.Drawing.Printing.PrintDocument
if ($List) {
    foreach ($n in [System.Drawing.Printing.PrinterSettings]::InstalledPrinters) {
        $pd.PrinterSettings.PrinterName = $n
        "$n :: " + (($pd.PrinterSettings.PaperSizes | ForEach-Object { $_.PaperName.Trim() }) -join ' | ')
    }
    exit 0
}
if (-not (Test-Path -LiteralPath $File)) { Write-Error 'berkas tidak ada'; exit 2 }
if ($Printer) { $pd.PrinterSettings.PrinterName = $Printer }
if (-not $pd.PrinterSettings.IsValid) { Write-Error 'printer tidak valid'; exit 3 }
if ($Paper) {
    $all = @($pd.PrinterSettings.PaperSizes)
    $ps = $all | Where-Object { $_.PaperName.Trim() -eq $Paper } | Select-Object -First 1
    if (-not $ps) { $ps = $all | Where-Object { $_.PaperName -like "*$Paper*" } | Select-Object -First 1 }
    if (-not $ps) { Write-Error "ukuran kertas '$Paper' tidak ada di printer ini (pakai -List)"; exit 4 }
    $pd.DefaultPageSettings.PaperSize = $ps
}
$pd.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(0, 0, 0, 0)
$pd.PrinterSettings.Copies = [int16][Math]::Max(1, $Copies)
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
    $cw = $W / $Cols; $ch = $H / $Rows
    $k = [Math]::Min($cw / $img.Width, $ch / $img.Height); $w = $img.Width * $k; $h = $img.Height * $k
    $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(150, 150, 150), 1); $pen.DashStyle = 'Dash'
    for ($r = 0; $r -lt $Rows; $r++) { for ($c = 0; $c -lt $Cols; $c++) {
        $g.DrawImage($img, $c * $cw + ($cw - $w) / 2, $r * $ch + ($ch - $h) / 2, $w, $h)
    } }
    if ($Cols * $Rows -gt 1) {
        for ($c = 1; $c -lt $Cols; $c++) { $g.DrawLine($pen, $c * $cw, 0, $c * $cw, $H) }
        for ($r = 1; $r -lt $Rows; $r++) { $g.DrawLine($pen, 0, $r * $ch, $W, $r * $ch) }
    }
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
try { $pd.Print(); 'ok' } finally { $img.Dispose() }
