const express = require("express");
const Task = require("../models/Task");
const Subject = require("../models/Subject");
const { ApiError, isValidId, validateTaskInput } = require("../utils/validation");

const router = express.Router();
const subjectFields = "name description";

router.get("/", async (req, res) => {
  const tasks = await Task.find()
    .populate("subject", subjectFields)
    .sort({ dueDate: 1, createdAt: -1 });
  res.json(tasks);
});

router.get("/:id", async (req, res) => {
  if (!isValidId(req.params.id)) throw new ApiError(400, "Task ID is invalid.");
  const task = await Task.findById(req.params.id).populate("subject", subjectFields);
  if (!task) throw new ApiError(404, "Task not found.");
  res.json(task);
});

router.post("/", async (req, res) => {
  const input = validateTaskInput(req.body);
  const subject = await Subject.findById(input.subject);
  if (!subject) throw new ApiError(400, "The selected subject does not exist.");

  const task = await Task.create(input);
  await task.populate("subject", subjectFields);
  res.status(201).json(task);
});

router.put("/:id", async (req, res) => {
  if (!isValidId(req.params.id)) throw new ApiError(400, "Task ID is invalid.");
  const input = validateTaskInput(req.body);
  const subject = await Subject.findById(input.subject);
  if (!subject) throw new ApiError(400, "The selected subject does not exist.");

  const task = await Task.findByIdAndUpdate(req.params.id, input, {
    new: true,
    runValidators: true
  }).populate("subject", subjectFields);
  if (!task) throw new ApiError(404, "Task not found.");
  res.json(task);
});

router.patch("/:id", async (req, res) => {
  if (!isValidId(req.params.id)) throw new ApiError(400, "Task ID is invalid.");
  const input = validateTaskInput(req.body, true);
  if (Object.keys(input).length === 0) {
    throw new ApiError(400, "Provide at least one task field to update.");
  }
  if (input.subject) {
    const subject = await Subject.findById(input.subject);
    if (!subject) throw new ApiError(400, "The selected subject does not exist.");
  }

  const task = await Task.findByIdAndUpdate(req.params.id, input, {
    new: true,
    runValidators: true
  }).populate("subject", subjectFields);
  if (!task) throw new ApiError(404, "Task not found.");
  res.json(task);
});

router.delete("/:id", async (req, res) => {
  if (!isValidId(req.params.id)) throw new ApiError(400, "Task ID is invalid.");
  const task = await Task.findByIdAndDelete(req.params.id);
  if (!task) throw new ApiError(404, "Task not found.");
  res.json({ message: "Task deleted." });
});

module.exports = router;
