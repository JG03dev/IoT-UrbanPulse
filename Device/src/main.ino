#include <Arduino.h>
#include <vector>

//Camera Includes
#include "esp_camera.h"
#define CAMERA_MODEL_AI_THINKER
#include "camera_pins.h"

//BLE Includes
#include <BLEDevice.h>
#include <BLEUtils.h>
#include <BLEServer.h>
#include <BLE2902.h>

//Globals
#define SERVICE_UUID        "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
#define CHARACTERISTIC_UUID "beb5483e-36e1-4688-b7f5-ea07361b26a8"
#define WRITE_CHARACTERISTIC_UUID "d0bec44c-1e1b-4b8e-943f-7e6d47d75b17"
#define NOTIFY_CHARACTERISTIC_UUID "f2e0a1d2-9876-4d43-b217-45c48bf982c3"
#define ACK_CHARACTERISTIC_UUID "a7c31ce4-c69b-4744-8e7c-98f0c4b159b2"  // New ACK characteristic

BLEServer* pServer = nullptr;
BLECharacteristic* pCharacteristic = nullptr;
BLECharacteristic* pWriteCharacteristic = nullptr;
BLECharacteristic* pNotifyCharacteristic = nullptr;
BLECharacteristic* pAckCharacteristic = nullptr;  // New ACK characteristic

const size_t DATA_SIZE = 510;  // Increased for better throughput
const unsigned long PACKET_TIMEOUT = 1000;  // 1 second timeout for packet ACK

bool deviceConnected = false;
bool sendSize = false;
bool sendImage = false;
bool waitingForAck = false;
unsigned long lastPacketTime = 0;
size_t currentPacketIndex = 0;
String PASSWORD = "1234";

//Classes
class MainControl {
public:
    camera_fb_t *imageData;
    int n_packets;
    std::vector<int> indices;
    bool isStreaming;
    
    MainControl() {
        this->imageData = nullptr;
        this->n_packets = 0;
        this->isStreaming = false;
    }
    
    ~MainControl() {
        this->ReturnFrameBuffer();
    }

    void ReturnFrameBuffer() {
        if(this->imageData) {
            Serial.println("Deleting image");
            esp_camera_fb_return(this->imageData);
            this->imageData = nullptr;
        }
        n_packets = 0;
        indices.clear();
        isStreaming = false;
    }

    bool RefreshImage() {
        this->ReturnFrameBuffer();
        Serial.println("Capturing Image");
        this->imageData = esp_camera_fb_get();
        
        if (!this->imageData) {
            Serial.println("Camera capture failed");
            return false;
        }
        
        this->n_packets = (this->imageData->len + DATA_SIZE - 1) / DATA_SIZE;
        Serial.println("Got " + String(this->n_packets) + " image packets");
        
        indices.clear();
        for (int i = 0; i < n_packets; ++i) {
            indices.push_back(i);
        }
        this->printIndices();
        return true;
    }

    void printIndices() {
        Serial.print("Returning the following slices: ");
        for (size_t i = 0; i < indices.size(); i++) {
            Serial.print(String(indices[i]) + " ");
        }
        Serial.println("");
    }

    void execute(String s) {
        if (s == "new") {
            if (RefreshImage()) {
                sendSize = true;
                sendImage = true;
                currentPacketIndex = 0;
                isStreaming = true;
            }
        } else if (s.startsWith("get")) {
            if (!this->imageData) {
                Serial.println("Error: Got GET command with no previous image.");
                return;
            }
            
            indices.clear();
            Serial.println("Got the GET Command");
            String s_numbers = s.substring(3);
            String number = "";

            for (int i = 0; i < s_numbers.length(); i++) {
                char c = s_numbers[i];
                if (c == '-') {
                    if (number.length() > 0) {
                        indices.push_back(number.toInt());
                        number = "";
                    }
                } else {
                    number += c;
                }
            }

            if (number.length() > 0) {
                indices.push_back(number.toInt());
            }
            
            this->printIndices();
            sendImage = true;
            currentPacketIndex = 0;
            isStreaming = true;
        }
    }

