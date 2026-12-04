import { useEffect, useRef, useState } from 'react'
import { Copy, Eye, EyeOff, Globe, LayoutGrid, LayoutList, Plus, Star, Trash2, X } from 'lucide-react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ipcClient } from '../../lib/ipc-client'
import type { FolderListItemDto, VaultItemDetailDto, VaultItemSummaryDto } from '@shared/ipc/contracts'
import { SENSITIVE_FIELD_ALLOWLIST } from '@shared/domain/vault-schemas'
import { parseGeneratorPrefillState } from './generator-prefill'
import { BiometricScanPrompt, type BiometricScanState } from '../../components/auth/BiometricScanPrompt'

type ItemType = VaultItemSummaryDto['type']

const ITEM_TYPES: { value: ItemType; label: string }[] = [
  { value: 'password_login', label: 'Password / Login' },
  { value: 'secure_note', label: 'Secure Note' },
  { value: 'payment_card', label: 'Payment Card' },
  { value: 'identity', label: 'Identity' }
]

const TYPE_LABELS = Object.fromEntries(ITEM_TYPES.map((t) => [t.value, t.label])) as Record<ItemType, string>

function friendlyTypeLabel(type: ItemType): string {
  return TYPE_LABELS[type] ?? type
}

function compatibleFolderKind(type: ItemType): 'password' | 'note' {
  return type === 'secure_note' ? 'note' : 'password'
}

function tagsToInput(tags: string[]): string {
  return tags.join(', ')
}

function normalizeTagsInput(raw: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const part of raw.split(',')) {
    const trimmed = part.trim()
    if (!trimmed) continue
    const key = trimmed.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(trimmed)
  }
  return out
}

function validateTagsInput(raw: string): string | null {
  const tags = normalizeTagsInput(raw)
  if (tags.length > 20) return 'Maximum 20 tags allowed'
  if (tags.some((t) => t.length > 32)) return 'Each tag must be 32 characters or fewer'
  return null
}

type FormState = {
  website: string
  url: string
  username: string
  password: string
  loginNotes: string
  noteBody: string
  cardholderName: string
  cardNumber: string
  expiryMonth: string
  expiryYear: string
  cvv: string
  billingNotes: string
  fullName: string
  idNumber: string
  address: string
  identityNotes: string
}

function defaultForm(): FormState {
  return {
    website: '',
    url: '',
    username: '',
    password: '',
    loginNotes: '',
    noteBody: '',
    cardholderName: '',
    cardNumber: '',
    expiryMonth: '',
    expiryYear: '',
    cvv: '',
    billingNotes: '',
    fullName: '',
    idNumber: '',
    address: '',
    identityNotes: ''
  }
}

function cleanErrorMessage(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e)
  return raw.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, '')
}

function buildPayload(type: ItemType, form: FormState): Record<string, unknown> {
  if (type === 'password_login') {
    return { website: form.website, url: form.url, username: form.username, password: form.password, notes: form.loginNotes }
  }
  if (type === 'secure_note') {
    return { noteBody: form.noteBody }
  }
  if (type === 'payment_card') {
    return {
      subtype: 'payment_card',
      cardholderName: form.cardholderName,
      cardNumber: form.cardNumber,
      expiryMonth: form.expiryMonth,
      expiryYear: form.expiryYear,
      cvv: form.cvv,
      billingNotes: form.billingNotes
    }
  }
  return {
    subtype: 'identity',
    fullName: form.fullName,
    idNumber: form.idNumber,
    address: form.address,
    notes: form.identityNotes
  }
}

function payloadToForm(type: ItemType, payload: Record<string, unknown>): FormState {
  const base = defaultForm()
  const str = (k: string): string => (typeof payload[k] === 'string' ? (payload[k] as string) : '')
  if (type === 'password_login') {
    return { ...base, website: str('website'), url: str('url'), username: str('username'), password: str('password'), loginNotes: str('notes') }
  }
  if (type === 'secure_note') {
    return { ...base, noteBody: str('noteBody') }
  }
  if (type === 'payment_card') {
    return {
      ...base,
      cardholderName: str('cardholderName'),
      cardNumber: str('cardNumber'),
      expiryMonth: str('expiryMonth'),
      expiryYear: str('expiryYear'),
      cvv: str('cvv'),
      billingNotes: str('billingNotes')
    }
  }
  return { ...base, fullName: str('fullName'), idNumber: str('idNumber'), address: str('address'), identityNotes: str('notes') }
}

interface LockerScreenProps {
  biometric: { supported: boolean; enrolled: boolean; platform: string; reason?: string } | null
  onBiometricRefresh: () => Promise<void>
}

