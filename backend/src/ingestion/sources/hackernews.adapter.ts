import { DataSourceAdapter, ExternalRecord } from '../types';
import { config } from '../../config';

export class HackerNewsAdapter implements DataSourceAdapter {
  private baseUrl = config.dataSourceUrl;

  async fetchRecords(limit: number = 20): Promise<ExternalRecord[]> {
    try {
      // Fetch latest story IDs
      const response = await fetch(`${this.baseUrl}/newstories.json`, {
        signal: AbortSignal.timeout(10000), // 10s timeout
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch HN stories: ${response.statusText}`);
      }

      const storyIds: number[] = await response.json();
      const topIds = storyIds.slice(0, limit);

      const records: ExternalRecord[] = [];

      // Fetch individual stories
      for (const id of topIds) {
        try {
          const itemRes = await fetch(`${this.baseUrl}/item/${id}.json`, {
            signal: AbortSignal.timeout(5000), // 5s timeout per item
          });
          
          if (!itemRes.ok) continue;
          
          const item = await itemRes.json();
          if (!item || item.type !== 'story') continue;

          records.push({
            externalId: item.id.toString(),
            source: 'hacker-news',
            author: item.by,
            title: item.title,
            text: item.text || item.title, // Use title as text if text is empty
            url: item.url,
            timestamp: new Date(item.time * 1000),
            metadata: { score: item.score, type: item.type }
          });
        } catch (itemErr) {
          console.warn(`[ingestion] Failed to fetch HN item ${id}:`, itemErr);
          // Continue to next item
        }
      }

      return records;
    } catch (error) {
      console.error('[ingestion] HackerNews adapter failed:', error);
      throw error;
    }
  }
}
