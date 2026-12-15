/**
 * Everything people can send besides their own words. Messages carry only the ids below;
 * the drawings are bundled (see components/art), so nothing is ever uploaded or downloaded.
 *
 * Ids are part of the message format: never rename or reuse one.
 */

// -----------------------------------------------------------------------------
// Stickers
// -----------------------------------------------------------------------------

export type StickerInfo = { id: string; alt: string }
export type StickerPack = { id: string; name: string; stickers: readonly StickerInfo[] }

export const STICKER_PACKS: readonly StickerPack[] = [
  {
    id: 'bubble-vibes',
    name: 'Bubble Vibes',
    stickers: [
      { id: 'hi', alt: 'Waving hello' },
      { id: 'haha', alt: 'Laughing to tears' },
      { id: 'love', alt: 'Heart eyes' },
      { id: 'cry', alt: 'Crying' },
      { id: 'blush', alt: 'Blushing' },
      { id: 'cool', alt: 'Putting on sunglasses' },
      { id: 'hmm', alt: 'Thinking' },
      { id: 'wink', alt: 'Winking' },
    ],
  },
  {
    id: 'night-owl',
    name: 'Night Owl',
    stickers: [
      { id: 'still-up', alt: 'Wide awake owl' },
      { id: 'moon', alt: 'Sleeping moon' },
      { id: 'coffee', alt: 'Hot coffee' },
      { id: 'shooting-star', alt: 'Shooting star' },
      { id: 'headphones', alt: 'Owl listening to music' },
      { id: 'dozing', alt: 'Dozing owl' },
      { id: 'ramen', alt: 'Midnight ramen' },
    ],
  },
  {
    id: 'hype-chaos',
    name: 'Hype & Chaos',
    stickers: [
      { id: 'fire', alt: 'On fire' },
      { id: 'rocket', alt: 'Rocket launch' },
      { id: 'party', alt: 'Party popper' },
      { id: 'bomb', alt: 'About to explode' },
      { id: 'bolt', alt: 'Full of energy' },
      { id: 'skull', alt: 'Dead from laughing' },
      { id: 'trophy', alt: 'Winner' },
    ],
  },
]

// -----------------------------------------------------------------------------
// Reaction GIFs
// -----------------------------------------------------------------------------

export const GIF_MOODS = ['Laugh', 'Love', 'Shock', 'Vibe', 'Facepalm', 'Hype'] as const
export type GifMood = (typeof GIF_MOODS)[number]

export type GifInfo = { id: string; mood: GifMood; label: string; keywords: string }

