// ==========// AI EMERGENCY RADAR // Main JavaScript// ==========

const $ = (id) => document.getElementById(id);
const radarClientId =
  localStorage.getItem("radarClientId") ||
  (crypto.randomUUID
    ? crypto.randomUUID()
    : "device-" + Date.now() + "-" + Math.random());

localStorage.setItem("radarClientId", radarClientId);
const connectionText = $("connectionText");
const internetStatus = $("internetStatus");
const systemStatus = $("systemStatus");

const sosButton = $("sosButton");

const startDetection = $("startDetection");
const simulateEmergency = $("simulateEmergency");
const cancelAlert = $("cancelAlert");
const endSOS = $("endSOS");
const cancelSentSOS = $("cancelSentSOS");

const detectionStatus = $("detectionStatus");
const detectionMessage = $("detectionMessage");

const startVoice = $("startVoice");
const stopVoice = $("stopVoice");

const voiceStatus = $("voiceStatus");
const voiceMessage = $("voiceMessage");

const alertList = $("alertList");

let monitoringActive = false;
let countdownTimer = null;
let countdown = 10;

let recognition = null;
let voiceActive = false;

// ==========// LOAD SAVED ALERTS // ==========

let alerts = [];
let lastSentAlertTimestamp = null;
let lastSentAlertKey =
  localStorage.getItem("lastSentAlertKey") || null;
try {
  alerts = JSON.parse(
    localStorage.getItem("emergencyAlerts") || "[]"
  );

  if (!Array.isArray(alerts)) alerts = [];

} catch (error) {
  alerts = [];
}

// ========// INTERNET STATUS // ========

function updateConnection() {

  if (navigator.onLine) {

    connectionText.textContent = "● ONLINE";
    connectionText.style.color = "#00e6a0";

    internetStatus.textContent =
      "Internet: Connected";

  } else {

    connectionText.textContent = "● OFFLINE";
    connectionText.style.color = "#ffb020";

    internetStatus.textContent =
      "Internet: Disconnected";

  }
}

window.addEventListener("online", updateConnection);
window.addEventListener("offline", updateConnection);

// ===========// SAVE ALERT // ===========

function saveAlert(message) { 
  startLiveLocationTracking();

  const alertData = {
  type: message.includes("Emergency sound")
  ? "EMERGENCY_SOUND_DEMO"
  : "TEST_SOS_DEMO",
  time: new Date().toLocaleString(),
   timestamp: Date.now(),
  status: message,
  location: latestGPSLocation,
  senderId: radarClientId
};
 lastSentAlertTimestamp = alertData.timestamp;
  
  alerts.unshift(alertData);
  alerts = alerts.slice(0, 10);

 if (navigator.onLine && window.firebaseReady) {
    window.firebaseReady.then((isConnected) => {
      if (!isConnected || !window.firebaseDB || !window.fbRef || !window.fbPush) return;
      try {
        const alertsRef = window.fbRef(window.firebaseDB, "demoAlerts");
        window.fbPush(alertsRef, alertData)
  .then((newAlertRef) => {
    lastSentAlertKey = newAlertRef.key;
    localStorage.setItem("lastSentAlertKey", lastSentAlertKey);

    systemStatus.textContent =
      "System: Firebase SOS synced - END SOS READY";
  })
  .catch((err) => {
    console.error("Firebase write error:", err);
    systemStatus.textContent = "System: Firebase sync failed";
  });
      } catch (err) {
        console.error("Firebase error:", err);
      }
    });
  }

  try {

    localStorage.setItem(
      "emergencyAlerts",
      JSON.stringify(alerts)
    );

    showAlerts();

    return true;

  } catch (error) {

    console.error("Storage error:", error);
    return false;

  }
}

// ========// DISPLAY ALERTS // ========

let liveLocationUnsubscribers = [];
let activeLiveLocationAlert = null;

