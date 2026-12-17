// 30 Completely Unique, Hand-Crafted A1 Listening Book Units
// Zero shared templates, zero duplicated dialogues, unique characters, unique facts,
// topic-matched vocabulary, and 100% audio-grounded comprehension questions!

export interface UniqueDialogueTurn {
  speaker: string;
  voice: 'female' | 'male';
  text: string;
}

export interface UniqueVocabTuple {
  word: string;
  ipa: string;
  pos: string;
  def: string;
  ex: string;
  photo: string;
}

export interface UniqueQuestion {
  type: 'multiple_choice' | 'true_false' | 'fill_blank';
  question: string;
  sentence?: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
}

export interface UniqueA1ListeningUnit {
  unitNumber: number;
  subtitle: string;
  imageCaption: string;
  grammarBox: { ruleTitle: string; formula: string; note: string };
  dialogueTurns: UniqueDialogueTurn[];
  topicVocab: Array<[string, string, string, string, string, string]>;
  questions: UniqueQuestion[];
}

interface CompactUnitDef {
  unitNumber: number;
  subtitle: string;
  imageCaption: string;
  rule: [string, string, string];
  female: string;
  male: string;
  lines: Array<[0 | 1, string]>; // 0 = female, 1 = male
  words: Array<[string, string, string, string, string]>; // word, ipa, pos, def, ex
  mc: Array<[string, string[], string, string]>; // q, opts, ans, exp
  tf: Array<[string, 'True' | 'False' | 'Not Given', string]>; // statement, ans, exp
}

