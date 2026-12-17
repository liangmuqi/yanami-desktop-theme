param([switch]$RuntimePath)
$ErrorActionPreference='Stop'
$family='OpenAI.Codex_2p2nqsd0c76g0'
function Get-RegisteredClient {
 Get-AppxPackage -Name OpenAI.Codex -ErrorAction SilentlyContinue |
  Where-Object {$_.PackageFamilyName -eq $family -and $_.SignatureKind -eq 'Store' -and $_.Status -eq 'Ok'} |
  Sort-Object Version -Descending | Select-Object -First 1
}
if($RuntimePath){
 # Logon can race Store registration. Only the launcher waits, never a normal disconnect.
 $file=Join-Path $PSScriptRoot '..\state\worker-config.json'
 $fallback=if(Test-Path -LiteralPath $file){(Get-Content -LiteralPath $file -Raw -Encoding UTF8|ConvertFrom-Json).node}
 foreach($attempt in 0..20){
  if($attempt){Start-Sleep -Seconds 3}
  $registered=Get-RegisteredClient
  if($registered){
   $bundled=Join-Path $registered.InstallLocation 'app\resources\cua_node\bin\node.exe'
   if(Test-Path -LiteralPath $bundled -PathType Leaf){return $bundled}
  }
  if($fallback -and (Test-Path -LiteralPath $fallback -PathType Leaf)){return $fallback}
 }
 throw 'No supported runtime was available after Store registration.'
}
$package=Get-RegisteredClient
if(-not $package){throw 'The registered official desktop package is not ready.'}
$location=[IO.Path]::GetFullPath($package.InstallLocation)
$exe=Join-Path $location 'app\ChatGPT.exe'
if(-not(Test-Path -LiteralPath $exe -PathType Leaf)){throw 'The registered desktop executable is unavailable.'}
if((Get-AuthenticodeSignature -LiteralPath $exe).Status -ne 'Valid'){throw 'Official desktop signature verification failed.'}
[ordered]@{packageFullName=$package.PackageFullName;packageFamilyName=$package.PackageFamilyName;version=[string]$package.Version;installLocation=$location;executable=$exe;signatureValid=$true;signatureKind='Store';packageStatus='Ok'}|ConvertTo-Json -Compress