function showAlerts() {
  alertList.replaceChildren();
  const liveTab = $("liveLocationTab");
  const liveList = $("liveLocationList");

if (liveList) {
  liveList.replaceChildren();
}

const hasReceivedSOS = activeLiveLocationAlert !== null;

if (liveTab) {
  liveTab.hidden = !hasReceivedSOS;
}

  liveLocationUnsubscribers.forEach(unsubscribe => {
    unsubscribe();
  });
  liveLocationUnsubscribers = [];

  if (alerts.length === 0) {
    alertList.textContent = "No alerts yet.";
    return;
  }

  alerts.forEach(alertData => {
    const item = document.createElement("p");

    const isReceived =
      alertData.senderId !== radarClientId;

   item.textContent =
  (alertData.type === "SOS_CANCELLED"
    ? "SOS CANCELLED"
    : isReceived
      ? "SOS RECEIVED"
      : "SOS SENT") +
  " | " +
  alertData.time +
  " | " +
  alertData.status;

  if (
  isReceived &&
  activeLiveLocationAlert &&
  alertData.senderId === activeLiveLocationAlert.senderId &&
  alertData.timestamp === activeLiveLocationAlert.timestamp
) {
      const mapLink = document.createElement("a");

      mapLink.textContent = "📍 VIEW LIVE LOCATION";
      mapLink.href = "#";
      mapLink.style.display = "block";
      mapLink.style.marginTop = "12px";
      mapLink.style.padding = "10px";
      mapLink.style.color = "#00d9ff";
      mapLink.style.fontWeight = "bold";
      mapLink.style.border = "1px solid #00d9ff";
      mapLink.style.borderRadius = "8px";

      const locationInfo = document.createElement("small");
      const trackerItem = document.createElement("div");
trackerItem.style.padding = "12px";
trackerItem.style.marginBottom = "10px";
trackerItem.style.border = "1px solid #00d9ff";
trackerItem.style.borderRadius = "8px";

const mapContainer = document.createElement("div");

mapContainer.style.width = "100%";
mapContainer.style.height = "350px";
mapContainer.style.borderRadius = "10px";
mapContainer.style.background = "#101827";

trackerItem.appendChild(mapContainer);


let liveMap = null;
let liveMarker = null;
    let accuracyCircle = null;
let markerAnimationFrame = null;

    
if (liveList) {
  liveList.appendChild(trackerItem);
}
      locationInfo.textContent = "Location: Waiting for GPS...";
      locationInfo.style.display = "block";
      locationInfo.style.marginTop = "8px";

      
mapLink.target = "_blank";
mapLink.rel = "noopener";

mapLink.addEventListener("click", (event) => {
  if (mapLink.getAttribute("href") === "#") {
    event.preventDefault();
    alert("Live location is not available yet.");
  }
});

      item.appendChild(mapLink);
      item.appendChild(locationInfo);
  
      if (window.firebaseReady) {
  window.firebaseReady.then((connected) => {

    if (
      !connected ||
      !window.fbOnValue ||
      !alertData.senderId
    ) return;

    const liveRef = window.fbRef(
      window.firebaseDB,
      "liveLocations/" + alertData.senderId
    );

    const unsubscribe = window.fbOnValue(
      liveRef,
      (snapshot) => {

        const location = snapshot.val();

        if (
          location &&
          location.latitude != null &&
          location.longitude != null
        ) {

          
const lat = Number(location.latitude);
const lng = Number(location.longitude);
const accuracy = Number(location.accuracy || 0);
         
          mapLink.href =
  "https://www.google.com/maps?q=" + lat + "," + lng;

          locationInfo.textContent =
  "LIVE LOCATION: " +
  lat.toFixed(6) +
  ", " +
  lng.toFixed(6) +
  " | GPS Accuracy: ±" +
  accuracy.toFixed(1) +
  " meters";

          if (!liveMap) {

            liveMap = L.map(mapContainer).setView(
              [lat, lng],
              16
            );

            L.tileLayer(
              "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
              {
                attribution: "&copy; OpenStreetMap"
              }
            ).addTo(liveMap);
            
            liveMarker = L.marker([lat, lng])
              .addTo(liveMap);
                    accuracyCircle = L.circle([lat, lng], {
              radius: Math.max(accuracy, 5),
              color: "#00d9ff",
              fillColor: "#00d9ff",
              fillOpacity: 0.15,
              weight: 2
            }).addTo(liveMap);

            setTimeout(() => {
              liveMap.invalidateSize();
            }, 300);
         
} else {

  if (markerAnimationFrame !== null) {
    cancelAnimationFrame(markerAnimationFrame);
  }

  const startPosition = liveMarker.getLatLng();
  const endPosition = L.latLng(lat, lng);
  const startTime = performance.now();
  const duration = 1200;

  function animateMarker(currentTime) {
    const progress = Math.min(
      (currentTime - startTime) / duration,
      1
    );

    const smoothProgress =
      progress * progress * (3 - 2 * progress);

    const currentLat =
      startPosition.lat +
      (endPosition.lat - startPosition.lat) * smoothProgress;

    const currentLng =
      startPosition.lng +
      (endPosition.lng - startPosition.lng) * smoothProgress;

    liveMarker.setLatLng([currentLat, currentLng]);
    if (accuracyCircle) {
  accuracyCircle.setLatLng([currentLat, currentLng]);
  accuracyCircle.setRadius(accuracy);
    }

    if (progress < 1) {
      markerAnimationFrame =
        requestAnimationFrame(animateMarker);
    } else {
      markerAnimationFrame = null;
    }
  }

  markerAnimationFrame =
    requestAnimationFrame(animateMarker);

  liveMap.panTo(endPosition, {
    animate: true,
    duration: 1
  });

}


        } else {

          locationInfo.textContent =
            "Location: Waiting for sender GPS...";

        }

      }
    );

    liveLocationUnsubscribers.push(unsubscribe);

});
      }
      }

item.style.padding = "12px";
    item.style.marginBottom = "10px";
    item.style.color = "#ff7187";

    alertList.appendChild(item);
  });
}


