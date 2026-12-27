import {
  Apple,
  Baby,
  Backpack,
  Bed,
  Beef,
  Beer,
  Bike,
  BookOpen,
  Bus,
  CakeSlice,
  Camera,
  Candy,
  Car,
  Cat,
  Cigarette,
  Coffee,
  Cookie,
  Croissant,
  CupSoda,
  Dog,
  Donut,
  Droplets,
  Drumstick,
  Dumbbell,
  Egg,
  Film,
  Fish,
  Flower2,
  Gamepad2,
  Gem,
  Gift,
  Glasses,
  Hamburger,
  Hammer,
  Headphones,
  Hotel,
  IceCreamCone,
  Laptop,
  Lightbulb,
  Milk,
  Music,
  Package,
  PawPrint,
  Pizza,
  PlugZap,
  Popcorn,
  Salad,
  Sandwich,
  Scissors,
  Shirt,
  Smartphone,
  Sofa,
  Soup,
  SquareParking,
  Sprout,
  Ticket,
  TrainFront,
  Truck,
  Tv,
  Watch,
  Wine,
  Wrench,
  type LucideIcon,
} from 'lucide-react-native';

import { keywordRegex, normalizeText } from './text';

/**
 * What was bought, when the description names it: "coffee" gets a coffee mug,
 * "pizza" a slice. Checked in order (first match wins), so specific items
 * come before broad ones ("coffee mug" is still a mug: Coffee). The entry's
 * category keeps its color; only the symbol changes. Brands with a logo are
 * handled separately (merchants.ts).
 */
