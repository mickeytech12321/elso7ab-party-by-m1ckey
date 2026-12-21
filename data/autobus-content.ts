/**
 * Seed data for the Elso7ab Party Autobus packs.
 * Edit this file to add new packs or categories.
 *
 * Each pack has categories with a name and emoji.
 * Players fill one answer per category, answers must start with the round letter.
 */

export interface AutobusCategory {
  id: string;
  name: string;
  emoji: string;
  group: CategoryGroup;
}

export interface AutobusPack {
  id: string;
  kind: 'autobus';
  name: string;
  emoji: string;
  blurb: string;
  categories: AutobusCategory[];
}

export type CategoryGroup =
  | 'name'
  | 'animal'
  | 'plant'
  | 'object'
  | 'country'
  | 'job'
  | 'food'
  | 'drink'
  | 'fruit'
  | 'veg'
  | 'dessert'
  | 'movie'
  | 'series'
  | 'person'
  | 'song'
  | 'place'
  | 'misc';

export const AUTOBUS_CONTENT: AutobusPack[] = [
  {
    id: 'autobus-classic',
    name: 'الكلاسيك 🎲',
    emoji: '🎲',
    blurb: 'ألعاب الورق التقليدية، سجل أسماء وباكيت ورابوها',
    categories: [
      { id: 'c1', name: 'اسم ولد', emoji: '👦', group: 'name' },
      { id: 'c2', name: 'اسم بنت', emoji: '👧', group: 'name' },
      { id: 'c3', name: 'حيوان', emoji: '🐕', group: 'animal' },
      { id: 'c4', name: 'نبات', emoji: '🌿', group: 'plant' },
      { id: 'c5', name: 'جماد', emoji: '🪨', group: 'object' },
      { id: 'c6', name: 'بلد', emoji: '🇪🇬', group: 'country' },
      { id: 'c7', name: 'مهنة', emoji: '👨‍💼', group: 'job' },
    ]
  },
  {
    id: 'autobus-egypt',
    name: 'مصر على الآخر 🇪🇬',
    emoji: '🇪🇬',
    blurb: 'محتوى مصري 100%.. أكلة، محافظين، أفلام ولاعبين',
    categories: [
      { id: 'c1', name: 'أكلة مصرية', emoji: '🍛', group: 'food' },
      { id: 'c2', name: 'محافظة', emoji: '📍', group: 'country' },
      { id: 'c3', name: 'فيلم مصري', emoji: '🎥', group: 'movie' },
      { id: 'c4', name: 'ممثل', emoji: '👨‍🎤', group: 'person' },
      { id: 'c5', name: 'أغنية', emoji: '🎵', group: 'song' },
      { id: 'c6', name: 'لاعب كورة', emoji: '⚽', group: 'job' },
      { id: 'c7', name: 'مكان في مصر', emoji: '🕌', group: 'place' },
    ]
  },
  {
    id: 'autobus-food',
    name: 'أكل وشرب 🍽️',
    emoji: '🍽️',
    blurb: 'كل ما يحشى.. أكلة، مشروب، فاكهة وخضار',
    categories: [
      { id: 'c1', name: 'أكلة', emoji: '🍲', group: 'food' },
      { id: 'c2', name: 'مشروب', emoji: '🥤', group: 'drink' },
      { id: 'c3', name: 'فاكهة', emoji: '🍎', group: 'fruit' },
      { id: 'c4', name: 'خضار', emoji: '🥦', group: 'veg' },
      { id: 'c5', name: 'حلو', emoji: '🍰', group: 'dessert' },
      { id: 'c6', name: 'مطبخ عالمي', emoji: '🌍', group: 'object' },
      { id: 'c7', name: 'اسم مشروب رمضاني', emoji: '🕌', group: 'misc' },
    ]
  },
  {
    id: 'autobus-animal',
    name: 'عالم الحيوان 🦁',
    emoji: '🦁',
    blurb: 'حيوانات من كل الأ sorts.. بري، طيور، بحار وأليف',
    categories: [
      { id: 'c1', name: 'حيوان بري', emoji: '🦁', group: 'animal' },
      { id: 'c2', name: 'طائر', emoji: '🦜', group: 'animal' },
      { id: 'c3', name: 'حيوان بحري', emoji: '🐟', group: 'animal' },
      { id: 'c4', name: 'حشرة', emoji: '🐛', group: 'animal' },
      { id: 'c5', name: 'حيوان أليف', emoji: '🐱', group: 'animal' },
      { id: 'c6', name: 'اسم خيالي', emoji: '🧚', group: 'misc' },
      { id: 'c7', name: 'اسم وحش', emoji: '👹', group: 'misc' },
    ]
  },
  {
    id: 'autobus-cinema',
    name: 'سينما ومسلسلات 🎬',
    emoji: '🎬',
    blurb: 'أفلام، ممثلين، شخصيات وأغاني من世界电影',
    categories: [
      { id: 'c1', name: 'اسم فيلم', emoji: '🎥', group: 'movie' },
      { id: 'c2', name: 'اسم ممثل', emoji: '👨‍🎤', group: 'person' },
      { id: 'c3', name: 'اسم ممثلة', emoji: '👩‍🎤', group: 'person' },
      { id: 'c4', name: 'اسم مسلسل', emoji: '📺', group: 'series' },
      { id: 'c5', name: 'شخصية مشهورة', emoji: '🌟', group: 'person' },
      { id: 'c6', name: 'أغنية فيلم', emoji: '🎵', group: 'song' },
      { id: 'c7', name: 'اسم Regista', emoji: '🎬', group: 'misc' },
    ]
  }
];

/** How to add a new autobus pack.
 * 1. Append a new object to the AUTOBUS_CONTENT array.
 * 2. Give it a unique `id` (use `autobus-wordpattern` format, all-lowercase, no spaces).
 * 3. The `name` must include the Arabic name + emoji (e.g. 'اسم pack 🔤').
 * 4. The `categories` array must contain `AutobusCategory` objects — exactly 7 entries, each with a distinct `group`.
 * 5. `group` values must be from the exported `CategoryGroup` union type.
 * 6. Run `npm run typecheck` to verify the TypeScript.
 * 7. To add a new category group, extend the `CategoryGroup` union in `lib/types.ts`.
 */
