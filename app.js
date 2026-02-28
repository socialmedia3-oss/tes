/**
 * PushUpCounter — AI-powered push-up counter with MediaPipe Pose tracking.
 *
 * Features:
 *  - Real-time pose detection & skeleton overlay
 *  - Automatic push-up counting via elbow angle analysis
 *  - Body alignment / form feedback
 *  - Progress ring tied to a configurable goal
 *  - Rep-time history with sparkline bars
 *  - Pace (reps/min) calculation
 *  - Session timer & FPS counter
 *  - Audio feedback (Web Audio API beeps)
 *  - Goal celebration with confetti
 *  - Pause / Resume / Reset controls
 */

class PushUpCounter {
    constructor() {
        // ---- DOM refs ----
        this.videoElement   = document.getElementById('videoElement');
        this.canvasElement  = document.getElementById('canvasElement');
        this.canvasCtx      = this.canvasElement.getContext('2d');

        // Stats
        this.pushupCountEl  = document.getElementById('pushupCount');
        this.positionEl     = document.getElementById('position');
        this.angleEl        = document.getElementById('angle');
        this.formFeedbackEl = document.getElementById('formFeedback');
        this.paceDisplayEl  = document.getElementById('paceDisplay');

        // Status
        this.statusBadgeEl  = document.getElementById('statusBadge');
        this.statusDotEl    = document.getElementById('statusDot');
        this.statusTextEl   = document.getElementById('statusText');

        // Video overlays
        this.timerDisplayEl   = document.getElementById('timerDisplay');
        this.fpsDisplayEl     = document.getElementById('fpsDisplay');
        this.overlayMessageEl = document.getElementById('overlayMessage');
        this.angleValueEl     = document.getElementById('angleValue');
        this.angleArcPathEl   = document.getElementById('angleArcPath');
        this.noCameraMsgEl    = document.getElementById('noCameraMsg');

        // Progress ring
        this.progressRingEl = document.getElementById('progressRing');
        this.ringCircumference = 2 * Math.PI * 88; // r=88

        // Goal
        this.goalValueEl = document.getElementById('goalValue');
        this.goalDownBtn = document.getElementById('goalDown');
        this.goalUpBtn   = document.getElementById('goalUp');

        // History
        this.historyBarsEl  = document.getElementById('historyBars');
        this.historyAvgEl   = document.getElementById('historyAvg');
        this.historyTotalEl = document.getElementById('historyTotal');

        // Controls
        this.resetBtn  = document.getElementById('resetBtn');
        this.toggleBtn = document.getElementById('toggleBtn');

        // ---- State ----
        this.pushupCount = 0;
        this.isDown      = false;
        this.isUp        = true;
        this.isPaused    = false;
        this.goal        = 20;

        this.minAngle = 70;
        this.maxAngle = 160;

        this.pose   = null;
        this.stream = null;

        // Timing
        this.sessionStart   = null;
        this.timerInterval  = null;
        this.lastRepTime    = null;
        this.repDurations   = [];   // seconds per rep

        // FPS
        this.frameCount     = 0;
        this.lastFpsUpdate  = performance.now();
        this.currentFps     = 0;

        // Audio context (lazy)
        this.audioCtx = null;

        // Smoothing for angle display
        this.smoothAngle = null;

        // ---- Init ----
        this.bindEvents();
        this.updateGoalDisplay();
        this.updateProgressRing();
        this.initializePose();
    }

    /* ---------- Events ---------- */

    bindEvents() {
        this.resetBtn.addEventListener('click', () => this.reset());
        this.toggleBtn.addEventListener('click', () => this.togglePause());
        this.goalDownBtn.addEventListener('click', () => this.adjustGoal(-5));
        this.goalUpBtn.addEventListener('click', () => this.adjustGoal(5));
    }

    /* ---------- Goal ---------- */

    adjustGoal(delta) {
        this.goal = Math.max(5, Math.min(100, this.goal + delta));
        this.updateGoalDisplay();
        this.updateProgressRing();
    }

