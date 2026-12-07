const mongoose = require('mongoose');

const paymentOrderSchema = new mongoose.Schema({
  orderId: {
    type: String,
    required: true,
    maxlength: 45,
    unique: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  amount: {
    type: mongoose.Schema.Types.Decimal128,
    required: true
  },
  currency: {
    type: String,
    required: true,
    minlength: 3,
    maxlength: 3
  },
  status: {
    type: String,
    enum: ['PENDING', 'SUCCESSFUL', 'FAILED'],
    default: 'PENDING'
  }
}, { timestamps: true });

paymentOrderSchema.index({ userId: 1, createdAt: -1 });

const PaymentOrder = mongoose.models.PaymentOrder ||
  mongoose.model('PaymentOrder', paymentOrderSchema);

module.exports = { PaymentOrder };
