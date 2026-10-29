from abc import ABC, abstractmethod
from typing import Optional, Dict, Any

class BaseAcquisitionAdapter(ABC):
    """
    Abstract base class for edge data acquisition adapters.
    Extensible for simulated data sources, physical hardware sensors (e.g., Raspberry Pi),
    or edge HTTP / serial telemetry feeds.
    """

    @abstractmethod
    def acquire(self) -> Optional[Dict[str, Any]]:
        """
        Acquires a single normalized record from the source.
        
        Returns:
            Dict containing normalized fields:
                - externalId (str): stable unique identifier
                - source (str): source identifier (e.g., 'edge-sensor-sim')
                - title (str): descriptive title
                - text (str): observation text or telemetry description
                - author (str): edge device identifier
                - timestamp (str): ISO 8601 UTC timestamp
                - url (str): device or telemetry URI
            or None if no record is available.
        """
        pass

    @property
    @abstractmethod
    def name(self) -> str:
        """Name of this acquisition adapter."""
        pass
