const mongoose = require('mongoose');

// Profile pictures are stored in MongoDB (not on the server's disk).
// Hosting platforms such as Render use an ephemeral file system, so any
// file written to /uploads is deleted on every restart / redeploy, which
// is why uploaded profile images used to disappear after some time.
const profileImageSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    contentType: { type: String, required: true },
    data: { type: Buffer, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ProfileImage', profileImageSchema);
