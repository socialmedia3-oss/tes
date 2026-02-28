class PushUpCounter {
    constructor() {
        this.videoElement = document.getElementById('videoElement');
        this.canvasElement = document.getElementById('canvasElement');
        this.opencvCanvas = document.getElementById('opencvCanvas');
        this.canvasCtx = this.canvasElement.getContext('2d');
        this.opencvCtx = this.opencvCanvas.getContext('2d');

        this.pushupCount = 0;
        this.isDown = false;
        this.isUp = true;
        this.isPaused = false;

        this.minAngle = 70;
        this.maxAngle = 160;

        this.pose = null;
        this.camera = null;
        this.cvReady = false;
        this.edgeEnabled = true;

        this.initializeElements();
        this.initializePose();
        this.initializeOpenCV();
    }

    initializeElements() {
        this.pushupCountEl = document.getElementById('pushupCount');
        this.positionEl = document.getElementById('position');
        this.angleEl = document.getElementById('angle');
        this.formFeedbackEl = document.getElementById('formFeedback');
        this.statusTextEl = document.getElementById('statusText');
        this.statusIndicatorEl = document.getElementById('statusIndicator');
        this.opencvStatusEl = document.getElementById('opencvStatus');
        this.resetBtn = document.getElementById('resetBtn');
        this.toggleBtn = document.getElementById('toggleBtn');

        this.resetBtn.addEventListener('click', () => this.reset());
        this.toggleBtn.addEventListener('click', () => this.togglePause());
    }

    initializePose() {
        this.pose = new Pose({
            locateFile: (file) => {
                return `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`;
            }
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

    async startCamera() {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    width: { ideal: 1280 },
                    height: { ideal: 720 }
                }
            });

            this.videoElement.srcObject = stream;

            this.videoElement.onloadedmetadata = () => {
                this.canvasElement.width = this.videoElement.videoWidth;
                this.canvasElement.height = this.videoElement.videoHeight;
                this.opencvCanvas.width = this.videoElement.videoWidth;
                this.opencvCanvas.height = this.videoElement.videoHeight;
                this.updateStatus('Ready', 'success');
                this.processFrame();
            };
        } catch (error) {
            console.error('Error accessing camera:', error);
            this.updateStatus('Camera Error', 'error');
        }
    }

    async processFrame() {
        if (!this.isPaused && this.videoElement.readyState >= 2) {
            await this.pose.send({ image: this.videoElement });
        }
        requestAnimationFrame(() => this.processFrame());
    }

    onResults(results) {
        this.canvasCtx.save();
        this.canvasCtx.clearRect(0, 0, this.canvasElement.width, this.canvasElement.height);

        this.opencvCtx.clearRect(0, 0, this.opencvCanvas.width, this.opencvCanvas.height);

        this.canvasCtx.drawImage(
            results.image,
            0, 0,
            this.canvasElement.width,
            this.canvasElement.height
        );

        if (this.cvReady && this.edgeEnabled) {
            this.renderOpenCVOverlay();
        }

        if (results.poseLandmarks) {
            this.drawPose(results.poseLandmarks);
            this.analyzePushUp(results.poseLandmarks);
        } else {
            this.updateStatus('No Pose Detected', 'warning');
        }

        this.canvasCtx.restore();
    }

    initializeOpenCV() {
        const updateStatus = () => {
            if (window.cv && cv.Mat) {
                this.cvReady = true;
                this.opencvStatusEl.textContent = 'Ready';
                this.opencvStatusEl.style.color = '#44ff44';
            } else {
                setTimeout(updateStatus, 100);
            }
        };

        if (window.cv) {
            cv.onRuntimeInitialized = () => {
                this.cvReady = true;
                this.opencvStatusEl.textContent = 'Ready';
                this.opencvStatusEl.style.color = '#44ff44';
            };
        }

        updateStatus();
    }

    renderOpenCVOverlay() {
        let src;
        let gray;
        let edges;

        try {
            src = cv.imread(this.canvasElement);
            gray = new cv.Mat();
            edges = new cv.Mat();

            cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
            cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0, 0, cv.BORDER_DEFAULT);
            cv.Canny(gray, edges, 60, 120);

            cv.cvtColor(edges, edges, cv.COLOR_GRAY2RGBA);
            cv.imshow(this.opencvCanvas, edges);
        } catch (error) {
            console.error('OpenCV overlay error:', error);
            this.cvReady = false;
            this.opencvStatusEl.textContent = 'Error';
            this.opencvStatusEl.style.color = '#ff4444';
        } finally {
            if (src) src.delete();
            if (gray) gray.delete();
            if (edges) edges.delete();
        }
    }

    drawPose(landmarks) {
        const connections = [
            [11, 13], [13, 15],
            [12, 14], [14, 16],
            [11, 12],
            [11, 23], [12, 24],
            [23, 24],
            [23, 25], [25, 27],
            [24, 26], [26, 28]
        ];

        this.canvasCtx.strokeStyle = '#00FF00';
        this.canvasCtx.lineWidth = 3;

        connections.forEach(([start, end]) => {
            const startPoint = landmarks[start];
            const endPoint = landmarks[end];

            if (startPoint.visibility > 0.5 && endPoint.visibility > 0.5) {
                this.canvasCtx.beginPath();
                this.canvasCtx.moveTo(
                    startPoint.x * this.canvasElement.width,
                    startPoint.y * this.canvasElement.height
                );
                this.canvasCtx.lineTo(
                    endPoint.x * this.canvasElement.width,
                    endPoint.y * this.canvasElement.height
                );
                this.canvasCtx.stroke();
            }
        });

        this.canvasCtx.fillStyle = '#FF0000';
        landmarks.forEach((landmark, index) => {
            if (landmark.visibility > 0.5 && (index >= 11 && index <= 28)) {
                this.canvasCtx.beginPath();
                this.canvasCtx.arc(
                    landmark.x * this.canvasElement.width,
                    landmark.y * this.canvasElement.height,
                    5,
                    0,
                    2 * Math.PI
                );
                this.canvasCtx.fill();
            }
        });
    }

    analyzePushUp(landmarks) {
        const leftShoulder = landmarks[11];
        const leftElbow = landmarks[13];
        const leftWrist = landmarks[15];
        const rightShoulder = landmarks[12];
        const rightElbow = landmarks[14];
        const rightWrist = landmarks[16];

        if (leftShoulder.visibility < 0.5 || leftElbow.visibility < 0.5 ||
            leftWrist.visibility < 0.5 || rightShoulder.visibility < 0.5 ||
            rightElbow.visibility < 0.5 || rightWrist.visibility < 0.5) {
            this.updateStatus('Position your body in frame', 'warning');
            return;
        }

        const leftAngle = this.calculateAngle(leftShoulder, leftElbow, leftWrist);
        const rightAngle = this.calculateAngle(rightShoulder, rightElbow, rightWrist);
        const avgAngle = (leftAngle + rightAngle) / 2;

        this.angleEl.textContent = Math.round(avgAngle) + '°';

        const leftHip = landmarks[23];
        const leftKnee = landmarks[25];
        const bodyAlignment = this.checkBodyAlignment(leftShoulder, leftHip, leftKnee);

        if (avgAngle < this.minAngle) {
            this.positionEl.textContent = 'DOWN';
            this.positionEl.style.color = '#ff4444';

            if (this.isUp) {
                this.isDown = true;
                this.isUp = false;
            }
        } else if (avgAngle > this.maxAngle) {
            this.positionEl.textContent = 'UP';
            this.positionEl.style.color = '#44ff44';

            if (this.isDown) {
                this.pushupCount++;
                this.pushupCountEl.textContent = this.pushupCount;
                this.isDown = false;
                this.isUp = true;
                this.flashCounter();
            }
        } else {
            this.positionEl.textContent = 'MIDDLE';
            this.positionEl.style.color = '#ffaa44';
        }

        if (bodyAlignment < 20) {
            this.formFeedbackEl.textContent = 'Good';
            this.formFeedbackEl.style.color = '#44ff44';
        } else if (bodyAlignment < 35) {
            this.formFeedbackEl.textContent = 'Fair';
            this.formFeedbackEl.style.color = '#ffaa44';
        } else {
            this.formFeedbackEl.textContent = 'Keep Straight';
            this.formFeedbackEl.style.color = '#ff4444';
        }

        this.updateStatus('Tracking', 'success');
    }

    calculateAngle(a, b, c) {
        const radians = Math.atan2(c.y - b.y, c.x - b.x) -
                       Math.atan2(a.y - b.y, a.x - b.x);
        let angle = Math.abs(radians * 180.0 / Math.PI);

        if (angle > 180.0) {
            angle = 360 - angle;
        }

        return angle;
    }

    checkBodyAlignment(shoulder, hip, knee) {
        const shoulderHipAngle = Math.atan2(hip.y - shoulder.y, hip.x - shoulder.x);
        const hipKneeAngle = Math.atan2(knee.y - hip.y, knee.x - hip.x);

        const angleDiff = Math.abs(shoulderHipAngle - hipKneeAngle) * 180 / Math.PI;

        return angleDiff;
    }

    updateStatus(text, type) {
        this.statusTextEl.textContent = text;
        this.statusIndicatorEl.className = 'status-indicator ' + type;
    }

    flashCounter() {
        this.pushupCountEl.classList.add('flash');
        setTimeout(() => {
            this.pushupCountEl.classList.remove('flash');
        }, 300);
    }

    reset() {
        this.pushupCount = 0;
        this.pushupCountEl.textContent = '0';
        this.isDown = false;
        this.isUp = true;
        this.positionEl.textContent = '-';
        this.angleEl.textContent = '-';
        this.formFeedbackEl.textContent = '-';
    }

    togglePause() {
        this.isPaused = !this.isPaused;
        this.toggleBtn.textContent = this.isPaused ? 'Resume' : 'Pause';
        this.updateStatus(this.isPaused ? 'Paused' : 'Tracking',
                         this.isPaused ? 'warning' : 'success');
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const counter = new PushUpCounter();
});