const ITEM_RULES: readonly { Icon: LucideIcon; keywords: readonly string[] }[] = [
  {
    Icon: Coffee,
    keywords: [
      'coffee',
      'coffee mug',
      'mug',
      'latte',
      'espresso',
      'cappuccino',
      'americano',
      'mocha',
      'chai',
      'tea',
      'cafe',
    ],
  },
  {
    Icon: CupSoda,
    keywords: [
      'soda',
      'coke',
      'pepsi',
      'soft drink',
      'juice',
      'smoothie',
      'boba',
      'milkshake',
      'energy drink',
      'water bottle',
    ],
  },
  { Icon: Beer, keywords: ['beer', 'beers', 'brewery', 'pub'] },
  { Icon: Wine, keywords: ['wine', 'liquor', 'whiskey', 'vodka', 'cocktail', 'drinks', 'bar tab'] },
  { Icon: Pizza, keywords: ['pizza'] },
  { Icon: Hamburger, keywords: ['burger', 'burgers', 'hamburger', 'cheeseburger'] },
  { Icon: Sandwich, keywords: ['sandwich', 'sandwiches', 'taco', 'tacos', 'burrito'] },
  { Icon: Drumstick, keywords: ['chicken', 'wings', 'biryani', 'fried chicken'] },
  { Icon: Soup, keywords: ['soup', 'ramen', 'noodles', 'pho', 'curry'] },
  { Icon: Salad, keywords: ['salad', 'salads'] },
  { Icon: Donut, keywords: ['donut', 'donuts', 'doughnut', 'doughnuts'] },
  {
    Icon: CakeSlice,
    keywords: ['cake', 'cakes', 'pastry', 'pastries', 'dessert', 'desserts', 'bakery', 'cupcake', 'cupcakes'],
  },
  { Icon: IceCreamCone, keywords: ['ice cream', 'icecream', 'gelato', 'frozen yogurt', 'froyo'] },
  { Icon: Cookie, keywords: ['cookie', 'cookies', 'biscuits'] },
  { Icon: Candy, keywords: ['candy', 'chocolate', 'chocolates', 'sweets'] },
  { Icon: Croissant, keywords: ['croissant', 'bread', 'bagel', 'bagels'] },
  { Icon: Popcorn, keywords: ['popcorn', 'snacks', 'chips'] },
  { Icon: Milk, keywords: ['milk', 'dairy', 'yogurt'] },
  { Icon: Egg, keywords: ['egg', 'eggs'] },
  { Icon: Fish, keywords: ['fish', 'seafood', 'sushi', 'shrimp', 'salmon'] },
  { Icon: Beef, keywords: ['meat', 'beef', 'steak', 'mutton', 'pork', 'lamb'] },
  { Icon: Apple, keywords: ['fruit', 'fruits', 'apples', 'bananas', 'vegetables', 'veggies', 'produce'] },

  {
    Icon: Wrench,
    keywords: ['car repair', 'car service', 'oil change', 'mechanic', 'repair', 'repairs', 'tires', 'tyres', 'brakes'],
  },
  { Icon: Droplets, keywords: ['car wash', 'carwash'] },
  { Icon: SquareParking, keywords: ['parking', 'garage fee', 'valet'] },
  { Icon: PlugZap, keywords: ['ev charging', 'charging station', 'supercharger'] },
  { Icon: TrainFront, keywords: ['train', 'metro', 'subway ride', 'amtrak'] },
  { Icon: Bus, keywords: ['bus', 'bus ticket', 'bus fare'] },
  { Icon: Bike, keywords: ['bike', 'bicycle', 'scooter'] },
  {
    Icon: Car,
    keywords: ['car payment', 'car loan', 'car insurance', 'auto insurance', 'car', 'rental car', 'car rental'],
  },
  { Icon: Truck, keywords: ['moving', 'movers', 'u-haul', 'uhaul'] },
  { Icon: Hotel, keywords: ['hotel', 'motel', 'resort'] },

  { Icon: Film, keywords: ['movie', 'movies', 'cinema', 'theatre', 'theater'] },
  { Icon: Ticket, keywords: ['tickets', 'ticket', 'concert', 'game ticket'] },
  {
    Icon: Gamepad2,
    keywords: ['video game', 'video games', 'game', 'games', 'gaming', 'playstation', 'xbox', 'nintendo'],
  },
  { Icon: Music, keywords: ['music', 'album', 'songs'] },
  { Icon: Tv, keywords: ['tv', 'television', 'streaming'] },

  { Icon: Smartphone, keywords: ['phone', 'iphone', 'smartphone', 'mobile', 'phone case', 'charger'] },
  { Icon: Laptop, keywords: ['laptop', 'computer', 'macbook', 'monitor', 'keyboard'] },
  { Icon: Headphones, keywords: ['headphones', 'earbuds', 'airpods', 'headset', 'speaker'] },
  { Icon: Camera, keywords: ['camera', 'photos', 'photo print', 'prints'] },
  { Icon: Watch, keywords: ['watch', 'smartwatch'] },
  {
    Icon: Shirt,
    keywords: [
      'shirt',
      'shirts',
      't-shirt',
      'tshirt',
      'clothes',
      'clothing',
      'dress',
      'jeans',
      'jacket',
      'shoes',
      'sneakers',
      'hoodie',
    ],
  },
  { Icon: Glasses, keywords: ['glasses', 'sunglasses', 'eyeglasses', 'contacts', 'contact lenses'] },
  { Icon: Gem, keywords: ['jewelry', 'jewellery', 'necklace', 'earrings'] },
  { Icon: Gift, keywords: ['gift', 'gifts', 'present', 'presents', 'birthday'] },
  { Icon: Flower2, keywords: ['flowers', 'flower', 'bouquet'] },
  { Icon: Sprout, keywords: ['plants', 'plant', 'garden', 'gardening', 'seeds'] },
  { Icon: Sofa, keywords: ['furniture', 'sofa', 'couch', 'chair', 'desk'] },
  { Icon: Bed, keywords: ['bed', 'mattress', 'pillow', 'bedding'] },
  { Icon: Lightbulb, keywords: ['light bulb', 'bulbs', 'lamp', 'lights'] },
  { Icon: Hammer, keywords: ['tools', 'hardware', 'home repair', 'paint', 'plumber', 'electrician'] },
  { Icon: Package, keywords: ['package', 'shipping', 'postage', 'courier', 'delivery'] },
  { Icon: BookOpen, keywords: ['book', 'books', 'textbook', 'magazine', 'notebook'] },
  { Icon: Backpack, keywords: ['backpack', 'school supplies', 'stationery'] },

  { Icon: Scissors, keywords: ['haircut', 'hair cut', 'salon', 'barber', 'spa', 'nails', 'manicure'] },
  { Icon: Dumbbell, keywords: ['gym', 'fitness', 'workout', 'yoga', 'membership fee'] },
  { Icon: Baby, keywords: ['baby', 'diapers', 'diaper', 'daycare', 'formula', 'toys', 'toy'] },
  { Icon: Dog, keywords: ['dog', 'dog food', 'puppy'] },
  { Icon: Cat, keywords: ['cat', 'cat food', 'kitten', 'litter'] },
  { Icon: PawPrint, keywords: ['pet', 'pets', 'pet food', 'vet', 'veterinarian', 'grooming'] },
  { Icon: Cigarette, keywords: ['cigarettes', 'cigarette', 'tobacco', 'vape'] },
];

