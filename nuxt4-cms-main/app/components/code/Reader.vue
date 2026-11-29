<script setup lang="ts">
import { QrcodeStream } from 'vue-qrcode-reader'

const emit = defineEmits(['detect', 'error', 'init'])

const onDetect = (detectedCodes: any[]) => {
  // detectedCodes is array of objects { rawValue, format, cornerPoints, ... }
  if (detectedCodes && detectedCodes.length > 0) {
    const code = detectedCodes[0]
    emit('detect', {
      rawValue: code.rawValue,
      format: code.format
    })
  }
}

const onError = (error: any) => {
  emit('error', error)
}

const onInit = (capabilities: any) => {
  emit('init', capabilities)
}
</script>

<template>
  <div class="overflow-hidden rounded-lg bg-black relative">
    <QrcodeStream @detect="onDetect" @error="onError" @camera-on="onInit" />

    <!-- Overlay Guidelines -->
    <div class="absolute inset-0 pointer-events-none border-2 border-white/20">
      <div
        class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 border-2 border-primary-500 rounded-lg box-border shadow-[0_0_0_100vw_rgba(0,0,0,0.5)]">
      </div>
      <div class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-0.5 bg-red-500 animate-pulse">
      </div>
    </div>
  </div>
</template>
