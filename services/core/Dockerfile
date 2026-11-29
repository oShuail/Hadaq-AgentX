# The core API as one image (Railway, or any Docker host). Build context: services/core.
#   docker build -t hadaq-core services/core
#   docker run -p 8080:8080 -e DB_URL=... -e DB_USER=... -e DB_PASSWORD=... hadaq-core
FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY mvnw pom.xml ./
COPY .mvn .mvn
RUN chmod +x mvnw && ./mvnw -B -q dependency:go-offline
COPY src src
RUN ./mvnw -B -q -DskipTests package && cp target/Hadaq-*.jar /app.jar

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /app.jar app.jar
# photos and captures live here: mount a volume on /data so they survive a redeploy
ENV PHOTO_DIR=/data/photos CAPTURE_DIR=/data/captures HADAQ_WEATHER_CACHE=/data/weather_cache \
    MQTT_ENABLED=false JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75"
EXPOSE 8080
CMD ["java", "-jar", "app.jar"]
