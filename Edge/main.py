import asyncio
from bleak import BleakClient

DEVICE_ADDRESS = "08:A6:F7:12:44:82"  # Replace with your ESP32's MAC address
WRITE_CHARACTERISTIC_UUID = "d0bec44c-1e1b-4b8e-943f-7e6d47d75b17"
NOTIFY_CHARACTERISTIC_UUID = "f2e0a1d2-9876-4d43-b217-45c48bf982c3"
PASS="1234"

# Callback to handle notifications
def notification_handler(sender, data):
    print(f"Notification from {sender}: {data.decode('utf-8')}")

async def main():
    async with BleakClient(DEVICE_ADDRESS) as client:
        if await client.is_connected():
            print("Connected to ESP32")

            # Write the password to start notifications
            command = PASS+"new"
            await client.write_gatt_char(WRITE_CHARACTERISTIC_UUID, command.encode('utf-8'))
            print(f"Sent password: {command}")

            # Start listening for notifications
            await client.start_notify(NOTIFY_CHARACTERISTIC_UUID, notification_handler)
            print("Started listening for notifications. Press Ctrl+C to stop.")
            
            # Keep the client running to receive notifications
            try:
                await asyncio.sleep(60)  # Listen for 60 seconds
            except KeyboardInterrupt:
                print("Stopped listening for notifications.")
            finally:
                await client.stop_notify(NOTIFY_CHARACTERISTIC_UUID)

asyncio.run(main())