import asyncio
from bleak import BleakClient, BleakScanner
import struct
from PIL import Image, ImageEnhance
import io
import numpy as np
import time
import cv2
import json
import requests
from datetime import datetime
import os
from dotenv import load_dotenv

# UUIDs from the ESP32 code
SERVICE_UUID = "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
WRITE_CHARACTERISTIC_UUID = "d0bec44c-1e1b-4b8e-943f-7e6d47d75b17"
NOTIFY_CHARACTERISTIC_UUID = "f2e0a1d2-9876-4d43-b217-45c48bf982c3"
ACK_CHARACTERISTIC_UUID = "a7c31ce4-c69b-4744-8e7c-98f0c4b159b2"
DEVICE_CITY = "Sant Cugat"

MAP ={
    "AP-7 (Km 230)": 1,
    "AP-7 (Km 200)": 2,
    "Rotonda Pere I": 3,
    "C/ Costa i Llobera": 4
}

class ESP32CameraClient:
    def __init__(self, device_names="", server_url="https://your-cloud-domain.com/upload"):
        """
        Initialize the ESP32 camera client.
        
        Args:
            device_names (str or list): Single device name as string or list of device names to connect to
            server_url (str): URL for uploading images
        """
        # Convert single string to list for consistent handling
        self.device_names = [device_names] if isinstance(device_names, str) else device_names
        self.server_url = server_url
        self.city = DEVICE_CITY
        self.client = None
        self.image_data = bytearray()
        self.expected_packets = 0
        self.received_packets = {}
        self.image_complete = asyncio.Event()
        self.current_packet_size = 0
        self.password = "1234"
        self.progress_interval = 1.0
        self.connected_device = None

    async def connect(self):
        """Scan for and connect to any ESP32 device matching one of the provided names"""
        device_names_str = '", "'.join(self.device_names)
        print(f'Scanning for devices: "{device_names_str}"...')
        
        device = None
        devices = await BleakScanner.discover()
        
        # Try to find any device that matches one of our device names
        for d in devices:
            if d.name:  # Check if device has a name
                print(d.name)
                for device_name in self.device_names:
                    if device_name in d.name:
                        device = d
                        self.connected_device = device_name
                        break
            if device:  # If we found a matching device, stop searching
                break
                
        if not device:
            raise RuntimeError(f'Could not find any device matching: "{device_names_str}"')

        print(f"Found {self.connected_device}, connecting...")
        self.client = BleakClient(device)
        await self.client.connect()
        print("Connected!")

        # Setup notification handler
        await self.client.start_notify(
            NOTIFY_CHARACTERISTIC_UUID, 
            self.notification_handler
        )

    async def disconnect(self):
        """Disconnect from the ESP32"""
        if self.client and self.client.is_connected:
            await self.client.disconnect()
            print("Disconnected!")

    async def send_command(self, command):
        """Send a command to the ESP32"""
        full_command = f"{self.password}:{command}"
        await self.client.write_gatt_char(
            WRITE_CHARACTERISTIC_UUID, 
            full_command.encode()
        )

    async def send_ack(self):
        """Send acknowledgment for received packet"""
        await self.client.write_gatt_char(
            ACK_CHARACTERISTIC_UUID,
            b'\x01'
        )

    async def send_to_cloud(self, image_data):
        """Send the image to cloud server"""
        try:
            # Create a timestamp for the filename
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            filename = f"esp32_capture_{timestamp}.jpg"
            
            # Prepare the files and data for upload
            files = {
                'image': (filename, image_data, 'image/jpeg')
            }
            
            # Additional metadata
            data = {
                'timestamp': timestamp,
                'city': self.city,
                'device_id': int(MAP[self.connected_device]),
                'size': str(len(image_data))  # Convert to string to ensure it's form-data compatible
            }
            
            print("Sending image to cloud server...")
            
            # Make sure the URL ends with /upload
            upload_url = self.server_url.rstrip('/') + '/upload'
            
            # Send the request
            response = requests.post(
                upload_url,
                files=files,
                data=data,
                timeout=30  # Add a timeout
            )
            
            # Check response
            response.raise_for_status()  # Raise an exception for bad status codes
            
            if response.status_code == 200:
                result = response.json()
                print(f"Upload successful! Image URL: {result.get('url', 'N/A')}")
                return result
            else:
                print(f"Upload failed with status code: {response.status_code}")
                print(f"Error: {response.text}")
                return None
                
        except requests.exceptions.RequestException as e:
            print(f"Network error: {e}")
            return None
        except Exception as e:
            print(f"Error sending to cloud: {e}")
            return None

    async def notification_handler(self, characteristic, data):
        """Handle incoming notifications from ESP32"""
        if len(data) == 0:
            return

        if self.expected_packets == 0:
            # This is the initial packet count notification
            self.expected_packets = int(data.decode())
            print(f"Expecting {self.expected_packets} packets")
            self.transfer_start_time = time.time()
            self.last_progress_time = self.transfer_start_time
            return

        # First byte is the packet index
        packet_index = struct.unpack('>I', data[0:4])[0]
        packet_data = data[4:]

        print(f"Packet {packet_index}: Size={len(packet_data)} bytes, "
              f"First bytes: {' '.join([f'{b:02x}' for b in packet_data[:4]])}")
        
        # Store the packet
        self.received_packets[packet_index] = packet_data
        
        # Send acknowledgment
        await self.send_ack()

        # Check if we have all packets
        current_time = time.time()
        if current_time - self.last_progress_time >= self.progress_interval:
            progress = (len(self.received_packets) / self.expected_packets) * 100
            elapsed_time = current_time - self.transfer_start_time
            transfer_rate = len(self.received_packets) / elapsed_time if elapsed_time > 0 else 0
            print(f"Progress: {progress:.1f}% ({len(self.received_packets)}/{self.expected_packets} packets) "
                  f"Rate: {transfer_rate:.1f} packets/sec")
            self.last_progress_time = current_time

        # Check if we have all packets
        if len(self.received_packets) == self.expected_packets:
            # Combine all packets in order
            self.image_data = bytearray()
            for i in range(self.expected_packets):
                if i in self.received_packets:
                    self.image_data.extend(self.received_packets[i])
                else:
                    print(f"Warning: Missing packet {i}")
             # Validate JPEG structure
            if self.validate_jpeg_data(self.image_data):
                print("JPEG structure validation passed")
                #cloud_result = await self.send_to_cloud(self.image_data)
                #if cloud_result:
                #    print("Image successfully processed and stored in cloud")
            else:
                print("JPEG structure validation failed!")
                # Save corrupted data for analysis
                with open('corrupted_image.bin', 'wb') as f:
                    f.write(self.image_data)
                print("Saved corrupted data to corrupted_image.bin")
                        
            elapsed_time = time.time() - self.transfer_start_time
            print(f"\nImage transfer complete! Time: {elapsed_time:.1f} seconds")
            print(f"Average transfer rate: {self.expected_packets / elapsed_time:.1f} packets/sec")
            self.image_complete.set()
    
    def get_missing_packets(self):
        """Return list of missing packet indices"""
        missing = []
        for i in range(self.expected_packets):
            if i not in self.received_packets:
                missing.append(i)
        return missing
    
    async def request_missing_packets(self):
        """Request any missing packets"""
        missing = self.get_missing_packets()
        if missing:
            print(f"Requesting {len(missing)} missing packets...")
            # Convert missing packet list to command format (e.g., "get1-2-3")
            command = "get" + "-".join(str(x) for x in missing)
            await self.send_command(command)

    def validate_jpeg_data(self, data):
        """Validate JPEG data structure"""
        # Check JPEG header (SOI marker)
        if data[0:2] != b'\xFF\xD8':
            print("Error: Invalid JPEG header")
            return False
        
        # Check JPEG footer (EOI marker)
        if data[-2:] != b'\xFF\xD9':
            print("Error: Invalid JPEG footer")
            return False
            
        return True

    def save_image(self, filename="captured_image.jpg"):
        """Save image with color correction options"""
        if not self.image_data:
            raise RuntimeError("No image data available")
        
        # Save original image
        with open(filename, 'wb') as f:
            f.write(self.image_data)

async def main():
    load_dotenv()
    server_url = os.getenv('CLOUD_SERVER_URL', 'https://your-cloud-domain.com/upload')

    client = ESP32CameraClient(device_names=MAP.keys(),server_url=server_url) # Este Edge va a admitir datos de trafico de estos devices
    try:
        await client.connect()
        print("Requesting new image...")
        await client.send_command("new")
        
        try:
            await asyncio.wait_for(client.image_complete.wait(), timeout=120.0)
            client.save_image("test_image.jpg")
        except asyncio.TimeoutError:
            print("Timeout waiting for image data")
            
    except Exception as e:
        print(f"Error: {e}")
    finally:
        await client.disconnect()

if __name__ == "__main__":
    asyncio.run(main())