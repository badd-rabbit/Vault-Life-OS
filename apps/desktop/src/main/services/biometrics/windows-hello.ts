import { spawn } from 'node:child_process'

type HelloAvailability = 'Available' | 'DeviceNotPresent' | 'NotConfiguredForUser' | 'DisabledByPolicy' | 'DeviceBusy' | 'Unknown'

function sanitizeReason(reason: string): string {
  return reason.replace(/[^a-zA-Z0-9 .,_:-]/g, '').slice(0, 120) || 'Confirm your identity'
}

function psQuote(value: string): string {
  return `'${value.replace(/'/g, "''")}'`
}

function runPowerShell(script: string, timeoutMs = 30000): Promise<{ stdout: string; stderr: string; code: number | null }> {
  return new Promise((resolve, reject) => {
    // -STA is required for UserConsentVerifier UI prompt reliability in Windows PowerShell.
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }
    )
    let stdout = ''
    let stderr = ''
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error('Windows Hello prompt timed out'))
    }, timeoutMs)
    child.stdout.on('data', (d) => {
      stdout += String(d)
    })
    child.stderr.on('data', (d) => {
      stderr += String(d)
    })
    child.on('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      resolve({ stdout: stdout.trim(), stderr: stderr.trim(), code })
    })
  })
}

function buildWinRtScript(body: string): string {
  // Hardened fixed script scaffold. No user-controlled structure; values are quoted/sanitized by callers.
  return [
    '$ErrorActionPreference = "Stop"',
    '[void][Windows.Security.Credentials.UI.UserConsentVerifier,Windows.Security.Credentials.UI,ContentType=WindowsRuntime]',
    'Add-Type -AssemblyName System.Runtime.WindowsRuntime',
    '$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq "AsTask" -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq "IAsyncOperation``1" } | Select-Object -First 1)',
    'if (-not $asTask) { throw "AsTask not found" }',
    body
  ].join('; ')
}

export async function getWindowsHelloAvailability(): Promise<HelloAvailability> {
  if (process.platform !== 'win32') return 'DeviceNotPresent'
  const script = buildWinRtScript([
    '$op = [Windows.Security.Credentials.UI.UserConsentVerifier]::CheckAvailabilityAsync()',
    '$netTask = $asTask.MakeGenericMethod([Windows.Security.Credentials.UI.UserConsentVerificationAvailability]).Invoke($null, @($op))',
    '$netTask.Wait()',
    'Write-Output $netTask.Result.ToString()'
  ].join('; '))
  try {
    const { stdout, code } = await runPowerShell(script, 10000)
    if (code !== 0) return 'Unknown'
    const value = stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).at(-1)
    if (
      value === 'Available' ||
      value === 'DeviceNotPresent' ||
      value === 'NotConfiguredForUser' ||
      value === 'DisabledByPolicy' ||
      value === 'DeviceBusy'
    ) {
      return value
    }
    return 'Unknown'
  } catch {
    return 'Unknown'
  }
}

export async function promptWindowsHello(reason: string): Promise<void> {
  if (process.platform !== 'win32') throw new Error('Windows Hello is not available on this platform')
  const safeReason = sanitizeReason(reason)
  const script = buildWinRtScript([
    `$msg = ${psQuote(safeReason)}`,
    '$op = [Windows.Security.Credentials.UI.UserConsentVerifier]::RequestVerificationAsync($msg)',
    '$netTask = $asTask.MakeGenericMethod([Windows.Security.Credentials.UI.UserConsentVerificationResult]).Invoke($null, @($op))',
    '$netTask.Wait()',
    'Write-Output $netTask.Result.ToString()'
  ].join('; '))
  const { stdout, stderr, code } = await runPowerShell(script, 60000)
  const value = stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).at(-1)
  if (code !== 0) {
    const detail = stderr || stdout || 'Windows Hello prompt failed'
    throw new Error(`Windows Hello prompt failed: ${detail}`)
  }
  if (value === 'Verified') return
  if (value === 'Canceled') throw new Error('Biometric authentication was cancelled')
  if (value === 'DeviceNotPresent') throw new Error('Windows Hello is not available on this device')
  if (value === 'NotConfiguredForUser') throw new Error('Windows Hello is not configured for this user')
  if (value === 'DisabledByPolicy') throw new Error('Windows Hello is disabled by policy')
  if (value === 'DeviceBusy') throw new Error('Windows Hello device is busy')
  if (value === 'RetriesExhausted') throw new Error('Windows Hello retries exhausted')
  if (value) throw new Error(`Windows Hello verification failed: ${value}`)
  throw new Error(stderr || stdout || 'Windows Hello verification failed')
}
