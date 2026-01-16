# Simple App Example

This is a simple Vue application demonstrating the multi-file Vue compiler.

## Project Structure

```
simple-app/
├── src/
│   ├── main.js           # Entry point
│   └── App.vue           # Root component
└── components/
    ├── HeaderComponent.vue
    └── ContentComponent.vue
```

## Usage

To compile this example:

```javascript
import { compileMultiFileProject } from 'multi-file-vue-compiler'
import fs from 'fs'
import path from 'path'

const nodes = [
  {
    type: 'FILE',
    path: 'src/main.js',
    fileType: 'JS',
    fileContent: fs.readFileSync(path.join(__dirname, 'src/main.js'), 'utf-8'),
    isEntry: true
  },
  {
    type: 'FILE',
    path: 'src/App.vue',
    fileType: 'VUE',
    fileContent: fs.readFileSync(path.join(__dirname, 'src/App.vue'), 'utf-8')
  },
  {
    type: 'FILE',
    path: 'components/HeaderComponent.vue',
    fileType: 'VUE',
    fileContent: fs.readFileSync(path.join(__dirname, 'components/HeaderComponent.vue'), 'utf-8')
  },
  {
    type: 'FILE',
    path: 'components/ContentComponent.vue',
    fileType: 'VUE',
    fileContent: fs.readFileSync(path.join(__dirname, 'components/ContentComponent.vue'), 'utf-8')
  }
]

const result = compileMultiFileProject(nodes)
console.log(result)
```