export const REACTION_GIFS: readonly GifInfo[] = [
  { id: 'laugh-tears', mood: 'Laugh', label: "I'm crying", keywords: 'lol lmao funny tears haha' },
  { id: 'laugh-loud', mood: 'Laugh', label: 'Hahaha', keywords: 'lol lmao funny loud' },
  { id: 'laugh-dead', mood: 'Laugh', label: "I'm dead", keywords: 'lol rip funny skull' },
  { id: 'laugh-stop', mood: 'Laugh', label: 'Stop it', keywords: 'lol funny giggle enough' },
  { id: 'love-aww', mood: 'Love', label: 'Aww', keywords: 'cute sweet heart adorable' },
  { id: 'love-heart', mood: 'Love', label: 'My heart', keywords: 'love melt cute' },
  { id: 'love-send', mood: 'Love', label: 'Sending love', keywords: 'hug hearts kind support' },
  { id: 'love-shy', mood: 'Love', label: 'Oh, you', keywords: 'blush flirt shy cute' },
  { id: 'shock-what', mood: 'Shock', label: 'Wait, what?', keywords: 'confused surprise huh omg' },
  { id: 'shock-noway', mood: 'Shock', label: 'No way', keywords: 'surprise omg disbelief wow' },
  { id: 'shock-mind', mood: 'Shock', label: 'Mind blown', keywords: 'wow explode amazing omg' },
  { id: 'shock-twist', mood: 'Shock', label: 'Plot twist', keywords: 'surprise drama gasp' },
  { id: 'vibe-music', mood: 'Vibe', label: 'Vibing', keywords: 'music dance groove song' },
  { id: 'vibe-chill', mood: 'Vibe', label: 'So chill', keywords: 'relax calm cool easy' },
  { id: 'vibe-nod', mood: 'Vibe', label: 'I feel that', keywords: 'agree nod same yes' },
  { id: 'vibe-night', mood: 'Vibe', label: 'Late night mood', keywords: 'sleepy stars tired moon' },
  { id: 'palm-classic', mood: 'Facepalm', label: 'Facepalm', keywords: 'smh ugh fail' },
  { id: 'palm-bruh', mood: 'Facepalm', label: 'Bruh', keywords: 'seriously smh really' },
  { id: 'palm-again', mood: 'Facepalm', label: 'Not again', keywords: 'ugh fail tired sigh' },
  { id: 'palm-cant', mood: 'Facepalm', label: "I can't", keywords: 'give up done no' },
  { id: 'hype-go', mood: 'Hype', label: "Let's go!", keywords: 'yes excited win energy' },
  { id: 'hype-yes', mood: 'Hype', label: 'Yesss', keywords: 'win happy celebrate' },
  { id: 'hype-party', mood: 'Hype', label: 'Party time', keywords: 'celebrate confetti dance fun' },
  { id: 'hype-legend', mood: 'Hype', label: 'You legend', keywords: 'respect winner star great' },
]

export function searchGifs(query: string, mood: GifMood | null): readonly GifInfo[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  // A search covers every mood, because people rarely know where a card was filed.
  if (words.length === 0) return REACTION_GIFS.filter((gif) => !mood || gif.mood === mood)
  return REACTION_GIFS.filter((gif) => {
    const haystack = `${gif.label} ${gif.mood} ${gif.keywords}`.toLowerCase()
    return words.every((word) => haystack.includes(word))
  })
}

// -----------------------------------------------------------------------------
// Icebreakers
// -----------------------------------------------------------------------------

export type WouldYouRather = { id: string; options: readonly [string, string] }

export const WOULD_YOU_RATHER: readonly WouldYouRather[] = [
  { id: 'wyr-01', options: ['Be able to pause time', 'Be able to rewind it by ten seconds'] },
  { id: 'wyr-02', options: ['Know every language', 'Talk to animals'] },
  { id: 'wyr-03', options: ['Live without music', 'Live without movies'] },
  { id: 'wyr-04', options: ['Always be ten minutes late', 'Always be twenty minutes early'] },
  { id: 'wyr-05', options: ['Explore the deep ocean', 'Explore outer space'] },
  { id: 'wyr-06', options: ['Have a personal chef', 'Have a personal driver'] },
  { id: 'wyr-07', options: ['Read minds for a day', 'Be invisible for a day'] },
  { id: 'wyr-08', options: ['Only eat sweet food', 'Only eat salty food'] },
  { id: 'wyr-09', options: ['Live in a treehouse', 'Live on a houseboat'] },
  { id: 'wyr-10', options: ['Meet your great-grandparents', 'Meet your great-grandchildren'] },
  { id: 'wyr-11', options: ['Give up coffee and tea', 'Give up dessert'] },
  { id: 'wyr-12', options: ['Be famous for something silly', 'Do something great that nobody knows about'] },
  { id: 'wyr-13', options: ['Have summer all year', 'Have autumn all year'] },
  { id: 'wyr-14', options: ['Lose your phone for a week', 'Lose your keys every morning'] },
  { id: 'wyr-15', options: ['Win an argument', 'End it with a good joke'] },
  { id: 'wyr-16', options: ['Sing everything you say', 'Dance everywhere you walk'] },
  { id: 'wyr-17', options: ['Travel 100 years back', 'Travel 100 years forward'] },
  { id: 'wyr-18', options: ['Stay up until sunrise', 'Wake up before it'] },
  { id: 'wyr-19', options: ['Always know when someone is lying', 'Always get away with lying'] },
  { id: 'wyr-20', options: ['Have a tiny elephant', 'Have a giant hamster'] },
  { id: 'wyr-21', options: ['Forget the plot of your favourite show and watch it fresh', 'Get one more season of it'] },
  { id: 'wyr-22', options: ['Be the funniest person in the room', 'Be the smartest person in the room'] },
  { id: 'wyr-23', options: ['Never wait in a queue again', 'Never get stuck in traffic again'] },
  { id: 'wyr-24', options: ['Take a road trip with no plan', 'Take a city break with every hour planned'] },
  { id: 'wyr-25', options: ['Have free flights for life', 'Have free food for life'] },
  { id: 'wyr-26', options: ['Text only in emojis', 'Never use an emoji again'] },
  { id: 'wyr-27', options: ['Be great at every sport', 'Play every instrument'] },
  { id: 'wyr-28', options: ['Live one life of 200 years', 'Live four lives of 50 years'] },
  { id: 'wyr-29', options: ['Have a photographic memory', 'Be able to forget anything you choose'] },
  { id: 'wyr-30', options: ['Cook dinner with a celebrity', 'Play video games with one'] },
]

