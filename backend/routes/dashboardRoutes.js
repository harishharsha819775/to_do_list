const express = require("express");
const Task = require("../models/Task");
const Subject = require("../models/Subject");
const { ApiError } = require("../utils/validation");

const router = express.Router();

router.get("/stats", async (req, res) => {
  const now = new Date();
  const requestedDate = req.query.date;
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  if (requestedDate !== undefined && !datePattern.test(requestedDate)) {
    throw new ApiError(400, "The date query must use YYYY-MM-DD format.");
  }
  const todayKey = requestedDate || now.toISOString().slice(0, 10);
  const todayStart = new Date(`${todayKey}T00:00:00.000Z`);
  if (Number.isNaN(todayStart.getTime()) || todayStart.toISOString().slice(0, 10) !== todayKey) {
    throw new ApiError(400, "The date query must be a valid calendar date.");
  }
  const tomorrowStart = new Date(todayStart);
  tomorrowStart.setUTCDate(tomorrowStart.getUTCDate() + 1);

  const [aggregation = [], subjects] = await Promise.all([
    Task.aggregate([
    {
      $facet: {
        totals: [{
          $group: {
            _id: null,
            totalTasks: { $sum: 1 },
            completedTasks: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } },
            pendingTasks: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } },
            overdueTasks: {
              $sum: {
                $cond: [
                  { $and: [{ $eq: ["$status", "pending"] }, { $lt: ["$dueDate", todayStart] }] },
                  1,
                  0
                ]
              }
            },
            dueTodayTasks: {
              $sum: {
                $cond: [
                  { $and: [{ $eq: ["$status", "pending"] }, { $gte: ["$dueDate", todayStart] }, { $lt: ["$dueDate", tomorrowStart] }] },
                  1,
                  0
                ]
              }
            }
          }
        }],
        subjectStats: [
          {
            $group: {
              _id: "$subject",
              totalTasks: { $sum: 1 },
              completedTasks: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } },
              pendingTasks: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } },
              overdueTasks: {
                $sum: {
                  $cond: [
                    { $and: [{ $eq: ["$status", "pending"] }, { $lt: ["$dueDate", todayStart] }] },
                    1,
                    0
                  ]
                }
              }
            }
          },
          {
            $lookup: {
              from: "subjects",
              localField: "_id",
              foreignField: "_id",
              as: "subject"
            }
          },
          { $unwind: { path: "$subject", preserveNullAndEmptyArrays: true } },
          {
            $project: {
              _id: 0,
              subjectId: "$_id",
              subjectName: "$subject.name",
              totalTasks: 1,
              completedTasks: 1,
              pendingTasks: 1,
              overdueTasks: 1
            }
          },
          { $sort: { subjectName: 1 } }
        ]
      }
    }
    ]),
    Subject.find().select("name").sort({ name: 1 }).lean()
  ]);
  const result = aggregation[0] || {};
  const taskStatsBySubject = new Map(
    (result.subjectStats || []).map(stats => [String(stats.subjectId), stats])
  );
  const subjectStats = subjects.map(subject => ({
    subjectId: subject._id,
    subjectName: subject.name,
    totalTasks: 0,
    completedTasks: 0,
    pendingTasks: 0,
    overdueTasks: 0,
    ...taskStatsBySubject.get(String(subject._id))
  }));
  const totals = result.totals?.[0] || {
    totalTasks: 0,
    completedTasks: 0,
    pendingTasks: 0,
    overdueTasks: 0,
    dueTodayTasks: 0
  };

  res.json({
    ...totals,
    completionPercentage: totals.totalTasks
      ? Math.round((totals.completedTasks / totals.totalTasks) * 100)
      : 0,
    subjectStats
  });
});

module.exports = router;
