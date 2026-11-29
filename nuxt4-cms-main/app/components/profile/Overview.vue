<script setup lang="ts">
const props = defineProps<{
  user: any
}>()

const { updateProfile, fetchUser } = useAuth()
const isAvatarModalOpen = ref(false)
const tempAvatar = ref<any>(null)
const loading = ref(false)

const avatarUrl = computed(() => getImage(props.user?.profile?.avatar))

const onAvatarClick = () => {
  const avatar = props.user.profile?.avatar
  tempAvatar.value = avatar ? (typeof avatar === 'string' ? avatar : JSON.parse(JSON.stringify(avatar))) : null
  isAvatarModalOpen.value = true
}

const onSaveAvatar = async () => {
  try {
    loading.value = true
    await updateProfile({ avatar: tempAvatar.value })
    await fetchUser() // Refresh user data to update the UI immediately
    isAvatarModalOpen.value = false
  } catch (error) {
    console.error(error)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="space-y-3 mt-3 md:mt-0 grid grid-cols-1 md:grid-cols-3 gap-4">
    <!-- Profile Identity Card -->
    <div
      class="col-span-1 relative group overflow-hidden rounded-4xl p-8 flex flex-col items-center text-center justify-center transition-all duration-500 hover:shadow-2xl border border-gray-100 dark:border-white/10 bg-white/40 dark:bg-gray-900/40 backdrop-blur-3xl identity-card-mesh">
      <!-- Decorative background accent -->
      <div class="absolute top-0 left-0 w-full h-1 bg-linear-to-r from-[#6366f1] to-[#ec4899]"></div>
      <!-- Avatar Section with Premium Effects -->
      <div class="relative mb-6">
        <div
          class="absolute -inset-2 bg-linear-to-br from-[#6366f1] to-[#a855f7] rounded-full blur-xl opacity-0 group-hover:opacity-40 transition-opacity duration-500">
        </div>
        <div class="relative group/avatar cursor-pointer" @click="onAvatarClick">
          <UAvatar :src="avatarUrl" :alt="user.profile?.fullName || user.username" size="3xl"
            class="ring-4 ring-white dark:ring-gray-800 shadow-2xl transition-all duration-500 group-hover/avatar:scale-105 group-hover/avatar:ring-[#6366f1]" />
          <div
            class="absolute inset-0 flex items-center justify-center bg-indigo-600/60 rounded-full opacity-0 group-hover/avatar:opacity-100 transition-all duration-300 backdrop-blur-sm">
            <UIcon name="i-lucide-camera"
              class="w-10 h-10 text-white scale-75 group-hover/avatar:scale-100 transition-transform duration-300" />
          </div>
        </div>
        <!-- Badge -->
        <div
          class="absolute -bottom-1 -right-1 bg-green-500 border-4 border-white dark:border-gray-900 w-6 h-6 rounded-full flex items-center justify-center shadow-lg">
          <UIcon name="i-lucide-check" class="text-white w-3 h-3 font-bold" />
        </div>
      </div>
      <!-- Identity Info -->
      <div class="space-y-2 w-full">
        <div
          class="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 text-[10px] font-black uppercase tracking-widest mb-2">
          {{ $t('profile.user_id') }}: {{ user.username }}
        </div>
        <h2 class="text-2xl font-black text-gray-900 dark:text-white leading-tight tracking-tight px-2 wrap-break-word">
          {{ user.profile?.fullName || user.username }}
        </h2>
        <p class="text-gray-400 dark:text-gray-500 text-sm font-medium">
          @{{ user.username }}
        </p>
        <div class="pt-4 mt-4 border-t border-gray-100 dark:border-white/5">
          <p class="text-gray-500 dark:text-gray-400 text-sm italic line-clamp-2 px-4 leading-relaxed">
            {{ user.profile?.bio || $t('profile.no_bio') }}
          </p>
        </div>
      </div>
      <!-- Subtle corner decoration -->
      <div class="absolute -bottom-8 -left-8 w-24 h-24 bg-indigo-500/5 rounded-full blur-3xl"></div>
    </div>
    <!-- Loyalty Card (Premium Redesign) -->
    <div
      class="col-span-1 md:col-span-2 relative group overflow-hidden rounded-4xl p-8 md:p-10 transition-all duration-700 hover:shadow-[0_30px_60px_-15px_rgba(79,70,229,0.5)] hover:-translate-y-2 border border-white/20 dark:border-white/10 shadow-2xl">
      <!-- Background Layer: Deep Radiant Gradient -->
      <div
        class="absolute inset-0 bg-linear-to-br from-[#6366f1] via-[#a855f7] to-[#ec4899] dark:from-[#312e81] dark:via-[#581c87] dark:to-[#701a75] opacity-100 transition-all duration-1000 group-hover:hue-rotate-15 group-hover:scale-105">
      </div>
      <!-- Interactive Animated Blobs -->
      <div
        class="absolute top-[-10%] right-[-10%] w-[300px] h-[300px] bg-cyan-400/40 rounded-full blur-[100px] animate-blob">
      </div>
      <div
        class="absolute bottom-[-10%] left-[-10%] w-[300px] h-[300px] bg-blue-500/30 rounded-full blur-[100px] animate-blob animation-delay-2000">
      </div>
      <div
        class="absolute top-[20%] left-[20%] w-[200px] h-[200px] bg-indigo-400/20 rounded-full blur-[80px] animate-blob animation-delay-4000">
      </div>

      <!-- Glass Overlay -->
      <div class="absolute inset-0 bg-white/5 dark:bg-black/10 backdrop-blur-[1px] pointer-events-none grain-overlay">
      </div>

      <!-- Content Layer -->
      <div class="relative z-10 flex flex-col h-full justify-between gap-12 text-white">
        <!-- Card Top: Branding & Crown -->
        <div class="flex justify-between items-start">
          <div class="space-y-3">
            <div
              class="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-2xl border border-white/20 shadow-[inset_0_1px_1px_rgba(255,255,255,0.2)]">
              <span class="flex h-2 w-2 rounded-full bg-yellow-400 animate-ping"></span>
              <span class="text-[10px] sm:text-xs font-black uppercase tracking-[0.2em] italic">{{
                $t('profile.membership_card') }}</span>
            </div>
            <h3
              class="text-3xl sm:text-4xl md:text-5xl font-black tracking-[calc(-0.02em)] drop-shadow-2xl bg-linear-to-b from-white to-white/60 bg-clip-text text-transparent italic leading-tight uppercase">
              {{ user.customer?.customerSegment?.name || 'Standard Member' }}
            </h3>
          </div>

          <div class="relative group-hover:rotate-12 transition-transform duration-500">
            <div class="absolute inset-0 bg-yellow-400 blur-2xl opacity-40 animate-pulse"></div>
            <div
              class="relative bg-white/10 backdrop-blur-3xl border border-white/30 p-4 sm:p-5 rounded-[1.5rem] shadow-2xl">
              <UIcon name="i-lucide-crown"
                class="w-10 h-10 sm:w-14 sm:h-14 text-yellow-300 drop-shadow-[0_0_20px_rgba(253,224,71,0.6)]" />
            </div>
          </div>
        </div>

        <!-- Card Bottom: Statistics -->
        <div class="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-8 mt-auto">
          <div class="flex items-center gap-8 md:gap-16">
            <div class="flex flex-col group/stat">
              <span
                class="text-[10px] sm:text-[11px] font-black text-white/50 uppercase tracking-[0.25em] mb-2 group-hover/stat:text-white/80 transition-colors">{{
                  $t('profile.loyalty_points') }}</span>
              <div class="flex items-baseline gap-1.5">
                <span class="text-4xl sm:text-5xl md:text-6xl font-black tracking-tighter drop-shadow-lg tabular-nums">
                  {{ user.customer?.loyaltyPoints || 0 }}
                </span>
                <span
                  class="text-sm sm:text-base font-black text-yellow-300 italic opacity-80 uppercase tracking-tighter">
                  pts
                </span>
              </div>
            </div>

            <div class="w-px h-12 bg-white/20 self-center hidden sm:block"></div>

            <div class="flex flex-col group/stat">
              <span
                class="text-[10px] sm:text-[11px] font-black text-white/50 uppercase tracking-[0.25em] mb-2 group-hover/stat:text-white/80 transition-colors">{{
                  $t('profile.total_orders') }}</span>
              <div class="flex items-baseline gap-1.5">
                <span class="text-4xl sm:text-5xl md:text-6xl font-black tracking-tighter drop-shadow-lg tabular-nums">
                  {{ user.customer?.metrics?.totalOrders || 0 }}
                </span>
                <UIcon name="i-lucide-shopping-cart" class="w-5 h-5 sm:w-6 sm:h-6 text-cyan-300 opacity-80" />
              </div>
            </div>
          </div>

          <!-- Decorative Chip & Expiry Details -->
          <div
            class="flex items-center gap-4 bg-black/30 backdrop-blur-2xl px-5 py-2.5 rounded-2xl border border-white/10 ml-auto sm:ml-0 shadow-inner group/chip overflow-hidden relative">
            <div
              class="w-10 h-7 bg-linear-to-b from-yellow-200 via-yellow-500 to-yellow-700 rounded-md opacity-90 shadow-[0_2px_10px_rgba(0,0,0,0.3)] relative">
              <div class="absolute inset-x-0 top-1/2 h-px bg-black/20"></div>
              <div class="absolute inset-y-0 left-1/2 w-px bg-black/20"></div>
            </div>
            <div class="flex flex-col">
              <span class="text-[8px] font-mono text-white/40 leading-none uppercase tracking-widest">
                Status
              </span>
              <span class="text-[10px] font-mono text-white/90 font-bold leading-none mt-1 uppercase tracking-tighter">
                Active Member
              </span>
            </div>
            <!-- Scanline Effect for Chip -->
            <div
              class="absolute inset-0 bg-linear-to-b from-transparent via-white/10 to-transparent h-1/2 -top-full group-hover/chip:top-full transition-all duration-1000 ease-linear">
            </div>
          </div>
        </div>
      </div>

      <!-- Premium Gloss Sweep Animation -->
      <div
        class="absolute inset-0 bg-linear-to-tr from-transparent via-white/8 to-transparent -rotate-45 translate-x-[-150%] group-hover:translate-x-[150%] transition-transform duration-1500 ease-in-out pointer-events-none">
      </div>
    </div>
    <!-- Avatar Modal -->
    <LazyBaseResponsiveModal v-if="isAvatarModalOpen" v-model:open="isAvatarModalOpen" :close="false"
      :title="$t('settings.change_avatar') || 'Change Avatar'">
      <template #body>
        <LazyMediaGallery v-model="tempAvatar" :multiple="false" folder="avatars" size="250" />
      </template>
      <template #footer>
        <UButton color="neutral" variant="ghost" @click="isAvatarModalOpen = false">
          {{ $t('common.cancel') }}
        </UButton>
        <UButton color="primary" :loading="loading" variant="soft" @click="onSaveAvatar">
          {{ $t('common.update') }}
        </UButton>
      </template>
    </LazyBaseResponsiveModal>
  </div>
</template>

<style scoped>
@keyframes blob {
  0% {
    transform: translate(0px, 0px) scale(1);
  }

  33% {
    transform: translate(30px, -50px) scale(1.1);
  }

  66% {
    transform: translate(-20px, 20px) scale(0.9);
  }

  100% {
    transform: translate(0px, 0px) scale(1);
  }
}

.animate-blob {
  animation: blob 7s infinite;
}

.animation-delay-2000 {
  animation-delay: 2s;
}

.animation-delay-4000 {
  animation-delay: 4s;
}

.mesh-card {
  perspective: 1000px;
}

.grain-overlay {
  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E");
  opacity: 0.05;
  mix-blend-mode: overlay;
}
</style>
