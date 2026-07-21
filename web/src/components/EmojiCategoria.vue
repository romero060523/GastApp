<script setup>
defineProps({
  emoji: { type: String, default: '' },
  size: { type: String, default: 'md' }, // 'sm' | 'md'
});
</script>

<template>
  <span
    class="inline-flex shrink-0 items-center justify-center rounded-lg bg-surface-high"
    :class="size === 'sm' ? 'h-8 w-8 text-base' : 'h-10 w-10 text-xl'"
  >
    {{ emoji || '📦' }}
  </span>
</template>
