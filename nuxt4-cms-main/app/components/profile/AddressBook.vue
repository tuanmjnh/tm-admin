<script setup lang="ts">
const props = defineProps<{ addresses?: any[] }>()
const emit = defineEmits(['update'])

// Local state to avoid mutating props directly before save
const localAddresses = ref([...(props.addresses || [])])

watch(() => props.addresses, (newVal) => {
  localAddresses.value = [...(newVal || [])]
})

const { updateCustomerProfile } = useAuth()

/**
 * Update Address Book
 *
 * CUSTOMER FIELD: addresses
 * - This field is stored in the Customer model
 * - Using updateCustomerProfile ensures that if the user handles
 *   doesn't have a Customer profile yet, one will be AUTO-CREATED.
 */
async function onUpdate(newAddresses: any[]) {
  // Update local state first
  localAddresses.value = newAddresses
  try {
    await updateCustomerProfile({ addresses: newAddresses })
    // Emit update so parent can refresh the full user object if needed
    emit('update')
  } catch (error: any) {
    // Error handled in store
  }
}
</script>

<template>
  <LazySharedAddressList :model-value="localAddresses" @update:model-value="onUpdate" />
</template>