export function LockerScreen({ biometric, onBiometricRefresh }: LockerScreenProps): JSX.Element {
  const [error, setError] = useState<string | null>(null)
  const [items, setItems] = useState<VaultItemSummaryDto[]>([])
  const [folders, setFolders] = useState<FolderListItemDto[]>([])
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list')
  const [selected, setSelected] = useState<VaultItemDetailDto | null>(null)
  const [websiteIcons, setWebsiteIcons] = useState<Record<string, string | null>>({})
  const websiteIconFetchRef = useRef<Set<string>>(new Set())
  const [iconRefreshNonce, setIconRefreshNonce] = useState(0)
  const detailTriggerRef = useRef<HTMLElement | null>(null)
  const detailDialogRef = useRef<HTMLDivElement | null>(null)
  const reauthDialogRef = useRef<HTMLDivElement | null>(null)
  const reauthTriggerRef = useRef<HTMLElement | null>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const consumedOpenRef = useRef<string | null>(null)
  const prefillConsumedRef = useRef(false)
  const createTitleRef = useRef<HTMLInputElement | null>(null)
  const handleSelectRef = useRef<(id: string, trigger?: HTMLElement | null) => Promise<void>>(async () => {})
  const [type, setType] = useState<ItemType>('password_login')
  const [title, setTitle] = useState('')
  const [form, setForm] = useState<FormState>(defaultForm())
  const [prefillStatus, setPrefillStatus] = useState<string | null>(null)
  const [createTags, setCreateTags] = useState('')
  const [createFolderId, setCreateFolderId] = useState<string | null>(null)
  const [createFavorite, setCreateFavorite] = useState(false)
  const [createExpanded, setCreateExpanded] = useState(false)
  const [showSensitive, setShowSensitive] = useState<Record<string, boolean>>({})
  const [revealed, setRevealed] = useState<Record<string, string>>({})
  const [reauthFor, setReauthFor] = useState<
    { action: 'reveal' | 'copy'; id: string; fieldKey: string } | { action: 'edit_load'; id: string } | null
  >(null)
  const [reauthPassword, setReauthPassword] = useState('')
  const [reauthBiometricState, setReauthBiometricState] = useState<BiometricScanState>('idle')
  const [reauthBiometricError, setReauthBiometricError] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editForm, setEditForm] = useState<FormState>(defaultForm())
  const [editTags, setEditTags] = useState('')
  const [editFolderId, setEditFolderId] = useState<string | null>(null)
  const [editFavorite, setEditFavorite] = useState(false)

  async function refreshItems() {
    setItems(await ipcClient.vault.list())
  }

  async function refreshFolders() {
    setFolders(await ipcClient.folder.list())
  }

  async function handleViewModeChange(next: 'list' | 'grid') {
    setViewMode(next)
    try {
      await ipcClient.settings.set('appearance.lockerViewMode', next)
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  useEffect(() => {
    async function load() {
      const [, , setting] = await Promise.all([
        refreshItems(),
        refreshFolders(),
        ipcClient.settings.get('appearance.lockerViewMode').catch(() => null)
      ])
      if (setting?.value === 'grid' || setting?.value === 'list') setViewMode(setting.value)
    }
    void load().catch((e) => setError(cleanErrorMessage(e)))
  }, [])

  useEffect(() => {
    const handler = () => {
      websiteIconFetchRef.current.clear()
      setWebsiteIcons({})
      setIconRefreshNonce((n) => n + 1)
    }
    window.addEventListener('vlos:website-icons-setting-changed', handler)
    return () => window.removeEventListener('vlos:website-icons-setting-changed', handler)
  }, [])

  useEffect(() => {
    const candidates = items.filter((i) => i.type === 'password_login')
    if (candidates.length === 0) return
    let cancelled = false
    void (async () => {
      for (const item of candidates) {
        if (cancelled) return
        if (websiteIconFetchRef.current.has(item.id)) continue
        websiteIconFetchRef.current.add(item.id)
        try {
          const res = await ipcClient.icons.getForVaultItem(item.id)
          if (cancelled) return
          setWebsiteIcons((prev) => ({ ...prev, [item.id]: res.ok ? res.dataUrl : null }))
        } catch {
          if (!cancelled) setWebsiteIcons((prev) => ({ ...prev, [item.id]: null }))
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [items, iconRefreshNonce])

  useEffect(() => {
    if (prefillConsumedRef.current) return
    const prefill = parseGeneratorPrefillState(location.state)
    if (!prefill) return
    prefillConsumedRef.current = true

    setType('password_login')
    setForm((prev) => ({ ...prev, password: prefill.password }))
    setCreateFolderId((prev) => {
      if (!prev) return prev
      const folder = folders.find((f) => f.id === prev)
      if (!folder) return prev
      return folder.kind === 'password' ? prev : null
    })
    setPrefillStatus('Generated password added to the new credential form.')
    setError(null)

    navigate(`${location.pathname}${location.search}`, { replace: true, state: {} })
    requestAnimationFrame(() => createTitleRef.current?.focus())
  }, [location.pathname, location.search, location.state, navigate, folders])

  function updateForm<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  function toggleShow(key: string) {
    setShowSensitive((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  async function handleEnrollBiometric() {
    setError(null)
    try {
      await ipcClient.auth.biometricEnroll()
      await onBiometricRefresh()
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  async function handleReauthBiometric() {
    if (!reauthFor) return
    setError(null)
    setReauthBiometricError(null)
    setReauthBiometricState('scanning')
    try {
      await ipcClient.auth.reauthBiometric()
      setReauthBiometricState('success')
      await new Promise((r) => setTimeout(r, 450))
      const pending = reauthFor
      setReauthFor(null)
      setReauthPassword('')
      setReauthBiometricState('idle')
      setReauthBiometricError(null)
      if (pending.action === 'reveal') await doReveal(pending.id, pending.fieldKey)
      else if (pending.action === 'copy') await doCopy(pending.id, pending.fieldKey)
      else if (pending.action === 'edit_load') await doLoadEdit(pending.id)
    } catch (e) {
      const msg = cleanErrorMessage(e)
      setReauthBiometricError(msg)
      setReauthBiometricState('error')
    }
  }

  async function handleCreate() {
    setError(null)
    const tagError = validateTagsInput(createTags)
    if (tagError) {
      setError(tagError)
      return
    }
    try {
      const sensitivePayload = buildPayload(type, form)
      await ipcClient.vault.create({
        type,
        title,
        tags: normalizeTagsInput(createTags),
        folderId: createFolderId,
        isFavorite: createFavorite,
        sensitivePayload
      })
      setTitle('')
      setForm(defaultForm())
      setCreateTags('')
      setCreateFolderId(null)
      setCreateFavorite(false)
      setShowSensitive({})
      await refreshItems()
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  function clearEditState() {
    setEditingId(null)
    setEditTitle('')
    setEditForm(defaultForm())
    setEditTags('')
    setEditFolderId(null)
    setEditFavorite(false)
  }

  function closeDetail() {
    setRevealed({})
    clearEditState()
    setSelected(null)
    const trigger = detailTriggerRef.current
    detailTriggerRef.current = null
    if (trigger && document.contains(trigger)) trigger.focus()
  }

  function openReauth(req: NonNullable<typeof reauthFor>) {
    reauthTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setReauthFor(req)
  }

  function getFocusable(container: HTMLElement | null): HTMLElement[] {
    if (!container) return []
    return Array.from(
      container.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => !el.hasAttribute('disabled') && el.tabIndex !== -1)
  }

  useEffect(() => {
    if (!selected || reauthFor) return
    const dialog = detailDialogRef.current
    const focusable = getFocusable(dialog)
    ;(focusable[0] ?? dialog)?.focus()
  }, [selected, reauthFor, editingId])

  useEffect(() => {
    if (!reauthFor) {
      if (selected && detailDialogRef.current) {
        const focusable = getFocusable(detailDialogRef.current)
        ;(focusable[0] ?? detailDialogRef.current)?.focus()
      } else {
        const trigger = reauthTriggerRef.current
        reauthTriggerRef.current = null
        if (trigger && document.contains(trigger)) trigger.focus()
      }
      return
    }
    const dialog = reauthDialogRef.current
    const focusable = getFocusable(dialog)
    ;(focusable[0] ?? dialog)?.focus()
  }, [reauthFor, selected])

  useEffect(() => {
    if (!selected && !reauthFor) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        if (reauthFor) {
          setReauthFor(null)
          setReauthPassword('')
          setReauthBiometricState('idle')
          setReauthBiometricError(null)
          return
        }
        if (selected) closeDetail()
        return
      }
      if (e.key !== 'Tab') return
      const activeDialog = reauthFor ? reauthDialogRef.current : detailDialogRef.current
      const focusable = getFocusable(activeDialog)
      if (focusable.length === 0) {
        e.preventDefault()
        activeDialog?.focus()
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement as HTMLElement | null
      if (e.shiftKey) {
        if (active === first || !activeDialog?.contains(active)) {
          e.preventDefault()
          last.focus()
        }
      } else if (active === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [selected, reauthFor])

  async function handleSelect(id: string, trigger?: HTMLElement | null) {
    setError(null)
    setRevealed({})
    clearEditState()
    detailTriggerRef.current = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
    try {
      setSelected(await ipcClient.vault.get(id))
    } catch (e) {
      detailTriggerRef.current = null
      setError(cleanErrorMessage(e))
    }
  }
  handleSelectRef.current = handleSelect

  useEffect(() => {
    const targetId = searchParams.get('open')
    if (!targetId || consumedOpenRef.current === targetId) return
    consumedOpenRef.current = targetId
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete('open')
      return next
    }, { replace: true })
    void handleSelectRef.current(targetId)
  }, [searchParams, setSearchParams])

  async function handleDelete(id: string) {
    setError(null)
    try {
      await ipcClient.vault.delete(id)
      if (selected?.id === id) {
        setRevealed({})
        clearEditState()
        setSelected(null)
        detailTriggerRef.current = null
      }
      await refreshItems()
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  async function handleToggleFavorite(id: string, next: boolean) {
    setError(null)
    try {
      const updated = await ipcClient.vault.setFavorite(id, next)
      if (selected?.id === id) setSelected(updated)
      await refreshItems()
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  async function doLoadEdit(id: string) {
    setError(null)
    try {
      const item = await ipcClient.vault.getForEdit(id)
      const current = selected?.id === id ? selected : await ipcClient.vault.get(id)
      setEditingId(item.id)
      setEditTitle(item.title)
      setEditForm(payloadToForm(item.type, item.sensitivePayload))
      setEditTags(tagsToInput(current?.tags ?? []))
      setEditFolderId(current?.folderId ?? null)
      setEditFavorite(current?.isFavorite ?? false)
      setRevealed({})
    } catch (e) {
      const msg = cleanErrorMessage(e)
      if (msg.includes('REAUTH_REQUIRED')) openReauth({ action: 'edit_load', id })
      else setError(msg)
    }
  }

  async function handleStartEdit() {
    if (!selected) return
    await doLoadEdit(selected.id)
  }

  async function handleSaveEdit() {
    if (!selected || !editingId || editingId !== selected.id) return
    setError(null)
    const tagError = validateTagsInput(editTags)
    if (tagError) {
      setError(tagError)
      return
    }
    try {
      const sensitivePayload = buildPayload(selected.type, editForm)
      const updated = await ipcClient.vault.update({
        id: selected.id,
        title: editTitle,
        tags: normalizeTagsInput(editTags),
        folderId: editFolderId,
        isFavorite: editFavorite,
        sensitivePayload
      })
      setSelected(updated)
      clearEditState()
      await refreshItems()
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  async function doReveal(id: string, fieldKey: string) {
    setError(null)
    try {
      const res = await ipcClient.vault.revealField(id, fieldKey)
      setRevealed((prev) => ({ ...prev, [`${id}:${fieldKey}`]: res.value ?? '' }))
    } catch (e) {
      const msg = cleanErrorMessage(e)
      if (msg.includes('REAUTH_REQUIRED')) openReauth({ id, fieldKey, action: 'reveal' })
      else setError(msg)
    }
  }

  async function doCopy(id: string, fieldKey: string) {
    setError(null)
    try {
      await ipcClient.vault.copyField(id, fieldKey)
    } catch (e) {
      const msg = cleanErrorMessage(e)
      if (msg.includes('REAUTH_REQUIRED')) openReauth({ id, fieldKey, action: 'copy' })
      else setError(msg)
    }
  }

  async function handleReauthSubmit() {
    if (!reauthFor) return
    setError(null)
    try {
      await ipcClient.auth.reauth(reauthPassword)
      setReauthPassword('')
      const pending = reauthFor
      setReauthFor(null)
      setReauthBiometricState('idle')
      setReauthBiometricError(null)
      if (pending.action === 'reveal') await doReveal(pending.id, pending.fieldKey)
      else if (pending.action === 'copy') await doCopy(pending.id, pending.fieldKey)
      else if (pending.action === 'edit_load') await doLoadEdit(pending.id)
    } catch (e) {
      setError(cleanErrorMessage(e))
    }
  }

  const selectedSensitiveFields = selected ? (SENSITIVE_FIELD_ALLOWLIST[selected.type] ?? []) : []

  function renderSecretInput(
    label: string,
    field: keyof FormState,
    showKey: string,
    value: string,
    onChange: (v: string) => void,
    placeholder?: string
  ) {
    const isShown = !!showSensitive[showKey]
    return (
      <label className="block text-sm">
        <span className="mb-1 block text-text-muted">{label}</span>
        <div className="flex gap-2">
          <input
            type={isShown ? 'text' : 'password'}
            className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2"
            value={value}
            placeholder={placeholder}
            onChange={(e) => onChange(e.target.value)}
            autoComplete="off"
          />
          <button
            type="button"
            className="rounded-lg border border-border-subtle px-3 text-xs"
            onClick={() => toggleShow(showKey)}
            aria-label={isShown ? `Hide ${label}` : `Show ${label}`}
          >
            {isShown ? 'Hide' : 'Show'}
          </button>
        </div>
      </label>
    )
  }

  function renderTextInput(label: string, value: string, onChange: (v: string) => void, placeholder?: string) {
    return (
      <label className="block text-sm">
        <span className="mb-1 block text-text-muted">{label}</span>
        <input
          className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2"
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    )
  }

  function renderTextarea(label: string, value: string, onChange: (v: string) => void, placeholder?: string) {
    return (
      <label className="block text-sm">
        <span className="mb-1 block text-text-muted">{label}</span>
        <textarea
          className="w-full min-h-24 rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2"
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    )
  }

  function renderTypeFields(
    targetType: ItemType,
    formState: FormState,
    onFieldChange: <K extends keyof FormState>(key: K, value: FormState[K]) => void,
    keyPrefix: string
  ) {
    if (targetType === 'password_login') {
      return (
        <>
          {renderTextInput('Website', formState.website, (v) => onFieldChange('website', v), 'example.com')}
          {renderTextInput('URL (optional)', formState.url, (v) => onFieldChange('url', v), 'https://example.com')}
          {renderTextInput('Username / Email', formState.username, (v) => onFieldChange('username', v))}
          {renderSecretInput('Password', 'password', `${keyPrefix}-password`, formState.password, (v) => onFieldChange('password', v))}
          {renderTextarea('Notes', formState.loginNotes, (v) => onFieldChange('loginNotes', v))}
        </>
      )
    }
    if (targetType === 'secure_note') {
      return <>{renderTextarea('Note', formState.noteBody, (v) => onFieldChange('noteBody', v), 'Write your secure note...')}</>
    }
    if (targetType === 'payment_card') {
      return (
        <>
          {renderTextInput('Cardholder name', formState.cardholderName, (v) => onFieldChange('cardholderName', v))}
          {renderSecretInput('Card number', 'cardNumber', `${keyPrefix}-cardNumber`, formState.cardNumber, (v) => onFieldChange('cardNumber', v))}
          <div className="grid grid-cols-2 gap-2">
            {renderTextInput('Expiry month', formState.expiryMonth, (v) => onFieldChange('expiryMonth', v), 'MM')}
            {renderTextInput('Expiry year', formState.expiryYear, (v) => onFieldChange('expiryYear', v), 'YYYY')}
          </div>
          {renderSecretInput('CVV', 'cvv', `${keyPrefix}-cvv`, formState.cvv, (v) => onFieldChange('cvv', v))}
          {renderTextarea('Billing notes', formState.billingNotes, (v) => onFieldChange('billingNotes', v))}
        </>
      )
    }
    return (
      <>
        {renderTextInput('Full name', formState.fullName, (v) => onFieldChange('fullName', v))}
        {renderSecretInput('ID number', 'idNumber', `${keyPrefix}-idNumber`, formState.idNumber, (v) => onFieldChange('idNumber', v))}
        {renderTextarea('Address', formState.address, (v) => onFieldChange('address', v))}
        {renderTextarea('Notes', formState.identityNotes, (v) => onFieldChange('identityNotes', v))}
      </>
    )
  }

  function folderNameById(folderId: string | null): string {
    if (!folderId) return 'No folder'
    return folders.find((f) => f.id === folderId)?.displayName ?? 'Unknown folder'
  }

  function renderMetadataFields(opts: {
    itemType: ItemType
    tags: string
    folderId: string | null
    isFavorite: boolean
    onTagsChange: (v: string) => void
    onFolderChange: (v: string | null) => void
    onFavoriteChange: (v: boolean) => void
  }) {
    const compatible = folders.filter((f) => f.kind === compatibleFolderKind(opts.itemType))
    return (
      <>
        <label className="block text-sm">
          <span className="mb-1 block text-text-muted">Tags (comma-separated)</span>
          <input
            className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2"
            value={opts.tags}
            placeholder="work, personal"
            onChange={(e) => opts.onTagsChange(e.target.value)}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-text-muted">Folder</span>
          <select
            className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2"
            value={opts.folderId ?? ''}
            onChange={(e) => opts.onFolderChange(e.target.value || null)}
          >
            <option value="">No folder</option>
            {compatible.map((f) => (
              <option key={f.id} value={f.id}>
                {f.displayName}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={opts.isFavorite}
            onChange={(e) => opts.onFavoriteChange(e.target.checked)}
          />
          <span>Favorite</span>
        </label>
      </>
    )
  }

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Locker</h1>
          <p className="text-text-secondary text-sm">Encrypted local vault for logins, notes, cards, and identities.</p>
          <p className="text-text-muted text-xs mt-1">Stored on this device. Sensitive fields stay masked until you re-authenticate.</p>
        </div>
        <div className="flex items-center gap-2">
          {biometric?.supported && !biometric.enrolled && (
            <button
              className="inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-sm"
              onClick={() => void handleEnrollBiometric()}
            >
              Enable biometrics
            </button>
          )}

        </div>
      </header>

      {error && <div className="rounded-lg border border-status-danger/30 bg-red-50 p-3 text-sm text-status-danger">{error}</div>}
      {prefillStatus && !error && (
        <div className="rounded-lg border border-border-subtle bg-surface-elevated p-3 text-sm text-text-secondary" role="status" aria-live="polite">
          {prefillStatus}
        </div>
      )}

      {reauthFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="presentation">
          <div className="absolute inset-0 bg-black/40" onClick={() => { setReauthFor(null); setReauthPassword(''); setReauthBiometricState('idle'); setReauthBiometricError(null) }} />
          <div
            ref={reauthDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="reauth-dialog-title"
            tabIndex={-1}
            className="relative z-10 w-full max-w-xl rounded-2xl bg-surface-card border border-status-warn/30 p-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="reauth-dialog-title" className="font-semibold mb-2">Re-authentication required</h3>
            <p className="text-sm text-text-secondary mb-3">
              Recent re-auth is required before this sensitive action (D-011).
              {reauthFor.action === 'edit_load' ? ' Loading item for edit requires confirmation of your identity.' : ''}
            </p>
            {biometric?.supported && biometric?.enrolled && (reauthBiometricState === 'scanning' || reauthBiometricState === 'success' || reauthBiometricState === 'error') && (
              <div className="mb-3">
                <BiometricScanPrompt
                  state={reauthBiometricState}
                  label="Biometric re-authentication"
                  errorMessage={reauthBiometricError}
                  onRetry={() => void handleReauthBiometric()}
                />
              </div>
            )}
            <div className="flex gap-2">
              <input
                type="password"
                className="flex-1 rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2"
                placeholder="Master password"
                value={reauthPassword}
                onChange={(e) => setReauthPassword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleReauthSubmit()
                }}
              />
              <button className="rounded-lg bg-accent-primary text-white px-4 py-2 text-sm" onClick={() => void handleReauthSubmit()}>
                Confirm
              </button>
              {biometric?.supported && biometric?.enrolled && (
                <button className="rounded-lg border border-border-subtle px-4 py-2 text-sm" onClick={() => void handleReauthBiometric()}>
                  Use biometrics
                </button>
              )}
              <button
                className="rounded-lg border border-border-subtle px-4 py-2 text-sm"
                onClick={() => {
                  setReauthFor(null)
                  setReauthPassword('')
                  setReauthBiometricState('idle')
                  setReauthBiometricError(null)
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className={`rounded-2xl bg-surface-card border border-border-subtle p-5 lg:col-span-1 ${items.length === 0 ? 'self-start' : ''}`}>
          <div className="flex items-center justify-between mb-4 gap-3">
            <div>
              <h2 className="font-semibold">Items</h2>
              <span className="text-xs text-text-muted">{items.length} total</span>
            </div>
            <div className="inline-flex rounded-lg border border-border-subtle p-0.5" role="group" aria-label="Locker view mode">
              <button
                type="button"
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary ${viewMode === 'list' ? 'bg-surface-elevated text-text-primary' : 'text-text-muted'}`}
                aria-pressed={viewMode === 'list'}
                aria-label="List view"
                onClick={() => void handleViewModeChange('list')}
              >
                <LayoutList size={14} /> List
              </button>
              <button
                type="button"
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary ${viewMode === 'grid' ? 'bg-surface-elevated text-text-primary' : 'text-text-muted'}`}
                aria-pressed={viewMode === 'grid'}
                aria-label="Grid view"
                onClick={() => void handleViewModeChange('grid')}
              >
                <LayoutGrid size={14} /> Grid
              </button>
            </div>
          </div>
          <div className={viewMode === 'grid' ? 'grid grid-cols-1 sm:grid-cols-2 gap-2' : 'space-y-2'}>
            {items.map((item) => (
              <div
                key={item.id}
                className={`rounded-lg border p-3 ${selected?.id === item.id ? 'border-accent-primary bg-surface-elevated' : 'border-border-subtle'}`}
              >
                <button className="text-left w-full" onClick={(e) => void handleSelect(item.id, e.currentTarget)}>
                  <div className="flex items-start gap-3">
                    {item.type === 'password_login' ? (
                      <div className="mt-0.5 h-8 w-8 shrink-0 rounded-md border border-border-subtle bg-surface-elevated flex items-center justify-center overflow-hidden" aria-hidden="true">
                        {websiteIcons[item.id] ? (
                          <img
                            src={websiteIcons[item.id] as string}
                            alt=""
                            className="h-full w-full object-cover"
                            onError={() => setWebsiteIcons((prev) => ({ ...prev, [item.id]: null }))}
                          />
                        ) : (
                          <Globe size={14} className="text-text-muted" />
                        )}
                      </div>
                    ) : null}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-medium text-sm truncate">{item.title}</div>
                        {item.isFavorite && <Star size={14} className="fill-current text-status-warn shrink-0" aria-label="Favorited" />}
                      </div>
                      <div className="text-xs text-text-muted">{friendlyTypeLabel(item.type)}</div>
                      {item.maskedPreview ? <div className="text-xs text-text-muted mt-1">{item.maskedPreview}</div> : null}
                      {item.tags.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {item.tags.slice(0, 3).map((tag) => (
                            <span key={tag} className="rounded-full bg-surface-elevated border border-border-subtle px-1.5 py-0.5 text-[11px] text-text-muted">
                              {tag}
                            </span>
                          ))}
                          {item.tags.length > 3 && <span className="text-[11px] text-text-muted">+{item.tags.length - 3}</span>}
                        </div>
                      )}
                    </div>
                  </div>
                </button>
                <div className="mt-2 flex items-center gap-3">
                  <button
                    className="text-xs text-text-muted inline-flex items-center gap-1"
                    onClick={() => void handleToggleFavorite(item.id, !item.isFavorite)}
                    aria-label={item.isFavorite ? `Remove ${item.title} from favorites` : `Add ${item.title} to favorites`}
                  >
                    <Star size={12} className={item.isFavorite ? 'fill-current text-status-warn' : ''} />
                    {item.isFavorite ? 'Favorited' : 'Favorite'}
                  </button>
                  <button className="text-xs text-status-danger inline-flex items-center gap-1" onClick={() => void handleDelete(item.id)}>
                    <Trash2 size={12} /> Delete
                  </button>
                </div>
              </div>
            ))}
            {items.length === 0 && (
              <p className="text-sm text-text-muted">
                No items yet. Create a login, secure note, payment card, or identity to store it in your encrypted local vault.
              </p>
            )}
          </div>
        </section>

        <section className="rounded-2xl bg-surface-card border border-border-subtle p-5 lg:col-span-1 self-start">
          <h2 className="font-semibold mb-4 flex items-center gap-2">
            <Plus size={16} /> Create Item
          </h2>
          <div className={createExpanded ? 'space-y-3' : 'space-y-3 max-h-[360px] overflow-hidden relative'}>
            <label className="block text-sm">
              <span className="mb-1 block text-text-muted">Type</span>
              <select
                className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2"
                value={type}
                onChange={(e) => {
                  const next = e.target.value as ItemType
                  setType(next)
                  setCreateFolderId((prev) => {
                    if (!prev) return prev
                    const folder = folders.find((f) => f.id === prev)
                    return folder && folder.kind === compatibleFolderKind(next) ? prev : null
                  })
                }}
              >
                {ITEM_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-text-muted">Title</span>
              <input
                ref={createTitleRef}
                className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2"
                placeholder="Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            {renderTypeFields(type, form, updateForm, 'create')}
            {renderMetadataFields({
              itemType: type,
              tags: createTags,
              folderId: createFolderId,
              isFavorite: createFavorite,
              onTagsChange: setCreateTags,
              onFolderChange: setCreateFolderId,
              onFavoriteChange: setCreateFavorite
            })}
            {!createExpanded && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-surface-card to-transparent" />
            )}
          </div>
          <div className="mt-3 flex items-center gap-3">
            {!createExpanded ? (
              <button
                type="button"
                className="text-sm text-accent-primary hover:underline"
                onClick={() => setCreateExpanded(true)}
              >
                Show more
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="text-sm text-accent-primary hover:underline"
                  onClick={() => setCreateExpanded(false)}
                >
                  Show less
                </button>
                <button
                  className="rounded-lg bg-accent-primary text-white px-4 py-2 text-sm"
                  onClick={() => void handleCreate()}
                  disabled={!title.trim()}
                >
                  Create
                </button>
              </>
            )}
          </div>
        </section>

      </div>

      {selected && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4" role="presentation">
          <div className="absolute inset-0 bg-black/40" onClick={() => closeDetail()} />
          <div
            ref={detailDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="locker-detail-title"
            tabIndex={-1}
            className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-surface-card border border-border-subtle p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4 gap-3">
              <h2 id="locker-detail-title" className="font-semibold">
                {editingId === selected.id ? 'Edit item' : selected.title}
              </h2>
              <div className="flex items-center gap-2">
                {editingId !== selected.id && (
                  <button
                    className="rounded-lg border border-border-subtle px-3 py-1.5 text-xs"
                    onClick={() => void handleStartEdit()}
                  >
                    Edit
                  </button>
                )}
                <button
                  className="rounded-lg border border-border-subtle p-1.5 text-text-muted"
                  onClick={() => closeDetail()}
                  aria-label="Close details"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {editingId === selected.id ? (
              <div className="space-y-3">
                <p className="text-xs text-text-muted">Editing requires recent re-auth. Changes are saved as the full item payload.</p>
                <label className="block text-sm">
                  <span className="mb-1 block text-text-muted">Type</span>
                  <input className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2 text-text-muted" value={friendlyTypeLabel(selected.type)} disabled />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-text-muted">Title</span>
                  <input
                    className="w-full rounded-lg border border-border-subtle bg-surface-elevated px-3 py-2"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                  />
                </label>
                {renderTypeFields(selected.type, editForm, (k, v) => setEditForm((p) => ({ ...p, [k]: v })), 'edit')}
                {renderMetadataFields({
                  itemType: selected.type,
                  tags: editTags,
                  folderId: editFolderId,
                  isFavorite: editFavorite,
                  onTagsChange: setEditTags,
                  onFolderChange: setEditFolderId,
                  onFavoriteChange: setEditFavorite
                })}
                <div className="flex gap-2">
                  <button
                    className="rounded-lg bg-accent-primary text-white px-4 py-2 text-sm"
                    onClick={() => void handleSaveEdit()}
                    disabled={!editTitle.trim()}
                  >
                    Save
                  </button>
                  <button className="rounded-lg border border-border-subtle px-4 py-2 text-sm" onClick={() => clearEditState()}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-sm">
                <div>
                  <span className="text-text-muted">Type:</span> {friendlyTypeLabel(selected.type)}
                </div>
                <div>
                  <span className="text-text-muted">Folder:</span> {folderNameById(selected.folderId)}
                </div>
                <div>
                  <span className="text-text-muted">Tags:</span>{' '}
                  {selected.tags.length > 0 ? (
                    <span className="inline-flex flex-wrap gap-1 align-middle">
                      {selected.tags.map((tag) => (
                        <span key={tag} className="rounded-full bg-surface-elevated border border-border-subtle px-2 py-0.5 text-xs">
                          {tag}
                        </span>
                      ))}
                    </span>
                  ) : (
                    <span className="text-text-muted">No tags</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-text-muted">Favorite:</span>
                  <button
                    className="inline-flex items-center gap-1 rounded-lg border border-border-subtle px-2 py-1 text-xs"
                    onClick={() => void handleToggleFavorite(selected.id, !selected.isFavorite)}
                    aria-label={selected.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                  >
                    <Star size={14} className={selected.isFavorite ? 'fill-current text-status-warn' : ''} />
                    {selected.isFavorite ? 'Favorited' : 'Add favorite'}
                  </button>
                </div>
                <div className="space-y-2">
                  <div className="text-text-muted">Sensitive fields (masked by default)</div>
                  {selectedSensitiveFields.map((fieldKey) => {
                    const key = `${selected.id}:${fieldKey}`
                    const value = revealed[key]
                    const isRevealed = value !== undefined
                    return (
                      <div key={fieldKey} className="rounded-lg border border-border-subtle bg-surface-elevated p-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs">{fieldKey}</span>
                          <div className="flex gap-2">
                            <button
                              className="text-xs inline-flex items-center gap-1"
                              onClick={() =>
                                isRevealed
                                  ? setRevealed((p) => {
                                      const n = { ...p }
                                      delete n[key]
                                      return n
                                    })
                                  : void doReveal(selected.id, fieldKey)
                              }
                            >
                              {isRevealed ? <EyeOff size={14} /> : <Eye size={14} />} {isRevealed ? 'Hide' : 'Reveal'}
                            </button>
                            <button className="text-xs inline-flex items-center gap-1" onClick={() => void doCopy(selected.id, fieldKey)}>
                              <Copy size={14} /> Copy
                            </button>
                          </div>
                        </div>
                        <div className="mt-1 font-mono text-xs break-all">{isRevealed ? value : '••••••••'}</div>
                      </div>
                    )
                  })}
                </div>
                <div>
                  <div className="text-text-muted mb-1">Safe metadata (non-sensitive)</div>
                  <pre className="rounded-lg bg-surface-elevated border border-border-subtle p-3 text-xs overflow-auto">
                    {JSON.stringify(selected.safeMetadata, null, 2)}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </div>
      )}


    </div>
  )
}
