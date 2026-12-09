<script>
  let count = $state(0)
</script>

<main class="p-12">
  <h1 class="text-4xl font-bold text-slate-900">Hello from Svelte</h1>
  <p class="mt-4 text-slate-600">Static paragraph in Svelte.</p>
  {#if count < 100}
    <button class="mt-6 rounded bg-orange-500 px-4 py-2 text-white" onclick={() => count++}>Clicked {count}</button>
  {/if}
</main>
