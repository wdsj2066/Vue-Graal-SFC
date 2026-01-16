<template>
  <header class="header">
    <h2>{{ title }}</h2>
  </header>
</template>

<script>
export default {
  name: 'HeaderComponent',
  data() {
    return { title: 'Welcome to Vue Compiler' }
  }
}
</script>

<style scoped>
.header {
  background-color: #e0f7fa;
  padding: 15px;
  border-radius: 8px;
  margin-bottom: 20px;
}
h2 {
  color: #006064;
  margin: 0;
}
</style>
