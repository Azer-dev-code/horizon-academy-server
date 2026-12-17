import type { CefrLevel, ReadingUnitSeed } from './reading-curriculum-data.js';

export interface ListeningUnitSeed extends ReadingUnitSeed {
  format: string;
  durationLabel: string;
}

// 180 Dedicated Listening Units: 30 Units per CEFR Level (A1 – C2)
// Duration scales authentically by level: A1 (2–2.5 min) → C2 (6.5–8 min)
export const LISTENING_UNITS_180: Record<CefrLevel, ListeningUnitSeed[]> = {
  A1: [
    { title: 'Checking In at the Language School', topic: 'First-day registration, classroom numbers, and schedules', imageQuery: 'Reception desk', format: 'Everyday Dialogue', durationLabel: '2:15 min' },
    { title: 'Ordering Breakfast at Sunny Café', topic: 'Hot drinks, pastries, prices, and polite requests', imageQuery: 'Coffeehouse', format: 'Café Conversation', durationLabel: '2:20 min' },
    { title: 'Buying a Weekly Bus Pass', topic: 'Bus routes, ticket zones, and departure times', imageQuery: 'Bus stop', format: 'Station Counter', durationLabel: '2:15 min' },
    { title: 'Calling a Friend About Weekend Plans', topic: 'Days of the week, parks, and meeting times', imageQuery: 'Telephone', format: 'Phone Call', durationLabel: '2:25 min' },
    { title: 'Shopping for Fresh Fruit at the Market', topic: 'Quantities, weights, colors, and simple bargains', imageQuery: 'Fruit stand', format: 'Market Dialogue', durationLabel: '2:20 min' },
    { title: 'Asking for Directions to the Library', topic: 'Left, right, traffic lights, and landmarks', imageQuery: 'Street sign', format: 'Street Conversation', durationLabel: '2:15 min' },
    { title: 'A Tour of Our New Apartment', topic: 'Rooms, furniture, windows, and neighborhood views', imageQuery: 'Living room', format: 'Home Audio Tour', durationLabel: '2:30 min' },
    { title: 'Booking a Table for Family Dinner', topic: 'Time, number of guests, and seating requests', imageQuery: 'Restaurant', format: 'Phone Reservation', durationLabel: '2:15 min' },
    { title: 'At the Neighborhood Pharmacy', topic: 'Simple health questions, vitamins, and advice', imageQuery: 'Pharmacy', format: 'Counter Dialogue', durationLabel: '2:20 min' },
    { title: 'Listening to the Morning Weather Forecast', topic: 'Temperature, sunshine, rain, and clothing tips', imageQuery: 'Weather', format: 'Radio Forecast', durationLabel: '2:25 min' },
    { title: 'Joining the Community Sports Club', topic: 'Swimming, football, opening hours, and fees', imageQuery: 'Swimming pool', format: 'Club Registration', durationLabel: '2:20 min' },
    { title: 'Talking About Favorite Hobbies', topic: 'Drawing, cycling, music, and free time', imageQuery: 'Painting', format: 'Friendly Interview', durationLabel: '2:30 min' },
    { title: 'Choosing a Gift at the Bookshop', topic: 'Storybooks, prices, wrapping, and recommendations', imageQuery: 'Bookstore', format: 'Shop Conversation', durationLabel: '2:20 min' },
    { title: 'At the Train Information Desk', topic: 'Platform numbers, departure times, and seat tickets', imageQuery: 'Train station', format: 'Travel Announcement', durationLabel: '2:15 min' },
    { title: 'Cooking Pasta with a Roommate', topic: 'Kitchen tools, boiling water, and simple steps', imageQuery: 'Pasta', format: 'Kitchen Dialogue', durationLabel: '2:25 min' },
    { title: 'Describing a Family Photograph', topic: 'Relatives, ages, jobs, and smiling memories', imageQuery: 'Family', format: 'Storytelling Audio', durationLabel: '2:30 min' },
    { title: 'Lost Umbrella at the Museum Desk', topic: 'Describing colors, size, and contact phone numbers', imageQuery: 'Umbrella', format: 'Lost & Found', durationLabel: '2:15 min' },
    { title: 'A Guided Walk in the Botanical Garden', topic: 'Flowers, trees, ponds, and seasonal blooms', imageQuery: 'Botanical garden', format: 'Audio Guide', durationLabel: '2:30 min' },
    { title: 'Comparing Two Winter Jackets', topic: 'Sizes, pockets, warm fabric, and store sales', imageQuery: 'Coat', format: 'Clothing Store', durationLabel: '2:20 min' },
    { title: 'School Announcement: Field Trip Friday', topic: 'Departure time, lunch boxes, and bus rules', imageQuery: 'School bus', format: 'School Broadcast', durationLabel: '2:15 min' },
    { title: 'Meeting a New Neighbor in the Hallway', topic: 'Introductions, hometowns, and local tips', imageQuery: 'Apartment', format: 'Friendly Chat', durationLabel: '2:20 min' },
    { title: 'Ordering Groceries by Phone', topic: 'Milk, bread, eggs, and home delivery time', imageQuery: 'Grocery store', format: 'Phone Order', durationLabel: '2:25 min' },
    { title: 'Inside the City Zoo Audio Map', topic: 'Feeding times, bird house, and picnic areas', imageQuery: 'Zoo', format: 'Park Audio Guide', durationLabel: '2:30 min' },
    { title: 'Talking About Daily Study Routines', topic: 'Waking up, reviewing words, and evening rest', imageQuery: 'Desk', format: 'Student Chat', durationLabel: '2:20 min' },
    { title: 'Buying Tickets at the Cinema', topic: 'Movie times, seat rows, and popcorn combos', imageQuery: 'Movie theater', format: 'Box Office', durationLabel: '2:15 min' },
    { title: 'Visiting the Post Office Counter', topic: 'Sending parcels, stamps, and airmail delivery', imageQuery: 'Post office', format: 'Service Counter', durationLabel: '2:20 min' },
    { title: 'Planning a Birthday Picnic', topic: 'Guest list, snacks, music, and park benches', imageQuery: 'Picnic', format: 'Group Planning', durationLabel: '2:25 min' },
    { title: 'At the Bicycle Repair Shop', topic: 'Flat tires, brakes, bells, and pickup times', imageQuery: 'Bicycle', format: 'Repair Shop', durationLabel: '2:20 min' },
    { title: 'Evening News for Beginners: Park Opening', topic: 'New playground, walking path, and weekend events', imageQuery: 'Park', format: 'Short News Clip', durationLabel: '2:25 min' },
    { title: 'End-of-Month Class Reflection', topic: 'Favorite lessons, new words, and next goals', imageQuery: 'Classroom', format: 'Class Audio', durationLabel: '2:30 min' },
  ],
  A2: [
    { title: 'Airport Check-In & Boarding Gate Update', topic: 'Luggage weight, seat changes, and boarding calls', imageQuery: 'Airport', format: 'Travel Audio', durationLabel: '3:00 min' },
    { title: 'Podcast: Five Simple Habits for Better Sleep', topic: 'Evening routines, screens, and morning energy', imageQuery: 'Alarm clock', format: 'Lifestyle Podcast', durationLabel: '3:15 min' },
    { title: 'Interview with a Local Street Musician', topic: 'Learning violin, favorite melodies, and crowds', imageQuery: 'Violin', format: 'Radio Interview', durationLabel: '3:10 min' },
    { title: 'Guided Audio Tour of the Historic Harbor', topic: 'Old lighthouses, fishing boats, and local trade', imageQuery: 'Harbor', format: 'Museum Audio Guide', durationLabel: '3:20 min' },
    { title: 'Planning a Three-Day Train Itinerary', topic: 'Comparing hotels, tickets, and sightseeing stops', imageQuery: 'Train', format: 'Travel Planning', durationLabel: '3:05 min' },
    { title: 'Cooking Show: Homemade Vegetable Soup', topic: 'Fresh ingredients, chopping steps, and seasoning', imageQuery: 'Soup', format: 'Cooking Broadcast', durationLabel: '3:15 min' },
    { title: 'Signing Up for a Weekend Volunteering Day', topic: 'Tree planting, tools provided, and lunch break', imageQuery: 'Tree planting', format: 'Community Briefing', durationLabel: '3:00 min' },
    { title: 'Reviewing a New Language Learning App', topic: 'Audio flashcards, daily streaks, and study tips', imageQuery: 'Smartphone', format: 'Tech Review', durationLabel: '3:10 min' },
    { title: 'A Visitor’s Guide to the Lantern Festival', topic: 'Parade routes, traditional snacks, and concerts', imageQuery: 'Lantern festival', format: 'Festival Radio', durationLabel: '3:25 min' },
    { title: 'Renting a Bicycle for a Coastal Ride', topic: 'Helmets, trail maps, safety rules, and return times', imageQuery: 'Cycling', format: 'Rental Briefing', durationLabel: '3:00 min' },
    { title: 'Customer Support Call: Delayed Parcel', topic: 'Tracking numbers, address check, and new delivery', imageQuery: 'Delivery', format: 'Service Call', durationLabel: '3:05 min' },
    { title: 'Radio Story: The Cat Who Lives in a Bookshop', topic: 'Readers, cozy corners, and neighborhood charm', imageQuery: 'Cat', format: 'Short Radio Story', durationLabel: '3:20 min' },
    { title: 'Comparing Two Summer Language Camps', topic: 'Activities, schedules, meals, and prices', imageQuery: 'Camping', format: 'Parent-Student Chat', durationLabel: '3:15 min' },
    { title: 'Orientation Talk at the Town Art Gallery', topic: 'Exhibition halls, sketching rules, and café hours', imageQuery: 'Art gallery', format: 'Gallery Briefing', durationLabel: '3:10 min' },
    { title: 'Talking About Smart Monthly Budgeting', topic: 'Saving for travel, tracking expenses, and goals', imageQuery: 'Piggy bank', format: 'Student Podcast', durationLabel: '3:20 min' },
    { title: 'Behind the Scenes at a Pottery Workshop', topic: 'Shaping clay, drying time, and painting glazes', imageQuery: 'Pottery', format: 'Artisan Interview', durationLabel: '3:15 min' },
    { title: 'Weather & Trail Advisory for Mountain Hikers', topic: 'Wind speeds, water bottles, and sunset times', imageQuery: 'Mountain', format: 'Park Broadcast', durationLabel: '3:05 min' },
    { title: 'A Tour of the Rooftop Community Garden', topic: 'Watering systems, herbs, and shared harvests', imageQuery: 'Roof garden', format: 'Field Recording', durationLabel: '3:15 min' },
    { title: 'Preparing for a School Science Presentation', topic: 'Slides, timing, clear voice, and Q&A practice', imageQuery: 'Science fair', format: 'Study Group', durationLabel: '3:10 min' },
    { title: 'Radio Report: Night Markets Around Asia', topic: 'Street food, music, crafts, and friendly vendors', imageQuery: 'Night market', format: 'Cultural Report', durationLabel: '3:25 min' },
    { title: 'At the Doctor’s Office: Seasonal Allergies', topic: 'Symptoms, pollen counts, and helpful remedies', imageQuery: 'Stethoscope', format: 'Clinic Dialogue', durationLabel: '3:00 min' },
    { title: 'Choosing a Laptop for University Study', topic: 'Battery life, weight, warranty, and budget', imageQuery: 'Laptop', format: 'Store Consultation', durationLabel: '3:15 min' },
    { title: 'Podcast: How to Make Friends in a New City', topic: 'Clubs, volunteering, and starting conversations', imageQuery: 'Coffeehouse', format: 'Advice Podcast', durationLabel: '3:20 min' },
    { title: 'Ferry Captain’s Welcome Announcement', topic: 'Crossing duration, deck safety, and island sights', imageQuery: 'Ferry', format: 'Harbor Broadcast', durationLabel: '3:00 min' },
    { title: 'Training Tips for Your First 5K Run', topic: 'Warm-up stretches, hydration, and steady pacing', imageQuery: 'Running', format: 'Coach Audio', durationLabel: '3:15 min' },
    { title: 'Interview with a Town Librarian', topic: 'Favorite genres, reading clubs, and audio books', imageQuery: 'Library', format: 'Local Radio', durationLabel: '3:20 min' },
    { title: 'Planning a Cultural Food Night at School', topic: 'Dishes, recipes, labels, and music playlists', imageQuery: 'Cooking', format: 'Committee Chat', durationLabel: '3:10 min' },
    { title: 'Photography Tips for Golden Hour Walks', topic: 'Framing, natural light, and patient observation', imageQuery: 'Camera', format: 'Mini Workshop', durationLabel: '3:15 min' },
    { title: 'Returning a Faulty Headphones Set', topic: 'Receipt, exchange policy, and testing sound', imageQuery: 'Headphones', format: 'Customer Service', durationLabel: '3:00 min' },
    { title: 'A Year of English Progress: Student Stories', topic: 'Listening daily, confidence, and memorable moments', imageQuery: 'Students', format: 'Roundtable Audio', durationLabel: '3:25 min' },
  ],
  B1: [
    { title: 'Podcast: Protecting Deep Focus in a Noisy World', topic: 'Notification overload, study blocks, and memory', imageQuery: 'Library', format: 'Educational Podcast', durationLabel: '4:00 min' },
    { title: 'Documentary Clip: Inside Vertical Forest Cities', topic: 'Urban trees, cooling architecture, and wildlife', imageQuery: 'Vertical forest', format: 'Audio Documentary', durationLabel: '4:15 min' },
    { title: 'Radio Panel: Why Stories Build Human Empathy', topic: 'Fiction, cinema, and seeing through other eyes', imageQuery: 'Books', format: 'Radio Discussion', durationLabel: '4:20 min' },
    { title: 'Interview: How Music Shapes Memory & Mood', topic: 'Tempo, background study playlists, and recall', imageQuery: 'Music', format: 'Science Interview', durationLabel: '4:10 min' },
    { title: 'Field Report: Restoring Coral Reefs Together', topic: 'Marine biologists, coral nurseries, and hope', imageQuery: 'Coral reef', format: 'Field Report', durationLabel: '4:25 min' },
    { title: 'Team Meeting: Launching a Global Student Project', topic: 'Roles, deadlines, time zones, and milestones', imageQuery: 'Teamwork', format: 'Workplace Audio', durationLabel: '4:05 min' },
    { title: 'Architect Talk: Cooling Homes with Passive Design', topic: 'Courtyards, shade, airflow, and solar roofs', imageQuery: 'Solar panel', format: 'TED-Style Talk', durationLabel: '4:20 min' },
    { title: 'Neuroscience Brief: How Sleep Locks In Vocabulary', topic: 'REM cycles, spaced review, and exam recall', imageQuery: 'Brain', format: 'Science Podcast', durationLabel: '4:15 min' },
    { title: 'Museum Audio: How Ancient Maps Changed History', topic: 'Navigators, trade winds, and cartography', imageQuery: 'Map', format: 'History Podcast', durationLabel: '4:25 min' },
    { title: 'Feature Story: Rooftop Beekeepers in London & Tokyo', topic: 'Pollinators, urban flowers, and sustainable honey', imageQuery: 'Honey bee', format: 'Radio Feature', durationLabel: '4:10 min' },
    { title: 'Film Critic Review: World Cinema & Subtitles', topic: 'Learning natural rhythm through international films', imageQuery: 'Cinema', format: 'Culture Podcast', durationLabel: '4:15 min' },
    { title: 'Travel Debate: How to Practice Ethical Tourism', topic: 'Supporting locals, reducing waste, and respect', imageQuery: 'Ecotourism', format: 'Two-Speaker Debate', durationLabel: '4:20 min' },
    { title: 'Chef Interview: Running a Zero-Waste Kitchen', topic: 'Creative menus, composting, and local farms', imageQuery: 'Compost', format: 'Culinary Interview', durationLabel: '4:10 min' },
    { title: 'Linguist Q&A: Everyday Benefits of Bilingualism', topic: 'Switching languages, focus, and cultural fluency', imageQuery: 'Globe', format: 'Expert Q&A', durationLabel: '4:25 min' },
    { title: 'Book Club Episode: The Return of Slow Reading', topic: 'Paper books, deep comprehension, and calm', imageQuery: 'Reading', format: 'Book Club Audio', durationLabel: '4:15 min' },
    { title: 'City Planner Talk: Electric Trams & Walkable Streets', topic: 'Cleaner air, safer cycling, and lively plazas', imageQuery: 'Tram', format: 'Urbanism Podcast', durationLabel: '4:20 min' },
    { title: 'Public Radio: Modern Libraries as Innovation Hubs', topic: '3D printers, language clubs, and free access', imageQuery: 'Public library', format: 'Radio Feature', durationLabel: '4:10 min' },
    { title: 'Coaching Session: Overcoming Public Speaking Nerves', topic: 'Pacing, breathing, eye contact, and openings', imageQuery: 'Microphone', format: 'Coaching Audio', durationLabel: '4:15 min' },
    { title: 'Career Podcast: Finding a Great Mentor Early', topic: 'Asking thoughtful questions and growing skills', imageQuery: 'University', format: 'Career Talk', durationLabel: '4:20 min' },
    { title: 'Behind the Mic: How Great Podcasts Tell Stories', topic: 'Sound design, pacing, and honest interviews', imageQuery: 'Headphones', format: 'Media Podcast', durationLabel: '4:15 min' },
    { title: 'Tech Report: Vertical Farms Inside Old Warehouses', topic: 'LED lighting, water savings, and fresh greens', imageQuery: 'Vertical farming', format: 'Tech Broadcast', durationLabel: '4:25 min' },
    { title: 'Nature Audio: Why Wetlands Protect Coastal Cities', topic: 'Flood absorption, birds, and natural filtration', imageQuery: 'Wetland', format: 'Nature Report', durationLabel: '4:20 min' },
    { title: 'Newsroom Tour: How Reporters Fact-Check Stories', topic: 'Multiple sources, verification, and corrections', imageQuery: 'Newspaper', format: 'Journalism Audio', durationLabel: '4:15 min' },
    { title: 'Lifestyle Talk: Minimalism & Digital Decluttering', topic: 'Clearing workspaces, focus, and calm routines', imageQuery: 'Interior design', format: 'Wellness Podcast', durationLabel: '4:10 min' },
    { title: 'Innovation Story: When Limits Spark Creativity', topic: 'Resourceful engineering and clever prototypes', imageQuery: 'Light bulb', format: 'Design Talk', durationLabel: '4:20 min' },
    { title: 'Habit Lab: How 15 Minutes Daily Builds Mastery', topic: 'Tracking streaks, identity, and breakthroughs', imageQuery: 'Clock', format: 'Self-Study Podcast', durationLabel: '4:15 min' },
    { title: 'Global Artisans: Traditional Crafts Meet E-Commerce', topic: 'Weavers, fair pay, and preserving heritage', imageQuery: 'Weaving', format: 'Business Feature', durationLabel: '4:20 min' },
    { title: 'Student Panel: Healthy Screen Habits During Exams', topic: 'Pomodoro timers, walks, and evening wind-down', imageQuery: 'Smartphone', format: 'Panel Discussion', durationLabel: '4:10 min' },
    { title: 'History Series: Ideas That Traveled the Silk Road', topic: 'Paper, astronomy, music, and shared science', imageQuery: 'Silk Road', format: 'History Episode', durationLabel: '4:30 min' },
    { title: 'Closing Keynote: Staying Curious for a Lifetime', topic: 'Asking better questions and lifelong academies', imageQuery: 'Telescope', format: 'Keynote Audio', durationLabel: '4:25 min' },
  ],
  B2: [
    { title: 'University Lecture: AI Tools & Human Creativity', topic: 'Augmentation vs. automation, discernment, and ethics', imageQuery: 'University', format: 'University Lecture', durationLabel: '5:15 min' },
    { title: 'Media Analysis: The Economics of Human Attention', topic: 'Algorithms, engagement traps, and media literacy', imageQuery: 'Newspaper', format: 'Analytical Podcast', durationLabel: '5:20 min' },
    { title: 'Energy Briefing: Balancing Renewable Power Grids', topic: 'Intermittency, battery storage, and policy choices', imageQuery: 'Wind turbine', format: 'Policy Briefing', durationLabel: '5:30 min' },
    { title: 'Debate Club: Structuring Persuasive Arguments', topic: 'Evidence, counterarguments, and logical flow', imageQuery: 'Debate', format: 'Academic Debate', durationLabel: '5:10 min' },
    { title: 'Executive Interview: Calm Leadership Under Pressure', topic: 'Risk assessment, transparent teams, and resilience', imageQuery: 'Bridge', format: 'Leadership Podcast', durationLabel: '5:25 min' },
    { title: 'Education Summit: Redesigning Digital Academies', topic: 'Active recall, mentorship, and learner autonomy', imageQuery: 'Lecture hall', format: 'Conference Talk', durationLabel: '5:20 min' },
    { title: 'Urban Climate Report: Cooling Megacity Heat Islands', topic: 'Reflective surfaces, green corridors, and equity', imageQuery: 'Urban park', format: 'Investigative Audio', durationLabel: '5:30 min' },
    { title: 'Behavioral Economics: Why We Procrastinate', topic: 'Present bias, smart incentives, and commitment', imageQuery: 'Chess', format: 'Economics Lecture', durationLabel: '5:15 min' },
    { title: 'Tech Ethics Panel: Data Privacy & Informed Consent', topic: 'Digital footprints, regulation, and user trust', imageQuery: 'Padlock', format: 'Expert Panel', durationLabel: '5:25 min' },
    { title: 'Global Trade Brief: Building Resilient Supply Chains', topic: 'Just-in-time risks, local buffers, and logistics', imageQuery: 'Container ship', format: 'Business Briefing', durationLabel: '5:20 min' },
    { title: 'Filmmaker Q&A: Ethics of Documentary Storytelling', topic: 'Framing, objectivity, and responsibility to subjects', imageQuery: 'Film camera', format: 'Festival Q&A', durationLabel: '5:15 min' },
    { title: 'Psychology Seminar: Long-Term Emotional Resilience', topic: 'Reframing setbacks, support networks, and balance', imageQuery: 'Oak tree', format: 'Seminar Recording', durationLabel: '5:20 min' },
    { title: 'Workplace Roundtable: Hybrid Work & City Centers', topic: 'Autonomy, mentorship gaps, and office redesign', imageQuery: 'Office', format: 'Roundtable Audio', durationLabel: '5:25 min' },
    { title: 'Design Lecture: Transitioning to a Circular Economy', topic: 'Modular repair, materials recovery, and incentives', imageQuery: 'Recycling', format: 'Design Lecture', durationLabel: '5:30 min' },
    { title: 'Transport Debate: High-Speed Rail vs. Regional Flights', topic: 'Infrastructure costs, emissions, and door-to-door time', imageQuery: 'High-speed rail', format: 'Policy Debate', durationLabel: '5:20 min' },
    { title: 'AI Fairness Brief: Auditing Algorithmic Bias', topic: 'Training datasets, accountability, and human review', imageQuery: 'Computer', format: 'Tech Briefing', durationLabel: '5:25 min' },
    { title: 'Diplomacy Workshop: Cross-Cultural Negotiation', topic: 'High-context vs. low-context styles and nuance', imageQuery: 'Handshake', format: 'Workshop Audio', durationLabel: '5:15 min' },
    { title: 'Science Radio: Explaining Research Without Jargon', topic: 'Metaphors, accuracy, and earning public trust', imageQuery: 'Microscope', format: 'Science Broadcast', durationLabel: '5:20 min' },
    { title: 'Global Policy Podcast: Treaties Against Ocean Plastic', topic: 'Producer responsibility, cleanup tech, and law', imageQuery: 'Ocean', format: 'Policy Podcast', durationLabel: '5:30 min' },
    { title: 'Open Knowledge Talk: How Collaborative Archives Thrive', topic: 'Peer editing, citations, and universal access', imageQuery: 'Library', format: 'Keynote Lecture', durationLabel: '5:15 min' },
    { title: 'Architecture & Health: Designing Restorative Spaces', topic: 'Daylight, acoustics, and social connection', imageQuery: 'Architecture', format: 'Design Podcast', durationLabel: '5:20 min' },
    { title: 'Health Science Check: Reading Nutrition Headlines', topic: 'Sample sizes, correlation, and clinical evidence', imageQuery: 'Vegetables', format: 'Science Check', durationLabel: '5:25 min' },
    { title: 'Civic Media Panel: Sustaining Local Journalism', topic: 'Reader models, accountability, and community trust', imageQuery: 'Printing press', format: 'Media Panel', durationLabel: '5:20 min' },
    { title: 'Future of Careers: Lifelong Upskilling & Portfolios', topic: 'Adaptability, micro-credentials, and deep skills', imageQuery: 'Graduation', format: 'Career Summit', durationLabel: '5:15 min' },
    { title: 'Space Economics: Satellites Monitoring Our Climate', topic: 'Earth observation, launch costs, and agriculture', imageQuery: 'Satellite', format: 'Science Briefing', durationLabel: '5:30 min' },
    { title: 'Ecology Feature: Wildlife Bridges Over Highways', topic: 'Habitat corridors, migration, and biodiversity', imageQuery: 'Wildlife crossing', format: 'Nature Documentary', durationLabel: '5:15 min' },
    { title: 'Learning Science: Reducing Cognitive Load in Study', topic: 'Chunking, visual cues, and active retrieval', imageQuery: 'Blueprint', format: 'Academic Talk', durationLabel: '5:20 min' },
    { title: 'Engineering Brief: Clean Desalination & Water Security', topic: 'Membranes, solar brine management, and policy', imageQuery: 'Aqueduct', format: 'Engineering Audio', durationLabel: '5:25 min' },
    { title: 'Rhetoric Workshop: Mastering Counterarguments', topic: 'Concession, rebuttal, and persuasive credibility', imageQuery: 'Courthouse', format: 'Rhetoric Class', durationLabel: '5:15 min' },
    { title: 'Capstone Discussion: Independent Judgment Online', topic: 'Synthesizing diverse sources with calm rigor', imageQuery: 'Compass', format: 'Capstone Panel', durationLabel: '5:30 min' },
  ],
  C1: [
    { title: 'Graduate Lecture: Cognitive Biases & Rational Inquiry', topic: 'Heuristics, framing, and corroborating evidence', imageQuery: 'Observatory', format: 'Graduate Lecture', durationLabel: '6:15 min' },
    { title: 'Neuroscience Symposium: Inside the Bilingual Brain', topic: 'Executive control, neuroplasticity, and aging', imageQuery: 'Neuron', format: 'Symposium Audio', durationLabel: '6:25 min' },
    { title: 'Architectural Debate: Heritage vs. Urban Density', topic: 'Vernacular continuity, glass towers, and identity', imageQuery: 'Architecture', format: 'Expert Debate', durationLabel: '6:20 min' },
    { title: 'Geopolitics Briefing: Critical Minerals & Clean Tech', topic: 'Interdependence, refining capacity, and diplomacy', imageQuery: 'Globe', format: 'Geopolitics Audio', durationLabel: '6:30 min' },
    { title: 'Bioethics Colloquium: Governance of Gene Editing', topic: 'Therapeutic promise, consent, and global norms', imageQuery: 'DNA', format: 'Colloquium Talk', durationLabel: '6:20 min' },
    { title: 'Literary Seminar: Discerning Irony & Subtext', topic: 'Unspoken premises, tone shifts, and satire', imageQuery: 'Typewriter', format: 'Seminar Audio', durationLabel: '6:15 min' },
    { title: 'Cognitive Lab: Longitudinal Evidence on Spaced Recall', topic: 'Forgetting curves, testing effect, and mastery', imageQuery: 'Laboratory', format: 'Research Talk', durationLabel: '6:25 min' },
    { title: 'Investigative Radio: Epistemology of Fact-Checking', topic: 'Primary archives, corroboration, and conjecture', imageQuery: 'Archive', format: 'Investigative Show', durationLabel: '6:30 min' },
    { title: 'Sociolinguistics Talk: How Megacities Reshape Accents', topic: 'Dialect leveling, migration, and identity markers', imageQuery: 'Cityscape', format: 'Academic Lecture', durationLabel: '6:20 min' },
    { title: 'Climate Finance Forum: Equitable Energy Transitions', topic: 'Sovereign risk, adaptation funds, and incentives', imageQuery: 'Solar energy', format: 'Economic Forum', durationLabel: '6:30 min' },
    { title: 'Political Science Panel: Institutional Trust Online', topic: 'Transparency, verification, and civic legitimacy', imageQuery: 'Parliament', format: 'Academic Panel', durationLabel: '6:25 min' },
    { title: 'Philosophy Lecture: Moral Agency in Autonomous Tech', topic: 'Accountability gaps, human-in-the-loop, and law', imageQuery: 'Robot', format: 'Philosophy Talk', durationLabel: '6:20 min' },
    { title: 'Comparative Literature: Recurring Myths Across Worlds', topic: 'Narrative archetypes, oral epics, and translation', imageQuery: 'Classical library', format: 'Literature Lecture', durationLabel: '6:30 min' },
    { title: 'Demographics Briefing: Designing Age-Friendly Cities', topic: 'Longevity, transit, and intergenerational design', imageQuery: 'Metropolis', format: 'Policy Lecture', durationLabel: '6:15 min' },
    { title: 'Maritime Law Seminar: Governing the High Seas', topic: 'Biodiversity treaties, deep-sea stewardship, and law', imageQuery: 'Lighthouse', format: 'Law Seminar', durationLabel: '6:25 min' },
    { title: 'Quantitative Reasoning: Spotting Misleading Statistics', topic: 'Base-rate neglect, confounders, and visual bias', imageQuery: 'Chart', format: 'Analytical Talk', durationLabel: '6:20 min' },
    { title: 'Aesthetics Dialogue: Restraint in Minimalist Spaces', topic: 'Proportion, natural shadow, and acoustic calm', imageQuery: 'Modern architecture', format: 'Curator Dialogue', durationLabel: '6:15 min' },
    { title: 'Evolutionary Biology: Cooperation Across Ecosystems', topic: 'Symbiosis, resilience, and shared adaptation', imageQuery: 'Forest', format: 'Science Lecture', durationLabel: '6:25 min' },
    { title: 'Global Health Panel: Early Disease Surveillance', topic: 'Data sharing, equity, and rapid coordination', imageQuery: 'Hospital', format: 'Health Symposium', durationLabel: '6:30 min' },
    { title: 'Historian’s Craft: Reading Between Archival Lines', topic: 'Primary sources, omissions, and context', imageQuery: 'Manuscript', format: 'History Lecture', durationLabel: '6:20 min' },
    { title: 'Energy Engineering: Long-Duration Grid Storage', topic: 'Thermal, hydro, and solid-state breakthroughs', imageQuery: 'Power station', format: 'Tech Lecture', durationLabel: '6:25 min' },
    { title: 'Diplomatic Studies: Strategic Ambiguity in Treaties', topic: 'Face-saving language, de-escalation, and protocol', imageQuery: 'United Nations', format: 'Diplomacy Seminar', durationLabel: '6:30 min' },
    { title: 'AI Governance Roundtable: Global Safety Benchmarks', topic: 'Evaluation standards, openness, and oversight', imageQuery: 'Server room', format: 'Policy Roundtable', durationLabel: '6:25 min' },
    { title: 'Education Equity Talk: Scaling High-Touch Mentorship', topic: 'Bridging disparities with open digital academies', imageQuery: 'University', format: 'Keynote Address', durationLabel: '6:15 min' },
    { title: 'Acoustic Ecology: Urban Soundscapes & Wellbeing', topic: 'Noise reduction, bird song, and civic design', imageQuery: 'Amphitheatre', format: 'Field Lecture', durationLabel: '6:20 min' },
    { title: 'Translation Symposium: Capturing Idiom & Cadence', topic: 'Fidelity vs. fluency in literary translation', imageQuery: 'Dictionary', format: 'Translator Panel', durationLabel: '6:25 min' },
    { title: 'Public Policy Seminar: Ethics of Behavioral Nudges', topic: 'Choice architecture, autonomy, and transparency', imageQuery: 'Scales', format: 'Policy Seminar', durationLabel: '6:20 min' },
    { title: 'Museum Forum: Cultural Diplomacy & Shared Heritage', topic: 'Digital repatriation, loans, and dialogue', imageQuery: 'Museum', format: 'Cultural Forum', durationLabel: '6:25 min' },
    { title: 'Philosophy of Science: Replication & Peer Review', topic: 'Open data, self-correction, and empirical rigor', imageQuery: 'Telescope', format: 'Science Seminar', durationLabel: '6:30 min' },
    { title: 'C1 Capstone Address: Tempering Certainty with Evidence', topic: 'Intellectual humility and lucid synthesis', imageQuery: 'Prism', format: 'Capstone Lecture', durationLabel: '6:30 min' },
  ],
  C2: [
    { title: 'Mastery Lecture: Epistemology in an Era of Synthesis', topic: 'Verisimilitude, slow exegesis, and epistemic humility', imageQuery: 'Ancient library', format: 'Mastery Lecture', durationLabel: '7:15 min' },
    { title: 'Aesthetics Symposium: How Artistic Canons Evolve', topic: 'Cultural memory, hegemony, and reassessment', imageQuery: 'Art museum', format: 'Keynote Symposium', durationLabel: '7:20 min' },
    { title: 'Cognitive Linguistics: Metaphor & Conceptual Framing', topic: 'How idiom and metaphor sculpt human reasoning', imageQuery: 'Manuscript', format: 'Doctoral Seminar', durationLabel: '7:30 min' },
    { title: 'Economic Philosophy: The Paradox of Abundance', topic: 'Productivity surges, institutional lag, and meaning', imageQuery: 'Metropolis', format: 'Policy Keynote', durationLabel: '7:25 min' },
    { title: 'Constitutional Theory: Legitimacy & Civic Dialectic', topic: 'Checks, deliberation, and enduring public trust', imageQuery: 'Parthenon', format: 'Law Lecture', durationLabel: '7:30 min' },
    { title: 'Historical Linguistics: Diachronic Shifts in Meaning', topic: 'Semantic drift, register, and cultural trace', imageQuery: 'Hourglass', format: 'Scholarly Talk', durationLabel: '7:15 min' },
    { title: 'History of Science: Rhetoric of Paradigm Shifts', topic: 'Persuasion, anomaly, and conceptual revolutions', imageQuery: 'Observatory', format: 'Academic Colloquium', durationLabel: '7:25 min' },
    { title: 'Urban Theory: Historic Cities as Layered Palimpsests', topic: 'Architectural erasure, memory, and continuity', imageQuery: 'Ruins', format: 'Curatorial Lecture', durationLabel: '7:20 min' },
    { title: 'Bioethics Debate: Precautionary Principles in Biotech', topic: 'Enhancement boundaries, dignity, and equity', imageQuery: 'Microscope', format: 'Oxford-Style Debate', durationLabel: '7:30 min' },
    { title: 'Historiography Seminar: Interrogating Archival Lacunae', topic: 'Silenced voices, counter-narratives, and method', imageQuery: 'Scroll', format: 'Research Seminar', durationLabel: '7:25 min' },
    { title: 'Literary Criticism: Unreliable Narrators & Irony', topic: 'Interpretive distance and structural subtext', imageQuery: 'Theater', format: 'Critical Lecture', durationLabel: '7:20 min' },
    { title: 'Philosophy of Mind: Consciousness & Reductionism', topic: 'Subjective experience, computation, and limits', imageQuery: 'Brain', format: 'Philosophy Colloquium', durationLabel: '7:35 min' },
    { title: 'Jurisprudence Lecture: Precedent Amid Moral Change', topic: 'Legal stability, interpretation, and justice', imageQuery: 'Courthouse', format: 'Law Keynote', durationLabel: '7:25 min' },
    { title: 'Comparative Poetics: Musicality Across Civilizations', topic: 'Meter, imagery, and mellifluous cadence', imageQuery: 'Calligraphy', format: 'Literature Symposium', durationLabel: '7:30 min' },
    { title: 'Global Economics: Governance of Shared Public Goods', topic: 'Collective action, open knowledge, and climate', imageQuery: 'Globe', format: 'Economic Address', durationLabel: '7:20 min' },
    { title: 'Phenomenology of Deep Reading in a Skimming Age', topic: 'Interiority, embodied attention, and slow craft', imageQuery: 'Reading room', format: 'Essay Broadcast', durationLabel: '7:15 min' },
    { title: 'Archival Studies: Reconstructing Fragmented Records', topic: 'Reading against the grain with circumspect rigor', imageQuery: 'Archive', format: 'Scholarly Panel', durationLabel: '7:25 min' },
    { title: 'Civic Rhetoric: Magnanimous Dialectic in Debate', topic: 'Charitable interpretation and reasoned synthesis', imageQuery: 'Amphitheatre', format: 'Rhetoric Keynote', durationLabel: '7:20 min' },
    { title: 'Translation Philosophy: Fidelity, Loss & Resonance', topic: 'Untranslatability and creative equivalence', imageQuery: 'Rosetta Stone', format: 'Translator Colloquium', durationLabel: '7:30 min' },
    { title: 'Epistemics of Metrics: The Limits of Quantification', topic: 'Goodhart’s Law and unmeasurable human craft', imageQuery: 'Abacus', format: 'Interdisciplinary Talk', durationLabel: '7:25 min' },
    { title: 'Political Philosophy: Cosmopolitanism & Local Roots', topic: 'Reconciling universal ethics with belonging', imageQuery: 'Bridge', format: 'Public Lecture', durationLabel: '7:20 min' },
    { title: 'Media Theory: The Political Ecology of Attention', topic: 'Cognitive sovereignty in hyper-mediated eras', imageQuery: 'Labyrinth', format: 'Media Symposium', durationLabel: '7:30 min' },
    { title: 'Hermeneutics: Authorial Intent vs. Reader Reception', topic: 'Historical horizons and living interpretation', imageQuery: 'Fresco', format: 'Humanities Lecture', durationLabel: '7:25 min' },
    { title: 'Institutional Design: Oversight of Algorithmic Power', topic: 'Opacity, due process, and democratic remedies', imageQuery: 'Columns', format: 'Policy Colloquium', durationLabel: '7:30 min' },
    { title: 'Sociology of Knowledge: Consensus & Scientific Norms', topic: 'Incentive structures, skepticism, and truth', imageQuery: 'Laboratory', format: 'Academic Roundtable', durationLabel: '7:20 min' },
    { title: 'Classical Rhetoric Reborn in Contemporary Discourse', topic: 'Ethos, pathos, logos, and persuasive cadence', imageQuery: 'Sculpture', format: 'Rhetoric Lecture', durationLabel: '7:15 min' },
    { title: 'Cultural Memory: Public Monuments & Contested Past', topic: 'Curating history with nuance and dialogue', imageQuery: 'Monument', format: 'Public Forum', durationLabel: '7:25 min' },
    { title: 'Higher Education Futures: The University of 2050', topic: 'Interdisciplinary inquiry, mentorship, and craft', imageQuery: 'University', format: 'Visionary Keynote', durationLabel: '7:30 min' },
    { title: 'Systems Thinking: Paradoxes of Rapid Progress', topic: 'Unintended feedback loops and circumspect design', imageQuery: 'Clockwork', format: 'Systems Lecture', durationLabel: '7:25 min' },
    { title: 'C2 Mastery Capstone: Distilling Complexity with Clarity', topic: 'Pellucid synthesis, elegance, and lifelong mastery', imageQuery: 'Aurora', format: 'Capstone Symposium', durationLabel: '7:45 min' },
  ],
};

