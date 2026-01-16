/**
 * 多文件 Vue 项目编译器 - 后端 GraalVM 完整版
 * * 设计原则：
 * 1. 纯粹编译：仅负责将 .vue/.js 编译为浏览器可执行的 ESM 代码，不注入运行时依赖。
 * 2. 路径标准化：将相对路径 import 重写为项目根目录绝对路径 (如 src/...)，以便前端通过 ImportMap 映射。
 * 3. CSS 作用域隔离：完整实现 Scoped CSS，自动注入 scopeId 到 CSS 选择器、HTML 模板和组件对象中。
 * 4. 引用式入口：生成的 entry code 使用 export/import 引用，将加载控制权完全交给浏览器的 ImportMap。
 */

// 引入依赖
import { compileScript, compileStyle, compileTemplate, parse } from '@vue/compiler-sfc'
import { minify_sync } from 'terser'
import { parse as parseImports } from 'es-module-lexer'
import MagicString from 'magic-string'

// ==========================================
// 1. 基础工具函数
// ==========================================

/**
 * 简单的字符串哈希函数 (djb2算法)
 */
function hash(str) {
    let hash = 5381
    let i = str.length
    while (i) {
        hash = (hash * 33) ^ str.charCodeAt(--i)
    }
    return (hash >>> 0).toString(36)
}

/**
 * 构建虚拟文件系统 (VFS)
 */
function buildVirtualFileSystem(nodes, logger) {
    const vfs = {}
    for (const node of nodes) {
        // 过滤无效文件
        if (node.type === 'FILE' && node.fileContent != null) {
            // 统一路径分隔符
            const normalizedPath = node.path.replace(/\\/g, '/')
            vfs[normalizedPath] = {
                content: node.fileContent,
                fileType: node.fileType,
                isEntry: node.isEntry || false
            }
        }
    }
    logger.log('[Compiler] VFS built, files:', Object.keys(vfs).length)
    return vfs
}

/**
 * 获取入口文件路径
 * 优先查找 main.js（必须有副作用的入口文件）
 */
function getEntryPath(vfs, logger) {
    // 1. 优先查找 main.js（唯一正确的入口）
    const mainJsCandidates = ['src/main.js', 'main.js', './main.js']
    for (const path of mainJsCandidates) {
        if (vfs[path]) return path
    }

    // 2. 查找显式标记为 isEntry 的文件
    for (const [path, file] of Object.entries(vfs)) {
        if (file.isEntry && path.endsWith('.js')) return path
    }

    // 3. 如果找不到 main.js，抛出明确错误
    throw new Error('No main.js found. A main.js entry file with createApp().mount() is required.')
}


/**
 * 解析绝对路径
 * @param {string} from - 当前文件所在目录 (或文件路径)
 * @param {string} to - 相对路径
 */
function resolvePath(from, to) {
    // 如果 from 是文件路径，取其目录
    const fromParts = from.split('/').slice(0, -1)
    const toParts = to.split('/')

    for (const part of toParts) {
        if (part === '..') {
            fromParts.pop()
        } else if (part !== '.') {
            fromParts.push(part)
        }
    }
    return fromParts.join('/')
}

/**
 * 在 VFS 中查找文件 (自动补全后缀)
 */
function findFile(path, vfs) {
    if (vfs[path]) return path
    // 尝试补全后缀
    const extensions = ['.js', '.vue', '/index.js', '/index.vue']
    for (const ext of extensions) {
        if (vfs[path + ext]) return path + ext
    }
    return null
}

/**
 * 提取代码中的所有 import 语句
 * 返回 import 语句的完整字符串数组
 */
function extractImports(code) {
    const imports = []
    const [importSpecifiers] = parseImports(code)
    
    for (const imp of importSpecifiers) {
        imports.push(code.slice(imp.ss, imp.se))
    }
    
    return imports
}

/**
 * 合并和去重 import 语句
 * 将多个 import 语句合并，相同模块的 import 会合并到一个语句中
 * 
 * 例如：
 *   import { a } from 'vue'
 *   import { b } from 'vue'
 * 合并为：
 *   import { a, b } from 'vue'
 */
