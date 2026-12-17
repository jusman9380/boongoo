import { app, safeStorage } from 'electron'
import { readFileSync, writeFileSync, existsSync } from 'fs'
import { join } from 'path'
import type { ProviderId } from '@shared/types'

// API keys are encrypted with the OS keychain (safeStorage) and never sent to the renderer.
type KeyFile = Partial<Record<ProviderId, string>> // base64 of encrypted bytes

function file(): string {
  return join(app.getPath('userData'), 'keys.json')
}

function readAll(): KeyFile {
  if (!existsSync(file())) return {}
  try {
    return JSON.parse(readFileSync(file(), 'utf8')) as KeyFile
  } catch {
    return {}
  }
}

export function setKey(provider: ProviderId, key: string): void {
  const all = readAll()
  if (!key) {
    delete all[provider]
  } else {
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('이 PC에서는 OS 키체인 암호화를 사용할 수 없어 키를 저장할 수 없습니다.')
    }
    all[provider] = safeStorage.encryptString(key).toString('base64')
  }
  writeFileSync(file(), JSON.stringify(all), { encoding: 'utf8', mode: 0o600 })
}

export function getKey(provider: ProviderId): string | null {
  const enc = readAll()[provider]
  if (!enc) return null
  try {
    return safeStorage.decryptString(Buffer.from(enc, 'base64'))
  } catch {
    return null
  }
}

export function hasKey(provider: ProviderId): boolean {
  return Boolean(readAll()[provider])
}
