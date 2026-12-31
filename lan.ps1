<#
.SYNOPSIS
  Lets other PCs and phones on your network reach the game. Run on Windows as administrator.
.EXAMPLE
  .\lan.ps1            The game runs on Windows itself: opens the port in the firewall.
  .\lan.ps1 -Wsl       The game runs inside WSL: also passes the port on to WSL.
                       Run it again after restarting WSL or the PC, because WSL's address changes.
  .\lan.ps1 -Remove    Takes both away again.
#>
param([switch]$Wsl, [switch]$Remove, [string]$Distro = '', [int]$Port = 1234)
$ErrorActionPreference = 'Stop'
$rule = "Warden of Ultramar $Port"

$me = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $me.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Write-Host 'Please run this in a PowerShell window opened with "Run as administrator".' -ForegroundColor Yellow
  exit 1
}

# Start clean, so running it twice is harmless
Get-NetFirewallRule -DisplayName $rule -ErrorAction SilentlyContinue | Remove-NetFirewallRule
$old = (netsh interface portproxy show v4tov4) -match "^0\.0\.0\.0\s+$Port\s"
if ($old) { netsh interface portproxy delete v4tov4 listenaddress=0.0.0.0 listenport=$Port | Out-Null }
if ($Remove) { Write-Host "Port $Port is closed again."; exit 0 }

if ($Wsl) {
  $from = @(); if ($Distro) { $from = @('-d', $Distro) }
  $mode = "$(wsl.exe @from -- wslinfo --networking-mode)".Trim()
  if ($mode -eq 'mirrored') {
    # WSL shares Windows' own address: nothing to pass on, but it has a firewall of its own
    $vm = '{40E0AC32-46A5-438A-A0B2-2B479E8F2E90}'
    Get-NetFirewallHyperVRule -Name "Warden$Port" -ErrorAction SilentlyContinue | Remove-NetFirewallHyperVRule
    New-NetFirewallHyperVRule -Name "Warden$Port" -DisplayName $rule -Direction Inbound -VMCreatorId $vm -Protocol TCP -LocalPorts $Port | Out-Null
  } else {
    $ip = ("$(wsl.exe @from -- hostname -I)".Trim() -split '\s+')[0]
    if ($ip -notmatch '^\d+(\.\d+){3}$') { throw 'Could not read the address of WSL. Is it installed and started?' }
    netsh interface portproxy add v4tov4 listenaddress=0.0.0.0 listenport=$Port connectaddress=$ip connectport=$Port | Out-Null
    Write-Host "Port $Port is passed on to WSL at $ip."
  }
}
# Only devices on your own network, not the internet
New-NetFirewallRule -DisplayName $rule -Direction Inbound -Action Allow -Protocol TCP -LocalPort $Port -RemoteAddress LocalSubnet | Out-Null

Write-Host 'Open one of these on the other PC or phone, on the same Wi-Fi:' -ForegroundColor Green
Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway } | ForEach-Object { "  http://$($_.IPv4Address[0].IPAddress):$Port" }
