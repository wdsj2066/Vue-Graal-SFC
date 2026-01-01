const fs = require('fs')

// 加载打包后的 bundle（IIFE 格式）
const bundleCode = fs.readFileSync('./dist/vue-compiler-bundle.js', 'utf8')

// 执行 bundle（模拟 GraalVM 的 context.eval）
eval(bundleCode)

// 检查全局变量
console.log('VueCompiler exists:', typeof VueCompiler !== 'undefined')
console.log('VueCompiler keys:', Object.keys(VueCompiler || {}))
