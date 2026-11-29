<script setup lang="ts">
import { z } from 'zod'
import type { FormSubmitEvent, AuthFormField } from '@nuxt/ui'
definePageMeta({ layout: 'auth' })
const localePath = useLocalePath()
const { login, verifyTotp, passkeyLogin } = useAuth()
const { formatDate } = useDateTime()
const loading = ref(false)
const passkeyLoading = ref(false)
const appConfig = useAppConfig()

const totpChallenge = ref<any | null>(null)
const totpCode = ref('')

const fields = computed<AuthFormField[]>(() => [{
  name: 'usernameOrEmail',
  type: 'text',
  label: $t('users.usernameOrEmail'),
  placeholder: $t('users.usernameOrEmail'),
  required: true
}, {
  name: 'password',
  label: $t('users.password'),
  type: 'password',
  placeholder: $t('users.password'),
  required: true
}, {
  name: 'remember',
  label: $t('users.remember'),
  type: 'checkbox'
}])

const schema = computed(() => z.object({
  usernameOrEmail: z.string({ message: $t('users.invalid_email_or_username') }).min(4, $t('error.min_chars', { min: 4 })),
  password: z.string({ message: $t('error.required') }).min(6, $t('error.min_chars', { min: 6 }))
}))

const onSubmit = async (event: FormSubmitEvent<any>) => {
  loading.value = true
  try {
    const route = useRoute()
    const result = await login(event.data.usernameOrEmail, event.data.password)

    if (result && typeof result === 'object' && result.totpRequired) {
      totpChallenge.value = result
      totpCode.value = ''
      return
    }

    const redirectPath = route.query.redirect as string || '/'
    await navigateTo(localePath(redirectPath))
  } catch (e: any) {
    // Error logic here if needed
  } finally {
    loading.value = false
  }
}

const onPasskeyLogin = async () => {
  if (passkeyLoading.value || loading.value) return
  passkeyLoading.value = true
  try {
    const ok = await passkeyLogin()
    if (ok) {
      const route = useRoute()
      const redirectPath = route.query.redirect as string || '/'
      await navigateTo(localePath(redirectPath))
    }
  } catch (err: any) {
    // Handled in composable
  } finally {
    passkeyLoading.value = false
  }
}

const onVerifyTotp = async () => {
  if (!totpChallenge.value || !totpCode.value) return
  loading.value = true
  try {
    const ok = await verifyTotp(totpCode.value.trim(), totpChallenge.value.pendingTotpToken)
    if (ok) {
      const route = useRoute()
      const redirectPath = route.query.redirect as string || '/'
      await navigateTo(localePath(redirectPath))
    }
  } catch (err: any) {
    totpCode.value = ''
  } finally {
    loading.value = false
  }
}

const backToPassword = () => {
  totpChallenge.value = null
  totpCode.value = ''
}
</script>

<template>
  <div class="h-full w-full flex flex-col items-center justify-center gap-3 p-3">
    <UPageCard class="w-full max-w-md">
      <!-- Standard Login Flow -->
      <template v-if="!totpChallenge">
        <UAuthForm :schema="schema" :title="$t('users.login')" :description="$t('users.login_description')"
          :loading="loading" icon="i-lucide-user" :fields="fields" :submit="{ label: $t('users.login'), variant: 'soft' }"
          @submit.prevent="onSubmit" />

        <div class="mt-5">
          <div class="flex items-center gap-3 mb-4">
            <div class="h-px flex-1 bg-gray-200 dark:bg-gray-800" />
            <span class="text-xs text-gray-500 dark:text-gray-400">{{ $t('auth.or') }}</span>
            <div class="h-px flex-1 bg-gray-200 dark:bg-gray-800" />
          </div>

          <UButton icon="i-lucide-fingerprint" variant="outline" color="neutral" block size="lg"
            :loading="passkeyLoading" :disabled="loading" @click="onPasskeyLogin">
            {{ $t('auth.passkeySignIn') }}
          </UButton>
        </div>
      </template>

      <!-- TOTP / 2FA Verification Flow -->
      <template v-else>
        <div class="text-center mb-6">
          <div class="inline-flex items-center justify-center size-12 rounded-xl bg-primary/10 text-primary mb-3">
            <UIcon name="i-lucide-shield-check" class="size-6" />
          </div>
          <h2 class="text-xl font-bold text-gray-900 dark:text-white">
            {{ $t('auth.totpTitle') }}
          </h2>
          <p class="text-sm text-gray-500 dark:text-gray-400 mt-1">
            {{ $t('auth.totpSubtitle', { email: totpChallenge.user.email || totpChallenge.user.username }) }}
          </p>
        </div>

        <form class="space-y-4" @submit.prevent="onVerifyTotp">
          <UFormField :label="$t('auth.totpCodeLabel')" required>
            <UInput v-model="totpCode" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="10"
              :placeholder="$t('auth.totpCodePlaceholder')" class="w-full text-center tracking-[0.4em] font-mono text-lg"
              size="lg" autofocus />
          </UFormField>

          <UButton type="submit" variant="soft" color="primary" block size="lg" :loading="loading"
            :disabled="loading || totpCode.trim().length < 6">
            {{ $t('auth.totpVerify') }}
          </UButton>

          <UButton type="button" variant="link" color="neutral" block size="sm" @click="backToPassword">
            {{ $t('auth.totpBack') }}
          </UButton>
        </form>
      </template>
    </UPageCard>

    <div class="text-center text-xs text-gray-500 dark:text-gray-400">
      <p class="font-medium">{{ appConfig.system?.site_name || 'Nuxt4 CMS' }} v{{ appConfig.system?.site_version || '1.0' }}</p>
      <p>&copy; {{ formatDate(new Date(), 'yyyy') }} {{ appConfig.system?.copyright }}</p>
    </div>
  </div>
</template>