const compiled = ITEM_RULES.map((r) => ({ Icon: r.Icon, regex: keywordRegex(r.keywords) }));

/** The symbol for an item named in the description, or undefined when nothing specific was named. */
export function itemIconFor(...texts: (string | null | undefined)[]): LucideIcon | undefined {
  const text = normalizeText(texts.filter(Boolean).join(' '));
  if (!text) return undefined;
  return compiled.find((r) => r.regex.test(text))?.Icon;
}

type ItemGroup = 'food' | 'transport' | 'fun' | 'stuff' | 'care';

const GROUPS: Record<ItemGroup, readonly LucideIcon[]> = {
  food: [
    Coffee,
    CupSoda,
    Beer,
    Wine,
    Pizza,
    Hamburger,
    Sandwich,
    Drumstick,
    Soup,
    Salad,
    Donut,
    CakeSlice,
    IceCreamCone,
    Cookie,
    Candy,
    Croissant,
    Popcorn,
    Milk,
    Egg,
    Fish,
    Beef,
    Apple,
  ],
  transport: [Wrench, Droplets, SquareParking, PlugZap, TrainFront, Bus, Bike, Car, Truck, Hotel],
  fun: [Film, Ticket, Gamepad2, Music, Tv],
  stuff: [
    Smartphone,
    Laptop,
    Headphones,
    Camera,
    Watch,
    Shirt,
    Glasses,
    Gem,
    Gift,
    Flower2,
    Sprout,
    Sofa,
    Bed,
    Lightbulb,
    Hammer,
    Package,
    BookOpen,
    Backpack,
  ],
  care: [Scissors, Dumbbell, Baby, Dog, Cat, PawPrint, Cigarette],
};

/** Categories where each kind of item makes sense: a wristwatch never stands for a Dining entry ("First Watch"). */
const GROUP_CATEGORIES: Record<ItemGroup, readonly string[]> = {
  food: ['dining', 'groceries'],
  transport: ['transport', 'fuel', 'travel'],
  fun: ['entertainment', 'shopping', 'travel'],
  stuff: ['shopping', 'education', 'rent', 'utilities'],
  care: ['shopping', 'medication', 'entertainment'],
};

const groupOf = new Map<LucideIcon, ItemGroup>(
  (Object.keys(GROUPS) as ItemGroup[]).flatMap((group) => GROUPS[group].map((Icon) => [Icon, group] as const)),
);

/**
 * Whether an item's symbol fits an entry's category. Entries in a generic
 * category ("Other Expense") take any item; others only items of their kind.
 */
export function itemIconFits(Icon: LucideIcon, categorySlug: string, generic: boolean): boolean {
  if (generic) return true;
  const group = groupOf.get(Icon);
  return !!group && GROUP_CATEGORIES[group].includes(categorySlug);
}

const anyItem = new RegExp(compiled.map((r) => r.regex.source).join('|'), 'g');

/** The description with every item word taken out ("Gqt Movie" → "gqt", "Coffee Mug" → ""). */
export function withoutItemWords(text: string): string {
  return normalizeText(normalizeText(text).replace(anyItem, ' '));
}
