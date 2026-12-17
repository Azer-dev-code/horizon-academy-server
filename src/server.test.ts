import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Server } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const testDbPath = path.join(os.tmpdir(), `academy-hub-test-${Date.now()}.db`);
process.env.ACADEMY_DB_PATH = testDbPath;
process.env.ACADEMY_DISABLE_RATE_LIMIT = 'true';

const { execute } = await import('./db.js');
const { createApp } = await import('./index.js');

let server: Server;
let baseUrl = '';

async function api(path: string, options: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const body = await res.json();
  return { status: res.status, body };
}

test.before(async () => {
  const app = await createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr !== 'string') {
        baseUrl = `http://127.0.0.1:${addr.port}/api`;
      }
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
  fs.rmSync(testDbPath, { force: true });
});

test('health endpoint returns ok', async () => {
  const { status, body } = await api('/health');
  assert.equal(status, 200);
  assert.equal(body.ok, true);
});

test('role-based login and visibility rules work across teacher and student', async () => {
  const teacherLogin = await api('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'omar@academy.edu', password: 'academy123' }),
  });
  assert.equal(teacherLogin.status, 200);
  const teacherToken = teacherLogin.body.token as string;

  const teacherStudents = await api('/students', {}, teacherToken);
  assert.equal(teacherStudents.status, 200);
  // Omar teaches classes 1 & 5, so he sees only his enrolled students (4), not all 6
  assert.equal(teacherStudents.body.students.length, 4);

  // Teachers are blocked from Fees, Notes, and Admin Student Affairs
  const teacherInvoices = await api('/invoices', {}, teacherToken);
  assert.equal(teacherInvoices.status, 403);
  const teacherNotes = await api('/notes', {}, teacherToken);
  assert.equal(teacherNotes.status, 403);
  const teacherCreateStudent = await api(
    '/students',
    { method: 'POST', body: JSON.stringify({ full_name: 'Nope', level_id: 1 }) },
    teacherToken,
  );
  assert.equal(teacherCreateStudent.status, 403);

  // Teachers can view their own salary
  const teacherSalary = await api('/salaries', {}, teacherToken);
  assert.equal(teacherSalary.status, 200);
  assert.ok(teacherSalary.body.salaries.length >= 1);
  assert.ok(teacherSalary.body.salaries.every((s: { teacher_id: number }) => s.teacher_id === 2));

  const studentLogin = await api('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'layla@academy.edu', password: 'academy123' }),
  });
  assert.equal(studentLogin.status, 200);
  const studentToken = studentLogin.body.token as string;

  const studentList = await api('/students', {}, studentToken);
  assert.equal(studentList.status, 200);
  assert.equal(studentList.body.students.length, 1);
  assert.equal(studentList.body.students[0].full_name, 'Layla Hassan');

  const blocked = await api('/students/2', {}, studentToken);
  assert.equal(blocked.status, 403);
});