function deduplicateImports(code) {
    const imports = extractImports(code)
    if (imports.length === 0) return code
    
    const importMap = new Map()
    
    for (const imp of imports) {
        const match = imp.match(/import\s+(.*?)\s+from\s+['"]([^'"]+)['"]/)
        if (match) {
            const [, specifiers, module] = match
            if (!importMap.has(module)) {
                importMap.set(module, { defaultImport: null, namedImports: [] })
            }
            
            const moduleData = importMap.get(module)
            
            if (specifiers.startsWith('{') && specifiers.endsWith('}')) {
                const namedImport = specifiers.slice(1, -1).trim()
                if (namedImport) {
                    moduleData.namedImports.push(namedImport)
                }
            } else {
                moduleData.defaultImport = specifiers
            }
        }
    }
    
    const newImports = []
    for (const [module, data] of importMap.entries()) {
        const parts = []
        if (data.defaultImport) {
            parts.push(data.defaultImport)
        }
        if (data.namedImports.length > 0) {
            parts.push(`{ ${data.namedImports.join(', ')} }`)
        }
        newImports.push(`import ${parts.join(', ')} from '${module}'`)
    }
    
    let result = code
    const importRegex = /import\s+.*?from\s+['"][^'"]+['"]/g
    result = result.replace(importRegex, '')
    
    const firstNonImportLine = result.split('\n').find(line => 
        line.trim() !== '' && !line.trim().startsWith('//') && !line.trim().startsWith('*')
    )
    
    if (firstNonImportLine) {
        const index = result.indexOf(firstNonImportLine)
        result = result.slice(0, index) + newImports.join('\n') + '\n\n' + result.slice(index)
    } else {
        result = newImports.join('\n') + '\n\n' + result
    }
    
    return result
}

/**
 * 解析代码中的所有 import 语句
 * 使用 es-module-lexer 进行准确的词法分析
 * 支持：import ... from 'x', import type { X } from 'x'
 */
function parseAllImports(code) {
    const imports = []
    const [importSpecifiers] = parseImports(code)
    
    for (const imp of importSpecifiers) {
        const module = code.slice(imp.s, imp.e)
        const isRelative = module.startsWith('./') || module.startsWith('../')
        const isType = imp.d === 1
        
        imports.push({
            module: module,
            start: imp.ss,
            end: imp.se,
            moduleStart: imp.s,
            moduleEnd: imp.e,
            isRelative: isRelative,
            isDynamic: false,
            isType: isType
        })
    }
    
    return imports
}

/**
 * 解析代码中的所有 re-export 语句
 * 使用 es-module-lexer 的 exports 信息
 * 支持：export * from './a', export { foo } from './b'
 */
function parseReExports(code) {
    const reExports = []
    const [, exportSpecifiers] = parseImports(code)
    
    for (const exp of exportSpecifiers) {
        const module = code.slice(exp.s, exp.e)
        const isRelative = module.startsWith('./') || module.startsWith('../')
        
        reExports.push({
            module: module,
            start: exp.ss,
            end: exp.se,
            moduleStart: exp.s,
            moduleEnd: exp.e,
            isRelative: isRelative,
            isExport: true
        })
    }
    
    return reExports
}

/**
 * 解析代码中的所有动态导入 import()
 * 
 * ⚠️ 限制说明：
 * - 仅支持字符串字面量：import('./module.js')
 * - 不支持模板字符串：import(`./${name}.js`)
 * - 不支持变量：import(modulePath)
 * - 不支持注释中的 import()（会被误识别）
 * 
 * 如果需要更强大的动态 import 支持，建议使用 AST 解析器（如 acorn 或 babel）
 */
function parseDynamicImports(code) {
    const imports = []
    const dynamicImportRegex = /import\s*\(\s*['"]([^'"]+)['"]\s*\)/g
    let match
    
    while ((match = dynamicImportRegex.exec(code)) !== null) {
        const module = match[1]
        const isRelative = module.startsWith('./') || module.startsWith('../')
        
        imports.push({
            module: module,
            start: match.index,
            end: match.index + match[0].length,
            moduleStart: match.index + match[0].indexOf(module),
            moduleEnd: match.index + match[0].indexOf(module) + module.length,
            isRelative: isRelative,
            isDynamic: true
        })
    }
    
    return imports
}

/**
 * [关键] 重写相对路径 Import
 * 将 import X from './Comp.vue' 重写为 import X from 'src/Comp.vue'
 * 将 import('./Comp.vue') 重写为 import('src/Comp.vue')
 * 将 export * from './a' 重写为 export * from 'src/a'
 * 使用 es-module-lexer + magic-string 进行准确的词法分析和替换
 */
function rewriteRelativeImports(code, modulePath, vfs, logger) {
    const staticImports = parseAllImports(code)
    const dynamicImports = parseDynamicImports(code)
    const reExports = parseReExports(code)
    const allImports = [...staticImports, ...dynamicImports, ...reExports]
    const s = new MagicString(code)

    for (const imp of allImports) {
        if (imp.isRelative) {
            const resolvedPath = resolvePath(modulePath, imp.module)
            const foundPath = findFile(resolvedPath, vfs)

            if (foundPath) {
                s.overwrite(imp.moduleStart, imp.moduleEnd, foundPath)
            }
        }
    }
    
    return s.toString()
}

