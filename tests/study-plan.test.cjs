const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function localDateAfter(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function loadAssistant(responsePayload, conflictAt = '') {
  const data = {
    subjects: [{ id: 'math-id', name: 'Math', nameAr: 'رياضيات' }],
    schedule: {},
    lessons: [],
    hobbies: [],
    tasks: [],
    exams: [],
    studySessions: [],
  };
  const window = {
    i18n: { currentLang: 'en' },
    storage: { getAll: () => data },
    recurrence: { normalizeRecurrence: item => item.recurrence },
    scheduler: {
      checkConflict: ({ start }) => ({ conflict: start === conflictAt }),
    },
  };
  const context = {
    window,
    document: { readyState: 'loading', addEventListener() {} },
    localStorage: { getItem: () => null },
    sessionStorage: { getItem: () => null, setItem() {} },
    AbortController,
    setTimeout,
    clearTimeout,
    fetch: async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => responsePayload,
    }),
    console,
  };
  vm.createContext(context);
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, '..', 'js', 'ai-assistant.js'), 'utf8'),
    context
  );
  return { assistant: window.aiAssistant, data };
}

test('AI plan sessions are tied to the matching exam and validated against its date', async () => {
  const firstStudyDay = localDateAfter(1);
  const examDate = localDateAfter(4);
  const { assistant, data } = loadAssistant({
    rawText: JSON.stringify({
      tasks: [
        {
          title: 'Review algebra chapter 2',
          day: firstStudyDay,
          start_time: '15:30',
          duration_minutes: 45,
          subject: 'Math',
          exam_id: 'math-exam',
        },
        {
          title: 'Too late to prepare',
          day: examDate,
          start_time: '10:00',
          duration_minutes: 30,
          subject: 'Math',
          exam_id: 'math-exam',
        },
        {
          title: 'Conflicting session',
          day: firstStudyDay,
          start_time: '18:00',
          duration_minutes: 30,
          subject: 'Math',
          exam_id: 'math-exam',
        },
        {
          title: 'Session during another exam',
          day: firstStudyDay,
          start_time: '17:00',
          duration_minutes: 45,
          subject: 'Math',
          exam_id: 'math-exam',
        },
      ],
      exams: [],
    }),
  }, '18:00');
  data.exams.push({ id: 'physics-exam', date: firstStudyDay, time: '17:30' });

  const result = await assistant.generateExamStudyPlan([{
    id: 'math-exam',
    subjectId: 'math-id',
    date: examDate,
    time: '09:00',
    importance: 3,
  }]);

  assert.equal(result.sessions.length, 1);
  assert.equal(result.sessions[0].examId, 'math-exam');
  assert.equal(result.sessions[0].subjectId, 'math-id');
  assert.equal(result.sessions[0].title, 'Review algebra chapter 2');
  assert.equal(result.sessions[0].end, '16:15');
  assert.equal(result.sessions[0].durationMinutes, 45);
});

test('AI plan generation rejects sessions that do not match an exam subject', async () => {
  const { assistant } = loadAssistant({
    rawText: JSON.stringify({
      tasks: [{
        title: 'Review physics',
        day: localDateAfter(1),
        start_time: '15:30',
        duration_minutes: 45,
        subject: 'Physics',
        exam_id: 'math-exam',
      }],
      exams: [],
    }),
  });

  await assert.rejects(
    assistant.generateExamStudyPlan([{
      id: 'math-exam',
      subjectId: 'math-id',
      date: localDateAfter(4),
    }]),
    { message: 'NO_VALID_STUDY_SESSIONS' }
  );
});

test('AI schedule context includes each weekday-specific lesson time', () => {
  const { assistant, data } = loadAssistant({ rawText: '{"tasks":[],"exams":[]}' });
  data.lessons.push({
    id: 'lesson-1',
    subjectId: 'math-id',
    day: 'monday',
    start: '16:00',
    end: '17:00',
    recurrence: {
      freq: 'weekly',
      byDay: ['monday', 'wednesday'],
      timesByDay: {
        monday: { start: '16:00', end: '17:00' },
        wednesday: { start: '18:00', end: '19:30' },
      },
    },
  });

  const context = JSON.parse(JSON.stringify(assistant.getScheduleContext()));
  assert.deepEqual(
    context.weekly_lessons.map(({ day, start, end }) => ({ day, start, end })),
    [
      { day: 'monday', start: '16:00', end: '17:00' },
      { day: 'wednesday', start: '18:00', end: '19:30' },
    ]
  );
});