test('real account registration requires email/phone verification code and enforces staff invite code', async () => {
  const suffix = Date.now();
  const studentEmail = `new.student.${suffix}@academy.edu`;
  const teacherEmail = `new.teacher.${suffix}@academy.edu`;
  const teacherPhone = `+1555${String(suffix).slice(-7)}`;

  try {
    const reqEmailCode = await api('/auth/request-verification', {
      method: 'POST',
      body: JSON.stringify({ channel: 'email', destination: studentEmail }),
    });
    assert.equal(reqEmailCode.status, 200);
    assert.equal(reqEmailCode.body.ok, true);
    assert.match(String(reqEmailCode.body.previewCode), /^\d{6}$/);

    const wrongCode = await api('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Nour Al-Mansoor',
        email: studentEmail,
        password: 'password123',
        role: 'student',
        verification_channel: 'email',
        verification_code: '000000',
      }),
    });
    assert.equal(wrongCode.status, 400);

    const regStudent = await api('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Nour Al-Mansoor',
        email: studentEmail,
        password: 'password123',
        role: 'student',
        verification_channel: 'email',
        verification_code: reqEmailCode.body.previewCode,
      }),
    });
    assert.equal(regStudent.status, 201);
    assert.ok(regStudent.body.token);

    const studList = await api('/students', {}, regStudent.body.token as string);
    assert.equal(studList.status, 200);
    assert.equal(studList.body.students.length, 1);
    assert.equal(studList.body.students[0].full_name, 'Nour Al-Mansoor');

    const reqPhoneCode = await api('/auth/request-verification', {
      method: 'POST',
      body: JSON.stringify({ channel: 'phone', destination: teacherPhone }),
    });
    assert.equal(reqPhoneCode.status, 200);
    assert.match(String(reqPhoneCode.body.previewCode), /^\d{6}$/);

    const badTeacher = await api('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Bad Teacher',
        email: teacherEmail,
        phone: teacherPhone,
        password: 'password123',
        role: 'teacher',
        invite_code: 'WRONG',
        verification_channel: 'phone',
        verification_code: reqPhoneCode.body.previewCode,
      }),
    });
    assert.equal(badTeacher.status, 403);

    const regTeacher = await api('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Ms. Farah Ali',
        email: teacherEmail,
        phone: teacherPhone,
        password: 'password123',
        role: 'teacher',
        invite_code: 'ACADEMY-STAFF-2026',
        verification_channel: 'phone',
        verification_code: reqPhoneCode.body.previewCode,
      }),
    });
    assert.equal(regTeacher.status, 201);
    assert.equal(regTeacher.body.user.role, 'teacher');
  } finally {
    execute('DELETE FROM verification_codes WHERE destination IN (?, ?)', [
      studentEmail,
      teacherPhone,
    ]);
    execute('DELETE FROM students WHERE user_id IN (SELECT id FROM users WHERE email IN (?, ?))', [
      studentEmail,
      teacherEmail,
    ]);
    execute('DELETE FROM users WHERE email IN (?, ?)', [studentEmail, teacherEmail]);
  }
});

