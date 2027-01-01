// The words and defaults: habits, questions, quotes, themes.

export type Dim = 'Mind' | 'Body' | 'Career' | 'Relationships' | 'Character';
export const DIMS: Dim[] = ['Mind', 'Body', 'Career', 'Relationships', 'Character'];

export const CATEGORIES = [
  'Knowledge and career', 'Physical health', 'Self-care',
  'Mental and emotional health', 'Relationships and character', 'Personal discipline',
] as const;
export type Category = (typeof CATEGORIES)[number];

export interface Habit {
  id: string; name: string; cat: Category; dim: Dim; core: boolean; paused: boolean; days: number[]; order: number; custom?: boolean;
}

const ALL = [0, 1, 2, 3, 4, 5, 6];
const K = CATEGORIES;
type Seed = [id: string, name: string, dim: Dim, core?: 1];
const SEEDS: Record<Category, Seed[]> = {
  [K[0]]: [
    ['read', 'Read for 45 minutes', 'Mind', 1], ['podcast', 'Complete an educational podcast', 'Mind'],
    ['concept', 'Learn one new medical concept', 'Career'], ['article', 'Read a research article or guideline', 'Career'],
    ['learned', 'Write down one thing I learned', 'Mind'], ['longterm', 'Work toward a long-term professional goal', 'Career'],
  ],
  [K[1]]: [
    ['exercise', 'Exercise or walk for 30 minutes', 'Body', 1], ['water', 'Drink enough water', 'Body', 1],
    ['meal', 'Eat a balanced meal', 'Body'], ['stretch', 'Stretch for five minutes', 'Body'],
    ['air', 'Get some fresh air', 'Body'], ['sleepprep', 'Prepare for adequate sleep', 'Body'],
  ],
  [K[2]]: [
    ['brusham', 'Brush my teeth in the morning', 'Body'], ['brushpm', 'Brush my teeth before bed', 'Body', 1],
    ['floss', 'Floss', 'Body'], ['shower', 'Shower and maintain personal hygiene', 'Body'],
    ['relax', 'Take time to relax', 'Mind'], ['tidy', 'Keep my room or surroundings clean', 'Character'],
    ['screenfree', 'Spend 15 minutes without a screen', 'Mind'],
  ],
  [K[3]]: [
    ['gratitude', 'Practice gratitude', 'Mind'], ['silence', 'Spend five minutes in silence or meditation', 'Mind'],
    ['overthink', 'Avoid unnecessary overthinking', 'Mind'], ['joy', 'Do something that makes me happy', 'Mind'],
    ['selfkind', 'Be kind to myself', 'Character'], ['scroll', 'Avoid unnecessary social media scrolling', 'Mind'],
  ],
  [K[4]]: [
    ['call', 'Call or message someone I care about', 'Relationships', 1], ['help', 'Help someone without expecting anything back', 'Relationships'],
    ['patient', 'Be patient with others', 'Character'], ['listen', 'Listen without interrupting', 'Relationships'],
    ['argue', 'Avoid unnecessary arguments', 'Relationships'], ['smile', 'Make someone smile', 'Relationships'],
    ['honest', 'Act with honesty and integrity', 'Character'],
  ],
  [K[5]]: [
    ['mit', 'Complete my most important task', 'Career', 1], ['spending', 'Avoid unnecessary spending', 'Character'],
    ['project', 'Work on a personal project', 'Career'], ['procrast', 'Do something I have been procrastinating on', 'Character'],
    ['plan', 'Prepare for tomorrow', 'Character'],
  ],
};
export const DEFAULT_HABITS: Habit[] = CATEGORIES.flatMap((cat, c) =>
  SEEDS[cat].map(([id, name, dim, core], i) => ({ id, name, cat, dim, core: !!core, paused: false, days: ALL, order: c * 100 + i })));
export const SELF_CARE = new Set(['brusham', 'brushpm', 'floss', 'shower', 'relax', 'tidy', 'screenfree']);

// ---- kinds of day

