#include "esp_camera.h"
#define CAMERA_MODEL_AI_THINKER
#include "camera_pins.h"

#include <BLEDevice.h>
#include <BLEUtils.h>
#include <BLEServer.h>
#include <BLE2902.h>

#define SERVICE_UUID "4fafc201-1fb5-459e-8fcc-c5c9c331914b"

BLECharacteristic *pControlCharacteristic;
#define CONTROL_CHARACTERISTIC_UUID "ad947654-3f6f-498b-9867-ddcef99fa386"
BLECharacteristic *pImageCharacteristic;
#define IMAGE_CHARACTERISTIC_UUID "beb5483e-36e1-4688-b7f5-ea07361b26a8"

BLECharacteristic *pAuthCharacteristic;
#define AUTH_CHARACTERISTIC_UUID "2432126f-0280-41f0-887e-713f2aa01684"

bool isAuthenticated = false;
const std::string password = "1234";

class AuthCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *pCharacteristic) {
    std::string value = std::string(pCharacteristic->getValue().c_str());
    if (value == password) {
      isAuthenticated = true;
      Serial.println("Client authenticated");
    } else {
      isAuthenticated = false;
      Serial.println("Authentication failed");
    }
  }
};


void ultraResetCamera() {
    Serial.println("Performing ultra reset sequence");
    
    // 1. Fully deinitialize camera
    esp_camera_deinit();
    delay(100);
    
    // 2. Power cycle
    pinMode(PWDN_GPIO_NUM, OUTPUT);
    pinMode(RESET_GPIO_NUM, OUTPUT);
    
    // Power down
    digitalWrite(PWDN_GPIO_NUM, HIGH);
    delay(200);
    
    // Hard reset while powered down
    digitalWrite(RESET_GPIO_NUM, LOW);
    delay(200);
    digitalWrite(RESET_GPIO_NUM, HIGH);
    delay(200);
    
    // Power up
    digitalWrite(PWDN_GPIO_NUM, LOW);
    delay(300);  // Give extra time to stabilize
}

void captureAndSendImage() {
    if (!isAuthenticated) {
        Serial.println("Client not authenticated");
        return;
    }

    // Full reset and reinit sequence
    Serial.println("Starting capture sequence");
    ultraResetCamera();
    initCamera();
    delay(500);  // Give camera time to stabilize
    
    Serial.println("Taking picture...");
    camera_fb_t *fb = esp_camera_fb_get();
    if (!fb) {
        Serial.println("Camera capture failed");
        return;
    }

    Serial.printf("Picture taken! Size: %zu bytes\n", fb->len);

    // Send image data in chunks
    int chunkSize = 16;
    int length = fb->len;
    uint8_t *imageData = fb->buf;

    for (int i = 0; i < length; i += chunkSize) {
        int packetSize = ((i + chunkSize) < length) ? chunkSize : length - i;
        pImageCharacteristic->setValue(imageData + i, packetSize);
        pImageCharacteristic->notify();
        delay(10);
    }

    esp_camera_fb_return(fb);
    Serial.println("Image sent successfully!");
    
    // Optionally deinitialize camera after sending
    esp_camera_deinit();
}

class ControlCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *pCharacteristic) {
    std::string value = std::string(pCharacteristic->getValue().c_str());
    if (value == "capture" && isAuthenticated) {
      captureAndSendImage();
    } else {
      Serial.println("Unauthorized access attempt");
    }
  }
};

void initBLE(){
  Serial.println("Starting BLE work!");
  BLEDevice::init("MyESP32");
  BLEServer *pServer = BLEDevice::createServer();
  BLEService *pService = pServer->createService(SERVICE_UUID);
  Serial.println("Bluetooth initialized");
  pAuthCharacteristic = pService->createCharacteristic(
    CONTROL_CHARACTERISTIC_UUID,
    BLECharacteristic::PROPERTY_WRITE
  );
  pAuthCharacteristic->setCallbacks(new AuthCallbacks());

  pControlCharacteristic = pService->createCharacteristic(
    IMAGE_CHARACTERISTIC_UUID,
    BLECharacteristic::PROPERTY_WRITE
  );
  pControlCharacteristic->setCallbacks(new ControlCallbacks());

  pImageCharacteristic = pService->createCharacteristic(
    AUTH_CHARACTERISTIC_UUID,
    BLECharacteristic::PROPERTY_READ |
    BLECharacteristic::PROPERTY_NOTIFY
  );
  pImageCharacteristic->addDescriptor(new BLE2902());

  pService->start();
  pServer->getAdvertising()->start();
  Serial.println("Waiting for client connection...");
  Serial.println("The device started, now you can pair it with bluetooth");
}

void initCamera() {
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
  
  if(psramFound()){
    config.frame_size = FRAMESIZE_SVGA;
    config.jpeg_quality = 12;
    config.fb_count = 3;
    config.grab_mode = CAMERA_GRAB_LATEST;
  } else {
    config.frame_size = FRAMESIZE_VGA;
    config.jpeg_quality = 12;
    config.fb_count = 1;
    config.grab_mode = CAMERA_GRAB_LATEST;
  }

  // Deinitialize first in case camera was already initialized
  esp_err_t err = esp_camera_init(&config);
  if (err != ESP_OK) {
      Serial.printf("Camera init failed with error 0x%x", err);
      return;
  }
  sensor_t * s = esp_camera_sensor_get();
  if (s) {
      // Basic settings
      s->set_brightness(s, 1);
      s->set_contrast(s, 1);
      s->set_saturation(s, -1);
      
      // Timing-related settings
      s->set_exposure_ctrl(s, 1);
      s->set_gain_ctrl(s, 1);
      s->set_raw_gma(s, 1);
      
      // Force manual frame control
      s->set_reg(s, 0x0, 0xFF, 0x01);  // Software reset of sensor
  }
}

void setup() {
  Serial.begin(115200);
  
  // Configure pins early
  pinMode(RESET_GPIO_NUM, OUTPUT);
  pinMode(PWDN_GPIO_NUM, OUTPUT);
  
  initCamera();
  initBLE();
}


void loop() {
}