// =================================
// MANUAL TEST SOS
// =================================


sosButton.addEventListener("click", () => {

  if (!navigator.geolocation) {
    alert("GPS is not supported on this device.");
    return;
  }

  locationStatus.textContent = "Location: Requesting GPS...";

  navigator.geolocation.getCurrentPosition(
    (position) => {

      latestGPSLocation = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
        timestamp: Date.now()
      };

      const saved = saveAlert(
        navigator.onLine
          ? "Manual test - Sent to Firebase"
          : "Manual test - Saved offline, not sent"
      );

      alert(
        saved
          ? "TEST SOS created with GPS location."
          : "Could not save test alert."
      );
    },

    (error) => {
      locationStatus.textContent = "Location: Failed";
      alert("GPS location unavailable. Test SOS not created.");
    },

    {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0
    }
  );

});


// =================================
// START MONITORING
// =================================

startDetection.addEventListener("click", () => {

  monitoringActive = true;

  detectionStatus.textContent =
    "Detection: ACTIVE";

  detectionStatus.style.color = "#00e6a0";

  systemStatus.textContent =
    "System: Demo monitoring active";

  detectionMessage.textContent =
    "Waiting for a simulated event.";

});

// =================================
// EMERGENCY COUNTDOWN
// =================================

function startCountdown(source = "manual") {

  if (!monitoringActive && source !== "sound") {
    detectionMessage.textContent = "Start monitoring first.";
    return;
  }

  if (countdownTimer !== null) return;

  countdown = 10;
  let gpsWaitSeconds = 15;
  const gpsRequestStartedAt = Date.now();

  startLiveLocationTracking();

  detectionMessage.textContent =
    source === "sound"
      ? "POSSIBLE EMERGENCY SOUND! SOS in 10 seconds."
      : "TEST EVENT DETECTED! Alert in 10 seconds.";

  countdownTimer = setInterval(() => {

    if (countdown > 0) {
      countdown--;

      detectionMessage.textContent =
        (source === "sound" ? "EMERGENCY SOUND SOS in " : "TEST SOS in ") +
        countdown +
        " seconds. Press CANCEL to stop.";

      return;
    }

    if (
      latestGPSLocation &&
      latestGPSLocation.timestamp >= gpsRequestStartedAt
    ) {

      clearInterval(countdownTimer);
      countdownTimer = null;

      const saved = saveAlert(
        source === "sound"
          ? navigator.onLine
            ? "Emergency sound detected - demo SOS sync requested"
            : "Emergency sound detected - demo SOS saved offline, not sent"
          : navigator.onLine
            ? "Automatic demo alert - Sent to Firebase"
            : "Automatic demo alert - Saved offline, not sent"
      );

      detectionMessage.textContent = saved
        ? source === "sound"
          ? "EMERGENCY SOUND ALERT RECORDED."
          : "TEST ALERT SAVED LOCALLY."
        : "Could not save alert.";

      return;
    }

    gpsWaitSeconds--;

    if (gpsWaitSeconds > 0) {
      detectionMessage.textContent =
        "GPS LOCATION WAITING... " +
        gpsWaitSeconds +
        " seconds. Press CANCEL to stop.";
    } else {
      clearInterval(countdownTimer);
      countdownTimer = null;

      detectionMessage.textContent =
        "GPS LOCATION NOT AVAILABLE. SOS NOT SENT.";
    }

  }, 1000);
}