export type TwoTruthsPreset = { id: string; statements: readonly [string, string, string] }

/** Starting points: the sender edits them to fit and marks which one is the lie. */
export const TWO_TRUTHS_PRESETS: readonly TwoTruthsPreset[] = [
  {
    id: '2t1l-food',
    statements: ['I have never tried sushi', 'I put ketchup on pizza', 'I can cook a full dinner'],
  },
  {
    id: '2t1l-travel',
    statements: ['I have missed a flight', 'I have slept in an airport', 'I have never been on a plane'],
  },
  {
    id: '2t1l-talent',
    statements: ['I can play an instrument', 'I can juggle', 'I can solve a Rubik’s Cube'],
  },
  {
    id: '2t1l-mishap',
    statements: ['I have broken a bone', 'I have been stuck in a lift', 'I have locked myself out twice'],
  },
  {
    id: '2t1l-fame',
    statements: ['I have met someone famous', 'I have been on TV', 'I have won a competition'],
  },
  {
    id: '2t1l-animals',
    statements: ['I have ridden a horse', 'I am scared of birds', 'I have had more than three pets'],
  },
  {
    id: '2t1l-night',
    statements: ['I talk in my sleep', 'I need total darkness to sleep', 'I once slept for 15 hours'],
  },
  {
    id: '2t1l-screen',
    statements: ['I have never finished a video game', 'I cry at films', 'I rewatch one show every year'],
  },
]

export type QuizCard = { id: string; question: string; options: readonly string[]; answer: number }

