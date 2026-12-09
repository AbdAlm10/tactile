<script setup>
import { ref } from 'vue'
const count = ref(0)
const plans = [{ name: 'Starter' }, { name: 'Pro' }]
</script>

<template>
  <main style="padding: 48px">
    <h1 class="title">Hello from Vue</h1>
    <p>Static paragraph in Vue.</p>
    <button @click="count++">Clicked {{ count }} times</button>
    <ul>
      <li v-for="p in plans" :key="p.name">{{ p.name }}</li>
    </ul>
  </main>
</template>

<style scoped>
.title { color: #1e293b; }
</style>
