# 多文件 Vue 项目编译器

适用于 GraalVM JS Context 和浏览器环境的多文件 Vue 项目编译器。

## 核心特性

### 🎯 准确的 Import 解析
- 使用 **es-module-lexer** 进行准确的词法分析，替代不稳定的正则表达式
- 使用 **magic-string** 进行精确的代码替换
- 支持所有 ES Module 语法

### 📦 完整的 Import 支持
- ✅ 静态 import: `import { foo } from './module'`
- ✅ 动态 import: `import('./module')`（仅支持字符串字面量）
- ✅ Re-export: `export * from './module'`
- ✅ Named re-export: `export { foo } from './module'`
- ✅ Type imports: `import type { Foo } from './types'`

### 🔧 Import 去重
- 自动合并相同模块的多个 import 语句
- 避免重复 import 导致的潜在问题
- 确保 tree-shaking 行为可控

### 🎨 Vue SFC 完整支持
- 支持 `<script setup>` 和 Options API
- 完整的 Template 编译
- Scoped CSS 支持（自动注入 scopeId）
- CSS 提取和合并

### 📊 智能依赖管理
- 自动构建依赖图
- 拓扑排序确保编译顺序
- 正确处理循环依赖

## 方案说明

本项目使用 **Vue 编译器的 Browser Build 版本**（`@vue/compiler-sfc/dist/compiler-sfc.esm-browser.js`），这是一个无需 Node.js 依赖的纯 JavaScript 实现，完美契合 GraalVM 的 JS Context 环境。

### 为什么选择 Browser Build？

1. **无 Node.js 依赖**：不需要 `process`、`path`、`crypto` 等 Node.js 内置模块
2. **纯 JS 环境**：专门为浏览器和纯 JS 运行时（如 GraalVM）设计
3. **完整功能**：支持 Vue SFC 的完整编译功能
4. **ESM 格式**：使用现代 ES Modules，更易于集成

## 打包输出

- **开发版本**: `dist/vue-compiler-bundle.js` (~2.5MB)
- **生产版本**: `dist/vue-compiler-bundle.min.js` (~1.2MB)
- **格式**: ESM (ES Modules)
- **目标平台**: 浏览器和 GraalVM JS Context

## 多文件输出结构

编译器采用多文件输出模式，为每个源文件生成独立的编译模块。这种设计提供了更好的模块化和可维护性。

### 输出结构示例

假设有以下项目结构：
```
src/
├── main.js           # 入口文件
├── App.vue           # 根组件
└── components/
    ├── Header.vue    # 头部组件
    └── Content.vue   # 内容组件
```

编译后会生成：

```javascript
{
    success: true,
    entryPath: "src/main.js",
    esmModuleCode: "import 'src/main.js'",
    compiledJs: "import 'src/main.js'",
    modules: {
        "src/main.js": `
import { createApp } from 'vue'
import App from './App.vue'
const app = createApp(App)
app.mount('#app')
        `,
        "src/App.vue": `
export default {
    name: 'App',
    __scopeId: 'data-v-xxx',
    render() { /* ... */ }
}
        `,
        "src/components/Header.vue": `
export default {
    name: 'Header',
    __scopeId: 'data-v-yyy',
    render() { /* ... */ }
}
        `,
        "src/components/Content.vue": `
export default {
    name: 'Content',
    __scopeId: 'data-v-zzz',
    render() { /* ... */ }
}
        `
    },
    compiledCss: `
.app[data-v-xxx]{color:red}
.header[data-v-yyy]{font-size:16px}
.content[data-v-zzz]{padding:10px}
    `,
    styles: {
        "src/App.vue": `
.app[data-v-xxx]{color:red}
        `,
        "src/components/Header.vue": `
.header[data-v-yyy]{font-size:16px}
        `,
        "src/components/Content.vue": `
.content[data-v-zzz]{padding:10px}
        `
    },
    dependencies: [
        "src/App.vue",
        "src/components/Header.vue",
        "src/components/Content.vue",
        "src/main.js"
    ]
}
```

### 文件保存策略

在实际应用中，你需要将 `modules` 对象中的每个模块保存为独立的文件，并将 `styles` 对象中的每个 CSS 也保存为独立的文件：