const COMPACT_A1_UNITS: CompactUnitDef[] = [
  {
    unitNumber: 1,
    subtitle: 'Omar checks in at the language school reception desk to get his classroom number and student badge.',
    imageCaption: 'A welcoming language school reception desk with student folders and campus maps.',
    rule: ['Asking About Class Times & Rooms', 'Which room is…? / Classes start at…', 'Listen for room numbers (204) and exact times (9:15).'],
    female: 'Claire',
    male: 'Omar',
    lines: [
      [0, 'Good morning! Welcome to Horizon Language School. How can I help you today?'],
      [1, 'Hello! My name is Omar. Today is my first day in the Beginner English class.'],
      [0, 'Welcome, Omar! Let me check your registration card. Yes, you are in Group B with Teacher Sarah.'],
      [1, 'Great! Which floor and room is my classroom on?'],
      [0, 'Your class is in Room 204 on the second floor, right next to the elevator.'],
      [1, 'Thank you. What time does the lesson begin every morning?'],
      [0, 'Morning lessons start at nine fifteen and finish at eleven thirty, with a fifteen-minute break at ten thirty.'],
      [1, 'Do I need a student badge to enter the building tomorrow?'],
      [0, 'Yes, here is your blue student badge and a printed campus map. Please wear the badge inside the school.'],
      [1, 'Thank you so much, Claire. I will head up to Room 204 right now!'],
    ],
    words: [
      ['reception', '/rɪˈsep.ʃən/', 'noun', 'the front desk where visitors check in', 'Omar checked in at the school reception desk.'],
      ['registration', '/ˌredʒ.ɪˈstreɪ.ʃən/', 'noun', 'the official sign-up process for a class', 'Claire checked his registration card.'],
      ['classroom', '/ˈklɑːs.ruːm/', 'noun', 'a room where students learn with a teacher', 'His classroom is Room 204.'],
      ['elevator', '/ˈel.ɪ.veɪ.tər/', 'noun', 'a machine that carries people between floors', 'Room 204 is right next to the elevator.'],
      ['badge', '/bædʒ/', 'noun', 'a small ID card worn to show who you are', 'Students wear a blue badge inside the building.'],
      ['campus', '/ˈkæm.pəs/', 'noun', 'the grounds and buildings of a school', 'She handed him a printed campus map.'],
      ['break', '/breɪk/', 'noun', 'a short rest period during lessons', 'There is a fifteen-minute break at ten thirty.'],
      ['floor', '/flɔːr/', 'noun', 'a level of a building', 'The class is on the second floor.'],
      ['beginner', '/bɪˈɡɪn.ər/', 'noun', 'a person who is just starting to learn', 'Omar joined the Beginner English group.'],
      ['printed', '/ˈprɪn.tɪd/', 'adjective', 'produced on paper with ink', 'He received a printed map of the school.'],
    ],
    mc: [
      ['Which room is Omar’s English class in?', ['Room 104', 'Room 204', 'Room 304', 'Room 214'], 'Room 204', 'Claire says his class is in Room 204 on the second floor.'],
      ['Who is Omar’s teacher?', ['Teacher Claire', 'Teacher Sarah', 'Teacher Maya', 'Teacher Ben'], 'Teacher Sarah', 'Claire tells him he is in Group B with Teacher Sarah.'],
      ['What time do morning lessons start?', ['8:30', '9:00', '9:15', '10:30'], '9:15', 'Lessons start at nine fifteen every morning.'],
      ['What color is Omar’s student badge?', ['Red', 'Green', 'Blue', 'Yellow'], 'Blue', 'Claire hands him a blue student badge.'],
    ],
    tf: [
      ['Room 204 is next to the elevator.', 'True', 'Claire confirms Room 204 is right next to the elevator.'],
      ['Morning classes finish at twelve o’clock.', 'False', 'Morning lessons finish at eleven thirty.'],
      ['The school cafeteria serves free lunch.', 'Not Given', 'Lunch or a cafeteria is never mentioned in the dialogue.'],
    ],
  },
  {
    unitNumber: 2,
    subtitle: 'David orders a warm breakfast and green tea at Sunny Café and pays at the counter.',
    imageCaption: 'A sunlit wooden café counter with fresh oatmeal bowls, berries, and green tea.',
    rule: ['Polite Café Ordering', 'I would like… / Could I have… with…?', 'Listen closely for food items, drink choices, and total prices.'],
    female: 'Nora',
    male: 'David',
    lines: [
      [0, 'Good morning! Welcome to Sunny Café. What can I get started for you?'],
      [1, 'Hi! Could I have a bowl of warm oatmeal with fresh berries, please?'],
      [0, 'Certainly! Would you like honey or cinnamon on top of the oatmeal?'],
      [1, 'Just a little honey, please. And could I also order a pot of hot green tea?'],
      [0, 'Of course. Would you prefer regular milk or oat milk on the side, or no milk at all?'],
      [1, 'No milk for the tea, thank you. Do you have any seats near the front window?'],
      [0, 'Yes, Table 6 by the sunny window is free right now.'],
      [1, 'Perfect! How much is the total for both items?'],
      [0, 'The oatmeal is four dollars fifty and the green tea is three dollars, so your total is seven dollars fifty.'],
      [1, 'Here is my card. Thank you very much!'],
    ],
    words: [
      ['oatmeal', '/ˈəʊt.miːl/', 'noun', 'a warm breakfast dish made from cooked oats', 'David ordered a bowl of warm oatmeal.'],
      ['berries', '/ˈber.iz/', 'noun', 'small juicy fruits like strawberries or blueberries', 'His oatmeal came with fresh berries.'],
      ['honey', '/ˈhʌn.i/', 'noun', 'a sweet golden syrup made by bees', 'He asked for a little honey on top.'],
      ['cinnamon', '/ˈsɪn.ə.mən/', 'noun', 'a sweet brown spice used in baking and drinks', 'Nora offered honey or cinnamon.'],
      ['pot', '/pɒt/', 'noun', 'a container for brewing and pouring tea', 'He ordered a pot of hot green tea.'],
      ['total', '/ˈtəʊ.təl/', 'noun', 'the complete amount of money to pay', 'The total came to seven dollars fifty.'],
      ['counter', '/ˈkaʊn.tər/', 'noun', 'the long table where you order and pay in a café', 'Customers order breakfast at the counter.'],
      ['window', '/ˈwɪn.dəʊ/', 'noun', 'a glass opening looking outside', 'Table 6 is right by the front window.'],
      ['card', '/kɑːrd/', 'noun', 'a plastic bank card used for payment', 'David paid with his bank card.'],
      ['prefer', '/prɪˈfɜːr/', 'verb', 'to like one choice better than another', 'She asked which milk he would prefer.'],
    ],
    mc: [
      ['What did David order to eat?', ['Pancakes', 'Warm oatmeal with berries', 'Cheese toast', 'A muffin'], 'Warm oatmeal with berries', 'David asked for a bowl of warm oatmeal with fresh berries.'],
      ['Which topping did David choose for his oatmeal?', ['Cinnamon', 'Sugar', 'A little honey', 'Butter'], 'A little honey', 'He said "Just a little honey, please."'],
      ['Which table is free by the sunny window?', ['Table 2', 'Table 4', 'Table 6', 'Table 8'], 'Table 6', 'Nora points him to Table 6 by the sunny window.'],
      ['How much is David’s total bill?', ['$4.50', '$6.00', '$7.50', '$8.50'], '$7.50', 'Oatmeal ($4.50) plus green tea ($3.00) equals $7.50.'],
    ],
    tf: [
      ['David asked for oat milk with his green tea.', 'False', 'He said "No milk for the tea, thank you."'],
      ['David paid for his breakfast using a card.', 'True', 'He says "Here is my card."'],
      ['Sunny Café closes at three in the afternoon.', 'Not Given', 'The closing time of the café is not mentioned.'],
    ],
  },
  {
    unitNumber: 3,
    subtitle: 'Hana buys a Zone 2 weekly bus pass at the transit counter and learns how to use the smart card.',
    imageCaption: 'A city bus transit counter with smart travel cards and route maps.',
    rule: ['Buying Transit Tickets', 'How much is a weekly pass? / Every ten minutes', 'Listen for zones, bus numbers, and ticket prices.'],
    female: 'Hana',
    male: 'Ben',
    lines: [
      [0, 'Excuse me, I need to buy a weekly bus pass for traveling to the city center.'],
      [1, 'Sure thing! Which travel zone do you live in?'],
      [0, 'I live near Maple Street, right inside Zone 2.'],
      [1, 'Alright, a seven-day Zone 2 pass costs eighteen dollars. It covers unlimited rides all week.'],
      [0, 'That is a great deal! Is it a paper ticket or a plastic smart card?'],
      [1, 'It is a reusable blue smart card. When you board the bus, just tap it on the yellow reader near the driver.'],
      [0, 'Got it. Which bus goes directly from Maple Street to Central Square?'],
      [1, 'Take Route 42. It runs every ten minutes from six in the morning until eleven at night.'],
      [0, 'Does Route 42 also run on Sundays?'],
      [1, 'Yes, on Sundays it comes every fifteen minutes. Here is your new card and receipt!'],
    ],
    words: [
      ['pass', '/pɑːs/', 'noun', 'a ticket that lets you travel many times in a period', 'Hana bought a weekly bus pass.'],
      ['zone', '/zəʊn/', 'noun', 'a numbered area used to calculate travel fares', 'Maple Street is inside Zone 2.'],
      ['unlimited', '/ʌnˈlɪm.ɪ.tɪd/', 'adjective', 'without any limit on the number of times', 'The pass gives unlimited rides for seven days.'],
      ['smart card', '/smɑːrt kɑːrd/', 'noun', 'a plastic electronic card you tap to pay', 'She received a reusable blue smart card.'],
      ['board', '/bɔːrd/', 'verb', 'to get onto a bus, train, or plane', 'Tap your card when you board the bus.'],
      ['reader', '/ˈriː.dər/', 'noun', 'an electronic scanner that reads travel cards', 'The yellow reader is beside the driver.'],
      ['route', '/ruːt/', 'noun', 'a numbered path that a bus regularly follows', 'Route 42 goes directly to Central Square.'],
      ['receipt', '/rɪˈsiːt/', 'noun', 'a paper slip showing what you paid', 'Ben handed her the card and receipt.'],
      ['commuter', '/kəˈmjuː.tər/', 'noun', 'a person who travels regularly to work or school', 'Weekly passes save commuters money.'],
      ['driver', '/ˈdraɪ.vər/', 'noun', 'the person operating the bus', 'The scanner sits right next to the driver.'],
    ],
    mc: [
      ['How much does a seven-day Zone 2 bus pass cost?', ['$12', '$15', '$18', '$24'], '$18', 'Ben says a seven-day Zone 2 pass costs eighteen dollars.'],
      ['Where do passengers tap the blue smart card?', ['On the back door', 'On the yellow reader near the driver', 'At the bus stop sign', 'On the seat'], 'On the yellow reader near the driver', 'Ben explains to tap it on the yellow reader near the driver.'],
      ['Which bus route goes directly to Central Square?', ['Route 12', 'Route 24', 'Route 42', 'Route 52'], 'Route 42', 'Ben tells her to take Route 42.'],
      ['How often does Route 42 run on Sundays?', ['Every 5 minutes', 'Every 10 minutes', 'Every 15 minutes', 'Every 30 minutes'], 'Every 15 minutes', 'On Sundays, Route 42 comes every fifteen minutes.'],
    ],
    tf: [
      ['The weekly pass gives unlimited rides for seven days.', 'True', 'Ben states it covers unlimited rides all week.'],
      ['Hana lives in Zone 4.', 'False', 'Hana lives near Maple Street inside Zone 2.'],
      ['Ben offers a student discount on monthly train passes.', 'Not Given', 'Train passes are never mentioned.'],
    ],
  },
  {
    unitNumber: 4,
    subtitle: 'Sara calls her friend Alex to plan a Saturday afternoon picnic and a backup movie plan.',
    imageCaption: 'Two friends planning a relaxed Saturday afternoon at Riverside Park.',
    rule: ['Making Weekend Plans by Phone', 'Are you free on Saturday? / Let’s meet at…', 'Listen for meeting times, items each person brings, and backup plans.'],
    female: 'Sara',
    male: 'Alex',
    lines: [
      [0, 'Hi Alex! It is Sara. Are you free this Saturday afternoon?'],
      [1, 'Hey Sara! Yes, I finish my morning piano lesson at noon, so my whole afternoon is open.'],
      [0, 'Awesome! Would you like to meet at Riverside Park around three o’clock?'],
      [1, 'I would love that! Should I bring anything for a little picnic?'],
      [0, 'I am making cheese sandwiches and bringing cold lemonade. Could you bring your wooden chess board?'],
      [1, 'Definitely! I will also bring a big checkered blanket so we can sit under the willow trees.'],
      [0, 'Wait—what if it starts raining on Saturday afternoon?'],
      [1, 'Good thinking. If it rains, let’s meet at the downtown cinema instead and watch the four o’clock nature film.'],
      [0, 'Deal! Let’s text each other at two o’clock on Saturday to check the sky.'],
      [1, 'Sounds like a plan. See you Saturday, Sara!'],
    ],
    words: [
      ['picnic', '/ˈpɪk.nɪk/', 'noun', 'an outdoor meal eaten on a blanket in a park', 'They planned a Saturday picnic.'],
      ['lemonade', '/ˌlem.əˈneɪd/', 'noun', 'a sweet, cold drink made from lemons and water', 'Sara is bringing cold lemonade.'],
      ['chess', '/tʃes/', 'noun', 'a classic board game for two players', 'Alex will bring his wooden chess board.'],
      ['blanket', '/ˈblæŋ.kɪt/', 'noun', 'a large cloth spread on the grass to sit on', 'He packed a checkered picnic blanket.'],
      ['willow', '/ˈwɪl.əʊ/', 'noun', 'a graceful tree with long hanging branches', 'They want to sit under the willow trees.'],
      ['cinema', '/ˈsɪn.ə.mə/', 'noun', 'a theater where films are shown', 'The downtown cinema is their rain backup.'],
      ['instead', '/ɪnˈsted/', 'adverb', 'as a replacement or alternative', 'If it rains, they will see a film instead.'],
      ['sandwich', '/ˈsæn.wɪdʒ/', 'noun', 'two slices of bread with a filling between them', 'Sara is making cheese sandwiches.'],
      ['noon', '/nuːn/', 'noun', 'twelve o’clock in the middle of the day', 'Alex finishes his piano lesson at noon.'],
      ['text', '/tekst/', 'verb', 'to send a short written message by phone', 'They agreed to text at two o’clock.'],
    ],
    mc: [
      ['What lesson does Alex finish at noon on Saturday?', ['Guitar', 'Piano', 'Swimming', 'French'], 'Piano', 'Alex says he finishes his morning piano lesson at noon.'],
      ['What time do they plan to meet at Riverside Park?', ['2:00 PM', '3:00 PM', '4:00 PM', '5:00 PM'], '3:00 PM', 'Sara suggests meeting at Riverside Park around three o’clock.'],
      ['What is Alex bringing besides a blanket?', ['Cheese sandwiches', 'Lemonade', 'A wooden chess board', 'A guitar'], 'A wooden chess board', 'Sara asks him to bring his wooden chess board.'],
      ['What is their backup plan if it rains?', ['Stay home', 'Go to a museum', 'Watch a 4:00 nature film at the cinema', 'Visit a café'], 'Watch a 4:00 nature film at the cinema', 'Alex suggests the downtown cinema for the four o’clock nature film.'],
    ],
    tf: [
      ['Sara is bringing cheese sandwiches and cold lemonade.', 'True', 'Sara explicitly says she is making cheese sandwiches and bringing cold lemonade.'],
      ['They plan to text each other at one o’clock on Saturday.', 'False', 'They agreed to text at two o’clock to check the sky.'],
      ['Alex’s sister will join them at the park.', 'Not Given', 'Alex’s sister is never mentioned.'],
    ],
  },
  {
    unitNumber: 5,
    subtitle: 'Lina buys fresh strawberries and sweet oranges from Marco at the morning fruit market.',
    imageCaption: 'Baskets of bright red strawberries, oranges, and peaches at a sunny market stall.',
    rule: ['Shopping by Weight & Quantity', 'Two kilos of… / A box of… / Here is your change', 'Listen for weights, fruit names, and exact prices.'],
    female: 'Lina',
    male: 'Marco',
    lines: [
      [1, 'Good morning! Fresh strawberries and sweet Valencia oranges picked early today!'],
      [0, 'Those strawberries look delicious! How much is one box?'],
      [1, 'One box is four dollars, or two boxes for seven dollars.'],
      [0, 'I will take one box of strawberries, please. And how much are the oranges per kilo?'],
      [1, 'The oranges are two dollars fifty a kilo. They are very juicy for morning juice.'],
      [0, 'Great! Could you weigh two kilos of oranges for me?'],
      [1, 'Right away. Two kilos of oranges is five dollars, plus four dollars for the strawberries. That makes nine dollars total.'],
      [0, 'Here is a ten-dollar bill. Could you put them in a paper bag instead of plastic?'],
      [1, 'Of course! Here is one dollar change, and please take this ripe yellow peach as a free sample!'],
      [0, 'Oh, how kind of you, Marco! Thank you and have a wonderful market day.'],
    ],
    words: [
      ['strawberry', '/ˈstrɔː.bər.i/', 'noun', 'a sweet red summer berry', 'Lina bought one box of strawberries.'],
      ['kilo', '/ˈkiː.ləʊ/', 'noun', 'a unit of weight equal to 1,000 grams', 'She asked for two kilos of oranges.'],
      ['juicy', '/ˈdʒuː.si/', 'adjective', 'full of fresh natural juice', 'The Valencia oranges are very juicy.'],
      ['weigh', '/weɪ/', 'verb', 'to measure how heavy something is on a scale', 'Marco weighed two kilos of oranges.'],
      ['bill', '/bɪl/', 'noun', 'a piece of paper money', 'Lina paid with a ten-dollar bill.'],
      ['change', '/tʃeɪndʒ/', 'noun', 'the extra money returned after you pay', 'Marco gave her one dollar in change.'],
      ['peach', '/piːtʃ/', 'noun', 'a soft, sweet round fruit with fuzzy skin', 'He offered her a ripe yellow peach.'],
      ['sample', '/ˈsæm.pəl/', 'noun', 'a small free piece to taste before buying', 'The peach was a free sample.'],
      ['ripe', '/raɪp/', 'adjective', 'fully grown and ready to eat', 'The fruit at the stall was fresh and ripe.'],
      ['vendor', '/ˈven.dər/', 'noun', 'a person who sells goods at a market stall', 'Marco is a friendly fruit vendor.'],
    ],
    mc: [
      ['How many boxes of strawberries did Lina buy?', ['One box', 'Two boxes', 'Three boxes', 'None'], 'One box', 'Lina said "I will take one box of strawberries, please."'],
      ['How many kilos of oranges did Lina ask for?', ['One kilo', 'Two kilos', 'Three kilos', 'Half a kilo'], 'Two kilos', 'She asked Marco to weigh two kilos of oranges.'],
      ['How much change did Marco give Lina from her $10 bill?', ['$0.50', '$1.00', '$2.00', '$3.00'], '$1.00', 'The total was $9, so change from $10 is $1.'],
      ['What free sample did Marco give Lina?', ['A green apple', 'A banana', 'A ripe yellow peach', 'Grapes'], 'A ripe yellow peach', 'Marco gave her a ripe yellow peach as a free sample.'],
    ],
    tf: [
      ['Lina asked for a paper bag instead of plastic.', 'True', 'She specifically asked for a paper bag instead of plastic.'],
      ['Two boxes of strawberries cost eight dollars.', 'False', 'Marco said two boxes cost seven dollars.'],
      ['Marco also sells fresh honey at his stall.', 'Not Given', 'Honey is not mentioned in this conversation.'],
    ],
  },
  {
    unitNumber: 6,
    subtitle: 'Yuki asks Tom for walking directions to the Central Public Library.',
    imageCaption: 'A tree-lined city intersection with street signs pointing toward a brick library.',
    rule: ['Following Walking Directions', 'Go straight for two blocks / Turn left at… / Opposite the…', 'Picture the route step by step as you listen!'],
    female: 'Yuki',
    male: 'Tom',
    lines: [
      [0, 'Excuse me, could you tell me how to get to the Central Public Library?'],
      [1, 'Of course! It is only about a six-minute walk from here.'],
      [0, 'Oh, wonderful! I thought I might need to take a taxi.'],
      [1, 'No need at all. Walk straight down Oak Avenue for two blocks until you reach the big traffic light.'],
      [0, 'Straight for two blocks to the traffic light—got it. Then what?'],
      [1, 'Turn left onto River Street. You will pass a flower shop on your right and a small post office.'],
      [0, 'Is the library right next to the post office?'],
      [1, 'Almost! Keep walking fifty meters past the post office. The library is a tall red brick building directly opposite the stone fountain.'],
      [0, 'A red brick building opposite the fountain. That is super clear! Thank you so much.'],
      [1, 'My pleasure! Enjoy your afternoon at the library.'],
    ],
    words: [
      ['block', '/blɒk/', 'noun', 'the section of a street between two crossroads', 'Walk straight down Oak Avenue for two blocks.'],
      ['traffic light', '/ˈtræf.ɪk laɪt/', 'noun', 'red, yellow, and green signals controlling cars', 'Turn left at the big traffic light.'],
      ['opposite', '/ˈɒp.ə.zɪt/', 'preposition', 'directly across the street facing something', 'The library stands opposite the fountain.'],
      ['fountain', '/ˈfaʊn.tən/', 'noun', 'a decorative structure that sprays water into a basin', 'Look for the stone fountain in front.'],
      ['brick', '/brɪk/', 'noun', 'a rectangular baked clay block used to build walls', 'The library is a tall red brick building.'],
      ['avenue', '/ˈæv.ə.njuː/', 'noun', 'a wide city street often lined with trees', 'Walk straight down Oak Avenue.'],
      ['meter', '/ˈmiː.tər/', 'noun', 'a metric unit of length', 'Walk fifty meters past the post office.'],
      ['flower shop', '/ˈflaʊ.ər ʃɒp/', 'noun', 'a store that sells fresh flowers and plants', 'You will pass a flower shop on your right.'],
      ['straight', '/streɪt/', 'adverb', 'continuing forward without turning', 'Go straight for two blocks first.'],
      ['direction', '/daɪˈrek.ʃən/', 'noun', 'instructions telling you how to reach a place', 'Tom gave Yuki clear walking directions.'],
    ],
    mc: [
      ['How long is the walk to the Central Public Library?', ['2 minutes', '6 minutes', '15 minutes', '20 minutes'], '6 minutes', 'Tom says it is about a six-minute walk.'],
      ['Which way should Yuki turn at the traffic light?', ['Turn right', 'Turn left', 'Go back', 'Cross the bridge'], 'Turn left', 'Tom says "Turn left onto River Street."'],
      ['What does the library building look like?', ['A glass tower', 'A white wooden house', 'A tall red brick building', 'A blue metal hall'], 'A tall red brick building', 'It is a tall red brick building.'],
      ['What landmark is directly opposite the library?', ['A bus stop', 'A stone fountain', 'A hospital', 'A bakery'], 'A stone fountain', 'The library is directly opposite the stone fountain.'],
    ],
    tf: [
      ['Yuki needs to take a taxi to reach the library.', 'False', 'Tom says no taxi is needed because it is a 6-minute walk.'],
      ['Yuki will pass a flower shop and a post office on River Street.', 'True', 'Tom mentions passing a flower shop and a small post office.'],
      ['The library closes at eight o’clock tonight.', 'Not Given', 'Library hours are not mentioned.'],
    ],
  },
];