simulateEmergency.addEventListener("click", () => {
  startCountdown("manual");
});

// =================================
// CANCEL ALERT
// =================================

cancelAlert.addEventListener("click", () => {

  if (countdownTimer !== null) {

    clearInterval(countdownTimer);
    countdownTimer = null;

  }
  
stopLiveLocationTracking();
  detectionMessage.textContent =
    "Alert cancelled. No SOS sent.";

});

endSOS.addEventListener("click", async () => {
  if (!lastSentAlertKey) {
    alert("No active Firebase SOS found.");
    return;
  }

  try {
    const connected = await window.firebaseReady;

    if (!connected || !window.fbPush || !window.fbRef) {
      alert("Firebase connection unavailable.");
      return;
    }

    const alertsRef = window.fbRef(
      window.firebaseDB,
      "demoAlerts"
    );

    await window.fbPush(alertsRef, {
      type: "SOS_CANCELLED",
      referenceKey: lastSentAlertKey,
      senderId: radarClientId,
      timestamp: Date.now(),
      time: new Date().toLocaleString(),
      status: "SOS ENDED"
    });

    lastSentAlertKey = null;
lastSentAlertTimestamp = null;

localStorage.removeItem("lastSentAlertKey");

stopLiveLocationTracking();

    detectionMessage.textContent =
      "SOS ENDED. Cancellation sent.";

  } catch (error) {
    console.error("END SOS error:", error);
    alert("Could not end SOS.");
  }
});
cancelSentSOS.addEventListener("click", async () => {
  if (!lastSentAlertKey) {
    alert("No active Firebase SOS found to cancel.");
    return;
  }

  try {
    const connected = await window.firebaseReady;

    if (!connected || !window.fbPush || !window.fbRef) {
      alert("Firebase connection unavailable.");
      return;
    }

    const alertsRef = window.fbRef(
      window.firebaseDB,
      "demoAlerts"
    );

    await window.fbPush(alertsRef, {
      type: "SOS_CANCELLED",
      referenceKey: lastSentAlertKey,
      senderId: radarClientId,
      timestamp: Date.now(),
      time: new Date().toLocaleString(),
      status: "FALSE ALARM - SOS CANCELLED"
    });

    lastSentAlertKey = null;
lastSentAlertTimestamp = null;
localStorage.removeItem("lastSentAlertKey");

stopLiveLocationTracking();

detectionMessage.textContent =
  "SOS cancellation message sent.";

  } catch (error) {
    console.error("SOS cancellation error:", error);
    alert("Could not send cancellation message.");
  }
});
// =================================
// VOICE DETECTION
// =================================

const SpeechRecognition =
  window.SpeechRecognition ||
  window.webkitSpeechRecognition;

if (!SpeechRecognition) {

  voiceStatus.textContent =
    "Voice detection unavailable";

  voiceMessage.textContent =
    "This browser does not support speech recognition.";

} else {

  recognition = new SpeechRecognition();

  recognition.lang = "en-IN";
  recognition.continuous = true;
  recognition.interimResults = false;

  recognition.onstart = () => {

    voiceStatus.textContent =
      "Microphone: ACTIVE";

    voiceMessage.textContent =
      "Listening. Demo mode only.";

  };

  recognition.onresult = (event) => {

    const transcript =
      event.results[event.results.length - 1][0]
        .transcript.toLowerCase();

    voiceMessage.textContent =
      "Heard: " + transcript;

    const helpWords = [
      "help",
      "help me",
      "help please",
      "సహాయం",
      "కాపాడండి"
    ];

    const detected = helpWords.some(word =>
      transcript.includes(word)
    );

    if (detected && monitoringActive) {

      voiceMessage.textContent =
        "HELP phrase detected. Starting TEST countdown.";

      startCountdown();

    }

  };

  recognition.onerror = (event) => {

    voiceMessage.textContent =
      "Voice error: " + event.error;

  };

  recognition.onend = () => {

    voiceStatus.textContent =
      "Microphone: OFF";

    voiceActive = false;

  };

  startVoice.addEventListener("click", () => {

    if (!monitoringActive) {

      voiceMessage.textContent =
        "Start monitoring first.";

      return;
    }

    if (!voiceActive) {

      try {

        voiceActive = true;
        recognition.start();

      } catch (error) {

        voiceActive = false;

        voiceMessage.textContent =
          "Could not start microphone.";

      }

    }

  });

  stopVoice.addEventListener("click", () => {

    voiceActive = false;

    recognition.stop();

    voiceStatus.textContent =
      "Microphone: OFF";

    voiceMessage.textContent =
      "Voice detection stopped.";

  });

}

