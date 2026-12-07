import type { FeatureId } from './registry';

/**
 * Plain-language help for every page: what it is, how to use it, where its
 * data comes from. Shown by the "?" button in the header, opened once on a
 * page's first visit, and used for the one-liners in the More sheet.
 */
export interface PageGuide {
  /** Short page name, also the header title on a phone. */
  title: string;
  /** One line: what this page is for. */
  what: string;
  /** Two to four short how-to lines. */
  steps: string[];
  /** Where the page's data comes from, when that is not obvious. */
  source?: string;
}

export const GUIDES: Record<FeatureId, PageGuide> = {
  dashboard: {
    title: 'Home',
    what: 'Your day at a glance, and Jarvis, your assistant.',
    steps: [
      'Type or say what you need: "plan my day", "add a task to call the bank", "how am I doing?".',
      'The numbers up top are today: score, streak, open tasks and habits done.',
      'Jarvis can also open pages for you. Try "open Reels".',
    ],
  },
  arena: {
    title: 'Arena',
    what: 'Your habit board, with friends if you want.',
    steps: [
      'Tick a habit once it is done. Ticks build your score and streak.',
      'Join a room to share a board and a live leaderboard with friends.',
      'Puzzle: the picture your ticks build, plus games with your room.',
    ],
  },
  physio: {
    title: 'Physio',
    what: 'Recovery, mobility and posture guidance.',
    steps: ['Tell it what hurts or what you want to improve.', 'Follow the routine it gives you and log how it went.'],
  },
  business: {
    title: 'Strategy',
    what: 'Your freelance offer, pipeline and outreach in one place.',
    steps: [
      'Command: your offer and the five-step funnel, from new lead to call booked.',
      'Validate and Offer: check an idea, then write what you sell.',
      'Prospects and Outreach: who to contact, and the message to send them.',
      'Ideas: anything else you are thinking about.',
    ],
  },
  vision: {
    title: 'Vision',
    what: 'Pictures and goals you are working toward.',
    steps: ['Add an image or a goal.', 'Open it when you need a reminder of why.'],
  },
  buy_list: {
    title: 'Buy list',
    what: 'Things to buy, so they stop living in your head.',
    steps: ['Add an item.', 'Tick it off once it is bought.'],
  },
  planning: {
    title: 'Daily planning',
    what: 'Jarvis drafts a plan for your day; nothing goes to Google Calendar until you approve it.',
    steps: ['On Home, ask Jarvis to "plan my day".'],
  },
  insights: {
    title: 'Insights',
    what: 'Short nudges from Jarvis during your active hours.',
    steps: ['They show up on their own. Turn them off in Settings if you do not want them.'],
  },
  journal: {
    title: 'Journal',
    what: 'Write or speak a journal entry.',
    steps: ['Type, or tap the mic and talk.', 'With Obsidian connected, entries also save to your notes.'],
  },
  gmail: {
    title: 'Gmail',
    what: 'Summaries of your inbox and flags on what is urgent. It never sends email for you.',
    steps: ['Connect Google in Settings, Connections.', 'Then ask Jarvis "anything urgent in my email?".'],
  },
  stocks: {
    title: 'Stocks',
    what: 'Portfolio, watchlist, budget and net worth.',
    steps: ['Add holdings by hand, or link Zerodha (read-only) in Settings, Connections.'],
  },
  timetable: {
    title: 'Timetable',
    what: 'Your weekly classes.',
    steps: [
      'Add each class once, with its day and time.',
      'With Telegram connected, Jarvis texts you 5 minutes before each class.',
    ],
  },
  attendance: {
    title: 'Attendance',
    what: 'Mark each class attended or missed and see your percentage per subject.',
    steps: ['Classes come from your Timetable.', 'Tap attended or missed after each class.'],
  },
  internships: {
    title: 'Jobs',
    what: 'The internship hunt Muse runs for you. Muse finds and scores; you decide.',
    steps: [
      'Due today: deadlines that close today. Do these first.',
      'Apply queue: the ones you said yes to.',
      'On a row: open it, apply, or skip it. Muse sees what you choose.',
    ],
    source: 'Muse adds and updates these from its own searches.',
  },
  home: {
    title: 'Home',
    what: 'The Jarvis on your laptop, from anywhere.',
    steps: [
      'Ask Jarvis: type, or tap the mic on your phone keyboard. He answers out loud at home and here.',
      'Start CCTV to watch the room live. Stop it the same way.',
      'Lights, learning a new face, and switching mics on or off all work while Jarvis is running.',
    ],
  },
  reels: {
    title: 'Reels',
    what: 'Every reel you send Muse, checked and sorted.',
    steps: [
      'Tap a tile to see that group of reels.',
      'Swipe review: one reel at a time. Swipe left to keep, right to discard, up to implement. Tap ▶ to play the reel here.',
      'The tag on each reel is Muse\'s call: Do ASAP, Worth it, or Crap.',
    ],
    source: 'Muse writes these after you share a reel with it.',
  },
  custom: {
    title: 'My modules',
    what: 'Your own trackers: counters, lists and charts.',
    steps: ['Ask Jarvis to make one, for example "make a water tracker".', 'Or build one here by hand.'],
  },
};

export const guideFor = (id: FeatureId): PageGuide => GUIDES[id];