    updateGoalDisplay() {
        this.goalValueEl.textContent = this.goal;
    }

    /* ---------- Progress Ring ---------- */

    updateProgressRing() {
        const progress = Math.min(this.pushupCount / this.goal, 1);
        const offset = this.ringCircumference * (1 - progress);
        this.progressRingEl.style.strokeDashoffset = offset;

        // Glow when complete
        const ring = document.querySelector('.counter-ring');
        if (progress >= 1) {
            ring.style.filter = 'drop-shadow(0 0 28px rgba(192,132,252,0.5))';
        } else {
            ring.style.filter = 'drop-shadow(0 0 20px rgba(129,140,248,0.25))';
        }
    }

    /* ---------- MediaPipe Pose ---------- */

    initializePose() {
        this.pose = new Pose({
            locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`
        });

        this.pose.setOptions({
            modelComplexity: 1,
            smoothLandmarks: true,
            enableSegmentation: false,
            smoothSegmentation: false,
            minDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5
        });

        this.pose.onResults((results) => this.onResults(results));
        this.startCamera();
    }

    /* ---------- Camera ---------- */

    async startCamera() {
        try {
            this.stream = await navigator.mediaDevices.getUserMedia({
                video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }
            });

            this.videoElement.srcObject = this.stream;

            this.videoElement.onloadedmetadata = () => {
                this.canvasElement.width  = this.videoElement.videoWidth;
                this.canvasElement.height = this.videoElement.videoHeight;
                this.noCameraMsgEl.classList.add('hidden');
                this.updateStatus('Ready — start exercising!', 'success');
                this.startTimer();
                this.processFrame();
            };
        } catch (err) {
            console.error('Camera error:', err);
            this.updateStatus('Camera access denied', 'error');
        }
    }

    /* ---------- Frame Loop ---------- */

    async processFrame() {
        if (!this.isPaused && this.videoElement.readyState >= 2) {
            try {
                await this.pose.send({ image: this.videoElement });
            } catch (_) { /* ignore transient errors */ }
        }

        // FPS
        this.frameCount++;
        const now = performance.now();
        if (now - this.lastFpsUpdate >= 1000) {
            this.currentFps = this.frameCount;
            this.frameCount = 0;
            this.lastFpsUpdate = now;
            this.fpsDisplayEl.textContent = this.currentFps + ' FPS';
        }

        requestAnimationFrame(() => this.processFrame());
    }

    /* ---------- Pose Results ---------- */

    onResults(results) {
        const ctx = this.canvasCtx;
        const w = this.canvasElement.width;
        const h = this.canvasElement.height;

        ctx.save();
        ctx.clearRect(0, 0, w, h);

        // Mirror the video for a more natural feel
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(results.image, 0, 0, w, h);
        ctx.restore();

        if (results.poseLandmarks) {
            // Mirror landmarks x-coordinates
            const mirrored = results.poseLandmarks.map(lm => ({
                x: 1 - lm.x,
                y: lm.y,
                z: lm.z,
                visibility: lm.visibility
            }));

            this.drawPose(mirrored);
            this.analyzePushUp(mirrored);
        } else {
            this.updateStatus('No pose detected — step into frame', 'warning');
            this.showOverlayMessage('Step into frame');
        }
    }

    /* ---------- Draw Skeleton ---------- */

    drawPose(landmarks) {
        const ctx = this.canvasCtx;
        const w = this.canvasElement.width;
        const h = this.canvasElement.height;

        const connections = [
            [11, 13], [13, 15], // left arm
            [12, 14], [14, 16], // right arm
            [11, 12],           // shoulders
            [11, 23], [12, 24], // torso
            [23, 24],           // hips
            [23, 25], [25, 27], // left leg
            [24, 26], [26, 28]  // right leg
        ];

        // Draw connections with gradient
        connections.forEach(([si, ei]) => {
            const s = landmarks[si];
            const e = landmarks[ei];
            if (s.visibility > 0.5 && e.visibility > 0.5) {
                const sx = s.x * w, sy = s.y * h;
                const ex = e.x * w, ey = e.y * h;

                const grad = ctx.createLinearGradient(sx, sy, ex, ey);
                grad.addColorStop(0, 'rgba(129,140,248,0.85)');
                grad.addColorStop(1, 'rgba(192,132,252,0.85)');

                ctx.beginPath();
                ctx.moveTo(sx, sy);
                ctx.lineTo(ex, ey);
                ctx.strokeStyle = grad;
                ctx.lineWidth = 3;
                ctx.lineCap = 'round';
                ctx.stroke();
            }
        });

        // Draw joints
        const jointIndices = [11,12,13,14,15,16,23,24,25,26,27,28];
        jointIndices.forEach(i => {
            const lm = landmarks[i];
            if (lm.visibility > 0.5) {
                const x = lm.x * w;
                const y = lm.y * h;

                // Outer glow
                ctx.beginPath();
                ctx.arc(x, y, 7, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(129,140,248,0.3)';
                ctx.fill();

                // Inner dot
                ctx.beginPath();
                ctx.arc(x, y, 4, 0, Math.PI * 2);
                ctx.fillStyle = '#c084fc';
                ctx.fill();
            }
        });
    }

    /* ---------- Push-Up Analysis ---------- */

    analyzePushUp(landmarks) {
        const lShoulder = landmarks[11];
        const lElbow    = landmarks[13];
        const lWrist    = landmarks[15];
        const rShoulder = landmarks[12];
        const rElbow    = landmarks[14];
        const rWrist    = landmarks[16];

        // Visibility check
        const required = [lShoulder, lElbow, lWrist, rShoulder, rElbow, rWrist];
        if (required.some(p => p.visibility < 0.5)) {
            this.updateStatus('Position your full body in frame', 'warning');
            this.showOverlayMessage('Show full body');
            return;
        }

        this.hideOverlayMessage();

        // Elbow angles
        const leftAngle  = this.calculateAngle(lShoulder, lElbow, lWrist);
        const rightAngle = this.calculateAngle(rShoulder, rElbow, rWrist);
        const avgAngle   = (leftAngle + rightAngle) / 2;

        // Smooth angle for display
        if (this.smoothAngle === null) {
            this.smoothAngle = avgAngle;
        } else {
            this.smoothAngle += (avgAngle - this.smoothAngle) * 0.3;
        }

        const displayAngle = Math.round(this.smoothAngle);
        this.angleEl.textContent = displayAngle + '°';
        this.angleValueEl.textContent = displayAngle + '°';

        // Update angle arc (map 40-180 → full arc)
        const arcTotal = 140; // stroke-dasharray
        const normalized = Math.max(0, Math.min(1, (this.smoothAngle - 40) / 140));
        this.angleArcPathEl.setAttribute('stroke-dashoffset', arcTotal * (1 - normalized));

        // Body alignment
        const lHip  = landmarks[23];
        const lKnee = landmarks[25];
        const bodyDev = this.checkBodyAlignment(lShoulder, lHip, lKnee);

        // Form feedback
        if (bodyDev < 20) {
            this.formFeedbackEl.textContent = 'Great';
            this.formFeedbackEl.className = 'stat-card-value form-good';
        } else if (bodyDev < 35) {
            this.formFeedbackEl.textContent = 'Fair';
            this.formFeedbackEl.className = 'stat-card-value form-fair';
        } else {
            this.formFeedbackEl.textContent = 'Straighten!';
            this.formFeedbackEl.className = 'stat-card-value form-bad';
        }

        // Position detection
        if (avgAngle < this.minAngle) {
            this.positionEl.textContent = 'DOWN';
            this.positionEl.className = 'stat-card-value pos-down';

            if (this.isUp) {
                this.isDown = true;
                this.isUp = false;
            }
        } else if (avgAngle > this.maxAngle) {
            this.positionEl.textContent = 'UP';
            this.positionEl.className = 'stat-card-value pos-up';

            if (this.isDown) {
                this.countRep();
                this.isDown = false;
                this.isUp = true;
            }
        } else {
            this.positionEl.textContent = 'MID';
            this.positionEl.className = 'stat-card-value pos-mid';
        }

        this.updateStatus('Tracking', 'success');
    }

    /* ---------- Count a Rep ---------- */

    countRep() {
        this.pushupCount++;
        this.pushupCountEl.textContent = this.pushupCount;

        // Rep duration
        const now = Date.now();
        if (this.lastRepTime !== null) {
            const dur = (now - this.lastRepTime) / 1000;
            this.repDurations.push(dur);
        }
        this.lastRepTime = now;

        // Pace
        this.updatePace();

        // Progress ring
        this.updateProgressRing();

        // History bars
        this.updateHistoryBars();

        // Pop animation
        this.pushupCountEl.classList.add('pop');
        setTimeout(() => this.pushupCountEl.classList.remove('pop'), 180);

        // Audio beep
        this.playBeep(this.pushupCount >= this.goal ? 880 : 660, 0.08);

        // Goal reached?
        if (this.pushupCount === this.goal) {
            this.celebrate();
        }
    }

    /* ---------- Pace ---------- */

    updatePace() {
        if (!this.sessionStart) return;
        const elapsed = (Date.now() - this.sessionStart) / 60000; // minutes
        if (elapsed < 0.05) return;
        const pace = (this.pushupCount / elapsed).toFixed(1);
        this.paceDisplayEl.textContent = pace + ' /min';
    }

    /* ---------- History Bars ---------- */

    updateHistoryBars() {
        if (this.repDurations.length === 0) return;

        const last20 = this.repDurations.slice(-20);
        const maxDur = Math.max(...last20, 1);

        this.historyBarsEl.innerHTML = '';
        last20.forEach((d, i) => {
            const bar = document.createElement('div');
            bar.className = 'history-bar';
            const pct = Math.max(10, (d / maxDur) * 100);
            bar.style.height = pct + '%';
            this.historyBarsEl.appendChild(bar);
        });

        // Avg
        const avg = last20.reduce((a, b) => a + b, 0) / last20.length;
        this.historyAvgEl.textContent = 'Avg: ' + avg.toFixed(1) + 's';

        // Total
        const total = this.repDurations.reduce((a, b) => a + b, 0);
        this.historyTotalEl.textContent = 'Total: ' + this.formatTime(Math.round(total));
    }

    /* ---------- Angle Calculation ---------- */

    calculateAngle(a, b, c) {
        const radians = Math.atan2(c.y - b.y, c.x - b.x) -
                        Math.atan2(a.y - b.y, a.x - b.x);
        let angle = Math.abs(radians * 180 / Math.PI);
        if (angle > 180) angle = 360 - angle;
        return angle;
    }

    checkBodyAlignment(shoulder, hip, knee) {
        const a1 = Math.atan2(hip.y - shoulder.y, hip.x - shoulder.x);
        const a2 = Math.atan2(knee.y - hip.y, knee.x - hip.x);
        return Math.abs(a1 - a2) * 180 / Math.PI;
    }

    /* ---------- Timer ---------- */

    startTimer() {
        this.sessionStart = Date.now();
        this.timerInterval = setInterval(() => {
            if (this.isPaused) return;
            const elapsed = Math.floor((Date.now() - this.sessionStart) / 1000);
            this.timerDisplayEl.textContent = this.formatTime(elapsed);
        }, 500);
    }

    formatTime(sec) {
        const m = String(Math.floor(sec / 60)).padStart(2, '0');
        const s = String(sec % 60).padStart(2, '0');
        return m + ':' + s;
    }

    /* ---------- Status ---------- */

    updateStatus(text, type) {
        this.statusTextEl.textContent = text;
        this.statusBadgeEl.className = 'status-badge ' + type;
    }

    /* ---------- Overlay Messages ---------- */

    showOverlayMessage(msg) {
        this.overlayMessageEl.textContent = msg;
        this.overlayMessageEl.classList.add('visible');
    }

    hideOverlayMessage() {
        this.overlayMessageEl.classList.remove('visible');
    }

    /* ---------- Audio ---------- */

    playBeep(freq, duration) {
        try {
            if (!this.audioCtx) {
                this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            }
            const osc = this.audioCtx.createOscillator();
            const gain = this.audioCtx.createGain();
            osc.connect(gain);
            gain.connect(this.audioCtx.destination);
            osc.frequency.value = freq;
            osc.type = 'sine';
            gain.gain.setValueAtTime(0.15, this.audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + duration);
            osc.start();
            osc.stop(this.audioCtx.currentTime + duration);
        } catch (_) { /* audio not supported */ }
    }

    /* ---------- Celebration ---------- */

    celebrate() {
        // Create overlay
        const overlay = document.createElement('div');
        overlay.className = 'celebration';
        overlay.innerHTML = `
            <div class="celebration-content">
                <div class="celebration-emoji">🎉</div>
                <div class="celebration-text">Goal Reached!</div>
                <div class="celebration-sub">${this.goal} push-ups completed</div>
            </div>
        `;
        document.body.appendChild(overlay);

        requestAnimationFrame(() => overlay.classList.add('show'));

        // Confetti
        this.spawnConfetti();

        // Auto-dismiss
        setTimeout(() => {
            overlay.classList.remove('show');
            setTimeout(() => overlay.remove(), 400);
        }, 3000);
    }

    spawnConfetti() {
        const container = document.createElement('div');
        container.className = 'confetti-container';
        document.body.appendChild(container);

        const colors = ['#818cf8', '#c084fc', '#f43f5e', '#fbbf24', '#34d399', '#38bdf8'];

        for (let i = 0; i < 60; i++) {
            const piece = document.createElement('div');
            piece.className = 'confetti-piece';
            piece.style.left = Math.random() * 100 + '%';
            piece.style.background = colors[Math.floor(Math.random() * colors.length)];
            piece.style.width = (6 + Math.random() * 8) + 'px';
            piece.style.height = (6 + Math.random() * 8) + 'px';
            piece.style.animationDuration = (1.5 + Math.random() * 2) + 's';
            piece.style.animationDelay = (Math.random() * 0.8) + 's';
            piece.style.borderRadius = Math.random() > 0.5 ? '50%' : '2px';
            container.appendChild(piece);
        }

        setTimeout(() => container.remove(), 4500);
    }

    /* ---------- Controls ---------- */

    reset() {
        this.pushupCount = 0;
        this.pushupCountEl.textContent = '0';
        this.isDown = false;
        this.isUp = true;
        this.smoothAngle = null;
        this.lastRepTime = null;
        this.repDurations = [];

        this.positionEl.textContent = '—';
        this.positionEl.className = 'stat-card-value';
        this.angleEl.textContent = '—';
        this.angleValueEl.textContent = '--°';
        this.formFeedbackEl.textContent = '—';
        this.formFeedbackEl.className = 'stat-card-value';
        this.paceDisplayEl.textContent = '— /min';
        this.historyBarsEl.innerHTML = '';
        this.historyAvgEl.textContent = 'Avg: —';
        this.historyTotalEl.textContent = 'Total time: —';

        // Reset timer
        this.sessionStart = Date.now();
        this.timerDisplayEl.textContent = '00:00';

        // Reset ring
        this.updateProgressRing();

        // Reset angle arc
        this.angleArcPathEl.setAttribute('stroke-dashoffset', 70);
    }

    togglePause() {
        this.isPaused = !this.isPaused;

        if (this.isPaused) {
            this.toggleBtn.textContent = 'Resume';
            this.toggleBtn.classList.add('paused');
            this.updateStatus('Paused', 'warning');
            this.showOverlayMessage('Paused');
        } else {
            this.toggleBtn.textContent = 'Pause';
            this.toggleBtn.classList.remove('paused');
            this.updateStatus('Tracking', 'success');
            this.hideOverlayMessage();
        }
    }
}

/* ===== Bootstrap ===== */
document.addEventListener('DOMContentLoaded', () => {
    new PushUpCounter();
});
