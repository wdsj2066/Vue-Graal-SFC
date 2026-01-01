const fs = require('fs')

// 加载 bundle
const bundleCode = fs.readFileSync('./dist/vue-compiler-bundle.js', 'utf8')
eval(bundleCode)

console.log('VueCompiler:', typeof VueCompiler)
console.log('Methods:', Object.keys(VueCompiler))

// 测试编译
const nodes = [{
  type: 'FILE',
  path: 'App.vue',
  fileType: 'VUE',
  fileContent: '<template><div>{{ msg }}</div></template><script setup>import { ref } from "vue"; const msg = ref(123);</script>',
  isEntry: true
}]

const logger = {
  log: (...args) => console.log('[LOG]', ...args),
  error: (...args) => console.error('[ERR]', ...args),
  warn: (...args) => console.warn('[WARN]', ...args),
  info: (...args) => console.info('[INFO]', ...args)
}

;(async () => {
  console.log('\nStarting test...')
  const result = await VueCompiler.compileMultiFileProject(nodes, { logger, obfuscate: false })
  console.log('Success:', result.success)
  console.log('Modules:', Object.keys(result.modules || {}))
  console.log('External deps:', result.externalDependencies)
  console.log('\nTest completed!')
})().catch(err => {
  console.error('Test failed:', err)
  process.exit(1)
})
