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
#define CHARACTERISTIC_UUID "beb5483e-36e1-4688-b7f5-ea07361b26a8" // For testing puposes
#define WRITE_CHARACTERISTIC_UUID "d0bec44c-1e1b-4b8e-943f-7e6d47d75b17"
#define NOTIFY_CHARACTERISTIC_UUID "f2e0a1d2-9876-4d43-b217-45c48bf982c3"

BLEServer* pServer = nullptr;
BLECharacteristic* pCharacteristic = nullptr;
BLECharacteristic* pWriteCharacteristic = nullptr;
BLECharacteristic* pNotifyCharacteristic = nullptr;

const size_t DATA_SIZE = 16;

bool sendSize = false; // Flag to interact with main loop for image size notification
bool sendImage = false; // Flag to interact with main loop for image streaming
String PASSWORD = "1234";  // The password to trigger notifications

//Classes
class MainControl {
public:
  camera_fb_t *imageData;
  int n_packets;
  std::vector<int> indices;
  MainControl(){
    this->imageData = nullptr;
    this->n_packets = 0;
  }
  ~MainControl(){
    this->ReturnFrameBuffer();
  }

  void ReturnFrameBuffer(){
    if(this->imageData){
      Serial.println("Deleting image");
      esp_camera_fb_return(this->imageData);
      this->imageData = nullptr;
    }
    n_packets = 0;
    indices.clear();
  }

  void RefreshImage(){
    this->ReturnFrameBuffer(); //Return old Image
    Serial.println("Capturing Image");
    this->imageData = esp_camera_fb_get();
    this->n_packets = (this->imageData->len + DATA_SIZE - 1) / DATA_SIZE;
    Serial.println("Got "+ String(this->n_packets) + " image packets");
    for (int i = 0; i <= n_packets; ++i){//TODO: Optimize this logic
      indices.push_back(i);
    }
    this->printIndices();
    //esp_camera_fb_return(this->imageData);
  }

  void printIndices(){
    Serial.print("Returning the following slices: ");
    for (size_t i = 0; i < indices.size(); i++){
      Serial.print(String(indices[i]) + " ");
    }
    Serial.println("");
  }

  void execute(String s){
    /*
    Command format:
    new: to make a new image and automatically get notified for all the slices
    get[n1-n2-n3...] to get specified indices of an image
    */
    if (s == "new") { // Get another image and send all the packets
      this->RefreshImage();
      sendSize = true;
      //sendImage = true;
    } else if (s.startsWith("get")){

      if (!this->imageData){
        Serial.println("Error: Got GET command with no previous image.");
        return;
      }
      indices.clear();

      Serial.println("Got the GET Command");
      String s_numbers = s.substring(3); //erase get
      String number = "";

      for (int i = 0; i < s_numbers.length(); i++){
        char c = s_numbers[i];
        if (c == '-'){
          if (number.length() > 0){
            indices.push_back(number.toInt());
            number = "";
          }
        } else {
          number += c;
        }
      }

      if (number.length() > 0){
        indices.push_back(number.toInt());
      }
      this->printIndices();
      // Call the notify
      //sendImage = true;
    } else {
      Serial.println("Wrong command.");
    }
  }



};

MainControl mc;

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
      String input = rxValue.c_str();
      Serial.println(input);
      int colonIndex = input.indexOf(':');
      if (colonIndex == -1){
        Serial.println("Error: wrong input format");
        return;
      }

      String inputPassword = input.substring(0, colonIndex);
      String command = input.substring(colonIndex + 1);

      // Parse comand
      if (inputPassword == PASSWORD) {
        Serial.println("Password correct! Sending command.");
        mc.execute(command);
      } else {
        Serial.println("Incorrect password.");
      }
    }
  }
};



//Functions
void setupBLE(){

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

  // camera init
  esp_err_t err = esp_camera_init(&config);
  if (err != ESP_OK) {
    Serial.printf("Camera init failed with error 0x%x", err);
    ESP.restart();
  }

}


//Main Functions
void setup() {
  Serial.begin(115200);
  initCamera();
  setupBLE();

}
void loop() {
  if (sendSize){
    Serial.println("Notifying client");
    String message = "I'm gonna send you #" + String(mc.n_packets) + " packets";

    pNotifyCharacteristic->setValue(String(mc.n_packets).c_str());
    pNotifyCharacteristic->notify();

    Serial.println("Sent: " + message);

    sendSize = false;
  }
  if (sendImage)
  {
    uint8_t* fb = mc.imageData->buf;
    for (size_t i = 0; i < mc.indices.size(); i++){
      if (mc.indices[i] >= mc.n_packets){
        Serial.println("Error: Index #" + String(mc.indices[i]) + " out of range, skipping...");
        continue;
      }
      size_t offset = mc.indices[i] * DATA_SIZE;
      
      size_t remainingSize = mc.imageData->len - offset;
      size_t sliceSize = remainingSize < DATA_SIZE ? remainingSize : DATA_SIZE;

      std::vector<uint8_t> payload;
      payload.reserve(sliceSize + 1); // +1 for the index

      // Add the index as the first byte
      payload.push_back(mc.indices[i]);
      for (size_t j = 0; j < sliceSize; j++) {
          payload.push_back(fb[offset + j]);
      }

      pNotifyCharacteristic->setValue(payload.data(), payload.size());
      pNotifyCharacteristic->notify();
      Serial.println("Sent index #" + String(mc.indices[i]) + " with " + String(sliceSize) + " bytes of data.");
      sendImage = false;
    }
  }

  delay(20);
}