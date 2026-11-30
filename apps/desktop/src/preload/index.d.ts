import type { VaultApi } from './index'

declare global {
  interface Window {
    vaultApi: VaultApi
  }
}
