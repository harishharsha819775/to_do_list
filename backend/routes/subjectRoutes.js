const express = require("express");
const Subject = require("../models/Subject");
const Task = require("../models/Task");
const { ApiError, isValidId, validateSubjectInput } = require("../utils/validation");

const router = express.Router();

router.get("/", async (req, res) => {
  const subjects = await Subject.find().sort({ name: 1 });
  res.json(subjects);
});

router.post("/", async (req, res) => {
  const subject = await Subject.create(validateSubjectInput(req.body));
  res.status(201).json(subject);
});

router.put("/:id", async (req, res) => {
  if (!isValidId(req.params.id)) throw new ApiError(400, "Subject ID is invalid.");
  const subject = await Subject.findByIdAndUpdate(
    req.params.id,
    validateSubjectInput(req.body, true),
    { new: true, runValidators: true }
  );
  if (!subject) throw new ApiError(404, "Subject not found.");
  res.json(subject);
});

router.delete("/:id", async (req, res) => {
  if (!isValidId(req.params.id)) throw new ApiError(400, "Subject ID is invalid.");
  const subject = await Subject.findById(req.params.id);
  if (!subject) throw new ApiError(404, "Subject not found.");
  if (await Task.exists({ subject: subject._id })) {
    throw new ApiError(409, "This subject has tasks. Reassign or delete those tasks before deleting the subject.");
  }
  await subject.deleteOne();
  res.json({ message: "Subject deleted." });
});

module.exports = router;
