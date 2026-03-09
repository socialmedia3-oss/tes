# Push-Up Counter with Pose Tracking

An AI-powered push-up counter web application that uses MediaPipe Pose detection to track and count push-ups in real-time through your webcam.

## Features

- **Real-time Pose Detection**: Uses MediaPipe Pose for accurate body tracking
- **Automatic Push-Up Counting**: Detects and counts push-ups based on elbow angle
- **Form Feedback**: Provides real-time feedback on body alignment
- **Visual Tracking**: Displays skeleton overlay on video feed
- **Live Statistics**: Shows current position, angle, and form quality
- **Pause/Resume**: Control tracking without losing your count
- **Responsive Design**: Works on desktop and mobile devices

## How It Works

The application uses MediaPipe's Pose detection to identify 33 body landmarks. It specifically tracks:

1. **Elbow Angle**: Calculates the angle between shoulder, elbow, and wrist
2. **Body Alignment**: Checks if the body is straight (shoulder-hip-knee alignment)
3. **Position Detection**:
   - **UP position**: Elbow angle > 160° (arms extended)
   - **DOWN position**: Elbow angle < 70° (arms bent)
   - **MIDDLE position**: Between UP and DOWN

A push-up is counted when you:
1. Start in the UP position
2. Lower to the DOWN position (elbows bent ~90°)
3. Return to the UP position

## Usage Instructions

1. Open `index.html` in a modern web browser
2. Allow camera permissions when prompted
3. Position yourself so your full body is visible
4. Start in plank position with arms extended
5. Perform push-ups and watch the counter increment

### Tips for Best Results

- Ensure good lighting
- Position camera to show your full body from the side
- Keep your body straight during push-ups
- Maintain consistent form for accurate counting
- Watch the angle display to ensure proper depth

## Technical Stack

- **MediaPipe Pose**: Google's pose detection library
- **HTML5 Canvas**: For rendering video and pose overlay
- **Vanilla JavaScript**: No frameworks required
- **CSS3**: Modern styling with gradients and animations
- **WebRTC**: For camera access

## Browser Compatibility

Requires a modern browser with support for:
- WebRTC (getUserMedia API)
- HTML5 Canvas
- ES6+ JavaScript

Tested on:
- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+

## File Structure

```
.
├── index.html    # Main HTML structure
├── app.js        # JavaScript logic and pose detection
├── style.css     # Styling and animations
└── README.md     # Documentation
```

## Key Components

### PushUpCounter Class (app.js)

- `initializePose()`: Sets up MediaPipe Pose with optimal settings
- `startCamera()`: Initializes webcam access
- `onResults()`: Processes each frame from pose detection
- `analyzePushUp()`: Analyzes pose landmarks to count push-ups
- `calculateAngle()`: Computes angle between three points
- `checkBodyAlignment()`: Validates proper form

### UI Features

- **Stats Panel**: Real-time display of count, position, angle, and form
- **Status Indicator**: Shows tracking status with color-coded dots
- **Video Canvas**: Displays webcam feed with pose overlay
- **Control Buttons**: Reset counter and pause/resume tracking
- **Instructions**: Helpful guide for users

## Customization

You can adjust the sensitivity by modifying these values in `app.js`:

```javascript
this.minAngle = 70;   // Minimum angle for DOWN position
this.maxAngle = 160;  // Minimum angle for UP position
```

## Performance

The application runs at approximately 30 FPS on modern hardware. Performance depends on:
- Device CPU/GPU capabilities
- Camera resolution (defaults to 1280x720)
- Browser optimization

## Privacy

All processing happens locally in your browser. No video or data is sent to any server. The application works completely offline once loaded (except for CDN dependencies).

## License

This project is open source and available for educational purposes.

## Startup Idea: Async Sales Call Quality Audits for SMBs

Build a lightweight SaaS that lets small B2B teams upload sales call recordings (or connect Gong/Zoom) and get an automated, structured “deal coach” report: talk ratio, objection handling, next-step clarity, and a short action checklist. Charge $199–$499/month per team for 20–100 calls, with overage credits and a simple team dashboard. Hitting $10k/month takes ~30 teams at $349/month or 50 teams at $199/month. Acquire early customers by partnering with sales coaches/consultants, offering white-labeled reports, and targeting agencies/startups that already record calls but lack actionable feedback.
