const mongoose = require("mongoose");

const trackingPointSchema = new mongoose.Schema(
  {
    timestamp: {
      type: Number,
      required: true,
    },
    x: {
      type: Number,
      required: true,
    },
    y: {
      type: Number,
      required: true,
    },
    frame: {
      type: Number,
      required: true,
    },
    normalized_x: {
      type: Number,
      default: null,
    },
    normalized_y: {
      type: Number,
      default: null,
    },
    screen_width: {
      type: Number,
      default: null,
    },
    screen_height: {
      type: Number,
      default: null,
    },
    media_x: {
      type: Number,
      default: null,
    },
    media_y: {
      type: Number,
      default: null,
    },
    media_width: {
      type: Number,
      default: null,
    },
    media_height: {
      type: Number,
      default: null,
    },
  },
  { _id: false },
);

const pieceSessionSchema = new mongoose.Schema(
  {
    peca_id: {
      type: String,
      required: true,
    },
    ordem_apresentacao: {
      type: Number,
      required: true,
    },
    exposure_seconds: {
      type: Number,
      default: null,
    },
    capture_fps: {
      type: Number,
      default: null,
    },
    sample_count: {
      type: Number,
      default: null,
    },
    dados_eyetracking: {
      type: [trackingPointSchema],
      default: [],
    },
  },
  { _id: false },
);

const sampleSessionSchema = new mongoose.Schema(
  {
    amostra_id: {
      type: String,
      required: true,
    },
    ordem_apresentacao: {
      type: Number,
      required: true,
    },
    pecas: {
      type: [pieceSessionSchema],
      default: [],
    },
  },
  { _id: false },
);

const eyeTrackingSessionSchema = new mongoose.Schema(
  {
    sessao_id: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    experimento_id: {
      type: String,
      required: true,
      index: true,
    },

    amostras: {
      type: [sampleSessionSchema],
      default: [],
    },
    idade: {
      type: Number,
      default: null,
    },
    genero: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

const EyeTrackingSession = mongoose.model(
  "EyeTrackingSession",
  eyeTrackingSessionSchema,
);

module.exports = EyeTrackingSession;
