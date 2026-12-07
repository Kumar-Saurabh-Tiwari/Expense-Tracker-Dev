const express = require('express');
const mongoose = require('mongoose');
const { requireLogin } = require('../auth/auth.middleware');
const { User } = require('../models/user');
const { Expense } = require('../models/expense');

const router = express.Router();

router.use(requireLogin);

router.get('/', async (req, res, next) => {
  try {
    const user = await User.findById(req.session.user.id).select('isPremium').lean();
    if (!user) return res.status(401).json({ message: 'Please log in again.' });
    if (!user.isPremium) {
      return res.status(403).json({ message: 'The leaderboard is available to premium members.' });
    }

    const leaders = await Expense.aggregate([
      {
        $group: {
          _id: '$userId',
          totalSpent: { $sum: '$amount' }
        }
      },
      { $match: { totalSpent: { $gt: mongoose.Types.Decimal128.fromString('0') } } },
      {
        $lookup: {
          from: User.collection.name,
          localField: '_id',
          foreignField: '_id',
          as: 'user'
        }
      },
      { $unwind: '$user' },
      { $sort: { totalSpent: -1, 'user.name': 1 } },
      { $limit: 10 },
      {
        $project: {
          _id: 0,
          name: '$user.name',
          totalSpent: { $toDouble: '$totalSpent' }
        }
      }
    ]);

    return res.json({
      leaderboard: leaders.map((leader, index) => ({
        rank: index + 1,
        name: leader.name,
        totalSpent: leader.totalSpent
      }))
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
