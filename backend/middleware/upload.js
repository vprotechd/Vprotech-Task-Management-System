const multer = require('multer');
const ApiError = require('../utils/apiError');

const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIZE_BYTES = 2 * 1024 * 1024; // 2MB

// Keep the file in memory; the upload route saves it to MongoDB so it
// survives server restarts / redeploys (disk storage is ephemeral on
// most hosting platforms).
const storage = multer.memoryStorage();

const fileFilter = (_req, file, cb) => {
  if (!ALLOWED_MIME.includes(file.mimetype)) {
    return cb(new ApiError(400, 'Only JPEG, PNG, or WEBP images are allowed.'));
  }
  cb(null, true);
};

const uploadProfileImage = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_SIZE_BYTES },
}).single('profileImage');

module.exports = { uploadProfileImage };
