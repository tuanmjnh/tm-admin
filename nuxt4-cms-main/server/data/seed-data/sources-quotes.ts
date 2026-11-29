export const sourcesQuotes = [
  {
    text: 'Design is not just what it looks like and feels like. Design is how it works.',
    author: 'Steve Jobs'
  },
  {
    text: 'The only way to do great work is to love what you do.',
    author: 'Steve Jobs'
  },
  {
    text: 'Stay hungry, stay foolish.',
    author: 'Steve Jobs'
  },
  {
    text: 'Innovation distinguishes between a leader and a follower.',
    author: 'Steve Jobs'
  },
  {
    text: 'Your time is limited, so don\'t waste it living someone else\'s life.',
    author: 'Steve Jobs'
  },
  {
    text: 'The people who are crazy enough to think they can change the world are the ones who do.',
    author: 'Steve Jobs'
  },
  {
    text: 'Simplicity is the ultimate sophistication.',
    author: 'Leonardo da Vinci'
  },
  {
    text: 'Make it simple, but significant.',
    author: 'Don Draper'
  },
  {
    text: 'The best way to predict the future is to create it.',
    author: 'Peter Drucker'
  },
  {
    text: 'Everything is designed. Few things are designed well.',
    author: 'Brian Reed'
  }
]

export const getRandomQuote = () => {
  return sourcesQuotes[getRandomInteger(0, sourcesQuotes.length - 1)]
}
