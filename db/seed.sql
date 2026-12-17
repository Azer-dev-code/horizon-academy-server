PRAGMA foreign_keys = ON;

INSERT OR IGNORE INTO academy_settings (key, value) VALUES
  ('academy_name', 'Horizon Scholars Academy'),
  ('academic_term', 'Winter Term 2026'),
  ('shared_student_directory', 'false'),
  ('teachers_can_view_finance', 'true'),
  ('staff_invite_code', 'ACADEMY-STAFF-2026');

-- Password for all seeded demo accounts: academy123
INSERT OR IGNORE INTO users (id, name, email, password_hash, role, phone, avatar_color) VALUES
  (1, 'Dr. Nadia Al-Mansoor', 'admin@academy.edu', 'sha256:612c7e68025c32dd90db651e554672bc8364b8477afc4c3116cdab116ef2a85d', 'admin', '+1 555-0100', '#1E3A8A'),
  (2, 'Mr. Omar Haddad', 'omar@academy.edu', 'sha256:612c7e68025c32dd90db651e554672bc8364b8477afc4c3116cdab116ef2a85d', 'teacher', '+1 555-0101', '#0F766E'),
  (3, 'Ms. Elena Rostova', 'elena@academy.edu', 'sha256:612c7e68025c32dd90db651e554672bc8364b8477afc4c3116cdab116ef2a85d', 'teacher', '+1 555-0102', '#7C3AED'),
  (4, 'Mr. Tariq Zayd', 'tariq@academy.edu', 'sha256:612c7e68025c32dd90db651e554672bc8364b8477afc4c3116cdab116ef2a85d', 'teacher', '+1 555-0103', '#B45309'),
  (5, 'Layla Hassan', 'layla@academy.edu', 'sha256:612c7e68025c32dd90db651e554672bc8364b8477afc4c3116cdab116ef2a85d', 'student', '+1 555-0201', '#2563EB'),
  (6, 'Adam Chen', 'adam@academy.edu', 'sha256:612c7e68025c32dd90db651e554672bc8364b8477afc4c3116cdab116ef2a85d', 'student', '+1 555-0202', '#059669'),
  (7, 'Sara Patel', 'sara@academy.edu', 'sha256:612c7e68025c32dd90db651e554672bc8364b8477afc4c3116cdab116ef2a85d', 'student', '+1 555-0203', '#D97706'),
  (8, 'Yusuf Kareem', 'yusuf@academy.edu', 'sha256:612c7e68025c32dd90db651e554672bc8364b8477afc4c3116cdab116ef2a85d', 'student', '+1 555-0204', '#DC2626'),
  (9, 'Maya Lin', 'maya@academy.edu', 'sha256:612c7e68025c32dd90db651e554672bc8364b8477afc4c3116cdab116ef2a85d', 'student', '+1 555-0205', '#9333EA'),
  (10, 'Zaid Al-Harbi', 'zaid@academy.edu', 'sha256:612c7e68025c32dd90db651e554672bc8364b8477afc4c3116cdab116ef2a85d', 'student', '+1 555-0206', '#0284C7'),
  (11, 'Mrs. Samira Hassan', 'parent.hassan@academy.edu', 'sha256:612c7e68025c32dd90db651e554672bc8364b8477afc4c3116cdab116ef2a85d', 'parent', '+1 555-0301', '#DB2777'),
  (12, 'Mr. Wei Chen', 'parent.chen@academy.edu', 'sha256:612c7e68025c32dd90db651e554672bc8364b8477afc4c3116cdab116ef2a85d', 'parent', '+1 555-0302', '#0D9488'),
  (13, 'Mrs. Priya Patel', 'parent.patel@academy.edu', 'sha256:612c7e68025c32dd90db651e554672bc8364b8477afc4c3116cdab116ef2a85d', 'parent', '+1 555-0303', '#EA580C');

