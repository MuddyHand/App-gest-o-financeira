# Compila o hello.exe com o compilador de C# que vem com o Windows e o SDK do Windows
$ErrorActionPreference = 'Stop'
$fx = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319"
$winmd = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\UnionMetadata" -Recurse -Filter Windows.winmd | Where-Object { $_.Directory.Name -ne 'Facade' } | Sort-Object { [version]($_.Directory.Name -replace '[^\d.]', '') } | Select-Object -Last 1
if (-not $winmd) { throw 'Falta o SDK do Windows' }
$rt = Get-ChildItem "$env:WINDIR\Microsoft.NET\assembly\GAC_MSIL\System.Runtime" -Recurse -Filter System.Runtime.dll | Select-Object -First 1
& "$fx\csc.exe" /nologo /target:exe /platform:x64 /optimize "/out:$PSScriptRoot\hello.exe" "/r:$($winmd.FullName)" "/r:$fx\System.Runtime.WindowsRuntime.dll" "/r:$($rt.FullName)" "$PSScriptRoot\hello.cs"
if ($LASTEXITCODE) { exit 1 }
& "$PSScriptRoot\hello.exe" ver
if ($LASTEXITCODE) { throw 'O hello.exe não corre' }
