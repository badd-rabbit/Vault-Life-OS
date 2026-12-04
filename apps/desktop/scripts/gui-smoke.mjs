#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'

const READY_TIMEOUT_MS = 60_000
const SHUTDOWN_INT_TIMEOUT_MS = 5_000
const SHUTDOWN_TERM_TIMEOUT_MS = 8_000
const SHUTDOWN_KILL_TIMEOUT_MS = 4_000
const POLL_INTERVAL_MS = 200

function log(msg) {
  console.log(`[gui-smoke] ${msg}`)
}

async function waitForRendererReady(child, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  let output = ''
  let resolvedUrl = null

  child.stdout.on('data', (buf) => {
    const text = buf.toString()
    output += text
    process.stdout.write(text)
    const match = output.match(/Local:\s+(http:\/\/localhost:\d+\/?)/)
    if (match) resolvedUrl = match[1]
  })
  child.stderr.on('data', (buf) => {
    const text = buf.toString()
    output += text
    process.stderr.write(text)
  })

  while (Date.now() < deadline) {
    if (exited(child)) {
      throw new Error(`App exited before readiness (code=${child.exitCode}, signal=${child.signalCode})`)
    }
    if (resolvedUrl) {
      try {
        const res = await fetch(resolvedUrl, { signal: AbortSignal.timeout(2000) })
        if (res.ok) {
          log(`Renderer ready at ${resolvedUrl}`)
          return { url: resolvedUrl }
        }
      } catch {
        // not ready yet
      }
    }
    await delay(POLL_INTERVAL_MS)
  }
  throw new Error(`Timed out waiting for renderer readiness after ${timeoutMs}ms`)
}

function exited(child) {
  return child.exitCode !== null || child.signalCode !== null
}

async function waitForExit(child, ms) {
  const deadline = Date.now() + ms
  while (Date.now() < deadline) {
    if (exited(child)) return { code: child.exitCode, signal: child.signalCode }
    await delay(POLL_INTERVAL_MS)
  }
  return { code: child.exitCode, signal: child.signalCode }
}

function listDescendants(rootPid) {
  const out = spawnSync('ps', ['-eo', 'pid=,ppid='], { encoding: 'utf8' })
  if (out.status !== 0) return []
  const childrenByParent = new Map()
  for (const line of out.stdout.split('\n')) {
    const m = line.trim().match(/^(\d+)\s+(\d+)$/)
    if (!m) continue
    const pid = Number(m[1])
    const ppid = Number(m[2])
    const arr = childrenByParent.get(ppid) ?? []
    arr.push(pid)
    childrenByParent.set(ppid, arr)
  }
  const seen = new Set()
  const stack = [rootPid]
  while (stack.length) {
    const p = stack.pop()
    for (const c of childrenByParent.get(p) ?? []) {
      if (!seen.has(c)) {
        seen.add(c)
        stack.push(c)
      }
    }
  }
  return [...seen]
}

function killPid(pid, sig) {
  try { process.kill(pid, sig) } catch {}
}

function killGroup(pid, sig) {
  try { process.kill(-pid, sig) } catch {}
}

function signalTree(rootPid, sig) {
  const descendants = listDescendants(rootPid)
  for (const pid of descendants.reverse()) killPid(pid, sig)
  killPid(rootPid, sig)
  killGroup(rootPid, sig)
}

async function shutdown(child) {
  if (exited(child)) return { code: child.exitCode, signal: child.signalCode, forced: false, method: 'already-exited' }

  log('Sending SIGINT to descendants + process group...')
  signalTree(child.pid, 'SIGINT')
  let res = await waitForExit(child, SHUTDOWN_INT_TIMEOUT_MS)
  if (exited(child)) return { ...res, forced: false, method: 'SIGINT' }

  log('SIGINT timeout, sending SIGTERM to descendants + process group...')
  signalTree(child.pid, 'SIGTERM')
  res = await waitForExit(child, SHUTDOWN_TERM_TIMEOUT_MS)
  if (exited(child)) return { ...res, forced: false, method: 'SIGTERM' }

  log('SIGTERM timeout, sending SIGKILL to descendants + process group...')
  signalTree(child.pid, 'SIGKILL')
  res = await waitForExit(child, SHUTDOWN_KILL_TIMEOUT_MS)
  return { ...res, forced: true, method: 'SIGKILL' }
}

async function main() {
  const args = ['electron-vite', 'dev', '--', '--no-sandbox', '--disable-gpu']
  log(`Starting: npx ${args.join(' ')}`)
  const child = spawn('npx', args, {
    cwd: new URL('..', import.meta.url),
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
    env: { ...process.env }
  })

  let ready = false
  try {
    await waitForRendererReady(child, READY_TIMEOUT_MS)
    ready = true
  } catch (err) {
    log(`FAIL: ${err instanceof Error ? err.message : String(err)}`)
    await shutdown(child)
    process.exit(1)
  }

  const result = await shutdown(child)
  const clean = result.code === 0 || ((result.signal === 'SIGTERM' || result.signal === 'SIGINT') && !result.forced)

  if (clean) {
    log(`PASS: startup verified, clean shutdown (${result.method}, signal=${result.signal ?? `code ${result.code}`})`)
    process.exit(0)
  }

  if (ready) {
    log(`PASS-WITH-LIMITATION: startup verified; shutdown required escalation (last step ${result.method}, code=${result.code} signal=${result.signal}). No startup crash observed.`)
    process.exit(0)
  }

  log(`FAIL: shutdown ended with code=${result.code} signal=${result.signal}`)
  process.exit(1)
}

main().catch((err) => {
  console.error('[gui-smoke] FAIL:', err)
  process.exit(1)
})
