<template>
  <div class="app">
    <h1>Multi-File Vue Compiler Demo</h1>
    <HeaderComponent />
    <ContentComponent />
  </div>
</template>

<script setup>
import HeaderComponent from '../components/HeaderComponent.vue'
import ContentComponent from '../components/ContentComponent.vue'
</script>

<style scoped>
.app {
  padding: 20px;
  border: 2px solid #333;
  font-family: sans-serif;
}
</style>
