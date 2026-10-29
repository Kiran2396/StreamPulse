import { ExternalRecord } from '../types';
import { IPost } from '../../models/Post';
import { RawPostMessage } from '../../kafka/kafka.types';

export class ContentMapper {
  /**
   * Maps a source-neutral ExternalRecord to a MongoDB Post document object.
   */
  static mapToPost(record: ExternalRecord): Partial<IPost> {
    const pubDate = record.publishedAt || (record.timestamp instanceof Date ? record.timestamp : new Date(record.timestamp));
    const ingDate = record.ingestedAt || new Date();

    const post: Partial<IPost> = {
      externalId: record.externalId,
      source: record.source,
      author: record.author || 'unknown',
      text: record.text || '',
      timestamp: pubDate,
      publishedAt: pubDate,
      ingestedAt: ingDate,
      contentType: record.contentType || 'post',
    };

    if (record.title !== undefined) post.title = record.title;
    if (record.url !== undefined) post.url = record.url;
    if (record.metadata !== undefined) post.metadata = record.metadata;
    if (record.ingestionMode !== undefined) post.ingestionMode = record.ingestionMode;
    if (record.isSimulated !== undefined) post.isSimulated = record.isSimulated;

    return post;
  }

  /**
   * Maps a source-neutral ExternalRecord to a Kafka RawPostMessage payload for topic raw-posts.
   * Only includes normalized streaming pipeline fields, avoiding platform-specific internal payloads.
   */
  static mapToKafkaMessage(record: ExternalRecord): RawPostMessage {
    const ts = record.timestamp instanceof Date 
      ? record.timestamp.toISOString() 
      : new Date(record.timestamp).toISOString();

    const msg: RawPostMessage = {
      externalId: record.externalId,
      source: record.source,
      timestamp: ts,
    };

    if (record.title !== undefined) msg.title = record.title;
    if (record.text !== undefined) msg.text = record.text;
    if (record.url !== undefined) msg.url = record.url;
    if (record.author !== undefined) msg.author = record.author;
    if (record.ingestionMode !== undefined) msg.ingestionMode = record.ingestionMode;
    if (record.isSimulated !== undefined) msg.isSimulated = record.isSimulated;

    return msg;
  }
}
