// types/ui.d.ts
import type { Color } from '#ui/types'

declare module '#app-config' {
  interface AppConfigUI {
    // Cast colors to get additional custom strings
    colors: {
      primary?: Color
      secondary?: Color
      success?: Color
      info?: Color
      warning?: Color
      error?: Color
      neutral?: Color
      [key: string]: Color | string | undefined
    }
  }
}

// Extend props of components (Badge, Button...)
declare module '#ui/types' {
  interface BadgeProps {
    color?: Color | 'rose' | 'orange' | 'cyan' | 'indigo' | 'pink' | 'purple' | 'lime' | 'emerald' | 'slate' | 'stone'
  }
  interface ButtonProps {
    color?: Color | 'rose' | 'orange' | 'cyan' | 'indigo' | 'pink' | 'purple' | 'lime' | 'emerald' | 'slate' | 'stone'
  }
}

export { }
