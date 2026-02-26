/**
 * Push-Up Counter with MediaPipe Pose Tracking
 * 
 * Detects push-up reps by tracking elbow angle changes.
 * Uses shoulder, elbow, and wrist landmarks to calculate arm angle.
 * A push-up is counted when the user goes from UP (arms extended) 
 * to DOWN (arms bent) and back to UP.
 */

(function () {
  'use strict';

  // ─── DOM Elements ───────────────────────────────────────────
  const videoEl        = document.getElementById('webcam');
  const canvasEl       = document.getElementById('overlay');
  const placeholder    = document.getElementById('placeholder');
  const startBtn       = document.getElementById('startBtn');
  const resetBtn       = document.getElementById('resetBtn');
  const countDisplay   = document.getElementById('pushUpCount');
  const angleDisplay   = document.getElementById('currentAngle');
  const positionDisplay = document.getElementById('currentPosition');
  const avgSpeedDisplay = document.getElementById('avgSpeed');
  const elapsedDisplay = document.getElementById('elapsedTime');
  const progressFill   = document.getElementById('progressFill');
  const progressPercent = document.getElementById('progressPercent');
  const poseBadge      = document.getElementById('poseBadge');
  const poseStatus     = document.getElementById('poseStatus');
  const feedbackText   = document.getElementById('feedbackText');
  const feedbackCard   = document.getElementById('feedbackCard');

  const ctx = canvasEl.getContext('2d');

  // ─── State ──────────────────────────────────────────────────
  let pushUpCount   = 0;
  let position      = 'NONE'; // NONE | UP | DOWN
  let isRunning     = false;
  let startTime     = null;
  let timerInterval  = null;
  let repTimestamps  = [];
  let camera         = null;
  let smoothedAngle  = null;

  // ─── Thresholds ─────────────────────────────────────────────
  const ANGLE_UP       = 160;  // Arms nearly straight → UP position
  const ANGLE_DOWN     = 90;   // Arms bent → DOWN position
  const SMOOTHING      = 0.35; // Exponential smoothing factor (0-1)
  const MIN_VISIBILITY = 0.5;  // Minimum landmark visibility

  // ─── Helpers ────────────────────────────────────────────────

  /** Calculate angle (degrees) at point B given three points A-B-C */
  function calcAngle(a, b, c) {
    const radians = Math.atan2(c.y - b.y, c.x - b.x) -
                    Math.atan2(a.y - b.y, a.x - b.x);
    let angle = Math.abs(radians * 180 / Math.PI);
    if (angle > 180) angle = 360 - angle;
    return angle;
  }

  /** Format seconds → mm:ss */
  function formatTime(seconds) {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = Math.floor(seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  }

  /** Animate the counter number */
  function animateCounter() {
    countDisplay.classList.remove('pop');
    void countDisplay.offsetWidth; // trigger reflow
    countDisplay.classList.add('pop');
  }

  /** Update elapsed time display */
  function updateTimer() {
    if (!startTime) return;
    const elapsed = (Date.now() - startTime) / 1000;
    elapsedDisplay.textContent = formatTime(elapsed);
  }

  /** Calculate and display average speed */
  function updateAvgSpeed() {
    if (repTimestamps.length < 2) {
      avgSpeedDisplay.textContent = '—';
      return;
    }
    const totalTime = (repTimestamps[repTimestamps.length - 1] - repTimestamps[0]) / 1000;
    const reps = repTimestamps.length - 1;
    const repsPerMin = (reps / totalTime) * 60;
    avgSpeedDisplay.textContent = repsPerMin.toFixed(1) + ' /min';
  }

  /** Update progress bar based on current angle between UP and DOWN */
  function updateProgress(angle) {
    const clamped = Math.max(ANGLE_DOWN, Math.min(ANGLE_UP, angle));
    const pct = ((ANGLE_UP - clamped) / (ANGLE_UP - ANGLE_DOWN)) * 100;
    progressFill.style.width = pct + '%';
    progressPercent.textContent = Math.round(pct) + '%';
  }

  /** Set feedback message with optional type */
  function setFeedback(msg, type) {
    feedbackText.textContent = msg;
    feedbackCard.className = 'card feedback-card';
    if (type) feedbackCard.classList.add('feedback-' + type);
  }

  // ─── Drawing Utilities ──────────────────────────────────────

  const POSE_CONNECTIONS_CUSTOM = [
    [11, 13], [13, 15], // left arm
    [12, 14], [14, 16], // right arm
    [11, 12],           // shoulders
    [11, 23], [12, 24], // torso
    [23, 24],           // hips
    [23, 25], [25, 27], // left leg
    [24, 26], [26, 28], // right leg
  ];

  function drawLandmarks(landmarks) {
    // Draw connections
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';

    for (const [i, j] of POSE_CONNECTIONS_CUSTOM) {
      const a = landmarks[i];
      const b = landmarks[j];
      if (!a || !b || a.visibility < MIN_VISIBILITY || b.visibility < MIN_VISIBILITY) continue;

      const gradient = ctx.createLinearGradient(
        a.x * canvasEl.width, a.y * canvasEl.height,
        b.x * canvasEl.width, b.y * canvasEl.height
      );
      gradient.addColorStop(0, 'rgba(0, 230, 180, 0.8)');
      gradient.addColorStop(1, 'rgba(0, 150, 255, 0.8)');
      ctx.strokeStyle = gradient;

      ctx.beginPath();
      ctx.moveTo(a.x * canvasEl.width, a.y * canvasEl.height);
      ctx.lineTo(b.x * canvasEl.width, b.y * canvasEl.height);
      ctx.stroke();
    }

    // Draw key landmarks as dots
    const keyPoints = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
    for (const idx of keyPoints) {
      const lm = landmarks[idx];
      if (!lm || lm.visibility < MIN_VISIBILITY) continue;

      const x = lm.x * canvasEl.width;
      const y = lm.y * canvasEl.height;

      // Outer glow
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, 2 * Math.PI);
      ctx.fillStyle = 'rgba(0, 230, 180, 0.3)';
      ctx.fill();

      // Inner dot
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, 2 * Math.PI);
      ctx.fillStyle = '#00e6b4';
      ctx.fill();
    }
  }

  /** Draw angle arc at elbow */
  function drawAngleArc(shoulder, elbow, wrist, angle) {
    if (!shoulder || !elbow || !wrist) return;

    const ex = elbow.x * canvasEl.width;
    const ey = elbow.y * canvasEl.height;

    const startAngle = Math.atan2(
      shoulder.y * canvasEl.height - ey,
      shoulder.x * canvasEl.width - ex
    );
    const endAngle = Math.atan2(
      wrist.y * canvasEl.height - ey,
      wrist.x * canvasEl.width - ex
    );

    ctx.beginPath();
    ctx.arc(ex, ey, 25, startAngle, endAngle, angle > 180);
    ctx.strokeStyle = angle < ANGLE_DOWN ? '#ff4d6a' : angle > ANGLE_UP ? '#00e6b4' : '#ffc107';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Angle text
    ctx.font = '600 13px Inter, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.fillText(Math.round(angle) + '°', ex, ey - 32);
  }

  // ─── Pose Processing ───────────────────────────────────────

  function onResults(results) {
    // Resize canvas to match video
    canvasEl.width = videoEl.videoWidth;
    canvasEl.height = videoEl.videoHeight;

    ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);

    if (!results.poseLandmarks) {
      poseStatus.textContent = 'No pose detected';
      poseBadge.classList.remove('active');
      setFeedback('No body detected. Make sure your full upper body is visible.', 'warn');
      return;
    }

    poseBadge.classList.add('active');
    poseStatus.textContent = 'Tracking';

    const lm = results.poseLandmarks;

    // Draw skeleton
    drawLandmarks(lm);

    // Get landmarks for both arms
    const leftShoulder  = lm[11];
    const leftElbow     = lm[13];
    const leftWrist     = lm[15];
    const rightShoulder = lm[12];
    const rightElbow    = lm[14];
    const rightWrist    = lm[16];

    // Check visibility
    const leftVisible = leftShoulder.visibility > MIN_VISIBILITY &&
                        leftElbow.visibility > MIN_VISIBILITY &&
                        leftWrist.visibility > MIN_VISIBILITY;
    const rightVisible = rightShoulder.visibility > MIN_VISIBILITY &&
                         rightElbow.visibility > MIN_VISIBILITY &&
                         rightWrist.visibility > MIN_VISIBILITY;

    if (!leftVisible && !rightVisible) {
      setFeedback('Arms not clearly visible. Adjust your position.', 'warn');
      return;
    }

    // Calculate angles for visible arms
    let angle = 0;
    let count = 0;

    if (leftVisible) {
      const a = calcAngle(leftShoulder, leftElbow, leftWrist);
      angle += a;
      count++;
      drawAngleArc(leftShoulder, leftElbow, leftWrist, a);
    }
    if (rightVisible) {
      const a = calcAngle(rightShoulder, rightElbow, rightWrist);
      angle += a;
      count++;
      drawAngleArc(rightShoulder, rightElbow, rightWrist, a);
    }

    angle = angle / count;

    // Smooth the angle to reduce jitter
    if (smoothedAngle === null) {
      smoothedAngle = angle;
    } else {
      smoothedAngle = SMOOTHING * angle + (1 - SMOOTHING) * smoothedAngle;
    }

    const displayAngle = Math.round(smoothedAngle);
    angleDisplay.textContent = displayAngle + '°';
    updateProgress(smoothedAngle);

    // ─── Push-Up State Machine ────────────────────────────────
    if (smoothedAngle > ANGLE_UP) {
      if (position === 'DOWN') {
        // Completed a rep: went DOWN → UP
        pushUpCount++;
        countDisplay.textContent = pushUpCount;
        animateCounter();
        repTimestamps.push(Date.now());
        updateAvgSpeed();
        setFeedback('Great rep! Keep going!', 'success');
      }
      position = 'UP';
      positionDisplay.textContent = 'UP';
    } else if (smoothedAngle < ANGLE_DOWN) {
      if (position === 'NONE' || position === 'UP') {
        if (position === 'NONE') {
          setFeedback('Push-up position detected. Go up to start counting!', 'info');
        } else {
          setFeedback('Going down... push back up!', 'info');
        }
      }
      position = 'DOWN';
      positionDisplay.textContent = 'DOWN';
    } else {
      positionDisplay.textContent = position === 'NONE' ? '—' : 'MID';
    }
  }

  // ─── MediaPipe Setup ───────────────────────────────────────

  const pose = new Pose({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`,
  });

  pose.setOptions({
    modelComplexity: 1,
    smoothLandmarks: true,
    enableSegmentation: false,
    minDetectionConfidence: 0.6,
    minTrackingConfidence: 0.5,
  });

  pose.onResults(onResults);

  // ─── Controls ──────────────────────────────────────────────

  startBtn.addEventListener('click', async () => {
    if (isRunning) {
      // Stop
      if (camera) {
        camera.stop();
      }
      isRunning = false;
      startBtn.textContent = 'Start Camera';
      startBtn.classList.remove('btn-danger');
      startBtn.classList.add('btn-primary');
      clearInterval(timerInterval);
      poseStatus.textContent = 'Stopped';
      poseBadge.classList.remove('active');
      placeholder.style.display = 'flex';
      setFeedback('Session paused. Click Start Camera to resume.', '');
      return;
    }

    // Start
    try {
      startBtn.textContent = 'Loading...';
      startBtn.disabled = true;

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 1280, height: 720, facingMode: 'user' },
        audio: false,
      });

      videoEl.srcObject = stream;
      await videoEl.play();

      placeholder.style.display = 'none';

      camera = new Camera(videoEl, {
        onFrame: async () => {
          await pose.send({ image: videoEl });
        },
        width: 1280,
        height: 720,
      });

      await camera.start();

      isRunning = true;
      if (!startTime) startTime = Date.now();
      timerInterval = setInterval(updateTimer, 1000);

      startBtn.textContent = 'Stop Camera';
      startBtn.disabled = false;
      startBtn.classList.remove('btn-primary');
      startBtn.classList.add('btn-danger');

      setFeedback('Camera active! Position yourself sideways for best results.', 'info');
    } catch (err) {
      console.error('Camera error:', err);
      startBtn.textContent = 'Start Camera';
      startBtn.disabled = false;
      setFeedback('Camera access denied. Please allow camera permissions and try again.', 'warn');
    }
  });

  resetBtn.addEventListener('click', () => {
    pushUpCount = 0;
    position = 'NONE';
    smoothedAngle = null;
    repTimestamps = [];
    startTime = isRunning ? Date.now() : null;

    countDisplay.textContent = '0';
    angleDisplay.textContent = '—';
    positionDisplay.textContent = '—';
    avgSpeedDisplay.textContent = '—';
    elapsedDisplay.textContent = '00:00';
    progressFill.style.width = '0%';
    progressPercent.textContent = '0%';

    countDisplay.classList.remove('pop');
    setFeedback('Counter reset. Ready for a new set!', 'info');
  });

})();
