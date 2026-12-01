const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { uploadProfileImage } = require('../middleware/upload');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/apiError');
const { sendSuccess } = require('../utils/apiResponse');
const User = require('../models/User');
const ProfileImage = require('../models/ProfileImage');
const mongoose = require('mongoose');

// GET /api/uploads/profile-image/:userId - public image stream.
// It has to be public because <img> tags cannot send the Authorization
// header. This makes a user's profile picture visible to every other
// employee, team lead and admin.
router.get(
  '/profile-image/:userId',
  asyncHandler(async (req, res) => {
    const { userId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      throw new ApiError(404, 'Image not found.');
    }

    const image = await ProfileImage.findOne({ user: userId });
    if (!image) throw new ApiError(404, 'Image not found.');

    res.set({
      'Content-Type': image.contentType,
      'Cache-Control': 'public, max-age=86400',
      // Frontend and backend are usually on different domains.
      'Cross-Origin-Resource-Policy': 'cross-origin',
    });
    res.send(image.data);
  })
);

router.use(protect);

// POST /api/uploads/profile-image - the caller's own profile image only.
router.post(
  '/profile-image',
  asyncHandler(async (req, res, next) => {
    uploadProfileImage(req, res, async (err) => {
      if (err) return next(err instanceof ApiError ? err : new ApiError(400, err.message));
      if (!req.file) return next(new ApiError(400, 'No file uploaded.'));

      try {
        await ProfileImage.findOneAndUpdate(
          { user: req.user._id },
          { contentType: req.file.mimetype, data: req.file.buffer },
          { upsert: true, new: true, setDefaultsOnInsert: true }
        );

        // "?v=" busts the browser cache when the picture is replaced.
        const imagePath = `/api/uploads/profile-image/${req.user._id}?v=${Date.now()}`;
        const user = await User.findById(req.user._id);
        user.profileImage = imagePath;
        await user.save();

        sendSuccess(res, 200, 'Profile image uploaded', { profileImage: imagePath });
      } catch (saveErr) {
        next(saveErr);
      }
    });
  })
);

module.exports = router;
