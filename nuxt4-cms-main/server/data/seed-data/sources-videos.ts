export const sourcesVideos = [
  // Direct & Platform URLs
  'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  'https://www.youtube.com/watch?v=kJQP7kiw5Fk', // Despacito
  'https://vimeo.com/1084537',
  'https://vimeo.com/76979871', // The LEGO Movie
  'https://vimeo.com/22439234', // Somewhere Over The Rainbow
  'https://www.facebook.com/watch/?v=2429228920868866',
  'https://www.facebook.com/watch/?v=4406281326320810',
  'https://www.tiktok.com/@tiktok/video/7106594312292453675',
  'https://www.dailymotion.com/video/x8m6m0v',
  'https://www.dailymotion.com/video/xf02sz',
  // Iframe / Embed Samples
  '<iframe width="560" height="315" src="https://www.youtube.com/embed/dQw4w9WgXcQ" title="YouTube video player" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>',
  '<div style="left: 0; width: 100%; height: 0; position: relative; padding-bottom: 56.25%;"><iframe src="https://www.youtube.com/embed/9bZkp7q19f0?rel=0" style="top: 0; left: 0; width: 100%; height: 100%; position: absolute; border: 0;" allowfullscreen></iframe></div>'
]

export const getRandomVideo = () => {
  const video = sourcesVideos[getRandomInteger(0, sourcesVideos.length - 1)]
  return video
}
