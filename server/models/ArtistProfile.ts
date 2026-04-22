import mongoose from 'mongoose';

const artistProfileSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, index: true, trim: true, default: 'main' },
    avatarSrc: { type: String, default: '/favicon.svg' },
    name: { type: String, default: 'Erzhan (Jerry) Jiang' },
    role: { type: String, default: 'Cinematographer / Visual Artist' },
    bio: {
      type: String,
      default:
        'Erzhan earned his undergraduate degree in California, United States, and has now moved back to Shanghai, China. This website is dedicated to his works.',
    },
    instagramUrl: { type: String, default: 'https://www.instagram.com/hazakura_14/' },
    linkedinUrl: { type: String, default: 'https://www.linkedin.com/in/jerryerzhan' },
    portfolioUrl: { type: String, default: '#' },
    email: { type: String, default: 'erzhanjiang@outlook.com' },
    avatarZoom: { type: Number, default: 1 },
    avatarOffsetX: { type: Number, default: 0 },
    avatarOffsetY: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const ArtistProfile = mongoose.model('ArtistProfile', artistProfileSchema);
