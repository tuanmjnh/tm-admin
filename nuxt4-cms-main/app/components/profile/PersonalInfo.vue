<script setup lang="ts">
import { z } from 'zod'
import type { FormSubmitEvent } from '#ui/types'
import { CalendarDate } from '@internationalized/date'

const props = defineProps<{
  user: any
}>()
const emit = defineEmits(['update'])

const formRef = ref()
const loading = ref(false)
const inputDateRef = useTemplateRef('inputDateRef')
const { updateProfile } = useAuth()

/**
 * Profile Update Schema
 *
 * This form handles both User and Customer fields:
 *
 * USER FIELDS (stored in User model):
 * - fullName, phone, gender, birthday, bio
 *
 * CUSTOMER FIELDS (stored in Customer model, if user.customerId exists):
 * - region, country, bankAccounts
 *
 * The backend API will automatically:
 * 1. Update User fields in User model
 * 2. Update Customer fields in Customer model (if customerId exists)
 * 3. Sync basic User info to Customer for consistency
 */
const schema = z.object({
  // User fields
  fullName: z.string()
    .min(2, $t('error.min_chars', { min: 2 }))
    .max(100, $t('error.max_chars', { max: 100 })),
  phone: z.string()
    .min(10, $t('error.min_chars', { min: 10 }))
    .max(15, $t('error.max_chars', { max: 15 }))
    .optional().or(z.literal('')),
  gender: z.enum(['male', 'female', 'other']),
  birthday: z.string().optional().or(z.literal('')), // Date string YYYY-MM-DD
  bio: z.string().max(500, $t('error.max_chars', { max: 500 })).optional().or(z.literal('')),
  address: z.string().max(255, $t('error.max_chars', { max: 255 })).optional().or(z.literal('')),

  // Customer fields (only updated if user has customerId)
  city: z.string().max(100, $t('error.max_chars', { max: 100 })).optional().or(z.literal('')),
  country: z.string().max(100, $t('error.max_chars', { max: 100 })).default('Vietnam'),
  bankAccounts: z.array(z.any()).optional()
})
type Schema = z.output<typeof schema>

