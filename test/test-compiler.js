import { compileMultiFileProject } from './multiFileCompiler.js'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { createRequire } from 'module'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const require = createRequire(import.meta.url)

const OUTPUT_DIR = path.join(__dirname, 'output')

const logger = {
  log: (...args) => console.log('[LOG]', ...args),
  error: (...args) => console.error('[ERROR]', ...args),
  warn: (...args) => console.warn('[WARN]', ...args),
  info: (...args) => console.info('[INFO]', ...args)
}

// 检查是否使用打包后的版本
const USE_BUNDLED_VERSION = process.env.USE_BUNDLED === 'true'

let compileFn = compileMultiFileProject

if (USE_BUNDLED_VERSION) {
  // 使用打包后的版本
  const bundledCode = fs.readFileSync(path.join(__dirname, 'dist', 'vue-compiler-bundle.js'), 'utf-8')
  const vm = require('vm')
  const context = vm.createContext({ console, require })
  vm.runInContext(bundledCode, context)
  compileFn = context.VueCompiler.compileMultiFileProject
  console.log('[Test] 使用打包后的编译器版本')
} else {
  console.log('[Test] 使用源码编译器版本')
}

// 模拟真实项目结构，添加 src/ 前缀
const testNodes = [
  {
    type: 'FILE',
    path: 'src/main.js', // 入口文件
    fileType: 'JS',
    fileContent: `import { createApp } from 'vue'
import App from './App.vue'
const app = createApp(App)
app.mount('#app')`,
    isEntry: true // 标记 main.js 为入口，因为它包含启动逻辑
  },
  {
    type: 'FILE',
    path: 'src/App.vue',
    fileType: 'VUE',
    fileContent: `<template>
  <div class="app">
    <h2>入口组件 (App.vue)</h2>
    <HeaderComponent @click="onHeaderClick" />
    <ContentComponent />
    <button @click="showAsync = !showAsync">切换异步组件</button>
    <AsyncComponent v-if="showAsync" />
  </div>
</template>

<script>
import HeaderComponent from './components/HeaderComponent.vue'
import ContentComponent from './components/ContentComponent.vue'
import { defineAsyncComponent } from 'vue'

export default {
  name: 'App',
  components: {
    HeaderComponent,
    ContentComponent,
    // 测试异步组件加载
    AsyncComponent: defineAsyncComponent(() => import('./components/AsyncComponent.vue'))
  },
  data() {
    return {
      showAsync: false
    }
  },
  methods: {
    onHeaderClick() {
      console.log('Header 被点击了！')
      alert('Header clicked')
    }
  }
}
</script>

<style scoped>
.app {
  padding: 20px;
  border: 2px solid #333;
  font-family: sans-serif;
}
button {
  margin-top: 10px;
  padding: 5px 10px;
}
</style>`,
    isEntry: false
  },
  {
    type: 'FILE',
    path: 'src/components/HeaderComponent.vue',
    fileType: 'VUE',
    fileContent: `<template>
  <div class="header" @click="$emit('click')">
    <h1>{{ title }} (点击我)</h1>
  </div>
</template>

<script>
export default {
  name: 'HeaderComponent',
  data() {
    return { title: '我是 Header 组件' }
  }
}
</script>

<style scoped>
.header {
  background-color: #e0f7fa;
  padding: 15px;
  border-radius: 8px;
  cursor: pointer;
  user-select: none;
}
h1 {
  color: #006064;
  margin: 0;
}
</style>`,
    isEntry: false
  },
  {
    type: 'FILE',
    path: 'src/components/ContentComponent.vue',
    fileType: 'VUE',
    fileContent: `<template>
  <div class="content">
    <ul>
      <li v-for="(item, index) in items" :key="index">列表项: {{ item }}</li>
    </ul>
  </div>
</template>

<script>
export default {
  name: 'ContentComponent',
  data() {
    return {
      items: ['Vue 3', 'Compiler', 'GraalVM', 'ES Modules']
    }
  }
}
</script>

<style scoped>
.content {
  margin-top: 15px;
  border: 1px dashed #ccc;
  padding: 10px;
}
li {
  color: #2e7d32;
}
</style>`,
    isEntry: false
  },
  {
    type: 'FILE',
    path: 'src/components/AsyncComponent.vue',
    fileType: 'VUE',
    fileContent: `<template>
  <div class="async-box">
    <p>🚀 我是异步加载的组件！</p>
  </div>
</template>
<script>
export default {
  name: 'AsyncComponent'
}
</script>
<style scoped>
.async-box {
  margin-top: 10px;
  padding: 20px;
  background-color: #fff3e0;
  border: 2px solid #ff9800;
  border-radius: 8px;
  text-align: center;
  animation: fadeIn 0.5s;
}
@keyframes fadeIn {
  from { opacity: 0; transform: translateY(-10px); }
  to { opacity: 1; transform: translateY(0); }
}
</style>`,
    isEntry: false
  }
]