test('forgot password, class enroll/unenroll, strict verification, and demo reset work', async () => {
  // 1. Forgot password flow
  const reqReset = await api('/auth/forgot-password/request', {
    method: 'POST',
    body: JSON.stringify({ channel: 'email', destination: 'layla@academy.edu' }),
  });
  assert.equal(reqReset.status, 200);
  assert.match(String(reqReset.body.previewCode), /^\d{6}$/);

  const doReset = await api('/auth/forgot-password/reset', {
    method: 'POST',
    body: JSON.stringify({
      channel: 'email',
      destination: 'layla@academy.edu',
      verification_code: reqReset.body.previewCode,
      new_password: 'newpassword99',
    }),
  });
  assert.equal(doReset.status, 200);

  const newLogin = await api('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'layla@academy.edu', password: 'newpassword99' }),
  });
  assert.equal(newLogin.status, 200);

  // 2. Admin login + class enrollment & unenrollment
  const adminLogin = await api('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@academy.edu', password: 'academy123' }),
  });
  const adminToken = adminLogin.body.token as string;

  const enrollRes = await api(
    '/classes/3/enroll',
    { method: 'POST', body: JSON.stringify({ student_id: 1 }) },
    adminToken,
  );
  assert.equal(enrollRes.status, 200);

  const unenrollRes = await api('/classes/3/enroll/1', { method: 'DELETE' }, adminToken);
  assert.equal(unenrollRes.status, 200);

  // 3. Strict real verification blocks unconfigured channel
  await api(
    '/settings',
    { method: 'PATCH', body: JSON.stringify({ strict_real_verification: 'true' }) },
    adminToken,
  );
  const blockedPhone = await api('/auth/request-verification', {
    method: 'POST',
    body: JSON.stringify({ channel: 'phone', destination: '+15550001111' }),
  });
  assert.equal(blockedPhone.status, 400);

  // 4. Admin uploads a PDF book for teachers -> Teacher can see & download; Student cannot see teachers-only book
  const form = new FormData();
  form.append('title', 'Algebra Reference Book');
  form.append('category', 'book');
  form.append('audience', 'teachers');
  form.append('file', new Blob(['%PDF-1.4\n%test-pdf-content'], { type: 'application/pdf' }), 'algebra.pdf');

  const uploadRes = await fetch(`${baseUrl}/documents`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: form,
  });
  assert.equal(uploadRes.status, 201);
  const uploadedDoc = (await uploadRes.json()).document as { id: number };

  const teacherLogin2 = await api('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'omar@academy.edu', password: 'academy123' }),
  });
  const teacherToken2 = teacherLogin2.body.token as string;
  const teacherDocs = await api('/documents', {}, teacherToken2);
  assert.equal(teacherDocs.status, 200);
  assert.ok(teacherDocs.body.documents.some((d: { id: number }) => d.id === uploadedDoc.id));

  const dlRes = await fetch(`${baseUrl}/documents/${uploadedDoc.id}/download?token=${teacherToken2}`);
  assert.equal(dlRes.status, 200);

  const studentDocs = await api('/documents', {}, newLogin.body.token as string);
  assert.equal(studentDocs.status, 200);
  assert.equal(studentDocs.body.documents.some((d: { id: number }) => d.id === uploadedDoc.id), false);

  await api(`/documents/${uploadedDoc.id}`, { method: 'DELETE' }, adminToken);

  // 4b. Targeted document for Omar (id=2) ONLY -> Elena (id=3) cannot see it
  const targetedForm = new FormData();
  targetedForm.append('title', 'Omar Private Schedule PDF');
  targetedForm.append('category', 'book');
  targetedForm.append('audience', 'teachers');
  targetedForm.append('target_user_ids', JSON.stringify([2]));
  targetedForm.append(
    'file',
    new Blob(['%PDF-1.4\n%omar-only'], { type: 'application/pdf' }),
    'omar-only.pdf',
  );
  const tUpload = await fetch(`${baseUrl}/documents`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: targetedForm,
  });
  assert.equal(tUpload.status, 201);
  const tDoc = (await tUpload.json()).document as { id: number };

  const elenaLogin = await api('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'elena@academy.edu', password: 'academy123' }),
  });
  const elenaToken = elenaLogin.body.token as string;
  const elenaDocs = await api('/documents', {}, elenaToken);
  assert.equal(elenaDocs.body.documents.some((d: { id: number }) => d.id === tDoc.id), false);
  const omarDocs = await api('/documents', {}, teacherToken2);
  assert.equal(omarDocs.body.documents.some((d: { id: number }) => d.id === tDoc.id), true);
  await api(`/documents/${tDoc.id}`, { method: 'DELETE' }, adminToken);

  // 4c. Student News Feed (post + comment + reply)
  const postRes = await api(
    '/feed',
    { method: 'POST', body: JSON.stringify({ content: 'Study group at 4pm!' }) },
    newLogin.body.token as string,
  );
  assert.equal(postRes.status, 201);
  const postId = postRes.body.post.id as number;
  const c1 = await api(
    `/feed/${postId}/comments`,
    { method: 'POST', body: JSON.stringify({ body: 'Count me in!' }) },
    teacherToken2,
  );
  assert.equal(c1.status, 201);
  const reply = await api(
    `/feed/${postId}/comments`,
    {
      method: 'POST',
      body: JSON.stringify({ body: 'See you there!', parent_comment_id: c1.body.comment.id }),
    },
    newLogin.body.token as string,
  );
  assert.equal(reply.status, 201);
  const feedRes = await api('/feed', {}, newLogin.body.token as string);
  assert.equal(feedRes.body.posts[0].comments.length, 2);

  const likeOn = await api(`/feed/${postId}/like`, { method: 'POST' }, newLogin.body.token as string);
  assert.equal(likeOn.status, 200);
  assert.equal(likeOn.body.liked, true);
  assert.equal(likeOn.body.likes_count, 1);

  const likeOff = await api(`/feed/${postId}/like`, { method: 'POST' }, newLogin.body.token as string);
  assert.equal(likeOff.status, 200);
  assert.equal(likeOff.body.liked, false);
  assert.equal(likeOff.body.likes_count, 0);

  // 4d. Direct Messaging between users
  const sendMsg = await api(
    '/messages',
    { method: 'POST', body: JSON.stringify({ recipient_id: 2, body: 'Hello Mr. Omar!' }) },
    newLogin.body.token as string,
  );
  assert.equal(sendMsg.status, 201);
  const unreadBefore = await api('/messages/unread-count', {}, teacherToken2);
  assert.equal(unreadBefore.status, 200);
  assert.equal(unreadBefore.body.unreadCount, 1);

  const omarThread = await api('/messages?withUserId=5', {}, teacherToken2);
  assert.equal(omarThread.status, 200);
  assert.equal(omarThread.body.messages.length, 1);

  const unreadAfter = await api('/messages/unread-count', {}, teacherToken2);
  assert.equal(unreadAfter.status, 200);
  assert.equal(unreadAfter.body.unreadCount, 0);

  // 4e. Teacher bank profile & daily check-in / check-out attendance
  const saveProf = await api(
    '/teacher-profile',
    {
      method: 'PUT',
      body: JSON.stringify({
        bank_name: 'National Bank',
        account_holder: 'Omar Haddad',
        account_number: '123456789',
        contact_phone: '+1 555-9999',
        contact_email: 'omar@academy.edu',
      }),
    },
    teacherToken2,
  );
  assert.equal(saveProf.status, 200);
  const adminProfiles = await api('/teacher-profiles', {}, adminToken);
  assert.ok(
    adminProfiles.body.profiles.some(
      (p: { user_id: number; bank_name: string }) =>
        p.user_id === 2 && p.bank_name === 'National Bank',
    ),
  );

  const checkIn = await api('/teacher-attendance/check-in', { method: 'POST', body: '{}' }, teacherToken2);
  assert.equal(checkIn.status, 201);
  const checkOut = await api('/teacher-attendance/check-out', { method: 'POST', body: '{}' }, teacherToken2);
  assert.equal(checkOut.status, 200);
  assert.ok(checkOut.body.record.check_out_time);

  // 4f. Member profile update (bio, headline, location, interests) & viewing another member's profile
  const laylaToken = newLogin.body.token as string;
  const updateProfile = await api(
    '/profiles/me',
    {
      method: 'PUT',
      body: JSON.stringify({
        name: 'Layla Noor',
        headline: 'Level B2 Honor Student',
        bio: 'Love English literature and debate club.',
        location: 'Campus A',
        interests: 'English, Debate, Coding',
      }),
    },
    laylaToken,
  );
  assert.equal(updateProfile.status, 200);
  assert.equal(updateProfile.body.profile.headline, 'Level B2 Honor Student');
  assert.equal(updateProfile.body.profile.bio, 'Love English literature and debate club.');

  const publicView = await api('/profiles/5', {}, teacherToken2);
  assert.equal(publicView.status, 200);
  assert.equal(publicView.body.profile.location, 'Campus A');

  // 4g. Class workspace: update time/teacher, add student with age/specification, verify teacher isolation
  const patchClass = await api(
    '/classes/1',
    {
      method: 'PATCH',
      body: JSON.stringify({
        start_time: '08:30',
        end_time: '10:00',
        teacher_id: 2,
      }),
    },
    adminToken,
  );
  assert.equal(patchClass.status, 200);
  assert.equal(patchClass.body.classItem.start_time, '08:30');

  const addClassStudent = await api(
    '/classes/1/students',
    {
      method: 'POST',
      body: JSON.stringify({
        full_name: 'Tariq Zaki',
        age: '16',
        specification: 'IELTS Track',
        level_id: 2,
      }),
    },
    adminToken,
  );
  assert.equal(addClassStudent.status, 201);
  assert.equal(addClassStudent.body.student.age, '16');
  assert.equal(addClassStudent.body.student.specification, 'IELTS Track');

  // Appointed teacher (user 2) can open class 1
  const appointedDetail = await api('/classes/1', {}, teacherToken2);
  assert.equal(appointedDetail.status, 200);
  assert.ok(
    appointedDetail.body.students.some(
      (s: { full_name: string }) => s.full_name === 'Tariq Zaki',
    ),
  );

  // Class 3 is taught by teacher 3, so teacher 2 MUST get 403
  const otherClassDetail = await api('/classes/3', {}, teacherToken2);
  assert.equal(otherClassDetail.status, 403);

  // 4h. Monthly attendance rules (09:00-18:30, grace until 09:10, 09:11+ = late) & salary calculator
  const onTimeCheckIn = await api(
    '/teacher-attendance/check-in',
    {
      method: 'POST',
      body: JSON.stringify({
        work_date: '2026-11-14',
        check_in_time: '09:10',
      }),
    },
    teacherToken2,
  );
  assert.equal(onTimeCheckIn.status, 201);
  assert.equal(onTimeCheckIn.body.record.late_minutes, 0);

  const lateCheckIn = await api(
    '/teacher-attendance/check-in',
    {
      method: 'POST',
      body: JSON.stringify({
        work_date: '2026-11-15',
        check_in_time: '09:11',
      }),
    },
    teacherToken2,
  );
  assert.equal(lateCheckIn.status, 201);
  assert.equal(lateCheckIn.body.record.late_minutes, 11);

  const lateCheckOut = await api(
    '/teacher-attendance/check-out',
    {
      method: 'POST',
      body: JSON.stringify({ work_date: '2026-11-15', check_out_time: '18:30' }),
    },
    teacherToken2,
  );
  assert.equal(lateCheckOut.status, 200);
  assert.equal(lateCheckOut.body.record.worked_minutes, 559);

  // Set teacher 2 monthly salary ($2600 -> $100/day for 26 working days)
  const setSalRate = await api(
    '/teacher-attendance/teacher/2/salary-rate',
    {
      method: 'PUT',
      body: JSON.stringify({ monthly_salary_cents: 260000 }),
    },
    adminToken,
  );
  assert.equal(setSalRate.status, 200);

  const monthlySummary = await api(
    '/teacher-attendance/monthly-summary?month=2026-11&workingDays=26',
    {},
    adminToken,
  );
  assert.equal(monthlySummary.status, 200);
  const omarSummary = monthlySummary.body.summaries.find(
    (s: { teacher_id: number }) => s.teacher_id === 2,
  );
  assert.ok(omarSummary);
  assert.equal(omarSummary.days_present, 2);
  assert.equal(omarSummary.days_absent, 24);
  assert.equal(omarSummary.days_late, 1);
  assert.equal(omarSummary.total_late_minutes, 11);
  assert.equal(omarSummary.daily_rate_cents, 10000);
  assert.equal(omarSummary.earned_by_days_cents, 20000);
  assert.ok(omarSummary.late_deduction_cents > 0);
  assert.ok(omarSummary.net_calculated_salary_cents < 20000);

  // 4i. Individual student homework (shared only with student 1, not whole class)
  const indivHw = await api(
    '/homework',
    {
      method: 'POST',
      body: JSON.stringify({
        class_id: 1,
        target_student_id: 1,
        title: 'Private Grammar Practice',
        due_date: '2026-12-22',
      }),
    },
    teacherToken2,
  );
  assert.equal(indivHw.status, 201);
  const teacherHwList = await api('/homework?classId=1', {}, teacherToken2);
  const createdIndiv = teacherHwList.body.homework.find(
    (h: { title: string }) => h.title === 'Private Grammar Practice',
  );
  assert.ok(createdIndiv);
  assert.equal(createdIndiv.target_student_id, 1);
  assert.equal(createdIndiv.submissions.length, 1);
  assert.equal(createdIndiv.submissions[0].student_id, 1);

  // 4j. Private 7-skill draggable progress report + parent-student linking privacy
  const saveSkills = await api(
    '/students/1/skill-progress',
    {
      method: 'PUT',
      body: JSON.stringify({
        record_label: 'Week 1 Dec',
        items: [
          { category: 'speaking', rating: 6, comment: 'Very confident presenter' },
          { category: 'reading', rating: 5, comment: 'Strong comprehension' },
          { category: 'writing', rating: 4, comment: 'Watch essay structure' },
          { category: 'listening', rating: 5, comment: 'Follows native speed well' },
          { category: 'vocabulary', rating: 4, comment: 'Expanding academic words' },
          { category: 'homework', rating: 6, comment: 'Always on time' },
          { category: 'behaviour', rating: 6, comment: 'Respectful and helpful' },
        ],
      }),
    },
    teacherToken2,
  );
  assert.equal(saveSkills.status, 200);
  assert.equal(saveSkills.body.skillProgress.length, 7);
  assert.equal(saveSkills.body.progressRecords.length, 1);
  assert.equal(saveSkills.body.progressRecords[0].record_label, 'Week 1 Dec');
  assert.equal(saveSkills.body.progressRecords[0].skills.length, 7);

  // Student 1 (Layla) can see her own private skill progress
  const laylaOwn = await api('/students/1/skill-progress', {}, laylaToken);
  assert.equal(laylaOwn.status, 200);
  const speakingRow = laylaOwn.body.skillProgress.find(
    (s: { category: string }) => s.category === 'speaking',
  );
  assert.equal(speakingRow.rating, 6);
  assert.equal(speakingRow.comment, 'Very confident presenter');

  // Student 1 CANNOT view Student 2's private skill progress (403)
  const laylaOther = await api('/students/2/skill-progress', {}, laylaToken);
  assert.equal(laylaOther.status, 403);

  // Parent account links to Tariq Zaki using student_code and can view his progress
  const parentLogin = await api('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'parent.hassan@academy.edu', password: 'academy123' }),
  });
  const parentToken = parentLogin.body.token as string;
  const tariqId = Number(addClassStudent.body.student.id);
  const tariqCode = String(addClassStudent.body.student.student_code);

  const beforeLink = await api(`/students/${tariqId}/skill-progress`, {}, parentToken);
  assert.equal(beforeLink.status, 403);

  const linkRes = await api(
    '/parents/link-student',
    { method: 'POST', body: JSON.stringify({ student_code: tariqCode }) },
    parentToken,
  );
  assert.equal(linkRes.status, 200);

  const afterLink = await api(`/students/${tariqId}/skill-progress`, {}, parentToken);
  assert.equal(afterLink.status, 200);

  // 4k. Multi-teacher class assignment (teachers 2 & 3 can see it, teacher 4 gets 403)
  const coClass = await api(
    '/classes',
    {
      method: 'POST',
      body: JSON.stringify({
        title: 'Co-Taught Speaking Club',
        subject: 'English',
        level_id: 6,
        teacher_ids: [2, 3],
        schedule_days: 'Tue, Thu',
        start_time: '15:00',
        end_time: '16:30',
      }),
    },
    adminToken,
  );
  assert.equal(coClass.status, 201);
  assert.deepEqual(coClass.body.classItem.teacher_ids, [2, 3]);
  const coClassId = Number(coClass.body.classItem.id);

  // Teacher 2 can access
  const t2Co = await api(`/classes/${coClassId}`, {}, teacherToken2);
  assert.equal(t2Co.status, 200);

  // Teacher 3 (co-teacher) can access
  const t3Login = await api('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'elena@academy.edu', password: 'academy123' }),
  });
  const t3Co = await api(`/classes/${coClassId}`, {}, t3Login.body.token as string);
  assert.equal(t3Co.status, 200);

  // Teacher 4 (NOT assigned) gets 403
  const t4Login = await api('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'tariq@academy.edu', password: 'academy123' }),
  });
  const t4Co = await api(`/classes/${coClassId}`, {}, t4Login.body.token as string);
  assert.equal(t4Co.status, 403);

  // 4l. Security & Sanitization: strip <script> tags, reject javascript: URLs, block .html uploads
  const xssProfile = await api(
    '/profiles/me',
    {
      method: 'PUT',
      body: JSON.stringify({
        name: 'Layla Noor',
        bio: 'Hello <script>alert("xss")</script>world',
        social_link: 'javascript:alert(1)',
      }),
    },
    laylaToken,
  );
  assert.equal(xssProfile.status, 200);
  assert.equal(xssProfile.body.profile.bio, 'Hello world');
  assert.equal(xssProfile.body.profile.social_link, '');

  const badForm = new FormData();
  badForm.append('title', 'Malicious HTML');
  badForm.append('file', new Blob(['<script>alert(1)</script>'], { type: 'text/html' }), 'evil.html');
  const badUpload = await fetch(`${baseUrl}/documents`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: badForm,
  });
  assert.equal(badUpload.status, 400);
  assert.equal(badUpload.headers.get('x-content-type-options'), 'nosniff');

  // 5. Demo reset clears demo students while keeping current admin
  const resetRes = await api('/admin/reset-demo-data', { method: 'POST' }, adminToken);
  assert.equal(resetRes.status, 200);

  const studentsAfter = await api('/students', {}, adminToken);
  assert.equal(studentsAfter.body.students.length, 1);
  assert.equal(studentsAfter.body.students[0].full_name, 'Tariq Zaki');
});
