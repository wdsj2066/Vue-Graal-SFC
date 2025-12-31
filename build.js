const esbuild = require('esbuild')
const path = require('path')

console.log('[build] 开始打包多文件 Vue 编译器...')

// @vue/compiler-sfc 依赖的模板引擎，这些在打包时不需要
const externalDeps = [
    'velocityjs',
    'dustjs-linkedin',
    'atpl',
    'liquor',
    'twig',
    'swig',
    'razor',
    'ejs',
    'eco',
    'jade',
    'haml',
    'haml-coffee',
    'whiskers',
    'hogan.js',
    'handlebars',
    'mustache',
    'underscore',
    'lodash',
    'walrus',
    'hamlet',
    'templayed',
    'bracket',
    'dot',
    'ractive',
    'htmling',
    'plates',
    'toffee',
    'mote',
    'qejs',
    'squirrelly',
    'twing',
    'teacup/lib/express',
    'coffee-script',
    'marko',
    'slm',
    'pug',
    'nunjucks',
    'just',
    'vash',
    'mold',
    'ect',
    'jazz',
    'jqtpl',
    'hamljs',
    'bracket-template',
    'babel-core',
    'react-dom/server',
    'react'
]

// 通用打包配置
const buildConfig = {
    entryPoints: ['multiFileCompiler.js'],
    bundle: true,
    platform: 'node',
    target: 'node18',
    format: 'cjs',
    external: externalDeps,
    treeShaking: true,
    logLevel: 'info'
}

// 并行打包两个版本
Promise.all([
    // 未压缩版本（开发环境）
    esbuild.build({
        ...buildConfig,
        outfile: 'dist/bundle.js',
        minify: false,
        sourcemap: false
    }),
    // 压缩版本（生产环境）
    esbuild.build({
        ...buildConfig,
        outfile: 'dist/bundle.min.js',
        minify: true,
        minifyWhitespace: true,
        minifyIdentifiers: true,
        minifySyntax: true,
        sourcemap: false
    })
]).then(() => {
    console.log('[build] 打包成功！')
    console.log('[build] 开发版本: dist/bundle.js')
    console.log('[build] 生产版本: dist/bundle.min.js')
}).catch((error) => {
    console.error('[build] 打包失败:', error)
    process.exit(1)
})
