const videoElement = document.getElementById("inputVideo");
const outputCanvas = document.getElementById("outputCanvas");
const outputContext = outputCanvas.getContext("2d");
const edgeCanvas = document.getElementById("edgeCanvas");
const edgeContext = edgeCanvas.getContext("2d");
const repCountLabel = document.getElementById("repCount");
const repStateLabel = document.getElementById("repState");

let pushupCount = 0;
let pushupState = "up";
let poseReady = false;
let cvReady = false;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const angleBetween = (a, b, c) => {
  const ab = { x: a.x - b.x, y: a.y - b.y };
  const cb = { x: c.x - b.x, y: c.y - b.y };
  const dot = ab.x * cb.x + ab.y * cb.y;
  const mag = Math.hypot(ab.x, ab.y) * Math.hypot(cb.x, cb.y);
  if (!mag) return 0;
  const cosValue = clamp(dot / mag, -1, 1);
  return (Math.acos(cosValue) * 180) / Math.PI;
};

const updateRepState = (state) => {
  pushupState = state;
  repStateLabel.textContent = state === "down" ? "Lowering" : "Rising";
};

const updateRepCount = () => {
  repCountLabel.textContent = pushupCount.toString();
};

const resizeCanvases = () => {
  const width = videoElement.videoWidth || 640;
  const height = videoElement.videoHeight || 480;
  outputCanvas.width = width;
  outputCanvas.height = height;
  edgeCanvas.width = width;
  edgeCanvas.height = height;
};

const pose = new Pose({
  locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`
});

pose.setOptions({
  modelComplexity: 1,
  smoothLandmarks: true,
  minDetectionConfidence: 0.6,
  minTrackingConfidence: 0.6
});

pose.onResults((results) => {
  poseReady = true;
  if (!results.poseLandmarks) {
    repStateLabel.textContent = "No pose";
    return;
  }

  resizeCanvases();
  outputContext.save();
  outputContext.clearRect(0, 0, outputCanvas.width, outputCanvas.height);
  outputContext.drawImage(results.image, 0, 0, outputCanvas.width, outputCanvas.height);
  drawConnectors(outputContext, results.poseLandmarks, POSE_CONNECTIONS, {
    color: "#7f8cff",
    lineWidth: 4
  });
  drawLandmarks(outputContext, results.poseLandmarks, {
    color: "#ffb86b",
    lineWidth: 2
  });
  outputContext.restore();

  const leftShoulder = results.poseLandmarks[11];
  const leftElbow = results.poseLandmarks[13];
  const leftWrist = results.poseLandmarks[15];
  const rightShoulder = results.poseLandmarks[12];
  const rightElbow = results.poseLandmarks[14];
  const rightWrist = results.poseLandmarks[16];

  const leftAngle = angleBetween(leftShoulder, leftElbow, leftWrist);
  const rightAngle = angleBetween(rightShoulder, rightElbow, rightWrist);
  const elbowAngle = (leftAngle + rightAngle) / 2;

  if (pushupState === "up" && elbowAngle < 90) {
    updateRepState("down");
  }

  if (pushupState === "down" && elbowAngle > 150) {
    pushupCount += 1;
    updateRepCount();
    updateRepState("up");
  }

  if (cvReady) {
    edgeContext.drawImage(results.image, 0, 0, edgeCanvas.width, edgeCanvas.height);
    const imageData = edgeContext.getImageData(0, 0, edgeCanvas.width, edgeCanvas.height);
    const src = cv.matFromImageData(imageData);
    const gray = new cv.Mat();
    const edges = new cv.Mat();
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    cv.Canny(gray, edges, 60, 120);
    cv.imshow(edgeCanvas, edges);
    src.delete();
    gray.delete();
    edges.delete();
  }
});

const camera = new Camera(videoElement, {
  onFrame: async () => {
    await pose.send({ image: videoElement });
  },
  width: 960,
  height: 540
});

const startCamera = async () => {
  try {
    await camera.start();
    resizeCanvases();
  } catch (error) {
    repStateLabel.textContent = "Camera blocked";
  }
};

const waitForCv = () => {
  if (cv && cv.Mat) {
    cvReady = true;
  } else {
    setTimeout(waitForCv, 100);
  }
};

waitForCv();
startCamera();

window.addEventListener("resize", resizeCanvases);