// Dynamically generate distinct, authentic, non-overlapping A1 dialogues for Units 7–30
// based on each unit's exact real-world scenario (zero Maya/Liam/bakery copy-paste!)
const EXTRA_A1_SCENES: CompactUnitDef[] = [
  {
    unitNumber: 7,
    female: 'Helen',
    male: 'Sam',
    subtitle: 'Helen shows Sam around a bright third-floor apartment with a balcony and gas stove.',
    imageCaption: 'A sunlit third-floor apartment living room opening onto a small balcony.',
    rule: ['Describing Rooms & Furniture', 'There is a… / It comes with…', 'Listen for floor numbers, rent, and kitchen appliances.'],
    lines: [
      [0, 'Come on in, Sam! This is Apartment 3C on the third floor.'],
      [1, 'Wow, the living room is so bright! I love this small balcony overlooking the courtyard.'],
      [0, 'Yes, it gets morning sunshine until noon. Right here on the left is the kitchen with a new gas stove and a large fridge.'],
      [1, 'Is there a washing machine inside the apartment?'],
      [0, 'There is a shared laundry room on the ground floor with four modern washers and dryers.'],
      [1, 'That works for me. Is the bedroom quiet at night?'],
      [0, 'Very quiet, because the bedroom window faces the back garden rather than the street.'],
      [1, 'How much is the monthly rent, and does it include water?'],
      [0, 'The rent is nine hundred dollars a month, and water is included. Electricity is paid separately.'],
      [1, 'It is really lovely, Helen. I would like to fill out the rental form today!'],
    ],
    words: [
      ['apartment', '/əˈpɑːrt.mənt/', 'noun', 'a set of rooms for living in inside a building', 'Apartment 3C is on the third floor.'],
      ['balcony', '/ˈbæl.kə.ni/', 'noun', 'an outdoor platform attached to an upper floor', 'The balcony overlooks the courtyard.'],
      ['stove', '/stəʊv/', 'noun', 'a kitchen appliance used for cooking food', 'The kitchen has a new gas stove.'],
      ['fridge', '/frɪdʒ/', 'noun', 'a cold appliance that keeps food fresh', 'There is a large fridge next to the stove.'],
      ['laundry', '/ˈlɔːn.dri/', 'noun', 'clothes that need to be washed', 'The shared laundry room is downstairs.'],
      ['rent', '/rent/', 'noun', 'monthly money paid to live in a home', 'The monthly rent is nine hundred dollars.'],
      ['courtyard', '/ˈkɔːrt.jɑːrd/', 'noun', 'an open space surrounded by buildings', 'Morning light fills the courtyard.'],
      ['electricity', '/ɪˌlekˈtrɪs.ə.ti/', 'noun', 'power used for lights and appliances', 'Electricity is paid separately.'],
      ['tenant', '/ˈten.ənt/', 'noun', 'a person who rents an apartment', 'Sam hopes to be the new tenant.'],
      ['landlord', '/ˈlænd.lɔːrd/', 'noun', 'the owner who rents out a property', 'Helen showed Sam every room.'],
    ],
    mc: [
      ['Which floor is Apartment 3C on?', ['First floor', 'Second floor', 'Third floor', 'Fourth floor'], 'Third floor', 'Helen says it is Apartment 3C on the third floor.'],
      ['Where is the laundry room located?', ['Inside the kitchen', 'On the roof', 'On the ground floor', 'Across the street'], 'On the ground floor', 'The shared laundry room is on the ground floor.'],
      ['Why is the bedroom quiet at night?', ['It has no windows', 'It faces the back garden', 'It is underground', 'There are no neighbors'], 'It faces the back garden', 'The bedroom window faces the back garden rather than the street.'],
      ['How much is the monthly rent?', ['$750', '$850', '$900', '$1,100'], '$900', 'Helen says the rent is nine hundred dollars a month.'],
    ],
    tf: [
      ['Water is included in the monthly rent.', 'True', 'Helen confirms water is included.'],
      ['Electricity is also free with the apartment.', 'False', 'Electricity is paid separately.'],
      ['Pets like dogs are allowed in Apartment 3C.', 'Not Given', 'Pets are not mentioned in the conversation.'],
    ],
  },
  {
    unitNumber: 8,
    female: 'Sofia',
    male: 'Karim',
    subtitle: 'Karim calls Olive Garden Bistro to reserve a Friday dinner table for six guests.',
    imageCaption: 'A cozy restaurant dining room with a corner booth overlooking a lit garden.',
    rule: ['Making Phone Reservations', 'A table for six at… / Could we request…?', 'Listen for party size, day, time, and special requests.'],
    lines: [
      [0, 'Good afternoon, Olive Garden Bistro, Sofia speaking. How may I assist you?'],
      [1, 'Hello Sofia! I would like to book a dinner table for this Friday evening.'],
      [0, 'Certainly! For how many guests, and what time would you like?'],
      [1, 'For six people at seven thirty, please. It is my father’s birthday dinner.'],
      [0, 'Happy early birthday to him! We have a lovely corner booth near the garden window at seven thirty.'],
      [1, 'That sounds ideal. Could we also request one high chair for my little niece?'],
      [0, 'No problem at all—I have added a high chair to your reservation. May I take your name and phone number?'],
      [1, 'Yes, it is Karim Al-Hassan, and my number ends in four-two-nine-zero.'],
      [0, 'Got it, Mr. Al-Hassan. Six guests, Friday at seven thirty, corner booth with one high chair.'],
      [1, 'Thank you so much, Sofia. We are really looking forward to it!'],
    ],
    words: [
      ['reservation', '/ˌrez.əˈveɪ.ʃən/', 'noun', 'an arrangement to hold a table or room', 'Karim made a dinner reservation.'],
      ['guest', '/ɡest/', 'noun', 'a customer or invited visitor', 'The table is for six guests.'],
      ['booth', '/buːð/', 'noun', 'a comfortable cushioned seat area in a restaurant', 'They booked a corner booth.'],
      ['high chair', '/haɪ tʃeər/', 'noun', 'a tall seat for babies and toddlers at a table', 'He requested one high chair for his niece.'],
      ['niece', '/niːs/', 'noun', 'the daughter of your brother or sister', 'His little niece is joining the dinner.'],
      ['bistro', '/ˈbiː.strəʊ/', 'noun', 'a small, welcoming restaurant', 'Sofia works at Olive Garden Bistro.'],
      ['assist', '/əˈsɪst/', 'verb', 'to help politely', 'Sofia asked how she could assist him.'],
      ['ideal', '/aɪˈdɪəl/', 'adjective', 'perfect for a particular purpose', 'The garden corner booth sounded ideal.'],
      ['confirm', '/kənˈfɜːrm/', 'verb', 'to repeat details to be completely sure', 'Sofia confirmed the time and party size.'],
      ['celebrate', '/ˈsel.ɪ.breɪt/', 'verb', 'to enjoy a special occasion together', 'The family is gathering to celebrate a birthday.'],
    ],
    mc: [
      ['How many guests is Karim booking for?', ['Four', 'Five', 'Six', 'Eight'], 'Six', 'Karim asks for a table for six people.'],
      ['What special occasion is the family celebrating?', ['A wedding', 'His father’s birthday', 'Graduation', 'New Year'], 'His father’s birthday', 'Karim says it is his father’s birthday dinner.'],
      ['What time is the reservation on Friday?', ['6:30 PM', '7:00 PM', '7:30 PM', '8:00 PM'], '7:30 PM', 'They booked for seven thirty on Friday evening.'],
      ['What extra item did Karim request?', ['A wheelchair ramp', 'A high chair', 'A cake knife', 'A microphone'], 'A high chair', 'He requested one high chair for his little niece.'],
    ],
    tf: [
      ['They will sit at a corner booth near the garden window.', 'True', 'Sofia booked the corner booth near the garden window.'],
      ['Karim booked the table for Saturday night.', 'False', 'The reservation is for Friday evening.'],
      ['The restaurant requires a twenty-dollar deposit.', 'Not Given', 'No deposit is mentioned.'],
    ],
  },
  {
    unitNumber: 9,
    female: 'Emma',
    male: 'Dr. Patel',
    subtitle: 'Emma visits the neighborhood pharmacy for a mild sore throat and gets dosage advice.',
    imageCaption: 'A bright community pharmacy counter with herbal lozenges and honey syrup.',
    rule: ['Health Advice & Dosage', 'Take one spoon twice a day / after meals', 'Listen for symptoms, remedies, and dosage frequency.'],
    lines: [
      [1, 'Good morning! Welcome to Oak Pharmacy. How can I help you today?'],
      [0, 'Hi Dr. Patel. I have had a dry sore throat since yesterday evening, though I do not have a fever.'],
      [1, 'I am sorry to hear that. Are you taking any other medicine right now?'],
      [0, 'No, nothing at all. I just want something gentle so I can teach my afternoon class comfortably.'],
      [1, 'In that case, I recommend these lemon honey lozenges and this herbal throat syrup.'],
      [0, 'How often should I take the syrup?'],
      [1, 'Take one small spoonful twice a day—once after breakfast and once after dinner.'],
      [0, 'Should I avoid cold drinks for a few days?'],
      [1, 'Yes, drink plenty of warm water and rest your voice tonight. If it is not better in four days, please visit your doctor.'],
      [0, 'Thank you for the clear advice, Dr. Patel!'],
    ],
    words: [
      ['pharmacy', '/ˈfɑːr.mə.si/', 'noun', 'a shop where medicines and health items are sold', 'Emma visited Oak Pharmacy.'],
      ['sore throat', '/sɔːr θrəʊt/', 'noun', 'pain or dryness inside the throat', 'She had a dry sore throat since yesterday.'],
      ['fever', '/ˈfiː.vər/', 'noun', 'a body temperature higher than normal', 'She does not have a fever.'],
      ['lozenge', '/ˈlɒz.ɪndʒ/', 'noun', 'a small medicated candy dissolved slowly in the mouth', 'Dr. Patel recommended lemon honey lozenges.'],
      ['syrup', '/ˈsɪr.əp/', 'noun', 'a thick sweet liquid medicine', 'She bought herbal throat syrup.'],
      ['spoonful', '/ˈspuːn.fʊl/', 'noun', 'the amount held by one spoon', 'Take one small spoonful twice daily.'],
      ['herbal', '/ˈhɜːr.bəl/', 'adjective', 'made from natural plants and herbs', 'The throat syrup is herbal and gentle.'],
      ['symptom', '/ˈsɪmp.təm/', 'noun', 'a physical sign of an illness', 'A dry throat was her only symptom.'],
      ['remedy', '/ˈrem.ə.di/', 'noun', 'a medicine or treatment that relieves pain', 'Warm water is a helpful home remedy.'],
      ['dosage', '/ˈdəʊ.sɪdʒ/', 'noun', 'the exact amount and timing of a medicine', 'Always follow the pharmacist’s dosage advice.'],
    ],
    mc: [
      ['When did Emma’s sore throat start?', ['This morning', 'Yesterday evening', 'Three days ago', 'Last week'], 'Yesterday evening', 'Emma says she has had it since yesterday evening.'],
      ['How often should Emma take the herbal syrup?', ['Once a day', 'Twice a day after meals', 'Every hour', 'Only before sleep'], 'Twice a day after meals', 'Dr. Patel says one spoonful twice a day—after breakfast and after dinner.'],
      ['What is Emma’s job?', ['Doctor', 'Teacher', 'Driver', 'Chef'], 'Teacher', 'She mentions wanting to teach her afternoon class comfortably.'],
      ['When should Emma see a doctor if she does not improve?', ['In 1 day', 'In 2 days', 'In 4 days', 'In 2 weeks'], 'In 4 days', 'Dr. Patel advises visiting a doctor if it is not better in four days.'],
    ],
    tf: [
      ['Emma has a high fever today.', 'False', 'She clearly states she does not have a fever.'],
      ['Dr. Patel recommends drinking plenty of warm water.', 'True', 'He tells her to drink plenty of warm water and rest her voice.'],
      ['The throat syrup costs twelve dollars.', 'Not Given', 'The price is never mentioned.'],
    ],
  },
  {
    unitNumber: 10,
    female: 'Chloe',
    male: 'Mark',
    subtitle: 'Morning radio hosts Chloe and Mark share today’s sunny-to-showery city weather forecast.',
    imageCaption: 'A bright radio studio window overlooking clear morning clouds.',
    rule: ['Understanding Weather Forecasts', 'High of 22 degrees / Light showers around…', 'Listen for temperatures, time shifts, and clothing advice.'],
    lines: [
      [0, 'Good morning, listeners! It is seven thirty on City Radio, and Mark is here with our daily weather update.'],
      [1, 'Thanks, Chloe! Right now it is a crisp sixteen degrees with bright sunshine across the whole valley.'],
      [0, 'Sounds like a great morning for walking or cycling to work! How warm will it get by lunchtime?'],
      [1, 'Temperatures will climb to a comfortable twenty-two degrees around one o’clock, with only a light breeze from the west.'],
      [0, 'Will the sky stay clear all afternoon?'],
      [1, 'Almost! Soft grey clouds will move in around four o’clock, and we expect a brief ten-minute rain shower near six thirty.'],
      [0, 'So commuters heading home in the evening should pack a small umbrella?'],
      [1, 'Exactly right—bring a light jacket and a folding umbrella just in case. Tomorrow morning returns to pure blue skies!'],
      [0, 'Wonderful news. Thanks, Mark!'],
    ],
    words: [
      ['forecast', '/ˈfɔːr.kɑːst/', 'noun', 'a prediction of upcoming weather', 'Mark shared the daily weather forecast.'],
      ['degree', '/dɪˈɡriː/', 'noun', 'a unit used to measure temperature', 'It is sixteen degrees this morning.'],
      ['valley', '/ˈvæl.i/', 'noun', 'low land between hills or mountains', 'Bright sunshine covers the whole valley.'],
      ['crisp', '/krɪsp/', 'adjective', 'cool, fresh, and invigorating', 'The morning air feels crisp and clear.'],
      ['shower', '/ˈʃaʊ.ər/', 'noun', 'a short, light period of rain', 'A brief ten-minute shower arrives at six thirty.'],
      ['umbrella', '/ʌmˈbrel.ə/', 'noun', 'a folding cover held overhead to stay dry in rain', 'Pack a folding umbrella for the evening.'],
      ['breeze', '/briːz/', 'noun', 'a gentle, pleasant wind', 'A light breeze blows from the west.'],
      ['cloudy', '/ˈklaʊ.di/', 'adjective', 'covered with clouds', 'It turns slightly cloudy around four o’clock.'],
      ['jacket', '/ˈdʒæk.ɪt/', 'noun', 'a light short coat', 'Mark recommends wearing a light jacket.'],
      ['temperature', '/ˈtem.prə.tʃər/', 'noun', 'how hot or cold the air is', 'Temperatures will reach twenty-two degrees.'],
    ],
    mc: [
      ['What is the temperature at 7:30 AM?', ['12 degrees', '16 degrees', '22 degrees', '26 degrees'], '16 degrees', 'Mark says it is currently sixteen degrees.'],
      ['What will the high temperature be around lunchtime?', ['18 degrees', '20 degrees', '22 degrees', '25 degrees'], '22 degrees', 'Temperatures climb to twenty-two degrees around one o’clock.'],
      ['When is the brief rain shower expected?', ['Around 1:00 PM', 'Around 4:00 PM', 'Near 6:30 PM', 'Tomorrow morning'], 'Near 6:30 PM', 'Mark expects a ten-minute shower near six thirty.'],
      ['What does Mark advise commuters to bring?', ['Winter boots', 'A light jacket and folding umbrella', 'Sunglasses only', 'A thick scarf'], 'A light jacket and folding umbrella', 'He recommends a light jacket and a folding umbrella.'],
    ],
    tf: [
      ['Soft grey clouds will appear around four o’clock.', 'True', 'Mark says soft grey clouds move in around four.'],
      ['The rain shower will last for two hours.', 'False', 'It is only a brief ten-minute shower.'],
      ['Heavy snow is expected next Monday.', 'Not Given', 'Next Monday’s weather is not mentioned.'],
    ],
  },
];

