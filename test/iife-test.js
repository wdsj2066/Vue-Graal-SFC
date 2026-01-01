/**
 * 测试 IIFE 格式的打包结果
 * 模拟在 GraalVM JS Context 中使用
 */

const fs = require('fs')

// 模拟 GraalVM 的 console polyfill（在真实环境中，这由 Java 提供）
const mockConsole = {
    log: (...args) => console.log('[Log]', ...args),
    error: (...args) => console.error('[Error]', ...args),
    warn: (...args) => console.warn('[Warn]', ...args),
    info: (...args) => console.info('[Info]', ...args)
}

// 加载打包后的 bundle（IIFE 格式）
// 在 GraalVM 中，这会是: context.eval("js", bundleCode)
// 执行后，全局变量 VueCompiler 会自动可用
const bundleCode = fs.readFileSync('./dist/vue-compiler-bundle.js', 'utf8')
eval(bundleCode)

// 检查全局变量是否存在
if (typeof VueCompiler === 'undefined') {
    console.log('❌ 错误: VueCompiler 全局变量不存在')
    process.exit(1)
}

console.log('✅ VueCompiler 全局变量已加载')
console.log('   可用方法:', Object.keys(VueCompiler).join(', '))

// 测试编译功能
const projectNodes = [
    {
        type: 'FILE',
        path: 'App.vue',
        fileType: 'VUE',
        fileContent: `<template>
  <div>{{ message }}</div>
</template>

<script setup>
import { ref } from 'vue'
const message = ref('Hello IIFE!')
</script>
`,
        isEntry: true
    }
]

async function runTest() {
    console.log('\n' + '='.repeat(60))
    console.log('🚀 测试 IIFE 格式的 Vue 编译器')
    console.log('='.repeat(60) + '\n')

    try {
        // 直接调用全局变量上的方法
        const result = await VueCompiler.compileMultiFileProject(projectNodes, {
            logger: mockConsole,
            obfuscate: false
        })

        if (result.success) {
            console.log('✅ 编译成功！')
            console.log(`   模块数量: ${Object.keys(result.modules || {}).length}`)
            console.log(`   外部依赖: ${result.externalDependencies.join(', ')}`)
        } else {
            console.log('❌ 编译失败:', result.errors)
            process.exit(1)
        }
    } catch (error) {
        console.log('❌ 测试失败:', error.message)
        console.error(error.stack)
        process.exit(1)
    }

    console.log('\n' + '='.repeat(60))
    console.log('✅ 测试完成！')
    console.log('='.repeat(60))
}

runTest()
