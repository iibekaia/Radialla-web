# Run on Windows from the repository root:
#   powershell -ExecutionPolicy Bypass -File scripts/generate-web-images.ps1
# Writes, from web/public/radio-logo.png (the full-size source, about 600 KB):
# - og-image.png: the 1200x630 link preview used by Facebook, X and messengers. Everything
#   important stays inside the central 630x630 square, which messengers crop to.
# - radio-logo-128.png: the logo the page shows at 40-56 px (loading screen, header, station
#   image fallback), about 5 KB, so phones do not download the source on startup.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
public static class LogoMark {
  // The light logo mark, excluding transparent pixels and the dark background.
  public static Rectangle Bounds(Bitmap image) {
    var area = new Rectangle(0, 0, image.Width, image.Height);
    var data = image.LockBits(area, ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
    var bytes = new byte[data.Stride * data.Height];
    Marshal.Copy(data.Scan0, bytes, 0, bytes.Length);
    image.UnlockBits(data);
    int minX = image.Width, minY = image.Height, maxX = -1, maxY = -1;
    for (int y = 0; y < image.Height; y++)
      for (int x = 0; x < image.Width; x++) {
        int i = y * data.Stride + x * 4; // BGRA
        if (bytes[i + 3] > 127 && Math.Min(bytes[i], Math.Min(bytes[i + 1], bytes[i + 2])) > 127) {
          minX = Math.Min(minX, x); minY = Math.Min(minY, y);
          maxX = Math.Max(maxX, x); maxY = Math.Max(maxY, y);
        }
      }
    if (maxX <= minX || maxY <= minY) throw new Exception("Source logo mark was not found");
    return Rectangle.FromLTRB(minX, minY, maxX + 1, maxY + 1);
  }
}
'@

$public = Join-Path (Split-Path $PSScriptRoot -Parent) 'web/public'
$width = 1200
$height = 630
$background = [Drawing.ColorTranslator]::FromHtml('#0d0e0f')
$accent = [Drawing.ColorTranslator]::FromHtml('#f15a22')

$source = [Drawing.Bitmap]::FromFile((Join-Path $public 'radio-logo.png'))
$canvas = New-Object Drawing.Bitmap $width, $height
$graphics = [Drawing.Graphics]::FromImage($canvas)
try {
  $mark = [LogoMark]::Bounds($source)
  $graphics.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $graphics.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $graphics.CompositingQuality = [Drawing.Drawing2D.CompositingQuality]::HighQuality
  $graphics.TextRenderingHint = [Drawing.Text.TextRenderingHint]::AntiAlias
  $graphics.Clear($background)

  # Logo mark, centered, with broadcast arcs on both sides.
  $markHeight = 230
  $markWidth = [int]($mark.Width * $markHeight / $mark.Height)
  $markX = [int](($width - $markWidth) / 2)
  $markY = 158
  $centerY = $markY + $markHeight / 2
  $arcs = @(
    @{ Radius = 175; Alpha = 255 },
    @{ Radius = 225; Alpha = 150 },
    @{ Radius = 275; Alpha = 70 }
  )
  foreach ($arc in $arcs) {
    $pen = New-Object Drawing.Pen ([Drawing.Color]::FromArgb($arc.Alpha, $accent)), 10
    $pen.StartCap = [Drawing.Drawing2D.LineCap]::Round
    $pen.EndCap = [Drawing.Drawing2D.LineCap]::Round
    $r = $arc.Radius
    $box = New-Object Drawing.RectangleF (($width / 2) - $r), ($centerY - $r), (2 * $r), (2 * $r)
    $graphics.DrawArc($pen, $box, -35, 70)
    $graphics.DrawArc($pen, $box, 145, 70)
    $pen.Dispose()
  }
  # Draw only the light mark: white, with brightness as opacity, so the source's black
  # background (and its compression noise) never shows against this background.
  $attributes = New-Object Drawing.Imaging.ImageAttributes
  $attributes.SetWrapMode([Drawing.Drawing2D.WrapMode]::TileFlipXY)
  $whiteMark = New-Object Drawing.Imaging.ColorMatrix
  $whiteMark.Matrix00 = 0; $whiteMark.Matrix11 = 0; $whiteMark.Matrix22 = 0; $whiteMark.Matrix33 = 0
  $whiteMark.Matrix40 = 1; $whiteMark.Matrix41 = 1; $whiteMark.Matrix42 = 1
  $whiteMark.Matrix03 = 0.4; $whiteMark.Matrix13 = 0.4; $whiteMark.Matrix23 = 0.4
  $whiteMark.Matrix43 = -0.1
  $attributes.SetColorMatrix($whiteMark)
  $destination = New-Object Drawing.Rectangle $markX, $markY, $markWidth, $markHeight
  $graphics.DrawImage($source, $destination, $mark.X, $mark.Y, $mark.Width, $mark.Height,
    [Drawing.GraphicsUnit]::Pixel, $attributes)
  $attributes.Dispose()

  # Wordmark.
  $font = New-Object Drawing.Font 'Segoe UI Semibold', 76, ([Drawing.FontStyle]::Regular), ([Drawing.GraphicsUnit]::Pixel)
  $format = New-Object Drawing.StringFormat
  $format.Alignment = [Drawing.StringAlignment]::Center
  $brush = New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(246, 246, 247))
  $text = New-Object Drawing.RectangleF 0, ($markY + 272), $width, 110
  $graphics.DrawString('Radialla', $font, $brush, $text, $format)
  $brush.Dispose(); $format.Dispose(); $font.Dispose()

  $canvas.Save((Join-Path $public 'og-image.png'), [Drawing.Imaging.ImageFormat]::Png)

  # Small logo: the whole source image (rounded corners included), downscaled.
  $small = New-Object Drawing.Bitmap 128, 128
  $smallGraphics = [Drawing.Graphics]::FromImage($small)
  try {
    $smallGraphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $smallGraphics.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $smallGraphics.CompositingQuality = [Drawing.Drawing2D.CompositingQuality]::HighQuality
    $edges = New-Object Drawing.Imaging.ImageAttributes
    $edges.SetWrapMode([Drawing.Drawing2D.WrapMode]::TileFlipXY)
    $smallGraphics.DrawImage($source, (New-Object Drawing.Rectangle 0, 0, 128, 128), 0, 0,
      $source.Width, $source.Height, [Drawing.GraphicsUnit]::Pixel, $edges)
    $edges.Dispose()
    $small.Save((Join-Path $public 'radio-logo-128.png'), [Drawing.Imaging.ImageFormat]::Png)
  } finally {
    $smallGraphics.Dispose()
    $small.Dispose()
  }
} finally {
  $graphics.Dispose()
  $canvas.Dispose()
  $source.Dispose()
}
Write-Output 'Wrote web/public/og-image.png and web/public/radio-logo-128.png'
