
const express = require('express');
const router = express.Router();

const { protect, authorize } = require('../middleware/auth');

const leaveController = require('../controllers/leaveController');

// All leave routes require authentication
router.use(protect);

// Employee / Team Lead: Apply for leave
router.post(
  '/apply',
  authorize('employee', 'team_lead'),
  leaveController.applyForLeave
);

// Employee / Team Lead: View own leave applications
router.get(
  '/my',
  authorize('employee', 'team_lead'),
  leaveController.listMyLeaves
);

// Admin: View all leave applications
router.get(
  '/',
  authorize('admin'),
  leaveController.listAllLeaves
);

// Admin: Approve or reject leave
router.patch(
  '/:id/review',
  authorize('admin'),
  leaveController.reviewLeave
);

module.exports = router;