    bool sendNextPacket() {
        if (!isStreaming || !imageData || currentPacketIndex >= indices.size()) {
            return false;
        }

        int packetIndex = indices[currentPacketIndex];
        if (packetIndex >= n_packets) {
            Serial.println("Error: Index #" + String(packetIndex) + " out of range");
            return false;
        }

        size_t offset = packetIndex * DATA_SIZE;
        size_t remainingSize = imageData->len - offset;
        size_t sliceSize = remainingSize < DATA_SIZE ? remainingSize : DATA_SIZE;

        std::vector<uint8_t> payload;
        payload.reserve(sliceSize + 4);

        //payload.push_back(packetIndex);
        payload.push_back((packetIndex >> 24) & 0xFF);
        payload.push_back((packetIndex >> 16) & 0xFF);
        payload.push_back((packetIndex >> 8) & 0xFF);
        payload.push_back(packetIndex & 0xFF);
        for (size_t j = 0; j < sliceSize; j++) {
            payload.push_back(imageData->buf[offset + j]);
        }

        if (pNotifyCharacteristic && deviceConnected) {
            pNotifyCharacteristic->setValue(payload.data(), payload.size());
            pNotifyCharacteristic->notify();
            Serial.println("Sent index #" + String(packetIndex) + " with " + String(sliceSize) + " bytes");
            return true;
        }
        return false;
    }
};

MainControl mc;

class MyServerCallbacks : public BLEServerCallbacks {
    void onConnect(BLEServer* pServer) {
        deviceConnected = true;
        Serial.println("Client connected");
    }

    void onDisconnect(BLEServer* pServer) {
        deviceConnected = false;
        Serial.println("Client disconnected, restarting advertising");
        mc.ReturnFrameBuffer();
        BLEDevice::startAdvertising();
    }
};

class WriteCallback : public BLECharacteristicCallbacks {
    void onWrite(BLECharacteristic* pCharacteristic) override {
        std::string rxValue = pCharacteristic->getValue();
        if (rxValue.length() > 0) {
            Serial.print("Received Value: ");
            String input = rxValue.c_str();
            Serial.println(input);
            
            int colonIndex = input.indexOf(':');
            if (colonIndex == -1) {
                Serial.println("Error: wrong input format");
                return;
            }

            String inputPassword = input.substring(0, colonIndex);
            String command = input.substring(colonIndex + 1);

            if (inputPassword == PASSWORD) {
                Serial.println("Password correct! Sending command.");
                mc.execute(command);
            } else {
                Serial.println("Incorrect password.");
            }
        }
    }
};

class AckCallback : public BLECharacteristicCallbacks {
    void onWrite(BLECharacteristic* pCharacteristic) override {
        if (waitingForAck) {
            waitingForAck = false;
            currentPacketIndex++;
            lastPacketTime = millis();
        }
    }
};

void setupBLE() {
    Serial.println("Starting BLE work!");

    BLEDevice::init("AP-7 (Km 230)");
    pServer = BLEDevice::createServer();
    pServer->setCallbacks(new MyServerCallbacks());

    BLEService *pService = pServer->createService(SERVICE_UUID);
    
    pCharacteristic = pService->createCharacteristic(
        CHARACTERISTIC_UUID,
        BLECharacteristic::PROPERTY_READ
    );
    pCharacteristic->setValue("ESP32-CAM BLE Server");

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

    pAckCharacteristic = pService->createCharacteristic(
        ACK_CHARACTERISTIC_UUID,
        BLECharacteristic::PROPERTY_WRITE
    );
    pAckCharacteristic->setCallbacks(new AckCallback());

    pService->start();

    BLEAdvertising *pAdvertising = BLEDevice::getAdvertising();
    pAdvertising->addServiceUUID(SERVICE_UUID);
    pAdvertising->setScanResponse(true);
    pAdvertising->setMinPreferred(0x06);
    pAdvertising->setMinPreferred(0x12);
    BLEDevice::startAdvertising();
    
    Serial.println("BLE server ready!");
}

