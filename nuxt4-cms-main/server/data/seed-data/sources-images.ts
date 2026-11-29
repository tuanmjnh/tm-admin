export const sourcesImages = [
  'https://images.unsplash.com/photo-1498050108023-c5249f4df085',
  'https://images.unsplash.com/photo-1517694712202-14dd9538aa97',
  'https://images.unsplash.com/photo-1555066931-4365d14bab8c',
  'https://images.unsplash.com/photo-1516116216624-53e697fedbea',
  'https://images.unsplash.com/photo-1542831371-29b0f74f9713',
  'https://images.unsplash.com/photo-1504639725590-34d0984388bd',
  'https://images.unsplash.com/photo-1508921912186-1d1a45ebb3c1',
  'https://images.unsplash.com/photo-1461749280684-dccba630e2f6',
  'https://images.unsplash.com/photo-1515879218367-8466d910aaa4',
  'https://images.unsplash.com/photo-1550751827-4bd374c3f58b',
  'https://images.unsplash.com/photo-1534972195531-d756b9bfa9f2',
  'https://images.unsplash.com/photo-1587620962725-abab7fe55159',
  'https://images.unsplash.com/photo-1460925895917-afdab827c52f',
  'https://images.unsplash.com/photo-1700022949496-28ee625db7bd',
  'https://images.unsplash.com/photo-1520607162513-77705c0f0d4a',
  'https://images.unsplash.com/photo-1632935187086-49a9d8027292',
  'https://images.unsplash.com/photo-1604578762246-41134e37f9cc',
  'https://images.unsplash.com/photo-1717908903938-73e3470c2295',
  'https://plus.unsplash.com/premium_photo-1682582245151-aa44d698771f',
  'https://plus.unsplash.com/premium_photo-1683133958062-12afa652a4fb',
  'https://images.unsplash.com/photo-1634547588713-edd93045b9f1',
  'https://images.unsplash.com/photo-1606744837616-56c9a5c6a6eb',
  'https://images.unsplash.com/photo-1573659532403-260959eed48f',
  'https://images.unsplash.com/photo-1622372738946-62e02505feb3',
  'https://images.unsplash.com/photo-1616046229478-9901c5536a45',
  'https://images.unsplash.com/photo-1595846265893-f433f6cca81d',
  'https://images.unsplash.com/photo-1719344870842-d1d46896c9fa',
  'https://images.unsplash.com/photo-1611269154421-4e27233ac5c7',
  'https://plus.unsplash.com/premium_photo-1682582243285-8478309a7cdb'
]

export const getRandomImage = () => {
  const img = sourcesImages[getRandomInteger(0, sourcesImages.length - 1)]
  return img?.includes('?') ? img : `${img}?auto=format&fit=crop&w=800&q=80`
}
