const express = require('express');
const mongoose = require('mongoose');
const { User } = require('../models/user');
const { Expense } = require('../models/expense');
const { requireLogin } = require('../auth/auth.middleware');
const { suggestCategory, createSpendingInsight } = require('../gemini-setup/gemini-ai');

const router = express.Router();
const categories = ['Food', 'Petrol', 'Salary', 'Transport', 'Shopping', 'Bills', 'Other'];

function serializeExpense(expense) {
  return {
    id: expense.id,
    amount: expense.amount.toString(),
    description: expense.description,
    category: expense.category,
    note: expense.note,
    created_at: expense.createdAt.toISOString()
  };
}

router.use(requireLogin);

router.post('/suggest-category', async (req, res, next) => {
  const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
  if (!description || description.length > 255) {
    return res.status(400).json({ message: 'Enter a description of up to 255 characters.' });
  }

  try {
    const category = await suggestCategory(description);
    return res.json({ category });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        message: `${error.publicMessage || 'AI suggestion is unavailable right now.'} Choose a category manually.`
      });
    }
    return next(error);
  }
});

router.get('/insight', async (req, res, next) => {
  try {
    const categoryTotals = await Expense.aggregate([
      {
        $match: {
          userId: new mongoose.Types.ObjectId(req.session.user.id),
          createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
        }
      },
      {
        $group: {
          _id: '$category',
          total: { $sum: '$amount' },
          count: { $sum: 1 }
        }
      },
      { $sort: { total: -1 } },
      {
        $project: {
          _id: 0,
          category: '$_id',
          total: { $toDouble: '$total' },
          count: 1
        }
      }
    ]);

    if (categoryTotals.length === 0) {
      return res.json({ insight: 'Add a few expenses and I can share a spending insight.' });
    }

    const insight = await createSpendingInsight(categoryTotals);
    return res.json({ insight });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        message: error.publicMessage || 'AI insight is unavailable right now. Please try again later.'
      });
    }
    return next(error);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const expenses = await Expense.find({ userId: req.session.user.id })
      .sort({ createdAt: -1, _id: -1 })
      .lean();
    return res.json({
      expenses: expenses.map((expense) => serializeExpense({
        ...expense,
        id: expense._id.toString()
      }))
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  const body = req.body || {};
  const amount = typeof body.amount === 'number'
    ? String(body.amount)
    : typeof body.amount === 'string' ? body.amount.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const category = typeof body.category === 'string' ? body.category : '';
  const note = typeof body.note === 'string' ? body.note.trim() : '';

  if (!/^\d{1,8}(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
    return res.status(400).json({ message: 'Enter an amount greater than zero (up to two decimal places).' });
  }
  if ((body.note !== undefined && body.note !== null && typeof body.note !== 'string') ||
      note.length > 255) {
    return res.status(400).json({ message: 'Enter a note of up to 255 characters.' });
  }
  if (!description || description.length > 255) {
    return res.status(400).json({ message: 'Enter a description of up to 255 characters.' });
  }
  if (!categories.includes(category)) {
    return res.status(400).json({ message: 'Choose a valid expense category.' });
  }

  try {
    const userExists = await User.exists({ _id: req.session.user.id });
    if (!userExists) return res.status(401).json({ message: 'Please log in again.' });

    const expense = await Expense.create({
      userId: req.session.user.id,
      amount: mongoose.Types.Decimal128.fromString(amount),
      description,
      category,
      note: note || null
    });
    return res.status(201).json({ expense: serializeExpense(expense) });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    return res.status(400).json({ message: 'Invalid expense.' });
  }

  try {
    const expense = await Expense.findOneAndDelete({
      _id: req.params.id,
      userId: req.session.user.id
    });
    if (!expense) return res.status(404).json({ message: 'Expense not found.' });
    return res.sendStatus(204);
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