let sirenAudioContext = null;
let sirenOscillator = null;

const enableAudioBtn = $("enableAudioBtn");
const stopAlarmBtn = $("stopAlarmBtn");
const receiverBanner = $("receiverBanner");

enableAudioBtn.addEventListener("click", () => {
  try {
    sirenAudioContext = new (
      window.AudioContext || window.webkitAudioContext
    )();

    if (sirenAudioContext.state === "suspended") {
      sirenAudioContext.resume();
    }

    enableAudioBtn.textContent = "SIREN AUDIO ENABLED";
    receiverBanner.textContent = "Siren audio is ready.";

  } catch (error) {
    receiverBanner.textContent = "Audio is not supported.";
    console.error("Audio error:", error);
  }
});

function startSiren() {
  if (!sirenAudioContext || sirenOscillator) return;

  sirenOscillator = sirenAudioContext.createOscillator();
  const gain = sirenAudioContext.createGain();

  sirenOscillator.type = "sine";
  sirenOscillator.frequency.value = 850;
  gain.gain.value = 0.08;

  sirenOscillator.connect(gain);
  gain.connect(sirenAudioContext.destination);

  sirenOscillator.start();

  stopAlarmBtn.style.display = "block";
}

function stopSiren() {
  if (sirenOscillator) {
    sirenOscillator.stop();
    sirenOscillator.disconnect();
    sirenOscillator = null;
  }

  stopAlarmBtn.style.display = "none";
  receiverBanner.textContent = "Alert acknowledged.";
}

stopAlarmBtn.addEventListener("click", stopSiren);

// =================================
// EMERGENCY SOUND DETECTION
// =================================

let glassAudioStream = null;
let glassAudioContext = null;
let glassAnalyser = null;
let glassCheckFrame = null;
let glassLastEvent = 0;
let glassBuffer = null;
let glassFrequencyBuffer = null;

function monitorGlassSound() {
  if (!glassAnalyser || !glassAudioContext) return;

  if (!glassBuffer) {
    glassBuffer = new Uint8Array(glassAnalyser.fftSize);
    glassFrequencyBuffer = new Uint8Array(
      glassAnalyser.frequencyBinCount
    );
  }

  glassAnalyser.getByteTimeDomainData(glassBuffer);
  glassAnalyser.getByteFrequencyData(glassFrequencyBuffer);

  let sum = 0;

  for (const value of glassBuffer) {
    const sample = (value - 128) / 128;
    sum += sample * sample;
  }

  const rms = Math.sqrt(sum / glassBuffer.length);
  const level = Math.min(100, Math.round(rms * 250));

  let highFrequencyEnergy = 0;

  for (let i = 1; i < glassFrequencyBuffer.length; i++) {
    if (i > glassFrequencyBuffer.length * 0.35) {
      highFrequencyEnergy += glassFrequencyBuffer[i];
    }
  }

  glassMessage.textContent =
    "Sound monitoring active: " + level + "%";

  const now = Date.now();

  if (
    rms > 0.20 &&
    highFrequencyEnergy > 1500 &&
    now - glassLastEvent > 5000
  ) {
    glassLastEvent = now;

    glassMessage.textContent =
      "POSSIBLE EMERGENCY SOUND DETECTED!";

    startCountdown("sound");
  }

  glassCheckFrame = requestAnimationFrame(monitorGlassSound);
}

const startGlassDetection = $("startGlassDetection");
const stopGlassDetection = $("stopGlassDetection");
const glassStatus = $("glassStatus");
const glassMessage = $("glassMessage");