// ==========================================
// 3. 依赖图与排序
// ==========================================

function buildDependencyGraph(vfs) {
    const graph = {}
    for (const [path, file] of Object.entries(vfs)) {
        const dependencies = []
        let code = ''

        if (file.fileType.toUpperCase() === 'VUE') {
            const match = file.content.match(/<script[^>]*>([\s\S]*?)<\/script>/)
            if (match) code = match[1]
        } else if (file.fileType.toUpperCase() === 'JS') {
            code = file.content
        }

        if (code) {
            const imports = parseAllImports(code)
            const reExports = parseReExports(code)
            const allImports = [...imports, ...reExports]
            
            for (const imp of allImports) {
                if (imp.isRelative) {
                    const resolved = resolvePath(path, imp.module)
                    const found = findFile(resolved, vfs)
                    if (found) dependencies.push(found)
                }
            }
        }
        graph[path] = dependencies
    }
    return graph
}

function topologicalSort(graph) {
    const visited = new Set()
    const tempVisited = new Set()
    const result = []

    function visit(node) {
        if (tempVisited.has(node)) throw new Error(`Circular dependency detected: ${node}`)
        if (visited.has(node)) return

        tempVisited.add(node)
        if (graph[node]) {
            for (const dep of graph[node]) visit(dep)
        }
        tempVisited.delete(node)
        visited.add(node)
        result.push(node)
    }

    for (const node of Object.keys(graph)) {
        visit(node)
    }
    return result
}

// ==========================================
// 4. 核心编译逻辑 (Vue SFC)
// ==========================================

/**
 * 编译单个 Vue 文件 (修复：支持 Options API 的模板编译)
 */
function compileVueFile(content, filename, options = {}) {
    try {
        // 1. 解析 SFC
        const { descriptor, errors } = parse(content, { filename })
        if (errors.length > 0) throw new Error(errors[0].message)

        // 2. 注入默认 Script (防止无 script 组件报错)
        if (!descriptor.script && !descriptor.scriptSetup) {
            descriptor.script = {
                type: 'script', content: 'export default {}', lang: 'js',
                loc: { source: '', start: { line: 1, column: 1, offset: 0 }, end: { line: 1, column: 1, offset: 0 } }
            }
        }

        // 3. 准备 Scope ID
        const shortId = hash(filename)
        const scopeId = `data-v-${shortId}`
        const hasScoped = descriptor.styles.some(s => s.scoped)

        // 4. 编译 Script
        // 注意：inlineTemplate 对 Options API 无效，只对 <script setup> 有效
        const scriptResult = compileScript(descriptor, {
            id: shortId,
            isProd: options.isProd || false,
            inlineTemplate: true, 
            templateOptions: {
                compilerOptions: {
                    scopeId: hasScoped ? scopeId : undefined,
                    bindingMetadata: descriptor.scriptSetup?.bindings
                }
            }
        })

        let esmCode = scriptResult.content || scriptResult.code || ''

        // ============================================================
        // [核心修复] 手动编译 Template (针对 Options API)
        // 如果不是 <script setup> 且存在 template，我们需要手动编译它并附加上去
        // ============================================================
        if (descriptor.template && !descriptor.scriptSetup) {
            const templateResult = compileTemplate({
                source: descriptor.template.content,
                filename: filename,
                id: shortId,
                scoped: hasScoped,
                compilerOptions: {
                    scopeId: hasScoped ? scopeId : undefined,
                    // 保持与 script 中的变量绑定一致 (虽然 Options API 很少用到这个优化)
                    bindingMetadata: descriptor.scriptSetup?.bindings
                }
            })

            // templateResult.code 通常包含 "export function render(...) {...}"
            // 我们需要把 import 语句和 render 函数拼接到 esmCode 后面
            
            // ⚠️ 重要：避免 import 冲突
            // 虽然 90% 场景下现代浏览器允许重复 import，但这不是规范保证
            // 极端情况下可能导致 tree-shaking 行为不可控
            // 因此我们在拼接后进行 import 去重
            
            // 技巧：compileTemplate 默认生成 export function render
            // 我们将其替换为 function render，然后在最后挂载到组件上
            const templateCode = templateResult.code.replace('export function render', 'function render')
            
            esmCode += `\n${templateCode}`
            
            // 进行 import 去重，确保相同模块的 import 合并到一个语句中
            esmCode = deduplicateImports(esmCode)
            
            // 标记我们需要挂载 render 函数
            // (这一步会在下面 "注入 __scopeId" 的逻辑中一并处理)
        }

        // 5. 注入组件元数据 (__scopeId 和 render)
        // 我们统一将 "export default" 替换为临时变量，然后挂载属性，最后导出
        if (esmCode.includes('export default')) {
            esmCode = esmCode.replace('export default', 'const _sfc_main =')
            
            // 挂载 ScopeId
            if (hasScoped) {
                esmCode += `\n_sfc_main.__scopeId = "${scopeId}";`
            }
            
            // 挂载 Render 函数 (如果是 Options API 且有模板)
            if (descriptor.template && !descriptor.scriptSetup) {
                esmCode += `\n_sfc_main.render = render;`
            }
            
            esmCode += `\nexport default _sfc_main;`
        }

        // 6. 编译 Style
        const styleResults = (descriptor.styles || []).map(style => {
            const compiled = compileStyle({
                source: style.content || '',
                filename,
                id: scopeId,
                scoped: style.scoped,
                preprocessLang: style.lang
            })
            
            if (compiled.errors && compiled.errors.length) {
                throw new Error(compiled.errors[0].message)
            }
            return compiled.code
        })

        return { success: true, esmCode, css: styleResults.join('\n'), scopeId }
    } catch (error) {
        return { success: false, errors: [{ message: error.message }] }
    }
}

