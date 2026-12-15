// Game tuning in one place: districts, cars, speeds and timings.

export const DISTRICTS = [
  { name: 'Maple Flats', stars: 0, pay: 1.0, lot: 0x8fd16a, land: 0x9fdb7c, map: '#9fdb7c', mapLot: '#86c962' },
  { name: 'Brightline Downtown', stars: 6, pay: 1.4, lot: 0xc9ced8, land: 0xb9bfcc, map: '#b9bfcc', mapLot: '#d4d8e1' },
  { name: 'Sunbay Strip', stars: 15, pay: 1.8, lot: 0xf3dea0, land: 0xf0d58e, map: '#f0d58e', mapLot: '#f6e4b0' },
  { name: 'Cedar Hills', stars: 26, pay: 2.2, lot: 0x72bd5c, land: 0x66b052, map: '#66b052', mapLot: '#5aa047' },
];

// Speeds are meters per second. max 19 is about 42 mph.
export const CARS = [
  { id: 'rust', name: 'Rustbucket', price: 0, max: 19, accel: 6.5, grip: 1.7, type: 'sedan', color: 0xa8704f, len: 4.0, wid: 1.9, h: 0.8, cab: 0.55, rust: true,
    blurb: 'Your first ride. It rattles, but it runs.' },
  { id: 'pep', name: 'Pep Hatch', price: 300, max: 25, accel: 8.5, grip: 1.9, type: 'hatch', color: 0x2fb38f, len: 3.7, wid: 1.85, h: 0.85, cab: 0.6,
    blurb: 'Zippy little hatchback for city corners.' },
  { id: 'comet', name: 'Comet Coupe', price: 900, max: 31, accel: 11, grip: 2.05, type: 'coupe', color: 0x2f5fd8, len: 4.2, wid: 1.95, h: 0.7, cab: 0.45,
    blurb: 'Smooth coupe with a real engine.' },
  { id: 'breeze', name: 'Breeze GT', price: 2000, max: 37, accel: 13.5, grip: 2.2, type: 'convertible', color: 0xc40f1d, len: 4.4, wid: 2.0, h: 0.62, cab: 0.42, spoiler: true,
    blurb: 'Top down, sun out, very red.' },
  { id: 'bolt', name: 'Lightning Lux', price: 4000, max: 44, accel: 16, grip: 2.35, type: 'sports', color: 0xf0b21e, len: 4.6, wid: 2.05, h: 0.58, cab: 0.4, spoiler: true,
    blurb: 'The fastest car in the city. Mind the speed limit.' },
];

export const SPEED_LIMIT = 20.2; // 45 mph
export const MPH = 2.237;
export const DAY_LENGTH = 360; // seconds for a full day and night
export const SAVE_EVERY = 4; // seconds

export const JOB_TYPES = {
  pizza: { label: 'Pizza Delivery', short: 'PIZZA', color: 0xff7a3d, css: '#ff7a3d', base: 34 },
  taxi: { label: 'Taxi Ride', short: 'TAXI', color: 0xffcf2e, css: '#ffcf2e', base: 44 },
  package: { label: 'Package Run', short: 'PACKAGE', color: 0x3ea6ff, css: '#3ea6ff', base: 40 },
  mayor: { label: 'The Big Game', short: 'MAYOR', color: 0xffd700, css: '#ffd700', base: 0 },
};

export const NAMES = ['Rosa', 'Dev', 'Mina', 'Theo', 'Priya', 'Sam', 'Luca', 'Ada', 'Jo', 'Kai', 'Noor', 'Ben',
  'Ivy', 'Omar', 'Hana', 'Felix', 'Gus', 'Lena', 'Rafi', 'June', 'Milo', 'Tess', 'Wren', 'Abe'];
