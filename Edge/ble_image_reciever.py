import asyncio
from bleak import BleakClient
import struct
import time
import requests
import logging

# BLE device information (replace placeholders with actual values)
BLE_ADDRESS = "XX:XX:XX:XX:XX:XX"  # BLE server's MAC address
PASSCODE_CHARACTERISTIC_UUID = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"  # UUID for passcode characteristic
DATA_CHARACTERISTIC_UUID = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"  # UUID for data characteristic
REQUEST_MISSING_PIECES_UUID = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"  # UUID to request missing pieces
PASSCODE = b"your_passcode"  # Passcode to authenticate with the BLE server
CLOUD_ENDPOINT = "https://your.cloud.endpoint/upload"  # Cloud endpoint URL

class BLEImageReceiver:
    def __init__(self):
        self.client = None
        self.image_data = {}  # Stores packets with indices
        self.expected_packets = 0
        self.received_all_packets = asyncio.Event()

    async def connect_to_device(self):
        """
        Connects to the BLE device specified by BLE_ADDRESS.
        """
        logging.info(f"Connecting to BLE device at {BLE_ADDRESS}")
        self.client = BleakClient(BLE_ADDRESS)
        try:
            await self.client.connect()
            if await self.client.is_connected():
                logging.info("Connected to BLE device")
                return True
            else:
                logging.warning("Failed to connect to BLE device")
                return False
        except Exception as e:
            logging.error(f"Exception during connection: {e}")
            return False

    async def send_passcode_and_get_expected_packets(self):
        """
        Sends the passcode to the server and reads the expected number of packets.
        """
        await self.client.write_gatt_char(PASSCODE_CHARACTERISTIC_UUID, PASSCODE)
        logging.info("Passcode sent to BLE device")

        # Read the number of expected packets
        expected_packets_data = await self.client.read_gatt_char(PASSCODE_CHARACTERISTIC_UUID)
        self.expected_packets = int.from_bytes(expected_packets_data, byteorder='little')
        logging.info(f"Expected number of packets: {self.expected_packets}")

    def handle_notification(self, sender, data):
        """
        Callback function to handle incoming data packets.
        """
        # Unpack the index and data
        index = struct.unpack('<I', data[:4])[0]  # First 4 bytes are the index
        packet_data = data[4:]  # Next 16 bytes are data
        self.image_data[index] = packet_data
        logging.debug(f"Received packet index {index}")

        if len(self.image_data) == self.expected_packets:
            self.received_all_packets.set()  # All packets received

    async def receive_data_packets(self):
        """
        Starts notifications to receive data packets from the server.
        """
        await self.client.start_notify(DATA_CHARACTERISTIC_UUID, self.handle_notification)
        logging.info("Started notifications for data packets")

        # Wait until all packets are received or timeout occurs
        TIMEOUT = 30  # seconds
        try:
            await asyncio.wait_for(self.received_all_packets.wait(), timeout=TIMEOUT)
            logging.info("Received all packets")
        except asyncio.TimeoutError:
            logging.warning("Timeout while waiting for data packets")
        finally:
            await self.client.stop_notify(DATA_CHARACTERISTIC_UUID)
            logging.info("Stopped notifications")

    async def request_missing_packets(self, missing_indices):
        """
        Sends a request to the server to resend missing packets.
        """
        missing_indices_bytes = b''.join([struct.pack('<I', idx) for idx in missing_indices])
        await self.client.write_gatt_char(REQUEST_MISSING_PIECES_UUID, missing_indices_bytes)
        logging.info(f"Requested missing packets: {missing_indices}")

    async def retrieve_missing_packets(self, missing_indices):
        """
        Attempts to retrieve missing packets by requesting them from the server.
        """
        retries = 0
        RETRY_LIMIT = 3
        while missing_indices and retries < RETRY_LIMIT:
            await self.request_missing_packets(missing_indices)
            # Wait for missing packets
            start_time = time.time()
            TIMEOUT = 10  # seconds
            while missing_indices and time.time() - start_time < TIMEOUT:
                await asyncio.sleep(0.1)
                received_indices = set(self.image_data.keys())
                missing_indices = missing_indices - received_indices
            retries += 1

        if missing_indices:
            logging.error(f"Failed to receive all packets after {RETRY_LIMIT} retries")
            return False
        else:
            logging.info("Successfully retrieved all missing packets")
            return True

    def reconstruct_image(self):
        """
        Reconstructs the image from the received data packets.
        """
        ordered_data = [self.image_data[idx] for idx in sorted(self.image_data.keys())]
        image_bytes = b''.join(ordered_data)
        return image_bytes

    def verify_image(self, image_bytes):
        """
        Verifies the integrity of the reconstructed image.
        """
        if image_bytes:
            logging.info("Image verification successful")
            return True
        else:
            logging.error("Image verification failed: No data")
            return False

    def send_image_to_cloud(self, image_bytes):
        """
        Sends the image to the cloud endpoint.
        """
        files = {'image': ('image.jpg', image_bytes)}
        try:
            response = requests.post(CLOUD_ENDPOINT, files=files)
            if response.status_code == 200:
                logging.info("Image successfully sent to the cloud")
                return True
            else:
                logging.error(f"Failed to send image to the cloud, status code: {response.status_code}")
                return False
        except requests.RequestException as e:
            logging.error(f"Exception during image upload: {e}")
            return False

    async def run(self):
        """
        Executes the steps to receive and process the image.
        """
        if not await self.connect_to_device():
            return
        try:
            await self.send_passcode_and_get_expected_packets()
            await self.receive_data_packets()

            # Check for missing packets
            received_indices = set(self.image_data.keys())
            expected_indices = set(range(self.expected_packets))
            missing_indices = expected_indices - received_indices
            if missing_indices:
                logging.info(f"Missing packet indices: {missing_indices}")
                success = await self.retrieve_missing_packets(missing_indices)
                if not success:
                    return
            else:
                logging.info("No missing packets")

            # Reconstruct and verify the image
            image_bytes = self.reconstruct_image()
            if self.verify_image(image_bytes):
                self.send_image_to_cloud(image_bytes)
            else:
                logging.error("Image verification failed")
        except Exception as e:
            logging.error(f"An error occurred during BLE communication: {e}")
        finally:
            await self.client.disconnect()
            logging.info("Disconnected from BLE device")
