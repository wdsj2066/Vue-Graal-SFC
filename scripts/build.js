import esbuild from 'esbuild'
import path from 'path'
import { createRequire } from 'module'
import { fileURLToPath } from 'url'

const require = createRequire(import.meta.url)
const __dirname = path.dirname(fileURLToPath(import.meta.url))

console.log('[build] 开始打包多文件 Vue 编译器（Browser Build / GraalVM 版本）...')

const buildConfig = {
    entryPoints: ['src/multiFileCompiler.js'],
    bundle: true,
    platform: 'browser', // 核心：浏览器环境，无 Node 依赖
    target: 'es2020',

    // 关键修改 1: 使用 IIFE 格式，配合 globalName
    // 这样打包出的代码会变成: var VueCompiler = (function() { ... return { compileMultiFileProject } })();
    // GraalVM 执行后，Context 中就会出现 VueCompiler 这个全局变量
    format: 'iife',
    globalName: 'VueCompiler',

    // 关键修改 2: 强制将 @vue/compiler-sfc 指向浏览器版本
    alias: {
        '@vue/compiler-sfc': require.resolve('@vue/compiler-sfc/dist/compiler-sfc.esm-browser.js')
    },
    
    // 关键修改 3: 强制使用 es-module-lexer 的纯 JS 版本（asm.js），避免 WASM
    // 通过插件直接替换为绝对路径，绕过 package.json 的 exports 限制
    plugins: [{
        name: 'replace-es-module-lexer',
        setup(build) {
            build.onResolve({ filter: /^es-module-lexer$/ }, args => {
                const asmPath = path.join(__dirname, '..', 'node_modules', 'es-module-lexer', 'dist', 'lexer.asm.js')
                return {
                    path: asmPath,
                    external: false
                }
            })
        }
    }],
    
    treeShaking: true,
    logLevel: 'info'
}

// 并行打包两个版本
await Promise.all([
    // 开发版
    esbuild.build({
        ...buildConfig,
        outfile: 'dist/vue-compiler-bundle.js',
        minify: false,
        sourcemap: false
    }),
    // 生产版 (GraalVM 实际加载这个)
    esbuild.build({
        ...buildConfig,
        outfile: 'dist/vue-compiler-bundle.min.js',
        minify: true,
        minifyWhitespace: true,
        minifyIdentifiers: true,
        minifySyntax: true,
        sourcemap: false
    })
])

console.log('[build] 打包成功！')
console.log('[build] 开发版本: dist/vue-compiler-bundle.js')
console.log('[build] 生产版本: dist/vue-compiler-bundle.min.js')
process.exit(0)