INSERT OR IGNORE INTO levels (id, code, name, order_index, description, min_points, color) VALUES
  (1, 'L1', 'Phonics', 1, 'Letter sounds, blending, pronunciation basics, and early reading.', 0, '#64748B'),
  (2, 'L2', 'Beginner', 2, 'Everyday vocabulary, simple sentences, and basic conversation.', 150, '#0284C7'),
  (3, 'L3', 'Beginner Plus', 3, 'Expanded elementary grammar, short paragraphs, and guided listening.', 300, '#0891B2'),
  (4, 'L4', 'Pre-Intermediate', 4, 'Everyday communication, structured writing, and reading comprehension.', 450, '#0D9488'),
  (5, 'L5', 'Pre-Intermediate Plus', 5, 'Stronger fluency, multi-paragraph writing, and broader vocabulary.', 600, '#059669'),
  (6, 'L6', 'Intermediate', 6, 'Independent discussion, analytical reading, and clear essay writing.', 800, '#2563EB'),
  (7, 'L7', 'Intermediate Plus', 7, 'Confident expression, complex grammar, and detailed listening tasks.', 1000, '#4F46E5'),
  (8, 'L8', 'Upper-Intermediate', 8, 'Academic writing, presentations, debate, and nuanced comprehension.', 1200, '#7C3AED'),
  (9, 'L9', 'Advanced', 9, 'Near-native fluency, critical analysis, and advanced academic mastery.', 1500, '#D97706');

INSERT OR IGNORE INTO students (id, user_id, parent_user_id, full_name, student_code, level_id, enrollment_status, enrolled_at, progress_percent, points, guardian_name, guardian_phone, notes) VALUES
  (1, 5, 11, 'Layla Hassan', 'HSA-2026-001', 3, 'active', '2026-09-01', 78, 640, 'Mrs. Samira Hassan', '+1 555-0301', 'Strong analytical writing; ready for L4 promotion review next month.'),
  (2, 6, 12, 'Adam Chen', 'HSA-2026-002', 4, 'active', '2026-08-24', 86, 940, 'Mr. Wei Chen', '+1 555-0302', 'Excels in mathematics and coding labs. Needs minor polish on oral presentations.'),
  (3, 7, 13, 'Sara Patel', 'HSA-2026-003', 2, 'active', '2026-09-10', 64, 380, 'Mrs. Priya Patel', '+1 555-0303', 'Consistent homework submission; extra practice scheduled for fractions.'),
  (4, 8, 11, 'Yusuf Kareem', 'HSA-2026-004', 3, 'active', '2026-09-03', 52, 530, 'Mrs. Samira Hassan', '+1 555-0301', 'Missed two sessions last week due to flu; catch-up packet assigned.'),
  (5, 9, 12, 'Maya Lin', 'HSA-2026-005', 5, 'active', '2026-08-18', 92, 1340, 'Mr. Wei Chen', '+1 555-0302', 'Honors track leader. Preparing capstone research paper.'),
  (6, 10, 13, 'Zaid Al-Harbi', 'HSA-2026-006', 1, 'active', '2026-10-05', 71, 190, 'Mrs. Priya Patel', '+1 555-0303', 'Rapid improvement in reading comprehension during morning workshops.');

INSERT OR IGNORE INTO classes (id, title, subject, level_id, teacher_id, schedule_days, start_time, end_time, room, capacity) VALUES
  (1, 'Intermediate Algebra & Logic', 'Mathematics', 3, 2, 'Mon, Wed, Fri', '09:00', '10:30', 'Room 201', 18),
  (2, 'Academic Writing & Rhetoric', 'English', 3, 3, 'Tue, Thu', '10:45', '12:15', 'Room 104', 16),
  (3, 'STEM Robotics & Python', 'Computer Science', 4, 4, 'Mon, Wed', '14:00', '15:30', 'Lab B', 14),
  (4, 'Foundation Literacy & Math', 'Core Studies', 1, 3, 'Mon, Tue, Thu', '09:00', '10:15', 'Room 101', 15),
  (5, 'Elementary Science Explorer', 'Science', 2, 2, 'Tue, Thu', '13:30', '15:00', 'Lab A', 16),
  (6, 'Honors Seminar & Capstone', 'Research', 5, 4, 'Wed, Fri', '15:45', '17:15', 'Seminar Hall', 12);

INSERT OR IGNORE INTO enrollments (student_id, class_id, enrolled_at) VALUES
  (1, 1, '2026-09-01'),
  (1, 2, '2026-09-01'),
  (2, 3, '2026-08-24'),
  (2, 1, '2026-08-24'),
  (3, 5, '2026-09-10'),
  (4, 1, '2026-09-03'),
  (4, 2, '2026-09-03'),
  (5, 6, '2026-08-18'),
  (5, 3, '2026-08-18'),
  (6, 4, '2026-10-05');

