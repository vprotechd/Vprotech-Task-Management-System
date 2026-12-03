
const mongoose = require('mongoose');

const leaveSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    leaveType: {
      type: String,
      enum: ['casual', 'sick', 'emergency', 'paid', 'unpaid'],
      required: true,
    },

    startDate: {
      type: Date,
      required: function () {
        return !['sick', 'emergency'].includes(this.leaveType);
      },
    },

    endDate: {
      type: Date,
      required: function () {
        return !['sick', 'emergency'].includes(this.leaveType);
      },
    },

    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },

    // Extra reason - only used (and required) for sick / emergency leave.
    emergencySickReason: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1000,
      required: function () {
        return ['sick', 'emergency'].includes(this.leaveType);
      },
    },

    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
    },

    appliedAt: {
      type: Date,
      default: Date.now,
    },

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    reviewedAt: {
      type: Date,
      default: null,
    },

    adminRemarks: {
      type: String,
      default: '',
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

leaveSchema.index({ employee: 1, startDate: 1 });

module.exports = mongoose.model('Leave', leaveSchema);
