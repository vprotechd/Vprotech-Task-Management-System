
const mongoose = require('mongoose');

const Leave = require('../models/Leave');
const User = require('../models/User');

const { notify } = require('../services/notificationService');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/apiError');
const { sendSuccess } = require('../utils/apiResponse');


// Roles that are allowed to apply for leave (admin approves).
const LEAVE_APPLICANT_ROLES = ['employee', 'team_lead'];

// Leave types that need an extra reason from the applicant.
const REASON_REQUIRED_TYPES = ['sick', 'emergency'];

const LEAVE_TYPE_LABELS = {
  casual: 'Casual Leave',
  sick: 'Sick Leave',
  emergency: 'Emergency Leave',
  paid: 'Paid Leave',
  unpaid: 'Unpaid Leave',
};

/* ============================================================
   APPLY FOR LEAVE - EMPLOYEE / TEAM LEAD
============================================================ */

exports.applyForLeave = asyncHandler(async (req, res) => {

  const {
    leaveType,
    startDate,
    endDate,
    reason,
    emergencySickReason,
  } = req.body;

  // Only employees and team leads can apply
  if (!LEAVE_APPLICANT_ROLES.includes(req.user.role)) {
    throw new ApiError(
      403,
      'Only employees and team leads can apply for leave.'
    );
  }

  // Required fields
  if (!leaveType || !reason?.trim()) {
    throw new ApiError(
      400,
      'Please provide all required leave details.'
    );
  }

  // Validate leave type
  const allowedTypes = [
    'casual',
    'sick',
    'emergency',
    'paid',
    'unpaid',
  ];

  if (!allowedTypes.includes(leaveType)) {
    throw new ApiError(
      400,
      'Invalid leave type.'
    );
  }

  // Sick / emergency leave needs its own reason
  const needsSpecialReason = REASON_REQUIRED_TYPES.includes(leaveType);
  const specialReason =
    typeof emergencySickReason === 'string' ? emergencySickReason.trim() : '';

  if (needsSpecialReason && !specialReason) {
    throw new ApiError(
      400,
      `Please provide the reason for your ${LEAVE_TYPE_LABELS[leaveType].toLowerCase()}.`
    );
  }

  if (specialReason.length > 1000) {
    throw new ApiError(
      400,
      'Emergency / sick leave reason cannot exceed 1000 characters.'
    );
  }

  const hasStartDate = Boolean(startDate);
  const hasEndDate = Boolean(endDate);
  const datesRequired = !needsSpecialReason;

  if (
    (datesRequired && (!hasStartDate || !hasEndDate)) ||
    (hasStartDate !== hasEndDate)
  ) {
    throw new ApiError(
      400,
      datesRequired
        ? 'Please provide both leave dates.'
        : 'Please provide both leave dates or leave both blank.'
    );
  }

  let leaveStart;
  let leaveEnd;

  if (hasStartDate && hasEndDate) {
    // Parse dates
    const start = new Date(startDate);
    const end = new Date(endDate);

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime())
    ) {
      throw new ApiError(400, 'Invalid leave dates.');
    }

    // Normalize calendar dates to avoid time-of-day errors
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    leaveStart = new Date(start);
    leaveStart.setHours(0, 0, 0, 0);

    leaveEnd = new Date(end);
    leaveEnd.setHours(0, 0, 0, 0);

    // Leave must be in future
    if (leaveStart <= today) {
      throw new ApiError(
        400,
        'Leave start date must be in the future.'
      );
    }

    // End date must not be before start date
    if (leaveEnd < leaveStart) {
      throw new ApiError(
        400,
        'Leave end date cannot be before start date.'
      );
    }

    // 10-day advance notice rule
    const minimumNoticeDate = new Date(today);
    minimumNoticeDate.setDate(
      minimumNoticeDate.getDate() + 10
    );

    if (leaveStart < minimumNoticeDate) {
      throw new ApiError(
        400,
        'Leave must be applied at least 10 days in advance.'
      );
    }

    // Check if employee already has a pending or approved
    // leave application for overlapping dates.
    const existingLeave = await Leave.findOne({
      employee: req.user._id,
      status: { $in: ['pending', 'approved'] },
      startDate: { $lte: leaveEnd },
      endDate: { $gte: leaveStart },
    });

    if (existingLeave) {
      throw new ApiError(
        409,
        'You already have a pending or approved leave for these dates.'
      );
    }
  }

  // Create leave application
  const leave = await Leave.create({
    employee: req.user._id,
    leaveType,
    reason: reason.trim(),
    emergencySickReason: needsSpecialReason ? specialReason : '',
    status: 'pending',
    ...(leaveStart && { startDate: leaveStart, endDate: leaveEnd }),
  });

  // Notify admin users
  const admins = await User.find({
    role: 'admin',
    status: 'active',
  }).select('_id');

  await Promise.all(
    admins.map((admin) =>
      notify({
        recipient: admin._id,
        message: `${req.user.fullName}${
          req.user.role === 'team_lead' ? ' (Team Lead)' : ''
        } has applied for ${LEAVE_TYPE_LABELS[leaveType]}.${
          needsSpecialReason ? ' Please review the reason provided.' : ''
        }`,
        type: 'leave_applied',
        relatedRecord: leave._id,
        relatedModel: 'Leave',
        sender: req.user._id,
      })
    )
  );

  return sendSuccess(
    res,
    201,
    'Leave application submitted successfully.',
    leave
  );

});


