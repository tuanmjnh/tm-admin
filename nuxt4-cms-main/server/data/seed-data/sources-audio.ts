export const sourcesAudio = [
  // Direct Files
  'https://disk.sample.cat/samples/mp3/suzume_no_tojimari.mp3',
  'https://disk.sample.cat/samples/mp3/file_example_MP3_700KB.mp3',
  'https://disk.sample.cat/samples/mp3/file_example_MP3_1MG.mp3',
  'https://disk.sample.cat/samples/mp3/file_example_MP3_2MG.mp3',
  'https://disk.sample.cat/samples/mp3/file_example_MP3_5MG.mp3',
  // Iframe / Embed Samples
  '<iframe width="100%" height="166" scrolling="no" frameborder="no" allow="autoplay" src="https://w.soundcloud.com/player/?url=https%3A//api.soundcloud.com/tracks/293&color=%23ff5500&auto_play=false&hide_related=false&show_comments=true&show_user=true&show_reposts=false&show_teaser=true"></iframe>'
]

export const getRandomAudio = () => {
  const audio = sourcesAudio[getRandomInteger(0, sourcesAudio.length - 1)]
  return audio
}
