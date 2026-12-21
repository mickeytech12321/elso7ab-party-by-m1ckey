/**
 * Seed data for the Elso7ab Party Autobus packs.
 * Edit this file to add new packs or categories. Pack ids and category
 * ids are stable — they are also seeded into Supabase party_packs.
 * Game content stays Arabic in both UI languages.
 */

import type { AutobusPack } from '@/lib/types';

export const AUTOBUS_PACKS: AutobusPack[] = [
  {
    id: 'autobus-classic',
    kind: 'autobus',
    name: 'الكلاسيك',
    emoji: '🎲',
    blurb: 'اللعبة الأصلية زي ما لعبناها على الورق: أسماء وحيوانات وبلاد ومهن',
    categories: [
      { id: 'c1', name: 'اسم ولد', emoji: '👦', group: 'name' },
      { id: 'c2', name: 'اسم بنت', emoji: '👧', group: 'name' },
      { id: 'c3', name: 'حيوان', emoji: '🐕', group: 'animal' },
      { id: 'c4', name: 'نبات', emoji: '🌿', group: 'plant' },
      { id: 'c5', name: 'جماد', emoji: '🪨', group: 'object' },
      { id: 'c6', name: 'بلد', emoji: '🌍', group: 'country' },
      { id: 'c7', name: 'مهنة', emoji: '🧑‍💼', group: 'job' },
    ],
  },
  {
    id: 'autobus-egypt',
    kind: 'autobus',
    name: 'مصري على الآخر',
    emoji: '🇪🇬',
    blurb: 'مصر من أولها لآخرها: أكلات ومحافظات وأفلام ولاعيبة كورة',
    categories: [
      { id: 'c1', name: 'أكلة مصرية', emoji: '🍛', group: 'food' },
      { id: 'c2', name: 'محافظة', emoji: '📍', group: 'country' },
      { id: 'c3', name: 'فيلم مصري', emoji: '🎥', group: 'movie' },
      { id: 'c4', name: 'ممثل', emoji: '🎭', group: 'person' },
      { id: 'c5', name: 'أغنية', emoji: '🎵', group: 'song' },
      { id: 'c6', name: 'لاعب كورة', emoji: '⚽', group: 'job' },
      { id: 'c7', name: 'مكان في مصر', emoji: '🕌', group: 'place' },
    ],
  },
  {
    id: 'autobus-food',
    kind: 'autobus',
    name: 'أكل وشرب',
    emoji: '🍽️',
    blurb: 'للعشاق الأكل: أكلات ومشروبات وفواكه وحلويات من كل مطبخ',
    categories: [
      { id: 'c1', name: 'أكلة', emoji: '🍲', group: 'food' },
      { id: 'c2', name: 'مشروب', emoji: '🥤', group: 'drink' },
      { id: 'c3', name: 'فاكهة', emoji: '🍎', group: 'fruit' },
      { id: 'c4', name: 'خضار', emoji: '🥦', group: 'veg' },
      { id: 'c5', name: 'حلو', emoji: '🍰', group: 'dessert' },
      { id: 'c6', name: 'مطبخ عالمي', emoji: '🌍', group: 'misc' },
      { id: 'c7', name: 'مشروب رمضاني', emoji: '🌙', group: 'drink' },
    ],
  },
  {
    id: 'autobus-animal',
    kind: 'autobus',
    name: 'عالم الحيوان',
    emoji: '🦁',
    blurb: 'من الأسد للنحلة: حيوانات برية وبحرية وطيور وحشرات',
    categories: [
      { id: 'c1', name: 'حيوان بري', emoji: '🦁', group: 'animal' },
      { id: 'c2', name: 'طائر', emoji: '🦜', group: 'animal' },
      { id: 'c3', name: 'حيوان بحري', emoji: '🐟', group: 'animal' },
      { id: 'c4', name: 'حشرة', emoji: '🐛', group: 'animal' },
      { id: 'c5', name: 'حيوان أليف', emoji: '🐱', group: 'animal' },
      { id: 'c6', name: 'حيوان مفترس', emoji: '🐆', group: 'animal' },
      { id: 'c7', name: 'طائر مش بيطير', emoji: '🐧', group: 'animal' },
    ],
  },
  {
    id: 'autobus-cinema',
    kind: 'autobus',
    name: 'سينما ومسلسلات',
    emoji: '🎬',
    blurb: 'لعشاق الشاشة: أفلام ومسلسلات ونجوم وأغاني أفلام',
    categories: [
      { id: 'c1', name: 'اسم فيلم', emoji: '🎥', group: 'movie' },
      { id: 'c2', name: 'اسم ممثل', emoji: '🎭', group: 'person' },
      { id: 'c3', name: 'اسم ممثلة', emoji: '🌟', group: 'person' },
      { id: 'c4', name: 'اسم مسلسل', emoji: '📺', group: 'series' },
      { id: 'c5', name: 'شخصية مشهورة', emoji: '⭐', group: 'person' },
      { id: 'c6', name: 'أغنية فيلم', emoji: '🎵', group: 'song' },
      { id: 'c7', name: 'مخرج', emoji: '🎬', group: 'person' },
    ],
  },
];
