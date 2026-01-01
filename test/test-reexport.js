/**
 * 测试 re-export 和 import type 的处理
 */

import { compileMultiFileProject } from './multiFileCompiler.js'

const testNodes = [
    {
        type: 'FILE',
        path: 'src/utils.js',
        fileType: 'JS',
        fileContent: `
export const foo = 'foo'
export const bar = 'bar'
export type Baz = string
        `
    },
    {
        type: 'FILE',
        path: 'src/helpers.js',
        fileType: 'JS',
        fileContent: `
export * from './utils'
export { foo } from './utils'
        `
    },
    {
        type: 'FILE',
        path: 'src/types.js',
        fileType: 'JS',
        fileContent: `
export type { Foo, Bar } from './utils'
        `
    },
    {
        type: 'FILE',
        path: 'src/main.js',
        fileType: 'JS',
        isEntry: true,
        fileContent: `
import { foo, bar } from './helpers'
import type { Baz } from './utils'

console.log(foo, bar)
        `
    },
    {
        type: 'FILE',
        path: 'src/App.vue',
        fileType: 'VUE',
        fileContent: `
<template>
    <div>{{ foo }}</div>
</template>

<script>
import { foo } from './helpers'

export default {
    data() {
        return { foo }
    }
}
</script>

<style scoped>
.app {
    color: red;
}
</style>
        `
    }
]

async function runTest() {
    console.log('========================================')
    console.log('🧪 测试 re-export 和 import type 处理')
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
        console.log('   - 入口路径:', result.entryPath)
        console.log('   - CSS 文件:', result.compiledCss ? '已生成' : '未生成')
        
        console.log('\n📂 生成的模块文件:')
        for (const path of Object.keys(result.modules)) {
            console.log('   -', path)
        }
        
        console.log('\n🔍 检查路径重写:')
        const helpersModule = result.modules['src/helpers.js']
        if (helpersModule) {
            console.log('\nhelpers.js 内容:')
            console.log(helpersModule)
        }
        
        const mainModule = result.modules['src/main.js']
        if (mainModule) {
            console.log('\nmain.js 内容:')
            console.log(mainModule)
        }
        
    } catch (error) {
        console.error('\n❌ 测试失败:', error.message)
        console.error(error.stack)
    }
}

runTest()