INSERT OR IGNORE INTO homework (id, class_id, teacher_id, title, description, due_date, max_score, attachment_note) VALUES
  (1, 1, 2, 'Linear Systems Worksheet #5', 'Solve problems 1-12 using substitution and elimination. Show full step-by-step reasoning.', '2026-12-10', 100, 'Textbook Ch. 4, pp. 82-84'),
  (2, 2, 3, 'Persuasive Essay Outline', 'Draft a thesis statement and three evidence-backed body paragraph outlines on renewable energy.', '2026-12-11', 50, 'Rubric posted in class guide'),
  (3, 3, 4, 'Sensor Loop Debugging Lab', 'Refactor the ultrasonic sensor state machine to prevent false obstacle triggers.', '2026-12-12', 100, 'Starter repo branch lab-04'),
  (4, 5, 2, 'Ecosystem Food Web Poster', 'Map 8 organisms across producer, consumer, and decomposer roles with brief explanations.', '2026-12-09', 40, 'A4 template optional'),
  (5, 4, 3, 'Reading Fluency Journal #7', 'Read pages 30-42 aloud with guardian sign-off and write 5 summary sentences.', '2026-12-10', 30, 'Workbook Unit 3'),
  (6, 6, 4, 'Capstone Literature Matrix', 'Synthesize 6 peer-reviewed sources comparing methodology and key findings.', '2026-12-14', 100, 'APA 7th format required');

INSERT OR IGNORE INTO homework_submissions (homework_id, student_id, status, submission_text, submitted_at, score, feedback, graded_by, graded_at) VALUES
  (1, 1, 'graded', 'Completed all 12 systems with verification checks.', '2026-12-07 18:10:00', 94, 'Clean algebraic notation and accurate checks on #11-12.', 2, '2026-12-08 09:30:00'),
  (1, 2, 'submitted', 'Uploaded full solutions and graph verification.', '2026-12-08 11:20:00', NULL, '', NULL, NULL),
  (1, 4, 'pending', '', NULL, NULL, '', NULL, NULL),
  (2, 1, 'submitted', 'Thesis focuses on grid-scale battery storage paired with solar.', '2026-12-08 13:45:00', NULL, '', NULL, NULL),
  (2, 4, 'pending', '', NULL, NULL, '', NULL, NULL),
  (3, 2, 'graded', 'Added median filter over 5 ultrasonic readings and debounce timer.', '2026-12-06 16:40:00', 96, 'Excellent debouncing logic!', 4, '2026-12-07 14:00:00'),
  (3, 5, 'graded', 'Implemented Kalman-inspired smoothing + unit tests.', '2026-12-06 15:10:00', 100, 'Benchmark implementation for the cohort.', 4, '2026-12-07 14:15:00'),
  (4, 3, 'submitted', 'Completed desert & wetland food web diagrams.', '2026-12-08 10:05:00', NULL, '', NULL, NULL),
  (5, 6, 'graded', 'Read aloud 20 mins and wrote 5 clear sentences.', '2026-12-07 19:00:00', 28, 'Great vocabulary growth this week!', 3, '2026-12-08 08:45:00'),
  (6, 5, 'pending', '', NULL, NULL, '', NULL, NULL);

INSERT OR IGNORE INTO skill_milestones (id, level_id, title, category, target_score) VALUES
  (1, 1, 'Phonics & Fluency', 'Literacy', 80),
  (2, 1, 'Core Arithmetic Operations', 'Numeracy', 80),
  (3, 2, 'Fractions & Ratios', 'Mathematics', 80),
  (4, 2, 'Scientific Observation', 'Science', 80),
  (5, 3, 'Linear Equations & Graphing', 'Mathematics', 85),
  (6, 3, 'Structured Essay Writing', 'English', 85),
  (7, 4, 'Algorithmic Thinking', 'Computer Science', 85),
  (8, 4, 'Critical Source Synthesis', 'Research', 85),
  (9, 5, 'Capstone Defense', 'Research', 90);

INSERT OR IGNORE INTO assessments (student_id, class_id, teacher_id, milestone_id, title, assessment_type, score, max_score, assessed_at, remarks) VALUES
  (1, 1, 2, 5, 'Mid-Term Algebra Quiz', 'quiz', 88, 100, '2026-11-28', 'Strong grasp of slope-intercept and systems.'),
  (1, 2, 3, 6, 'Analytical Paragraph Assessment', 'exam', 91, 100, '2026-12-02', 'Clear claim-evidence-reasoning flow.'),
  (2, 3, 4, 7, 'Python Control Structures Exam', 'exam', 95, 100, '2026-12-01', 'Zero syntax errors; great decomposition.'),
  (3, 5, 2, 4, 'Lab Observation Check #2', 'project', 34, 40, '2026-12-03', 'Accurate data table; add units to axes.'),
  (4, 1, 2, 5, 'Mid-Term Algebra Quiz', 'quiz', 72, 100, '2026-11-28', 'Review sign changes when distributing negatives.'),
  (5, 6, 4, 9, 'Proposal Oral Defense', 'oral', 96, 100, '2026-12-04', 'Confident delivery and sharp Q&A responses.'),
  (6, 4, 3, 1, 'Unit 3 Reading Check', 'oral', 44, 50, '2026-12-03', 'Much smoother pacing on multi-syllable words.');

