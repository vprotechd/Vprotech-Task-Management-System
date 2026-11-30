process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
const { connect, closeDatabase, clearDatabase } = require('./setup');
const { createDepartment, createUser, loginAs, approveMorning, request, app } = require('./helpers');

beforeAll(async () => { await connect(); });
afterEach(async () => { await clearDatabase(); });
afterAll(async () => { await closeDatabase(); });

const DATE = '2026-08-17';
const NUMBERED = 'Task 1: Develop login API\nTask 2: Fix dashboard bug\nTask 3: Team stand-up';

async function setup() {
  const dept = await createDepartment();
  const tl = await createUser({ role: 'team_lead', email: 'tl@test.com', department: dept._id });
  await createUser({ role: 'employee', email: 'emp@test.com', department: dept._id, teamLead: tl._id });
}

describe.each([['emp@test.com', 'employee'], ['tl@test.com', 'team lead']])(
  'Single-column numbered morning task (%s / %s)',
  (email) => {
    test('multiple numbered tasks in one column are stored and shown in evening exactly as entered', async () => {
      await setup();
      const token = await loginAs(email);

      const morning = await request(app)
        .post('/api/tasks/morning')
        .set('Authorization', `Bearer ${token}`)
        .send({
          date: DATE,
          tasks: [{
            title: NUMBERED,
            priority: 'High',
            priorityTask: 'Task 2: Fix dashboard bug',
            estimatedTimeMinutes: 180,
          }],
          submit: true,
        });

      expect(morning.status).toBe(200);
      const tasks = morning.body.data.report.morning.tasks;
      if (email === 'emp@test.com') await approveMorning(morning.body.data.report._id);
      expect(tasks).toHaveLength(1);
      expect(tasks[0].title).toBe(NUMBERED);
      expect(tasks[0].priorityTask).toBe('Task 2: Fix dashboard bug');

      const day = await request(app)
        .get('/api/tasks/day')
        .query({ date: DATE })
        .set('Authorization', `Bearer ${token}`);
      expect(day.status).toBe(200);
      expect(day.body.data.report.morning.tasks[0].title).toBe(NUMBERED);
      expect(day.body.data.report.morning.tasks[0].priorityTask).toBe('Task 2: Fix dashboard bug');

      const evening = await request(app)
        .post('/api/tasks/evening')
        .set('Authorization', `Bearer ${token}`)
        .send({
          date: DATE,
          tasks: [{ taskRef: tasks[0]._id, status: 'Completed', completionPercentage: 100, actualTimeSpentMinutes: 170 }],
        });
      expect(evening.status).toBe(200);
      expect(evening.body.data.report.status).toBe('evening_submitted');
      expect(evening.body.data.report.morning.tasks[0].title).toBe(NUMBERED);
    });
  }
);
