export const sourcesLinks = [
  'https://nuxt.com',
  'https://vuejs.org',
  'https://tailwindcss.com',
  'https://vitejs.dev',
  'https://nitro.unjs.io',
  'https://content.nuxt.com',
  'https://ui.nuxt.com',
  'https://hub.nuxt.com',
  'https://google.com',
  'https://github.com'
]

export const getRandomLink = () => {
  return sourcesLinks[getRandomInteger(0, sourcesLinks.length - 1)]
}
