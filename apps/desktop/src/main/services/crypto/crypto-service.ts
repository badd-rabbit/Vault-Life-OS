import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto'
import { argon2id } from '@noble/hashes/argon2.js'
import { utf8ToBytes } from '@noble/hashes/utils.js'

export type KdfType = 'argon2id'

export interface Argon2idParams {
  m: number
  t: number
  p: number
  dkLen: number
}

export interface KdfParams {
  type: KdfType
  saltB64: string
  argon2id: Argon2idParams
}

export interface WrappedKey {
  nonceB64: string
  ciphertextB64: string
  tagB64: string
}

export const DEFAULT_ARGON2ID_PARAMS: Argon2idParams = {
  m: 64 * 1024,
  t: 3,
  p: 1,
  dkLen: 32
}

export class CryptoService {
  deriveKek(masterPassword: string, params: KdfParams): Buffer {
    if (params.type !== 'argon2id') throw new Error(`Unsupported KDF: ${params.type}`)
    const salt = Buffer.from(params.saltB64, 'base64')
    const key = argon2id(utf8ToBytes(masterPassword), salt, {
      m: params.argon2id.m,
      t: params.argon2id.t,
      p: params.argon2id.p,
      dkLen: params.argon2id.dkLen
    })
    return Buffer.from(key)
  }

  generateKdfParams(overrides?: Partial<Argon2idParams>): KdfParams {
    return {
      type: 'argon2id',
      saltB64: randomBytes(16).toString('base64'),
      argon2id: { ...DEFAULT_ARGON2ID_PARAMS, ...overrides }
    }
  }

  generateVek(): Buffer {
    return randomBytes(32)
  }

  wrapKey(plainKey: Buffer, kek: Buffer): WrappedKey {
    const nonce = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', kek, nonce)
    const ciphertext = Buffer.concat([cipher.update(plainKey), cipher.final()])
    const tag = cipher.getAuthTag()
    return {
      nonceB64: nonce.toString('base64'),
      ciphertextB64: ciphertext.toString('base64'),
      tagB64: tag.toString('base64')
    }
  }

  unwrapKey(wrapped: WrappedKey, kek: Buffer): Buffer {
    const nonce = Buffer.from(wrapped.nonceB64, 'base64')
    const ciphertext = Buffer.from(wrapped.ciphertextB64, 'base64')
    const tag = Buffer.from(wrapped.tagB64, 'base64')
    const decipher = createDecipheriv('aes-256-gcm', kek, nonce)
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(ciphertext), decipher.final()])
  }

  encryptString(plaintext: string, key: Buffer): WrappedKey {
    return this.wrapKey(Buffer.from(plaintext, 'utf8'), key)
  }

  decryptString(wrapped: WrappedKey, key: Buffer): string {
    return this.unwrapKey(wrapped, key).toString('utf8')
  }
}
