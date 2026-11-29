<script setup lang="ts">
const route = useRoute()
const localePath = useLocalePath()
</script>

<template>
  <CommerceOrdersDetails :id="(route.params.id as string)" @close="navigateTo(localePath('/commerce/orders'))" />
</template>