function runTest() {
  console.log('========================================')
  console.log('🚀 开始测试 multiFileCompiler.js')
  console.log('========================================\n')

  const startTime = Date.now()

  try {
    const result = compileFn(testNodes, {
      logger,
      obfuscate: true // 测试混淆功能
    })

    const endTime = Date.now()

    if (result.success) {
      console.log('✅ 编译成功！')
      console.log(`⏱️  耗时: ${endTime - startTime}ms\n`)

      // --- 文件写入操作 ---
      if (!fs.existsSync(OUTPUT_DIR)) {
        fs.mkdirSync(OUTPUT_DIR, { recursive: true })
      }
      const modulesDir = path.join(OUTPUT_DIR, 'modules')
      if (!fs.existsSync(modulesDir)) {
        fs.mkdirSync(modulesDir, { recursive: true })
      }
      const stylesDir = path.join(OUTPUT_DIR, 'styles')
      if (!fs.existsSync(stylesDir)) {
        fs.mkdirSync(stylesDir, { recursive: true })
      }

      // 1. 写入 entry.js
      fs.writeFileSync(path.join(OUTPUT_DIR, 'entry.js'), result.esmModuleCode, 'utf-8')

      // 2. 写入各个模块文件
      for (const [modulePath, code] of Object.entries(result.modules)) {
        // 将路径中的斜杠转换为下划线，作为文件名 (例如 src/App.vue -> src_App.vue.js)
        const safeFilename = modulePath.replace(/\//g, '_') + '.js'
        fs.writeFileSync(path.join(modulesDir, safeFilename), code, 'utf-8')
      }

      // 3. 写入各个 CSS 文件（按模块拆分）
      const cssFiles = []
      for (const [modulePath, cssCode] of Object.entries(result.styles)) {
        const safeFilename = modulePath.replace(/\//g, '_') + '.css'
        fs.writeFileSync(path.join(stylesDir, safeFilename), cssCode, 'utf-8')
        cssFiles.push(safeFilename)
      }

      // 4. 生成 Import Map
      // 这里必须严格匹配编译器输出的 keys
      const importMap = {
        imports: {
          "vue": "https://unpkg.com/vue@3/dist/vue.esm-browser.js"
        }
      }

      Object.keys(result.modules).forEach(modulePath => {
        const safeFilename = modulePath.replace(/\//g, '_') + '.js'
        // Key: 编译器生成的虚拟路径 (如 src/App.vue)
        // Value: 实际写入磁盘的文件路径 (如 ./modules/src_App.vue.js)
        importMap.imports[modulePath] = `./modules/${safeFilename}`
      })

      // 5. 生成 index.html
      const cssLinks = cssFiles.map(file => `    <link rel="stylesheet" href="styles/${file}">`).join('\n')
      const htmlContent = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <title>Vue Multi-File Compilation Test</title>
${cssLinks}
    <script type="importmap">
    ${JSON.stringify(importMap, null, 4)}
    </script>
    <style>
      body { padding: 20px; background: #fafafa; }
      #app { max-width: 600px; margin: 0 auto; background: white; padding: 20px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
    </style>
</head>
<body>
    <div id="app"></div>

    <script type="module">
        import './entry.js';
    </script>
</body>
</html>`
      fs.writeFileSync(path.join(OUTPUT_DIR, 'index.html'), htmlContent, 'utf-8')
      console.log('📊 结果统计:')
      console.log(`   - 模块文件: ${Object.keys(result.modules).length} 个`)
      console.log(`   - CSS 文件: ${Object.keys(result.styles).length} 个`)
      console.log(`   - 入口路径: ${result.entryPath}`)
      console.log(`\n📂 输出目录: ${OUTPUT_DIR}`)
      console.log('🌐 请在浏览器中打开 output/index.html (需要使用 http-server 或 Live Server)')

    } else {
      console.log('❌ 编译失败！')
      console.log(result.errors)
    }
  } catch (error) {
    console.error('❌ 运行错误:', error)
  }
}

runTest()