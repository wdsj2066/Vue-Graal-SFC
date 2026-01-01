/**
 * 多文件 Vue 项目编译器 - Browser Build 版本
 * 使用 Vue 编译器的浏览器版本，无需 Node.js 依赖
 */

// 直接引用包名，具体文件由 esbuild 的 alias 决定，保持代码整洁
import { compileScript, compileStyle, parse } from '@vue/compiler-sfc'
import { minify_sync } from 'terser'

// --- 辅助工具：纯 JS 哈希函数 (替代 crypto) ---
function hash(str) {
    let hash = 5381
    let i = str.length
    while (i) {
        hash = (hash * 33) ^ str.charCodeAt(--i)
    }
    return (hash >>> 0).toString(36)
}

function generateScopeId(filename) {
    return 'v-' + hash(filename)
}

/**
 * 从节点列表构建虚拟文件系统
 * @param {Array} nodes - 项目节点列表
 * @param {Object} logger - 日志接口
 * @returns {Object} 虚拟文件系统映射 { path: content }
 */
function buildVirtualFileSystem(nodes, logger) {
    const vfs = {}

    for (const node of nodes) {
        if (node.type === 'FILE' && node.fileContent !== null && node.fileContent !== undefined) {
            const normalizedPath = node.path.replace(/\\/g, '/')
            vfs[normalizedPath] = {
                content: node.fileContent,
                fileType: node.fileType,
                isEntry: node.isEntry || false
            }
        }
    }

    logger.log('[multiFileCompiler] 虚拟文件系统构建完成，文件数量:', Object.keys(vfs).length)
    return vfs
}

/**
 * 获取入口文件路径
 * 优先查找 App.vue，其次查找 main.js，最后查找 isEntry 标记的文件
 * @param {Object} vfs - 虚拟文件系统
 * @param {Object} logger - 日志接口
 * @returns {string} 入口文件路径
 */
function getEntryPath(vfs, logger) {
    // 优先查找 App.vue 或 src/App.vue
    for (const [path, file] of Object.entries(vfs)) {
        if (path === 'App.vue' || path === 'src/App.vue' || path === './App.vue') {
            logger.log('[multiFileCompiler] 找到 App.vue 作为入口:', path)
            return path
        }
    }

    // 其次查找 main.js
    for (const [path, file] of Object.entries(vfs)) {
        if (path === 'main.js' || path === 'src/main.js' || path === './main.js') {
            logger.log('[multiFileCompiler] 找到 main.js 作为入口:', path)
            return path
        }
    }

    // 如果都没有，查找 isEntry 标记的文件
    for (const [path, file] of Object.entries(vfs)) {
        if (file.isEntry) {
            logger.log('[multiFileCompiler] 找到 isEntry 文件作为入口:', path)
            return path
        }
    }

    return null
}

/**
 * 检查路径是否是相对路径
 * @param {string} path - 路径
 * @returns {boolean}
 */
function isRelativePath(path) {
    return path.startsWith('./') || path.startsWith('../')
}

/**
 * 解析相对路径
 * @param {string} from - 基准路径
 * @param {string} to - 目标相对路径
 * @returns {string} 绝对路径
 */