export const CULTURE_QUIZ: readonly QuizCard[] = [
  { id: 'quiz-octopus', question: 'How many hearts does an octopus have?', options: ['One', 'Two', 'Three', 'Eight'], answer: 2 },
  { id: 'quiz-venus', question: 'On which planet is a day longer than a year?', options: ['Mars', 'Venus', 'Jupiter', 'Neptune'], answer: 1 },
  { id: 'quiz-honey', question: 'Which food can last for thousands of years?', options: ['Honey', 'Cheese', 'Olive oil', 'Bread'], answer: 0 },
  { id: 'quiz-vatican', question: 'Which is the smallest country in the world?', options: ['Monaco', 'Malta', 'Vatican City', 'Nauru'], answer: 2 },
  { id: 'quiz-flamingo', question: 'What is a group of flamingos called?', options: ['A parade', 'A flamboyance', 'A blush', 'A ballet'], answer: 1 },
  { id: 'quiz-bat', question: 'Which is the only mammal that can truly fly?', options: ['Flying squirrel', 'Bat', 'Sugar glider', 'Lemur'], answer: 1 },
  { id: 'quiz-bones', question: 'How many bones does an adult have?', options: ['106', '206', '306', '406'], answer: 1 },
  { id: 'quiz-polar', question: 'What colour is the skin of a polar bear?', options: ['White', 'Pink', 'Grey', 'Black'], answer: 3 },
  { id: 'quiz-light', question: 'How long does sunlight take to reach us?', options: ['8 seconds', '8 minutes', '8 hours', '8 days'], answer: 1 },
  { id: 'quiz-zones', question: 'Which country covers the most time zones?', options: ['Russia', 'United States', 'France', 'China'], answer: 2 },
  { id: 'quiz-berry', question: 'Which one is a real berry, says botany?', options: ['Strawberry', 'Raspberry', 'Cherry', 'Banana'], answer: 3 },
  { id: 'quiz-wombat', question: 'Which animal leaves cube-shaped droppings?', options: ['Wombat', 'Koala', 'Beaver', 'Llama'], answer: 0 },
  { id: 'quiz-chess', question: 'How many squares does a chessboard have?', options: ['49', '64', '81', '100'], answer: 1 },
  { id: 'quiz-saturn', question: 'Which planet is light enough to float on water?', options: ['Earth', 'Mars', 'Saturn', 'Mercury'], answer: 2 },
  { id: 'quiz-piano', question: 'How many keys does a standard piano have?', options: ['66', '76', '88', '98'], answer: 2 },
  { id: 'quiz-sloth', question: 'What can a sloth do for longer than a dolphin?', options: ['Hold its breath', 'Sing', 'Jump', 'Stay awake'], answer: 0 },
  { id: 'quiz-heart', question: 'Which animal has the biggest heart?', options: ['Elephant', 'Giraffe', 'Blue whale', 'White shark'], answer: 2 },
  { id: 'quiz-desert', question: 'Which is the largest desert in the world?', options: ['Sahara', 'Gobi', 'Kalahari', 'Antarctica'], answer: 3 },
]

/** Films, told in emojis. */
export const EMOJI_RIDDLES: readonly QuizCard[] = [
  { id: 'riddle-lion', question: '🦁 👑', options: ['Madagascar', 'The Lion King', 'The Jungle Book', 'Tarzan'], answer: 1 },
  { id: 'riddle-ship', question: '🚢 🧊 💔', options: ['Titanic', 'Frozen', 'Moana', 'Ice Age'], answer: 0 },
  { id: 'riddle-ring', question: '🧙 💍 🌋', options: ['Harry Potter', 'The Hobbit', 'The Lord of the Rings', 'Shrek'], answer: 2 },
  { id: 'riddle-fish', question: '🐠 🔍 🌊', options: ['Jaws', 'Finding Nemo', 'The Little Mermaid', 'Shark Tale'], answer: 1 },
  { id: 'riddle-dino', question: '🦖 🏝️ 🚙', options: ['King Kong', 'Godzilla', 'Jurassic Park', 'Jumanji'], answer: 2 },
  { id: 'riddle-balloons', question: '🏠 🎈 👴', options: ['Up', 'Home Alone', 'Coco', 'Big Fish'], answer: 0 },
  { id: 'riddle-toys', question: '🤠 🚀 🧸', options: ['Cars', 'Toy Story', 'Wall-E', 'Space Jam'], answer: 1 },
  { id: 'riddle-rat', question: '🐀 👨‍🍳 🇫🇷', options: ['Ratatouille', 'Stuart Little', 'Amélie', 'Chicken Run'], answer: 0 },
  { id: 'riddle-snow', question: '❄️ 👭 ⛄', options: ['Elf', 'Happy Feet', 'Narnia', 'Frozen'], answer: 3 },
  { id: 'riddle-panda', question: '🐼 🥋 🥟', options: ['Mulan', 'Kung Fu Panda', 'The Karate Kid', 'Zootopia'], answer: 1 },
  { id: 'riddle-ghost', question: '👻 🚫 🚗', options: ['Casper', 'Beetlejuice', 'Ghostbusters', 'Scream'], answer: 2 },
  { id: 'riddle-bat', question: '🦇 👨 🌃', options: ['Dracula', 'Batman', 'Spider-Man', 'Twilight'], answer: 1 },
  { id: 'riddle-dream', question: '💤 🌀 🏙️', options: ['Inception', 'Matrix', 'Interstellar', 'Avatar'], answer: 0 },
  { id: 'riddle-nanny', question: '☂️ 🎩 🎶', options: ['Matilda', 'Cinderella', 'Mary Poppins', 'Annie'], answer: 2 },
  { id: 'riddle-chocolate', question: '🍫 🏭 🎫', options: ['Chocolat', 'Wonka', 'Paddington', 'Ratatouille'], answer: 1 },
]

