const mongoose = require("mongoose");

const subjectSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    minlength: 1,
    maxlength: 60,
    unique: true
  },
  description: {
    type: String,
    trim: true,
    maxlength: 300,
    default: ""
  }
}, { timestamps: true });

module.exports = mongoose.model("Subject", subjectSchema);
