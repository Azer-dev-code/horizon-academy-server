import { Router, type Request, type Response } from 'express';
import { requireAuth } from './auth.js';
import { execute, getSetting, queryAll, queryOne } from './db.js';
import { getUniqueA1ListeningUnit } from './listening-a1-unique.js';
import {
  buildCuratedListeningScript,
  LISTENING_UNITS_180,
} from './listening-curriculum-data.js';
import { READING_UNITS_180, type CefrLevel } from './reading-curriculum-data.js';

export const digitalAcademyRouter = Router();

export type AcademySkill =
  | 'reading'
  | 'listening'
  | 'speaking'
  | 'writing'
  | 'grammar'
  | 'vocabulary';

export type { CefrLevel };

export type ExerciseType =
  | 'multiple_choice'
  | 'true_false'
  | 'fill_blank'
  | 'matching'
  | 'context_usage'
  | 'word_form';

interface BookUnitMeta {
  unitNumber: number;
  title: string;
  topic: string;
  pages: string;
  vocabCount: number;
  exerciseCount: number;
}

interface DigitalBookMeta {
  bookId: string;
  skill: AcademySkill;
  level: CefrLevel;
  bookNumber: number;
  seriesName: string;
  bookTitle: string;
  subtitle: string;
  coverColor: string;
  spineColor: string;
  accentColor: string;
  units: BookUnitMeta[];
}

export interface VocabItem {
  word: string;
  ipa: string;
  partOfSpeech: string;
  definition: string;
  example: string;
  photoQuery: string;
  imageUrl?: string;
}

export interface DetailedExercise {
  type: ExerciseType;
  question: string;
  sentence?: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
}

export interface TextbookUnitContent {
  version: number;
  unitNumber: number;
  unitTitle: string;
  skill: AcademySkill;
  level: CefrLevel;
  bookTitle: string;
  vocabulary: VocabItem[];
  exercises: DetailedExercise[];
  passage: {
    title: string;
    subtitle: string;
    genre: string;
    durationLabel?: string;
    audioStyle?: 'conversation' | 'informative';
    dialogueTurns?: Array<{
      speaker: string;
      voice: 'female' | 'male';
      text: string;
    }>;
    imageQuery: string;
    imageUrl?: string;
    imageCaption: string;
    paragraphs: string[];
    grammarBox?: {
      ruleTitle: string;
      formula: string;
      note: string;
    };
    writingPrompt?: string;
  };
  comprehensionQuestions: DetailedExercise[];
}

const LEVELS_INFO: Array<{
  level: CefrLevel;
  bookNumber: number;
  label: string;
  coverColor: string;
  spineColor: string;
  accentColor: string;
}> = [
  { level: 'A1', bookNumber: 1, label: 'Starter', coverColor: '#0F766E', spineColor: '#115E59', accentColor: '#5EEAD4' },
  { level: 'A2', bookNumber: 2, label: 'Elementary', coverColor: '#0369A1', spineColor: '#075985', accentColor: '#7DD3FC' },
  { level: 'B1', bookNumber: 3, label: 'Intermediate', coverColor: '#1D4ED8', spineColor: '#1E3A8A', accentColor: '#93C5FD' },
  { level: 'B2', bookNumber: 4, label: 'Upper-Intermediate', coverColor: '#6D28D9', spineColor: '#4C1D95', accentColor: '#C4B5FD' },
  { level: 'C1', bookNumber: 5, label: 'Advanced', coverColor: '#B45309', spineColor: '#78350F', accentColor: '#FCD34D' },
  { level: 'C2', bookNumber: 6, label: 'Mastery', coverColor: '#9F1239', spineColor: '#881337', accentColor: '#FDA4AF' },
];

const SKILL_SERIES_TITLES: Record<AcademySkill, { series: string; subtitle: string }> = {
  reading: { series: 'Horizon Reading Series', subtitle: 'Illustrated Multi-Paragraph Passages, 30-Word Lexicons & Deep Comprehension' },
  listening: { series: 'Horizon Listening Lab', subtitle: 'Natural-Voice Audio Passages, Transcripts & Ear-Training Workbooks' },
  speaking: { series: 'Horizon Speaking Studio', subtitle: 'Listen & Repeat Readers, Real Dialogues & Pronunciation Training' },
  writing: { series: 'Horizon Writing Workshop', subtitle: 'Model Essays, 30-Word Vocabulary Banks & AI-Evaluated Composition' },
  grammar: { series: 'Horizon Grammar Compendium', subtitle: 'Contextual Reading, Core Rules & 10-Task Interactive Workbooks' },
  vocabulary: { series: 'Horizon Lexicon Builder', subtitle: '30 Visual Words per Unit, Full Glossaries & Context Passages' },
};

// 30 Deep Reading Units per CEFR Level (180 Reading Units across A1 – C2)
const UNIT_TOPICS_BY_LEVEL = READING_UNITS_180;

function buildCatalog(): DigitalBookMeta[] {
  // Active full 180-unit series: Reading (180 units) & Listening (180 units)
  const activeSkills: AcademySkill[] = ['reading', 'listening'];
  const books: DigitalBookMeta[] = [];
  for (const skill of activeSkills) {
    const info = SKILL_SERIES_TITLES[skill];
    for (const lvl of LEVELS_INFO) {
      const unitTopics =
        skill === 'listening'
          ? LISTENING_UNITS_180[lvl.level]
          : UNIT_TOPICS_BY_LEVEL[lvl.level];
      books.push({
        bookId: `${skill}-${lvl.level}`,
        skill,
        level: lvl.level,
        bookNumber: lvl.bookNumber,
        seriesName: info.series,
        bookTitle: `Book ${lvl.bookNumber}: ${lvl.label}`,
        subtitle: info.subtitle,
        coverColor: lvl.coverColor,
        spineColor: lvl.spineColor,
        accentColor: lvl.accentColor,
        units: unitTopics.map((u, idx) => ({
          unitNumber: idx + 1,
          title: u.title,
          topic: u.topic,
          pages:
            skill === 'listening' && 'durationLabel' in u
              ? `⏱ ${(u as { durationLabel: string }).durationLabel}`
              : `pp. ${idx * 12 + 1}–${idx * 12 + 12}`,
          vocabCount: 30,
          exerciseCount: 90,
        })),
      });
    }
  }
  return books;
}

const ALL_BOOKS = buildCatalog();

const photoCache = new Map<string, string>();

