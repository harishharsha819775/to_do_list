const mongoose = require("mongoose");

const priorities = new Set(["low", "medium", "high"]);
const statuses = new Set(["pending", "completed"]);

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function isValidId(value) {
  return typeof value === "string" && /^[a-f\d]{24}$/i.test(value);
}

function requireObjectBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError(400, "A JSON object is required.");
  }
}

function validateTaskInput(body, partial = false) {
  requireObjectBody(body);
  const result = {};

  if (!partial || Object.prototype.hasOwnProperty.call(body, "title")) {
    if (typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 100) {
      throw new ApiError(400, "Title is required and must be 100 characters or fewer.");
    }
    result.title = body.title.trim();
  }

  if (!partial || Object.prototype.hasOwnProperty.call(body, "description")) {
    if (body.description !== undefined && typeof body.description !== "string") {
      throw new ApiError(400, "Description must be a string.");
    }
    const description = (body.description || "").trim();
    if (description.length > 300) {
      throw new ApiError(400, "Description must be 300 characters or fewer.");
    }
    result.description = description;
  }

  if (!partial || Object.prototype.hasOwnProperty.call(body, "subject")) {
    if (!isValidId(body.subject)) {
      throw new ApiError(400, "A valid subject ID is required.");
    }
    result.subject = new mongoose.Types.ObjectId(body.subject);
  }

  if (!partial || Object.prototype.hasOwnProperty.call(body, "dueDate")) {
    if (typeof body.dueDate !== "string" || !body.dueDate.trim()) {
      throw new ApiError(400, "A due date is required.");
    }
    const isoDate = /^(\d{4}-\d{2}-\d{2})(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2}))?$/.exec(body.dueDate);
    if (!isoDate) {
      throw new ApiError(400, "Due date must be an ISO date or timestamp.");
    }
    const calendarDate = new Date(`${isoDate[1]}T00:00:00.000Z`);
    const parsedDate = new Date(body.dueDate);
    if (
      Number.isNaN(parsedDate.getTime()) ||
      calendarDate.toISOString().slice(0, 10) !== isoDate[1]
    ) throw new ApiError(400, "Due date must be a valid ISO date or timestamp.");
    result.dueDate = parsedDate;
  }

  if (Object.prototype.hasOwnProperty.call(body, "priority")) {
    if (!priorities.has(body.priority)) {
      throw new ApiError(400, "Priority must be low, medium, or high.");
    }
    result.priority = body.priority;
  } else if (!partial) {
    result.priority = "medium";
  }

  if (Object.prototype.hasOwnProperty.call(body, "status")) {
    if (!statuses.has(body.status)) {
      throw new ApiError(400, "Status must be pending or completed.");
    }
    result.status = body.status;
  } else if (!partial) {
    result.status = "pending";
  }

  return result;
}

function validateSubjectInput(body, partial = false) {
  requireObjectBody(body);
  const result = {};

  if (!partial || Object.prototype.hasOwnProperty.call(body, "name")) {
    if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 60) {
      throw new ApiError(400, "Subject name is required and must be 60 characters or fewer.");
    }
    result.name = body.name.trim();
  }

  if (!partial || Object.prototype.hasOwnProperty.call(body, "description")) {
    if (body.description !== undefined && typeof body.description !== "string") {
      throw new ApiError(400, "Description must be a string.");
    }
    const description = (body.description || "").trim();
    if (description.length > 300) {
      throw new ApiError(400, "Description must be 300 characters or fewer.");
    }
    result.description = description;
  }

  if (partial && Object.keys(result).length === 0) {
    throw new ApiError(400, "Provide a subject name or description to update.");
  }
  return result;
}

module.exports = { ApiError, isValidId, validateTaskInput, validateSubjectInput };
