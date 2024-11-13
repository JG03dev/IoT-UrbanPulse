import asyncio
from ble_image_receiver import BLEImageReceiver
import logging

# Configure logging
logging.basicConfig(level=logging.INFO)

INTERVAL_SECONDS = 60  # Interval between each image retrieval

async def main():
    while True:
        receiver = BLEImageReceiver()
        await receiver.run()
        logging.info(f"Waiting for {INTERVAL_SECONDS} seconds before next iteration")
        await asyncio.sleep(INTERVAL_SECONDS)

if __name__ == "__main__":
    asyncio.run(main())
