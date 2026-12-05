const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/auth');
const ctrl = require('../controllers/notificationController');

router.use(protect);

// Static/admin-only routes registered before the '/:id/read' param route
// so 'announcements' and 'unread-count' are never swallowed by :id.
router.get('/unread-count', ctrl.getUnreadCount);
router.post('/announcement', authorize('admin'), ctrl.createAnnouncement);
router.get('/announcements', authorize('admin'), ctrl.listAnnouncements);

// Team Lead announcements (own team). 'mine' / 'team' are registered before
// the ':id' routes so they are never swallowed by the param.
router.post('/announcements/team', authorize('team_lead'), ctrl.createTeamAnnouncement);
router.get('/announcements/mine', authorize('team_lead', 'admin'), ctrl.listMyAnnouncements);
router.get('/announcements/:id', ctrl.getAnnouncement);
router.put('/announcements/:id', authorize('team_lead', 'admin'), ctrl.updateAnnouncement);
router.delete('/announcements/:id', authorize('team_lead', 'admin'), ctrl.deleteAnnouncement);

router.get('/', ctrl.listMyNotifications);
router.patch('/read-all', ctrl.markAllAsRead);
router.patch('/:id/read', ctrl.markAsRead);

module.exports = router;
