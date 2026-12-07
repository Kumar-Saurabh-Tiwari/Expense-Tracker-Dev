const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');
const { User } = require('../models/user');
const { PaymentOrder } = require('../models/payment-order');
const { requireLogin } = require('../auth/auth.middleware');
const { createCashfreeOrder, PGOrderFetchPayments } = require('./payment.service');
const logger = require('../config/logger');

const router = express.Router();
const premiumAmount = process.env.PREMIUM_AMOUNT;
const currency = process.env.PREMIUM_CURRENCY;
const terminalFailureStatuses = new Set(['FAILED', 'USER_DROPPED', 'CANCELLED']);

router.use(requireLogin);

router.get('/status', async (req, res, next) => {
  try {
    const user = await User.findById(req.session.user.id).select('isPremium').lean();
    if (!user) return res.status(401).json({ message: 'Please log in again.' });
    return res.json({
      isPremium: user.isPremium,
      amount: Number(premiumAmount),
      currency,
      cashfreeMode: process.env.CASHFREE_ENV === 'production' ? 'production' : 'sandbox'
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/orders', async (req, res, next) => {
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.replace(/\D/g, '') : '';
  if (!/^[6-9]\d{9}$/.test(phone)) {
    return res.status(400).json({ message: 'Enter a valid 10-digit Indian mobile number.' });
  }

  const amount = Number(premiumAmount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 99999999.99) {
    return res.status(500).json({ message: 'Premium membership price is not configured correctly.' });
  }

  const returnUrl = new URL('/app/', process.env.APP_URL);

  try {
    const user = await User.findById(req.session.user.id)
      .select('name email isPremium')
      .lean();
    if (!user) return res.status(401).json({ message: 'Please log in again.' });
    if (user.isPremium) {
      return res.status(409).json({ message: 'This account already has premium membership.' });
    }

    const orderId = `premium_${crypto.randomUUID().replace(/-/g, '')}`;
    returnUrl.searchParams.set('payment_order_id', orderId);
    await PaymentOrder.create({
      orderId,
      userId: user._id,
      amount: mongoose.Types.Decimal128.fromString(amount.toFixed(2)),
      currency,
      status: 'PENDING'
    });

    try {
      const cashfreeOrder = await createCashfreeOrder({
        orderId,
        amount,
        currency,
        user: { ...user, id: user._id.toString() },
        phone,
        returnUrl: returnUrl.toString()
      });
      if (!cashfreeOrder.payment_session_id) {
        throw new Error('Cashfree did not return a payment session.');
      }

      return res.status(201).json({
        orderId,
        paymentSessionId: cashfreeOrder.payment_session_id,
        amount,
        currency
      });
    } catch (error) {
      await PaymentOrder.updateOne(
        { orderId, userId: user._id, status: 'PENDING' },
        { $set: { status: 'FAILED' } }
      );
      throw error;
    }
  } catch (error) {
    if (error.status) {
      logger.warn('Payment provider request failed', {
        statusCode: error.status,
        message: error.message
      });
      return res.status(error.status).json({ message: error.message });
    }
    return next(error);
  }
});

router.get('/orders/:orderId', async (req, res, next) => {
  try {
    const order = await PaymentOrder.findOne({
      orderId: req.params.orderId,
      userId: req.session.user.id
    }).select('status').lean();
    if (!order) return res.status(404).json({ message: 'Payment order not found.' });

    const user = await User.findById(req.session.user.id).select('isPremium').lean();
    return res.json({
      status: order.status,
      isPremium: Boolean(user?.isPremium)
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/orders/:orderId/verify', async (req, res, next) => {
  try {
    const order = await PaymentOrder.findOne({
      orderId: req.params.orderId,
      userId: req.session.user.id
    }).lean();
    if (!order) return res.status(404).json({ message: 'Payment order not found.' });

    if (order.status === 'PENDING') {
      const payments = await PGOrderFetchPayments(order.orderId);
      const successfulPayment = payments.find((payment) =>
        payment.order_id === order.orderId &&
        payment.payment_status === 'SUCCESS' &&
        payment.payment_currency === order.currency &&
        Number(payment.payment_amount) === Number(order.amount.toString())
      );
      const allPaymentsFailed = payments.length > 0 &&
        payments.every((payment) => terminalFailureStatuses.has(payment.payment_status));

      if (successfulPayment) {
        await PaymentOrder.updateOne(
          { _id: order._id, status: 'PENDING' },
          { $set: { status: 'SUCCESSFUL' } }
        );
      } else if (allPaymentsFailed) {
        await PaymentOrder.updateOne(
          { _id: order._id, status: 'PENDING' },
          { $set: { status: 'FAILED' } }
        );
      }
    }

    const currentOrder = await PaymentOrder.findById(order._id).select('status').lean();
    if (currentOrder.status === 'SUCCESSFUL') {
      const userUpdate = await User.updateOne(
        { _id: req.session.user.id },
        { $set: { isPremium: true } }
      );
      if (userUpdate.matchedCount === 0) {
        return res.status(401).json({ message: 'Please log in again.' });
      }
    }

    const user = await User.findById(req.session.user.id).select('isPremium').lean();
    return res.json({
      status: currentOrder.status,
      isPremium: Boolean(user?.isPremium)
    });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ message: error.message });
    return next(error);
  }
});

module.exports = router;
