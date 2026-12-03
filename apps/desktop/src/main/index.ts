import { app, BrowserWindow, ipcMain, safeStorage, session, systemPreferences } from 'electron'
import { join } from 'path'
import { electronApp, optimizer } from '@electron-toolkit/utils'
import { createMainWindow } from './window'
import { registerIpcHandlers } from './ipc'
import { createAppServices } from './services/container'
import type { BiometricDeps } from './services/biometrics/biometrics-service'
import { promptWindowsHello } from './services/biometrics/windows-hello'

function bootstrap(): void {
  app.whenReady().then(() => {
    electronApp.setAppUserModelId('com.vaultlifeos.desktop')

    const isDev = !app.isPackaged
    const csp = isDev
      ? "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ws://localhost:* http://localhost:*; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
      : "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"

    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [csp]
        }
      })
    })

    app.on('browser-window-created', (_, window) => {
      optimizer.watchWindowShortcuts(window)
    })

    const userData = app.getPath('userData')
    const biometricDeps: BiometricDeps = {
      platform: process.platform,
      isEncryptionAvailable: () => {
        try {
          return safeStorage.isEncryptionAvailable()
        } catch {
          return false
        }
      },
      encryptString: (plainText) => safeStorage.encryptString(plainText),
      decryptString: (encrypted) => safeStorage.decryptString(encrypted),
      ...(process.platform === 'darwin'
        ? {
            canPromptTouchID: () => {
              try {
                return systemPreferences.canPromptTouchID()
              } catch {
                return false
              }
            },
            promptTouchID: (reason: string) => systemPreferences.promptTouchID(reason)
          }
        : {}),
      ...(process.platform === 'win32'
        ? {
            promptTouchID: (reason: string) => promptWindowsHello(reason)
          }
        : {})
    }

    const services = createAppServices(
      {
        dbPath: join(userData, 'vault.db'),
        metaPath: join(userData, 'vault.meta.json'),
        biometricKeyPath: join(userData, 'biometric.key.json'),
        profileDir: join(userData, 'profile', 'avatars'),
        iconCacheDir: join(userData, 'icon-cache')
      },
      biometricDeps,
      app.getVersion()
    )

    registerIpcHandlers(ipcMain, services)
    createMainWindow()

    app.on('before-quit', () => {
      services.clipboard.dispose()
    })

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })
}

bootstrap()
