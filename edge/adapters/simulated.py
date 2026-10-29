import random
import uuid
from datetime import datetime, timezone
from typing import Optional, Dict, Any, List

try:
    from .base import BaseAcquisitionAdapter
except (ImportError, ValueError):
    from base import BaseAcquisitionAdapter

class SimulatedSensorAdapter(BaseAcquisitionAdapter):
    """
    Simulated sensor and edge post acquisition adapter for local development and testing.
    Generates synthetic telemetry and natural language observation logs.
    
    NOTE: This adapter produces synthetic data for testing and simulation purposes only.
    It does NOT claim to represent physical hardware measurements.
    """

    TEMPLATES = [
        {
            "sentiment": "positive",
            "title": "Edge Telemetry Report: Optimal Conditions",
            "text": "Edge device {device_id} operational report: temperature {temp:.1f}C, humidity {humidity:.1f}%, system health 100%. All edge sensors functioning smoothly with fantastic efficiency! 🚀",
        },
        {
            "sentiment": "neutral",
            "title": "Edge Telemetry Report: Routine Status",
            "text": "Edge device {device_id} periodic status check: temperature {temp:.1f}C, humidity {humidity:.1f}%, power consumption 4.2W. Standard telemetry transmission.",
        },
        {
            "sentiment": "negative",
            "title": "Edge Telemetry Warning: Anomaly Detected",
            "text": "Edge device {device_id} alert: temperature spiked to {temp_high:.1f}C! Critical thermal threshold warning and vibration variance detected. Performance degraded.",
        },
    ]

    def __init__(self, device_id: str = "edge-node-01", source_name: str = "edge-collector"):
        self.device_id = device_id
        self.source_name = source_name
        self._sequence = 0

    @property
    def name(self) -> str:
        return f"simulated-sensor[{self.device_id}]"

    def acquire(self, template_index: Optional[int] = None, custom_text: Optional[str] = None) -> Dict[str, Any]:
        """
        Acquires a simulated record with normalized schema compatible with Kafka & Spark.
        """
        self._sequence += 1
        now_utc = datetime.now(timezone.utc).isoformat()
        stable_id = f"edge-{self.device_id}-{int(datetime.now(timezone.utc).timestamp())}-{self._sequence}"

        if custom_text:
            title = f"Edge Telemetry: Custom Event #{self._sequence}"
            text = custom_text
        else:
            if template_index is not None and 0 <= template_index < len(self.TEMPLATES):
                template = self.TEMPLATES[template_index]
            else:
                template = random.choice(self.TEMPLATES)

            temp = 20.0 + random.uniform(0.5, 6.0)
            humidity = 40.0 + random.uniform(2.0, 15.0)
            temp_high = 48.0 + random.uniform(2.0, 8.0)

            title = template["title"]
            text = template["text"].format(
                device_id=self.device_id,
                temp=temp,
                humidity=humidity,
                temp_high=temp_high,
            )

        return {
            "externalId": stable_id,
            "source": self.source_name,
            "title": title,
            "text": text,
            "author": self.device_id,
            "timestamp": now_utc,
            "url": f"urn:edge:{self.device_id}:telemetry:{self._sequence}",
        }
