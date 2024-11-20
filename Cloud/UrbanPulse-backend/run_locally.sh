docker build -t traffic-api .

docker run -p 8080:8080 \
  -v $PWD/key.json:/app/key.json \
  -e GOOGLE_APPLICATION_CREDENTIALS=/app/key.json \
  -e DB_USER="postgres" \
  -e DB_PASS="ftu@XE&|s(P<0\B|" \
  -e DB_NAME="postgres" \
  -e DB_HOST="iot-urban-pulse:europe-southwest1:postgres" \
  traffic-api