export type DayType = 'work' | 'oncall' | 'postcall' | 'weekend' | 'vacation' | 'recovery';
export interface DayKind { name: string; note: string; target: number; reading: number; skip: string[]; mark: string }
/** target: how many core habits make this a full day. reading: share of the usual minutes. */
export const DAY_TYPES: Record<DayType, DayKind> = {
  work: { name: 'Regular workday', note: 'Your usual rhythm.', target: 99, reading: 1, skip: [], mark: 'Work' },
  oncall: { name: 'On-call day', note: 'The pager comes first. Three small things is a full day.', target: 3, reading: 1 / 3, skip: ['podcast', 'goal'], mark: 'Call' },
  postcall: { name: 'Post-call day', note: 'Sleep is the work today. Anything else is extra.', target: 2, reading: 0, skip: ['goal', 'reading', 'podcast'], mark: 'Post' },
  weekend: { name: 'Weekend', note: 'Room for people, rest and longer reading.', target: 5, reading: 1, skip: ['goal'], mark: 'Off' },
  vacation: { name: 'Vacation', note: 'Be where you are.', target: 3, reading: 4 / 9, skip: ['goal', 'podcast'], mark: 'Away' },
  recovery: { name: 'Recovery day', note: 'Gentle on purpose. Two small things is plenty.', target: 2, reading: 2 / 9, skip: ['goal', 'reading', 'podcast'], mark: 'Rest' },
};

export const BAD_DAY: [string, string][] = [
  ['eat', 'Eat something'], ['water', 'Drink water'], ['brush', 'Brush my teeth'], ['breathe', 'Take a moment to breathe'], ['rest', 'Get some rest'],
];
export const BAD_DAY_MESSAGE = 'You don’t have to win every day. Taking care of yourself today is enough. Tomorrow is another opportunity.';

export const MOODS = ['Heavy', 'Low', 'Steady', 'Good', 'Bright'];

// ---- evening questions

export type QType = 'text' | 'yes' | 'scale' | 'mood';
export interface Q { id: string; q: string; type: QType; hint?: string }

/** The two-minute version: always these five. */
export const QUICK: Q[] = [
  { id: 'rating', q: 'How was your day overall?', type: 'scale' },
  { id: 'feeling', q: 'How are you feeling right now?', type: 'mood' },
  { id: 'goal', q: 'Did you accomplish your main goal?', type: 'yes' },
  { id: 'best', q: 'What was the best part of today?', type: 'text', hint: 'Something small counts.' },
  { id: 'tomorrow', q: 'What is tomorrow’s most important goal?', type: 'text', hint: 'It will be waiting for you in the morning.' },
];
/** Practical ones, skipped when the app already knows the answer. */
export const CHECKS: Q[] = [
  { id: 'read', q: 'Did you read for 45 minutes?', type: 'yes' },
  { id: 'podcast', q: 'Did you complete your podcast?', type: 'yes' },
  { id: 'brush', q: 'Did you brush your teeth?', type: 'yes' },
  { id: 'care', q: 'Did you take care of yourself?', type: 'yes' },
];
export const DEEP: Q[] = [
  { id: 'learn', q: 'What did you learn today?', type: 'text', hint: 'This goes into your knowledge journal too.' },
  { id: 'impact', q: 'What positive impact did you make today?', type: 'text' },
  { id: 'proud', q: 'What are you proud of?', type: 'text' },
  { id: 'hard', q: 'What was difficult today?', type: 'text' },
  { id: 'better', q: 'What could you have handled better?', type: 'text', hint: 'With the kindness you’d show a colleague.' },
  { id: 'kind', q: 'Did you treat people with kindness?', type: 'yes' },
  { id: 'loved', q: 'Did you give time to the people you love?', type: 'yes' },
  { id: 'future', q: 'Did you do something today that your future self will thank you for?', type: 'text' },
  { id: 'becoming', q: 'Are you becoming the person you want to be?', type: 'text', hint: 'A direction, not a grade.' },
  { id: 'forgive', q: 'What is one thing you need to forgive yourself for?', type: 'text' },
  { id: 'improve', q: 'What is one thing you will improve tomorrow?', type: 'text' },
  { id: 'surprised', q: 'What surprised you today?', type: 'text' },
  { id: 'person', q: 'Who made today better, and do they know?', type: 'text' },
  { id: 'energy', q: 'What gave you energy, and what took it?', type: 'text' },
  { id: 'body', q: 'What was your body trying to tell you today?', type: 'text' },
  { id: 'letgo', q: 'What can you put down before you sleep?', type: 'text' },
];
export const ALL_EVENING = [...QUICK, ...CHECKS, ...DEEP];
/** Six a night, walking the list so that no question comes back the next evening. */
export function deepFor(dayNumber: number): Q[] {
  const n = DEEP.length;
  return Array.from({ length: 6 }, (_, i) => DEEP[(((dayNumber * 6 + i) % n) + n) % n]!);
}

