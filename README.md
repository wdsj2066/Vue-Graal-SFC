# Multi-File Vue Compiler

适用于 GraalVM JS Context 和浏览器环境的多文件 Vue 项目编译器。

## 项目结构

```
multi-file-vue-compiler/
├── src/                      # 源代码目录
│   ├── index.js             # 入口文件
│   └── multiFileCompiler.js # 核心编译器
├── scripts/                 # 构建脚本
│   ├── build.js            # 打包脚本
│   └── cli.js              # CLI 工具
├── test/                    # 测试文件
│   └── test-compiler.js    # 编译器测试
├── examples/                # 示例项目
│   └── simple-app/         # 简单示例
├── dist/                   # 构建输出
│   ├── vue-compiler-bundle.js
│   └── vue-compiler-bundle.min.js
├── package.json
├── README.md
└── LICENSE
```

## 快速开始

### 安装

```bash
npm install multi-file-vue-compiler
```

### 基本使用

```javascript
import { compileMultiFileProject } from 'multi-file-vue-compiler'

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
  <div class="app">Hello World</div>
</template>
<script>
export default { name: 'App' }
</script>
<style scoped>
.app { color: red; }
</style>`
  }
]

const result = compileMultiFileProject(nodes)
console.log(result)
```

## 核心特性

### 准确的 Import 解析
- 使用 **es-module-lexer** 进行准确的词法分析，替代不稳定的正则表达式
- 使用 **magic-string** 进行精确的代码替换
- 支持所有 ES Module 语法

### 完整的 Import 支持
- 静态 import: `import { foo } from './module'`
- 动态 import: `import('./module')`（仅支持字符串字面量）
- Re-export: `export * from './module'`
- Named re-export: `export { foo } from './module'`
- Type imports: `import type { Foo } from './types'`

### Import 去重
- 自动合并相同模块的多个 import 语句
- 避免重复 import 导致的潜在问题
- 确保 tree-shaking 行为可控

### Vue SFC 完整支持
- 支持 `<script setup>` 和 Options API
- 完整的 Template 编译
- Scoped CSS 支持（自动注入 scopeId）
- CSS 提取和合并

### 智能依赖管理
- 自动构建依赖图
- 拓扑排序确保编译顺序
- 正确处理循环依赖

## 开发

### 安装依赖

```bash
npm install
```

### 运行测试

```bash
npm test
```

### 构建项目

```bash
npm run build
```

### 清理输出

```bash
npm run clean
```

## 打包输出

- **开发版本**: `dist/vue-compiler-bundle.js` (~2.5MB)
- **生产版本**: `dist/vue-compiler-bundle.min.js` (~1.2MB)
- **格式**: IIFE (立即调用函数表达式)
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

            // 读取打包后的 bundle（IIFE 格式）
            String bundleCode = new String(
                Files.readAllBytes(Paths.get("dist/vue-compiler-bundle.min.js"))
            );

            // 执行 bundle 代码，会创建 VueCompiler 全局对象
            context.eval("js", bundleCode);

            // 获取编译函数
            Value compileFn = context.getBindings("js")
                .getMember("VueCompiler")
                .getMember("compileMultiFileProject");

            // 创建自定义日志接口（可选）
            Value logger = context.eval("js",
                "({ log: (...args) => console.log('[Custom]', ...args), " +
                " error: (...args) => console.error('[Custom]', ...args) })"
            );

            // 准备项目节点数据
            Value nodes = ...; // 你的项目节点数组

            // 调用编译函数
            Value options = context.eval("js", "({ logger })");
            Value result = compileFn.execute(nodes, options);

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

### JavaScript 示例代码

```javascript
// 在 GraalVM JS Context 或 Node.js 中使用
import { compileMultiFileProject } from './src/index.js'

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
    const result = compileMultiFileProject(nodes, { logger })
    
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

## 示例项目

查看 `examples/simple-app` 目录获取完整示例项目。

## 许可证

MIT

## 贡献

欢迎提交 Issue 和 Pull Request！
