const mongoose = require('mongoose');

const expenseSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  amount: {
    type: mongoose.Schema.Types.Decimal128,
    required: true
  },
  description: {
    type: String,
    required: true,
    maxlength: 255
  },
  category: {
    type: String,
    required: true,
    maxlength: 50
  },
  note: {
    type: String,
    maxlength: 255,
    default: null
  }
}, {
  timestamps: { createdAt: true, updatedAt: false }
});

expenseSchema.index({ userId: 1, createdAt: -1, _id: -1 });

const Expense = mongoose.models.Expense || mongoose.model('Expense', expenseSchema);

module.exports = { Expense };