export const WEEKLY: Q[] = [
  { id: 'wins', q: 'What were my three biggest wins?', type: 'text' },
  { id: 'struggle', q: 'What did I struggle with?', type: 'text' },
  { id: 'helped', q: 'What habits helped me?', type: 'text' },
  { id: 'wasted', q: 'What wasted my time?', type: 'text' },
  { id: 'physician', q: 'Did I become a better physician?', type: 'text', hint: 'Keep patients unnamed.' },
  { id: 'human', q: 'Did I become a better human being?', type: 'text' },
  { id: 'loved', q: 'Did I spend enough time with my loved ones?', type: 'text' },
  { id: 'stop', q: 'What should I stop?', type: 'text' },
  { id: 'start', q: 'What should I start?', type: 'text' },
  { id: 'continue', q: 'What should I continue?', type: 'text' },
  { id: 'p1', q: 'First priority for next week', type: 'text' },
  { id: 'p2', q: 'Second priority', type: 'text' },
  { id: 'p3', q: 'Third priority', type: 'text' },
];

export const FUTURE: [string, string][] = [
  ['who', 'Who I want to become by December 31, 2027'],
  ['physician', 'The physician I want to become'],
  ['human', 'The human being I want to become'],
  ['health', 'My health goals'], ['money', 'My financial goals'],
  ['relationships', 'My relationship goals'], ['dreams', 'My personal dreams'],
  ['leave', 'What I want to leave behind in 2026'],
];

export const MONTH_THEMES: [string, string][] = [
  ['Begin', 'Small and repeatable beats grand. Learn the shape of your days.'],
  ['People', 'Give the people you love the first of your time, not what’s left.'],
  ['Strength', 'Move, sleep and eat like someone you’re responsible for.'],
  ['Curiosity', 'Follow one question further than you need to.'],
  ['Patience', 'With patients, with colleagues, with yourself.'],
  ['Halfway', 'Look up. What is working? What would you rather carry no further?'],
  ['Courage', 'Do the thing you keep moving to next week.'],
  ['Rest', 'Recovery is part of the training.'],
  ['Craft', 'One skill, deliberately, a little every day.'],
  ['Generosity', 'Teach something. Help without keeping count.'],
  ['Gratitude', 'Notice what you’d miss.'],
  ['Return', 'Gather the year. Open the letter.'],
];

/**
 * One line a day. Where there's a name, it's a line from a work I can point
 * to (older translations, out of copyright). The rest were written for
 * this app and carry no name, rather than borrowing one.
 */
