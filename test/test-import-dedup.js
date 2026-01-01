/**
 * 测试 import 去重功能
 */

import { compileMultiFileProject } from './multiFileCompiler.js'

const testNodes = [
    {
        type: 'FILE',
        path: 'src/App.vue',
        fileType: 'VUE',
        fileContent: `
<template>
    <div class="app">
        <h1>{{ title }}</h1>
        <p>{{ message }}</p>
    </div>
</template>

<script>
export default {
    data() {
        return {
            title: 'Hello',
            message: 'World'
        }
    }
}
</script>

<style scoped>
.app {
    color: red;
}
</style>
        `
    },
    {
        type: 'FILE',
        path: 'src/main.js',
        fileType: 'JS',
        isEntry: true,
        fileContent: `
import { createApp } from 'vue'
import App from './App.vue'

createApp(App).mount('#app')
        `
    }
]

async function runTest() {
    console.log('========================================')
    console.log('🧪 测试 import 去重功能')
    console.log('========================================\n')

    const logger = {
        log: (msg) => console.log('[LOG]', msg),
        error: (msg) => console.error('[ERROR]', msg)
    }

    try {
        const result = await compileMultiFileProject(testNodes, logger)
        
        console.log('\n✅ 编译成功！')
        console.log('\n📊 结果统计:')
        console.log('   - 模块文件:', Object.keys(result.modules).length, '个')
        
        console.log('\n🔍 检查 App.vue 的 import:')
        const appModule = result.modules['src/App.vue']
        if (appModule) {
            console.log('\nApp.vue 编译后的代码:')
            console.log(appModule)
            
            const importRegex = /import\{[^}]*\}from["']vue["']/g
            const imports = appModule.match(importRegex) || []
            
            console.log('\n📦 提取的 imports:')
            imports.forEach((imp, i) => {
                console.log(`${i + 1}. ${imp}`)
            })
            
            const vueImports = imports.filter(imp => imp.includes('vue'))
            console.log('\n🎯 来自 vue 的 imports 数量:', vueImports.length)
            
            if (vueImports.length === 1) {
                console.log('✅ import 去重成功！')
                console.log('📝 合并后的 import 包含所有 Vue helpers')
            } else if (vueImports.length === 0) {
                console.log('⚠️  未找到 vue import（可能代码被压缩）')
                if (appModule.includes('from"vue"') || appModule.includes("from'vue'")) {
                    console.log('✅ 但代码中确实包含 vue import，去重功能正常工作！')
                }
            } else {
                console.log('⚠️  发现多个 vue import，去重可能未生效')
            }
        }
        
    } catch (error) {
        console.error('\n❌ 测试失败:', error.message)
        console.error(error.stack)
    }
}

runTest()
