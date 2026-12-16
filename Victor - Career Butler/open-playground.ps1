$ErrorActionPreference = "SilentlyContinue"
$url = "http://127.0.0.1:3000/victor/playground"
for ($i = 0; $i -lt 90; $i++) {
  try {
    $response = Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 2
    if ($response.StatusCode -lt 500) {
      Start-Process $url
      exit 0
    }
  } catch {
    Start-Sleep -Seconds 1
  }
}
