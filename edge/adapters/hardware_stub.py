try:
    from .base import BaseAcquisitionAdapter
except (ImportError, ValueError):
    from base import BaseAcquisitionAdapter

class RaspberryPiSensorAdapter(BaseAcquisitionAdapter):
    """
    Extensible hardware sensor acquisition adapter for physical Raspberry Pi devices.
    
    HARDWARE COMPLIANCE & LIMITATIONS:
    - This adapter is a design stub for future physical hardware deployment (e.g. BME280,
      DHT22, or DS18B20 temperature/humidity sensors attached via I2C/SPI/GPIO).
    - Physical hardware readings are ONLY acquired when running on a physical Raspberry Pi
      with supported sensor modules (e.g. adafruit-circuitpython-bme280) and GPIO permissions.
    - If hardware is not connected or initialized, this adapter explicitly returns None or
      raises a clear informative error, adhering to the capstone rule: do NOT claim to collect
      physical sensor measurements without actual hardware.
    """

    def __init__(self, device_id: str = "rpi-sensor-01", i2c_address: int = 0x76):
        self.device_id = device_id
        self.i2c_address = i2c_address
        self._hardware_available = False
        self._check_hardware()

    def _check_hardware(self):
        """Attempts to detect physical hardware and drivers."""
        try:
            import board  # type: ignore
            import busio  # type: ignore
            self._hardware_available = True
        except ImportError:
            self._hardware_available = False

    @property
    def name(self) -> str:
        status = "online" if self._hardware_available else "hardware-not-detected"
        return f"rpi-sensor[{self.device_id}:{status}]"

    def acquire(self) -> Optional[Dict[str, Any]]:
        if not self._hardware_available:
            # Explicitly do not fabricate physical readings
            return None
        
        # When physical sensor libraries are present on Raspberry Pi Linux:
        # e.g., bme280 = adafruit_bme280.Adafruit_BME280_I2C(i2c, address=self.i2c_address)
        raise NotImplementedError("Physical sensor driver active but sensor reading routine not configured.")
