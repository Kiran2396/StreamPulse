import mongoose, { Schema, Document } from 'mongoose';

export interface IPost extends Document {
  externalId?: string | undefined;
  source: string;
  author?: string | undefined;
  title?: string | undefined;
  text: string;
  url?: string | undefined;
  timestamp: Date;
  publishedAt?: Date | undefined;
  ingestedAt?: Date | undefined;
  contentType?: string | undefined;
  metadata?: Record<string, any> | undefined;
  ingestionMode?: string | undefined;
  isSimulated?: boolean | undefined;
  createdAt: Date;
  updatedAt: Date;
  
  // Enriched ML metadata fields (Phase 7)
  cleanedText?: string | undefined;
  sentiment?: string | undefined;
  confidence?: number | undefined;
  sentimentScore?: number | undefined;
  keywords?: string[] | undefined;
  topic?: string | undefined;
  modelName?: string | undefined;
  modelVersion?: string | undefined;
}

const PostSchema: Schema = new Schema(
  {
    externalId: { type: String, index: true },
    source: { type: String, required: true, index: true },
    author: { type: String },
    title: { type: String },
    text: { type: String, required: true },
    url: { type: String },
    timestamp: { type: Date, required: true, index: true },
    publishedAt: { type: Date },
    ingestedAt: { type: Date },
    contentType: { type: String, default: 'post' },
    metadata: { type: Schema.Types.Mixed },
    ingestionMode: { type: String, default: 'official_api' },
    isSimulated: { type: Boolean, default: false },
    
    // Enriched ML metadata fields
    cleanedText: { type: String },
    sentiment: { type: String, index: true },
    confidence: { type: Number },
    sentimentScore: { type: Number },
    keywords: [{ type: String }],
    topic: { type: String, index: true },
    modelName: { type: String },
    modelVersion: { type: String },
  },
  { timestamps: true }
);

// Compound index for source-qualified identity lookup
PostSchema.index({ source: 1, externalId: 1 });

export const Post = mongoose.model<IPost>('Post', PostSchema);