startGlassDetection.addEventListener("click", async () => {
  try {
    glassMessage.textContent = "Requesting microphone permission...";

    glassAudioStream = await navigator.mediaDevices.getUserMedia({
      audio: true
    });

    glassAudioContext = new (
      window.AudioContext || window.webkitAudioContext
    )();

    await glassAudioContext.resume();

    const source = glassAudioContext.createMediaStreamSource(
      glassAudioStream
    );

    glassAnalyser = glassAudioContext.createAnalyser();
    glassAnalyser.fftSize = 2048;

    source.connect(glassAnalyser);

    glassLastEvent = 0;
    glassBuffer = null;
    glassFrequencyBuffer = null;

    glassStatus.textContent = "Emergency Sound Detection: ACTIVE";
    glassMessage.textContent =
      "Listening for possible emergency sounds.";

    monitorGlassSound();

  } catch (error) {
    glassStatus.textContent = "Sound Detection: OFF";
    glassMessage.textContent = "Microphone error: " + error.message;
  }
});

stopGlassDetection.addEventListener("click", () => {
  if (glassCheckFrame) {
    cancelAnimationFrame(glassCheckFrame);
    glassCheckFrame = null;
  }

  if (glassAudioStream) {
    glassAudioStream.getTracks().forEach(track => track.stop());
    glassAudioStream = null;
  }

  if (glassAudioContext) {
    glassAudioContext.close();
    glassAudioContext = null;
  }

  glassAnalyser = null;
  glassBuffer = null;
  glassFrequencyBuffer = null;

  glassStatus.textContent = "Sound Detection: OFF";
  glassMessage.textContent = "Sound detection stopped.";
});

// =================================
// GPS LOCATION MODULE
// =================================
let latestGPSLocation = null;
const getLocationBtn = $("getLocationBtn");
const locationStatus = $("locationStatus");
const locationDetails = $("locationDetails");

getLocationBtn.addEventListener("click", () => {

  if (!navigator.geolocation) {
    locationStatus.textContent =
      "Location: Not Supported";
    return;
  }

  locationStatus.textContent =
    "Location: Requesting Permission...";

  navigator.geolocation.getCurrentPosition(
    (position) => {

      const latitude = position.coords.latitude;
      const longitude = position.coords.longitude;
      latestGPSLocation = {
      latitude: latitude,
      longitude: longitude,
      timestamp: Date.now()
    };

      locationStatus.textContent =
        "Location: Successfully Detected";

      locationDetails.textContent =
        "Latitude: " + latitude +
        " | Longitude: " + longitude;

    },

    (error) => {

      locationStatus.textContent =
        "Location: Failed";

      locationDetails.textContent =
        error.message;

    },

    {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0
    }

  );

});

// =================================
// LIVE GPS TRACKING
// =================================

let liveLocationWatchId = null;

function startLiveLocationTracking() {

  if (!navigator.geolocation) {
    locationStatus.textContent =
      "Live GPS: Not Supported";
    return;
  }

  if (liveLocationWatchId !== null) return;

  locationStatus.textContent =
    "Live GPS: Starting...";

  liveLocationWatchId =
    navigator.geolocation.watchPosition(

      async (position) => {

        
latestGPSLocation = {
  latitude: position.coords.latitude,
  longitude: position.coords.longitude,
  accuracy: position.coords.accuracy,
  timestamp: Date.now()
};


        locationStatus.textContent =
          "Live GPS: ACTIVE";

        locationDetails.textContent =
          "Latitude: " +
          latestGPSLocation.latitude +
          " | Longitude: " +
          latestGPSLocation.longitude;

        if (navigator.onLine && window.firebaseReady) {

          const connected =
            await window.firebaseReady;

          if (connected && window.fbSet) {

            const liveRef = window.fbRef(
              window.firebaseDB,
              "liveLocations/" + radarClientId
            );

            await window.fbSet(
              liveRef,
              latestGPSLocation
            );

          }
        }

      },

      (error) => {
        locationStatus.textContent =
          "Live GPS Error: " + error.message;
      },

      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 15000
      }

    );
}

function stopLiveLocationTracking() {

  if (liveLocationWatchId !== null) {

    navigator.geolocation.clearWatch(
      liveLocationWatchId
    );

    liveLocationWatchId = null;
  }

  locationStatus.textContent =
    "Live GPS: STOPPED";
  
  if (window.firebaseReady) {
    window.firebaseReady.then(async (isConnected) => {
      if (
        !isConnected ||
        !window.fbRemove ||
        !window.fbRef
      ) return;

      const liveRef = window.fbRef(
        window.firebaseDB,
        "liveLocations/" + radarClientId
      );

      await window.fbRemove(liveRef);
    });
  }  
}

// =================================
// INITIALIZE
// =================================

updateConnection();
showAlerts();

systemStatus.textContent = "Connecting to Firebase...";

