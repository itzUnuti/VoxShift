export type Category = 'vowels' | 'sentences' | 'reading' | 'conversation';
type Text = { fr: string; en: string };

export interface Exercise {
  id: string;
  category: Category;
  /** Language of the material; undefined when it does not matter. */
  lang?: 'fr' | 'en';
  title: Text;
  instruction: Text;
  /** Lines to say. Empty for free speech. */
  lines: string[];
  /** Suggested voicing time, s. */
  seconds: number;
}

const sustained: Text = {
  fr: 'Tenez chaque voyelle trois à quatre secondes, à un volume confortable, puis respirez.',
  en: 'Hold each vowel for three to four seconds at a comfortable volume, then breathe.',
};
const read: Text = {
  fr: 'Lisez à voix haute, comme à quelqu’un assis en face de vous.',
  en: 'Read aloud, as if to someone sitting across from you.',
};

export const EXERCISES: Exercise[] = [
  {
    id: 'vowels-sustained', category: 'vowels', title: { fr: 'Voyelles tenues', en: 'Sustained vowels' }, instruction: sustained,
    lines: ['a', 'é', 'i', 'o', 'ou'], seconds: 15,
  },
  {
    id: 'vowels-glide', category: 'vowels', title: { fr: 'Glissé entre voyelles', en: 'Vowel glide' },
    instruction: {
      fr: 'Enchaînez les voyelles sans couper le son. Gardez la même hauteur et observez la résonance.',
      en: 'Join the vowels without stopping the sound. Keep the same pitch and watch the resonance.',
    },
    lines: ['i → é → a', 'a → o → ou', 'ou → u → i'], seconds: 12,
  },
  {
    id: 'vowels-siren', category: 'vowels', title: { fr: 'Petite sirène', en: 'Small siren' },
    instruction: {
      fr: 'Montez et descendez lentement sur « ou », dans une étendue facile. Arrêtez-vous avant tout inconfort.',
      en: 'Slide slowly up and down on “oo” within an easy range. Stop before any discomfort.',
    },
    lines: ['ou ↗ ou ↘ ou'], seconds: 12,
  },
  {
    id: 'fr-sentences-1', category: 'sentences', lang: 'fr', title: { fr: 'Phrases du quotidien', en: 'Everyday sentences (French)' }, instruction: read,
    lines: ['Bonjour, je voudrais un café et un verre d’eau.', 'Tu as vu l’heure ? On va rater le dernier train.', 'Je te rappelle ce soir, quand je serai à la maison.', 'Est-ce que cette place est libre ?', 'Merci beaucoup, c’est vraiment gentil.'], seconds: 15,
  },
  {
    id: 'fr-sentences-2', category: 'sentences', lang: 'fr', title: { fr: 'Questions et surprises', en: 'Questions and surprise (French)' }, instruction: read,
    lines: ['Ah bon ? Tu es sûr de toi ?', 'Quelle bonne idée, on y va quand ?', 'Non, je n’ai jamais goûté ce fromage.', 'Vous habitez ici depuis longtemps ?', 'Attends, il y a quelqu’un à la porte !'], seconds: 14,
  },
  {
    id: 'en-sentences-1', category: 'sentences', lang: 'en', title: { fr: 'Phrases du quotidien (anglais)', en: 'Everyday sentences' }, instruction: read,
    lines: ['Hi, could I get a coffee and a glass of water?', 'I think we left the keys on the kitchen table.', 'Do you know when the next bus is coming?', 'She told me the movie was better than the book.', 'Thanks so much, that was really kind of you.'], seconds: 15,
  },
  {
    id: 'en-sentences-2', category: 'sentences', lang: 'en', title: { fr: 'Questions et surprises (anglais)', en: 'Questions and surprise' }, instruction: read,
    lines: ['Wait, are you serious right now?', 'What a lovely garden, who looks after it?', 'No, I have never been there in winter.', 'Have you been waiting long?', 'Oh, that is exactly what I was looking for!'], seconds: 14,
  },
  {
    id: 'fr-reading', category: 'reading', lang: 'fr', title: { fr: 'Le marché du matin', en: 'The morning market (French)' }, instruction: read,
    lines: [
      'Le samedi, la place se réveille avant tout le monde. Les marchands installent leurs étals dans le froid, une tasse fumante à portée de main.',
      'Vers neuf heures, les premiers habitués arrivent avec leurs paniers. On discute du temps, du prix des tomates, des enfants qui ont encore grandi.',
      'À midi, il ne reste que quelques caisses vides et une odeur de pain chaud. La place redevient calme, jusqu’à la semaine suivante.',
    ], seconds: 30,
  },
  {
    id: 'en-reading', category: 'reading', lang: 'en', title: { fr: 'La maison du phare (anglais)', en: 'The lighthouse' }, instruction: read,
    lines: [
      'Every evening, Nora climbed the narrow stairs to the top of the lighthouse. She knew each step by its sound, and the wind by its mood.',
      'When the sea was quiet, she could hear the boats long before she saw them. She would wave, although nobody was close enough to notice.',
      'One night a small yellow light blinked back at her from the water. She laughed out loud, and blinked the great lamp twice in reply.',
    ], seconds: 30,
  },
  {
    id: 'conversation', category: 'conversation', title: { fr: 'Conversation spontanée', en: 'Spontaneous speech' },
    instruction: {
      fr: 'Parlez librement pendant une minute environ. Piochez un sujet ou suivez votre idée.',
      en: 'Talk freely for about a minute. Pick a topic or follow your own.',
    },
    lines: [], seconds: 40,
  },
];

export const TOPICS: Text[] = [
  { fr: 'Racontez ce que vous avez fait hier, dans l’ordre.', en: 'Describe what you did yesterday, in order.' },
  { fr: 'Expliquez une recette que vous connaissez par cœur.', en: 'Explain a recipe you know by heart.' },
  { fr: 'Décrivez un endroit où vous aimeriez retourner.', en: 'Describe a place you would like to go back to.' },
  { fr: 'Parlez d’un film ou d’un jeu à quelqu’un qui ne le connaît pas.', en: 'Talk about a film or game to someone who does not know it.' },
  { fr: 'Laissez un message vocal à un proche pour organiser un week-end.', en: 'Leave a voice message to a friend to plan a weekend.' },
];

export const exerciseById = (id?: string) => EXERCISES.find((e) => e.id === id);
