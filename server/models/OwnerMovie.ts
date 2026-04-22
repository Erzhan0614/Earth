import mongoose from 'mongoose';

const ownerMovieSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    country: { type: String, default: '' },
    stateOrRegion: { type: String, default: '' },
    city: { type: String, default: '' },
    notes: { type: String, default: '' },
    tags: { type: [String], default: [] },
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
    aspectRatio: { type: String, enum: ['16:9', '5:4', '4:5', '9:16'], default: '16:9' },
    localFilePath: { type: String, required: true },
    thumbnailPath: { type: String, default: '' },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const OwnerMovie = mongoose.model('OwnerMovie', ownerMovieSchema);
