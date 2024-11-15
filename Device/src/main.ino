#include <BLEDevice.h>
#include <BLEUtils.h>
#include <BLEServer.h>
#include <BLE2902.h>

#define SERVICE_UUID        "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
#define CHARACTERISTIC_UUID "beb5483e-36e1-4688-b7f5-ea07361b26a8" // For testing puposes
#define WRITE_CHARACTERISTIC_UUID "d0bec44c-1e1b-4b8e-943f-7e6d47d75b17"
#define NOTIFY_CHARACTERISTIC_UUID "f2e0a1d2-9876-4d43-b217-45c48bf982c3"

BLEServer* pServer = nullptr;
BLECharacteristic* pCharacteristic = nullptr;
BLECharacteristic* pWriteCharacteristic = nullptr;
BLECharacteristic* pNotifyCharacteristic = nullptr;

bool notifyEnabled = false;  // Flag to control streaming
const std::string PASSWORD = "1234";  // The password to trigger notifications


class MyServerCallbacks : public BLEServerCallbacks {
    void onConnect(BLEServer* pServer) {
      Serial.println("Client connected");
    }

    void onDisconnect(BLEServer* pServer) {
      Serial.println("Client disconnected, restarting advertising");
      // Restart advertising so it can be found again
      BLEDevice::startAdvertising();
    }
};

class WriteCallback : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic* pCharacteristic) override {
    std::string rxValue = pCharacteristic->getValue();
    if (rxValue.length() > 0) {
      Serial.print("Received Value: ");
      Serial.println(rxValue.c_str());

      // Check the password
      if (rxValue == PASSWORD) {
        Serial.println("Password correct! Starting notifications.");
        notifyEnabled = true;  // Enable notifications
      } else {
        Serial.println("Incorrect password.");
      }
    }
  }
};

void setup() {
  Serial.begin(115200);
  Serial.println("Starting BLE work!");

  BLEDevice::init("MyESP32");
  pServer = BLEDevice::createServer();
  pServer->setCallbacks(new MyServerCallbacks());

  BLEService *pService = pServer->createService(SERVICE_UUID);
  pCharacteristic = pService->createCharacteristic(
                      CHARACTERISTIC_UUID,
                      BLECharacteristic::PROPERTY_READ
                    );

  pCharacteristic->setValue("Hello World says Jan");

  pCharacteristic = pService->createCharacteristic(
                      CHARACTERISTIC_UUID,
                      BLECharacteristic::PROPERTY_READ
                    );

  pCharacteristic->setValue("Hello World says Jan");

  pWriteCharacteristic = pService->createCharacteristic(
      WRITE_CHARACTERISTIC_UUID,
      BLECharacteristic::PROPERTY_WRITE
  );

  pWriteCharacteristic->setCallbacks(new WriteCallback());

    pNotifyCharacteristic = pService->createCharacteristic(
      NOTIFY_CHARACTERISTIC_UUID,
      BLECharacteristic::PROPERTY_NOTIFY
  );

  pNotifyCharacteristic->addDescriptor(new BLE2902());

  pService->start();

  BLEAdvertising *pAdvertising = BLEDevice::getAdvertising();
  pAdvertising->addServiceUUID(SERVICE_UUID);
  pAdvertising->setScanResponse(true);
  pAdvertising->setMinPreferred(0x06);
  pAdvertising->setMinPreferred(0x12);
  BLEDevice::startAdvertising();
  Serial.println("Characteristic defined! Now you can read it in your phone!");
}

void loop() {
  // Stream notifications if enabled
  if (notifyEnabled) {
    static int counter = 0;  // Example data to send

    // Use Arduino's String class for easier concatenation
    String message = "Notification #" + String(counter);

    // Send the notification
    pNotifyCharacteristic->setValue(message.c_str());  // Convert to C-string
    pNotifyCharacteristic->notify();

    // Log the sent message
    Serial.println("Sent: " + message);

    counter++;
    delay(1000);  // Delay between notifications
  }

  delay(200);  // Keep the loop alive
}