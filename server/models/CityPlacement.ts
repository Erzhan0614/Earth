import mongoose from 'mongoose';

const cityPlacementSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, index: true, trim: true },
    enabled: { type: Boolean, required: true, default: false },
    latitude: { type: Number, required: false },
    longitude: { type: Number, required: false },
  },
  { timestamps: true }
);

export const CityPlacement = mongoose.model('CityPlacement', cityPlacementSchema);
