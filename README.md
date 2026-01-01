# 多文件 Vue 项目编译器 - Browser Build 版本

适用于 GraalVM JS Context 和浏览器环境的多文件 Vue 项目编译器。

## 方案说明

本项目使用 **Vue 编译器的 Browser Build 版本**（`@vue/compiler-sfc/dist/compiler-sfc.esm-browser.js`），这是一个无需 Node.js 依赖的纯 JavaScript 实现，完美契合 GraalVM 的 JS Context 环境。

### 为什么选择 Browser Build？

1. **无 Node.js 依赖**：不需要 `process`、`path`、`crypto` 等 Node.js 内置模块
2. **纯 JS 环境**：专门为浏览器和纯 JS 运行时（如 GraalVM）设计
3. **完整功能**：支持 Vue SFC 的完整编译功能
4. **ESM 格式**：使用现代 ES Modules，更易于集成

## 打包输出

- **开发版本**: `dist/bundle.js` (~2.3MB)
- **生产版本**: `dist/bundle.min.js` (~1.2MB)
- **格式**: ESM (ES Modules)
- **目标平台**: 浏览器和 GraalVM JS Context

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
                Files.readAllBytes(Paths.get("dist/bundle.js"))
            );

            // 方法 1: 直接 eval（适用于 ESM 模块）
            context.eval("js", bundleCode);

            // 获取编译函数（注意：ESM 模块的导出需要通过特定方式访问）
            // 对于 ESM 格式的 bundle，可以使用以下方式：
            Value compileFn = context.eval("js",
                "import('./dist/bundle.js').then(m => m.compileMultiFileProject)"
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
                String compiledJs = result.getMember("compiledJs").asString();
                String compiledCss = result.getMember("compiledCss").asString();
                System.out.println("编译成功！");
            } else {
                System.out.println("编译失败");
            }
        }
    }
}
```

**注意**：由于打包后的 bundle 使用 ESM 格式，在 GraalVM 中使用时需要特别注意模块导入方式。如果遇到问题，可以考虑将打包格式改为 IIFE 或 UMD。

### JavaScript 示例代码

```javascript
// 在 GraalVM JS Context 或 Node.js 中使用
import { compileMultiFileProject } from './dist/bundle.js'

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
        path: 'main.js',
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
        path: 'App.vue',
        fileType: 'VUE',
        fileContent: `
<template>
  <div>Hello World</div>
</template>

<script>
export default {
  name: 'App'
}
</script>

<style scoped>
div {
  color: red;
}
</style>
        `
    }
]

// 编译项目
async function compile() {
    const result = await compileMultiFileProject(nodes, { logger })
    console.log('编译结果:', result)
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
  - `isEntry` (Boolean, 可选): 是否为入口文件

- `options` (Object, 可选): 编译选项
  - `logger` (Object, 可选): 日志接口
    - `log` (Function): 日志输出函数
    - `error` (Function): 错误输出函数
    - `warn` (Function): 警告输出函数
    - `info` (Function): 信息输出函数
  - `isProd` (Boolean, 可选): 是否为生产模式
  - `ssr` (Boolean, 可选): 是否为服务端渲染

#### 返回值

```javascript
{
    success: true,
    esmModuleCode: "import 'main.js'",
    compiledJs: "import 'main.js'",
    compiledCss: ".div[data-v-xxx]{color:red}",
    sourceMap: null,
    dependencies: ["App.vue", "main.js"],
    styles: [".div[data-v-xxx]{color:red}"],
    externalDependencies: ["vue"],
    modules: {
        "main.js": "import { createApp } from 'vue'...",
        "App.vue": "export default { ... }"
    }
}
```

## 重新打包

```bash
npm run build
```

## 依赖说明

打包后的 bundle 包含了以下核心依赖：

- `@vue/compiler-sfc/dist/compiler-sfc.esm-browser.js`: Vue SFC 编译器的 Browser Build 版本
- `terser`: JavaScript 代码混淆和压缩工具

**Browser Build 版本的优势**：
- 无需 Node.js 内置模块（`process`、`path`、`crypto` 等）
- 专为浏览器和纯 JS 运行时设计
- 完整的 Vue SFC 编译功能
- 更小的运行时开销

## 注意事项

1. **Browser Build 版本**：使用 Vue 编译器的浏览器版本，无需 Node.js 依赖
2. **ESM 格式**：打包后的文件使用 ES Modules 格式
3. **日志输出**：可以通过 `options.logger` 自定义
4. **相对路径解析**：支持相对路径 import 的解析和改写
5. **依赖图构建**：自动构建依赖图并进行拓扑排序
6. **完整 SFC 支持**：支持编译 Vue SFC 文件（包含 template、script、style）

## 编译选项

### options.obfuscate (Boolean, 默认: true)

是否对编译后的代码进行混淆（使用 terser）。在 GraalVM 环境中，建议开启混淆以避免某些兼容性问题。

### options.obfuscateOptions (Object, 可选)

混淆选项，详见 [terser 文档](https://terser.org/docs/api-reference/)。

### options.isProd (Boolean, 默认: false)

是否为生产模式。

### options.ssr (Boolean, 默认: false)

是否为服务端渲染模式。