async function fetchVisualUrl(query: string): Promise<string> {
  const key = query.trim().toLowerCase();
  if (!key) return '';
  if (photoCache.has(key)) return photoCache.get(key) || '';
  try {
    const r = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query.trim())}`,
      { headers: { 'User-Agent': 'HorizonDigitalAcademy/2.0' } },
    );
    if (!r.ok) {
      photoCache.set(key, '');
      return '';
    }
    const d = (await r.json()) as {
      thumbnail?: { source?: string };
      originalimage?: { source?: string };
    };
    const url = d.thumbnail?.source || d.originalimage?.source || '';
    photoCache.set(key, url);
    return url;
  } catch {
    photoCache.set(key, '');
    return '';
  }
}

// 30-Word Authentic Level-Calibrated Vocabulary Banks (A1 – C2)
const VOCAB_BANKS_30: Record<CefrLevel, Array<[string, string, string, string, string, string]>> = {
  A1: [
    ['neighborhood', '/ˈneɪ.bər.hʊd/', 'noun', 'the area of a town where people live near each other', 'Our neighborhood has a small park and a bakery.', 'Neighborhood'],
    ['routine', '/ruːˈtiːn/', 'noun', 'the regular order of things you do every day', 'Reading for ten minutes is part of my morning routine.', 'Alarm clock'],
    ['bakery', '/ˈbeɪ.kər.i/', 'noun', 'a shop that bakes and sells fresh bread and cakes', 'Warm loaves fill the corner bakery every morning.', 'Bakery'],
    ['friendly', '/ˈfrend.li/', 'adjective', 'kind, warm, and pleasant to other people', 'The shopkeeper is friendly and greets every visitor.', 'Handshake'],
    ['fresh', '/freʃ/', 'adjective', 'newly made, baked, or recently picked', 'We bought fresh apples and warm bread.', 'Apple'],
    ['morning', '/ˈmɔːr.nɪŋ/', 'noun', 'the early part of the day from sunrise to noon', 'The street is peaceful in the early morning.', 'Sunrise'],
    ['window', '/ˈwɪn.dəʊ/', 'noun', 'an opening in a wall with glass to let in light and air', 'She opened the window to feel the cool breeze.', 'Window'],
    ['breeze', '/briːz/', 'noun', 'a gentle, pleasant wind', 'A light summer breeze moved through the trees.', 'Wind'],
    ['sidewalk', '/ˈsaɪd.wɔːk/', 'noun', 'a paved path for people to walk beside a road', 'Children walked safely along the wide sidewalk.', 'Sidewalk'],
    ['corner', '/ˈkɔːr.nər/', 'noun', 'the place where two streets or walls meet', 'A cozy café stands on the sunny corner.', 'Street'],
    ['market', '/ˈmɑːr.kɪt/', 'noun', 'a place where people buy and sell food and goods', 'Families visit the Saturday market for vegetables.', 'Farmers market'],
    ['basket', '/ˈbɑːs.kɪt/', 'noun', 'a container made of woven strips for carrying items', 'He carried a wooden basket full of oranges.', 'Basket'],
    ['tea', '/tiː/', 'noun', 'a warm drink made by pouring hot water over tea leaves', 'They shared a pot of hot tea after breakfast.', 'Tea'],
    ['smile', '/smaɪl/', 'verb', 'to curve your mouth upward to show happiness', 'Neighbors smile when they pass each other.', 'Smile'],
    ['quiet', '/ˈkwaɪ.ət/', 'adjective', 'making little or no noise; peaceful', 'The library is a quiet place to study.', 'Library'],
    ['sunny', '/ˈsʌn.i/', 'adjective', 'bright with warm sunlight', 'It was a sunny afternoon in the park.', 'Sunshine'],
    ['garden', '/ˈɡɑːr.dən/', 'noun', 'a piece of land where flowers or vegetables grow', 'Her grandfather grows tomatoes in the garden.', 'Garden'],
    ['bench', '/bentʃ/', 'noun', 'a long seat for two or more people outdoors', 'Two friends sat on a wooden bench under an oak tree.', 'Park bench'],
    ['bridge', '/brɪdʒ/', 'noun', 'a structure built over a river or road for crossing', 'We walked across the stone bridge at noon.', 'Bridge'],
    ['river', '/ˈrɪv.ər/', 'noun', 'a large natural stream of water flowing across land', 'Small boats moved slowly down the river.', 'River'],
    ['station', '/ˈsteɪ.ʃən/', 'noun', 'a building where trains or buses stop for passengers', 'The train arrives at the central station at eight.', 'Train station'],
    ['ticket', '/ˈtɪk.ɪt/', 'noun', 'a printed card or pass allowing travel or entry', 'Please keep your bus ticket until the end of the ride.', 'Ticket'],
    ['schedule', '/ˈskedʒ.uːl/', 'noun', 'a list of planned times for classes or events', 'She checked her weekly study schedule.', 'Calendar'],
    ['notebook', '/ˈnəʊt.bʊk/', 'noun', 'a small book of lined pages for writing notes', 'Every student brings a pen and a notebook.', 'Notebook'],
    ['lesson', '/ˈles.ən/', 'noun', 'a period of time in which a subject is taught', 'Today’s English lesson teaches thirty useful words.', 'Classroom'],
    ['teacher', '/ˈtiː.tʃər/', 'noun', 'a person whose job is to help students learn', 'Our teacher explains new grammar clearly.', 'Teacher'],
    ['classmate', '/ˈklɑːs.meɪt/', 'noun', 'another student in the same class as you', 'I practiced the dialogue with my classmate.', 'Students'],
    ['helpful', '/ˈhelp.fəl/', 'adjective', 'willing to assist or useful to someone', 'A helpful guide showed us the right bus stop.', 'Compass'],
    ['evening', '/ˈiːv.nɪŋ/', 'noun', 'the part of the day between afternoon and night', 'Lanterns glow softly in the evening.', 'Sunset'],
    ['peaceful', '/ˈpiːs.fəl/', 'adjective', 'calm, quiet, and free from worry', 'A peaceful walk helps clear the mind.', 'Park'],
  ],
  A2: [
    ['memorable', '/ˈmem.ər.ə.bəl/', 'adjective', 'special and easy to remember for a long time', 'Our coastal train journey was truly memorable.', 'Coast'],
    ['harbor', '/ˈhɑːr.bər/', 'noun', 'a sheltered area of water where boats and ships dock', 'Fishing boats returned to the harbor at sunset.', 'Harbor'],
    ['explore', '/ɪkˈsplɔːr/', 'verb', 'to travel around a new place to discover it', 'We spent the afternoon exploring narrow historic lanes.', 'Compass'],
    ['recommend', '/ˌrek.əˈmend/', 'verb', 'to suggest something because you believe it is good', 'The hotel manager recommended a family restaurant.', 'Restaurant'],
    ['local', '/ˈləʊ.kəl/', 'adjective', 'belonging to the nearby town or community', 'Tourists enjoyed tasting local honey and pastries.', 'Honey'],
    ['journey', '/ˈdʒɜːr.ni/', 'noun', 'the act of traveling from one place to another', 'The scenic journey took three hours by rail.', 'Train'],
    ['luggage', '/ˈlʌɡ.ɪdʒ/', 'noun', 'bags and suitcases carried while traveling', 'He placed his luggage neatly on the overhead rack.', 'Suitcase'],
    ['souvenir', '/ˌsuː.vəˈnɪər/', 'noun', 'a small item bought to remember a place you visited', 'She chose a painted ceramic cup as a souvenir.', 'Pottery'],
    ['lantern', '/ˈlæn.tərn/', 'noun', 'a lamp with a protective case that can be carried or hung', 'Paper lanterns brightened the festival square.', 'Lantern'],
    ['tradition', '/trəˈdɪʃ.ən/', 'noun', 'a custom or belief passed down through generations', 'Sharing tea with guests is a cherished tradition.', 'Tea ceremony'],
    ['habit', '/ˈhæb.ɪt/', 'noun', 'something you do regularly, often without thinking', 'Drinking water every morning is a healthy habit.', 'Water'],
    ['nutrition', '/njuːˈtrɪʃ.ən/', 'noun', 'the food needed for health, energy, and growth', 'Good nutrition supports concentration at school.', 'Vegetables'],
    ['energy', '/ˈen.ər.dʒi/', 'noun', 'the physical and mental strength to stay active', 'A brisk morning walk boosts your energy.', 'Running'],
    ['balance', '/ˈbæl.əns/', 'noun', 'a healthy state where different parts are in right proportion', 'Students need a good balance between study and rest.', 'Balance'],
    ['stretch', '/stretʃ/', 'verb', 'to lengthen your muscles gently before or after exercise', 'Take five minutes to stretch your shoulders.', 'Yoga'],
    ['recipe', '/ˈres.ə.pi/', 'noun', 'a set of instructions for preparing a dish', 'My grandmother taught me her favorite soup recipe.', 'Cooking'],
    ['ingredient', '/ɪnˈɡriː.di.ənt/', 'noun', 'one of the foods combined to make a meal', 'Fresh herbs are the secret ingredient in this dish.', 'Herbs'],
    ['festival', '/ˈfes.tɪ.vəl/', 'noun', 'a public celebration with music, food, and events', 'Musicians gathered from ten towns for the spring festival.', 'Music festival'],
    ['musician', '/mjuːˈzɪʃ.ən/', 'noun', 'a person who plays a musical instrument or sings', 'A street musician played a cheerful violin melody.', 'Violin'],
    ['melody', '/ˈmel.ə.di/', 'noun', 'a pleasing sequence of musical notes; a tune', 'Everyone hummed the gentle melody together.', 'Music'],
    ['curious', '/ˈkjʊə.ri.əs/', 'adjective', 'eager to learn or know more about something', 'Curious learners ask thoughtful questions.', 'Magnifying glass'],
    ['confident', '/ˈkɒn.fɪ.dənt/', 'adjective', 'feeling sure of your own abilities', 'Regular reading makes students more confident speakers.', 'Microphone'],
    ['compare', '/kəmˈpeər/', 'verb', 'to look at two things to see how they are similar or different', 'Smart shoppers compare quality before buying.', 'Shopping'],
    ['budget', '/ˈbʌdʒ.ɪt/', 'noun', 'a plan for how to spend and save money wisely', 'Keeping a monthly budget helps you save for travel.', 'Piggy bank'],
    ['volunteer', '/ˌvɒl.ənˈtɪər/', 'noun', 'a person who freely offers to help without pay', 'Student volunteers planted trees around the school.', 'Tree planting'],
    ['community', '/kəˈmjuː.nə.ti/', 'noun', 'a group of people living in the same place or sharing interests', 'The library is the heart of our community.', 'Community'],
    ['gallery', '/ˈɡæl.ər.i/', 'noun', 'a room or building where art is displayed', 'We admired watercolor paintings in the town gallery.', 'Art gallery'],
    ['postcard', '/ˈpəʊst.kɑːrd/', 'noun', 'a card with a picture on one side sent by mail', 'Amir mailed a colorful postcard to his parents.', 'Postcard'],
    ['adventure', '/ədˈven.tʃər/', 'noun', 'an exciting and unusual experience or trip', 'Every new book feels like an adventure.', 'Mountain'],
    ['grateful', '/ˈɡreɪt.fəl/', 'adjective', 'feeling thankful for kindness or good experiences', 'She felt grateful for the warm welcome.', 'Bouquet'],
  ],
  B1: [
    ['concentration', '/ˌkɒn.sənˈtreɪ.ʃən/', 'noun', 'the ability to direct all your attention to one task', 'Quiet surroundings protect deep concentration.', 'Library'],
    ['distraction', '/dɪˈstræk.ʃən/', 'noun', 'something that pulls your attention away from work', 'Silencing phone alerts removes a major distraction.', 'Smartphone'],
    ['consistent', '/kənˈsɪs.tənt/', 'adjective', 'happening in a steady, reliable way over time', 'Consistent daily study outperforms last-minute cramming.', 'Clock'],
    ['retain', '/rɪˈteɪn/', 'verb', 'to keep information or skills in your memory', 'Speaking new words aloud helps the brain retain them.', 'Brain'],
    ['breakthrough', '/ˈbreɪk.θruː/', 'noun', 'an important sudden advance in understanding or skill', 'Reading one chapter daily led to a fluency breakthrough.', 'Light bulb'],
    ['notification', '/ˌnəʊ.tɪ.fɪˈkeɪ.ʃən/', 'noun', 'an electronic alert sent by an app or device', 'Constant notifications fragment our thinking.', 'Bell'],
    ['architecture', '/ˈɑːr.kɪ.tek.tʃər/', 'noun', 'the art and science of designing buildings', 'Green architecture integrates trees into modern towers.', 'Architecture'],
    ['sustainable', '/səˈsteɪ.nə.bəl/', 'adjective', 'able to continue long-term without harming nature', 'Cities are investing in sustainable public transit.', 'Solar panel'],
    ['ecosystem', '/ˈiː.kəʊ.sɪs.təm/', 'noun', 'a community of living things interacting with their environment', 'Urban parks support a surprisingly rich ecosystem.', 'Forest'],
    ['commute', '/kəˈmjuːt/', 'verb', 'to travel regularly between home and work or school', 'Thousands of residents commute by electric tram.', 'Tram'],
    ['innovation', '/ˌɪn.əˈveɪ.ʃən/', 'noun', 'a new method, idea, or invention that improves life', 'Clean-water innovation transformed the region.', 'Wind turbine'],
    ['empathy', '/ˈem.pə.θi/', 'noun', 'the ability to understand and share another person’s feelings', 'Reading novels from other cultures builds empathy.', 'Books'],
    ['narrative', '/ˈnær.ə.tɪv/', 'noun', 'a spoken or written account of connected events; a story', 'A strong narrative holds the reader’s attention.', 'Book'],
    ['perspective', '/pərˈspek.tɪv/', 'noun', 'a particular way of viewing or thinking about a subject', 'Traveling abroad widens your personal perspective.', 'Globe'],
    ['heritage', '/ˈher.ɪ.tɪdʒ/', 'noun', 'valued traditions, buildings, and history passed down', 'The museum protects the region’s musical heritage.', 'Museum'],
    ['collaborate', '/kəˈlæb.ə.reɪt/', 'verb', 'to work jointly with others toward a shared goal', 'Engineers and designers collaborate on green roofs.', 'Teamwork'],
    ['deadline', '/ˈded.laɪn/', 'noun', 'the latest time or date by which a task must be finished', 'Clear planning helps teams meet every deadline calmly.', 'Stopwatch'],
    ['efficiency', '/ɪˈfɪʃ.ən.si/', 'noun', 'achieving maximum productivity with minimum wasted effort', 'Good habits raise both learning speed and efficiency.', 'Gear'],
    ['conservation', '/ˌkɒn.sərˈveɪ.ʃən/', 'noun', 'the careful protection of natural resources and wildlife', 'Marine conservation guards fragile coral reefs.', 'Coral reef'],
    ['renewable', '/rɪˈnjuː.ə.bəl/', 'adjective', 'naturally replenished and not depleted when used', 'Solar and wind are leading renewable energy sources.', 'Solar energy'],
    ['curiosity', '/ˌkjʊə.riˈɒs.ə.ti/', 'noun', 'a strong desire to explore and understand new things', 'Curiosity turns routine homework into discovery.', 'Telescope'],
    ['rhythm', '/ˈrɪð.əm/', 'noun', 'a regular repeated pattern of sound or movement', 'Shadowing audio builds a natural English speaking rhythm.', 'Metronome'],
    ['comprehension', '/ˌkɒm.prɪˈhen.ʃən/', 'noun', 'the ability to understand spoken or written language', 'Reading full paragraphs strengthens comprehension.', 'Reading'],
    ['context', '/ˈkɒn.tekst/', 'noun', 'the surrounding words or situation that clarify meaning', 'You can often guess a new word from its context.', 'Dictionary'],
    ['strategy', '/ˈstræt.ə.dʒi/', 'noun', 'a careful plan designed to achieve a long-term aim', 'Previewing vocabulary is a smart reading strategy.', 'Chess'],
    ['motivation', '/ˌməʊ.tɪˈveɪ.ʃən/', 'noun', 'the inner drive and enthusiasm to keep improving', 'Visible progress fuels long-term motivation.', 'Trophy'],
    ['adapt', '/əˈdæpt/', 'verb', 'to adjust smoothly to new conditions or environments', 'Plants and cities alike must adapt to warmer summers.', 'Greenhouse'],
    ['contribute', '/kənˈtrɪb.juːt/', 'verb', 'to give ideas, effort, or resources to a shared outcome', 'Every student contributed an example to the discussion.', 'Classroom'],
    ['evidence', '/ˈev.ɪ.dəns/', 'noun', 'facts or observations showing whether an idea is true', 'Strong essays support each claim with clear evidence.', 'Microscope'],
    ['resilient', '/rɪˈzɪl.jənt/', 'adjective', 'able to recover quickly and stay strong after difficulty', 'Resilient learners treat mistakes as helpful clues.', 'Oak tree'],
  ],
  B2: [
    ['augment', '/ɔːɡˈment/', 'verb', 'to make something stronger or more effective by adding to it', 'Digital tools should augment human teaching, not replace it.', 'Laptop'],
    ['discernment', '/dɪˈsɜːn.mənt/', 'noun', 'the ability to judge quality, accuracy, and relevance carefully', 'Information abundance requires calm discernment.', 'Scales'],
    ['nuance', '/ˈnjuː.ɑːns/', 'noun', 'a subtle shade of meaning, tone, or expression', 'Careful readers notice the emotional nuance of a text.', 'Painting'],
    ['indispensable', '/ˌɪn.dɪˈspen.sə.bəl/', 'adjective', 'absolutely essential and impossible to do without', 'Human mentorship remains indispensable in education.', 'University'],
    ['algorithm', '/ˈæl.ɡə.rɪ.ðəm/', 'noun', 'a step-by-step set of rules a computer uses to solve tasks', 'Recommendation algorithms shape what news people see.', 'Computer'],
    ['literacy', '/ˈlɪt.ər.ə.si/', 'noun', 'competence and critical skill in reading or a specific domain', 'Media literacy empowers citizens to verify sources.', 'Newspaper'],
    ['persuasive', '/pərˈsweɪ.sɪv/', 'adjective', 'capable of convincing others through clear reasoning', 'A persuasive argument balances data with empathy.', 'Podium'],
    ['credible', '/ˈkred.ə.bəl/', 'adjective', 'trustworthy and supported by reliable evidence', 'Always cite credible academic journals in essays.', 'Journal'],
    ['synthesis', '/ˈsɪn.θə.sɪs/', 'noun', 'combining separate ideas into a unified, coherent whole', 'The final chapter offers a clear synthesis of three studies.', 'Prism'],
    ['autonomy', '/ɔːˈtɒn.ə.mi/', 'noun', 'the freedom and capacity to make independent decisions', 'Guided practice gradually builds learner autonomy.', 'Compass'],
    ['accelerate', '/əkˈsel.ə.reɪt/', 'verb', 'to increase the speed or pace of development', 'Instant feedback can accelerate language mastery.', 'High-speed rail'],
    ['infrastructure', '/ˈɪn.frə.strʌk.tʃər/', 'noun', 'the underlying physical systems serving a society', 'Modern grids require upgraded energy infrastructure.', 'Power grid'],
    ['transition', '/trænˈzɪʃ.ən/', 'noun', 'the process of shifting smoothly from one state to another', 'The transition to clean energy spans several decades.', 'Wind farm'],
    ['incentive', '/ɪnˈsen.tɪv/', 'noun', 'something that motivates or encourages a particular action', 'Scholarships provide a strong incentive for excellence.', 'Medal'],
    ['ethical', '/ˈeθ.ɪ.kəl/', 'adjective', 'guided by moral principles of fairness and responsibility', 'Universities debate ethical guidelines for AI research.', 'Courthouse'],
    ['implication', '/ˌɪm.plɪˈkeɪ.ʃən/', 'noun', 'a likely consequence or deeper meaning of an action', 'Researchers examined the social implications of automation.', 'Dominoes'],
    ['coherent', '/kəʊˈhɪə.rənt/', 'adjective', 'logical, well-organized, and easy to follow', 'Each paragraph must form a coherent step in your essay.', 'Bridge'],
    ['counterargument', '/ˈkaʊn.tərˌɑːr.ɡjʊ.mənt/', 'noun', 'an opposing viewpoint addressed to strengthen reasoning', 'Acknowledging a counterargument makes writing fairer.', 'Debate'],
    ['interpret', '/ɪnˈtɜːr.prɪt/', 'verb', 'to explain or understand the meaning of data or texts', 'Students learn to interpret graphs accurately.', 'Chart'],
    ['subtle', '/ˈsʌt.əl/', 'adjective', 'delicate, understated, and not immediately obvious', 'There is a subtle distinction between hearing and listening.', 'Watercolor'],
    ['scrutinize', '/ˈskruː.tɪ.naɪz/', 'verb', 'to examine something closely and thoroughly', 'Editors scrutinize every citation before publication.', 'Magnifying glass'],
    ['pragmatic', '/præɡˈmæt.ɪk/', 'adjective', 'focused on practical results rather than pure theory', 'The committee adopted a pragmatic three-year plan.', 'Blueprint'],
    ['catalyst', '/ˈkæt.əl.ɪst/', 'noun', 'something that sparks rapid positive change', 'Public libraries have long acted as a catalyst for mobility.', 'Chemistry'],
    ['benchmark', '/ˈbentʃ.mɑːrk/', 'noun', 'a standard or reference point used to measure quality', 'CEFR levels provide an international benchmark for English.', 'Ruler'],
    ['mitigate', '/ˈmɪt.ɪ.ɡeɪt/', 'verb', 'to make a risk or problem less severe', 'Urban tree canopies help mitigate summer heatwaves.', 'Tree'],
    ['transparent', '/trænsˈpær.ənt/', 'adjective', 'open, honest, and easy for others to inspect', 'Transparent grading rubrics help students improve faster.', 'Glass'],
    ['equilibrium', '/ˌiː.kwɪˈlɪb.ri.əm/', 'noun', 'a stable state of balance between competing forces', 'Healthy ecosystems maintain a delicate equilibrium.', 'Balance'],
    ['trajectory', '/trəˈdʒek.tər.i/', 'noun', 'the path or direction of progress over time', 'Early reading habits shape a student’s academic trajectory.', 'Orbit'],
    ['rigorous', '/ˈrɪɡ.ər.əs/', 'adjective', 'thorough, demanding, and carefully verified', 'Rigorous practice builds unshakable confidence.', 'Laboratory'],
    ['articulate', '/ɑːrˈtɪk.jʊ.lət/', 'adjective', 'able to express complex thoughts clearly and fluently', 'Articulate speakers choose precise, natural words.', 'Auditorium'],
  ],
  C1: [
    ['heuristic', '/hjʊəˈrɪs.tɪk/', 'noun', 'a mental shortcut used for rapid decisions under uncertainty', 'Cognitive heuristics conserve effort yet can introduce bias.', 'Maze'],
    ['corroborate', '/kəˈrɒb.ə.reɪt/', 'verb', 'to confirm or support a finding with independent evidence', 'Longitudinal trials corroborated the initial hypothesis.', 'Laboratory'],
    ['salient', '/ˈseɪ.li.ənt/', 'adjective', 'most prominent, noticeable, or central in a context', 'Vivid anecdotes often feel more salient than dry statistics.', 'Lighthouse'],
    ['temper', '/ˈtem.pər/', 'verb', 'to moderate a strong impulse with restraint and balance', 'Seasoned scholars temper bold claims with careful evidence.', 'Forge'],
    ['neuroplasticity', '/ˌnjʊə.rəʊ.plæˈstɪs.ə.ti/', 'noun', 'the brain’s lifelong capacity to reorganize neural pathways', 'Bilingual learning stimulates remarkable neuroplasticity.', 'Neuron'],
    ['ubiquitous', '/juːˈbɪk.wɪ.təs/', 'adjective', 'present, appearing, or found everywhere', 'Digital screens have become ubiquitous in modern life.', 'Cityscape'],
    ['paradigm', '/ˈpær.ə.daɪm/', 'noun', 'a foundational framework or model shaping a discipline', 'The discovery ushered in a new scientific paradigm.', 'Observatory'],
    ['unprecedented', '/ʌnˈpres.ɪ.den.tɪd/', 'adjective', 'never previously known, done, or experienced', 'Global connectivity reached an unprecedented scale.', 'Satellite'],
    ['disparity', '/dɪˈspær.ə.ti/', 'noun', 'a significant and noticeable difference or inequality', 'Open digital libraries narrow educational disparity.', 'Library'],
    ['conjecture', '/kənˈdʒek.tʃər/', 'noun', 'an opinion or conclusion formed without complete proof', 'Responsible journalism separates verified fact from conjecture.', 'Archive'],
    ['substantiate', '/səbˈstæn.ʃi.eɪt/', 'verb', 'to provide solid evidence proving the truth of a claim', 'Each thesis point must be substantiated with primary data.', 'Document'],
    ['ambiguous', '/æmˈbɪɡ.ju.əs/', 'adjective', 'open to more than one interpretation; not sharply defined', 'Legal treaties avoid ambiguous phrasing wherever possible.', 'Fog'],
    ['empirical', '/ɪmˈpɪr.ɪ.kəl/', 'adjective', 'based on observation and experiment rather than pure theory', 'Empirical studies reveal how spacing strengthens memory.', 'Telescope'],
    ['conducive', '/kənˈdjuː.sɪv/', 'adjective', 'making a positive outcome likely or easy to achieve', 'Calm lighting and quiet rooms are conducive to deep reading.', 'Reading room'],
    ['proliferate', '/prəˈlɪf.ər.eɪt/', 'verb', 'to increase rapidly in number or spread widely', 'Online courses have proliferated across every continent.', 'Network'],
    ['juxtapose', '/ˌdʒʌk.stəˈpəʊz/', 'verb', 'to place two contrasting things side by side for comparison', 'The architect juxtaposed historic stone with sleek glass.', 'Modern architecture'],
    ['vernacular', '/vəˈnæk.jʊ.lər/', 'noun', 'the everyday language or architectural style of a region', 'Preserving vernacular neighborhoods protects local identity.', 'Old town'],
    ['eloquence', '/ˈel.ə.kwəns/', 'noun', 'fluent, persuasive, and graceful expression', 'True eloquence pairs clarity of thought with natural cadence.', 'Amphitheatre'],
    ['cognitive', '/ˈkɒɡ.nə.tɪv/', 'adjective', 'relating to mental processes of perception, memory, and reasoning', 'Regular reading sharpens cognitive agility.', 'Chess'],
    ['inference', '/ˈɪn.fər.əns/', 'noun', 'a logical conclusion drawn from evidence and reasoning', 'C1 reading tests both literal detail and subtle inference.', 'Detective'],
    ['reconcile', '/ˈrek.ən.saɪl/', 'verb', 'to bring two seemingly conflicting ideas into harmony', 'Urban planners seek to reconcile heritage with density.', 'Bridge'],
    ['discern', '/dɪˈsɜːrn/', 'verb', 'to perceive or recognize something subtle with clarity', 'Experienced listeners discern irony from intonation alone.', 'Prism'],
    ['incisive', '/ɪnˈsaɪ.sɪv/', 'adjective', 'intelligently analytical, sharp, and clear-sighted', 'Her incisive commentary clarified the entire debate.', 'Sculpture'],
    ['poise', '/pɔɪz/', 'noun', 'graceful composure and calm self-assurance', 'He answered unexpected questions with remarkable poise.', 'Swan'],
    ['tenuous', '/ˈten.ju.əs/', 'adjective', 'very weak, slight, or poorly supported', 'The reviewer pointed out a tenuous link in the argument.', 'Spider web'],
    ['ameliorate', '/əˈmiː.li.ə.reɪt/', 'verb', 'to improve an unsatisfactory situation', 'Targeted mentorship can ameliorate early learning gaps.', 'Garden'],
    ['intrinsic', '/ɪnˈtrɪn.zɪk/', 'adjective', 'belonging naturally as an essential part of something', 'Curiosity provides intrinsic motivation to keep reading.', 'Diamond'],
    ['systemic', '/sɪˈstem.ɪk/', 'adjective', 'affecting an entire system rather than isolated parts', 'Solving systemic challenges requires patient collaboration.', 'Ecosystem'],
    ['lucid', '/ˈluː.sɪd/', 'adjective', 'expressed clearly and effortlessly easy to understand', 'The professor offered a lucid overview of bilingual cognition.', 'Crystal'],
    ['synthesis', '/ˈsɪn.θə.sɪs/', 'noun', 'the integration of diverse insights into a coherent new view', 'Advanced essays culminate in original synthesis.', 'Symphony'],
  ],
  C2: [
    ['epistemic', '/ˌep.ɪˈstiː.mɪk/', 'adjective', 'relating to knowledge, its foundations, and how truth is validated', 'Textual abundance introduces a subtle epistemic challenge.', 'Ancient library'],
    ['perspicacious', '/ˌpɜː.spɪˈkeɪ.ʃəs/', 'adjective', 'having penetrating insight and sharp understanding', 'A perspicacious reader probes beneath polished rhetoric.', 'Owl'],
    ['lacuna', '/ləˈkjuː.nə/', 'noun', 'an unfilled gap or missing element in an argument or archive', 'Her monograph fills a longstanding lacuna in literary history.', 'Manuscript'],
    ['distill', '/dɪˈstɪl/', 'verb', 'to extract the purest, most essential meaning from complexity', 'Mastery is the capacity to distill intricacy without losing precision.', 'Alembic'],
    ['verisimilitude', '/ˌver.ɪ.sɪˈmɪl.ɪ.tjuːd/', 'noun', 'the appearance of being true, authentic, or real', 'Surface verisimilitude should never be mistaken for proof.', 'Theater'],
    ['canon', '/ˈkæn.ən/', 'noun', 'a recognized body of works regarded as foundational', 'Every generation reexamines its artistic canon.', 'Art museum'],
    ['hegemony', '/hɪˈɡem.ə.ni/', 'noun', 'dominant cultural, intellectual, or political influence', 'Cross-cultural scholarship questions any single aesthetic hegemony.', 'Classical architecture'],
    ['diachronic', '/ˌdaɪ.əˈkrɒn.ɪk/', 'adjective', 'concerned with how a phenomenon develops over historical time', 'A diachronic study traces shifts in metaphor across centuries.', 'Hourglass'],
    ['axiomatic', '/ˌæk.si.əˈmæt.ɪk/', 'adjective', 'self-evident or accepted as a foundational principle', 'It was once axiomatic that translation erased poetic music.', 'Geometry'],
    ['exegesis', '/ˌek.sɪˈdʒiː.sɪs/', 'noun', 'critical explanation or close scholarly interpretation of a text', 'Her careful exegesis illuminated the poem’s quiet irony.', 'Scroll'],
    ['antithesis', '/ænˈtɪθ.ə.sɪs/', 'noun', 'a sharp contrast or exact opposite of an idea', 'Careless haste is the antithesis of scholarly craft.', 'Yin and yang'],
    ['mellifluous', '/məˈlɪf.lu.əs/', 'adjective', 'sweet-sounding, smooth, and musical to hear', 'The narrator’s mellifluous cadence brought the essay alive.', 'Harp'],
    ['recalcitrant', '/rɪˈkæl.sɪ.trənt/', 'adjective', 'stubbornly resistant to guidance or easy resolution', 'Some philosophical puzzles remain delightfully recalcitrant.', 'Cliff'],
    ['pellucid', '/pəˈluː.sɪd/', 'adjective', 'translucently clear in style, meaning, or appearance', 'The finest essays achieve a pellucid simplicity.', 'Glacier'],
    ['inextricable', '/ˌɪn.ɪkˈstrɪk.ə.bəl/', 'adjective', 'impossible to disentangle or separate', 'Language and cultural memory are inextricable.', 'Tapestry'],
    ['erudite', '/ˈer.ʊ.daɪt/', 'adjective', 'showing deep, wide-ranging scholarly knowledge', 'An erudite lecture invites listeners in rather than shutting them out.', 'University'],
    ['palimpsest', '/ˈpæl.ɪmp.sest/', 'noun', 'something reused or layered that still bears traces of earlier forms', 'Every historic city is an architectural palimpsest.', 'Ruins'],
    ['cogent', '/ˈkəʊ.dʒənt/', 'adjective', 'clear, logical, and deeply convincing', 'She delivered a cogent defense of humanistic inquiry.', 'Columns'],
    ['equivocal', '/ɪˈkwɪv.ə.kəl/', 'adjective', 'uncertain or deliberately open to competing interpretations', 'The diplomatic communiqué remained tactfully equivocal.', 'Labyrinth'],
    ['apposite', '/ˈæp.ə.zɪt/', 'adjective', 'remarkably well-suited and apt for the exact context', 'He closed the seminar with an apposite historical parallel.', 'Key'],
    ['circumspect', '/ˈsɜːr.kəm.spekt/', 'adjective', 'wary, thoughtful, and unwilling to jump to hasty conclusions', 'Circumspect thinkers weigh counterevidence before speaking.', 'Lighthouse'],
    ['immanent', '/ˈɪm.ə.nənt/', 'adjective', 'inherently present and operating within something', 'Meaning is immanent in the interplay of reader and text.', 'Fresco'],
    ['ubiquity', '/juːˈbɪk.wɪ.ti/', 'noun', 'the state of appearing everywhere simultaneously', 'The ubiquity of instant summaries makes slow reading radical.', 'Metropolis'],
    ['dialectic', '/ˌdaɪ.əˈlek.tɪk/', 'noun', 'the art of arriving at truth through reasoned dialogue', 'True education thrives on respectful dialectic.', 'Parthenon'],
    ['ephemeral', '/ɪˈfem.ər.əl/', 'adjective', 'lasting for only a very brief span of time', 'Trends are ephemeral, whereas disciplined craft endures.', 'Cherry blossom'],
    ['proclivity', '/prəˈklɪv.ə.ti/', 'noun', 'a natural inclination or tendency toward a behavior', 'Human minds share a proclivity for neat narratives.', 'Compass'],
    ['fastidious', '/fæsˈtɪd.i.əs/', 'adjective', 'very attentive to accuracy, nuance, and fine detail', 'Fastidious editing elevates good prose into lasting art.', 'Calligraphy'],
    ['magnanimous', '/mæɡˈnæn.ɪ.məs/', 'adjective', 'generous and forgiving in spirit, especially in debate', 'Magnanimous scholars credit opponents for sharpening their ideas.', 'Olive branch'],
    ['panacea', '/ˌpæn.əˈsiː.ə/', 'noun', 'a supposed universal cure for every difficulty', 'No single method is a panacea for language acquisition.', 'Apothecary'],
    ['luminous', '/ˈluː.mɪ.nəs/', 'adjective', 'radiantly clear, illuminating, and inspiring', 'Luminous prose leaves the reader seeing familiar things anew.', 'Aurora'],
  ],
};

// Genuine Multi-Paragraph Reading Passages (4 rich paragraphs per level — real book prose!)
const CURATED_PASSAGES: Record<
  CefrLevel,
  {
    subtitle: string;
    imageCaption: string;
    paragraphs: string[];
    grammarBox: { ruleTitle: string; formula: string; note: string };
    writingPrompt: string;
  }
> = {
  A1: {
    subtitle: 'A warm portrait of daily habits, friendly people, and peaceful spaces.',
    imageCaption: 'Early morning sunlight over a neighborhood bakery and tree-lined sidewalk.',
    paragraphs: [
      'Every morning at seven o’clock, Sara opens her bedroom window and feels a cool breeze from the street below. Her neighborhood is quiet at this hour, and the golden light of sunrise touches the trees in the small park across the road. She smiles because this peaceful morning routine helps her start every day with a calm mind.',
      'At half past seven, Sara walks along the wide sidewalk toward the corner bakery. Inside, the air smells of fresh bread and warm cinnamon. The baker is always friendly and greets every neighbor by name. Sara buys a warm loaf, places it carefully in her woven basket, and thanks him before stepping back out into the sunny street.',
      'On her way home, she crosses the little stone bridge over the river and waves to her classmate waiting near the bus station. They check their lesson schedule together and talk about the new words in their English notebook. Even a short conversation makes the walk feel lively and bright.',
      'By evening, families gather on wooden benches in the garden while soft lanterns glow along the path. Sara sits with a cup of hot tea and reviews her thirty new words from class. She realizes that a happy life is built from simple, helpful moments shared with kind people.',
    ],
    grammarBox: {
      ruleTitle: 'Present Simple for Daily Routines & Habits',
      formula: 'Subject + base verb (add -s / -es for he, she, it)',
      note: 'Notice how the passage uses Present Simple throughout: "Sara opens", "She smiles", "The baker greets", "families gather".',
    },
    writingPrompt: 'Write two short paragraphs about your own neighborhood and daily routine. Try to use at least 6 words from today’s 30-word vocabulary list.',
  },
  A2: {
    subtitle: 'How curiosity, local food, and kindness turned a weekend trip into a lasting memory.',
    imageCaption: 'Colorful fishing boats resting in a historic coastal harbor at golden hour.',
    paragraphs: [
      'Last autumn, Amir packed a small piece of luggage and boarded the early train for a three-hour journey to a historic coastal town. He had planned a simple budget for the weekend because he wanted to explore the harbor, taste local dishes, and practice his English with travelers from around the world.',
      'When he arrived, a welcoming hotel manager recommended a lively evening market near the stone pier. Paper lanterns hung above wooden stalls filled with fresh herbs, ceramic souvenirs, and homemade honey. Amir felt immediately curious as a street musician played a cheerful violin melody while families clapped along.',
      'The next morning, Amir joined a group of student volunteers who were planting young trees near the town gallery. During the break, they shared a traditional soup recipe and talked about healthy habits, balanced nutrition, and staying active during busy weeks. Amir wrote every new phrase on the back of a colorful postcard so he would not forget it.',
      'On the train home, Amir felt deeply grateful for the adventure. He had not only visited a beautiful harbor; he had also discovered that staying open, polite, and curious makes every journey far more memorable and helps any learner grow into a confident speaker.',
    ],
    grammarBox: {
      ruleTitle: 'Past Simple & Past Continuous in Travel Stories',
      formula: 'Past Simple (packed, boarded, arrived) + Past Continuous (were planting)',
      note: 'Use Past Simple for main completed actions and Past Continuous for background activities happening at the same time.',
    },
    writingPrompt: 'Write a 2-paragraph travel story about a memorable visit or festival. Use Past Simple and at least 6 words from the unit glossary.',
  },
  B1: {
    subtitle: 'What cognitive science reveals about focus, memory retention, and sustainable daily habits.',
    imageCaption: 'A sunlit reading room designed for calm, distraction-free study.',
    paragraphs: [
      'In modern cities filled with electric trams, glowing screens, and constant notifications, protecting twenty minutes of uninterrupted concentration has become a rare advantage. Cognitive researchers have repeatedly shown that even a brief distraction—such as glancing at a phone alert—can fracture attention for several minutes before the brain settles back into deep work.',
      'When language learners silence their devices and read a full multi-paragraph passage with genuine curiosity, something remarkable happens. Instead of memorizing isolated lists, the mind connects each new word to vivid context and emotional narrative. As a result, attentive readers retain nearly twice as much vocabulary and begin to sense the natural rhythm of English sentences.',
      'The same principle of thoughtful design appears in sustainable architecture and green cities. Planners who collaborate across disciplines do not rely on a single dramatic fix; instead, they weave together renewable solar panels, shady tree-lined streets, and reliable public transit so communities become healthier and more resilient year after year.',
      'Ultimately, real breakthroughs in learning rarely arrive from one exhausting weekend before an exam. They emerge quietly from a consistent daily strategy: read with focus, listen closely, repeat aloud, and let small, disciplined habits compound into lasting fluency and comprehension.',
    ],
    grammarBox: {
      ruleTitle: 'Present Perfect & Cause-and-Effect Connectors',
      formula: 'have/has + past participle | "As a result,", "Instead of + -ing", "Ultimately,"',
      note: 'Use connectors like "As a result" and "Instead of" to link paragraphs into smooth, persuasive B1 prose.',
    },
    writingPrompt: 'Write a 3-paragraph article explaining your personal strategy for staying focused and retaining new English vocabulary.',
  },
  B2: {
    subtitle: 'Weighing automation, media literacy, and the enduring value of independent judgment.',
    imageCaption: 'University scholars collaborating in a modern hall bridging classic books and digital research.',
    paragraphs: [
      'As intelligent software reshapes modern universities and workplaces, educators face a defining question: how can digital tools augment human creativity without dulling independent discernment? Automated systems now accelerate translation, summarize lengthy reports, and tailor practice benchmarks in seconds, yet speed alone never guarantees genuine understanding.',
      'This tension becomes especially clear in the economics of modern attention. Recommendation algorithms are engineered to capture clicks rather than cultivate patience, often rewarding sensational headlines over credible, rigorous journalism. Without strong media literacy, readers can easily overlook subtle nuance or accept persuasive rhetoric without scrutinizing its underlying evidence.',
      'A pragmatic response does not reject technology; rather, it restores a healthy equilibrium between software and human mentorship. When students use interactive digital textbooks for immediate audio feedback and then engage in live classroom debate, technology acts as a catalyst for learner autonomy instead of a crutch.',
      'In the long run, the most coherent and articulate communicators are those who treat automation as a starting point for deeper inquiry. By weighing counterarguments fairly and synthesizing ideas in their own voice, learners build an indispensable skill that no algorithm can replicate.',
    ],
    grammarBox: {
      ruleTitle: 'Balanced Academic Cohesion & Concession',
      formula: 'Clause A, yet Clause B. / Rather, + reframing / Without X, Y can easily…',
      note: 'B2 essays stand out when you acknowledge a counterargument and smoothly pivot with "yet", "rather", or "in the long run".',
    },
    writingPrompt: 'Write a balanced 160-word opinion essay on whether digital tools help or hinder independent thinking. Include at least 6 unit terms.',
  },
  C1: {
    subtitle: 'How mental shortcuts, bilingual cognition, and empirical habits shape sound judgment.',
    imageCaption: 'A historic astronomical observatory symbolizing patient observation and empirical inquiry.',
    paragraphs: [
      'Human cognition depends heavily on mental heuristics—rapid intuitive shortcuts that conserve energy during routine choices yet falter conspicuously when complexity rises. Because a vivid anecdote feels far more salient than dry statistical evidence, even seasoned professionals can mistake a tenuous hunch for an established fact.',
      'Interestingly, empirical research into the neuroscience of bilingual minds points toward a valuable counterweight. Navigating two linguistic systems daily stimulates lifelong neuroplasticity, strengthening executive control and helping speakers discern subtle ambiguity before committing to a hasty interpretation.',
      'A parallel lesson emerges when urban architects seek to reconcile historic vernacular heritage with modern density. Rather than erasing older neighborhoods, incisive planners juxtapose preserved stonework with luminous contemporary glass, proving that continuity and innovation are mutually conducive rather than mutually exclusive.',
      'Across science, civic life, and advanced reading alike, intellectual maturity is seldom measured by the volume of one’s certainty. It is revealed in the poise to corroborate first impressions, temper conjecture with data, and articulate complex synthesis with lucid precision.',
    ],
    grammarBox: {
      ruleTitle: 'Nominalization & Participle Clauses for Academic Authority',
      formula: 'Navigating two systems stimulates… / Rather than erasing X, planners juxtapose…',
      note: 'C1 writing condenses wordy clauses into crisp participial phrases and precise abstract nouns ("conjecture", "poise", "synthesis").',
    },
    writingPrompt: 'Write a 200-word analytical response examining how empirical habits can temper everyday cognitive biases.',
  },
  C2: {
    subtitle: 'Why verification, slow reading, and conceptual precision matter most in an age of abundance.',
    imageCaption: 'An illuminated classical library hall housing centuries of layered manuscripts and scholarship.',
    paragraphs: [
      'In an era marked by the ubiquity of instant textual synthesis, effortless verisimilitude can easily masquerade as verified understanding, creating a quiet epistemic hazard. Polished sentences now proliferate faster than human verification, tempting hurried readers to equate mellifluous phrasing with cogent truth.',
      'A perspicacious scholar resists this illusion by practicing slow, disciplined exegesis. Looking beneath ornamental rhetoric, such a reader interrogates unspoken premises, notes where an argument grows tactfully equivocal, and identifies any concealed lacuna in the archival record.',
      'Viewed diachronically, every enduring artistic canon and historic city behaves like an intricate palimpsest: newer layers never wholly erase earlier voices, and language remains inextricable from cultural memory. True mastery therefore transcends mere display of erudite vocabulary; it is the fastidious capacity to distill complexity into pellucid, apposite prose.',
      'Ultimately, no single method serves as a panacea for intellectual rigor. It is within magnanimous dialectic—where circumspect thinkers welcome counterevidence and refine their ideas with patience—that luminous, lasting insight is forged.',
    ],
    grammarBox: {
      ruleTitle: 'Cleft Emphasis, Inversion & Rhetorical Antithesis',
      formula: 'It is within [phrase] that [clause]… / transcends X; it is Y.',
      note: 'At C2 mastery, structural rhythm and cleft emphasis elevate analytical conclusions into memorable, authoritative prose.',
    },
    writingPrompt: 'Compose a 220-word C2 seminar essay exploring the relationship between surface fluency and genuine epistemic rigor.',
  },
};

function buildFull40Exercises(
  v: VocabItem[],
  level: CefrLevel,
  unitNumber: number,
  seedExercises: DetailedExercise[] = [],
): DetailedExercise[] {
  const safeV = (i: number) => v[((i % v.length) + v.length) % v.length];
  const rotateOpts = (arr: string[], shift: number) => {
    const uniq = Array.from(new Set(arr.filter(Boolean)));
    const s = shift % Math.max(1, uniq.length);
    return [...uniq.slice(s), ...uniq.slice(0, s)];
  };

  // Exercise A: 10 Multiple Choice items
  const mcList: DetailedExercise[] = seedExercises
    .filter((e) => e.type === 'multiple_choice')
    .slice(0, 10);
  for (let i = mcList.length; i < 10; i++) {
    const target = safeV(i * 3);
    const d1 = safeV(i * 3 + 4);
    const d2 = safeV(i * 3 + 9);
    const d3 = safeV(i * 3 + 15);
    const opts = rotateOpts(
      [target.definition, d1.definition, d2.definition, d3.definition],
      i + 1,
    );
    mcList.push({
      type: 'multiple_choice',
      question: `Choose the exact ${level} meaning of "${target.word}" (${target.partOfSpeech}):`,
      sentence: target.example,
      options: opts,
      correctAnswer: target.definition,
      explanation: `"${target.word}" (${target.ipa}) means: ${target.definition}.`,
    });
  }

  // Exercise B: 10 Fill-in-the-Blank items (with Word Bank)
  const fbList: DetailedExercise[] = seedExercises
    .filter((e) => e.type === 'fill_blank')
    .slice(0, 10);
  for (let i = fbList.length; i < 10; i++) {
    const target = safeV(i * 3 + 1);
    const d1 = safeV(i * 3 + 6);
    const d2 = safeV(i * 3 + 11);
    const d3 = safeV(i * 3 + 19);
    const re = new RegExp(`\\b${target.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    const blankSentence = re.test(target.example)
      ? target.example.replace(re, '________')
      : `In this context, the right word meaning "${target.definition}" is ________.`;
    const opts = rotateOpts([target.word, d1.word, d2.word, d3.word], i + 2);
    fbList.push({
      type: 'fill_blank',
      question: `Fill in the blank with the best ${level} word from the Word Bank:`,
      sentence: blankSentence,
      options: opts,
      correctAnswer: target.word,
      explanation: `"${target.word}" (${target.definition}) completes the sentence naturally.`,
    });
  }

  // Exercise C: 10 True or False items
  const tfList: DetailedExercise[] = seedExercises
    .filter((e) => e.type === 'true_false')
    .slice(0, 10);
  for (let i = tfList.length; i < 10; i++) {
    const target = safeV(i * 3 + 2);
    const isTrueStatement = i % 2 === 0;
    const wrong = safeV(i * 3 + 13);
    const shownDef = isTrueStatement ? target.definition : wrong.definition;
    tfList.push({
      type: 'true_false',
      question: `True or False: In Unit ${unitNumber}, "${target.word}" means "${shownDef}".`,
      sentence: `Context clue: "${target.example}"`,
      options: ['True', 'False'],
      correctAnswer: isTrueStatement ? 'True' : 'False',
      explanation: isTrueStatement
        ? `True! "${target.word}" (${target.partOfSpeech}) means ${target.definition}.`
        : `False! That definition belongs to "${wrong.word}". "${target.word}" actually means: ${target.definition}.`,
    });
  }

  // Exercise D: 10 Definition & Context Matching items
  const matchList: DetailedExercise[] = seedExercises
    .filter((e) => e.type === 'matching')
    .slice(0, 10);
  for (let i = matchList.length; i < 10; i++) {
    const target = safeV(29 - i * 2);
    const d1 = safeV(i * 2 + 3);
    const d2 = safeV(i * 2 + 8);
    const d3 = safeV(i * 2 + 14);
    const opts = rotateOpts([target.word, d1.word, d2.word, d3.word], i + 3);
    matchList.push({
      type: 'matching',
      question: `Match this definition to the exact ${level} word: "${target.definition}"`,
      sentence: `Part of speech: ${target.partOfSpeech}`,
      options: opts,
      correctAnswer: target.word,
      explanation: `"${target.word}" (${target.ipa}) matches "${target.definition}".`,
    });
  }

  // Exercise E: 10 Word-in-Context / Natural Sentence Usage items
  const ctxList: DetailedExercise[] = seedExercises
    .filter((e) => e.type === 'context_usage')
    .slice(0, 10);
  for (let i = ctxList.length; i < 10; i++) {
    const target = safeV(i * 3 + 5);
    const other1 = safeV(i * 3 + 12);
    const other2 = safeV(i * 3 + 18);
    const opts = rotateOpts(
      [
        target.example,
        `We painted a cold ${target.word} on top of the rainy ceiling yesterday.`,
        `Every ${other1.word} drank three cups of ${target.word} before midnight.`,
        `The purple ${other2.word} folded a ${target.word} inside a cloud.`,
      ],
      i + 1,
    );
    ctxList.push({
      type: 'context_usage',
      question: `Which sentence uses "${target.word}" accurately and naturally in ${level} English?`,
      sentence: `Meaning hint: ${target.definition}`,
      options: opts,
      correctAnswer: target.example,
      explanation: `"${target.example}" demonstrates authentic usage of "${target.word}".`,
    });
  }

  // Exercise F: 10 Part of Speech & Grammar Usage items
  const wfList: DetailedExercise[] = seedExercises
    .filter((e) => e.type === 'word_form')
    .slice(0, 10);
  for (let i = wfList.length; i < 10; i++) {
    const target = safeV(i * 3 + 7);
    const pos = target.partOfSpeech.toLowerCase();
    const allPos = ['noun', 'verb', 'adjective', 'adverb'];
    const correctPos = allPos.includes(pos) ? pos : 'noun';
    wfList.push({
      type: 'word_form',
      question: `Identify the grammatical part of speech of "${target.word}" in this sentence:`,
      sentence: `"${target.example}"`,
      options: ['noun', 'verb', 'adjective', 'adverb'],
      correctAnswer: correctPos,
      explanation: `In this context, "${target.word}" functions as a ${correctPos} (${target.definition}).`,
    });
  }

  return [...mcList, ...fbList, ...tfList, ...matchList, ...ctxList, ...wfList];
}

