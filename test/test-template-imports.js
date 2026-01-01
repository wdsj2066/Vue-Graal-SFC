/**
 * 测试 compileTemplate 生成的 import
 */

import { compileTemplate } from '@vue/compiler-sfc'

const templateContent = `
<div class="app">
    <h1>{{ title }}</h1>
    <p>{{ message }}</p>
</div>
`

const result = compileTemplate({
    source: templateContent,
    filename: 'test.vue',
    id: 'test-id',
    scoped: false
})

console.log('========================================')
console.log('🔍 compileTemplate 生成的代码')
console.log('========================================\n')
console.log(result.code)
console.log('\n========================================')
console.log('📦 生成的 imports:')
console.log('========================================\n')

const importRegex = /import\s+.*?from\s+['"][^'"]+['"]/g
const imports = result.code.match(importRegex) || []
imports.forEach((imp, i) => {
    console.log(`${i + 1}. ${imp}`)
})
