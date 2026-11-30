process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
const { connect, closeDatabase, clearDatabase } = require('./setup');
const { createDepartment, createUser, loginAs, approveMorning, request, app } = require('./helpers');
const DailyTaskReport = require('../../models/DailyTaskReport');

beforeAll(async () => { await connect(); });
afterEach(async () => { await clearDatabase(); });
afterAll(async () => { await closeDatabase(); });

const DATE = '2026-08-17';
const DETAIL_A = 'Built the login API.\nFixed 3 validation bugs and deployed to staging.';

async function setup() {
  const dept = await createDepartment();
  const tl = await createUser({ role: 'team_lead', email: 'tl@test.com', department: dept._id });
  const emp = await createUser({ role: 'employee', email: 'emp@test.com', department: dept._id, teamLead: tl._id });
  return { dept, tl, emp };
}

async function submitMorning(token, date = DATE) {
  const res = await request(app)
    .post('/api/tasks/morning')
    .set('Authorization', `Bearer ${token}`)
    .send({ date, tasks: [{ title: 'Task A', estimatedTimeMinutes: 60 }, { title: 'Task B', estimatedTimeMinutes: 30 }], submit: true });
  expect(res.status).toBe(200);
  const tasks = res.body.data.report.morning.tasks;
  tasks.reportId = res.body.data.report._id;
  return tasks;
}

const evening = (token, tasks, submit = true, date = DATE) =>
  request(app).post('/api/tasks/evening').set('Authorization', `Bearer ${token}`).send({ date, tasks, submit });

describe.each([
  ['employee', 'emp@test.com'],
  ['team_lead', 'tl@test.com'],
])('Completed Tasks in Detail (%s)', (role, email) => {
  test('is saved per task, linked by taskRef, and persists across reads / re-login', async () => {
    await setup();
    let token = await loginAs(email);
    const [a, b] = await submitMorning(token);
    if (role === 'employee') await approveMorning((await DailyTaskReport.findOne({ employee: (await require('../../models/User').findOne({ email }))._id }))._id);

    const res = await evening(token, [
      { taskRef: a._id, status: 'Completed', completionPercentage: 100, actualTimeSpentMinutes: 60, completedTasksDetail: `  ${DETAIL_A}  ` },
      { taskRef: b._id, status: 'Not Completed', completionPercentage: 0, actualTimeSpentMinutes: 0 },
    ]);
    expect(res.status).toBe(200);
    expect(res.body.data.report.evening.tasks[0].completedTasksDetail).toBe(DETAIL_A);
    expect(res.body.data.report.evening.tasks[1].completedTasksDetail).toBe('');

    // "log out and back in": brand-new token, fresh read from the DB
    token = await loginAs(email);
    const day = await request(app).get('/api/tasks/day').query({ date: DATE }).set('Authorization', `Bearer ${token}`);
    const ev = day.body.data.report.evening.tasks;
    expect(String(ev[0].taskRef)).toBe(String(a._id));
    expect(ev[0].completedTasksDetail).toBe(DETAIL_A);

    // history list + single record
    const me = (await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`)).body.data;
    const myId = (me.user || me)._id;
    const list = await request(app).get('/api/tasks').query(role === 'team_lead' ? { employeeId: myId } : {}).set('Authorization', `Bearer ${token}`);
    expect(list.status).toBe(200);
    expect(list.body.data.reports).toHaveLength(1);
    const one = await request(app).get(`/api/tasks/${list.body.data.reports[0]._id}`).set('Authorization', `Bearer ${token}`);
    expect(one.status).toBe(200);
    expect(one.body.data.report.evening.tasks[0].completedTasksDetail).toBe(DETAIL_A);
  });

  test('re-submitting updates the same record (no duplicates) and keeps the detail', async () => {
    await setup();
    const token = await loginAs(email);
    const [a] = await submitMorning(token);
    if (role === 'employee') await approveMorning((await DailyTaskReport.findOne({ employee: (await require('../../models/User').findOne({ email }))._id }))._id);
    const base = { taskRef: a._id, status: 'Completed', completionPercentage: 100, actualTimeSpentMinutes: 60 };

    expect((await evening(token, [{ ...base, completedTasksDetail: 'first' }])).status).toBe(200);
    expect((await evening(token, [{ ...base, completedTasksDetail: 'second version' }])).status).toBe(200);

    const reports = await DailyTaskReport.find({});
    expect(reports).toHaveLength(1);
    expect(reports[0].evening.tasks).toHaveLength(1);
    expect(reports[0].evening.tasks[0].completedTasksDetail).toBe('second version');
  });

  test('empty / missing detail is accepted (stored as empty string); invalid values are rejected', async () => {
    await setup();
    const token = await loginAs(email);
    const [a] = await submitMorning(token);
    if (role === 'employee') await approveMorning((await DailyTaskReport.findOne({ employee: (await require('../../models/User').findOne({ email }))._id }))._id);
    const base = { taskRef: a._id, status: 'Completed', completionPercentage: 100, actualTimeSpentMinutes: 60 };

    const missing = await evening(token, [base], false);
    expect(missing.status).toBe(200);
    expect(missing.body.data.report.evening.tasks[0].completedTasksDetail).toBe('');

    const nul = await evening(token, [{ ...base, completedTasksDetail: null }], false);
    expect(nul.status).toBe(200);

    const bad = await evening(token, [{ ...base, completedTasksDetail: 123 }], false);
    expect(bad.status).toBe(400);

    const tooLong = await evening(token, [{ ...base, completedTasksDetail: 'x'.repeat(5001) }], false);
    expect(tooLong.status).toBe(400);
  });
});

test('a team lead only sees own records with ?employeeId=self; employees cannot read others', async () => {
  const { dept, tl } = await setup();
  const tlToken = await loginAs('tl@test.com');
  const empToken = await loginAs('emp@test.com');
  const [t1] = await submitMorning(tlToken);
  const [e1] = await submitMorning(empToken);
  const User = require('../../models/User');
  const employee = await User.findOne({ email: 'emp@test.com' });
  const employeeReport = await DailyTaskReport.findOne({ employee: employee._id });
  await approveMorning(employeeReport._id);
  await evening(tlToken, [{ taskRef: t1._id, status: 'Completed', completionPercentage: 100, actualTimeSpentMinutes: 10, completedTasksDetail: 'TL work' }]);
  await evening(empToken, [{ taskRef: e1._id, status: 'Completed', completionPercentage: 100, actualTimeSpentMinutes: 10, completedTasksDetail: 'EMP work' }]);

  const own = await request(app).get('/api/tasks').query({ employeeId: String(tl._id) }).set('Authorization', `Bearer ${tlToken}`);
  expect(own.body.data.reports).toHaveLength(1);
  expect(own.body.data.reports[0].evening.tasks[0].completedTasksDetail).toBe('TL work');

  const empList = await request(app).get('/api/tasks').set('Authorization', `Bearer ${empToken}`);
  expect(empList.body.data.reports).toHaveLength(1);
  expect(empList.body.data.reports[0].evening.tasks[0].completedTasksDetail).toBe('EMP work');
  void dept;
});
