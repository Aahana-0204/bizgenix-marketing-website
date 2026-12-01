$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
Add-Type -AssemblyName System.Drawing
$null = [Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
$null = [Windows.Data.Pdf.PdfDocument,Windows.Data.Pdf,ContentType=WindowsRuntime]
$null = [Windows.Data.Pdf.PdfPageRenderOptions,Windows.Data.Pdf,ContentType=WindowsRuntime]
$null = [Windows.Storage.Streams.InMemoryRandomAccessStream,Windows.Storage.Streams,ContentType=WindowsRuntime]

$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.IsGenericMethodDefinition -and $_.GetParameters().Length -eq 1
} | Select-Object -First 1
$asActionTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and -not $_.IsGenericMethod -and $_.GetParameters().Length -eq 1
} | Select-Object -First 1
function Wait-Result($operation, [Type]$resultType) {
  $task = $asTask.MakeGenericMethod($resultType).Invoke($null, @($operation))
  $task.GetAwaiter().GetResult()
}

$path = (Resolve-Path 'audit/BIZGENIX_CRM_COMPLETE_AUDIT.pdf').Path
$file = Wait-Result ([Windows.Storage.StorageFile]::GetFileFromPathAsync($path)) ([Windows.Storage.StorageFile])
$document = Wait-Result ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($file)) ([Windows.Data.Pdf.PdfDocument])
$sheet = [System.Drawing.Bitmap]::new(1120, [int]([Math]::Ceiling($document.PageCount / 4) * 405))
$graphics = [System.Drawing.Graphics]::FromImage($sheet)
$graphics.Clear([System.Drawing.Color]::Gainsboro)
$options = [Windows.Data.Pdf.PdfPageRenderOptions]::new()
$options.DestinationWidth = 840
for ($index = 0; $index -lt $document.PageCount; $index++) {
  $page = $document.GetPage($index)
  $stream = [Windows.Storage.Streams.InMemoryRandomAccessStream]::new()
  $renderTask = $asActionTask.Invoke($null, @($page.RenderToStreamAsync($stream,$options)))
  $null = $renderTask.GetAwaiter().GetResult()
  $stream.Seek(0)
  $managed = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream)
  $image = [System.Drawing.Image]::FromStream($managed)
  $left = ($index % 4) * 280 + 4
  $top = [int]([Math]::Floor($index / 4) * 405 + 4)
  $graphics.DrawImage($image,$left,$top,272,[int]($image.Height * 272 / $image.Width))
  if ($index -eq 0 -or $index -eq 2) {
    $image.Save((Join-Path (Get-Location) "audit/evidence/2026-11-25-report-page-$($index + 1).png"),[System.Drawing.Imaging.ImageFormat]::Png)
  }
  $image.Dispose()
  $managed.Dispose()
  $stream.Dispose()
  $page.Dispose()
}
$sheet.Save((Join-Path (Get-Location) 'audit/evidence/2026-11-25-report-pages.png'),[System.Drawing.Imaging.ImageFormat]::Png)
$graphics.Dispose()
$sheet.Dispose()
Write-Output "Rendered $($document.PageCount) PDF pages."
