import os
import sys
import time
import shutil
import tempfile
import urllib.request
import json
from datetime import datetime, timezone

try:
    from edge.queue import SQLiteDurableQueue
    from edge.publisher import KafkaDurablePublisher
    from edge.adapters.simulated import SimulatedSensorAdapter
    from edge.collector import EdgeCollector
except (ImportError, ModuleNotFoundError):
    from queue import SQLiteDurableQueue
    from publisher import KafkaDurablePublisher
    from adapters.simulated import SimulatedSensorAdapter
    from collector import EdgeCollector

# Ensure UTF-8 stdout on Windows
if sys.stdout.encoding != 'utf-8':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass

BACKEND_API_URL = os.getenv("BACKEND_API_URL", "http://127.0.0.1:5000")
KAFKA_BOOTSTRAP = os.getenv("KAFKA_BOOTSTRAP_SERVERS", "localhost:9092")

def query_backend_post(external_id: str, timeout_secs: int = 15) -> dict:
    """Polls Express backend API until the record is found or timeout."""
    start = time.time()
    url = f"{BACKEND_API_URL}/api/posts?search={external_id}"
    while time.time() - start < timeout_secs:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "edge-verifier"})
            with urllib.request.urlopen(req, timeout=3.0) as resp:
                if resp.status == 200:
                    data = json.loads(resp.read().decode("utf-8"))
                    if data.get("success") and data.get("data"):
                        for post in data["data"]:
                            if post.get("externalId") == external_id:
                                return post
        except Exception:
            pass
        time.sleep(1.0)
    raise TimeoutError(f"Record {external_id} was not found in MongoDB via Express API within {timeout_secs}s.")