function build10ComprehensionQuestions(
  passage: { title: string; subtitle?: string; paragraphs: string[] },
  v: VocabItem[],
  level: CefrLevel,
  seedComp: DetailedExercise[] = [],
): DetailedExercise[] {
  const subtitle = passage.subtitle || `The core themes explored in "${passage.title}"`;
  const safeV = (i: number) => v[((i % v.length) + v.length) % v.length];
  const rotateOpts = (arr: string[], shift: number) => {
    const uniq = Array.from(new Set(arr.filter(Boolean)));
    const s = shift % Math.max(1, uniq.length);
    return [...uniq.slice(s), ...uniq.slice(0, s)];
  };

  // Reading Task 1: 10 Multiple Choice Comprehension Questions
  const mcComp: DetailedExercise[] = seedComp
    .filter((e) => e.type === 'multiple_choice')
    .slice(0, 10);
  const mcTemplates: DetailedExercise[] = [
    {
      type: 'multiple_choice',
      question: '[Main Idea] What is the central theme of the entire reading passage?',
      options: [subtitle, 'How to repair electronic hardware at home', 'A list of historical dates from ancient sports', 'Instructions for cooking a quick dessert'],
      correctAnswer: subtitle,
      explanation: `Across all paragraphs, the passage explores: ${subtitle}`,
    },
    {
      type: 'multiple_choice',
      question: '[Paragraph Structure] How does the opening paragraph introduce the topic?',
      options: ['By establishing the setting, core question, or central theme clearly', 'By listing unrelated vocabulary definitions', 'By giving an abrupt conclusion without context', 'By summarizing a completely different book'],
      correctAnswer: 'By establishing the setting, core question, or central theme clearly',
      explanation: 'Paragraph 1 sets the stage and introduces the unit’s core theme.',
    },
    {
      type: 'multiple_choice',
      question: '[Paragraph Structure] What role does the final paragraph play in the passage?',
      options: ['It synthesizes earlier points into a clear reflective conclusion', 'It introduces an unrelated fictional character', 'It contradicts the entire reading', 'It lists random calendar dates'],
      correctAnswer: 'It synthesizes earlier points into a clear reflective conclusion',
      explanation: 'The closing paragraph unifies the reading into a meaningful takeaway.',
    },
    {
      type: 'multiple_choice',
      question: '[Author’s Tone] Which pair of adjectives best describes the writer’s tone?',
      options: ['Thoughtful and constructive', 'Angry and sarcastic', 'Panicked and confused', 'Dismissive and careless'],
      correctAnswer: 'Thoughtful and constructive',
      explanation: 'The passage maintains a calm, analytical, and encouraging tone.',
    },
    {
      type: 'multiple_choice',
      question: `[Vocabulary in Reading] Based on the passage theme "${passage.title}", what does "${safeV(0).word}" mean?`,
      sentence: safeV(0).example,
      options: rotateOpts([safeV(0).definition, safeV(5).definition, safeV(11).definition, safeV(17).definition], 1),
      correctAnswer: safeV(0).definition,
      explanation: `"${safeV(0).word}" means: ${safeV(0).definition}.`,
    },
    {
      type: 'multiple_choice',
      question: `[Vocabulary in Reading] In the unit’s context, what does "${safeV(4).word}" express?`,
      sentence: safeV(4).example,
      options: rotateOpts([safeV(4).definition, safeV(9).definition, safeV(14).definition, safeV(21).definition], 2),
      correctAnswer: safeV(4).definition,
      explanation: `"${safeV(4).word}" means: ${safeV(4).definition}.`,
    },
    {
      type: 'multiple_choice',
      question: '[Author’s Purpose] Why did the author write this reading passage?',
      options: ['To inform readers and illustrate key ideas through realistic examples', 'To sell a commercial product quickly', 'To warn readers against ever studying languages', 'To complain about the weather'],
      correctAnswer: 'To inform readers and illustrate key ideas through realistic examples',
      explanation: 'The passage is written to inform, engage, and model authentic level-appropriate prose.',
    },
    {
      type: 'multiple_choice',
      question: '[Inference] What can a careful reader infer from the middle paragraphs?',
      options: ['Small, thoughtful actions and clear context lead to meaningful results', 'Progress only happens by pure luck', 'Reading slowly is always a waste of time', 'Collaboration has no value'],
      correctAnswer: 'Small, thoughtful actions and clear context lead to meaningful results',
      explanation: 'The middle paragraphs show how attentive habits produce steady, lasting impact.',
    },
    {
      type: 'multiple_choice',
      question: `[Text Evidence] Which unit concept best connects to "${passage.title}"?`,
      options: rotateOpts([safeV(8).word, 'submarine', 'volcano', 'glacier'], 1),
      correctAnswer: safeV(8).word,
      explanation: `"${safeV(8).word}" (${safeV(8).definition}) is directly woven into this unit’s theme.`,
    },
    {
      type: 'multiple_choice',
      question: '[Reading Strategy] What is the best way to master a multi-paragraph passage at this level?',
      options: ['Read for main ideas first, listen aloud, then check details and vocabulary in context', 'Skip straight to the last line without reading', 'Translate every single word in isolation without reading paragraphs', 'Avoid reviewing any new words'],
      correctAnswer: 'Read for main ideas first, listen aloud, then check details and vocabulary in context',
      explanation: 'Combining holistic reading, audio listening, and contextual review builds genuine fluency.',
    },
  ];
  for (const t of mcTemplates) {
    if (mcComp.length >= 10) break;
    mcComp.push(t);
  }

  // Reading Task 2: 10 True / False / Not Given Verification Items
  const tfComp: DetailedExercise[] = seedComp
    .filter((e) => e.type === 'true_false')
    .slice(0, 10);
  const tfTemplates: DetailedExercise[] = [
    { type: 'true_false', question: '[T/F/NG] The passage develops its ideas across multiple connected paragraphs.', options: ['True', 'False', 'Not Given'], correctAnswer: 'True', explanation: 'True — the reading is structured into four cohesive paragraphs.' },
    { type: 'true_false', question: '[T/F/NG] The author mentions the exact price of a printed book in US dollars.', options: ['True', 'False', 'Not Given'], correctAnswer: 'Not Given', explanation: 'Not Given — no dollar price appears anywhere in the passage.' },
    { type: 'true_false', question: '[T/F/NG] Steady, thoughtful habits are portrayed more positively than careless rushing.', options: ['True', 'False', 'Not Given'], correctAnswer: 'True', explanation: 'True — the passage highlights calm, deliberate habits.' },
    { type: 'true_false', question: '[T/F/NG] The passage advises readers never to practice aloud or review new words.', options: ['True', 'False', 'Not Given'], correctAnswer: 'False', explanation: 'False — the unit actively encourages thoughtful engagement and review.' },
    { type: 'true_false', question: '[T/F/NG] The writer lists the exact GPS coordinates of a mountain peak.', options: ['True', 'False', 'Not Given'], correctAnswer: 'Not Given', explanation: 'Not Given — no GPS coordinates are mentioned in the text.' },
    { type: 'true_false', question: '[T/F/NG] Paragraph 1 introduces the main setting or guiding question of the passage.', options: ['True', 'False', 'Not Given'], correctAnswer: 'True', explanation: 'True — the opening paragraph frames the central theme.' },
    { type: 'true_false', question: '[T/F/NG] The passage claims that context plays no role in understanding language or ideas.', options: ['True', 'False', 'Not Given'], correctAnswer: 'False', explanation: 'False — context and thoughtful observation are emphasized as essential.' },
    { type: 'true_false', question: '[T/F/NG] The author reveals the exact birth year of every person mentioned.', options: ['True', 'False', 'Not Given'], correctAnswer: 'Not Given', explanation: 'Not Given — birth years are not provided in the passage.' },
    { type: 'true_false', question: '[T/F/NG] The closing paragraph brings the reading together with a reflective conclusion.', options: ['True', 'False', 'Not Given'], correctAnswer: 'True', explanation: 'True — the final paragraph synthesizes the unit’s core insight.' },
    { type: 'true_false', question: '[T/F/NG] The tone of the passage is hostile and dismissive toward learners.', options: ['True', 'False', 'Not Given'], correctAnswer: 'False', explanation: 'False — the tone is encouraging, balanced, and educational.' },
  ];
  for (const t of tfTemplates) {
    if (tfComp.length >= 10) break;
    tfComp.push(t);
  }

  // Reading Task 3: 10 Passage Cloze / Vocabulary-in-Context Fill-in-the-Blank Items
  const fbComp: DetailedExercise[] = seedComp
    .filter((e) => e.type === 'fill_blank')
    .slice(0, 10);
  for (let i = fbComp.length; i < 10; i++) {
    const target = safeV(i * 2 + 1);
    const d1 = safeV(i * 2 + 6);
    const d2 = safeV(i * 2 + 13);
    const d3 = safeV(i * 2 + 20);
    const re = new RegExp(`\\b${target.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    const sentence = re.test(target.example)
      ? target.example.replace(re, '________')
      : `In this reading unit, the term meaning "${target.definition}" is ________.`;
    fbComp.push({
      type: 'fill_blank',
      question: `[Reading Cloze ${i + 1}] Complete the reading sentence with the exact ${level} word:`,
      sentence,
      options: rotateOpts([target.word, d1.word, d2.word, d3.word], i + 1),
      correctAnswer: target.word,
      explanation: `"${target.word}" (${target.definition}) fits the reading context accurately.`,
    });
  }

  return [...mcComp.slice(0, 10), ...tfComp.slice(0, 10), ...fbComp.slice(0, 10)];
}

function buildAudioGroundedListeningQuestions(
  paragraphs: string[],
  aiQuestions: DetailedExercise[] = [],
): DetailedExercise[] {
  // 1. Keep ALL AI-generated audio-specific questions (ordered cleanly: MC -> TF -> Fill-Blank)
  const mc = aiQuestions.filter((q) => q.type === 'multiple_choice');
  const tf = aiQuestions.filter((q) => q.type === 'true_false');
  const fb = aiQuestions.filter((q) => q.type === 'fill_blank');

  const combined = [...mc, ...tf, ...fb];
  if (combined.length >= 10) {
    return combined;
  }

  // 2. If fewer than 10 questions (e.g. offline curated fallback), extract REAL verbatim
  //    fill-in-the-blank listening cloze sentences directly from the actual spoken audio!
  const stopWords = new Set([
    'about', 'after', 'again', 'against', 'always', 'around', 'because', 'before',
    'between', 'could', 'every', 'first', 'found', 'great', 'hello', 'here', 'into',
    'other', 'please', 'right', 'should', 'since', 'small', 'still', 'thank', 'their',
    'there', 'these', 'think', 'those', 'through', 'today', 'under', 'until', 'welcome',
    'where', 'which', 'while', 'would', 'years', 'everyone', 'listeners',
  ]);
  const sentences = paragraphs
    .flatMap((p) => p.split(/(?<=[.!?])\s+/))
    .map((s) => s.replace(/^Part\s+\d+\s*[-—–:]\s*/i, '').trim())
    .filter((s) => s.length >= 45 && s.length <= 210);

  const allAudioWords = Array.from(
    new Set(
      sentences
        .join(' ')
        .match(/\b[a-zA-Z]{5,14}\b/g)
        ?.map((w) => w.toLowerCase())
        .filter((w) => !stopWords.has(w)) || [],
    ),
  );

  const usedAnswers = new Set(combined.map((q) => q.correctAnswer.toLowerCase()));
  for (let i = 0; i < sentences.length && combined.length < 10; i++) {
    const sent = sentences[i];
    const words = (sent.match(/\b[a-zA-Z]{5,14}\b/g) || []).filter(
      (w) => !stopWords.has(w.toLowerCase()) && !usedAnswers.has(w.toLowerCase()),
    );
    if (words.length === 0) continue;
    const target = words[Math.floor(words.length / 2)];
    usedAnswers.add(target.toLowerCase());
    const distractors = allAudioWords
      .filter((w) => w !== target.toLowerCase())
      .slice((i * 3) % Math.max(1, allAudioWords.length - 3), ((i * 3) % Math.max(1, allAudioWords.length - 3)) + 3);
    const opts = Array.from(new Set([target, ...distractors])).slice(0, 4);
    const rotated = [...opts.slice(i % opts.length), ...opts.slice(0, i % opts.length)];
    const blanked = sent.replace(new RegExp(`\\b${target}\\b`), '________');
    combined.push({
      type: 'fill_blank',
      question: `[Listen & Complete] Listen to the audio and fill in the exact word you hear:`,
      sentence: blanked,
      options: rotated,
      correctAnswer: target,
      explanation: `In the audio, the speaker says: "${sent}"`,
    });
  }

  return combined;
}

function buildCuratedUnit(
  skill: AcademySkill,
  level: CefrLevel,
  unitNumber: number,
): TextbookUnitContent {
  const book = ALL_BOOKS.find((b) => b.skill === skill && b.level === level) || ALL_BOOKS[0];
  const unitMeta = book.units[unitNumber - 1] || book.units[0];
  const isListening = skill === 'listening';
  const listenSeed = LISTENING_UNITS_180[level][unitNumber - 1] || LISTENING_UNITS_180[level][0];
  const readSeed = UNIT_TOPICS_BY_LEVEL[level][unitNumber - 1] || UNIT_TOPICS_BY_LEVEL[level][0];
  const topicInfo = isListening ? listenSeed : readSeed;

  const rawBank = VOCAB_BANKS_30[level];
  // Rotate starting offset by unitNumber + skill so every unit highlights fresh lead words
  const offset = ((unitNumber - 1) * 7 + (isListening ? 5 : 0)) % rawBank.length;
  const rotated = [...rawBank.slice(offset), ...rawBank.slice(0, offset)];
  const vocabulary: VocabItem[] = rotated.map(([word, ipa, partOfSpeech, definition, example, photoQuery]) => ({
    word,
    ipa,
    partOfSpeech,
    definition,
    example,
    photoQuery,
  }));

  const exercises = buildFull40Exercises(vocabulary, level, unitNumber);

  if (isListening) {
    // Book 1 (A1): 30 completely unique, hand-crafted, non-duplicated listening units!
    const uniqueA1 = level === 'A1' ? getUniqueA1ListeningUnit(unitNumber) : null;
    if (uniqueA1) {
      const seenW = new Set<string>();
      const unitVocab: VocabItem[] = [];
      for (const [word, ipa, partOfSpeech, definition, example, photoQuery] of uniqueA1.topicVocab) {
        seenW.add(word.toLowerCase());
        unitVocab.push({ word, ipa, partOfSpeech, definition, example, photoQuery });
      }
      for (const item of vocabulary) {
        if (unitVocab.length >= 30) break;
        if (!seenW.has(item.word.toLowerCase())) {
          seenW.add(item.word.toLowerCase());
          unitVocab.push(item);
        }
      }
      const uniqueExercises = buildFull40Exercises(unitVocab, 'A1', unitNumber);
      return {
        version: 8,
        unitNumber,
        unitTitle: listenSeed.title,
        skill: 'listening',
        level: 'A1',
        bookTitle: `${book.seriesName} — ${book.bookTitle}`,
        vocabulary: unitVocab,
        exercises: uniqueExercises,
        passage: {
          title: listenSeed.title,
          subtitle: uniqueA1.subtitle,
          genre: `${listenSeed.format} (A1 Conversation · ${listenSeed.durationLabel})`,
          durationLabel: listenSeed.durationLabel,
          audioStyle: 'conversation',
          dialogueTurns: uniqueA1.dialogueTurns,
          imageQuery: listenSeed.imageQuery,
          imageCaption: uniqueA1.imageCaption,
          paragraphs: uniqueA1.dialogueTurns.map((t) => `${t.speaker}: ${t.text}`),
          grammarBox: uniqueA1.grammarBox,
        },
        comprehensionQuestions: uniqueA1.questions,
      };
    }

    const audioScript = buildCuratedListeningScript(
      level,
      listenSeed.title,
      listenSeed.topic,
      listenSeed.format,
      vocabulary.map((x) => x.word),
    );
    const isConversationLevel = level === 'A1' || level === 'A2';
    // Strip any "Part X — Title." or "Speaker:" labels so the narrator NEVER reads labels aloud!
    const cleanInformativeParagraphs = audioScript.paragraphs.map((p) =>
      p
        .replace(/^Part\s+\d+\s*[—–-]\s*[^.]+\.\s*/i, '')
        .replace(/\b(Host|Visitor|Maya|Daniel|Claire|Moderator|Keynote Speaker|Discussant|Speaker One|Speaker Two|Chair|Professor [A-Z][a-z]+ [A-Z][a-z]+|Dr\. [A-Z][a-z]+ [A-Z][a-z]+):\s*/g, '')
        .trim(),
    );

    const curatedDialogueTurns: Array<{ speaker: string; voice: 'female' | 'male'; text: string }> =
      isConversationLevel
        ? [
            {
              speaker: 'Maya',
              voice: 'female',
              text: `Good morning! Welcome in. Are you here today about ${listenSeed.title.toLowerCase()}?`,
            },
            {
              speaker: 'Liam',
              voice: 'male',
              text: `Hi there! Yes, thank you so much. This is my first time, and I wanted to ask a few quick questions about ${listenSeed.topic.toLowerCase()}.`,
            },
            {
              speaker: 'Maya',
              voice: 'female',
              text: `Of course, I would be happy to help. Everything here opens at eight thirty in the morning and stays open until six in the evening.`,
            },
            {
              speaker: 'Liam',
              voice: 'male',
              text: `That is very convenient. Could you tell me what I should bring with me and how much time I should plan for?`,
            },
            {
              speaker: 'Maya',
              voice: 'female',
              text: `Usually twenty to thirty minutes is plenty. Just bring your student card, a small notebook, and feel free to ask anyone at the desk if you need directions.`,
            },
            {
              speaker: 'Liam',
              voice: 'male',
              text: `Wonderful! Is there a quiet place nearby where I can sit down, review my notes, and have a cup of tea afterward?`,
            },
            {
              speaker: 'Maya',
              voice: 'female',
              text: `Yes, right across the street on the sunny corner there is a friendly little bakery with fresh pastries and warm tea. Most of our students go there.`,
            },
            {
              speaker: 'Liam',
              voice: 'male',
              text: `That sounds perfect. Thank you again for being so helpful today. I will head over there right after I finish here.`,
            },
          ]
        : [];

    const textForQuestions = isConversationLevel
      ? curatedDialogueTurns.map((t) => t.text)
      : cleanInformativeParagraphs;

    const comprehensionQuestions = buildAudioGroundedListeningQuestions(
      textForQuestions,
      [],
    );
    return {
      version: 8,
      unitNumber,
      unitTitle: listenSeed.title,
      skill: 'listening',
      level,
      bookTitle: `${book.seriesName} — ${book.bookTitle}`,
      vocabulary,
      exercises,
      passage: {
        title: listenSeed.title,
        subtitle: audioScript.subtitle,
        genre: `${listenSeed.format} (${level} Listening · ${listenSeed.durationLabel})`,
        durationLabel: listenSeed.durationLabel,
        audioStyle: isConversationLevel ? 'conversation' : 'informative',
        dialogueTurns: isConversationLevel ? curatedDialogueTurns : undefined,
        imageQuery: listenSeed.imageQuery,
        imageCaption: audioScript.imageCaption,
        paragraphs: cleanInformativeParagraphs,
        grammarBox: audioScript.grammarBox,
      },
      comprehensionQuestions,
    };
  }

  const p = CURATED_PASSAGES[level];
  const comprehensionQuestions = build10ComprehensionQuestions(
    { title: unitMeta.title, subtitle: p.subtitle, paragraphs: p.paragraphs },
    vocabulary,
    level,
  );

  return {
    version: 4,
    unitNumber,
    unitTitle: unitMeta.title,
    skill,
    level,
    bookTitle: `${book.seriesName} — ${book.bookTitle}`,
    vocabulary,
    exercises,
    passage: {
      title: unitMeta.title,
      subtitle: p.subtitle,
      genre: `Graded Reading Passage (${level})`,
      imageQuery: topicInfo.imageQuery,
      imageCaption: p.imageCaption,
      paragraphs: p.paragraphs,
      grammarBox: p.grammarBox,
      writingPrompt: p.writingPrompt,
    },
    comprehensionQuestions,
  };
}

async function generateTextbookUnitWithAi(
  skill: AcademySkill,
  level: CefrLevel,
  unitNumber: number,
): Promise<TextbookUnitContent | null> {
  const aiProvider = (getSetting('ai_provider') || 'gemini').toLowerCase();
  const aiApiKey = (getSetting('ai_api_key') || '').trim();
  const aiModel =
    (getSetting('ai_model') || '').trim() ||
    (aiProvider === 'openai' ? 'gpt-4o-mini' : 'gemini-3.5-flash-lite');
  if (!aiApiKey) return null;

  const book = ALL_BOOKS.find((b) => b.skill === skill && b.level === level) || ALL_BOOKS[0];
  const unitMeta = book.units[unitNumber - 1] || book.units[0];
  const isListening = skill === 'listening';
  const listenSeed = LISTENING_UNITS_180[level][unitNumber - 1] || LISTENING_UNITS_180[level][0];
  const readSeed = UNIT_TOPICS_BY_LEVEL[level][unitNumber - 1] || UNIT_TOPICS_BY_LEVEL[level][0];
  const topicInfo = isListening ? listenSeed : readSeed;

  const targetAudioWords =
    level === 'A1'
      ? '300–360 spoken words (2–2.5 min audio across 4 spoken Parts)'
      : level === 'A2'
        ? '420–500 spoken words (3–3.5 min audio across 4 spoken Parts)'
        : level === 'B1'
          ? '560–680 spoken words (4–4.5 min audio across 5 spoken Parts)'
          : level === 'B2'
            ? '700–850 spoken words (5–5.5 min audio across 5 spoken Parts)'
            : level === 'C1'
              ? '850–1000 spoken words (6–6.5 min audio across 6 spoken Parts)'
              : '1000–1200 spoken words (7–8 min audio across 6 spoken Parts)';

  // Dedicated, fast, focused Listening Audio Script + Detail Questions generator
  // A1–A2 = Natural 2-Person Conversation (Female + Male voices)
  // B1–C2 = Authentic Informative Spoken Text in Paragraph Style (Single Narrator, ZERO labels read aloud!)
  if (isListening) {
    const curatedBase = buildCuratedUnit('listening', level, unitNumber);
    const isConversationLevel = level === 'A1' || level === 'A2';
    const vocabSample = curatedBase.vocabulary
      .slice(0, 12)
      .map((v) => v.word)
      .join(', ');

    const listenPrompt = isConversationLevel
      ? `You are a Cambridge English Listening producer creating a natural TWO-PERSON CONVERSATION for:
- Title: "${listenSeed.title}"
- Format: ${listenSeed.format}
- CEFR Level: ${level}
- Target Duration: ${listenSeed.durationLabel} (${targetAudioWords})
- Topic Details: ${listenSeed.topic}
- Naturally weave in several of these ${level} words: ${vocabSample}

Return ONLY valid JSON with these exact keys:
{
  "subtitle": "1-sentence listening preview for ${listenSeed.title}",
  "imageCaption": "1-sentence scene caption",
  "dialogueTurns": [
    {"speaker":"Maya","voice":"female","text":"ONLY the natural words Maya speaks — NO speaker name, NO stage directions, NO Part labels, NO & symbol"},
    {"speaker":"Liam","voice":"male","text":"ONLY the natural words Liam speaks"}
  ],
  "grammarBox": {"ruleTitle":"key spoken expression from this conversation","formula":"pattern","note":"1-sentence listening tip"},
  "comprehensionQuestions": [
    {"type":"multiple_choice|true_false|fill_blank","question":"exact detail question from the conversation","sentence":"optional sentence with ________ for fill_blank","options":["..."],"correctAnswer":"exact matching option","explanation":"exact detail heard"}
  ]
}
STRICT RULES:
1. "dialogueTurns" MUST have 12 to 16 realistic alternating turns between a female speaker ("voice":"female") and a male speaker ("voice":"male").
2. NEVER put "Part 1", "Maya:", "(door opens)", or "&" inside "text" — ONLY the exact natural spoken words!
3. Include realistic names, times, prices, places, or numbers so every question tests real listening details.
4. Provide EXACTLY 15 "comprehensionQuestions" — 5 "multiple_choice", 5 "true_false" (options ["True","False","Not Given"]), and 5 "fill_blank" (sentence with ________ and 4 options) — 100% answerable directly from this conversation!`
      : `You are a BBC Radio / Cambridge Academic Listening producer creating a rich INFORMATIVE SPOKEN TEXT (paragraph style, narrated by one clear human speaker) for:
- Title: "${listenSeed.title}"
- Format: ${listenSeed.format} (Informative Audio Essay / Documentary / Lecture)
- CEFR Level: ${level}
- Target Duration: ${listenSeed.durationLabel} (${targetAudioWords})
- Topic Details: ${listenSeed.topic}
- Naturally weave in several of these ${level} words: ${vocabSample}

Return ONLY valid JSON with these exact keys:
{
  "subtitle": "1-sentence listening preview for ${listenSeed.title}",
  "imageCaption": "1-sentence caption",
  "paragraphs": [
    "Flowing informative paragraph 1 (pure spoken English prose — NO 'Part 1', NO speaker names, NO colons or stage labels, NO & symbol)...",
    "Flowing informative paragraph 2...",
    "Flowing informative paragraph 3...",
    "Flowing informative paragraph 4..."
  ],
  "grammarBox": {"ruleTitle":"key listening signpost or academic structure","formula":"pattern","note":"1-sentence listening tip"},
  "comprehensionQuestions": [
    {"type":"multiple_choice|true_false|fill_blank","question":"exact detail question from this informative audio","sentence":"optional sentence with ________ for fill_blank","options":["..."],"correctAnswer":"exact matching option","explanation":"exact detail heard in the audio"}
  ]
}
STRICT RULES:
1. Write 4 to 6 rich, cohesive INFORMATIVE paragraphs totaling ${targetAudioWords} — pure natural spoken English prose with concrete facts, dates, examples, research findings, or arguments.
2. NEVER write "Part 1 —", "Narrator:", "Host:", brackets, or "&" inside the paragraphs — write ONLY what the narrator naturally speaks aloud!
3. Provide EXACTLY 15 "comprehensionQuestions" — 5 "multiple_choice", 5 "true_false" (options ["True","False","Not Given"]), and 5 "fill_blank" (sentence with ________ and 4 options) — 100% answerable directly from this informative audio!`;

    try {
      let raw = '';
      if (aiProvider === 'openai') {
        const r = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiApiKey}` },
          body: JSON.stringify({
            model: aiModel,
            messages: [{ role: 'user', content: listenPrompt }],
            temperature: 0.55,
            max_tokens: 4800,
            response_format: { type: 'json_object' },
          }),
        });
        if (r.ok) {
          const d = (await r.json()) as { choices?: Array<{ message?: { content?: string } }> };
          raw = d.choices?.[0]?.message?.content || '';
        }
      } else {
        const r = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(aiModel)}:generateContent?key=${encodeURIComponent(aiApiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: listenPrompt }] }],
              generationConfig: {
                temperature: 0.55,
                maxOutputTokens: 4800,
                responseMimeType: 'application/json',
              },
            }),
          },
        );
        if (r.ok) {
          const d = (await r.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          raw = d.candidates?.[0]?.content?.parts?.[0]?.text || '';
        }
      }

      const match = raw.match(/\{[\s\S]*\}/);
      if (match) {
        const parsed = JSON.parse(match[0]) as {
          subtitle?: string;
          imageCaption?: string;
          paragraphs?: string[];
          dialogueTurns?: Array<{ speaker?: string; voice?: string; text?: string }>;
          grammarBox?: { ruleTitle: string; formula: string; note: string };
          comprehensionQuestions?: DetailedExercise[];
        };

        const cleanTurns = Array.isArray(parsed.dialogueTurns)
          ? parsed.dialogueTurns
              .map((t, idx) => ({
                speaker: String(t?.speaker || (idx % 2 === 0 ? 'Maya' : 'Liam')).trim(),
                voice: (t?.voice === 'male' ? 'male' : idx % 2 === 1 && !t?.voice ? 'male' : 'female') as 'female' | 'male',
                text: String(t?.text || '')
                  .replace(/^[A-Za-z ]+:\s*/, '')
                  .replace(/\([^)]*\)/g, '')
                  .trim(),
              }))
              .filter((t) => t.text.length > 0)
          : [];

        const cleanParas = Array.isArray(parsed.paragraphs)
          ? parsed.paragraphs
              .map((p) =>
                String(p)
                  .replace(/^Part\s+\d+\s*[—–:-]\s*[^.]+\.\s*/i, '')
                  .replace(/^(Narrator|Host|Speaker|Professor|Moderator)\s*:\s*/i, '')
                  .trim(),
              )
              .filter(Boolean)
          : [];

        const hasValidAudio = isConversationLevel ? cleanTurns.length >= 6 : cleanParas.length >= 3;

        if (hasValidAudio) {
          const aiComp: DetailedExercise[] = Array.isArray(parsed.comprehensionQuestions)
            ? parsed.comprehensionQuestions
                .filter((q) => q && q.question)
                .map((q, idx) => {
                  const t: ExerciseType =
                    q.type === 'true_false' || q.type === 'fill_blank'
                      ? q.type
                      : 'multiple_choice';
                  const ans = String(q.correctAnswer || '').trim();
                  let opts = Array.isArray(q.options)
                    ? q.options.map((o) => String(o)).filter(Boolean)
                    : [];
                  if (opts.length === 0) {
                    opts =
                      t === 'true_false'
                        ? ['True', 'False', 'Not Given']
                        : [ans || curatedBase.vocabulary[idx % 20].word, 'Option B', 'Option C', 'Option D'];
                  }
                  return {
                    type: t,
                    question: String(q.question),
                    sentence: q.sentence ? String(q.sentence) : undefined,
                    options: opts,
                    correctAnswer: ans || opts[0],
                    explanation: String(q.explanation || 'Listen closely to the audio to verify this detail.'),
                  };
                })
            : [];

          const fallbackParas = isConversationLevel
            ? cleanTurns.map((t) => `${t.speaker}: ${t.text}`)
            : cleanParas;

          const cleanPassage = {
            title: listenSeed.title,
            subtitle: String(parsed.subtitle || curatedBase.passage.subtitle),
            genre: `${listenSeed.format} (${level} ${isConversationLevel ? 'Conversation' : 'Informative Audio'} · ${listenSeed.durationLabel})`,
            durationLabel: listenSeed.durationLabel,
            audioStyle: (isConversationLevel ? 'conversation' : 'informative') as 'conversation' | 'informative',
            dialogueTurns: isConversationLevel ? cleanTurns : undefined,
            imageQuery: listenSeed.imageQuery,
            imageCaption: String(parsed.imageCaption || curatedBase.passage.imageCaption),
            paragraphs: fallbackParas,
            grammarBox: parsed.grammarBox || curatedBase.passage.grammarBox,
          };

          return {
            version: 8,
            unitNumber,
            unitTitle: listenSeed.title,
            skill: 'listening',
            level,
            bookTitle: `${book.seriesName} — ${book.bookTitle}`,
            vocabulary: curatedBase.vocabulary,
            exercises: curatedBase.exercises,
            passage: cleanPassage,
            comprehensionQuestions: buildAudioGroundedListeningQuestions(
              isConversationLevel ? cleanTurns.map((t) => t.text) : cleanParas,
              aiComp,
            ),
          };
        }
      }
    } catch {
      // fall through cleanly to curated unit
    }
    return null;
  }

  const prompt = `You are a senior Oxford / Cambridge English textbook editor writing a complete, publisher-grade digital textbook unit.
Book: ${book.seriesName} — ${book.bookTitle} (CEFR ${level}, Skill: ${skill.toUpperCase()})
Unit ${unitNumber}: "${unitMeta.title}" (Theme: ${unitMeta.topic})

Return ONLY valid JSON with these exact keys:
{
  "vocabulary": [
    {"word":"...","ipa":"/.../","partOfSpeech":"noun/verb/adjective/adverb","definition":"clear ${level} definition","example":"natural English example sentence","photoQuery":"1-2 word concrete English Wikipedia noun for visual photo"}
  ],
  "exercises": [
    {"type":"multiple_choice|true_false|fill_blank|matching","question":"detailed instruction","sentence":"context sentence with ________ if fill_blank","options":["..."],"correctAnswer":"exact matching option","explanation":"clear textbook explanation"}
  ],
  "passage": {
    "title": "${unitMeta.title}",
    "subtitle": "engaging 1-sentence textbook deck/subtitle",
    "genre": "Graded Reading Passage (${level})",
    "imageQuery": "${topicInfo.imageQuery}",
    "imageCaption": "authentic textbook photo caption",
    "paragraphs": [
      "Full rich paragraph 1 (4-5 cohesive sentences, NOT a single sentence)...",
      "Full rich paragraph 2 (4-5 cohesive sentences)...",
      "Full rich paragraph 3 (4-5 cohesive sentences)...",
      "Full rich paragraph 4 (4-5 cohesive sentences)..."
    ],
    "grammarBox": {"ruleTitle":"key ${level} grammar point","formula":"clear pattern","note":"concise usage note"},
    "writingPrompt": "guided multi-sentence writing task using unit vocabulary"
  },
  "comprehensionQuestions": [
    {"type":"multiple_choice|true_false|fill_blank","question":"detailed comprehension question (Main Idea / Detail / Inference / True-False-Not Given)","sentence":"optional context","options":["..."],"correctAnswer":"exact matching option","explanation":"specific evidence from the passage"}
  ]
}
STRICT REQUIREMENTS:
1. "vocabulary" MUST contain EXACTLY 30 distinct, authentic ${level}-level English words related to "${unitMeta.topic}".
2. "exercises" MUST contain EXACTLY 10 detailed interactive exercises mixing multiple_choice, true_false, fill_blank (with ________ blank and 4 word-bank options), and matching.
3. "passage.paragraphs" MUST contain 4 genuine, flowing, well-written book paragraphs (each 4-5 sentences long, weaving in many of the unit's vocabulary words naturally).
4. "comprehensionQuestions" MUST contain EXACTLY 6 detailed questions testing the passage (include True/False/Not Given, Main Idea, Inference, Detail, and Vocabulary-in-Context).`;

  try {
    let raw = '';
    if (aiProvider === 'openai') {
      const r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiApiKey}` },
        body: JSON.stringify({
          model: aiModel,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.45,
          max_tokens: 6000,
          response_format: { type: 'json_object' },
        }),
      });
      if (r.ok) {
        const d = (await r.json()) as { choices?: Array<{ message?: { content?: string } }> };
        raw = d.choices?.[0]?.message?.content || '';
      }
    } else {
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(aiModel)}:generateContent?key=${encodeURIComponent(aiApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.45,
              maxOutputTokens: 6500,
              responseMimeType: 'application/json',
            },
          }),
        },
      );
      if (r.ok) {
        const d = (await r.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        raw = d.candidates?.[0]?.content?.parts?.[0]?.text || '';
      }
    }
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    const parsed = JSON.parse(match[0]) as Partial<TextbookUnitContent>;
    if (
      !Array.isArray(parsed.vocabulary) ||
      parsed.vocabulary.length < 20 ||
      !Array.isArray(parsed.exercises) ||
      parsed.exercises.length < 8 ||
      !parsed.passage ||
      !Array.isArray(parsed.passage.paragraphs) ||
      parsed.passage.paragraphs.length < 3 ||
      !Array.isArray(parsed.comprehensionQuestions) ||
      parsed.comprehensionQuestions.length < 4
    ) {
      return null;
    }

    // Pad vocabulary cleanly to 30 & sanitize all fields
    const curatedFallback = buildCuratedUnit(skill, level, unitNumber);
    const seenWords = new Set<string>();
    const vocabList: VocabItem[] = [];
    for (const rawV of parsed.vocabulary) {
      const w = String(rawV?.word || '').trim();
      if (!w || seenWords.has(w.toLowerCase())) continue;
      seenWords.add(w.toLowerCase());
      vocabList.push({
        word: w,
        ipa: String(rawV?.ipa || ''),
        partOfSpeech: String(rawV?.partOfSpeech || 'word'),
        definition: String(rawV?.definition || ''),
        example: String(rawV?.example || ''),
        photoQuery: String(rawV?.photoQuery || w),
      });
    }
    for (const item of curatedFallback.vocabulary) {
      if (vocabList.length >= 30) break;
      if (!seenWords.has(item.word.toLowerCase())) {
        seenWords.add(item.word.toLowerCase());
        vocabList.push(item);
      }
    }

    const normalizeExercises = (list: DetailedExercise[]): DetailedExercise[] =>
      list
        .filter((e) => e && e.question)
        .map((e, idx) => {
          const t: ExerciseType =
            e.type === 'true_false' || e.type === 'fill_blank' || e.type === 'matching'
              ? e.type
              : 'multiple_choice';
          const ans = String(e.correctAnswer || '').trim();
          let opts = Array.isArray(e.options)
            ? e.options.map((o) => String(o)).filter(Boolean)
            : [];
          if (opts.length === 0) {
            if (t === 'true_false') {
              opts = ['True', 'False'];
            } else {
              const distractorWords = vocabList
                .slice(idx % 20, (idx % 20) + 4)
                .map((x) => x.word)
                .filter((w) => w.toLowerCase() !== ans.toLowerCase());
              opts = [ans || vocabList[0].word, ...distractorWords].slice(0, 4);
            }
          }
          return {
            type: t,
            question: String(e.question),
            sentence: e.sentence ? String(e.sentence) : undefined,
            options: opts,
            correctAnswer: ans || opts[0] || '',
            explanation: String(e.explanation || ''),
          };
        });

    const finalVocab = vocabList.slice(0, 30);
    const aiNormalizedEx = normalizeExercises(parsed.exercises);
    const aiNormalizedComp = normalizeExercises(parsed.comprehensionQuestions);
    const cleanPassage = {
      ...parsed.passage,
      paragraphs: parsed.passage.paragraphs.map((p) => String(p)).filter(Boolean),
    };

    return {
      version: 4,
      unitNumber,
      unitTitle: unitMeta.title,
      skill,
      level,
      bookTitle: `${book.seriesName} — ${book.bookTitle}`,
      vocabulary: finalVocab,
      // Guarantee 10 items for EACH of the 6 vocabulary exercise sets (60 total workbook items!)
      exercises: buildFull40Exercises(finalVocab, level, unitNumber, aiNormalizedEx),
      passage: cleanPassage,
      // Guarantee 10 items for EACH of the 3 reading exercise sets (30 total reading comprehension items!)
      comprehensionQuestions: build10ComprehensionQuestions(
        cleanPassage,
        finalVocab,
        level,
        aiNormalizedComp,
      ),
    };
  } catch {
    return null;
  }
}

async function enrichUnitVisuals(unit: TextbookUnitContent): Promise<TextbookUnitContent> {
  // Fetch passage visual + all 30 vocabulary visuals in parallel (fast & cached in memory!)
  const passagePromise = unit.passage.imageUrl
    ? Promise.resolve(unit.passage.imageUrl)
    : fetchVisualUrl(unit.passage.imageQuery || unit.unitTitle);

  const vocabPromises = unit.vocabulary.map(async (v) => {
    if (v.imageUrl) return v;
    const url = await fetchVisualUrl(v.photoQuery || v.word);
    return { ...v, imageUrl: url };
  });

  const [passageImg, enrichedVocab] = await Promise.all([
    passagePromise,
    Promise.all(vocabPromises),
  ]);

  return {
    ...unit,
    passage: { ...unit.passage, imageUrl: passageImg || unit.passage.imageUrl || '' },
    vocabulary: enrichedVocab,
  };
}

// 1. Get complete 6-skill × 6-level (36 Digital Books, 3 deep units each) catalog + user progress
digitalAcademyRouter.get('/digital-academy/catalog', requireAuth, (req: Request, res: Response) => {
  const userId = req.user!.id;
  const completedRows = queryAll<{
    skill: string;
    cefr_level: string;
    unit_number: number;
    score_percent: number;
  }>(
    'SELECT skill, cefr_level, unit_number, score_percent FROM digital_book_progress WHERE user_id = ?',
    [userId],
  );
  res.json({
    books: ALL_BOOKS,
    completed: completedRows,
  });
});

const warmingUnits = new Set<string>();

function attachCachedPhotosSync(unit: TextbookUnitContent): TextbookUnitContent {
  const passageImg =
    unit.passage.imageUrl ||
    photoCache.get((unit.passage.imageQuery || unit.unitTitle).trim().toLowerCase()) ||
    '';
  const vocab = unit.vocabulary.map((v) => ({
    ...v,
    imageUrl:
      v.imageUrl || photoCache.get((v.photoQuery || v.word).trim().toLowerCase()) || '',
  }));
  return {
    ...unit,
    passage: { ...unit.passage, imageUrl: passageImg },
    vocabulary: vocab,
  };
}

function warmUnitInBackground(skill: AcademySkill, level: CefrLevel, unitNumber: number) {
  const key = `${skill}:${level}:${unitNumber}`;
  if (warmingUnits.has(key)) return;
  warmingUnits.add(key);
  void (async () => {
    try {
      const hasUniqueA1 = skill === 'listening' && level === 'A1' && Boolean(getUniqueA1ListeningUnit(unitNumber));
      const aiUnit = hasUniqueA1 ? null : await generateTextbookUnitWithAi(skill, level, unitNumber);
      const rawUnit = aiUnit || buildCuratedUnit(skill, level, unitNumber);
      const finalUnit = await enrichUnitVisuals(rawUnit);
      execute(
        `INSERT INTO digital_book_units (skill, cefr_level, unit_number, content_json, updated_at)
         VALUES (?, ?, ?, ?, datetime('now'))
         ON CONFLICT(skill, cefr_level, unit_number)
         DO UPDATE SET content_json = excluded.content_json, updated_at = datetime('now')`,
        [skill, level, unitNumber, JSON.stringify(finalUnit)],
      );
    } catch {
      // ignore background warming errors
    } finally {
      warmingUnits.delete(key);
    }
  })();
}

// 2. Instant-Load Textbook Unit (<20ms response) + Background AI & Visual Warming
digitalAcademyRouter.post('/digital-academy/unit', requireAuth, async (req: Request, res: Response) => {
  const skillRaw = String(req.body?.skill || 'reading').toLowerCase() as AcademySkill;
  const levelRaw = String(req.body?.level || 'A1').toUpperCase() as CefrLevel;
  const unitNumber = Math.max(1, Math.min(30, Number(req.body?.unitNumber || 1)));
  const regenerate = Boolean(req.body?.regenerate);

  const validSkills: AcademySkill[] = ['reading', 'listening', 'speaking', 'writing', 'grammar', 'vocabulary'];
  const validLevels: CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  const skill: AcademySkill = validSkills.includes(skillRaw) ? skillRaw : 'reading';
  const level: CefrLevel = validLevels.includes(levelRaw) ? levelRaw : 'A1';

  if (!regenerate) {
    const cached = queryOne<{ content_json: string }>(
      'SELECT content_json FROM digital_book_units WHERE skill = ? AND cefr_level = ? AND unit_number = ?',
      [skill, level, unitNumber],
    );
    if (cached?.content_json) {
      try {
        const parsed = JSON.parse(cached.content_json) as TextbookUnitContent;
        // Serve v8 units for Listening (unique per-unit Book 1 A1 dialogues & vocab, zero duplication) and v4+ for Reading
        const minVersion = skill === 'listening' ? 8 : 4;
        if (Number(parsed.version || 0) >= minVersion && Array.isArray(parsed.passage?.paragraphs)) {
          res.json({ unit: parsed, source: 'cache' });
          return;
        }
      } catch {
        // regenerate cleanly
      }
    }

    // INSTANT DELIVERY (<15ms): serve rich curated unit immediately while AI + Wikipedia visuals warm in background!
    const instantUnit = attachCachedPhotosSync(buildCuratedUnit(skill, level, unitNumber));
    warmUnitInBackground(skill, level, unitNumber);
    res.json({ unit: instantUnit, source: 'instant' });
    return;
  }

  const aiUnit = await generateTextbookUnitWithAi(skill, level, unitNumber);
  const rawUnit = aiUnit || buildCuratedUnit(skill, level, unitNumber);
  const finalUnit = await enrichUnitVisuals(rawUnit);

  execute(
    `INSERT INTO digital_book_units (skill, cefr_level, unit_number, content_json, updated_at)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(skill, cefr_level, unit_number)
     DO UPDATE SET content_json = excluded.content_json, updated_at = datetime('now')`,
    [skill, level, unitNumber, JSON.stringify(finalUnit)],
  );

  res.json({ unit: finalUnit, source: aiUnit ? 'ai' : 'curated' });
});

// 3. Mark a textbook unit completed & record score
digitalAcademyRouter.post('/digital-academy/complete-unit', requireAuth, (req: Request, res: Response) => {
  const userId = req.user!.id;
  const skill = String(req.body?.skill || 'reading').toLowerCase();
  const level = String(req.body?.level || 'A1').toUpperCase();
  const unitNumber = Math.max(1, Math.min(30, Number(req.body?.unitNumber || 1)));
  const scorePercent = Math.max(0, Math.min(100, Number(req.body?.scorePercent ?? 100)));

  execute(
    `INSERT INTO digital_book_progress (user_id, skill, cefr_level, unit_number, score_percent, completed_at)
     VALUES (?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(user_id, skill, cefr_level, unit_number)
     DO UPDATE SET score_percent = MAX(score_percent, excluded.score_percent), completed_at = datetime('now')`,
    [userId, skill, level, unitNumber, scorePercent],
  );

  res.json({ ok: true, scorePercent });
});
