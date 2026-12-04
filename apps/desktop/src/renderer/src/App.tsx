import { lazy, useEffect, useMemo, useRef, useState } from 'react'
import { Unlock } from 'lucide-react'
import appIcon from './assets/app-icon.png'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './app/AppShell'
import { AppearanceControls } from './components/theme/AppearanceControls'
import { AboutControls } from './components/settings/AboutControls'
import { AutoLockControls } from './components/settings/AutoLockControls'
import { ClipboardSafetyControls } from './components/settings/ClipboardSafetyControls'
import { BiometricControls } from './components/settings/BiometricControls'
import { RecoveryControls } from './components/settings/RecoveryControls'
import { MasterPasswordControls } from './components/settings/MasterPasswordControls'
import { BackupExportControls } from './components/settings/BackupExportControls'
import { CsvDataControls } from './components/settings/CsvDataControls'
import { ResetVaultControls } from './components/settings/ResetVaultControls'
import { AccountProfileControls } from './components/settings/AccountProfileControls'
import { BiometricScanPrompt, type BiometricScanState } from './components/auth/BiometricScanPrompt'
import { WalkthroughTour } from './components/onboarding/WalkthroughTour'
import { ipcClient } from './lib/ipc-client'
import { syncAppearanceSettingsOnUnlock } from './lib/settings-sync'
import { useAutoLock } from './lib/use-auto-lock'
import { AUTO_LOCK_MINUTES, type AutoLockMinutes } from '@shared/domain/settings-registry'
import type { ProfileDto } from '@shared/ipc/contracts'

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
const ActivityLogScreen = lazy(() =>
  import('./features/activity/ActivityLogScreen').then((m) => ({ default: m.ActivityLogScreen }))
)
const CaseStudyScreen = lazy(() =>
  import('./features/settings/CaseStudyScreen').then((m) => ({ default: m.CaseStudyScreen }))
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
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [biometric, setBiometric] = useState<{
    supported: boolean
    enrolled: boolean
    platform: string
    reason?: string
  } | null>(null)
  const [profile, setProfile] = useState<ProfileDto | null>(null)
  const [profileAvatarDataUrl, setProfileAvatarDataUrl] = useState<string | null>(null)
  const [autoLockMinutes, setAutoLockMinutes] = useState<AutoLockMinutes>(15)
  const [recoveryConfigured, setRecoveryConfigured] = useState(false)
  const [showRecovery, setShowRecovery] = useState(false)
  const [recoveryCode, setRecoveryCode] = useState('')
  const [newMasterPassword, setNewMasterPassword] = useState('')
  const [confirmNewMasterPassword, setConfirmNewMasterPassword] = useState('')
  const [recoveryBusy, setRecoveryBusy] = useState(false)
  const [biometricScanState, setBiometricScanState] = useState<BiometricScanState>('idle')
  const [biometricScanError, setBiometricScanError] = useState<string | null>(null)
  const [postSetupBiometricPending, setPostSetupBiometricPending] = useState(false)
  const [showWalkthrough, setShowWalkthrough] = useState(false)
  const autoBiometricPromptedRef = useRef(false)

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

  async function handleProfileChange(nextProfile: ProfileDto | null): Promise<void> {
    setProfile(nextProfile)
    if (nextProfile?.avatar) {
      try {
        const avatar = await ipcClient.profile.getAvatar()
        setProfileAvatarDataUrl(avatar.ok ? avatar.dataUrl : null)
      } catch {
        setProfileAvatarDataUrl(null)
      }
    } else {
      setProfileAvatarDataUrl(null)
    }
  }

  useEffect(() => {
    void refreshStatus().catch((e) => setError(cleanErrorMessage(e)))
  }, [])

  useEffect(() => {
    if (!status?.initialized || status?.unlocked) {
      setRecoveryConfigured(false)
      return
    }
    let cancelled = false
    void ipcClient.auth
      .recoveryStatus()
      .then((res) => {
        if (!cancelled) setRecoveryConfigured(res.configured)
      })
      .catch(() => {
        if (!cancelled) setRecoveryConfigured(false)
      })
    return () => {
      cancelled = true
    }
  }, [status?.initialized, status?.unlocked])

  useEffect(() => {
    if (status && !status.unlocked) {
      setPassword('')
      setRecoveryCode('')
      setNewMasterPassword('')
      setConfirmNewMasterPassword('')
      setShowRecovery(false)
      setProfile(null)
      setProfileAvatarDataUrl(null)
      setBiometricScanState('idle')
      setBiometricScanError(null)
      setPostSetupBiometricPending(false)
      autoBiometricPromptedRef.current = false
    }
  }, [status?.unlocked, status?.initialized])

  useEffect(() => {
    if (status?.unlocked) {
      void syncAppearanceSettingsOnUnlock()
    }
  }, [status?.unlocked])

  useEffect(() => {
    if (!status?.unlocked) return
    let cancelled = false
    void (async () => {
      try {
        const p = await ipcClient.profile.get()
        if (cancelled) return
        setProfile(p)
        if (p?.avatar) {
          const avatar = await ipcClient.profile.getAvatar()
          if (cancelled) return
          setProfileAvatarDataUrl(avatar.ok ? avatar.dataUrl : null)
        } else {
          setProfileAvatarDataUrl(null)
        }
      } catch {
        if (!cancelled) {
          setProfile(null)
          setProfileAvatarDataUrl(null)
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [status?.unlocked])

  useEffect(() => {
    if (!status?.unlocked) return
    let cancelled = false
    void ipcClient.settings
      .get('security.autoLockMinutes')
      .then((res) => {
        if (cancelled) return
        const value = res.value
        if (typeof value === 'number' && (AUTO_LOCK_MINUTES as readonly number[]).includes(value)) {
          setAutoLockMinutes(value as AutoLockMinutes)
        }
      })
      .catch(() => {
        // Keep default/fallback; setting is non-critical for unlock flow.
      })
    return () => {
      cancelled = true
    }
  }, [status?.unlocked])

  useEffect(() => {
    const onChanged = (event: Event): void => {
      const detail = (event as CustomEvent<{ value?: unknown }>).detail
      const value = detail?.value
      if (typeof value === 'number' && (AUTO_LOCK_MINUTES as readonly number[]).includes(value)) {
        setAutoLockMinutes(value as AutoLockMinutes)
      }
    }
    window.addEventListener('vlos:auto-lock-setting-changed', onChanged)
    return () => window.removeEventListener('vlos:auto-lock-setting-changed', onChanged)
  }, [])

  const authTitle = useMemo(() => {
    if (!status) return 'Loading...'
    if (!status.initialized) return 'Create Master Password'
    if (!status.unlocked) return 'Unlock Vault'
    return 'Vault Unlocked'
  }, [status])

  async function handleSetupOrUnlock() {
    setError(null)
    try {
      if (!status?.initialized) {
        if (password !== confirmPassword) {
          setError('Master passwords do not match')
          return
        }
        await ipcClient.auth.setup(password)
        setPassword('')
        setConfirmPassword('')
        await refreshStatus()
        try {
          const bio = await ipcClient.auth.biometricStatus()
          setBiometric(bio)
          if (bio.supported && !bio.enrolled) {
            setPostSetupBiometricPending(true)
            return
          }
        } catch {
          // If biometric status fails, continue to app.
        }
        setPostSetupBiometricPending(false)
      } else {
        await ipcClient.auth.unlock(password)
        setPassword('')
        setBiometricScanState('idle')
        setBiometricScanError(null)
        autoBiometricPromptedRef.current = false
        await refreshStatus()
      }
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  async function handleUnlockBiometric(withAnimation = true) {
    setError(null)
    setBiometricScanError(null)
    if (withAnimation) setBiometricScanState('scanning')
    try {
      await ipcClient.auth.unlockBiometric()
      if (withAnimation) {
        setBiometricScanState('success')
        await new Promise((r) => setTimeout(r, 600))
      }
      setBiometricScanState('idle')
      autoBiometricPromptedRef.current = false
      await refreshStatus()
    } catch (e) {
      const msg = cleanErrorMessage(e)
      setBiometricScanError(msg)
      if (withAnimation) setBiometricScanState('error')
      else setError(msg)
    }
  }

  async function handlePostSetupBiometricEnable() {
    setError(null)
    setBiometricScanError(null)
    setBiometricScanState('scanning')
    try {
      await ipcClient.auth.biometricEnroll()
      setBiometricScanState('success')
      await new Promise((r) => setTimeout(r, 600))
      setBiometricScanState('idle')
      setPostSetupBiometricPending(false)
      await refreshBiometric()
    } catch (e) {
      const msg = cleanErrorMessage(e)
      setBiometricScanError(msg)
      setBiometricScanState('error')
    }
  }

  function handlePostSetupBiometricSkip() {
    setBiometricScanError(null)
    setBiometricScanState('idle')
    setPostSetupBiometricPending(false)
  }

  async function handleRecoveryUse() {
    setError(null)
    if (!recoveryCode.trim()) {
      setError('Recovery code is required')
      return
    }
    if (newMasterPassword.length < 8) {
      setError('New master password must be at least 8 characters')
      return
    }
    if (newMasterPassword !== confirmNewMasterPassword) {
      setError('New master passwords do not match')
      return
    }
    setRecoveryBusy(true)
    try {
      await ipcClient.auth.recoveryUse(recoveryCode, newMasterPassword)
      setRecoveryCode('')
      setNewMasterPassword('')
      setConfirmNewMasterPassword('')
      setShowRecovery(false)
      await refreshStatus()
    } catch (e) {
      setError(cleanErrorMessage(e))
    } finally {
      setRecoveryBusy(false)
    }
  }

  async function handleLock() {
    setError(null)
    try {
      await ipcClient.auth.lock()
      setPassword('')
      setConfirmPassword('')
      setBiometricScanState('idle')
      setBiometricScanError(null)
      autoBiometricPromptedRef.current = false
      await refreshStatus()
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  async function completeWalkthrough(markCompleted = true): Promise<void> {
    setShowWalkthrough(false)
    if (!markCompleted) return
    try {
      await ipcClient.settings.set('ux.onboardingCompleted', true)
    } catch {
      // Best-effort; do not block app usage.
    }
  }

  useEffect(() => {
    function onReplay() {
      setShowWalkthrough(true)
    }
    window.addEventListener('vlos:start-walkthrough', onReplay)
    return () => window.removeEventListener('vlos:start-walkthrough', onReplay)
  }, [])

  useEffect(() => {
    if (!status?.initialized || !status?.unlocked) return
    let cancelled = false
    void ipcClient.settings
      .get('ux.onboardingCompleted')
      .then((res) => {
        if (cancelled) return
        if (res.value !== true) setShowWalkthrough(true)
      })
      .catch(() => {
        // Keep silent; onboarding is non-critical.
      })
    return () => {
      cancelled = true
    }
  }, [status?.initialized, status?.unlocked])

  const canUseVault = status?.initialized && status?.unlocked

  useAutoLock({
    enabled: Boolean(canUseVault),
    timeoutMinutes: autoLockMinutes,
    onTimeout: () => {
      void handleLock()
    }
  })

  useEffect(() => {
    if (canUseVault || postSetupBiometricPending) return
    if (!status?.initialized) return
    if (!biometric?.supported || !biometric?.enrolled) return
    if (autoBiometricPromptedRef.current) return
    autoBiometricPromptedRef.current = true
    const t = window.setTimeout(() => {
      void handleUnlockBiometric(true)
    }, 900)
    return () => window.clearTimeout(t)
  }, [canUseVault, postSetupBiometricPending, status?.initialized, biometric?.supported, biometric?.enrolled, handleUnlockBiometric])

  if (!canUseVault || postSetupBiometricPending) {
    return (
      <div className="min-h-screen bg-surface-bg text-text-primary flex items-center justify-center p-6">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <main id="main-content" tabIndex={-1} className="w-full max-w-xl focus:outline-none">
          <div className="rounded-2xl bg-surface-card border border-border-subtle p-8 shadow-sm">
            <header className="mb-6 flex items-center gap-3">
              <div className="rounded-xl bg-surface-elevated p-2">
                <img src={appIcon} alt="" aria-hidden="true" className="h-10 w-10 rounded-lg" draggable={false} />
              </div>
              <div>
                <h1 className="text-2xl font-semibold">Vault Life OS</h1>
                <p className="text-text-secondary text-sm">Your personal partner, local-first encrypted vault</p>
              </div>
            </header>

            {error && <div className="mb-4 rounded-lg border border-status-danger/30 bg-red-50 p-3 text-sm text-status-danger">{error}</div>}

            <section>
              <h2 className="text-lg font-semibold mb-2 flex items-center gap-2">
                <Unlock size={18} /> {postSetupBiometricPending ? 'Enable biometric unlock (optional)' : authTitle}
              </h2>
              <p className="text-sm text-text-secondary mb-4">
                {postSetupBiometricPending
                  ? 'Your vault is ready. You can enable biometric unlock now, or skip and continue with your master password.'
                  : 'Master password is never stored.'}
              </p>

              {postSetupBiometricPending ? (
                <div className="space-y-4">
                  <BiometricScanPrompt
                    state={biometricScanState === 'idle' ? 'idle' : biometricScanState}
                    label="Biometric setup"
                    errorMessage={biometricScanError}
                    onRetry={biometricScanState === 'error' ? () => void handlePostSetupBiometricEnable() : undefined}
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="rounded-lg bg-accent-primary text-white px-4 py-2 text-sm disabled:opacity-50"
                      onClick={() => void handlePostSetupBiometricEnable()}
                      disabled={biometricScanState === 'scanning'}
                    >
                      {biometricScanState === 'scanning' ? 'Waiting for biometrics…' : 'Enable biometrics'}
                    </button>
                    <button
                      type="button"
                      className="rounded-lg border border-border-subtle px-4 py-2 text-sm"
                      onClick={handlePostSetupBiometricSkip}
                      disabled={biometricScanState === 'scanning'}
                    >
                      Skip for now
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {!status?.initialized ? (
                    <>
                      <label className="block text-sm">
                        <span className="mb-1 block text-text-muted">Create master password</span>
                        <input
                          type="password"
                          className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2"
                          placeholder="Create master password"
                          value={password}
                          autoFocus
                          autoComplete="new-password"
                          onChange={(e) => setPassword(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void handleSetupOrUnlock()
                          }}
                        />
                      </label>
                      <label className="block text-sm">
                        <span className="mb-1 block text-text-muted">Confirm master password</span>
                        <input
                          type="password"
                          className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2"
                          placeholder="Confirm master password"
                          value={confirmPassword}
                          autoComplete="new-password"
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void handleSetupOrUnlock()
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        className="w-full rounded-lg bg-accent-primary text-white px-4 py-2 text-sm"
                        onClick={() => void handleSetupOrUnlock()}
                      >
                        Create Vault
                      </button>
                    </>
                  ) : (
                    <div className="relative">
                      <input
                        type="password"
                        className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 pr-32"
                        placeholder="Master password"
                        value={password}
                        autoFocus
                        autoComplete="current-password"
                        onChange={(e) => setPassword(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleSetupOrUnlock()
                        }}
                      />
                      <button
                        type="button"
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md bg-accent-primary text-white px-3 py-1.5 text-sm"
                        onClick={() => void handleSetupOrUnlock()}
                      >
                        Unlock
                      </button>
                    </div>
                  )}

                  {status?.initialized && biometric?.supported && biometric?.enrolled && (
                    <BiometricScanPrompt
                      state={biometricScanState}
                      label="Fingerprint unlock"
                      errorMessage={biometricScanError}
                    />
                  )}

                  {status?.initialized && biometric?.supported && biometric?.enrolled && (biometricScanState === 'idle' || biometricScanState === 'error') && (
                    <button className="w-full rounded-lg border border-border-subtle px-4 py-2 text-sm" onClick={() => void handleUnlockBiometric(true)}>
                      Unlock with biometrics
                    </button>
                  )}

                  {status?.initialized && biometric?.reason && !/availability could not be confirmed/i.test(biometric.reason) && (
                    <p className="text-xs text-text-muted">{biometric.reason}</p>
                  )}

                  {status?.initialized && recoveryConfigured && (
                    <div className="pt-2 border-t border-border-subtle">
                      {!showRecovery ? (
                        <button
                          type="button"
                          className="text-sm text-accent-primary hover:underline"
                          onClick={() => {
                            setShowRecovery(true)
                            setError(null)
                          }}
                        >
                          Forgot master password? Use recovery code
                        </button>
                      ) : (
                        <div className="space-y-3">
                          <p className="text-sm font-medium text-text-primary">Recover vault access</p>
                          <p className="text-xs text-text-muted">
                            Enter your recovery code and set a new master password. This will invalidate the used recovery code.
                          </p>
                          <input
                            type="text"
                            className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 font-mono text-sm"
                            placeholder="Recovery code"
                            value={recoveryCode}
                            onChange={(e) => setRecoveryCode(e.target.value)}
                            autoComplete="off"
                          />
                          <input
                            type="password"
                            className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 text-sm"
                            placeholder="New master password"
                            value={newMasterPassword}
                            onChange={(e) => setNewMasterPassword(e.target.value)}
                            autoComplete="new-password"
                          />
                          <input
                            type="password"
                            className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 text-sm"
                            placeholder="Confirm new master password"
                            value={confirmNewMasterPassword}
                            onChange={(e) => setConfirmNewMasterPassword(e.target.value)}
                            autoComplete="new-password"
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void handleRecoveryUse()
                            }}
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              className="rounded-lg bg-accent-primary text-white px-4 py-2 text-sm disabled:opacity-50"
                              onClick={() => void handleRecoveryUse()}
                              disabled={recoveryBusy}
                            >
                              {recoveryBusy ? 'Recovering...' : 'Recover and unlock'}
                            </button>
                            <button
                              type="button"
                              className="rounded-lg border border-border-subtle px-4 py-2 text-sm"
                              onClick={() => {
                                setShowRecovery(false)
                                setRecoveryCode('')
                                setNewMasterPassword('')
                                setConfirmNewMasterPassword('')
                                setError(null)
                              }}
                              disabled={recoveryBusy}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        </main>
      </div>
    )
  }

  return (
    <HashRouter>
      <Routes>
        <Route element={<AppShell onLock={handleLock} profile={profile} profileAvatarDataUrl={profileAvatarDataUrl} />}>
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
          <Route path="/activity" element={<ActivityLogScreen />} />
          <Route
            path="/settings"
            element={
              <PlaceholderScreen title="Settings" description="Manage account, appearance, security, data, and about information.">
                <div className="space-y-8">
                  <section className="space-y-3">
                    <h2 className="text-sm font-semibold text-text-primary">Account</h2>
                    <AccountProfileControls onProfileChange={(p) => void handleProfileChange(p)} />
                  </section>
                  <section className="space-y-3">
                    <h2 className="text-sm font-semibold text-text-primary">Appearance</h2>
                    <AppearanceControls />
                  </section>
                  <section className="space-y-3">
                    <h2 className="text-sm font-semibold text-text-primary">Security</h2>
                    <AutoLockControls />
                    <BiometricControls />
                    <RecoveryControls />
                    <MasterPasswordControls />
                    <ClipboardSafetyControls />
                  </section>
                  <section className="space-y-3">
                    <h2 className="text-sm font-semibold text-text-primary">Data</h2>
                    <BackupExportControls />
                    <CsvDataControls />
                    <ResetVaultControls />
                  </section>
                  <section className="space-y-3">
                    <h2 className="text-sm font-semibold text-text-primary">About</h2>
                    <AboutControls />
                  </section>
                </div>
              </PlaceholderScreen>
            }
          />
          <Route path="/settings/case-study" element={<CaseStudyScreen />} />
          <Route path="*" element={<Navigate to="/locker" replace />} />
        </Route>
      </Routes>
      <WalkthroughTour
        open={showWalkthrough}
        onComplete={() => void completeWalkthrough(true)}
        onSkip={() => void completeWalkthrough(true)}
      />
    </HashRouter>
  )
}