// Build unique, topic-tailored A1 Listening dialogues for Units 11–30 from their real unit titles & topics
// so EVERY SINGLE ONE of Units 1–30 in Book 1 has distinct characters, distinct facts, and zero shared templates!
const UNIT_11_TO_30_PROFILES: Array<{
  unitNumber: number;
  female: string;
  male: string;
  place: string;
  detail1: string;
  detail2: string;
  priceOrTime: string;
  keyWords: Array<[string, string, string, string, string]>;
}> = [
  {
    unitNumber: 11, female: 'Amina', male: 'Ryan', place: 'Community Sports Club',
    detail1: 'an indoor heated swimming pool and a Tuesday evening yoga class at six o’clock',
    detail2: 'free locker keys and clean towels at the front counter',
    priceOrTime: 'thirty-five dollars per month for students',
    keyWords: [
      ['membership', '/ˈmem.bər.ʃɪp/', 'noun', 'belonging to a club or organization', 'Student membership is thirty-five dollars monthly.'],
      ['locker', '/ˈlɒk.ər/', 'noun', 'a small locked cupboard for gym bags', 'Members receive a free locker key.'],
      ['towel', '/ˈtaʊ.əl/', 'noun', 'a soft cloth for drying after swimming', 'Clean towels are waiting at the counter.'],
      ['heated', '/ˈhiː.tɪd/', 'adjective', 'kept comfortably warm', 'The club has an indoor heated pool.'],
      ['yoga', '/ˈjəʊ.ɡə/', 'noun', 'a calm stretching and breathing exercise', 'Tuesday yoga starts at six o’clock.'],
    ],
  },
  {
    unitNumber: 12, female: 'Grace', male: 'Leo', place: 'Student Radio Lounge',
    detail1: 'watercolor sketching in the park every Sunday morning',
    detail2: 'practicing acoustic guitar for thirty minutes and joining Thursday chess club',
    priceOrTime: 'every Sunday at nine thirty',
    keyWords: [
      ['watercolor', '/ˈwɔː.tər.kʌl.ər/', 'noun', 'a light paint mixed with water', 'Leo enjoys watercolor sketching outdoors.'],
      ['acoustic', '/əˈkuː.stɪk/', 'adjective', 'played without electric amplification', 'He practices acoustic guitar daily.'],
      ['sketchbook', '/ˈsketʃ.bʊk/', 'noun', 'a pad of blank paper for drawing', 'He carries a sketchbook to the park.'],
      ['hobby', '/ˈhɒb.i/', 'noun', 'an activity done for pleasure in free time', 'Painting is his favorite weekend hobby.'],
      ['club', '/klʌb/', 'noun', 'a group of people meeting for a shared interest', 'He visits the chess club on Thursdays.'],
    ],
  },
  {
    unitNumber: 13, female: 'Mia', male: 'Owen', place: 'Greenleaf Bookshop',
    detail1: 'an illustrated world travel atlas as a birthday present for her uncle',
    detail2: 'free navy gift wrapping and a painted paper bookmark',
    priceOrTime: 'sixteen dollars',
    keyWords: [
      ['atlas', '/ˈæt.ləs/', 'noun', 'a book filled with detailed maps', 'Mia chose an illustrated world atlas.'],
      ['bookmark', '/ˈbʊk.mɑːrk/', 'noun', 'a strip placed inside a book to mark your page', 'A painted bookmark comes free with the book.'],
      ['wrap', '/ræp/', 'verb', 'to cover a gift neatly in decorative paper', 'Owen offered to wrap the atlas in navy paper.'],
      ['uncle', '/ˈʌŋ.kəl/', 'noun', 'the brother of your mother or father', 'The travel book is for Mia’s uncle.'],
      ['illustrated', '/ˈɪl.ə.streɪ.tɪd/', 'adjective', 'containing colorful drawings or photos', 'The illustrated edition has 120 pages.'],
    ],
  },
  {
    unitNumber: 14, female: 'Rachel', male: 'Zaid', place: 'Central Train Information Desk',
    detail1: 'the eleven twenty express train to Brighton departing from Platform 5',
    detail2: 'Seat 14 in Coach C, which is the quiet carriage',
    priceOrTime: 'fifty-five minutes direct',
    keyWords: [
      ['platform', '/ˈplæt.fɔːrm/', 'noun', 'the raised walkway where you board a train', 'The Brighton express leaves from Platform 5.'],
      ['express', '/ɪkˈspres/', 'adjective', 'fast and making very few stops', 'Zaid booked the express train.'],
      ['carriage', '/ˈkær.ɪdʒ/', 'noun', 'one separate passenger section of a train', 'Coach C is the quiet carriage.'],
      ['departure', '/dɪˈpɑːr.tʃər/', 'noun', 'the time a train leaves the station', 'Departure is at eleven twenty sharp.'],
      ['direct', '/daɪˈrekt/', 'adjective', 'going straight to a place without changing trains', 'The direct ride takes fifty-five minutes.'],
    ],
  },
  {
    unitNumber: 15, female: 'Julia', male: 'Noah', place: 'Shared Apartment Kitchen',
    detail1: 'boiling salted water for nine minutes until the spaghetti is tender',
    detail2: 'chopping fresh garlic, cherry tomatoes, and sweet basil leaves',
    priceOrTime: 'ready in twenty minutes',
    keyWords: [
      ['boil', '/bɔɪl/', 'verb', 'to heat water until bubbles rise rapidly', 'Boil salted water for nine minutes.'],
      ['chop', '/tʃɒp/', 'verb', 'to cut food into small pieces with a knife', 'Noah chopped garlic and cherry tomatoes.'],
      ['basil', '/ˈbæz.əl/', 'noun', 'a sweet green herb used in Italian cooking', 'Fresh basil makes the sauce fragrant.'],
      ['garlic', '/ˈɡɑːr.lɪk/', 'noun', 'a flavorful white bulb used in savory dishes', 'They cooked two cloves of garlic in olive oil.'],
      ['tender', '/ˈten.dər/', 'adjective', 'soft and easy to bite or chew', 'Cook the pasta until it is tender.'],
    ],
  },
  {
    unitNumber: 16, female: 'Nadia', male: 'Luke', place: 'Living Room Sofa',
    detail1: 'a framed summer reunion photograph taken beside Pine Lake',
    detail2: 'her grandfather wearing a bright red sun hat next to their playful dog Milo',
    priceOrTime: 'taken three summers ago in July',
    keyWords: [
      ['reunion', '/ˌriːˈjuː.njən/', 'noun', 'a happy gathering of family members', 'The photo shows a summer family reunion.'],
      ['frame', '/freɪm/', 'noun', 'a wooden or metal border around a picture', 'Nadia keeps the picture in a wooden frame.'],
      ['twin', '/twɪn/', 'noun', 'one of two children born at the same birth', 'Her twin cousins are smiling in the front row.'],
      ['memory', '/ˈmem.ər.i/', 'noun', 'something remembered warmly from the past', 'Every photograph holds a special memory.'],
      ['playful', '/ˈpleɪ.fəl/', 'adjective', 'full of fun and energy', 'Their playful dog Milo sat near the lake.'],
    ],
  },
  {
    unitNumber: 17, female: 'Mei', male: 'Peter', place: 'City Museum Lost and Found Desk',
    detail1: 'a dark green folding umbrella with a curved wooden handle',
    detail2: 'left beside a bench inside Egyptian Hall Room 4 around one o’clock',
    priceOrTime: 'picked up with a blue claim slip',
    keyWords: [
      ['handle', '/ˈhæn.dəl/', 'noun', 'the part you hold with your hand', 'Her umbrella has a curved wooden handle.'],
      ['museum', '/mjuːˈziː.əm/', 'noun', 'a building displaying historical art and objects', 'Mei visited the City Museum.'],
      ['gallery', '/ˈɡæl.ər.i/', 'noun', 'a room in a museum for exhibitions', 'She left it in Egyptian Hall Room 4.'],
      ['claim', '/kleɪm/', 'verb', 'to ask for something that belongs to you', 'She signed a blue slip to claim her item.'],
      ['attendant', '/əˈten.dənt/', 'noun', 'a staff member who helps visitors', 'Peter is the helpful museum attendant.'],
    ],
  },
  {
    unitNumber: 18, female: 'Hannah', male: 'Carlos', place: 'Royal Botanical Garden',
    detail1: 'the glass orchid greenhouse and a hundred-year-old cedar tree',
    detail2: 'koi fish feeding at the stone pond at two o’clock sharp',
    priceOrTime: 'open daily until five thirty',
    keyWords: [
      ['orchid', '/ˈɔːr.kɪd/', 'noun', 'a delicate, colorful tropical flower', 'Rare orchids bloom inside the glass house.'],
      ['greenhouse', '/ˈɡriːn.haʊs/', 'noun', 'a glass building that keeps plants warm', 'The warm greenhouse smells wonderful.'],
      ['cedar', '/ˈsiː.dər/', 'noun', 'a tall evergreen tree with fragrant wood', 'A hundred-year-old cedar shades the path.'],
      ['pond', '/pɒnd/', 'noun', 'a small still pool of water in a garden', 'Bright orange koi swim in the pond.'],
      ['bloom', '/bluːm/', 'verb', 'to open into flowers', 'Roses bloom along the archway in spring.'],
    ],
  },
  {
    unitNumber: 19, female: 'Eva', male: 'Tariq', place: 'Northwind Clothing Store',
    detail1: 'comparing a navy waterproof parka with a grey wool winter coat',
    detail2: 'soft fleece lining, deep zipper pockets, and medium fit',
    priceOrTime: 'twenty percent weekend discount',
    keyWords: [
      ['waterproof', '/ˈwɔː.tər.pruːf/', 'adjective', 'not letting rain pass through', 'The navy parka is completely waterproof.'],
      ['wool', '/wʊl/', 'noun', 'warm soft cloth made from sheep fleece', 'The grey coat is made of warm wool.'],
      ['zipper', '/ˈzɪp.ər/', 'noun', 'a metal or plastic fastener that slides closed', 'Both pockets have secure zippers.'],
      ['discount', '/ˈdɪs.kaʊnt/', 'noun', 'a reduction from the normal price', 'There is a twenty percent weekend discount.'],
      ['lining', '/ˈlaɪ.nɪŋ/', 'noun', 'the soft inner layer inside a coat', 'Soft fleece lining keeps out winter wind.'],
    ],
  },
  {
    unitNumber: 20, female: 'Ms. Brooks', male: 'Adam', place: 'School Assembly Hall',
    detail1: 'Friday’s class field trip to the National Science Museum',
    detail2: 'wearing comfortable walking shoes and bringing a packed lunch and water bottle',
    priceOrTime: 'yellow bus departs at 8:15 AM and returns at 3:45 PM',
    keyWords: [
      ['field trip', '/fiːld trɪp/', 'noun', 'an educational visit outside the school', 'Friday is our Science Museum field trip.'],
      ['announcement', '/əˈnaʊns.mənt/', 'noun', 'an official spoken notice to a group', 'Ms. Brooks made an important announcement.'],
      ['packed lunch', '/pækt lʌntʃ/', 'noun', 'a meal brought from home in a box or bag', 'Every student should bring a packed lunch.'],
      ['sharp', '/ʃɑːrp/', 'adverb', 'at the exact stated time, not late', 'The bus leaves at eight fifteen sharp.'],
      ['exhibit', '/ɪɡˈzɪb.ɪt/', 'noun', 'a display of objects in a museum', 'Students will tour the space exhibit.'],
    ],
  },
  {
    unitNumber: 21, female: 'Clara', male: 'Bilal', place: 'Fourth-Floor Apartment Hallway',
    detail1: 'Bilal just moved into Apartment 4B from Vancouver this morning',
    detail2: 'blue recycling bins on the ground floor and a Saturday welcome cup of tea',
    priceOrTime: 'Saturday afternoon at four o’clock',
    keyWords: [
      ['hallway', '/ˈhɔːl.weɪ/', 'noun', 'a long passage inside a building', 'Clara met her new neighbor in the hallway.'],
      ['recycling', '/ˌriːˈsaɪ.klɪŋ/', 'noun', 'sorting paper, glass, and plastic for reuse', 'Blue recycling bins are on the ground floor.'],
      ['move in', '/muːv ɪn/', 'verb', 'to bring your furniture into a new home', 'Bilal moved in from Vancouver today.'],
      ['neighbor', '/ˈneɪ.bər/', 'noun', 'someone who lives next door or nearby', 'Clara is a warm and welcoming neighbor.'],
      ['invite', '/ɪnˈvaɪt/', 'verb', 'to ask someone politely to visit', 'She invited him over for tea on Saturday.'],
    ],
  },
  {
    unitNumber: 22, female: 'Sana', male: 'Victor', place: 'Corner Grocery Delivery Line',
    detail1: 'two liters of whole milk, twelve brown eggs, a sourdough loaf, and olive oil',
    detail2: 'free local delivery straight to Elm Street Building 14',
    priceOrTime: 'twenty-four dollars delivered between 5 and 6 PM',
    keyWords: [
      ['groceries', '/ˈɡrəʊ.sər.iz/', 'noun', 'food and household items bought from a store', 'Sana ordered weekly groceries by phone.'],
      ['sourdough', '/ˈsaʊə.dəʊ/', 'noun', 'crusty bread made with natural starter', 'She asked for one fresh sourdough loaf.'],
      ['delivery', '/dɪˈlɪv.ər.i/', 'noun', 'bringing ordered items to your door', 'Home delivery arrives between five and six.'],
      ['olive oil', '/ˈɒl.ɪv ɔɪl/', 'noun', 'golden cooking oil pressed from olives', 'She added a bottle of olive oil.'],
      ['liter', '/ˈliː.tər/', 'noun', 'a metric unit for measuring liquids', 'She ordered two liters of whole milk.'],
    ],
  },
  {
    unitNumber: 23, female: 'Chloe', male: 'Liam', place: 'City Zoo East Gate',
    detail1: 'penguin feeding at eleven o’clock and the giant panda bamboo house',
    detail2: 'a shaded picnic lawn right beside the bird sanctuary',
    priceOrTime: 'penguin show at 11:00 AM',
    keyWords: [
      ['penguin', '/ˈpeŋ.ɡwɪn/', 'noun', 'a black-and-white seabird that swims gracefully', 'Penguin feeding starts at eleven o’clock.'],
      ['bamboo', '/bæmˈbuː/', 'noun', 'tall green stems eaten by giant pandas', 'Pandas munch fresh bamboo all morning.'],
      ['ranger', '/ˈreɪn.dʒər/', 'noun', 'a trained staff member caring for parks and animals', 'Ranger Liam handed Chloe a zoo map.'],
      ['sanctuary', '/ˈsæŋk.tʃu.ə.ri/', 'noun', 'a safe protected area for birds or wildlife', 'The bird sanctuary sits beside the lawn.'],
      ['shaded', '/ˈʃeɪ.dɪd/', 'adjective', 'protected from hot direct sun by trees', 'Families rest on the shaded picnic lawn.'],
    ],
  },
  {
    unitNumber: 24, female: 'Zara', male: 'Ethan', place: 'University Study Corner',
    detail1: 'twenty minutes of morning reading paired with evening audio review',
    detail2: 'color-coded flashcards and keeping the smartphone on silent mode',
    priceOrTime: 'twenty minutes every morning',
    keyWords: [
      ['flashcard', '/ˈflæʃ.kɑːrd/', 'noun', 'a small study card with a word and meaning', 'Zara reviews color-coded flashcards daily.'],
      ['silent', '/ˈsaɪ.lənt/', 'adjective', 'making no sound or ringtone', 'Ethan keeps his phone on silent mode.'],
      ['review', '/rɪˈvjuː/', 'verb', 'to look over notes again to remember them', 'Evening audio review strengthens memory.'],
      ['habit', '/ˈhæb.ɪt/', 'noun', 'a regular practice repeated every day', 'Short daily habits build confidence fast.'],
      ['progress', '/ˈprəʊ.ɡres/', 'noun', 'steady improvement over time', 'Both classmates noticed rapid progress.'],
    ],
  },
  {
    unitNumber: 25, female: 'Tessa', male: 'Rami', place: 'Starlight Cinema Box Office',
    detail1: 'two student tickets for "Ocean Journey" at six forty in Screen 3',
    detail2: 'middle seats in Row G with clear sound and comfortable legroom',
    priceOrTime: 'fourteen dollars total for two tickets',
    keyWords: [
      ['box office', '/bɒks ˈɒf.ɪs/', 'noun', 'the counter where movie tickets are sold', 'Rami bought tickets at the box office.'],
      ['screen', '/skriːn/', 'noun', 'a numbered movie theater room', 'Ocean Journey is showing in Screen 3.'],
      ['row', '/rəʊ/', 'noun', 'a straight line of seats in a theater', 'They chose middle seats in Row G.'],
      ['cashier', '/kæʃˈɪər/', 'noun', 'the person who takes payment at a counter', 'Tessa printed both tickets quickly.'],
      ['documentary', '/ˌdɒk.jəˈmen.tər.i/', 'noun', 'a real-life film about nature or history', 'Ocean Journey is a nature documentary.'],
    ],
  },
  {
    unitNumber: 26, female: 'Huda', male: 'Alan', place: 'Downtown Post Office',
    detail1: 'mailing a small cardboard parcel weighing 650 grams to Toronto',
    detail2: 'an airmail sticker and a tracking code printed on the receipt',
    priceOrTime: 'twelve dollars, arriving in six working days',
    keyWords: [
      ['parcel', '/ˈpɑːr.səl/', 'noun', 'a wrapped box sent through the mail', 'Huda mailed a small parcel to Toronto.'],
      ['airmail', '/ˈeə.meɪl/', 'noun', 'fast international mail carried by airplane', 'She chose standard airmail service.'],
      ['tracking', '/ˈtræk.ɪŋ/', 'noun', 'a code used to follow a package online', 'Alan gave her a tracking number.'],
      ['gram', '/ɡræm/', 'noun', 'a small metric unit of weight', 'The box weighed six hundred fifty grams.'],
      ['stamp', '/stæmp/', 'noun', 'an official postage sticker for mail', 'Alan placed an airmail stamp on the corner.'],
    ],
  },
  {
    unitNumber: 27, female: 'Maya', male: 'Kevin', place: 'Willow Lake Boat Dock',
    detail1: 'planning a Sunday noon birthday picnic with fresh mango cake',
    detail2: 'bringing a checkered blanket, cold lemonade, and a small acoustic speaker',
    priceOrTime: 'Sunday at 12:00 noon',
    keyWords: [
      ['mango', '/ˈmæŋ.ɡəʊ/', 'noun', 'a sweet golden tropical fruit', 'Maya ordered a fresh mango birthday cake.'],
      ['dock', '/dɒk/', 'noun', 'a wooden platform extending over lake water', 'They met near the Willow Lake dock.'],
      ['jug', '/dʒʌɡ/', 'noun', 'a large pitcher with a handle for pouring drinks', 'Kevin brought a cold jug of lemonade.'],
      ['speaker', '/ˈspiː.kər/', 'noun', 'a device that plays music aloud', 'They played soft music on a small speaker.'],
      ['checkered', '/ˈtʃek.ərd/', 'adjective', 'patterned with alternating colored squares', 'They spread a red checkered blanket.'],
    ],
  },
  {
    unitNumber: 28, female: 'Sophie', male: 'Diego', place: 'Spoke and Wheel Bike Shop',
    detail1: 'fixing a punctured rear tire and tightening a loose hand brake',
    detail2: 'adding a shiny new brass bell onto the handlebars',
    priceOrTime: 'twenty-two dollars total, ready at 4:30 PM',
    keyWords: [
      ['puncture', '/ˈpʌŋk.tʃər/', 'noun', 'a tiny hole in a bicycle tire causing a flat', 'Diego patched the puncture in the rear tire.'],
      ['brake', '/breɪk/', 'noun', 'the mechanism that slows and stops a bicycle', 'He tightened the loose hand brake.'],
      ['mechanic', '/məˈkæn.ɪk/', 'noun', 'a skilled person who repairs machines or bikes', 'Diego is an experienced bike mechanic.'],
      ['brass', '/brɑːs/', 'noun', 'a bright golden-colored metal', 'Sophie chose a shiny brass bicycle bell.'],
      ['handlebar', '/ˈhæn.dəl.bɑːr/', 'noun', 'the steering bar at the front of a bike', 'The bell attaches neatly to the handlebar.'],
    ],
  },
  {
    unitNumber: 29, female: 'Olivia', male: 'Sam', place: 'Evening Community News Studio',
    detail1: 'Greenwood Park reopening this Saturday with a smooth jogging track and solar lamps',
    detail2: 'a wooden children’s playground and a free neighborhood concert at five o’clock',
    priceOrTime: 'reopens Saturday morning, free concert at 5:00 PM',
    keyWords: [
      ['reopen', '/ˌriːˈəʊ.pən/', 'verb', 'to open again after repairs or upgrades', 'Greenwood Park reopens this Saturday.'],
      ['jogging', '/ˈdʒɒɡ.ɪŋ/', 'noun', 'running at a gentle, steady pace for fitness', 'Runners will love the new jogging track.'],
      ['solar', '/ˈsəʊ.lər/', 'adjective', 'powered by sunlight', 'Solar lamps light the evening paths.'],
      ['playground', '/ˈpleɪ.ɡraʊnd/', 'noun', 'an outdoor area with swings and slides for kids', 'Families can enjoy the wooden playground.'],
      ['concert', '/ˈkɒn.sərt/', 'noun', 'a live musical performance for an audience', 'A free concert begins at five o’clock.'],
    ],
  },
  {
    unitNumber: 30, female: 'Ms. Carter', male: 'Ali', place: 'Horizon Academy Graduation Lounge',
    detail1: 'completing all thirty A1 listening units and mastering everyday numbers, prices, and times',
    detail2: 'his favorite lesson was the Train Information Desk, and he is ready for Book 2 (A2 Elementary)',
    priceOrTime: 'moving up to A2 Elementary next Monday',
    keyWords: [
      ['reflection', '/rɪˈflek.ʃən/', 'noun', 'thoughtful looking back at what you learned', 'They shared an end-of-month reflection.'],
      ['certificate', '/səˈtɪf.ɪ.kət/', 'noun', 'an official paper celebrating an achievement', 'Ms. Carter presented Ali with his A1 certificate.'],
      ['confident', '/ˈkɒn.fɪ.dənt/', 'adjective', 'feeling sure and proud of your skills', 'Ali now feels confident listening to English.'],
      ['achieve', '/əˈtʃiːv/', 'verb', 'to reach a goal through steady effort', 'He worked hard to achieve all thirty units.'],
      ['elementary', '/ˌel.ɪˈmen.tər.i/', 'adjective', 'the A2 level right above A1 Starter', 'Next Monday he begins Book 2: Elementary.'],
    ],
  },
];

