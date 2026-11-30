import { lazy, useEffect, useMemo, useState } from 'react'
import { ShieldCheck, Unlock } from 'lucide-react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './app/AppShell'
import { AppearanceControls } from './components/theme/AppearanceControls'
import { ipcClient } from './lib/ipc-client'
import { syncAppearanceSettingsOnUnlock } from './lib/settings-sync'

const LockerScreen = lazy(() => import('./features/locker/LockerScreen').then((m) => ({ default: m.LockerScreen })))
const NotesScreen = lazy(() => import('./features/notes/NotesScreen').then((m) => ({ default: m.NotesScreen })))
const FoldersScreen = lazy(() => import('./features/folders/FoldersScreen').then((m) => ({ default: m.FoldersScreen })))
const FavoritesScreen = lazy(() => import('./features/favorites/FavoritesScreen').then((m) => ({ default: m.FavoritesScreen })))
const TasksScreen = lazy(() => import('./features/tasks/TasksScreen').then((m) => ({ default: m.TasksScreen })))
const DashboardScreen = lazy(() => import('./features/dashboard/DashboardScreen').then((m) => ({ default: m.DashboardScreen })))
const IncomeScreen = lazy(() => import('./features/income/IncomeScreen').then((m) => ({ default: m.IncomeScreen })))
const CalendarScreen = lazy(() => import('./features/calendar/CalendarScreen').then((m) => ({ default: m.CalendarScreen })))
const PasswordGeneratorScreen = lazy(() =>
  import('./features/generator/PasswordGeneratorScreen').then((m) => ({ default: m.PasswordGeneratorScreen }))
)
const PlaceholderScreen = lazy(() =>
  import('./features/placeholders/PlaceholderScreen').then((m) => ({ default: m.PlaceholderScreen }))
)

function cleanErrorMessage(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e)
  return raw.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, '')
}

export default function App(): JSX.Element {
  const [status, setStatus] = useState<{ initialized: boolean; unlocked: boolean } | null>(null)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [biometric, setBiometric] = useState<{
    supported: boolean
    enrolled: boolean
    platform: string
    reason?: string
  } | null>(null)

  async function refreshBiometric() {
    try {
      setBiometric(await ipcClient.auth.biometricStatus())
    } catch {
      setBiometric(null)
    }
  }

  async function refreshStatus() {
    const s = await ipcClient.auth.status()
    setStatus(s)
    await refreshBiometric()
  }

  useEffect(() => {
    void refreshStatus().catch((e) => setError(cleanErrorMessage(e)))
  }, [])

  useEffect(() => {
    if (status && !status.unlocked) {
      setPassword('')
    }
  }, [status?.unlocked, status?.initialized])

  useEffect(() => {
    if (status?.unlocked) {
      void syncAppearanceSettingsOnUnlock()
    }
  }, [status?.unlocked])

  const authTitle = useMemo(() => {
    if (!status) return 'Loading...'
    if (!status.initialized) return 'Create Master Password'
    if (!status.unlocked) return 'Unlock Vault'
    return 'Vault Unlocked'
  }, [status])

  async function handleSetupOrUnlock() {
    setError(null)
    try {
      if (!status?.initialized) await ipcClient.auth.setup(password)
      else await ipcClient.auth.unlock(password)
      setPassword('')
      await refreshStatus()
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  async function handleUnlockBiometric() {
    setError(null)
    try {
      await ipcClient.auth.unlockBiometric()
      await refreshStatus()
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  async function handleLock() {
    setError(null)
    try {
      await ipcClient.auth.lock()
      setPassword('')
      await refreshStatus()
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  const canUseVault = status?.initialized && status?.unlocked

  if (!canUseVault) {
    return (
      <div className="min-h-screen bg-surface-bg text-text-primary">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <main id="main-content" tabIndex={-1} className="p-6 focus:outline-none">
          <div className="mx-auto max-w-6xl space-y-6">
            <header className="rounded-2xl bg-surface-card border border-border-subtle p-6 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-surface-elevated p-3 text-accent-primary">
                  <ShieldCheck size={28} aria-hidden="true" />
                </div>
                <div>
                  <h1 className="text-2xl font-semibold">Vault Life OS</h1>
                  <p className="text-text-secondary text-sm">Local-first encrypted vault</p>
                </div>
              </div>
            </header>

          {error && <div className="rounded-lg border border-status-danger/30 bg-red-50 p-3 text-sm text-status-danger">{error}</div>}

          <section className="rounded-2xl bg-surface-card border border-border-subtle p-6 max-w-xl">
            <h2 className="text-lg font-semibold mb-2 flex items-center gap-2">
              <Unlock size={18} /> {authTitle}
            </h2>
            <p className="text-sm text-text-secondary mb-4">Master password is never stored.</p>
            <div className="space-y-3">
              <input
                type="password"
                className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2"
                placeholder="Master password"
                value={password}
                autoFocus
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSetupOrUnlock()
                }}
              />
              <button className="rounded-lg bg-accent-primary text-white px-4 py-2 text-sm" onClick={() => void handleSetupOrUnlock()}>
                {!status?.initialized ? 'Create Vault' : 'Unlock'}
              </button>
              {status?.initialized && biometric?.supported && biometric?.enrolled && (
                <button className="rounded-lg border border-border-subtle px-4 py-2 text-sm" onClick={() => void handleUnlockBiometric()}>
                  Unlock with biometrics
                </button>
              )}
              {status?.initialized && biometric && !biometric.supported && biometric.reason && (
                <p className="text-xs text-text-muted">{biometric.reason}</p>
              )}
            </div>
          </section>
        </div>
      </main>
      </div>
    )
  }

  return (
    <HashRouter>
      <Routes>
        <Route element={<AppShell onLock={handleLock} />}>
          <Route path="/" element={<Navigate to="/locker" replace />} />
          <Route path="/dashboard" element={<DashboardScreen />} />
          <Route path="/locker" element={<LockerScreen biometric={biometric} onBiometricRefresh={refreshBiometric} />} />
          <Route path="/notes" element={<NotesScreen />} />
          <Route path="/tasks" element={<TasksScreen />} />
          <Route path="/calendar" element={<CalendarScreen />} />
          <Route path="/income" element={<IncomeScreen />} />
          <Route path="/folders" element={<FoldersScreen />} />
          <Route path="/favorites" element={<FavoritesScreen />} />
          <Route path="/generator" element={<PasswordGeneratorScreen />} />
          <Route path="/activity" element={<PlaceholderScreen title="Activity log" description="Review important actions inside the app with safe metadata." />} />
          <Route
            path="/settings"
            element={
              <PlaceholderScreen title="Settings" description="Manage account, appearance, security, data, and about information.">
                <AppearanceControls />
              </PlaceholderScreen>
            }
          />
          <Route path="*" element={<Navigate to="/locker" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
