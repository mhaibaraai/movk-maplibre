import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { basename, join, normalize } from 'pathe'
import { createUnplugin } from 'unplugin'
import type { UnpluginOptions } from 'unplugin'
import Components from 'unplugin-vue-components'
import AutoImport from 'unplugin-auto-import'

export interface MaplibreResolverOptions {
  /**
   * 组件前缀
   * @defaultValue 'Maplibre'
   */
  prefix?: string
}

export interface MaplibreUnpluginOptions extends MaplibreResolverOptions {
  /** 是否生成 components.d.ts / auto-imports.d.ts，默认 true */
  dts?: boolean
}

const COMPOSABLE_EXT_RE = /\.[cm]?[jt]s$/i
const DECLARATION_EXT_RE = /\.d\.[cm]?ts$/i

// runtime 目录：dev 经 jiti 解析到 src/runtime，发布时为 dist/runtime；
// 经 pathe 归一化为 POSIX 路径，避免 Windows 反斜杠注入 JS import 字符串时触发 \n/\r/\u 等转义破坏路径
const runtimeDir = normalize(fileURLToPath(new URL('./runtime', import.meta.url)))

// 递归收集 runtime/components 下 .vue：裸文件名(全局唯一) → POSIX 绝对路径
function componentMap(): Map<string, string> {
  const dir = join(runtimeDir, 'components')
  const map = new Map<string, string>()
  for (const file of readdirSync(dir, { recursive: true }) as string[]) {
    if (!file.endsWith('.vue')) continue
    map.set(basename(file, '.vue'), join(dir, file))
  }
  return map
}

/** Maplibre* 组件解析器，注入既有 unplugin-vue-components 实例（如 @nuxt/ui 的单实例）复用 */
export function maplibreComponentResolver(options: MaplibreResolverOptions = {}) {
  const prefix = options.prefix ?? 'Maplibre'
  const map = componentMap()
  return {
    type: 'component' as const,
    resolve: (name: string) => {
      if (!name.startsWith(prefix)) return
      const from = map.get(name.slice(prefix.length))
      return from ? { name: 'default', from } : undefined
    }
  }
}

/** 本库 composables 的自动导入项，注入既有 unplugin-auto-import 实例复用 */
export function maplibreAutoImports() {
  const cdir = join(runtimeDir, 'composables')
  const names = new Set<string>()
  for (const file of readdirSync(cdir) as string[]) {
    if (DECLARATION_EXT_RE.test(file) || !COMPOSABLE_EXT_RE.test(file)) continue
    names.add(file.replace(COMPOSABLE_EXT_RE, ''))
  }
  return [...names]
    .sort()
    .map(name => ({ from: join(cdir, name), imports: [name] }))
}

export const MaplibreUnplugin = createUnplugin<MaplibreUnpluginOptions | undefined>((options = {}, meta) => {
  const dts = options.dts ?? true

  // unplugin-vue-components 与 unplugin-auto-import 内部依赖不同大版本的 unplugin，
  // meta 类型互不兼容；用各自 raw 的形参类型做局部适配（运行时结构一致）
  const components = Components.raw({
    dts,
    resolvers: [maplibreComponentResolver(options)]
  }, meta as Parameters<typeof Components.raw>[1])

  const autoImport = AutoImport.raw({
    dts,
    imports: maplibreAutoImports()
  }, meta as Parameters<typeof AutoImport.raw>[1])

  return [components, autoImport].flat() as UnpluginOptions[]
})
