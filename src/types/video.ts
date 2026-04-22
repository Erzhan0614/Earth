export type VideoAspectRatio = '16:9' | '5:4' | '4:5' | '9:16';

export interface Video {
  id: string;
  title: string; // timeline name
  filePath: string;
  thumbnailPath: string;
  countryCode: string;
  country: string;
  stateOrRegionCode: string;
  stateOrRegion: string;
  latitude?: number;
  longitude?: number;
  location: {
    lat: number;
    lng: number;
    country: string;
    stateOrRegion: string;
  };
  notes?: string;
  aspectRatio: VideoAspectRatio;
  resolution?: {
    width: number;
    height: number;
  };
  isSample?: boolean;
  sortOrder?: number;
  /** Owner portfolio (MongoDB); set when loaded from owner API */
  city?: string;
  tags?: string[];
  createdAt?: string;
  updatedAt?: string;
  /** True when saved path does not exist on the server machine */
  ownerFileMissing?: boolean;
  ownerFileMissingMessage?: string;
  /** Absolute path on server (for owner editing only) */
  ownerLocalPath?: string;
}
