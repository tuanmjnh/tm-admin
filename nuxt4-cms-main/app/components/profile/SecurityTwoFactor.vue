<script setup lang="ts">
const props = defineProps<{
  user?: any
}>()

const emit = defineEmits<{
  (e: 'update'): void
}>()

const { t } = useI18n()
const toast = useToast()

const totpEnabled = computed(() => !!props.user?.totpEnabled)

// Setup State
const setupModalOpen = ref(false)
const setupStep = ref<'scan' | 'recovery'>('scan')
const setupLoading = ref(false)
const setupQr = ref('')
const setupCode = ref('')
const recoveryCodes = ref<string[]>([])

// Disable State
const disableModalOpen = ref(false)
const disableLoading = ref(false)
const disableCode = ref('')

const openSetup = async () => {
  setupLoading.value = true
  setupCode.value = ''
  recoveryCodes.value = []
  setupStep.value = 'scan'

  try {
    const res = await $fetch<{ success: boolean; data: { qrDataUrl: string; otpauthUrl: string } }>(
      '/api/auth/totp/setup',
      { method: 'POST' }
    )
    setupQr.value = res.data.qrDataUrl
    setupModalOpen.value = true
  } catch (error: any) {
    toast.add({
      title: t('common.error'),
      description: error.message || t('error.server_error'),
      color: 'error'
    })
  } finally {
    setupLoading.value = false
  }
}

const verifySetup = async () => {
  if (setupCode.value.trim().length < 6 || setupLoading.value) return
  setupLoading.value = true

  try {
    const res = await $fetch<{ success: boolean; data: { recoveryCodes: string[] } }>(
      '/api/auth/totp/verify',
      {
        method: 'POST',
        body: { code: setupCode.value.trim() }
      }
    )
    recoveryCodes.value = res.data.recoveryCodes || []
    setupStep.value = 'recovery'
    emit('update')
  } catch (error: any) {
    toast.add({
      title: t('common.error'),
      description: error.data?.message || t('profile.invalidTotpCode'),
      color: 'error'
    })
  } finally {
    setupLoading.value = false
  }
}

const closeSetup = () => {
  setupModalOpen.value = false
  setupQr.value = ''
  setupCode.value = ''
  recoveryCodes.value = []
  setupStep.value = 'scan'
}

const copyRecoveryCodes = async () => {
  try {
    await navigator.clipboard.writeText(recoveryCodes.value.join('\n'))
    toast.add({
      title: t('profile.recoveryCopied'),
      color: 'success'
    })
  } catch (err) {
    toast.add({
      title: t('common.error'),
      color: 'error'
    })
  }
}

const onDisableTotp = async () => {
  if (!disableCode.value.trim() || disableLoading.value) return
  disableLoading.value = true

  try {
    await $fetch('/api/auth/totp/disable', {
      method: 'POST',
      body: { code: disableCode.value.trim() }
    })
    toast.add({
      title: t('profile.totpDisabled'),
      color: 'success'
    })
    disableModalOpen.value = false
    disableCode.value = ''
    emit('update')
  } catch (error: any) {
    toast.add({
      title: t('common.error'),
      description: error.data?.message || t('profile.invalidTotpCode'),
      color: 'error'
    })
  } finally {
    disableLoading.value = false
  }
}
</script>