void initCamera(){
  camera_config_t config;
  config.ledc_channel = LEDC_CHANNEL_0;
  config.ledc_timer = LEDC_TIMER_0;
  config.pin_d0 = Y2_GPIO_NUM;
  config.pin_d1 = Y3_GPIO_NUM;
  config.pin_d2 = Y4_GPIO_NUM;
  config.pin_d3 = Y5_GPIO_NUM;
  config.pin_d4 = Y6_GPIO_NUM;
  config.pin_d5 = Y7_GPIO_NUM;
  config.pin_d6 = Y8_GPIO_NUM;
  config.pin_d7 = Y9_GPIO_NUM;
  config.pin_xclk = XCLK_GPIO_NUM;
  config.pin_pclk = PCLK_GPIO_NUM;
  config.pin_vsync = VSYNC_GPIO_NUM;
  config.pin_href = HREF_GPIO_NUM;
  config.pin_sscb_sda = SIOD_GPIO_NUM;
  config.pin_sscb_scl = SIOC_GPIO_NUM;
  config.pin_pwdn = PWDN_GPIO_NUM;
  config.pin_reset = RESET_GPIO_NUM;
  config.xclk_freq_hz = 20000000;
  config.pixel_format = PIXFORMAT_JPEG;
  //init with high specs to pre-allocate larger buffers
  if(psramFound()){
    config.frame_size = FRAMESIZE_UXGA;
    config.jpeg_quality = 10;
    config.fb_count = 2;
  } else {
    config.frame_size = FRAMESIZE_SVGA;
    config.jpeg_quality = 12;
    config.fb_count = 1;
  }
  config.pixel_format = PIXFORMAT_JPEG;
  config.frame_size = FRAMESIZE_VGA;  // Lower resolution for testing
  config.jpeg_quality = 12;  // Higher quality (0-63, lower is better)
  config.fb_count = 1;

  sensor_t *s = esp_camera_sensor_get();
  if (s) {
      s->set_brightness(s, 0);     // -2 to 2
      s->set_contrast(s, 0);       // -2 to 2
      s->set_saturation(s, 0);     // -2 to 2
      s->set_whitebal(s, 1);       // 0 = disable , 1 = enable
      s->set_awb_gain(s, 1);       // 0 = disable , 1 = enable
      s->set_wb_mode(s, 0);        // 0 to 4 - if awb_gain enabled (0 - Auto, 1 - Sunny, 2 - Cloudy, 3 - Office, 4 - Home)
      s->set_raw_gma(s, 1);        // 0 = disable , 1 = enable
      s->set_lenc(s, 1);           // 0 = disable , 1 = enable
  }

  // camera init
  esp_err_t err = esp_camera_init(&config);
  if (err != ESP_OK) {
    Serial.printf("Camera init failed with error 0x%x", err);
    ESP.restart();
  }

}


void setup() {
    Serial.begin(115200);
    initCamera();
    setupBLE();
}

void loop() {
    if (!deviceConnected) {
        delay(100);
        return;
    }

    if (sendSize) {
        Serial.println("Sending packet count notification");
        String message = String(mc.n_packets);
        pNotifyCharacteristic->setValue(message.c_str());
        pNotifyCharacteristic->notify();
        Serial.println("Sent packet count: " + message);
        sendSize = false;
    }

    if (sendImage && !waitingForAck) {
        if (currentPacketIndex >= mc.indices.size()) {
            sendImage = false;
            mc.isStreaming = false;
            Serial.println("Image transfer complete");
        } else {
            if (mc.sendNextPacket()) {
                waitingForAck = true;
                lastPacketTime = millis();
            }
        }
    }

    // Check for ACK timeout
    if (waitingForAck && (millis() - lastPacketTime > PACKET_TIMEOUT)) {
        Serial.println("Packet timeout, resending...");
        waitingForAck = false;
    }

    delay(20);
}