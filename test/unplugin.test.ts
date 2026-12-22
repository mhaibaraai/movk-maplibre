// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'

async function loadUnpluginWithMocks(options: {
  runtimeDir: string
  componentFiles: string[]
  composableFiles: string[]
}) {
  vi.resetModules()
  vi.doMock('node:url', async () => {
    const actual = await vi.importActual<typeof import('node:url')>('node:url')
    return {
      ...actual,
      fileURLToPath: () => options.runtimeDir
    }
  })
  vi.doMock('node:fs', async () => {
    const actual = await vi.importActual<typeof import('node:fs')>('node:fs')
    return {
      ...actual,
      readdirSync: (dir: string) => {
        const normalized = String(dir).replace(/\\/g, '/')
        if (normalized.endsWith('/components')) return options.componentFiles
        if (normalized.endsWith('/composables')) return options.composableFiles
        return []
      }
    }
  })
  return await import('../src/unplugin')
}

afterEach(() => {
  vi.doUnmock('node:fs')
  vi.doUnmock('node:url')
  vi.resetModules()
})

describe('unplugin Windows path normalization & dist composables', () => {
  it('normalizes Windows backslash paths to POSIX slashes in component resolver', async () => {
    const { maplibreComponentResolver } = await loadUnpluginWithMocks({
      runtimeDir: 'C:\\Users\\dev\\repo\\node_modules\\@movk\\maplibre\\dist\\runtime',
      componentFiles: [
        'Map.vue',
        'controls\\NavigationControl.vue',
        'buffers\\BufferCircle.vue'
      ],
      composableFiles: []
    })

    const resolver = maplibreComponentResolver()

    expect(resolver.resolve('MaplibreMap')).toEqual({
      name: 'default',
      from: 'C:/Users/dev/repo/node_modules/@movk/maplibre/dist/runtime/components/Map.vue'
    })
    expect(resolver.resolve('MaplibreNavigationControl')).toEqual({
      name: 'default',
      from: 'C:/Users/dev/repo/node_modules/@movk/maplibre/dist/runtime/components/controls/NavigationControl.vue'
    })
    expect(resolver.resolve('MaplibreBufferCircle')).toEqual({
      name: 'default',
      from: 'C:/Users/dev/repo/node_modules/@movk/maplibre/dist/runtime/components/buffers/BufferCircle.vue'
    })
  })

  it('supports custom prefix with Windows paths', async () => {
    const { maplibreComponentResolver } = await loadUnpluginWithMocks({
      runtimeDir: 'D:\\work\\node_modules\\@movk\\maplibre\\dist\\runtime',
      componentFiles: ['extensions\\TiandituLayer.vue'],
      composableFiles: []
    })

    const resolver = maplibreComponentResolver({ prefix: 'Mb' })

    expect(resolver.resolve('MbTiandituLayer')).toEqual({
      name: 'default',
      from: 'D:/work/node_modules/@movk/maplibre/dist/runtime/components/extensions/TiandituLayer.vue'
    })
    expect(resolver.resolve('MaplibreTiandituLayer')).toBeUndefined()
  })

  it('normalizes Windows paths and skips .d.ts files in published dist composables', async () => {
    const { maplibreAutoImports } = await loadUnpluginWithMocks({
      runtimeDir: 'C:\\Users\\dev\\repo\\node_modules\\@movk\\maplibre\\dist\\runtime',
      componentFiles: [],
      composableFiles: [
        'useMap.js',
        'useMap.d.ts',
        'defineMaplibreControl.js',
        'defineMaplibreControl.d.ts',
        'useMeasure.mjs',
        'useMeasure.d.mts'
      ]
    })

    expect(maplibreAutoImports()).toEqual([
      {
        from: 'C:/Users/dev/repo/node_modules/@movk/maplibre/dist/runtime/composables/defineMaplibreControl',
        imports: ['defineMaplibreControl']
      },
      {
        from: 'C:/Users/dev/repo/node_modules/@movk/maplibre/dist/runtime/composables/useMap',
        imports: ['useMap']
      },
      {
        from: 'C:/Users/dev/repo/node_modules/@movk/maplibre/dist/runtime/composables/useMeasure',
        imports: ['useMeasure']
      }
    ])
  })

  it('supports .ts composables in dev stub mode and deduplicates mixed extensions', async () => {
    const { maplibreAutoImports } = await loadUnpluginWithMocks({
      runtimeDir: 'C:\\repo\\src\\runtime',
      componentFiles: [],
      composableFiles: ['useMap.ts', 'useMap.d.ts', 'useLayerTree.ts', 'README.md']
    })

    expect(maplibreAutoImports()).toEqual([
      {
        from: 'C:/repo/src/runtime/composables/useLayerTree',
        imports: ['useLayerTree']
      },
      {
        from: 'C:/repo/src/runtime/composables/useMap',
        imports: ['useMap']
      }
    ])
  })
})

describe('unplugin real runtime directory smoke test', () => {
  it('resolves real components and composables with POSIX paths and no declaration artifacts', async () => {
    const { maplibreAutoImports, maplibreComponentResolver } = await import('../src/unplugin')

    const resolver = maplibreComponentResolver()
    const mapComponent = resolver.resolve('MaplibreMap')
    const navComponent = resolver.resolve('MaplibreNavigationControl')

    expect(mapComponent?.from).toMatch(/\/runtime\/components\/Map\.vue$/)
    expect(mapComponent?.from).not.toContain('\\')
    expect(navComponent?.from).toMatch(/\/runtime\/components\/controls\/NavigationControl\.vue$/)
    expect(navComponent?.from).not.toContain('\\')

    const imports = maplibreAutoImports()
    expect(imports.length).toBeGreaterThan(0)
    expect(imports.some(item => item.imports.includes('useMap'))).toBe(true)
    for (const item of imports) {
      expect(item.from).not.toContain('\\')
      expect(item.from).not.toMatch(/\.d$/)
      for (const name of item.imports) {
        expect(name).not.toContain('.')
      }
    }
  })
})
