import mongoose from 'mongoose';

const clusterScaleSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, index: true, trim: true },
    value: { type: Number, required: true, min: 0, max: 100, default: 28 },
  },
  { timestamps: true }
);

export const ClusterScale = mongoose.model('ClusterScale', clusterScaleSchema);