window.addEventListener("load", () => {
  if (!window.firebaseReady) return;

  window.firebaseReady.then((isConnected) => {
    if (
      !isConnected ||
      !window.firebaseDB ||
      !window.fbRef ||
      !window.fbOnValue
    ) {
      return;
    }

    const liveRef = window.fbRef(
      window.firebaseDB,
      "demoAlerts"
    );

    let previousAlertIds = new Set();
    let initialSnapshotReceived = false;

    window.fbOnValue(
      liveRef,
      (snapshot) => {
        const data = snapshot.val();

        if (!data) {
          alerts = [];
          activeLiveLocationAlert = null;
          previousAlertIds.clear();
          showAlerts();
          initialSnapshotReceived = true;
          return;
        }

        const entries = Object.entries(data);
                if (!initialSnapshotReceived) {
          const cancelledKeys = new Set(
            entries
              .filter(([id, item]) => item.type === "SOS_CANCELLED")
              .map(([id, item]) => item.referenceKey)
          );

          const pendingAlerts = entries
            .filter(([id, item]) =>
              item.senderId !== radarClientId &&
              item.type !== "SOS_CANCELLED" &&
              !cancelledKeys.has(id) &&
              Date.now() - Number(item.timestamp) <= 30 * 60 * 1000
            )
            .sort((a, b) =>
              Number(b[1].timestamp) - Number(a[1].timestamp)
            );

          if (pendingAlerts.length > 0) {
            const latest = pendingAlerts[0];

            activeLiveLocationAlert = {
              ...latest[1],
              firebaseKey: latest[0]
            };

            const banner = $("receiverBanner");

            if (banner) {
              banner.textContent = "NEW SOS ALERT RECEIVED!";
              banner.classList.add("sos-active");
            }

            startSiren();
          }
                }

        if (initialSnapshotReceived) {
          const newAlerts = entries.filter(
            ([id]) => !previousAlertIds.has(id)
          );

         const receivedAlerts = newAlerts.filter(
  ([id, alertData]) =>
    alertData.senderId !== radarClientId &&
    alertData.type !== "SOS_CANCELLED"
);

          const sentAlerts = newAlerts.filter(
            ([id, alertData]) =>
              alertData.senderId === radarClientId
          );
          const cancellationAlerts = newAlerts.filter(
  ([id, alertData]) =>
    alertData.senderId !== radarClientId &&
    alertData.type === "SOS_CANCELLED"
);
          if (cancellationAlerts.length > 0) {
  const latestCancellation =
    cancellationAlerts[cancellationAlerts.length - 1][1];

if (
  activeLiveLocationAlert &&
  (
    activeLiveLocationAlert.firebaseKey ===
      latestCancellation.referenceKey ||
    activeLiveLocationAlert.senderId ===
      latestCancellation.senderId
  )
) {
    activeLiveLocationAlert = null;
    stopSiren();

    const banner = $("receiverBanner");

    if (banner) {
      banner.textContent =
        "SOS CANCELLED - FALSE ALARM";
      banner.classList.remove("sos-active");
      banner.classList.remove("sos-sent");
    }
  }
}

          const banner = $("receiverBanner");

          if (
            sentAlerts.length > 0 &&
            receivedAlerts.length === 0
          ) {
            if (banner) {
              banner.textContent =
                "SOS SENT SUCCESSFULLY!";
              banner.classList.remove("sos-active");
              banner.classList.add("sos-sent");
            }
          }

          if (receivedAlerts.length > 0) {
          const latestReceived = receivedAlerts[receivedAlerts.length - 1];

activeLiveLocationAlert = {
  ...latestReceived[1],
  firebaseKey: latestReceived[0]
};
            if (banner) {
              banner.textContent =
            "NEW SOS ALERT RECEIVED!";
              banner.classList.remove("sos-sent");
              banner.classList.add("sos-active");
            }

            startSiren();
          }

          if (newAlerts.length > 0) {
            console.log(
              "NEW LIVE SOS ALERT:",
              newAlerts
            );
          }
        }

        previousAlertIds = new Set(
          entries.map(([id]) => id)
        );

        alerts = entries
          .map(([id, alertData]) => alertData)
          .reverse()
          .slice(0, 10);

        showAlerts();
        initialSnapshotReceived = true;
      },
      (error) => {
        console.error(
          "Firebase read error:",
          error
        );

        systemStatus.textContent =
          "System: Receiver Error";
      }
    );
  });
});