/** No right answers: the point is to pick the same one. */
export const SAME_MIND: readonly { id: string; question: string; options: readonly string[] }[] = [
  { id: 'mind-colour', question: 'Pick a colour', options: ['🔴 Red', '🔵 Blue', '🟢 Green', '🟣 Purple'] },
  { id: 'mind-pizza', question: 'Pick a pizza', options: ['🧀 Margherita', '🍕 Pepperoni', '🍍 Hawaiian', '🍄 Mushroom'] },
  { id: 'mind-power', question: 'Pick a superpower', options: ['🪽 Flying', '👻 Invisibility', '⏳ Time travel', '🧠 Mind reading'] },
  { id: 'mind-pet', question: 'Pick a pet', options: ['🐶 Dog', '🐱 Cat', '🦜 Parrot', '🐢 Turtle'] },
  { id: 'mind-trip', question: 'Pick a trip', options: ['🏖️ Beach', '🏔️ Mountains', '🏙️ Big city', '🏕️ Forest'] },
  { id: 'mind-time', question: 'Best time of the day', options: ['🌅 Sunrise', '☀️ Noon', '🌇 Sunset', '🌙 Midnight'] },
  { id: 'mind-season', question: 'Pick a season', options: ['🌸 Spring', '🌻 Summer', '🍂 Autumn', '⛄ Winter'] },
  { id: 'mind-snack', question: 'Midnight snack', options: ['🍜 Noodles', '🍦 Ice cream', '🍟 Fries', '🍉 Fruit'] },
  { id: 'mind-night', question: 'A perfect evening', options: ['🎬 Film at home', '🎉 Party', '🎮 Games', '🍽️ Dinner out'] },
  { id: 'mind-drink', question: 'Pick a drink', options: ['☕ Coffee', '🍵 Tea', '🥤 Cola', '🧋 Bubble tea'] },
  { id: 'mind-door', question: 'Pick a door', options: ['🚪 One', '🚪 Two', '🚪 Three', '🚪 Four'] },
  { id: 'mind-robot', question: 'Your robot helper does', options: ['🧹 Cleaning', '🍳 Cooking', '🧺 Laundry', '📚 Homework'] },
]

export const ICEBREAKER_LIMITS = { statement: 120 }

/** Openers shown while a chat is empty or has gone quiet. Each can be sent as it is. */
export const CONVERSATION_STARTERS: readonly string[] = [
  'What is the best thing that happened to you this week?',
  'What song have you had on repeat lately?',
  'What is a small thing that always makes you smile?',
  'If you could be anywhere right now, where would you be?',
  'What are you weirdly good at?',
  'What is the last thing that made you laugh out loud?',
  'Which film could you watch over and over?',
  'What did you want to be when you were ten?',
  'What is the best meal you have ever had?',
  'What is something you changed your mind about?',
  'Are you a morning person or a night owl?',
  'What would you do with a completely free day tomorrow?',
  'What is a hobby you want to start?',
  'What is the best advice you have been given?',
]
