<template>
  <div class="content">
    <ul>
      <li v-for="(item, index) in items" :key="index">{{ item }}</li>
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
  border: 1px dashed #ccc;
  padding: 10px;
}
li {
  color: #2e7d32;
  margin: 5px 0;
}
</style>