<template>
  <UCard :ui="{ header: 'flex items-center justify-between' }">
    <template #header>
      <div class="flex items-center gap-2">
        <UIcon name="i-lucide-shield-check" class="size-5 text-primary" />
        <h3 class="text-lg font-semibold">{{ $t('profile.totpTitle') }}</h3>
        <UBadge :color="totpEnabled ? 'success' : 'neutral'" variant="subtle" size="sm">
          {{ totpEnabled ? $t('profile.totpOn') : $t('profile.totpOff') }}
        </UBadge>
      </div>
      <div>
        <UButton v-if="!totpEnabled" icon="i-lucide-shield" size="sm" color="primary" variant="soft"
          :label="$t('profile.totpEnable')" :loading="setupLoading" @click="openSetup" />
        <UButton v-else icon="i-lucide-shield-off" size="sm" color="error" variant="soft"
          :label="$t('profile.totpDisable')" @click="disableModalOpen = true" />
      </div>
    </template>

    <p class="text-sm text-gray-500 dark:text-gray-400">{{ $t('profile.totpDesc') }}</p>

    <!-- Setup Modal (Scan QR & Recovery Codes) -->
    <UModal v-model:open="setupModalOpen" :title="$t('profile.totpEnable')">
      <template #body>
        <div v-if="setupStep === 'scan'" class="space-y-4">
          <p class="text-sm text-gray-600 dark:text-gray-300">{{ $t('profile.totpScanDesc') }}</p>
          <div class="flex justify-center my-3">
            <img v-if="setupQr" :src="setupQr" :alt="$t('profile.totpQrAlt')"
              class="size-48 rounded-lg border border-gray-200 dark:border-gray-800 shadow-sm" />
          </div>
          <UFormField :label="$t('profile.totpCodeLabel')" required>
            <UInput v-model="setupCode" inputmode="numeric" maxlength="6"
              :placeholder="$t('profile.totpCodePlaceholder')"
              class="w-full text-center tracking-[0.4em] font-mono text-lg" size="lg" autofocus
              @keydown.enter.prevent="verifySetup" />
          </UFormField>
        </div>

        <div v-else class="space-y-4">
          <p class="text-sm text-gray-600 dark:text-gray-300">{{ $t('profile.recoveryDesc') }}</p>
          <ul class="grid grid-cols-2 gap-2 rounded-lg bg-gray-100 dark:bg-gray-800 p-3 font-mono text-sm border border-gray-200 dark:border-gray-700">
            <li v-for="code in recoveryCodes" :key="code" class="text-center font-medium">{{ code }}</li>
          </ul>
          <div class="flex justify-center">
            <UButton icon="i-lucide-copy" color="neutral" variant="soft" size="sm"
              :label="$t('profile.recoveryCopy')" @click="copyRecoveryCodes" />
          </div>
          <p class="text-xs text-amber-500 dark:text-amber-400 font-medium">{{ $t('profile.recoveryWarning') }}</p>
        </div>
      </template>

      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton color="neutral" variant="soft" :label="$t('common.cancel')" @click="closeSetup" />
          <UButton v-if="setupStep === 'scan'" color="primary" :label="$t('profile.totpVerify')"
            :loading="setupLoading" :disabled="setupCode.trim().length < 6" @click="verifySetup" />
          <UButton v-else color="primary" :label="$t('common.done')" @click="closeSetup" />
        </div>
      </template>
    </UModal>

    <!-- Disable Modal -->
    <UModal v-model:open="disableModalOpen" :title="$t('profile.totpDisable')">
      <template #body>
        <div class="space-y-4">
          <p class="text-sm text-gray-600 dark:text-gray-300">{{ $t('profile.totpDisableDesc') }}</p>
          <UFormField :label="$t('profile.totpCodeLabel')" required>
            <UInput v-model="disableCode" inputmode="numeric" maxlength="11"
              :placeholder="$t('profile.totpCodePlaceholder')"
              class="w-full text-center tracking-[0.4em] font-mono text-lg" size="lg" autofocus
              @keydown.enter.prevent="onDisableTotp" />
          </UFormField>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton color="neutral" variant="soft" :label="$t('common.cancel')"
            @click="disableModalOpen = false; disableCode = ''" />
          <UButton color="error" :label="$t('profile.totpDisable')" :loading="disableLoading"
            :disabled="!disableCode.trim()" @click="onDisableTotp" />
        </div>
      </template>
    </UModal>
  </UCard>
</template>