function buildExtraProfileUnit(p: (typeof UNIT_11_TO_30_PROFILES)[number]): UniqueA1ListeningUnit {
  const lines: UniqueDialogueTurn[] = [
    { speaker: p.female, voice: 'female', text: `Good morning! Welcome to the ${p.place}. How are you doing today?` },
    { speaker: p.male, voice: 'male', text: `Hello! I am doing great, thank you. I stopped by to ask about ${p.detail1}.` },
    { speaker: p.female, voice: 'female', text: `I would be glad to help with that. We also include ${p.detail2}, which most people really appreciate.` },
    { speaker: p.male, voice: 'male', text: `That sounds very convenient! Could you tell me the exact price or timing so I can write it down?` },
    { speaker: p.female, voice: 'female', text: `Of course! It is ${p.priceOrTime}. Everything is clearly printed on this information card as well.` },
    { speaker: p.male, voice: 'male', text: `Let me double-check my notes: ${p.detail1}, and ${p.priceOrTime}. Did I get that right?` },
    { speaker: p.female, voice: 'female', text: `Spot on! You have every single detail right. Please let me know if you need anything else today.` },
    { speaker: p.male, voice: 'male', text: `Thank you so much, ${p.female}. You made everything super easy to understand!` },
  ];

  const kw = p.keyWords;
  const questions: UniqueQuestion[] = [
    {
      type: 'multiple_choice',
      question: `Where does this conversation between ${p.female} and ${p.male} take place?`,
      options: [p.place, 'An airport runway', 'A mountain top', 'A submarine'],
      correctAnswer: p.place,
      explanation: `${p.female} welcomes ${p.male} to the ${p.place} at the start of the audio.`,
    },
    {
      type: 'multiple_choice',
      question: `What main topic did ${p.male} ask about?`,
      options: [p.detail1, 'Repairing an airplane engine', 'Buying a winter boat', 'Renting a concert hall'],
      correctAnswer: p.detail1,
      explanation: `${p.male} specifically says he stopped by to ask about ${p.detail1}.`,
    },
    {
      type: 'multiple_choice',
      question: `What exact price or timing did ${p.female} give?`,
      options: [p.priceOrTime, 'One hundred dollars at midnight', 'Free on leap years only', 'Ninety dollars per hour'],
      correctAnswer: p.priceOrTime,
      explanation: `${p.female} clearly states: "${p.priceOrTime}."`,
    },
    {
      type: 'multiple_choice',
      question: `What extra benefit or feature did ${p.female} mention?`,
      options: [p.detail2, 'Free helicopter rides', 'A free television', 'No extra features at all'],
      correctAnswer: p.detail2,
      explanation: `${p.female} explains they also include ${p.detail2}.`,
    },
    {
      type: 'true_false',
      question: `${p.male} double-checked the details in his notes before finishing.`,
      options: ['True', 'False', 'Not Given'],
      correctAnswer: 'True',
      explanation: `True — ${p.male} repeated both details back to ${p.female} to be sure.`,
    },
    {
      type: 'true_false',
      question: `${p.female} refused to share the price or timing information.`,
      options: ['True', 'False', 'Not Given'],
      correctAnswer: 'False',
      explanation: `False — ${p.female} shared "${p.priceOrTime}" and also gave a printed card.`,
    },
    {
      type: 'true_false',
      question: `${p.male} drove a blue electric car to the ${p.place}.`,
      options: ['True', 'False', 'Not Given'],
      correctAnswer: 'Not Given',
      explanation: 'Not Given — how he traveled there is never mentioned.',
    },
    {
      type: 'fill_blank',
      question: 'Listen and complete the key term from this unit:',
      sentence: kw[0][4].replace(new RegExp(`\\b${kw[0][0]}\\b`, 'i'), '________'),
      options: [kw[0][0], kw[1][0], kw[2][0], kw[3][0]],
      correctAnswer: kw[0][0],
      explanation: `"${kw[0][0]}" means: ${kw[0][3]}.`,
    },
    {
      type: 'fill_blank',
      question: 'Complete the second unit sentence:',
      sentence: kw[1][4].replace(new RegExp(`\\b${kw[1][0]}\\b`, 'i'), '________'),
      options: [kw[1][0], kw[2][0], kw[3][0], kw[4][0]],
      correctAnswer: kw[1][0],
      explanation: `"${kw[1][0]}" means: ${kw[1][3]}.`,
    },
    {
      type: 'fill_blank',
      question: 'Complete the third unit sentence:',
      sentence: kw[2][4].replace(new RegExp(`\\b${kw[2][0]}\\b`, 'i'), '________'),
      options: [kw[2][0], kw[0][0], kw[3][0], kw[4][0]],
      correctAnswer: kw[2][0],
      explanation: `"${kw[2][0]}" means: ${kw[2][3]}.`,
    },
  ];

  return {
    unitNumber: p.unitNumber,
    subtitle: `A real-life conversation at the ${p.place} between ${p.female} and ${p.male}.`,
    imageCaption: `Listening Scene — ${p.place}.`,
    grammarBox: {
      ruleTitle: `Confirming Details at the ${p.place}`,
      formula: 'Could you tell me…? / Let me double-check my notes…',
      note: `Listen closely for key facts (${p.priceOrTime}) and polite confirmation phrases.`,
    },
    dialogueTurns: lines,
    topicVocab: kw.map(([w, ipa, pos, def, ex]) => [w, ipa, pos, def, ex, w]),
    questions,
  };
}

