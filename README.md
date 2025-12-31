# 多文件 Vue 项目编译器 - GraalVM Bundle

适用于 GraalVM JS Context 的多文件 Vue 项目编译器。

## 打包输出

- **输出文件**: `dist/bundle.js`
- **文件大小**: ~2.2MB
- **格式**: CommonJS (CJS)
- **目标平台**: Node.js 18+

## 在 GraalVM 中使用

### Java 示例代码

```java
import org.graalvm.polyglot.*;

public class VueCompiler {
    public static void main(String[] args) {
        try (Context context = Context.newBuilder("js")
                .allowAllAccess(true)
                .build()) {
            
            // 读取打包后的 bundle
            String bundleCode = new String(
                Files.readAllBytes(Paths.get("dist/bundle.js"))
            );
            
            // 执行 bundle 代码
            context.eval("js", bundleCode);
            
            // 获取编译函数
            Value compileFn = context.getBindings("js")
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

### JavaScript 示例代码

```javascript
// 在 GraalVM JS Context 中使用
const fs = require('fs');

// 加载 bundle
const bundleCode = fs.readFileSync('dist/bundle.js', 'utf8');
eval(bundleCode);

// 使用编译器
const { compileMultiFileProject } = global;

// 自定义日志接口（可选）
const logger = {
    log: (...args) => console.log('[Custom Logger]', ...args),
    error: (...args) => console.error('[Custom Logger]', ...args),
    warn: (...args) => console.warn('[Custom Logger]', ...args),
    info: (...args) => console.info('[Custom Logger]', ...args)
};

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
];

// 编译项目
const result = compileMultiFileProject(nodes, { logger });

console.log('编译结果:', result);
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

- `@vue/compiler-sfc`: Vue SFC 编译器

以下模板引擎依赖被标记为外部依赖（运行时可选）：
- velocityjs, dustjs-linkedin, atpl, liquor, twig, swig, razor, ejs, eco, jade, haml, haml-coffee, whiskers, hogan.js, handlebars, mustache, underscore, lodash, walrus, hamlet, templayed, bracket, dot, ractive, htmling, plates, toffee, mote, qejs, squirrelly, twing, teacup/lib/express, coffee-script, marko, slm, pug, nunjucks, just, vash, mold, ect, jazz, jqtpl, whiskers, hamljs, hogan.js, handlebars, mustache, underscore, lodash, walrus, hamlet, templayed, bracket, dot, ractive, htmling, plates, toffee, mote, qejs, bracket-template, babel-core, react-dom/server, react

## 注意事项

1. 此 bundle 专为 GraalVM JS Context 设计，使用 CommonJS 格式
2. 日志输出可以通过 `options.logger` 自定义
3. 支持相对路径 import 的解析和改写
4. 自动构建依赖图并进行拓扑排序
5. 支持编译 Vue SFC 文件（包含 template、script、style）
