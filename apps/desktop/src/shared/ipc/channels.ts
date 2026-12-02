export const IPC_CHANNELS = {
  app: {
    version: 'app:version'
  },
  auth: {
    status: 'auth:status',
    setup: 'auth:setup',
    unlock: 'auth:unlock',
    lock: 'auth:lock',
    reauth: 'auth:reauth',
    reauthStatus: 'auth:reauthStatus',
    changeMasterPassword: 'auth:changeMasterPassword',
    recoveryStatus: 'auth:recoveryStatus',
    recoveryGenerate: 'auth:recoveryGenerate',
    recoveryUse: 'auth:recoveryUse',
    resetVault: 'auth:resetVault',
    biometricStatus: 'auth:biometricStatus',
    biometricEnroll: 'auth:biometricEnroll',
    biometricDisable: 'auth:biometricDisable',
    unlockBiometric: 'auth:unlockBiometric',
    reauthBiometric: 'auth:reauthBiometric'
  },
  vault: {
    list: 'vault:list',
    get: 'vault:get',
    create: 'vault:create',
    update: 'vault:update',
    delete: 'vault:delete',
    revealField: 'vault:revealField',
    copyField: 'vault:copyField',
    getForEdit: 'vault:getForEdit',
    setFavorite: 'vault:setFavorite',
    setFolder: 'vault:setFolder',
    duplicate: 'vault:duplicate'
  },
  folder: {
    list: 'folder:list',
    create: 'folder:create',
    update: 'folder:update',
    delete: 'folder:delete',
    setFavorite: 'folder:setFavorite'
  },
  task: {
    list: 'task:list',
    get: 'task:get',
    create: 'task:create',
    update: 'task:update',
    delete: 'task:delete',
    projections: 'task:projections'
  },
  income: {
    list: 'income:list',
    get: 'income:get',
    create: 'income:create',
    update: 'income:update',
    delete: 'income:delete',
    aggregations: 'income:aggregations'
  },
  calendar: {
    list: 'calendar:list'
  },
  search: {
    query: 'search:query'
  },
  generator: {
    generate: 'generator:generate',
    copy: 'generator:copy'
  },
  backup: {
    export: 'backup:export'
  },
  csv: {
    template: 'csv:template',
    exportPlaintext: 'csv:exportPlaintext',
    importPreview: 'csv:importPreview',
    importCommit: 'csv:importCommit'
  },
  activity: {
    list: 'activity:list',
    export: 'activity:export',
    clear: 'activity:clear'
  },
  icons: {
    getForVaultItem: 'icons:getForVaultItem',
    clearCache: 'icons:clearCache'
  },
  profile: {
    get: 'profile:get',
    updateDisplayName: 'profile:updateDisplayName',
    setAvatar: 'profile:setAvatar',
    clearAvatar: 'profile:clearAvatar',
    getAvatar: 'profile:getAvatar'
  },
  settings: {
    get: 'settings:get',
    getMany: 'settings:getMany',
    set: 'settings:set',
    list: 'settings:list'
  }
} as const
