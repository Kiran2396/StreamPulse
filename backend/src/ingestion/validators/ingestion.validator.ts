import { IPost } from '../../models/Post';

export class IngestionValidator {
  static isValid(post: Partial<IPost>): boolean {
    if (!post.source || post.source.trim() === '') {
      return false;
    }
    
    if (!post.text || post.text.trim() === '') {
      return false;
    }

    if (!post.timestamp || isNaN(post.timestamp.getTime())) {
      return false;
    }

    if (!post.externalId || post.externalId.trim() === '') {
      return false; // Assuming all real sources we use have an ID
    }

    return true;
  }
}