```javascript
// 保存编译后的模块
const fs = require('fs')
const path = require('path')

// 1. 创建输出目录
const outputDir = 'output'
const modulesDir = path.join(outputDir, 'modules')
const stylesDir = path.join(outputDir, 'styles')

if (!fs.existsSync(modulesDir)) {
    fs.mkdirSync(modulesDir, { recursive: true })
}
if (!fs.existsSync(stylesDir)) {
    fs.mkdirSync(stylesDir, { recursive: true })
}

// 2. 保存 JS 模块
for (const [modulePath, code] of Object.entries(result.modules)) {
    const safeFilename = modulePath.replace(/\//g, '_') + '.js'
    const filePath = path.join(modulesDir, safeFilename)
    fs.writeFileSync(filePath, code, 'utf-8')
}

// 3. 保存 CSS 模块（按需加载）
const cssFiles = []
for (const [modulePath, cssCode] of Object.entries(result.styles)) {
    const safeFilename = modulePath.replace(/\//g, '_') + '.css'
    const filePath = path.join(stylesDir, safeFilename)
    fs.writeFileSync(filePath, cssCode, 'utf-8')
    cssFiles.push(safeFilename)
}

// 4. 保存入口代码
fs.writeFileSync(path.join(outputDir, 'entry.js'), result.esmModuleCode, 'utf-8')

// 5. 生成 HTML（包含所有 CSS 链接）
const cssLinks = cssFiles.map(file => `    <link rel="stylesheet" href="styles/${file}">`).join('\n')
const htmlContent = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <title>Vue App</title>
${cssLinks}
    <script type="importmap">
    {
        "imports": {
            "vue": "https://unpkg.com/vue@3/dist/vue.esm-browser.js",
            "src/": "./modules/"
        }
    }
    </script>
</head>
<body>
    <div id="app"></div>
    <script type="module" src="entry.js"></script>
</body>
</html>`
fs.writeFileSync(path.join(outputDir, 'index.html'), htmlContent, 'utf-8')
```

### CSS 按需加载

编译器支持 CSS 按模块拆分，每个 Vue 组件的样式会生成独立的 CSS 文件：

**优势**：
1. **按需加载**：只在需要时加载对应组件的样式
2. **缓存友好**：单个组件样式修改不影响其他组件的缓存
3. **调试方便**：可以单独查看每个组件的样式
4. **代码分割**：减少初始加载的 CSS 体积

**输出结构示例**：
```
output/
├── entry.js              # 入口文件
├── index.html            # HTML 文件
├── modules/              # JS 模块目录
│   ├── src_main.js
│   ├── src_App.vue.js
│   └── src_components_Header.vue.js
└── styles/               # CSS 模块目录（新增）
    ├── src_App.vue.css
    └── src_components_Header.vue.css
```

### ImportMap 配置

为了让浏览器正确解析模块路径，需要配置 ImportMap：

```html
<script type="importmap">
{
    "imports": {
        "vue": "https://unpkg.com/vue@3/dist/vue.esm-browser.js",
        "src/": "/output/src/"
    }
}
</script>
```

### 应用启动

使用入口代码启动应用：

```html
<script type="module" src="/output/entry.js"></script>
```

或者直接在 HTML 中：

```html
<script type="module">
    import 'src/main.js'
</script>
```

### 多文件输出的优势

1. **模块化**：每个文件独立编译，便于调试和维护
2. **按需加载**：支持动态 import，实现代码分割
3. **缓存友好**：单个文件修改不影响其他文件的缓存
4. **开发体验**：与源文件结构对应，易于理解
5. **CSS 按需加载**：每个组件的样式独立，减少初始加载体积
6. **样式隔离**：Scoped CSS 确保样式不会冲突

## 核心依赖

- `@vue/compiler-sfc`: Vue SFC 编译器
- `es-module-lexer`: 准确的 ES Module 词法分析器
- `magic-string`: 精确的代码字符串操作库
- `terser`: JavaScript 代码混淆和压缩工具

## 在 GraalVM 中使用

### Java 示例代码

```java
import org.graalvm.polyglot.*;