// Helper to format date object to YYYY-MM-DD string
const formatDate = (date: Date) => {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const initializeState = (userData: any) => {
  const profile = userData.profile || {}
  return {
    fullName: profile.fullName || '',
    phone: profile.phone || '',
    gender: profile.gender || 'other',
    birthday: profile.birthday ? formatDate(new Date(profile.birthday)) : undefined,
    bio: profile.bio || '',
    address: profile.address || '',
    city: profile.city || '',
    country: profile.country || 'Vietnam',
    bankAccounts: profile.bankAccounts || []
  }
}

const state = reactive(initializeState(props.user))

watch(() => props.user, (newUser) => {
  Object.assign(state, initializeState(newUser))
}, { deep: true })

const birthday = computed({
  get: () => {
    if (!state.birthday) return undefined
    const parts = state.birthday.split('-').map(Number)
    if (parts.length !== 3) return undefined
    const [y, m, d] = parts as [number, number, number]
    return new CalendarDate(y, m, d)
  },
  set: (v) => {
    if (v) {
      state.birthday = v.toString()
    } else {
      state.birthday = undefined
    }
  }
})

async function onSubmit(event: FormSubmitEvent<Schema>) {
  try {
    loading.value = true
    let birthdayTimestamp: number | undefined
    if (event.data.birthday) {
      const parts = event.data.birthday.split('-').map(Number)
      if (parts.length === 3) {
        const [y, m, d] = parts as [number, number, number]
        birthdayTimestamp = new Date(y, m - 1, d).getTime()
      }
    }

    // Unified payload (flattened for API)
    const payload = {
      fullName: event.data.fullName,
      phone: event.data.phone,
      gender: event.data.gender,
      birthday: birthdayTimestamp,
      bio: event.data.bio,
      address: event.data.address,
      city: event.data.city,
      country: event.data.country,
      bankAccounts: event.data.bankAccounts
    }

    // Single update call
    await updateProfile(payload)

    // toast handled in store
    emit('update') // Trigger parent to refresh user data
  } catch (error: any) {
    // toast handled in store
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="space-y-8">
    <UCard :ui="{ header: 'flex items-center justify-between', body: 'space-y-4' }">
      <template #header>
        <div class="text-lg font-semibold">{{ $t('profile.personal_info') }}</div>
        <UButton type="submit" variant="soft" :loading="loading" @click="formRef?.submit()">
          {{ $t('common.update') }}
        </UButton>
      </template>
      <UForm ref="formRef" :schema="schema" :state="state" @submit="onSubmit" class="w-full">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
          <!-- Left Column: Personal Info -->
          <div class="space-y-4">
            <UFormField :label="$t('profile.full_name')" name="fullName">
              <UInput v-model="state.fullName" icon="i-lucide-user" class="w-full" :maxlength="100"
                aria-describedby="character-count" :ui="{ trailing: 'pointer-events-none' }" v-format-text:words>
                <template #trailing>
                  <div id="character-count" class="text-xs text-muted tabular-nums" aria-live="polite" role="status">
                    {{ state.fullName?.length }}/{{ 100 }}
                  </div>
                </template>
              </UInput>
            </UFormField>
            <UFormField :label="$t('profile.phone')" name="phone">
              <UInput v-model="state.phone" icon="i-lucide-phone" class="w-full" :maxlength="15"
                aria-describedby="character-count" :ui="{ trailing: 'pointer-events-none' }" v-format-text>
                <template #trailing>
                  <div id="character-count" class="text-xs text-muted tabular-nums" aria-live="polite" role="status">
                    {{ state.phone?.length }}/{{ 15 }}
                  </div>
                </template>
              </UInput>
            </UFormField>
            <div class="grid grid-cols-2 gap-4">
              <UFormField :label="$t('profile.gender')" name="gender">
                <USelect v-model="state.gender" :items="[
                  { label: $t('common.male'), value: 'male' },
                  { label: $t('common.female'), value: 'female' },
                  { label: $t('common.other'), value: 'other' }
                ]" class="w-full" />
              </UFormField>
              <UFormField :label="$t('users.birthday')" name="birthday">
                <UInputDate ref="inputDateRef" v-model="birthday">
                  <template #trailing>
                    <UPopover :reference="inputDateRef?.inputsRef[3]?.$el">
                      <UButton color="neutral" variant="link" size="sm" icon="i-lucide-calendar"
                        :aria-label="$t('common.select_date')" class="px-0" />
                      <template #content>
                        <UCalendar v-model="birthday" class="p-2" />
                      </template>
                    </UPopover>
                  </template>
                </UInputDate>
              </UFormField>
            </div>
            <div class="grid grid-cols-2 gap-4">
              <UFormField :label="$t('common.country')" name="country">
                <LazyInputsSelectCountry v-model="state.country" />
              </UFormField>
              <UFormField :label="$t('common.city')" name="city">
                <LazyInputsSelectCity v-model="state.city" />
              </UFormField>
            </div>
            <UFormField :label="$t('common.address')" name="address">
              <UInput v-model="state.address" class="w-full" :maxlength="255" aria-describedby="character-count"
                :ui="{ trailing: 'pointer-events-none' }" v-format-text:first>
                <template #trailing>
                  <div id="character-count" class="text-xs text-muted tabular-nums" aria-live="polite" role="status">
                    {{ state.address?.length }}/{{ 255 }}
                  </div>
                </template>
              </UInput>
            </UFormField>
            <UFormField :label="$t('profile.bio')" name="bio">
              <UTextarea v-model="state.bio" :rows="4" class="w-full" :maxlength="500"
                aria-describedby="character-count" :ui="{ trailing: 'pointer-events-none' }" v-format-text:first>
              </UTextarea>
              <span class="text-[10px] text-muted tabular-nums absolute top-[-20px] right-[15px]">
                {{ state.bio?.length || 0 }}/500</span>
            </UFormField>
          </div>
          <!-- Right Column: Bank Accounts -->
          <LazySharedBankAccounts v-model="state.bankAccounts" />
        </div>
      </UForm>
    </UCard>
  </div>
</template>
