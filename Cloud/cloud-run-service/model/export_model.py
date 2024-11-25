from ultralytics import YOLO

# Load your trained model
model = YOLO('yolo11l.pt')  # or your custom trained model

# Export the model
model.export(format='onnx', dynamic=True, simplify=True)