// Build authentic, long-form multi-part listening audio scripts scaled to CEFR duration:
// A1: ~2.2 min (4 parts), A2: ~3.2 min (4 parts), B1: ~4.2 min (5 parts),
// B2: ~5.2 min (5 parts), C1: ~6.2 min (6 parts), C2: ~7.3 min (6 parts)
export function buildCuratedListeningScript(
  level: CefrLevel,
  unitTitle: string,
  topic: string,
  format: string,
  vocabWords: string[],
): {
  subtitle: string;
  imageCaption: string;
  paragraphs: string[];
  durationLabel: string;
  grammarBox: { ruleTitle: string; formula: string; note: string };
} {
  const w = (i: number) => vocabWords[i % vocabWords.length] || 'practice';
  const durationMap: Record<CefrLevel, string> = {
    A1: '2:20 min',
    A2: '3:15 min',
    B1: '4:15 min',
    B2: '5:20 min',
    C1: '6:25 min',
    C2: '7:30 min',
  };

  if (level === 'A1') {
    return {
      subtitle: `${format} · Focus: ${topic}. Listen carefully for times, names, places, and everyday requests.`,
      imageCaption: `Listening Scene — ${unitTitle} (${format}).`,
      durationLabel: durationMap.A1,
      paragraphs: [
        `Part 1 — Welcome and Opening Scene. Good morning, everyone, and welcome to today’s listening track on "${unitTitle}". Listen closely to the speakers as they talk about ${topic}. Host: Hello! Welcome to our neighborhood center. My name is Maya, and I am happy to help you today. Visitor: Good morning, Maya. Thank you for the friendly welcome. This is my first morning here, and I want to learn about the daily routine and the local schedule.`,
        `Part 2 — Key Details and Times. Maya: Of course! Our doors open at eight o’clock every morning, and the quiet study room stays open until six in the evening. Right across the street on the sunny corner, there is a small bakery that sells fresh bread and warm tea. Many classmates stop there at half past eight before the first lesson begins. Visitor: That sounds wonderful! Do I need a special ticket or card to enter the reading room?`,
        `Part 3 — Practical Advice and Directions. Maya: Yes, please bring a small notebook and your student card. If you walk along the wide sidewalk past the stone bridge and the little river park, you will reach the main bus station in only five minutes. The green bus number twelve stops right beside the wooden bench every fifteen minutes, so getting around the neighborhood is very easy and peaceful.`,
        `Part 4 — Friendly Closing and Summary. Visitor: Thank you so much, Maya. You have been very helpful today. I will check the schedule, pick up a fresh snack at the corner market, and come back before nine o’clock for my first class. Maya: You are very welcome! Have a sunny and peaceful day, and remember to listen carefully and smile whenever you meet a new classmate.`,
      ],
      grammarBox: {
        ruleTitle: 'Listening for Everyday Times, Places & Polite Requests',
        formula: 'at + time (at 8:00) | across from / beside / past + place | Could you / Do I need…?',
        note: 'In A1 listening tracks, pay special attention to numbers, clock times, and direction words like "corner", "bridge", and "beside".',
      },
    };
  }

  if (level === 'A2') {
    return {
      subtitle: `${format} · Focus: ${topic}. Listen for sequence of events, recommendations, and practical details.`,
      imageCaption: `Audio Feature — ${unitTitle} (${format}).`,
      durationLabel: durationMap.A2,
      paragraphs: [
        `Part 1 — Introduction and Setting. Welcome back to Horizon Radio. In today’s episode, "${unitTitle}", our reporter Daniel takes us on a lively audio journey exploring ${topic}. Daniel: Good afternoon, listeners! Right now I am standing near the busy harbor where fishing boats are gently rocking in the morning breeze. Earlier today, I spoke with several local residents and travelers who shared memorable stories about why this community feels so welcoming to every visitor.`,
        `Part 2 — First Interview and Recommendations. Daniel: I first met Nadia, a hotel manager who has worked near the main square for seven years. She told me that the best way to explore the area is on foot or by bicycle before noon, when the streets are calm and bright. She strongly recommended stopping at the small market behind the old gallery, where artisans sell handmade souvenirs, fresh herbs, and warm pastries made from traditional family recipes.`,
        `Part 3 — Practical Tips, Budget & Daily Habits. Daniel: Next, I asked a group of student volunteers how they keep a healthy balance between travel, study, and a sensible monthly budget. One student, Tariq, explained that he plans his journey a week early, compares train tickets online, and always carries a reusable water bottle and a small notebook. Every evening, he writes down five new English words he heard from musicians, shopkeepers, or fellow passengers.`,
        `Part 4 — Evening Atmosphere and Takeaway. Daniel: As the afternoon sun begins to set, colorful paper lanterns light up the harbor walkway and a street musician starts playing a gentle violin melody. Whether you are visiting a festival, joining a cooking workshop, or simply chatting with curious neighbors, staying open and grateful turns an ordinary weekend into a truly memorable adventure. Stay tuned now for your listening comprehension exercises.`,
      ],
      grammarBox: {
        ruleTitle: 'Listening for Past Experiences & Practical Recommendations',
        formula: 'recommended + -ing / told me that + past clause / the best way to… is…',
        note: 'Notice how speakers signal important details using phrases like "She strongly recommended…" and "One student explained that…".',
      },
    };
  }

  if (level === 'B1') {
    return {
      subtitle: `${format} · Focus: ${topic}. Listen for main arguments, supporting examples, and cause-and-effect links.`,
      imageCaption: `Listening Documentary — ${unitTitle} (${format}).`,
      durationLabel: durationMap.B1,
      paragraphs: [
        `Part 1 — Opening Hook and Context. Welcome to the Horizon Intermediate Podcast. Today’s feature, "${unitTitle}", investigates ${topic}. Host Claire: Think back to the last time you tried to focus on an important task for thirty uninterrupted minutes. Chances are, a glowing phone notification, a loud street sound, or a quick urge to check messages pulled your concentration away. Across cities around the world, researchers and everyday learners are asking how small shifts in our environment can protect deep thinking.`,
        `Part 2 — Research Findings and Real-World Evidence. Claire: To find out, I visited Dr. Samuel Chen at the University Learning Lab. He explained that human memory does not work like a simple hard drive. When learners are constantly interrupted by brief distractions, the brain needs several minutes to rebuild its mental rhythm. By contrast, people who silence their devices and engage with a meaningful narrative or audio documentary retain nearly twice as many new expressions and details.`,
        `Part 3 — Practical Case Study and Teamwork. Claire: We see the exact same pattern in sustainable city design and global teamwork. During a recent roundtable, urban architect Elena Morales described how engineers, gardeners, and transport planners collaborate to transform noisy avenues into greener, calmer neighborhoods. Rather than relying on a single dramatic invention, they combine electric trams, rooftop solar panels, and shaded public libraries so residents feel healthier and more resilient every day.`,
        `Part 4 — Everyday Strategies for Listeners. Claire: So what practical strategy can students apply right away? First, preview key vocabulary such as "${w(0)}", "${w(1)}", and "${w(2)}" before pressing play. Second, listen once for the big picture without stopping for every unfamiliar phrase, and then listen a second time to catch specific facts, numbers, and examples. Third, repeat key sentences aloud to absorb natural English intonation and pacing.`,
        `Part 5 — Reflective Conclusion. Claire: Ultimately, lasting breakthroughs in both language fluency and personal focus rarely come from one exhausting cramming session. They grow steadily from consistent daily curiosity—protecting a quiet twenty-minute window, listening attentively, and connecting each new idea to real life. Take a moment now to review your notes and complete the ten listening comprehension tasks.`,
      ],
      grammarBox: {
        ruleTitle: 'Signposting in Intermediate Talks & Podcasts',
        formula: 'By contrast,… / Rather than + -ing,… / First,… Second,… Ultimately,…',
        note: 'Experienced listeners track signpost phrases to anticipate contrasts, numbered lists, and final conclusions.',
      },
    };
  }

  if (level === 'B2') {
    return {
      subtitle: `${format} · Focus: ${topic}. Track speaker stance, counterarguments, subtle nuance, and supporting data.`,
      imageCaption: `B2 Academic & Media Audio — ${unitTitle} (${format}).`,
      durationLabel: durationMap.B2,
      paragraphs: [
        `Part 1 — Framing the Central Debate. Good evening, and welcome to Horizon Perspectives. Tonight’s extended briefing, "${unitTitle}", examines ${topic}. Moderator Dr. Hannah Brooks: Every generation encounters a technology or social shift that promises effortless speed while quietly testing our deeper judgment. Today, educators, policy analysts, and industry leaders are grappling with how to harness rapid innovation—whether in artificial intelligence, clean energy grids, or global media—without surrendering critical discernment and human accountability.`,
        `Part 2 — First Expert Perspective: Opportunity and Acceleration. Speaker One, Professor David Okafor: Let us begin by acknowledging what modern systems genuinely accomplish. Digital platforms can accelerate data synthesis, personalize study benchmarks, and connect learners across continents at an unprecedented pace. In clean-energy infrastructure and open-source education alike, well-designed software acts as a powerful catalyst, widening access to rigorous resources that were once confined to a handful of elite institutions.`,
        `Part 3 — Second Expert Perspective: Risks, Incentives & Counterarguments. Speaker Two, Dr. Mei-Ling Zhou: Yet speed without scrutiny carries clear structural risks. Consider the economics of modern attention: recommendation algorithms are rarely optimized for patient reflection or balanced journalism. Instead, their commercial incentives reward outrage and instant clicks. If citizens and students rely passively on automated summaries without verifying credible primary evidence, subtle nuance disappears and persuasive rhetoric can easily overshadow truth.`,
        `Part 4 — Finding a Pragmatic Equilibrium. Dr. Brooks: Both speakers highlight an essential insight—the choice is not between blind enthusiasm and rigid rejection. A pragmatic framework pairs digital efficiency with transparent human mentorship. When universities teach students to scrutinize sources, weigh counterarguments fairly, and articulate coherent viewpoints in live discussion, technology strengthens learner autonomy rather than weakening it.`,
        `Part 5 — Synthesis and Practical Takeaways. Professor Okafor: Exactly. Notice how terms like "${w(0)}", "${w(1)}", "${w(2)}", and "${w(3)}" capture this balance between capability and responsibility. Whether you are evaluating a news headline, designing urban policy, or mastering upper-intermediate English, independent critical judgment remains indispensable. Listen carefully to any section you wish to replay, and then proceed to the comprehensive listening exercises.`,
      ],
      grammarBox: {
        ruleTitle: 'Tracking Speaker Attitude & Concession in Debates',
        formula: 'Let us begin by acknowledging… / Yet X carries risks… / The choice is not between A and B…',
        note: 'In B2 listening exams, speakers often concede a point before introducing their real argument after "Yet", "However", or "Rather".',
      },
    };
  }

  if (level === 'C1') {
    return {
      subtitle: `${format} · Focus: ${topic}. Analyze implicit assumptions, empirical claims, and nuanced scholarly exchanges.`,
      imageCaption: `C1 Graduate & Symposium Audio — ${unitTitle} (${format}).`,
      durationLabel: durationMap.C1,
      paragraphs: [
        `Part 1 — Opening Keynote and Theoretical Frame. Welcome to the Horizon Advanced Symposium Series. Today’s recorded address, "${unitTitle}", explores ${topic}. Chair: Across disciplines ranging from cognitive neuroscience to urban architecture and international diplomacy, scholars are increasingly confronted by a recurring paradox: we possess more empirical data than at any point in human history, yet sound collective judgment remains remarkably fragile.`,
        `Part 2 — Cognitive Heuristics and the Illusion of Certainty. Keynote Speaker: To understand why, we must examine how human minds actually operate under pressure. Rather than computing exhaustive probabilities, we rely on mental heuristics—efficient shortcuts that serve us well in familiar environments yet systematically misfire when complexity escalates. Because a dramatic anecdote feels far more salient than a longitudinal dataset, even seasoned analysts can mistake a tenuous conjecture for corroborated fact.`,
        `Part 3 — Cross-Disciplinary Evidence: Bilingualism & Neuroplasticity. Keynote Speaker: Encouragingly, longitudinal research into bilingual cognition demonstrates that disciplined mental habits can measurably strengthen executive control. Individuals who regularly navigate two distinct linguistic systems exhibit heightened neuroplasticity and greater sensitivity to contextual ambiguity. They pause slightly longer before committing to a hasty interpretation, allowing competing frames of reference to surface.`,
        `Part 4 — Institutional & Architectural Parallels. Discussant Dr. Nadia Al-Mansoor: That cognitive finding resonates strikingly with contemporary debates in urban heritage and institutional governance. When architects reconcile vernacular stonework with luminous modern glass, or when investigative journalists corroborate primary archives before publishing, they resist reductive either-or thinking. Continuity and innovation prove mutually conducive whenever practitioners temper ambition with empirical humility.`,
        `Part 5 — Policy Implications and Systemic Trade-Offs. Keynote Speaker: Of course, translating academic insight into public policy is never frictionless. Whether structuring climate finance, auditing frontier AI governance, or narrowing global educational disparity, leaders must balance immediate efficiency against long-term institutional trust. Concepts such as "${w(0)}", "${w(1)}", "${w(2)}", and "${w(3)}" remind us that systemic challenges demand transparent, multi-stakeholder verification.`,
        `Part 6 — Concluding Synthesis. Chair: As we close today’s session, consider how intellectual maturity manifests in both scholarship and everyday listening: not through the speed or volume of one’s certainty, but through the poise to interrogate assumptions, welcome counterevidence, and distill complex debate with lucid precision. You may now replay any segment or move directly to the ten advanced listening comprehension tasks.`,
      ],
      grammarBox: {
        ruleTitle: 'Discerning Implicit Stance & Academic Hedges (C1)',
        formula: 'systematically misfire / measurably strengthen / resonates strikingly with / is never frictionless',
        note: 'C1 speakers rarely state extremes bluntly; listen closely to adverbs ("measurably", "systematically", "increasingly") to gauge exact certainty.',
      },
    };
  }

  // C2 Mastery (6.5 – 8 minutes long-form academic/symposium audio)
  return {
    subtitle: `${format} · Focus: ${topic}. Master extended academic discourse, rhetorical subtext, irony, and conceptual synthesis.`,
    imageCaption: `C2 Mastery Colloquium — ${unitTitle} (${format}).`,
    durationLabel: durationMap.C2,
    paragraphs: [
      `Part 1 — Colloquium Opening: The Epistemic Landscape. Good afternoon, colleagues, and welcome to the Horizon Mastery Colloquium. Our extended seminar today, "${unitTitle}", addresses ${topic}. Moderator: We convene at a moment of extraordinary textual and informational abundance. Synthesized summaries, polished arguments, and persuasive imagery now proliferate at near-zero marginal cost. Yet this very ubiquity confronts scholars, jurists, and citizens with a quiet epistemic hazard: the ease with which surface verisimilitude can masquerade as verified understanding.`,
      `Part 2 — Historical Perspective: Canons, Archives, and Palimpsests. Professor Julian Mercer: Viewed diachronically, our predicament is not wholly unprecedented, though its velocity certainly is. Every enduring artistic canon and historic metropolis operates as an intricate palimpsest in which newer inscriptions layer over—yet never completely obliterate—earlier traditions. When historians conduct archival exegesis, they read not only what is explicitly preserved, but also the silences and concealed lacunae that reveal whose voices were omitted from the official record.`,
      `Part 3 — Language, Metaphor, and the Limits of Quantification. Professor Soraya Darwish: Precisely. And here linguistic philosophy offers an apposite warning. Language is never a neutral transparent window; its metaphors quietly establish what a discipline treats as axiomatic. Similarly, when institutions surrender judgment entirely to numerical metrics—a tendency economists summarize under Goodhart’s Law—what is easily counted crowds out qualities that are subtle, recalcitrant, yet humanly vital: poise, craftsmanship, and ethical discernment.`,
      `Part 4 — Rebuttal and Nuanced Dialectic. Professor Mercer: Still, we must remain circumspect against romantic nostalgia. Slow reading and humanistic inquiry are not the antithesis of empirical measurement or technological aid; rather, the two are inextricable partners when governed by transparent norms. Just as a fastidious translator balances literal fidelity with mellifluous cadence, a rigorous thinker deploys modern analytical tools while refusing to abdicate personal interpretive responsibility.`,
      `Part 5 — Institutional Design and Public Legitimacy. Professor Darwish: That brings us directly to civic discourse and institutional trust. Whether debating constitutional precedent, algorithmic accountability, or the future of the university in 2050, no single technical reform constitutes a panacea. Enduring legitimacy depends upon magnanimous dialectic—spaces where competing traditions engage charitably, scrutinize evidence fairly, and refine shared concepts such as "${w(0)}", "${w(1)}", "${w(2)}", and "${w(3)}" without descending into caricatures.`,
      `Part 6 — Final Synthesis and Mastery Takeaway. Moderator: Thank you both for an illuminating exchange. For listeners honing C2 mastery, observe how true eloquence transcends ornamental erudition: it is the disciplined capacity to distill dense conceptual architecture into pellucid, luminous prose. Feel free to revisit any part of this six-part colloquium at your preferred speed before completing the ten mastery listening comprehension exercises.`,
    ],
    grammarBox: {
      ruleTitle: 'C2 Rhetorical Structure: Inversion, Concession & Dialectic',
      formula: 'Viewed diachronically,… / Still, we must remain circumspect… / transcends X; it is Y.',
      note: 'At C2, speakers weave historical analogies, subtle concessions, and layered clauses; track how each speaker refines—rather than simply rejects—the previous claim.',
    },
  };
}