/**
 * 代码混淆 (Terser Sync)
 */
function obfuscateCode(code, options = {}) {
    try {
        const result = minify_sync(code, {
            module: true,
            sourceMap: false,
            compress: { dead_code: true, drop_console: false },
            mangle: { keep_classnames: true }
        })
        if (result.error) throw result.error
        return result.code
    } catch (e) {
        // 混淆失败则返回源代码，保证程序可用
        return code
    }
}

/**
 * 生成入口代码
 * 永远生成副作用代码，确保 Vue 的 createApp().mount() 被执行
 */
function generateEntryCode(entryPath) {
    return `
// Entry: ${entryPath}
import '${entryPath}'
`
}

// ==========================================
// 5. 主入口函数
// ==========================================

/**
 * 编译多文件项目
 * @param {Array} nodes - 文件节点列表
 * @param {Object} options - 配置项 { logger, obfuscate: boolean }
 */
function compileMultiFileProject(nodes, options = {}) {
    const logger = options.logger || {
        log: () => { }, error: () => { }, warn: () => { }, info: () => { }
    }
    const obfuscateEnabled = options.obfuscate !== false

    logger.log('[Compiler] Start Compilation')

    try {
        const vfs = buildVirtualFileSystem(nodes, logger)
        const entryPath = getEntryPath(vfs, logger)

        const graph = buildDependencyGraph(vfs)
        const compileOrder = topologicalSort(graph)

        const moduleCodeMap = new Map()
        const styles = {}
        const externalDependencies = new Set()

        for (const path of compileOrder) {
            const file = vfs[path]
            if (!file || !file.fileType) continue

            let result
            if (file.fileType.toUpperCase() === 'VUE') {
                result = compileVueFile(file.content, path, options)
            } else if (file.fileType.toUpperCase() === 'JS') {
                result = { success: true, esmCode: file.content, css: '' }
            } else {
                continue
            }

            if (!result.success) {
                throw new Error(`Compile error in ${path}: ${result.errors[0].message}`)
            }

            if (result.css && file.fileType.toUpperCase() === 'VUE') {
                styles[path] = result.css
            }

            logger.log(`[Compiler] Parsing imports for: ${path}`)
            logger.log(`[Compiler] ESM Code length: ${result.esmCode.length}`)
            
            let imports
            try {
                imports = parseAllImports(result.esmCode)
            } catch (error) {
                logger.error(`[Compiler] Parse error in ${path}:`, error.message)
                logger.error(`[Compiler] First 200 chars of code:`, result.esmCode.substring(0, 200))
                throw new Error(`Parse error in ${path}: ${error.message}`)
            }
            
            imports.forEach(imp => {
                if (!imp.isRelative) externalDependencies.add(imp.module)
            })

            let finalCode = rewriteRelativeImports(result.esmCode, path, vfs, logger)

            if (obfuscateEnabled) {
                finalCode = obfuscateCode(finalCode, options.obfuscateOptions)
            }

            moduleCodeMap.set(path, finalCode)
            logger.log(`[Compiler] Compiled: ${path}`)
        }

        const modules = {}
        for (const [path, code] of moduleCodeMap.entries()) {
            modules[path] = code
        }

        const entryCode = generateEntryCode(entryPath)

        return {
            success: true,
            esmModuleCode: entryCode,
            compiledJs: entryCode,
            modules: modules,
            compiledCss: Object.values(styles).join('\n'),
            styles: styles,
            externalDependencies: Array.from(externalDependencies),
            entryPath: entryPath
        }

    } catch (error) {
        logger.error('[Compiler] Fatal Error:', error)
        return {
            success: false,
            errors: [{ line: 0, column: 0, message: error.message }]
        }
    }
}

export {
    compileMultiFileProject
}