public class VueCompiler {
    public static void main(String[] args) {
        try (Context context = Context.newBuilder("js")
                .allowAllAccess(true)
                .build()) {

            // 读取打包后的 bundle（ESM 格式）
            String bundleCode = new String(
                Files.readAllBytes(Paths.get("dist/vue-compiler-bundle.js"))
            );

            // 方法 1: 直接 eval（适用于 ESM 模块）
            context.eval("js", bundleCode);

            // 获取编译函数（注意：ESM 模块的导出需要通过特定方式访问）
            // 对于 ESM 格式的 bundle，可以使用以下方式：
            Value compileFn = context.eval("js",
                "import('./dist/vue-compiler-bundle.js').then(m => m.compileMultiFileProject)"
            ).asValue();

            // 创建自定义日志接口（可选）
            Value logger = context.eval("js",
                "({ log: (...args) => console.log('[Custom]', ...args), " +
                " error: (...args) => console.error('[Custom]', ...args) })"
            );

            // 准备项目节点数据
            Value nodes = ...; // 你的项目节点数组

            // 调用编译函数（异步）
            Value options = context.eval("js", "({ logger })");
            Value resultPromise = compileFn.execute(nodes, options);

            // 等待异步结果
            Value result = resultPromise.asValue();

            // 处理编译结果
            boolean success = result.getMember("success").asBoolean();
            if (success) {
                // 获取入口代码
                String entryCode = result.getMember("esmModuleCode").asString();
                String entryPath = result.getMember("entryPath").asString();
                
                // 获取所有编译后的模块
                Value modules = result.getMember("modules");
                
                // 遍历所有模块
                System.out.println("编译成功！");
                System.out.println("入口文件: " + entryPath);
                System.out.println("入口代码:\n" + entryCode);
                System.out.println("\n编译的模块:");
                
                // 遍历 modules 对象的所有键值对
                for (String key : modules.getMemberKeys()) {
                    String moduleCode = modules.getMember(key).asString();
                    System.out.println("\n[" + key + "]:");
                    System.out.println(moduleCode);
                }
                
                // 获取编译后的 CSS（合并版本）
                String compiledCss = result.getMember("compiledCss").asString();
                System.out.println("\n编译的 CSS (合并版):\n" + compiledCss);
                
                // 获取按模块拆分的 CSS
                Value styles = result.getMember("styles");
                System.out.println("\n编译的 CSS (按模块拆分):");
                for (String key : styles.getMemberKeys()) {
                    String cssCode = styles.getMember(key).asString();
                    System.out.println("\n[" + key + "]:");
                    System.out.println(cssCode);
                }
                
                // 获取依赖列表
                Value dependencies = result.getMember("dependencies");
                System.out.println("\n依赖列表:");
                for (int i = 0; i < dependencies.getArraySize(); i++) {
                    System.out.println("  - " + dependencies.getArrayElement(i).asString());
                }
            } else {
                System.out.println("编译失败");
                Value errors = result.getMember("errors");
                for (int i = 0; i < errors.getArraySize(); i++) {
                    System.out.println("  - " + errors.getArrayElement(i).asString());
                }
            }
        }
    }
}
```

**注意**：由于打包后的 bundle 使用 ESM 格式，在 GraalVM 中使用时需要特别注意模块导入方式。如果遇到问题，可以考虑将打包格式改为 IIFE 或 UMD。

### JavaScript 示例代码

```javascript
// 在 GraalVM JS Context 或 Node.js 中使用
import { compileMultiFileProject } from './dist/vue-compiler-bundle.js'

// 自定义日志接口（可选）
const logger = {
    log: (...args) => console.log('[Custom Logger]', ...args),
    error: (...args) => console.error('[Custom Logger]', ...args),
    warn: (...args) => console.warn('[Custom Logger]', ...args),
    info: (...args) => console.info('[Custom Logger]', ...args)
}