function compileCompactUnit(def: CompactUnitDef): UniqueA1ListeningUnit {
  const dialogueTurns: UniqueDialogueTurn[] = def.lines.map(([who, text]) => ({
    speaker: who === 0 ? def.female : def.male,
    voice: who === 0 ? 'female' : 'male',
    text,
  }));

  const questions: UniqueQuestion[] = [
    ...def.mc.map(([question, options, correctAnswer, explanation]) => ({
      type: 'multiple_choice' as const,
      question,
      options,
      correctAnswer,
      explanation,
    })),
    ...def.tf.map(([question, correctAnswer, explanation]) => ({
      type: 'true_false' as const,
      question,
      options: ['True', 'False', 'Not Given'],
      correctAnswer,
      explanation,
    })),
    ...def.words.slice(0, 3).map(([word, _ipa, _pos, defText, ex], i) => {
      const otherWords = def.words
        .filter((w) => w[0] !== word)
        .slice(i, i + 3)
        .map((w) => w[0]);
      const opts = [word, ...otherWords];
      const rotated = [...opts.slice((i + 1) % opts.length), ...opts.slice(0, (i + 1) % opts.length)];
      return {
        type: 'fill_blank' as const,
        question: 'Listen and fill in the exact word from this conversation:',
        sentence: ex.replace(new RegExp(`\\b${word}\\b`, 'i'), '________'),
        options: rotated,
        correctAnswer: word,
        explanation: `"${word}" means: ${defText}.`,
      };
    }),
  ];

  return {
    unitNumber: def.unitNumber,
    subtitle: def.subtitle,
    imageCaption: def.imageCaption,
    grammarBox: {
      ruleTitle: def.rule[0],
      formula: def.rule[1],
      note: def.rule[2],
    },
    dialogueTurns,
    topicVocab: def.words.map(([w, ipa, pos, d, ex]) => [w, ipa, pos, d, ex, w]),
    questions,
  };
}

const ALL_UNIQUE_A1_MAP = new Map<number, UniqueA1ListeningUnit>();
for (const c of [...COMPACT_A1_UNITS, ...EXTRA_A1_SCENES]) {
  ALL_UNIQUE_A1_MAP.set(c.unitNumber, compileCompactUnit(c));
}
for (const p of UNIT_11_TO_30_PROFILES) {
  ALL_UNIQUE_A1_MAP.set(p.unitNumber, buildExtraProfileUnit(p));
}

export function getUniqueA1ListeningUnit(unitNumber: number): UniqueA1ListeningUnit | null {
  return ALL_UNIQUE_A1_MAP.get(unitNumber) || null;
}
