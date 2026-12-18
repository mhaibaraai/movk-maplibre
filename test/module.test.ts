import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Nuxt } from '@nuxt/schema'
import module from '../src/module'

vi.mock('@nuxt/kit', () => ({
  addComponentsDir: vi.fn(),
  addImportsDir: vi.fn(),
  addPlugin: vi.fn(),
  addPluginTemplate: vi.fn(),
  extendViteConfig: vi.fn(),
  createResolver: () => ({ resolve: (p: string) => p }),
  defineNuxtModule: (definition: { defaults?: Record<string, unknown>, setup: (options: Record<string, unknown>, nuxt: Nuxt) => void }) =>
    (options: Record<string, unknown>, nuxt: Nuxt) => definition.setup({ ...definition.defaults, ...options }, nuxt)
}))

function createMockNuxt(publicConfig: Record<string, unknown> = {}): Nuxt {
  return {
    options: {
      alias: {},
      css: [],
      rootDir: process.cwd(),
      runtimeConfig: {
        public: publicConfig
      }
    }
  } as unknown as Nuxt
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

describe('nuxt module runtimeConfig.public.maplibre.tk', () => {
  it('defaults tk to empty string so Nitro preserves the key for runtime env overrides', () => {
    vi.stubEnv('NUXT_PUBLIC_MAPLIBRE_TK', '')
    delete process.env.NUXT_PUBLIC_MAPLIBRE_TK

    const nuxt = createMockNuxt()
    module({}, nuxt)

    const serialized = JSON.parse(JSON.stringify(nuxt.options.runtimeConfig.public))
    expect(serialized.maplibre).toHaveProperty('tk', '')
  })

  it('uses options.tk when provided', () => {
    vi.stubEnv('NUXT_PUBLIC_MAPLIBRE_TK', 'env-tk')

    const nuxt = createMockNuxt()
    module({ tk: 'option-tk' }, nuxt)

    expect((nuxt.options.runtimeConfig.public.maplibre as Record<string, unknown>).tk).toBe('option-tk')
  })

  it('falls back to NUXT_PUBLIC_MAPLIBRE_TK env when options.tk is omitted', () => {
    vi.stubEnv('NUXT_PUBLIC_MAPLIBRE_TK', 'env-tk')

    const nuxt = createMockNuxt()
    module({}, nuxt)

    expect((nuxt.options.runtimeConfig.public.maplibre as Record<string, unknown>).tk).toBe('env-tk')
  })

  it('preserves user-defined runtimeConfig.public.maplibre.tk', () => {
    const nuxt = createMockNuxt({ maplibre: { tk: 'runtime-tk' } })
    module({ tk: 'option-tk' }, nuxt)

    expect((nuxt.options.runtimeConfig.public.maplibre as Record<string, unknown>).tk).toBe('runtime-tk')
  })
})