INSERT OR IGNORE INTO attendance (class_id, student_id, session_date, status, marked_by, note) VALUES
  (1, 1, '2026-12-07', 'present', 2, ''),
  (1, 2, '2026-12-07', 'present', 2, ''),
  (1, 4, '2026-12-07', 'late', 2, 'Arrived 10 mins after start'),
  (2, 1, '2026-12-06', 'present', 3, ''),
  (2, 4, '2026-12-06', 'excused', 3, 'Parent called ahead - medical'),
  (3, 2, '2026-12-07', 'present', 4, ''),
  (3, 5, '2026-12-07', 'present', 4, ''),
  (4, 6, '2026-12-07', 'present', 3, ''),
  (5, 3, '2026-12-06', 'present', 2, ''),
  (6, 5, '2026-12-06', 'present', 4, '');

INSERT OR IGNORE INTO invoices (student_id, title, amount_cents, due_date, status, paid_at, payment_method, recorded_by) VALUES
  (1, 'December 2026 Tuition - Intermediate Track', 32000, '2026-12-05', 'paid', '2026-12-03 14:20:00', 'Bank Transfer', 1),
  (2, 'December 2026 Tuition + Robotics Lab Fee', 38000, '2026-12-05', 'paid', '2026-12-04 10:15:00', 'Card', 1),
  (3, 'December 2026 Tuition - Elementary Track', 28000, '2026-12-10', 'pending', NULL, '', 1),
  (4, 'December 2026 Tuition - Intermediate Track', 32000, '2026-12-01', 'overdue', NULL, '', 1),
  (5, 'December 2026 Honors Seminar Tuition', 40000, '2026-12-05', 'paid', '2026-12-02 16:00:00', 'Card', 1),
  (6, 'December 2026 Foundation Tuition', 26000, '2026-12-12', 'pending', NULL, '', 1);

INSERT OR IGNORE INTO notes_announcements (author_id, student_id, class_id, title, body, visibility, pinned, created_at) VALUES
  (1, NULL, NULL, 'Winter Showcase & Level Evaluations — Dec 19', 'All students will present one portfolio piece and complete end-of-term level checkups. Parents are warmly invited starting 10:00 AM.', 'all', 1, '2026-12-06 09:00:00'),
  (2, NULL, 1, 'Algebra Extra Help Office Hours', 'Drop-in algebra clinic runs Thursday 15:30-16:30 in Room 201 before Friday quiz.', 'all', 0, '2026-12-07 12:00:00'),
  (3, 1, 2, 'Layla Ready for L4 Writing Trial', 'Recommend inviting Layla to sit the L4 rhetoric placement prompt next week.', 'staff', 0, '2026-12-07 15:30:00'),
  (2, 4, 1, 'Catch-up Plan for Yusuf', 'Shared condensed notes for Chapter 4 systems. Guardian notified to review problems 1-6 over the weekend.', 'parent_student', 0, '2026-12-07 17:10:00'),
  (3, 6, 4, 'Great Reading Momentum!', 'Zaid completed his reading journal ahead of schedule with noticeably stronger fluency.', 'parent_student', 0, '2026-12-08 09:00:00');

INSERT OR IGNORE INTO teacher_salaries (id, teacher_id, period_label, base_amount_cents, bonus_cents, deduction_cents, status, paid_at, payment_method, note, recorded_by) VALUES
  (1, 2, 'November 2026', 240000, 15000, 0, 'paid', '2026-11-30 16:00:00', 'Bank Transfer', 'Full-time Mathematics + Robotics lab supervision', 1),
  (2, 2, 'December 2026', 240000, 0, 0, 'pending', NULL, '', 'Scheduled Dec 28 payroll', 1),
  (3, 3, 'November 2026', 220000, 10000, 0, 'paid', '2026-11-30 16:05:00', 'Bank Transfer', 'Academic Writing & Foundation Literacy', 1),
  (4, 4, 'November 2026', 235000, 0, 0, 'paid', '2026-11-30 16:10:00', 'Bank Transfer', 'STEM Robotics & Honors Seminar', 1);
