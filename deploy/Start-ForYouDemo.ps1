param([switch]$Stop)
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path $PSScriptRoot -Parent)
try {
    $folder = New-Item -ItemType Directory -Force -Path '.recommendation-live'
    $envPath = Join-Path $folder.FullName 'demo.env'
    if (-not (Test-Path -LiteralPath $envPath)) {
        if ($Stop) { return }
        $settings = foreach ($key in 'DB_PASSWORD','ACCESS_SECRET','REFRESH_SECRET','RANK_TOKEN') {
            'DEMO_' + $key + '=' + [guid]::NewGuid().ToString('N')
        }
        $settings += 'DEMO_LOGIN_PASSWORD=Demo' + [guid]::NewGuid().ToString('N').Substring(0,16)
        $settings | Set-Content -LiteralPath $envPath -Encoding ascii
    }
    $compose = @('compose','--env-file',$envPath,'-f','deploy/compose.for-you-demo.yml')
    if ($Stop) {
        docker @compose stop
        if ($LASTEXITCODE) { throw 'Could not stop the demo.' }
        return
    }
    docker @compose up -d --build
    if ($LASTEXITCODE) { throw 'Could not start the demo.' }
    $address = 'http://127.0.0.1:8081'
    for ($i = 0; $i -lt 30; $i++) {
        try {
            $state = (Invoke-RestMethod "$address/health" -TimeoutSec 3).recommendation.model
            if ($state.als_ready -and $state.als_weight -eq 0.2 -and $state.embedding_weight -eq 0.8) {
                Write-Output "For you demo $address"
                Write-Output 'Login with demo_bien@example.com, demo_bep@example.com, demo_code@example.com or demo_moi@example.com'
                $loginPath = Join-Path $folder.FullName 'demo-login.txt'
                $password = (Get-Content -LiteralPath $envPath | Where-Object { $_ -match '^DEMO_LOGIN_PASSWORD=' }) -replace '^DEMO_LOGIN_PASSWORD=', ''
                @($address, 'demo_bien@example.com', 'demo_bep@example.com', 'demo_code@example.com', 'demo_moi@example.com', "Password: $password") | Set-Content -Encoding ascii -LiteralPath $loginPath
                Write-Output "Demo login details in $loginPath"
                return
            }
        } catch { Write-Verbose $_.Exception.Message }
        Start-Sleep -Seconds 1
    }
    throw 'The demo did not report both models as ready.'
} finally {
    Pop-Location
}
