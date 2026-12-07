const mongoose = require('mongoose');

const passwordResetSchema = new mongoose.Schema({
  tokenHash: {
    type: String,
    required: true
  },
  expiresAt: {
    type: Date,
    required: true
  },
  createdAt: {
    type: Date,
    required: true
  }
}, { _id: false });

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    maxlength: 100
  },
  email: {
    type: String,
    required: true,
    maxlength: 254,
    lowercase: true,
    trim: true,
    unique: true
  },
  passwordHash: {
    type: String,
    required: true
  },
  isPremium: {
    type: Boolean,
    default: false
  },
  passwordReset: {
    type: passwordResetSchema,
    default: undefined
  }
}, {
  timestamps: { createdAt: true, updatedAt: false }
});

userSchema.index({ 'passwordReset.tokenHash': 1 }, { unique: true, sparse: true });

const User = mongoose.models.User || mongoose.model('User', userSchema);

module.exports = { User };
