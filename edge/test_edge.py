import os
import shutil
import unittest
import tempfile
from datetime import datetime, timezone

try:
    from edge.queue import SQLiteDurableQueue
    from edge.adapters.simulated import SimulatedSensorAdapter
    from edge.adapters.hardware_stub import RaspberryPiSensorAdapter
except (ImportError, ModuleNotFoundError):
    from queue import SQLiteDurableQueue
    from adapters.simulated import SimulatedSensorAdapter
    from adapters.hardware_stub import RaspberryPiSensorAdapter

class TestSQLiteDurableQueue(unittest.TestCase):
    def setUp(self):
        self.test_dir = tempfile.mkdtemp()
        self.db_path = os.path.join(self.test_dir, "test_queue.db")
        self.queue = SQLiteDurableQueue(db_path=self.db_path, max_queue_size=10)

    def tearDown(self):
        shutil.rmtree(self.test_dir, ignore_errors=True)

    def test_enqueue_and_deduplication(self):
        record = {
            "externalId": "test-edge-001",
            "source": "edge-unit-test",
            "title": "Unit Test Event",
            "text": "Testing durable enqueue.",
            "author": "tester",
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

        # First insert succeeds
        self.assertTrue(self.queue.enqueue(record))

        # Duplicate externalId is rejected
        self.assertFalse(self.queue.enqueue(record))

        stats = self.queue.get_stats()
        self.assertEqual(stats["queued"], 1)
        self.assertEqual(stats["total"], 1)

    def test_persistence_across_restart(self):
        record = {
            "externalId": "test-edge-persistent-001",
            "source": "edge-unit-test",
            "title": "Persistent Test",
            "text": "Should survive queue instance restart.",
            "author": "tester",
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
        self.queue.enqueue(record)

        # Simulate collector restart by instantiating new SQLiteDurableQueue on same file
        restarted_queue = SQLiteDurableQueue(db_path=self.db_path)
        stats = restarted_queue.get_stats()
        self.assertEqual(stats["queued"], 1)

        batch = restarted_queue.get_pending_batch(limit=10)
        self.assertEqual(len(batch), 1)
        self.assertEqual(batch[0]["external_id"], "test-edge-persistent-001")

    def test_mark_delivered(self):
        record = {
            "externalId": "test-edge-deliv-001",
            "source": "edge-unit-test",
            "text": "Testing delivery confirmation.",
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
        self.queue.enqueue(record)
        batch = self.queue.get_pending_batch(limit=1)
        record_id = batch[0]["id"]

        self.queue.mark_delivered([record_id])

        stats = self.queue.get_stats()
        self.assertEqual(stats["queued"], 0)
        self.assertEqual(stats["delivered"], 1)

    def test_mark_failed_and_retry(self):
        record = {
            "externalId": "test-edge-fail-001",
            "source": "edge-unit-test",
            "text": "Testing failure tracking.",
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
        self.queue.enqueue(record)
        batch = self.queue.get_pending_batch(limit=1)
        record_id = batch[0]["id"]

        # Increment attempts
        self.queue.mark_failed_attempt(record_id, "Broker timeout", max_attempts=3)
        batch = self.queue.get_pending_batch(limit=1)
        self.assertEqual(batch[0]["attempts"], 1)

        # Exceed max attempts
        self.queue.mark_failed_attempt(record_id, "Broker timeout", max_attempts=2)
        stats = self.queue.get_stats()
        self.assertEqual(stats["failed"], 1)
        self.assertEqual(stats["queued"], 0)

    def test_max_queue_capacity(self):
        small_queue = SQLiteDurableQueue(db_path=self.db_path, max_queue_size=2)
        self.assertTrue(small_queue.enqueue({"externalId": "id-1", "source": "t", "timestamp": "now"}))
        self.assertTrue(small_queue.enqueue({"externalId": "id-2", "source": "t", "timestamp": "now"}))
        # 3rd insert should be rejected because max capacity is 2
        self.assertFalse(small_queue.enqueue({"externalId": "id-3", "source": "t", "timestamp": "now"}))


class TestAdapters(unittest.TestCase):
    def test_simulated_adapter_schema(self):
        adapter = SimulatedSensorAdapter(device_id="test-node-42")
        record = adapter.acquire()
        self.assertIn("externalId", record)
        self.assertIn("source", record)
        self.assertIn("title", record)
        self.assertIn("text", record)
        self.assertIn("author", record)
        self.assertIn("timestamp", record)
        self.assertEqual(record["author"], "test-node-42")

    def test_rpi_adapter_demarcation(self):
        adapter = RaspberryPiSensorAdapter(device_id="test-rpi-01")
        # On non-Raspberry Pi environments without physical sensors, acquire() returns None
        self.assertIsNone(adapter.acquire())


if __name__ == "__main__":
    unittest.main()
