$ErrorActionPreference = "SilentlyContinue"
$home = "http://127.0.0.1:3000/"
for ($i = 0; $i -lt 90; $i++) {
  try {
    $response = Invoke-WebRequest -UseBasicParsing -Uri $home -TimeoutSec 2
    if ($response.StatusCode -lt 500) {
      $match = [regex]::Match($response.Content, 'href="([^"]+/playground)"')
      if ($match.Success) {
        $path = $match.Groups[1].Value
        if ($path.StartsWith("http")) { Start-Process $path } else { Start-Process ($home.TrimEnd("/") + $path) }
      } else {
        Start-Process $home
      }
      exit 0
    }
  } catch {
    Start-Sleep -Seconds 1
  }
}
