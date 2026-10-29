import os
import sys
import time
import signal
import argparse
import logging
from typing import Optional

try:
    from .adapters.base import BaseAcquisitionAdapter
    from .adapters.simulated import SimulatedSensorAdapter
    from .queue import SQLiteDurableQueue
    from .publisher import KafkaDurablePublisher
except (ImportError, ValueError):
    from adapters.base import BaseAcquisitionAdapter
    from adapters.simulated import SimulatedSensorAdapter
    from queue import SQLiteDurableQueue
    from publisher import KafkaDurablePublisher

# Configure structured logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] [edge-collector] %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger("edge_collector")

class EdgeCollector:
    """
    Main Edge Collector orchestrator.
    Acquires records via the configured adapter, buffers them in SQLite,
    and reliably transmits them to Kafka with offline resilience.
    """

    def __init__(
        self,
        adapter: BaseAcquisitionAdapter,
        queue: SQLiteDurableQueue,
        publisher: KafkaDurablePublisher,
        acquisition_interval: float = 3.0,
        flush_interval: float = 1.0,
    ):
        self.adapter = adapter
        self.queue = queue
        self.publisher = publisher
        self.acquisition_interval = acquisition_interval
        self.flush_interval = flush_interval

        self._running = False
        self._last_acquire_time = 0.0
        self._last_flush_time = 0.0

    def step_acquire(self) -> Optional[dict]:
        """Acquires a record and enqueues it into SQLite."""
        record = self.adapter.acquire()
        if record:
            success = self.queue.enqueue(record)
            if success:
                logger.info(f"Acquired & queued record [{record['externalId']}] from {self.adapter.name}")
            else:
                logger.warning(f"Failed to enqueue record [{record.get('externalId')}] (duplicate or queue full)")
            return record
        return None

    def step_flush(self, batch_size: int = 50) -> dict:
        """Drains pending records from the local SQLite queue to Kafka."""
        return self.publisher.deliver_batch(self.queue, batch_size=batch_size)

    def run_once(self) -> dict:
        """Executes a single acquire and flush cycle, returning the queue stats."""
        self.step_acquire()
        self.step_flush()
        stats = self.queue.get_stats()
        stats["kafka_connected"] = self.publisher.is_connected()
        return stats

    def start(self):
        """Runs the continuous acquisition and delivery loop."""
        self._running = True
        logger.info(
            f"Starting Edge Collector loop with adapter '{self.adapter.name}' "
            f"(acquire: {self.acquisition_interval}s, flush: {self.flush_interval}s)..."
        )

        initial_stats = self.queue.get_stats()
        logger.info(f"Initial Queue State: queued={initial_stats['queued']}, delivered={initial_stats['delivered']}, failed={initial_stats['failed']}")

        while self._running:
            now = time.time()

            # Time to acquire new records?
            if now - self._last_acquire_time >= self.acquisition_interval:
                self.step_acquire()
                self._last_acquire_time = now

            # Time to flush pending queue to Kafka?
            if now - self._last_flush_time >= self.flush_interval:
                self.step_flush()
                self._last_flush_time = now

            time.sleep(0.2)

    def stop(self):
        """Stops the collector loop and cleanly shuts down publisher."""
        logger.info("Stopping Edge Collector...")
        self._running = False
        self.publisher.close()
        logger.info("Edge Collector stopped cleanly.")


def parse_args():
    parser = argparse.ArgumentParser(description="Edge Collector with Durable Offline SQLite Buffering")
    parser.add_argument(
        "--kafka-bootstrap",
        default=os.getenv("KAFKA_BOOTSTRAP_SERVERS", "localhost:9092"),
        help="Kafka bootstrap server address (default: localhost:9092)",
    )
    parser.add_argument(
        "--kafka-topic",
        default=os.getenv("KAFKA_TOPIC", "raw-posts"),
        help="Kafka topic for raw ingestion (default: raw-posts)",
    )
    parser.add_argument(
        "--db-path",
        default=os.getenv("EDGE_DB_PATH", "edge/data/edge_queue.db"),
        help="SQLite database path for durable offline buffering (default: edge/data/edge_queue.db)",
    )
    parser.add_argument(
        "--device-id",
        default=os.getenv("EDGE_DEVICE_ID", "edge-node-01"),
        help="Unique edge device identifier (default: edge-node-01)",
    )
    parser.add_argument(
        "--acquisition-interval",
        type=float,
        default=float(os.getenv("EDGE_ACQUISITION_INTERVAL", "3.0")),
        help="Data acquisition interval in seconds (default: 3.0)",
    )
    parser.add_argument(
        "--flush-interval",
        type=float,
        default=float(os.getenv("EDGE_FLUSH_INTERVAL", "1.0")),
        help="Queue flush interval to Kafka in seconds (default: 1.0)",
    )
    parser.add_argument(
        "--max-queue-size",
        type=int,
        default=int(os.getenv("EDGE_MAX_QUEUE_SIZE", "5000")),
        help="Maximum pending records permitted in local queue (default: 5000)",
    )
    parser.add_argument(
        "--run-once",
        action="store_true",
        help="Acquires one record, flushes pending queue, and exits",
    )
    parser.add_argument(
        "--drain-only",
        action="store_true",
        help="Only flushes pending records to Kafka without acquiring new records",
    )
    parser.add_argument(
        "--status",
        action="store_true",
        help="Prints queue status statistics and exits",
    )
    return parser.parse_args()


def main():
    args = parse_args()

    queue = SQLiteDurableQueue(db_path=args.db_path, max_queue_size=args.max_queue_size)

    if args.status:
        stats = queue.get_stats()
        print("\n=== Edge Queue Status ===")
        print(f"  Database Path: {os.path.abspath(args.db_path)}")
        print(f"  Queued (Pending): {stats['queued']}")
        print(f"  Delivered:        {stats['delivered']}")
        print(f"  Failed:           {stats['failed']}")
        print(f"  Total Tracked:    {stats['total']}")
        print("=========================\n")
        sys.exit(0)

    publisher = KafkaDurablePublisher(
        bootstrap_servers=args.kafka_bootstrap,
        topic=args.kafka_topic,
    )
    adapter = SimulatedSensorAdapter(
        device_id=args.device_id,
        source_name="edge-collector",
    )

    collector = EdgeCollector(
        adapter=adapter,
        queue=queue,
        publisher=publisher,
        acquisition_interval=args.acquisition_interval,
        flush_interval=args.flush_interval,
    )

    if args.drain_only:
        logger.info("Executing drain-only mode...")
        result = collector.step_flush(batch_size=100)
        logger.info(f"Drain result: delivered={result['delivered']}, failed={result['failed']}, pending_left={result['pending']}")
        sys.exit(0)

    if args.run_once:
        logger.info("Executing run-once mode...")
        stats = collector.run_once()
        logger.info(f"Run-once complete. Queue state: {stats}")
        sys.exit(0)

    # Setup signal handlers
    def handle_signal(sig, frame):
        logger.info(f"Signal {sig} received. Initiating graceful shutdown...")
        collector.stop()
        sys.exit(0)

    signal.signal(signal.SIGINT, handle_signal)
    signal.signal(signal.SIGTERM, handle_signal)

    collector.start()


if __name__ == "__main__":
    main()
