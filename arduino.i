#include <WiFi.h>
#include <HTTPClient.h>
#include <DHT.h>
#include <ArduinoJson.h>

#define DHTPIN    4
#define DHTTYPE   DHT11
DHT dht(DHTPIN, DHTTYPE);

const char* ssid        = "deku";
const char* password    = "12taman9";

// ✅ FIX 1: URL must point directly to the REST endpoint, not just the base URL
const char* supabaseUrl = "https://qgiwyvkoxarkbkoeqtvn.supabase.co/rest/v1/sensor_data";
const char* supabaseKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFnaXd5dmtveGFya2Jrb2VxdHZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ5MzQxNzIsImV4cCI6MjA5MDUxMDE3Mn0.DbOYBMyjn0jrmrBF2FoXc4-XeZTzaL0-Pgg8iihomLc";

float computeHeatIndex(float t, float h) {
  if (t < 27.0) return t;
  return -8.78469 + 1.61139411*t + 2.338549*h
         - 0.14611605*t*h - 0.012308094*t*t
         - 0.016424828*h*h + 0.002211732*t*t*h
         + 0.00072546*t*h*h - 0.000003582*t*t*h*h;
}

void connectWiFi() {
  Serial.print("Connecting to WiFi");
  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, password);
  int tries = 0;
  while (WiFi.status() != WL_CONNECTED && tries < 40) {
    delay(500);
    Serial.print(".");
    tries++;
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\nWiFi connected! IP: " + WiFi.localIP().toString());
  } else {
    Serial.println("\nWiFi failed — will retry.");
  }
}

void setup() {
  Serial.begin(115200);
  delay(1000); // ✅ FIX 2: Give serial monitor time to open
  dht.begin();
  connectWiFi();
}

void loop() {
  delay(2000); // ✅ FIX 3: DHT11 needs at least 2s between reads

  float humidity    = dht.readHumidity();
  float temperature = dht.readTemperature();

  if (isnan(humidity) || isnan(temperature)) {
    Serial.println("ERROR: Sensor read failed! Check wiring on GPIO4.");
    return;
  }

  float heatIndex = computeHeatIndex(temperature, humidity);
  Serial.printf("Temp: %.1f C  Humidity: %.1f%%  Heat Index: %.1f C\n",
                temperature, humidity, heatIndex);

  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("WiFi lost. Reconnecting...");
    WiFi.disconnect();
    delay(1000);
    connectWiFi();
    return;
  }

  // ✅ FIX 4: Use WiFiClientSecure is NOT needed — HTTPClient handles HTTPS
  HTTPClient http;
  
  // ✅ FIX 5: Begin with just the URL string (works on ESP32 Arduino core)
  http.begin(supabaseUrl);
  
  http.addHeader("Content-Type",  "application/json");
  http.addHeader("apikey",        supabaseKey);
  http.addHeader("Authorization", String("Bearer ") + supabaseKey);
  http.addHeader("Prefer",        "return=minimal");
  http.setTimeout(15000); // ✅ FIX 6: Longer timeout for HTTPS handshake

  StaticJsonDocument<128> doc;
  doc["temperature"] = round(temperature * 10.0) / 10.0;
  doc["humidity"]    = round(humidity    * 10.0) / 10.0;
  doc["heat_index"]  = round(heatIndex   * 10.0) / 10.0;
  String body;
  serializeJson(doc, body);

  Serial.println("Sending: " + body);  // ✅ FIX 7: Debug — print what we're sending

  int code = http.POST(body);

  if (code == 201) {
    Serial.println("✓ Sent to Supabase successfully");
  } else if (code > 0) {
    // ✅ FIX 8: Print full response body to understand the error
    Serial.printf("✗ Supabase HTTP error %d\n", code);
    Serial.println("Response: " + http.getString());
  } else {
    // Negative code = connection-level error
    Serial.printf("✗ Connection failed. Error code: %d\n", code);
    Serial.println("Possible causes: no internet, wrong URL, SSL issue");
  }

  http.end();
  delay(3000); // Wait remaining time to hit ~5s total
}
