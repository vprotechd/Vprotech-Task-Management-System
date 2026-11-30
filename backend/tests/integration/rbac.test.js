process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
const { connect, closeDatabase, clearDatabase } = require('./setup');
const { createDepartment, createUser, loginAs, request, app } = require('./helpers');
const DailyTaskReport = require('../../models/DailyTaskReport');

beforeAll(async () => { await connect(); });
afterEach(async () => { await clearDatabase(); });
afterAll(async () => { await closeDatabase(); });

describe('Role-based access control', () => {
  test('an employee cannot list users (admin/team_lead only route)', async () => {
    await createUser({ role: 'employee', email: 'emp@test.com' });
    const token = await loginAs('emp@test.com');

    const res = await request(app).get('/api/users').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  test('an employee cannot access the admin-only dashboard', async () => {
    await createUser({ role: 'employee', email: 'emp2@test.com' });
    const token = await loginAs('emp2@test.com');

    const res = await request(app).get('/api/dashboard/admin').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  test('a team lead cannot access another team lead\'s employee record', async () => {
    const dept = await createDepartment();
    const tlA = await createUser({ role: 'team_lead', email: 'tlA@test.com', department: dept._id });
    const tlB = await createUser({ role: 'team_lead', email: 'tlB@test.com', department: dept._id });
    const empUnderB = await createUser({ role: 'employee', email: 'empB@test.com', department: dept._id, teamLead: tlB._id });

    const tokenA = await loginAs('tlA@test.com');
    const res = await request(app).get(`/api/users/${empUnderB._id}`).set('Authorization', `Bearer ${tokenA}`);
    expect(res.status).toBe(403);
  });

  test('a team lead CAN access their own employee\'s record', async () => {
    const dept = await createDepartment();
    const tl = await createUser({ role: 'team_lead', email: 'tl2@test.com', department: dept._id });
    const emp = await createUser({ role: 'employee', email: 'emp3@test.com', department: dept._id, teamLead: tl._id });

    const token = await loginAs('tl2@test.com');
    const res = await request(app).get(`/api/users/${emp._id}`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
  });

  test('a team lead can only list and approve reports for employees assigned to them', async () => {
    const dept = await createDepartment();
    const leadA = await createUser({ role: 'team_lead', email: 'lead-a@test.com', department: dept._id });
    const leadB = await createUser({ role: 'team_lead', email: 'lead-b@test.com', department: dept._id });
    const employeeA = await createUser({ role: 'employee', email: 'employee-a@test.com', department: dept._id, teamLead: leadA._id });
    const employeeB = await createUser({ role: 'employee', email: 'employee-b@test.com', department: dept._id, teamLead: leadB._id });
    const taskDate = new Date('2026-11-29T00:00:00.000Z');
    const reportA = await DailyTaskReport.create({
      employee: employeeA._id,
      department: dept._id,
      teamLead: leadA._id,
      taskDate,
      status: 'morning_submitted',
      morning: {
        tasks: [{ title: 'Lead A task', estimatedTimeMinutes: 60 }],
        submittedAt: new Date(),
      },
    });
    // Simulate a stale report assignment after the employee changes team leads.
    const reportB = await DailyTaskReport.create({
      employee: employeeB._id,
      department: dept._id,
      teamLead: leadA._id,
      taskDate,
      status: 'morning_submitted',
      morning: {
        tasks: [{ title: 'Lead B task', estimatedTimeMinutes: 60 }],
        submittedAt: new Date(),
      },
    });
    const tokenA = await loginAs('lead-a@test.com');
    const tokenB = await loginAs('lead-b@test.com');

    const listA = await request(app)
      .get('/api/tasks')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(listA.status).toBe(200);
    expect(listA.body.data.reports.map((report) => String(report.employee._id)))
      .toContain(String(employeeA._id));
    expect(listA.body.data.reports.map((report) => String(report.employee._id)))
      .not.toContain(String(employeeB._id));
    expect(listA.body.data.reports.map((report) => String(report._id)))
      .toContain(String(reportA._id));
    expect(listA.body.data.reports.map((report) => String(report._id)))
      .not.toContain(String(reportB._id));

    const forbiddenReview = await request(app)
      .patch(`/api/tasks/${reportB._id}/review`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ action: 'approved' });
    expect(forbiddenReview.status).toBe(403);

    const allowedReview = await request(app)
      .patch(`/api/tasks/${reportB._id}/review`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ action: 'approved' });
    expect(allowedReview.status).toBe(200);
    expect(allowedReview.body.data.report.employee.toString()).toBe(String(employeeB._id));
  });

  test('any authenticated user can view/edit their OWN profile via /users/:id (self-service fix)', async () => {
    const tl = await createUser({ role: 'team_lead', email: 'tl3@test.com' });
    const token = await loginAs('tl3@test.com');

    const getRes = await request(app).get(`/api/users/${tl._id}`).set('Authorization', `Bearer ${token}`);
    expect(getRes.status).toBe(200);

    const patchRes = await request(app)
      .patch(`/api/users/${tl._id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ phone: '9998887777' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.user.phone).toBe('9998887777');
  });

  test('only admin can reactivate a deactivated user', async () => {
    const dept = await createDepartment();
    const tl = await createUser({ role: 'team_lead', email: 'tl4@test.com', department: dept._id });
    const emp = await createUser({ role: 'employee', email: 'emp4@test.com', department: dept._id, teamLead: tl._id });
    emp.status = 'inactive';
    await emp.save();

    const tlToken = await loginAs('tl4@test.com');
    const forbidden = await request(app).patch(`/api/users/${emp._id}/reactivate`).set('Authorization', `Bearer ${tlToken}`);
    expect(forbidden.status).toBe(403);

    const admin = await createUser({ role: 'admin', email: 'admin1@test.com' });
    const adminToken = await loginAs('admin1@test.com');
    const allowed = await request(app).patch(`/api/users/${emp._id}/reactivate`).set('Authorization', `Bearer ${adminToken}`);
    expect(allowed.status).toBe(200);
  });
});