export const LINES: [string, string?][] = [
  ['Begin where you are. The day doesn’t need a better version of you to start.'],
  ['Let us prepare our minds as if we’d come to the very end of life. Let us postpone nothing.', 'Seneca, Letters, 101'],
  ['You have cared for strangers at 3 a.m. You can offer yourself the same attention at noon.'],
  ['The happiness of your life depends upon the quality of your thoughts.', 'after Marcus Aurelius, Meditations, V'],
  ['Ten honest minutes outlast a perfect plan.'],
  ['We suffer more often in imagination than in reality.', 'Seneca, Letters, 13'],
  ['Small things, done on tired days, are not small.'],
  ['Be quiet enough today to hear what someone is actually telling you.'],
  ['While we are postponing, life speeds by.', 'Seneca, Letters, 1'],
  ['You can be ambitious and gentle in the same hour.'],
  ['What you read tonight will meet someone you treat next year.'],
  ['Our main business is not to see what lies dimly at a distance, but to do what lies clearly at hand.', 'Thomas Carlyle, quoted by William Osler'],
  ['Rest before you’ve earned it. That is when it works.'],
  ['The impediment to action advances action. What stands in the way becomes the way.', 'Marcus Aurelius, Meditations, V'],
  ['Nobody remembers the inbox. Somebody will remember that you sat down.'],
  ['Progress is mostly returning.'],
  ['I learned that if one advances confidently in the direction of his dreams, he will meet with a success unexpected in common hours.', 'Henry David Thoreau, Walden (abridged)'],
  ['You don’t have to feel ready. You have to open the book.'],
  ['Kindness costs a minute and keeps for years.'],
  ['No man is free who is not master of himself.', 'Epictetus, Fragments'],
  ['Your worth was never on the checklist.'],
  ['Let today be ordinary and well lived.'],
  ['To see a World in a Grain of Sand, and a Heaven in a Wild Flower.', 'William Blake, Auguries of Innocence'],
  ['The long road is made of evenings like this one.'],
  ['Ask the better question, then wait for the answer.'],
  ['The best way of avenging yourself is not to become like the wrongdoer.', 'Marcus Aurelius, Meditations, VI'],
  ['Someone is calmer today because you were.'],
  ['Trust thyself: every heart vibrates to that iron string.', 'Ralph Waldo Emerson, Self-Reliance'],
  ['Do the next right thing, at a human pace.'],
  ['A missed day is a gap in a calendar, not a crack in you.'],
  ['It is not that we have a short time to live, but that we waste much of it.', 'Seneca, On the Shortness of Life'],
  ['Call the person you thought of just now.'],
  ['Learn one thing well enough to explain it kindly.'],
  ['Hope is the thing with feathers that perches in the soul.', 'Emily Dickinson'],
  ['You’re allowed to be a beginner at something.'],
  ['Discipline is a way of keeping promises to someone you’ll become.'],
  ['First say to yourself what you would be; and then do what you have to do.', 'Epictetus, Discourses, III'],
  ['Breathe out a little longer than you breathed in.'],
  ['Be the colleague you needed in your first year.'],
  ['Nothing great is created suddenly, any more than a bunch of grapes or a fig.', 'Epictetus, Discourses, I'],
  ['Choose one thing to do slowly today.'],
  ['The walk counts even if it’s to the far car park.'],
  ['The soul becomes dyed with the colour of its thoughts.', 'Marcus Aurelius, Meditations, V'],
  ['You can change your mind about the whole day at four in the afternoon.'],
  ['Pay attention; it’s the rarest thing you can give.'],
  ['I am large, I contain multitudes.', 'Walt Whitman, Song of Myself'],
  ['Finish something small. Let it carry you.'],
  ['Honesty now saves courage later.'],
  ['The journey of a thousand miles begins with a single step.', 'Lao Tzu, Tao Te Ching, 64'],
  ['Let someone else be right today.'],
  ['Sleep is not time taken from your work.'],
  ['As long as you live, keep learning how to live.', 'Seneca, Letters, 76'],
  ['What would make tonight’s version of you quietly glad?'],
  ['Write it down. Good days are easy to lose.'],
  ['He who knows others is wise; he who knows himself is enlightened.', 'Lao Tzu, Tao Te Ching, 33'],
  ['There is time for one page.'],
  ['You have got through every hard shift so far.'],
  ['Finish each day and be done with it. You have done what you could.', 'Ralph Waldo Emerson, letter to his daughter'],
  ['Put the phone in another room and see who you are for fifteen minutes.'],
  ['Gratitude is attention that stayed a moment longer.'],
  ['Waste no more time arguing what a good man should be. Be one.', 'Marcus Aurelius, Meditations, X'],
  ['Strength can look like going to bed.'],
];

export const greetingFor = (min: number) =>
  min < 240 ? 'Still up' : min < 720 ? 'Good morning' : min < 1020 ? 'Good afternoon' : min < 1320 ? 'Good evening' : 'A quiet night';
