/**
 * 完整的测试示例 - 模拟在 GraalVM JS Context 中使用 Browser Build 版本的编译器
 */

import { compileMultiFileProject } from '../dist/bundle.js'

// 模拟一个多文件 Vue 项目
const projectNodes = [
    {
        type: 'FILE',
        path: 'main.js',
        fileType: 'JS',
        fileContent: `
import { createApp } from 'vue'
import App from './App.vue'
import router from './router/index.js'

const app = createApp(App)
app.use(router)
app.mount('#app')
        `.trim(),
        isEntry: true
    },
    {
        type: 'FILE',
        path: 'App.vue',
        fileType: 'VUE',
        fileContent: `
<template>
  <div id="app">
    <header>
      <h1>{{ title }}</h1>
      <nav>
        <router-link to="/">Home</router-link>
        <router-link to="/about">About</router-link>
      </nav>
    </header>
    <main>
      <router-view></router-view>
    </main>
  </div>
</template>

<script setup>
import { ref } from 'vue'

const title = ref('Vue 3 Multi-file Project')
</script>

<style scoped>
#app {
  font-family: Arial, sans-serif;
  max-width: 800px;
  margin: 0 auto;
  padding: 20px;
}

header {
  background: #42b983;
  color: white;
  padding: 20px;
  border-radius: 8px;
}

nav {
  margin-top: 10px;
}

nav a {
  color: white;
  text-decoration: none;
  margin-right: 20px;
}
</style>
        `.trim()
    },
    {
        type: 'FILE',
        path: 'router/index.js',
        fileType: 'JS',
        fileContent: `
import { createRouter, createWebHistory } from 'vue-router'
import Home from '../views/Home.vue'
import About from '../views/About.vue'

const routes = [
  {
    path: '/',
    name: 'Home',
    component: Home
  },
  {
    path: '/about',
    name: 'About',
    component: About
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

export default router
        `.trim()
    },
    {
        type: 'FILE',
        path: 'views/Home.vue',
        fileType: 'VUE',
        fileContent: `
<template>
  <div class="home">
    <h2>Welcome Home</h2>
    <p>This is a multi-file Vue project compiled with Browser Build.</p>
    <div class="counter">
      <button @click="decrement">-</button>
      <span>{{ count }}</span>
      <button @click="increment">+</button>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'

const count = ref(0)

function increment() {
  count.value++
}

function decrement() {
  count.value--
}
</script>

<style scoped>
.home {
  padding: 20px;
}

.counter {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 20px;
}

button {
  padding: 8px 16px;
  background: #42b983;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}

button:hover {
  background: #3aa876;
}

span {
  font-size: 24px;
  font-weight: bold;
}
</style>
        `.trim()
    },
    {
        type: 'FILE',
        path: 'views/About.vue',
        fileType: 'VUE',
        fileContent: `
<template>
  <div class="about">
    <h2>About This Project</h2>
    <p>
      This project demonstrates the Browser Build version of Vue compiler
      running in a GraalVM JS Context environment.
    </p>
    <ul>
      <li>✅ No Node.js dependencies</li>
      <li>✅ Pure JavaScript environment</li>
      <li>✅ Complete Vue SFC compilation</li>
      <li>✅ Support for multiple files and relative imports</li>
    </ul>
  </div>
</template>

<script setup>
// No logic needed for this simple component
</script>

<style scoped>
.about {
  padding: 20px;
}

ul {
  list-style: none;
  padding: 0;
}

li {
  padding: 10px;
  margin: 5px 0;
  background: #f5f5f5;
  border-radius: 4px;
}
</style>
        `.trim()
    }
]

// 自定义日志接口
const logger = {
    log: (...args) => console.log('[📝 Log]', ...args),
    error: (...args) => console.error('[❌ Error]', ...args),
    warn: (...args) => console.warn('[⚠️  Warn]', ...args),
    info: (...args) => console.info('[ℹ️  Info]', ...args)
}

// 编译选项
const options = {
    logger,
    obfuscate: false,  // 测试时不混淆，方便查看结果
    isProd: false,
    ssr: false
}

// 执行测试
async function runTest() {
    console.log('='.repeat(60))
    console.log('🚀 Browser Build 版本编译器测试')
    console.log('='.repeat(60))
    console.log()

    try {
        console.log('📦 项目文件:')
        projectNodes.forEach(node => {
            console.log(`  - ${node.path} (${node.fileType})`)
        })
        console.log()

        const startTime = Date.now()
        const result = await compileMultiFileProject(projectNodes, options)
        const duration = Date.now() - startTime

        if (result.success) {
            console.log('✅ 编译成功！')
            console.log(`⏱️  耗时: ${duration}ms`)
            console.log()

            console.log('📊 统计信息:')
            console.log(`  - 模块数量: ${Object.keys(result.modules || {}).length}`)
            console.log(`  - 依赖顺序: ${result.dependencies.length} 个文件`)
            console.log(`  - CSS 长度: ${result.compiledCss.length} 字符`)
            console.log(`  - 外部依赖: ${result.externalDependencies.join(', ')}`)
            console.log()

            console.log('📝 编译顺序:')
            result.dependencies.forEach((dep, index) => {
                console.log(`  ${index + 1}. ${dep}`)
            })
            console.log()

            console.log('💻 入口文件代码预览:')
            console.log('─'.repeat(60))
            console.log(result.esmModuleCode?.substring(0, 800))
            console.log('─'.repeat(60))
            console.log()

            console.log('🎨 CSS 预览:')
            console.log('─'.repeat(60))
            console.log(result.compiledCss?.substring(0, 600))
            console.log('─'.repeat(60))
            console.log()

            console.log('='.repeat(60))
            console.log('✅ 所有测试通过！')
            console.log('='.repeat(60))
        } else {
            console.error('❌ 编译失败:')
            result.errors.forEach(err => {
                console.error(`  [Line ${err.line}:${err.column}] ${err.message}`)
            })
        }
    } catch (error) {
        console.error('💥 测试失败:', error)
        console.error(error.stack)
    }
}

// 运行测试
runTest()
