const assert = require("node:assert/strict");
const test = require("node:test");
const { validateTaskInput, validateSubjectInput } = require("../utils/validation");

const subjectId = "507f1f77bcf86cd799439011";

test("task input is normalized and receives defaults", () => {
  const task = validateTaskInput({
    title: "  Review chapter  ",
    subject: subjectId,
    dueDate: "2026-12-02",
    untrustedField: "ignored"
  });

  assert.equal(task.title, "Review chapter");
  assert.equal(task.priority, "medium");
  assert.equal(task.status, "pending");
  assert.equal(task.dueDate.toISOString(), "2026-12-02T00:00:00.000Z");
  assert.equal(Object.hasOwn(task, "untrustedField"), false);
});

test("task input rejects invalid subject IDs, dates, and enum values", () => {
  assert.throws(
    () => validateTaskInput({ title: "Review", subject: "not-an-id", dueDate: "2026-12-02" }),
    { status: 400 }
  );
  assert.throws(
    () => validateTaskInput({ title: "Review", subject: subjectId, dueDate: "2026-02-31" }),
    { status: 400 }
  );
  assert.throws(
    () => validateTaskInput({ title: "Review", subject: subjectId, dueDate: "tomorrow" }),
    { status: 400 }
  );
  assert.throws(
    () => validateTaskInput({ title: "Review", subject: subjectId, dueDate: "2026-12-02", priority: "urgent" }),
    { status: 400 }
  );
});

test("subject input trims accepted fields and rejects blank names", () => {
  assert.deepEqual(validateSubjectInput({ name: "  Biology  ", description: "  Cells  " }), {
    name: "Biology",
    description: "Cells"
  });
  assert.throws(() => validateSubjectInput({ name: "   " }), { status: 400 });
});

test("partial task input validates only provided fields", () => {
  assert.deepEqual(validateTaskInput({ status: "completed" }, true), {
    status: "completed"
  });
  assert.throws(() => validateTaskInput({ status: "archived" }, true), { status: 400 });
});