function resolvePath(from, to) {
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
 * 查找文件（支持扩展名自动补全）
 * @param {string} path - 文件路径
 * @param {Object} vfs - 虚拟文件系统
 * @returns {string|null} 找到的完整路径
 */
function findFile(path, vfs) {
    if (vfs[path]) return path
    if (vfs[path + '.js']) return path + '.js'
    if (vfs[path + '.vue']) return path + '.vue'
    if (vfs[path + '/index.js']) return path + '/index.js'
    if (vfs[path + '/index.vue']) return path + '/index.vue'
    return null
}

/**
 * 解析所有 import 语句（包括相对路径和外部依赖）
 * @param {string} code - 代码内容
 * @returns {Array} 所有 import 信息 [{module, start, end, fullMatch, isRelative}]
 */
function parseAllImports(code) {
    const imports = []
    const importRegex = /import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g
    let match

    while ((match = importRegex.exec(code)) !== null) {
        const module = match[2]
        imports.push({
            module,
            start: match.index,
            end: match.index + match[0].length,
            fullMatch: match[0],
            isRelative: isRelativePath(module)
        })
    }

    return imports
}

/**
 * 使用正则表达式解析相对路径的 import
 * @param {string} code - 代码内容
 * @returns {Array} 相对路径的 import 信息 [{module, start, end, fullMatch}]
 */
function parseRelativeImports(code) {
    const allImports = parseAllImports(code)
    return allImports.filter(imp => imp.isRelative)
}



/**
 * 构建依赖图
 * @param {Object} vfs - 虚拟文件系统
 * @returns {Object} 依赖图 { path: [dependencies] }
 */
function buildDependencyGraph(vfs) {
    const graph = {}

    for (const [path, file] of Object.entries(vfs)) {
        const dependencies = []

        let code
        if (file.fileType === 'VUE') {
            const scriptMatch = file.content.match(/<script[^>]*>([\s\S]*?)<\/script>/)
            if (scriptMatch) {
                code = scriptMatch[1]
            }
        } else if (file.fileType === 'JS') {
            code = file.content
        }

        if (code) {
            const relativeImports = parseRelativeImports(code)

            for (const imp of relativeImports) {
                const resolvedPath = resolvePath(path, imp.module)
                const foundPath = findFile(resolvedPath, vfs)
                if (foundPath) {
                    dependencies.push(foundPath)
                }
            }
        }

        graph[path] = dependencies
    }

    return graph
}

/**
 * 拓扑排序，获取编译顺序
 * @param {Object} graph - 依赖图
 * @returns {Array} 编译顺序（从依赖到被依赖）
 */
function topologicalSort(graph) {
    const visited = new Set()
    const tempVisited = new Set()
    const result = []

    function visit(node) {
        if (tempVisited.has(node)) {
            throw new Error(`检测到循环依赖: ${node}`)
        }

        if (visited.has(node)) {
            return
        }

        tempVisited.add(node)

        if (graph[node]) {
            for (const dep of graph[node]) {
                visit(dep)
            }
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

/**
 * 编译单个 Vue 文件
 * @param {string} content - Vue SFC 内容
 * @param {string} filename - 文件名
 * @param {Object} options - 编译选项
 * @returns {Object} 编译结果
 */
function compileVueFile(content, filename, options = {}) {
    try {
        const { descriptor, errors } = parse(content, { filename })

        if (errors.length > 0) {
            return {
                success: false,
                errors: errors.map(e => ({
                    line: e.loc?.start?.line || 0,
                    column: e.loc?.start?.column || 0,
                    message: e.message
                }))
            }
        }

        // 关键：生成 Scope ID
        const scopeId = generateScopeId(filename)
        const hasScoped = descriptor.styles.some(s => s.scoped)

        // 编译 script 部分（内联模板，确保组件有 render 函数）
        const scriptResult = compileScript(descriptor, {
            id: scopeId,
            isProd: options.isProd || false,
            inlineTemplate: true,
            // 浏览器版本通常不需要 ssr: true，除非你做 SSR
            ssr: options.ssr || false
        })

        let compiledScriptCode = scriptResult.content || scriptResult.code || ''

        // 编译 style 部分
        const styleResults = (descriptor.styles || []).map(style => {
            const compiled = compileStyle({
                source: style.content || '',
                filename,
                id: scopeId,
                scoped: style.scoped,
                preprocessLang: style.lang
            })
            return compiled.code
        })

        return {
            success: true,
            esmCode: compiledScriptCode,
            css: styleResults.join('\n'),
            styles: styleResults
        }
    } catch (error) {
        return {
            success: false,
            errors: [{ line: 0, column: 0, message: error.message }]
        }
    }
}

/**
 * 生成安全的变量名（从路径生成）
 * @param {string} path - 路径
 * @returns {string} 安全的变量名
 */
function generateSafeVarName(path) {
    // 提取文件名，去掉扩展名
    const filename = path.split('/').pop().replace(/\.[^.]+$/, '')
    // 移除非字母数字字符，确保以字母开头
    let varName = filename.replace(/[^a-zA-Z0-9]/g, '_')
    if (/^[0-9]/.test(varName)) {
        varName = '_' + varName
    }
    // 添加后缀避免关键字冲突
    varName += '_module'
    return varName
}

/**
 * 将相对路径改写为绝对路径的 specifier
 * @param {string} code - 模块代码
 * @param {string} modulePath - 当前模块路径（如 'src/main.js'）
 * @param {Object} vfs - 虚拟文件系统
 * @param {Object} logger - 日志接口
 * @returns {string} 改写后的代码
 */
function rewriteRelativeImports(code, modulePath, vfs, logger) {
    const allImports = parseAllImports(code)
    let result = code

    for (const imp of allImports) {
        if (imp.isRelative) {
            // 解析相对路径为绝对路径
            const resolvedPath = resolvePath(modulePath, imp.module)
            const foundPath = findFile(resolvedPath, vfs)

            if (foundPath) {
                // 改写成 specifier（从相对路径 ./components/xxx.vue 改为 src/components/xxx.vue）
                const oldImportStatement = imp.fullMatch
                const newImportStatement = oldImportStatement.replace(
                    /from\s+['"]([^'"]+)['"]/,
                    `from '${foundPath}'`
                )

                result = result.replace(oldImportStatement, newImportStatement)
                logger.log(`[multiFileCompiler] 改写 import: ${imp.module} -> ${foundPath}`)
            }
        }
    }

    return result
}

/**
 * 使用 terser 混淆/压缩代码（同步版本）
 * @param {string} code - 待混淆的代码
 * @param {Object} options - 混淆选项
 * @returns {string} 混淆后的代码
 */
function obfuscateCode(code, options = {}) {
    try {
        const result = minify_sync(code, {
            // 保持 ESM 语义
            module: true,
            // 不生成 source map
            sourceMap: false,
            // 压缩选项
            compress: {
                // 保留函数名（便于调试）
                keep_fnames: options.keepFnames || false,
                // 保留类名
                keep_classnames: options.keepClassnames || false,
                // 保留 console（可选）
                drop_console: options.dropConsole || false,
                // 移除未使用的代码
                dead_code: true,
                // 简化条件
                conditionals: true,
                // 简化表达式
                evaluate: true,
                // 内联函数
                inline: 2,
                // 简化逻辑表达式
                sequences: true,
            },
            // 混淆选项
            mangle: {
                // 不保留函数名（混淆）
                keep_fnames: false,
                // 保留类名（可选）
                keep_classnames: options.keepClassnames || false,
                // 保留顶层作用域变量（避免破坏模块导出）
                toplevel: false,
                // 混淆属性名（谨慎使用，可能破坏外部 API 调用）
                properties: options.mangleProperties || false,
            },
            // 格式化选项
            format: {
                // 压缩代码（移除空格和注释）
                comments: false,
                // 不保留缩进
                beautify: false,
            }
        })

        if (result.error) {
            throw new Error(result.error)
        }

        return result.code || code
    } catch (error) {
        console.error('[multiFileCompiler] 混淆失败:', error)
        // 混淆失败时返回原始代码
        return code
    }
}

/**
 * 编译多文件项目
 * @param {Array} nodes - 项目节点列表
 * @param {Object} options - 编译选项
 * @param {Object} options.logger - 日志接口 {log, error, warn, info}
 * @param {boolean} options.obfuscate - 是否开启混淆，默认 true
 * @param {Object} options.obfuscateOptions - 混淆选项
 * @returns {Object} 编译结果
 */
function compileMultiFileProject(nodes, options = {}) {
    const logger = options.logger || {
        log: (...args) => console.log(...args),
        error: (...args) => console.error(...args),
        warn: (...args) => console.warn(...args),
        info: (...args) => console.info(...args)
    }

    // 默认开启混淆（GraalVM 环境需要）
    const obfuscateEnabled = options.obfuscate !== false

    logger.log('[multiFileCompiler] 开始编译多文件项目（每个模块 → Blob URL）')
    logger.log('[multiFileCompiler] 混淆状态:', obfuscateEnabled ? '开启' : '关闭')

    try {
        // 1. 构建虚拟文件系统
        const vfs = buildVirtualFileSystem(nodes, logger)

        // 2. 获取入口文件
        const entryPath = getEntryPath(vfs, logger)
        if (!entryPath) {
            throw new Error('未找到入口文件')
        }

        logger.log('[multiFileCompiler] 入口文件:', entryPath)

        // 3. 构建依赖图
        const graph = buildDependencyGraph(vfs)
        logger.log('[multiFileCompiler] 依赖图:', graph)

        // 4. 拓扑排序
        const compileOrder = topologicalSort(graph)
        logger.log('[multiFileCompiler] 编译顺序:', compileOrder)

        // 5. 编译所有文件
        const allCss = []
        const allExternalDependencies = new Set()
        const moduleCodeMap = new Map() // 路径 -> 编译后的代码

        for (const path of compileOrder) {
            const file = vfs[path]
            if (!file || !file.fileType) continue

            let compileResult

            if (file.fileType === 'VUE') {
                compileResult = compileVueFile(file.content, path, options)
            } else if (file.fileType === 'JS') {
                compileResult = { success: true, esmCode: file.content, css: '' }
            } else {
                continue
            }

            if (!compileResult.success) {
                throw new Error(`编译文件 ${path} 失败: ${compileResult.errors[0].message}`)
            }

            // 收集外部依赖
            const allImports = parseAllImports(compileResult.esmCode)
            allImports.forEach(imp => {
                if (!imp.isRelative) {
                    allExternalDependencies.add(imp.module)
                }
            })

            // 收集 CSS
            if (compileResult.css) {
                allCss.push(compileResult.css)
            }

            // 改写相对路径 import 为绝对路径的 specifier
            let rewrittenCode = rewriteRelativeImports(compileResult.esmCode, path, vfs, logger)

            if (rewrittenCode !== compileResult.esmCode) {
                logger.log(`[multiFileCompiler] ${path} 的 import 已被改写`)
                logger.log(`[multiFileCompiler] 原始代码:\n${compileResult.esmCode.substring(0, 200)}...`)
                logger.log(`[multiFileCompiler] 改写后代码:\n${rewrittenCode.substring(0, 200)}...`)
            }

            // 混淆代码（默认开启）
            if (obfuscateEnabled) {
                const obfuscatedCode = obfuscateCode(rewrittenCode, options.obfuscateOptions)
                if (obfuscatedCode !== rewrittenCode) {
                    logger.log(`[multiFileCompiler] ${path} 已混淆`)
                }
                rewrittenCode = obfuscatedCode
            }

            // 存储编译后的代码
            moduleCodeMap.set(path, rewrittenCode)

            logger.log(`[multiFileCompiler] 编译 ${path}`)
        }

        // 6. 生成每个模块的代码（保持 ESM 语义）
        const modules = {}
        for (const [path, code] of moduleCodeMap.entries()) {
            modules[path] = code
        }

        // 7. 生成入口代码（使用动态 import）
        const entryCode = generateEntryCode(entryPath, graph, moduleCodeMap)

        logger.log('[multiFileCompiler] 编译成功，模块数量:', moduleCodeMap.size)
        logger.log('[multiFileCompiler] 外部依赖:', Array.from(allExternalDependencies))

        return {
            success: true,
            esmModuleCode: entryCode,
            compiledJs: entryCode,
            compiledCss: allCss.join('\n'),
            sourceMap: null,
            dependencies: compileOrder,
            styles: allCss,
            externalDependencies: Array.from(allExternalDependencies),
            modules: modules // 返回所有模块代码，用于生成 Blob URL
        }
    } catch (error) {
        logger.error('[multiFileCompiler] 编译失败:', error)
        return {
            success: false,
            errors: [{ line: 0, column: 0, message: error.message }]
        }
    }
}

/**
 * 生成入口代码（内联代码并导出）
 * @param {string} entryPath - 入口文件路径
 * @param {Object} graph - 依赖图
 * @param {Map} moduleCodeMap - 模块代码映射
 * @returns {string} 入口代码
 */
function generateEntryCode(entryPath, graph, moduleCodeMap) {
    // 获取入口模块的编译代码
    const entryCode = moduleCodeMap.get(entryPath) || ''

    // 直接返回编译后的代码（已经包含了 export）
    return `
// Entry: ${entryPath}
${entryCode}
`
}

export {
    compileMultiFileProject
}