/* ============================================================
   MY LEAVES - EMPLOYEE / TEAM LEAD
============================================================ */

exports.listMyLeaves = asyncHandler(async (req, res) => {

  if (!LEAVE_APPLICANT_ROLES.includes(req.user.role)) {
    throw new ApiError(
      403,
      'Only employees and team leads can access this route.'
    );
  }

  const leaves = await Leave.find({
    employee: req.user._id,
  })
    .sort({ createdAt: -1 })
    .populate('reviewedBy', 'fullName email');

  return sendSuccess(
    res,
    200,
    'Your leave applications fetched successfully.',
    leaves
  );

});


/* ============================================================
   ALL LEAVES - ADMIN
============================================================ */

exports.listAllLeaves = asyncHandler(async (req, res) => {

  const { status } = req.query;

  const filter = {};

  if (status) {
    const allowedStatuses = [
      'pending',
      'approved',
      'rejected',
    ];

    if (!allowedStatuses.includes(status)) {
      throw new ApiError(
        400,
        'Invalid leave status.'
      );
    }

    filter.status = status;
  }

  const leaves = await Leave.find(filter)
    .populate(
      'employee',
      'fullName employeeCode email department designation role profileImage'
    )
    .populate(
      'reviewedBy',
      'fullName'
    )
    .sort({ createdAt: -1 });

  return sendSuccess(
    res,
    200,
    'Leave applications fetched successfully.',
    leaves
  );

});


/* ============================================================
   APPROVE / REJECT LEAVE - ADMIN
============================================================ */

exports.reviewLeave = asyncHandler(async (req, res) => {

  const { id } = req.params;
  const { status, adminRemarks = '' } = req.body;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid leave ID.');
  }

  if (!['approved', 'rejected'].includes(status)) {
    throw new ApiError(
      400,
      'Status must be approved or rejected.'
    );
  }

  const leave = await Leave.findById(id);

  if (!leave) {
    throw new ApiError(
      404,
      'Leave application not found.'
    );
  }

  if (leave.status !== 'pending') {
    throw new ApiError(
      400,
      'This leave application has already been reviewed.'
    );
  }

  leave.status = status;
  leave.adminRemarks = adminRemarks.trim();
  leave.reviewedBy = req.user._id;
  leave.reviewedAt = new Date();

  await leave.save();

  // Notify employee
  await notify({
    recipient: leave.employee,
    message: `Your ${LEAVE_TYPE_LABELS[leave.leaveType] || 'leave'} application has been ${status}.`,
    type: `leave_${status}`,
    relatedRecord: leave._id,
    relatedModel: 'Leave',
  });

  return sendSuccess(
    res,
    200,
    `Leave ${status} successfully.`,
    leave
  );


});
