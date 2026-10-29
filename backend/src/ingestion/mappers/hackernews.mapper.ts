import { ExternalRecord } from '../types';
import { IPost } from '../../models/Post';
import { RawPostMessage } from '../../kafka/kafka.types';
import { ContentMapper } from './content.mapper';

export class HackerNewsMapper {
  static mapToPost(record: ExternalRecord): Partial<IPost> {
    return ContentMapper.mapToPost(record);
  }

  static mapToKafkaMessage(record: ExternalRecord): RawPostMessage {
    return ContentMapper.mapToKafkaMessage(record);
  }
}