// 项目节点数据
const nodes = [
    {
        type: 'FILE',
        path: 'src/main.js',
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
        path: 'src/App.vue',
        fileType: 'VUE',
        fileContent: `
<template>
  <div class="app">Hello World</div>
</template>

<script>
export default {
    name: 'App',
    data() {
        return { message: 'Hello' }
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

// 编译项目
async function compile() {
    const result = await compileMultiFileProject(nodes, { logger })
    
    if (result.success) {
        console.log('编译成功！')
        console.log('入口文件:', result.entryPath)
        console.log('入口代码:\n', result.esmModuleCode)
        console.log('\n编译的模块:')
        
        // 遍历所有编译后的模块
        for (const [path, code] of Object.entries(result.modules)) {
            console.log(`\n[${path}]:`)
            console.log(code)
        }
        
        console.log('\n编译的 CSS (合并版):\n', result.compiledCss)
        
        // 遍历按模块拆分的 CSS
        console.log('\n编译的 CSS (按模块拆分):')
        for (const [path, cssCode] of Object.entries(result.styles)) {
            console.log(`\n[${path}]:`)
            console.log(cssCode)
        }
        
        console.log('\n依赖列表:', result.dependencies)
    } else {
        console.log('编译失败')
        console.log('错误信息:', result.errors)
    }
}

compile()
```

## API 接口

### compileMultiFileProject(nodes, options)

编译多文件 Vue 项目。

#### 参数

- `nodes` (Array): 项目节点列表
  - `type` (String): 节点类型，必须是 'FILE'
  - `path` (String): 文件路径
  - `fileType` (String): 文件类型，'VUE' 或 'JS'
  - `fileContent` (String): 文件内容
  - `isEntry` (Boolean, 可选): 是否为入口文件（默认自动查找 main.js）

- `options` (Object, 可选): 编译选项
  - `logger` (Object, 可选): 日志接口
    - `log` (Function): 日志输出函数
    - `error` (Function): 错误输出函数
    - `warn` (Function): 警告输出函数
    - `info` (Function): 信息输出函数
  - `isProd` (Boolean, 可选): 是否为生产模式（默认: false）
  - `ssr` (Boolean, 可选): 是否为服务端渲染（默认: false）
  - `obfuscate` (Boolean, 可选): 是否混淆代码（默认: true）
  - `obfuscateOptions` (Object, 可选): Terser 混淆选项

#### 返回值

编译成功时返回：

```javascript
{
    success: true,
    // 入口代码（用于启动应用）
    esmModuleCode: "import 'src/main.js'",
    // 兼容字段，与 esmModuleCode 相同
    compiledJs: "import 'src/main.js'",
    // 所有编译后的模块（键为文件路径，值为编译后的代码）
    modules: {
        "src/main.js": "import { createApp } from 'vue'\nimport App from './App.vue'\n...",
        "src/App.vue": "export default { name: 'App', ... }",
        "src/components/Header.vue": "export default { name: 'Header', ... }"
    },
    // 合并后的 CSS 代码（兼容字段）
    compiledCss: ".app[data-v-xxx]{color:red}\n.header[data-v-yyy]{font-size:16px}",
    // 按模块拆分的 CSS（键为文件路径，值为对应的 CSS 代码）
    styles: {
        "src/App.vue": ".app[data-v-xxx]{color:red}",
        "src/components/Header.vue": ".header[data-v-yyy]{font-size:16px}"
    },
    // 依赖列表（按拓扑排序）
    dependencies: ["src/App.vue", "src/main.js", "src/components/Header.vue"],
    // 入口文件路径
    entryPath: "src/main.js"
}
```

编译失败时返回：

```javascript
{
    success: false,
    errors: [
        {
            line: 10,
            column: 5,
            message: "Error message here"
        }
    ]
}
```

**多文件输出说明**：

编译器会为每个源文件生成对应的编译后模块，所有模块存储在 `modules` 对象中：
- 键：源文件的相对路径（如 `src/App.vue`）
- 值：编译后的 ESM 代码

入口代码（`esmModuleCode`）是一个简单的 import 语句，用于启动应用：
```javascript
import 'src/main.js'
```

在实际使用中，你需要：
1. 将 `modules` 对象中的每个模块保存为独立的文件
2. 配置 ImportMap 将模块路径映射到文件位置
3. 使用入口代码启动应用

## 输入结构详解

### 完整的输入数据结构

编译器接受一个项目节点数组，每个节点代表一个源文件：

```javascript
const nodes = [
    {
        type: 'FILE',
        path: 'src/main.js',
        fileType: 'JS',
        fileContent: `import { createApp } from 'vue'
import App from './App.vue'

createApp(App).mount('#app')`,
        isEntry: true
    },
    {
        type: 'FILE',
        path: 'src/App.vue',
        fileType: 'VUE',
        fileContent: `<template>
  <div class="app">
    <HeaderComponent />
    <ContentComponent />
  </div>
</template>

<script setup>
import HeaderComponent from './components/HeaderComponent.vue'
import ContentComponent from './components/ContentComponent.vue'
</script>

<style scoped>
.app {
  padding: 20px;
  border: 2px solid #333;
}
</style>`
    },
    {
        type: 'FILE',
        path: 'src/components/HeaderComponent.vue',
        fileType: 'VUE',
        fileContent: `<template>
  <header class="header">
    <h1>{{ title }}</h1>
  </header>
</template>

<script>
export default {
  name: 'HeaderComponent',
  data() {
    return { title: 'My App' }
  }
}
</script>

<style scoped>
.header {
  background: #f0f0f0;
  padding: 10px;
}
</style>`
    },
    {
        type: 'FILE',
        path: 'src/components/ContentComponent.vue',
        fileType: 'VUE',
        fileContent: `<template>
  <div class="content">
    <p>{{ message }}</p>
  </div>
</template>

<script setup>
import { ref } from 'vue'
const message = ref('Hello World')
</script>

<style scoped>
.content {
  margin-top: 20px;
  padding: 10px;
  background: #fff;
}
</style>`
    }
]
```

### 字段说明

#### 必填字段

- **type** (String): 节点类型，必须是 `'FILE'`
- **path** (String): 文件路径，使用相对路径（如 `'src/App.vue'`）
- **fileType** (String): 文件类型
  - `'JS'`: JavaScript 文件
  - `'VUE'`: Vue 单文件组件
- **fileContent** (String): 文件的完整内容

#### 可选字段

- **isEntry** (Boolean): 是否为入口文件
  - 如果不指定，编译器会自动查找 `src/main.js`
  - 如果有多个入口文件，需要明确标记

### 支持的文件类型

#### 1. JavaScript 文件 (fileType: 'JS')

```javascript
{
    type: 'FILE',
    path: 'src/utils.js',
    fileType: 'JS',
    fileContent: `
export function formatDate(date) {
    return new Date(date).toLocaleDateString()
}

export const API_URL = 'https://api.example.com'
    `
}
```

#### 2. Vue 单文件组件 (fileType: 'VUE')

```javascript
{
    type: 'FILE',
    path: 'src/components/Button.vue',
    fileType: 'VUE',
    fileContent: `
<template>
  <button @click="handleClick" class="btn">
    {{ label }}
  </button>
</template>

<script setup>
import { ref } from 'vue'

const props = defineProps({
  label: {
    type: String,
    default: 'Click me'
  }
})

const emit = defineEmits(['click'])

function handleClick() {
  emit('click')
}
</script>

<style scoped>
.btn {
  padding: 10px 20px;
  background: #42b983;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}

.btn:hover {
  background: #3aa876;
}
</style>
    `
}
```

### 编译选项

```javascript
const options = {
    logger: {
        log: (...args) => console.log('[Compiler]', ...args),
        error: (...args) => console.error('[Compiler]', ...args),
        warn: (...args) => console.warn('[Compiler]', ...args),
        info: (...args) => console.info('[Compiler]', ...args)
    },
    isProd: false,
    ssr: false,
    obfuscate: true,
    obfuscateOptions: {
        mangle: true,
        compress: true
    }
}
```

## 输出结构详解

### 完整的输出数据结构

```javascript
{
    success: true,
    entryPath: "src/main.js",
    esmModuleCode: "import 'src/main.js'",
    compiledJs: "import 'src/main.js'",
    modules: {
        "src/main.js": `import { createApp } from 'vue'
import App from 'src/App.vue'
createApp(App).mount('#app')`,
        "src/App.vue": `export default {
  name: 'App',
  __scopeId: 'data-v-xxx',
  render(_ctx, _cache) {
    return _createElementVNode("div", { class: "app" }, [
      _createVNode(HeaderComponent),
      _createVNode(ContentComponent)
    ])
  }
}`,
        "src/components/HeaderComponent.vue": `export default {
  name: 'HeaderComponent',
  __scopeId: 'data-v-yyy',
  render(_ctx, _cache) {
    return _createElementVNode("header", { class: "header" }, [
      _createElementVNode("h1", null, _toDisplayString(_ctx.title), 1)
    ])
  }
}`,
        "src/components/ContentComponent.vue": `export default {
  name: 'ContentComponent',
  __scopeId: 'data-v-zzz',
  render(_ctx, _cache) {
    return _createElementVNode("div", { class: "content" }, [
      _createElementVNode("p", null, _toDisplayString(_ctx.message), 1)
    ])
  }
}`
    },
    compiledCss: `.app[data-v-xxx]{padding:20px;border:2px solid #333}
.header[data-v-yyy]{background:#f0f0f0;padding:10px}
.content[data-v-zzz]{margin-top:20px;padding:10px;background:#fff}`,
    styles: {
        "src/App.vue": `.app[data-v-xxx]{padding:20px;border:2px solid #333}`,
        "src/components/HeaderComponent.vue": `.header[data-v-yyy]{background:#f0f0f0;padding:10px}`,
        "src/components/ContentComponent.vue": `.content[data-v-zzz]{margin-top:20px;padding:10px;background:#fff}`
    },
    dependencies: [
        "src/App.vue",
        "src/components/HeaderComponent.vue",
        "src/components/ContentComponent.vue",
        "src/main.js"
    ]
}
```

### 字段说明

#### success (Boolean)
- 编译是否成功
- `true`: 编译成功
- `false`: 编译失败，查看 `errors` 字段

#### entryPath (String)
- 入口文件路径
- 通常是 `src/main.js`
- 用于启动应用

#### esmModuleCode (String)
- 入口代码，用于启动应用
- 通常是一个简单的 import 语句
- 示例: `import 'src/main.js'`

#### compiledJs (String)
- 兼容字段，与 `esmModuleCode` 相同
- 保留用于向后兼容

#### modules (Object)
- 所有编译后的模块
- 键: 源文件路径（如 `'src/App.vue'`）
- 值: 编译后的 ESM 代码

**Vue 组件编译后的特点**:
- 包含 `__scopeId` 属性（用于 scoped CSS）
- 包含 `render` 函数（编译后的模板）
- 导出为默认导出

#### compiledCss (String)
- 合并后的所有 CSS 代码
- 所有组件的样式合并在一起
- 保留用于向后兼容

#### styles (Object)
- 按模块拆分的 CSS
- 键: 源文件路径（如 `'src/App.vue'`）
- 值: 该组件的 CSS 代码
- 支持 CSS 按需加载

#### dependencies (Array)
- 依赖列表（按拓扑排序）
- 确保依赖的模块先编译
- 用于构建正确的加载顺序

### 错误输出结构

```javascript
{
    success: false,
    errors: [
        {
            path: 'src/App.vue',
            line: 10,
            column: 5,
            message: 'Unexpected token <'
        }
    ]
}
```

## 最佳实践

### 1. 项目结构组织

#### 推荐的项目结构

```
project/
├── src/
│   ├── main.js              # 入口文件
│   ├── App.vue              # 根组件
│   ├── assets/              # 静态资源
│   │   ├── styles/
│   │   └── images/
│   ├── components/          # 公共组件
│   │   ├── Header.vue
│   │   └── Footer.vue
│   ├── views/               # 页面组件
│   │   ├── Home.vue
│   │   └── About.vue
│   ├── composables/         # 组合式函数
│   │   └── useAuth.js
│   └── utils/               # 工具函数
│       └── helpers.js
└── package.json
```

#### 文件命名规范

- **组件文件**: 使用 PascalCase（如 `HeaderComponent.vue`）
- **工具文件**: 使用 camelCase（如 `formatDate.js`）
- **页面文件**: 使用 PascalCase（如 `HomePage.vue`）

### 2. 编译流程最佳实践

#### 完整的编译流程

```javascript
import { compileMultiFileProject } from './dist/vue-compiler-bundle.js'
import fs from 'fs'
import path from 'path'

async function buildProject() {
    const outputDir = 'output'
    const modulesDir = path.join(outputDir, 'modules')
    const stylesDir = path.join(outputDir, 'styles')

    // 1. 创建输出目录
    if (!fs.existsSync(modulesDir)) {
        fs.mkdirSync(modulesDir, { recursive: true })
    }
    if (!fs.existsSync(stylesDir)) {
        fs.mkdirSync(stylesDir, { recursive: true })
    }

    // 2. 读取源文件
    const nodes = readSourceFiles('src')

    // 3. 编译项目
    const result = await compileMultiFileProject(nodes, {
        logger: {
            log: (...args) => console.log('[Build]', ...args),
            error: (...args) => console.error('[Build]', ...args)
        },
        isProd: process.env.NODE_ENV === 'production'
    })

    if (!result.success) {
        console.error('编译失败:', result.errors)
        process.exit(1)
    }

    // 4. 保存编译后的模块
    for (const [modulePath, code] of Object.entries(result.modules)) {
        const safeFilename = modulePath.replace(/\//g, '_') + '.js'
        const filePath = path.join(modulesDir, safeFilename)
        fs.writeFileSync(filePath, code, 'utf-8')
    }

    // 5. 保存 CSS 模块
    const cssFiles = []
    for (const [modulePath, cssCode] of Object.entries(result.styles)) {
        const safeFilename = modulePath.replace(/\//g, '_') + '.css'
        const filePath = path.join(stylesDir, safeFilename)
        fs.writeFileSync(filePath, cssCode, 'utf-8')
        cssFiles.push(safeFilename)
    }

    // 6. 保存入口代码
    fs.writeFileSync(
        path.join(outputDir, 'entry.js'),
        result.esmModuleCode,
        'utf-8'
    )

    // 7. 生成 HTML
    const htmlContent = generateHTML(cssFiles, result.modules)
    fs.writeFileSync(
        path.join(outputDir, 'index.html'),
        htmlContent,
        'utf-8'
    )

    console.log('✅ 构建完成！')
}

function readSourceFiles(dir) {
    const nodes = []
    const files = getAllFiles(dir)

    for (const file of files) {
        const relativePath = path.relative(dir, file)
        const ext = path.extname(file)
        
        let fileType
        if (ext === '.vue') {
            fileType = 'VUE'
        } else if (ext === '.js' || ext === '.mjs') {
            fileType = 'JS'
        } else {
            continue
        }

        const content = fs.readFileSync(file, 'utf-8')
        const isEntry = relativePath === 'main.js'

        nodes.push({
            type: 'FILE',
            path: path.join('src', relativePath),
            fileType,
            fileContent: content,
            isEntry
        })
    }

    return nodes
}

function generateHTML(cssFiles, modules) {
    const cssLinks = cssFiles
        .map(file => `    <link rel="stylesheet" href="styles/${file}">`)
        .join('\n')

    const importMapEntries = Object.keys(modules).map(modulePath => {
        const safeFilename = modulePath.replace(/\//g, '_') + '.js'
        return `        "${modulePath}": "./modules/${safeFilename}"`
    }).join(',\n')

    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Vue App</title>
${cssLinks}
    <script type="importmap">
    {
        "imports": {
            "vue": "https://unpkg.com/vue@3/dist/vue.esm-browser.js",
${importMapEntries}
        }
    }
    </script>
</head>
<body>
    <div id="app"></div>
    <script type="module" src="entry.js"></script>
</body>
</html>`
}

buildProject()
```

### 3. Import 使用最佳实践

#### 使用绝对路径

```javascript
// ❌ 不推荐：相对路径
import Button from '../components/Button.vue'

// ✅ 推荐：绝对路径（编译后会自动处理）
import Button from 'src/components/Button.vue'
```

#### 按需导入

```javascript
// ❌ 不推荐：导入整个库
import * as _ from 'lodash'

// ✅ 推荐：按需导入
import { debounce, throttle } from 'lodash-es'
```

#### 使用类型导入

```javascript
// ✅ 推荐：使用 type 关键字导入类型
import type { Ref } from 'vue'
import { ref } from 'vue'
```

### 4. CSS 最佳实践

#### 使用 Scoped CSS

```vue
<template>
  <div class="card">
    <h2 class="card__title">{{ title }}</h2>
    <p class="card__content">{{ content }}</p>
  </div>
</template>

<style scoped>
.card {
  border: 1px solid #ddd;
  border-radius: 8px;
  padding: 16px;
}

.card__title {
  font-size: 18px;
  margin-bottom: 8px;
}

.card__content {
  color: #666;
}
</style>
```

#### CSS 变量

```vue
<template>
  <div class="button">
    {{ label }}
  </div>
</template>

<style scoped>
.button {
  --primary-color: #42b983;
  --hover-color: #3aa876;
  
  background: var(--primary-color);
  color: white;
  padding: 10px 20px;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}

.button:hover {
  background: var(--hover-color);
}
</style>
```

### 5. 性能优化建议

#### 代码分割

```javascript
// 使用动态 import 实现代码分割
const AsyncComponent = defineAsyncComponent(() => 
    import('./components/AsyncComponent.vue')
)
```

#### 懒加载 CSS

```javascript
// 只在需要时加载 CSS
if (needStyles) {
    import('./styles/theme.css')
}
```

#### 压缩代码

```javascript
const options = {
    isProd: true,
    obfuscate: true,
    obfuscateOptions: {
        mangle: true,
        compress: {
            drop_console: true,
            drop_debugger: true
        }
    }
}
```

### 6. 错误处理最佳实践

#### 完整的错误处理

```javascript
async function compileWithRetry(nodes, options, maxRetries = 3) {
    let lastError

    for (let i = 0; i < maxRetries; i++) {
        try {
            const result = await compileMultiFileProject(nodes, options)
            
            if (result.success) {
                return result
            } else {
                throw new Error(result.errors.join('\n'))
            }
        } catch (error) {
            lastError = error
            console.warn(`编译失败，重试 ${i + 1}/${maxRetries}`)
            await new Promise(resolve => setTimeout(resolve, 1000 * (i + 1)))
        }
    }

    throw lastError
}
```

### 7. 调试技巧

#### 使用日志

```javascript
const options = {
    logger: {
        log: (...args) => console.log('[Compiler]', ...args),
        error: (...args) => console.error('[Compiler]', ...args),
        warn: (...args) => console.warn('[Compiler]', ...args),
        info: (...args) => console.info('[Compiler]', ...args)
    }
}
```

#### 检查依赖图

```javascript
const result = await compileMultiFileProject(nodes, options)

console.log('依赖顺序:')
result.dependencies.forEach((dep, index) => {
    console.log(`${index + 1}. ${dep}`)
})
```

### 8. 部署建议

#### 使用 CDN

```html
<script type="importmap">
{
    "imports": {
        "vue": "https://unpkg.com/vue@3/dist/vue.esm-browser.js"
    }
}
</script>
```

#### 配置缓存策略

```javascript
// 在文件名中添加 hash
const hash = crypto.createHash('md5').update(code).digest('hex').substring(0, 8)
const filename = `${modulePath.replace(/\//g, '_')}.${hash}.js`
```

#### 使用 Service Worker

```javascript
// 注册 Service Worker 实现离线缓存
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js')
}
```

## 核心功能详解

### 1. Import 解析与重写

#### 使用 es-module-lexer
- 准确解析所有类型的 import 语句
- 支持 import type、re-export 等高级语法
- 避免正则表达式的误判

#### 路径重写
- 将相对路径 `import X from './Comp.vue'` 重写为绝对路径 `import X from 'src/Comp.vue'`
- 支持动态 import 的路径重写
- 自动处理 re-export 的路径

#### Import 去重
- 合并相同模块的多个 import
- 例如：
  ```javascript
  // 合并前
  import { a } from 'vue'
  import { b } from 'vue'
  
  // 合并后
  import { a, b } from 'vue'
  ```
- 避免重复 import 导致的潜在问题

### 2. 动态 Import 支持

#### 支持的格式
```javascript
// ✅ 支持：字符串字面量
import('./module.js')

// ❌ 不支持：模板字符串
import(`./${name}.js`)

// ❌ 不支持：变量
import(modulePath)
```

#### 限制说明
- 仅支持字符串字面量的动态 import
- 不支持模板字符串和变量
- 如果需要更强大的支持，建议使用 AST 解析器（如 acorn 或 babel）

### 3. Vue SFC 编译

#### Script 编译
- 支持 `<script setup>` 和 Options API
- 自动处理组件元数据
- 注入 `__scopeId` 和 `render` 函数

#### Template 编译
- 完整的 Vue 3 模板编译
- 自动生成 render 函数
- 支持 scoped CSS 的 scopeId 注入

#### Style 编译
- 支持 scoped CSS
- 自动提取和合并样式
- 生成独立的 CSS 文件

### 4. 依赖图构建

#### 自动构建依赖图
- 解析所有 import 和 re-export
- 构建完整的依赖关系
- 检测循环依赖

#### 拓扑排序
- 确保正确的编译顺序
- 依赖的模块先编译
- 避免未定义引用

### 5. 入口文件处理

#### 自动查找入口
- 优先查找 `src/main.js`
- 支持显式标记 `isEntry`
- 确保入口文件有副作用（执行 `createApp().mount()`）

#### 入口代码生成
```javascript
// 生成的入口代码
import 'src/main.js'
```

## 重新打包

```bash
npm run build
```

## 测试

### 运行基础测试
```bash
node test-compiler.js
```

### 测试 re-export 和 import type
```bash
node test-reexport.js
```

### 测试 import 去重
```bash
node test-import-dedup.js
```

### 测试 template imports
```bash
node test-template-imports.js
```

## 项目结构

```
multi-file-Vue/
├── multiFileCompiler.js      # 核心编译器实现
├── build.js                   # 打包脚本
├── test-compiler.js           # 基础测试
├── test-reexport.js           # re-export 测试
├── test-import-dedup.js       # import 去重测试
├── test-template-imports.js   # template imports 测试
├── package.json               # 项目配置
├── README.md                  # 项目文档
└── dist/                      # 打包输出
    ├── vue-compiler-bundle.js      # 开发版本
    └── vue-compiler-bundle.min.js  # 生产版本
```

## 技术亮点

### 1. 业界标准的工具链
- **es-module-lexer**: Vite、Rollup 等工具使用的词法分析器
- **magic-string**: Rollup 使用的代码操作库
- **@vue/compiler-sfc**: Vue 官方编译器

### 2. 准确性和可靠性
- 使用 es-module-lexer 替代不稳定的正则表达式
- 精确的代码替换，避免误判
- 完整的语法支持

### 3. 完善的错误处理
- 循环依赖检测
- 编译错误提示
- 详细的日志输出

### 4. 性能优化
- Import 去重减少代码体积
- 拓扑排序优化编译顺序
- 代码混淆和压缩

## 注意事项

1. **Browser Build 版本**：使用 Vue 编译器的浏览器版本，无需 Node.js 依赖
2. **ESM 格式**：打包后的文件使用 ES Modules 格式
3. **日志输出**：可以通过 `options.logger` 自定义
4. **相对路径解析**：支持相对路径 import 的解析和改写
5. **依赖图构建**：自动构建依赖图并进行拓扑排序
6. **完整 SFC 支持**：支持编译 Vue SFC 文件（包含 template、script、style）
7. **入口文件**：必须包含 `main.js` 或显式标记入口文件
8. **动态 import**：仅支持字符串字面量格式

## 编译选项

### options.obfuscate (Boolean, 默认: true)

是否对编译后的代码进行混淆（使用 terser）。在 GraalVM 环境中，建议开启混淆以避免某些兼容性问题。

### options.obfuscateOptions (Object, 可选)

混淆选项，详见 [terser 文档](https://terser.org/docs/api-reference/)。

### options.isProd (Boolean, 默认: false)

是否为生产模式。

### options.ssr (Boolean, 默认: false)

是否为服务端渲染模式。

## 常见问题

### Q: 为什么使用 es-module-lexer 而不是正则表达式？

A: 正则表达式无法准确处理 JavaScript 的各种语法情况，例如：
- 注释中的 import
- 字符串中的 import
- 复杂的 import 语法

es-module-lexer 是业界标准的 ES Module 词法分析器，被 Vite、Rollup 等工具广泛使用，能够准确解析所有类型的 import 语句。

### Q: 为什么需要 import 去重？

A: 虽然 90% 场景下现代浏览器允许重复 import，但这不是规范保证。极端情况下可能导致：
- tree-shaking 行为不可控
- 代码体积增大
- 潜在的兼容性问题

import 去重确保了代码的健壮性和可维护性。

### Q: 动态 import 有什么限制？

A: 当前实现使用正则表达式匹配动态 import，因此有以下限制：
- 仅支持字符串字面量：`import('./module.js')`
- 不支持模板字符串：`import(\`./\${name}.js\`)`
- 不支持变量：`import(modulePath)`

如果需要更强大的支持，建议使用 AST 解析器（如 acorn 或 babel）。

## 许可证

MIT
