<script setup lang="ts">
const route = useRoute()
const localePath = useLocalePath()
const id = route.params.id as string

const onUpdated = () => {
  // refresh logic if needed, but OrderDetails handles its own state
}
</script>

<template>
  <InventoryPurchaseOrdersOrderDetails :id="id" @close="navigateTo(localePath('/inventory/purchase-orders'))"
    @updated="onUpdated" />
</template>