def run_resilience_verification():
    print("=================================================================")
    print("[verify_edge_resilience] Starting Step 4 Edge Collector Tests")
    print("=================================================================")

    test_dir = tempfile.mkdtemp(prefix="edge_verify_")
    db_path = os.path.join(test_dir, "verify_queue.db")

    try:
        # TEST 1: Normal Acquisition and Kafka Delivery
        print("\n--- TEST 1: Normal Acquisition and Successful Kafka Delivery ---")
        queue = SQLiteDurableQueue(db_path=db_path)
        publisher = KafkaDurablePublisher(bootstrap_servers=KAFKA_BOOTSTRAP, topic="raw-posts")
        adapter = SimulatedSensorAdapter(device_id="edge-test-node-01", source_name="edge-collector")
        collector = EdgeCollector(adapter=adapter, queue=queue, publisher=publisher)

        # Acquire 1 record and flush to Kafka
        record = collector.step_acquire()
        if not record:
            raise RuntimeError("Failed to acquire record from simulated adapter.")
        external_id = record["externalId"]
        print(f"Acquired record: {external_id}")

        flush_res = collector.step_flush()
        print(f"Flush result: {flush_res}")
        if flush_res["delivered"] != 1:
            raise RuntimeError(f"Expected 1 delivered record, got: {flush_res}")

        stats = queue.get_stats()
        print(f"Queue stats after flush: {stats}")
        if stats["queued"] != 0 or stats["delivered"] != 1:
            raise RuntimeError(f"Unexpected queue stats: {stats}")

        print(f"Polling backend API for {external_id} to confirm end-to-end processing...")
        enriched_post = query_backend_post(external_id)
        print(f"Enriched document confirmed in MongoDB:")
        print(f"  - externalId:     {enriched_post.get('externalId')}")
        print(f"  - source:         {enriched_post.get('source')}")
        print(f"  - sentiment:      {enriched_post.get('sentiment')}")
        print(f"  - confidence:     {enriched_post.get('confidence')}")
        print(f"  - topic:          {enriched_post.get('topic')}")
        print(f"  - processedBy:    {enriched_post.get('processedBy', 'spark+ml-service')}")
        print("[OK] TEST 1 PASSED: Record acquired, queued, delivered to Kafka, and processed end-to-end.")

        # TEST 2: Duplicate Local Suppression
        print("\n--- TEST 2: Duplicate Suppression in Local Queue ---")
        duplicate_enqueued = queue.enqueue(record)
        print(f"Attempting to enqueue duplicate record [{external_id}]: accepted={duplicate_enqueued}")
        if duplicate_enqueued:
            raise RuntimeError("Queue accepted a duplicate externalId!")
        stats2 = queue.get_stats()
        if stats2["total"] != 1:
            raise RuntimeError(f"Total records in queue should be 1, got: {stats2['total']}")
        print("[OK] TEST 2 PASSED: Duplicate externalId safely rejected.")

        # TEST 3: Collector Restart and Queue Persistence
        print("\n--- TEST 3: Collector Restart and Queue Persistence ---")
        # Enqueue 2 new records while publisher is closed
        collector.stop()

        queue_restart = SQLiteDurableQueue(db_path=db_path)
        rec2 = adapter.acquire()
        rec3 = adapter.acquire()
        queue_restart.enqueue(rec2)
        queue_restart.enqueue(rec3)

        stats_before_restart = queue_restart.get_stats()
        print(f"Stats before restart: {stats_before_restart}")
        del queue_restart

        # Reopen a fresh queue instance on the exact same database file
        queue_reopened = SQLiteDurableQueue(db_path=db_path)
        stats_after_restart = queue_reopened.get_stats()
        print(f"Stats after restart:  {stats_after_restart}")
        if stats_after_restart["queued"] != 2 or stats_after_restart["delivered"] != 1:
            raise RuntimeError(f"Queue state did not persist across restart: {stats_after_restart}")
        print("[OK] TEST 3 PASSED: Local SQLite queue state persists across collector restarts.")

        # TEST 4: Offline Buffering During Kafka Unavailability
        print("\n--- TEST 4: Offline Buffering During Kafka Unavailability ---")
        # Point publisher to unreachable port
        unreachable_pub = KafkaDurablePublisher(
            bootstrap_servers="127.0.0.1:59999",  # Non-existent broker
            timeout_secs=1.5,
            base_backoff_secs=1.0,
            max_backoff_secs=2.0,
        )
        offline_collector = EdgeCollector(adapter=adapter, queue=queue_reopened, publisher=unreachable_pub)

        # Attempt to flush while broker is offline
        offline_flush = offline_collector.step_flush()
        print(f"Offline flush result: {offline_flush}")
        if offline_flush["delivered"] != 0:
            raise RuntimeError("Records falsely reported delivered while broker was offline!")

        # Verify records remain safely in 'pending' status
        offline_stats = queue_reopened.get_stats()
        print(f"Queue stats during offline state: {offline_stats}")
        if offline_stats["queued"] != 2:
            raise RuntimeError(f"Pending records lost during offline attempt! Stats: {offline_stats}")

        # Verify attempts incremented and last_error recorded
        pending_items = queue_reopened.get_pending_batch(limit=2)
        print(f"First pending item attempt count: {pending_items[0]['attempts']}")
        if pending_items[0]["attempts"] < 1:
            raise RuntimeError("Failed attempt was not recorded in SQLite queue.")
        print("[OK] TEST 4 PASSED: Records safely buffered locally; no records lost or falsely marked delivered.")

        # TEST 5: Recovery and Retransmission After Kafka Reconnection
        print("\n--- TEST 5: Recovery and Retransmission Upon Reconnection ---")
        recovery_pub = KafkaDurablePublisher(bootstrap_servers=KAFKA_BOOTSTRAP, topic="raw-posts")
        recovery_collector = EdgeCollector(adapter=adapter, queue=queue_reopened, publisher=recovery_pub)

        drain_result = recovery_collector.step_flush(batch_size=10)
        print(f"Recovery drain result: {drain_result}")
        if drain_result["delivered"] != 2:
            raise RuntimeError(f"Expected 2 retransmitted records delivered, got: {drain_result}")

        final_stats = queue_reopened.get_stats()
        print(f"Final queue stats: {final_stats}")
        if final_stats["queued"] != 0 or final_stats["delivered"] != 3:
            raise RuntimeError(f"Unexpected final queue stats: {final_stats}")
        print("[OK] TEST 5 PASSED: All buffered offline records retransmitted and marked delivered after broker ack.")

        recovery_collector.stop()

        print("\n=================================================================")
        print("[OK] ALL STEP 4 EDGE COLLECTOR VERIFICATION CHECKS PASSED!")
        print("=================================================================")

    finally:
        shutil.rmtree(test_dir, ignore_errors=True)

if __name__ == "__main__":
    run_resilience_verification()
