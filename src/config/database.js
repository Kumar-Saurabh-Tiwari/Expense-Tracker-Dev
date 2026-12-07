const mongoose = require('mongoose');
const { User } = require('../models/user');
const { Expense } = require('../models/expense');
const { PaymentOrder } = require('../models/payment-order');

async function initializeDatabase() {
  await mongoose.connect(process.env.MONGODB_URI);
  await Promise.all([User.init(), Expense.init(), PaymentOrder.init()]);
}

module.exports = { mongoose, initializeDatabase };
