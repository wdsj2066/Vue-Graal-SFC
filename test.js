/**
 * 测试多文件 Vue 编译器
 */

const { compileMultiFileProject } = require('./multiFileCompiler')
const fs = require('fs')
const path = require('path')

// 测试用的项目节点数据
const testNodes = [
    {
        type: 'FILE',
        path: 'main.js',
        fileType: 'JS',
        fileContent: `
import { createApp } from 'vue'
import App from './App.vue'

createApp(App).mount('#app')
        `,
        isEntry: true
    },
    {
        type: 'FILE',
        path: 'App.vue',
        fileType: 'VUE',
        fileContent: `
<template>
  <div class="app">
    <h1>{{ message }}</h1>
  </div>
</template>

<script>
export default {
  name: 'App',
  data() {
    return {
      message: 'Hello World'
    }
  }
}
</script>

<style scoped>
.app {
  padding: 20px;
}
h1 {
  color: red;
}
</style>
        `
    }
]

// 自定义日志
const logger = {
    log: (...args) => console.log('[TEST]', ...args),
    error: (...args) => console.error('[TEST]', ...args),
    warn: (...args) => console.warn('[TEST]', ...args),
    info: (...args) => console.info('[TEST]', ...args)
}

/**
 * 确保目录存在
 */
function ensureDir(dirPath) {
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true })
    }
}

/**
 * 写入文件
 */
function writeFile(filePath, content) {
    const dir = path.dirname(filePath)
    ensureDir(dir)
    fs.writeFileSync(filePath, content, 'utf-8')
}

/**
 * 主测试函数
 */
async function runTest() {
    console.log('[TEST] 开始测试多文件 Vue 编译器...\n')

    // 编译项目
    const result = await compileMultiFileProject(testNodes, { logger })

    // 打印结果
    console.log('\n[TEST] 编译结果：')
    console.log('[TEST] success:', result.success)

    if (result.success) {
        console.log('[TEST] 外部依赖:', result.externalDependencies)
        console.log('[TEST] 模块数量:', Object.keys(result.modules).length)
        console.log('[TEST] CSS 长度:', result.compiledCss.length)

        // 输出目录
        const outputDir = path.join(__dirname, 'test', 'output')
        ensureDir(outputDir)

        // 写入入口代码
        const entryFile = path.join(outputDir, 'entry.js')
        writeFile(entryFile, result.compiledJs)
        console.log(`\n[TEST] ✅ 入口代码已写入: ${entryFile}`)

        // 写入 CSS
        if (result.compiledCss) {
            const cssFile = path.join(outputDir, 'style.css')
            writeFile(cssFile, result.compiledCss)
            console.log(`[TEST] ✅ CSS 已写入: ${cssFile}`)
        }

        // 写入各个模块
        const modulesDir = path.join(outputDir, 'modules')
        ensureDir(modulesDir)

        for (const [modPath, code] of Object.entries(result.modules)) {
            const safePath = modPath.replace(/[\/\\]/g, '_')
            const modFile = path.join(modulesDir, `${safePath}.js`)
            writeFile(modFile, code)
            console.log(`[TEST] ✅ 模块已写入: ${modFile}`)
        }

        // 生成 HTML 模拟文件（用于测试）
        const htmlTemplate = `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Vue App Test</title>
    <link rel="stylesheet" href="style.css">
    <script type="importmap">
    {
        "imports": {
            "vue": "https://unpkg.com/vue@3/dist/vue.esm-browser.js"
        }
    }
    </script>
</head>
<body>
    <div id="app"></div>
    <script type="module">
        import App from './entry.js';
        const { createApp } = await import('vue');
        createApp(App).mount('#app');
    </script>
</body>
</html>
        `
        const htmlFile = path.join(outputDir, 'index.html')
        writeFile(htmlFile, htmlTemplate)
        console.log(`[TEST] ✅ HTML 测试文件已写入: ${htmlFile}`)

        console.log('\n[TEST] --- 编译后的入口代码 ---')
        console.log(result.compiledJs)
        console.log('\n[TEST] --- 编译后的 CSS ---')
        console.log(result.compiledCss)
        console.log('\n[TEST] --- 模块列表 ---')
        for (const [modPath, code] of Object.entries(result.modules)) {
            console.log(`[TEST] ${modPath}:`)
            console.log(code.substring(0, 200) + '...')
        }

        console.log(`\n[TEST] ✅ 所有文件已输出到: ${outputDir}`)
    } else {
        console.log('[TEST] 编译失败，错误信息:', result.errors)
    }
}

// 运行测试
runTest().catch(error => {
    console.error('[TEST] 测试执行失败:', error)
    process.exit(1)
})
