# AI Air Pencil Drawer

Draw in the air using a webcam and MediaPipe hand tracking. Point with your index finger to draw, make a peace sign to pause, hold a fist to clear, or hold a rock sign to undo.

## Requirements

- A modern browser, a webcam, and an internet connection to load MediaPipe and fonts.
- Python 3 or the VS Code Live Server extension. Node.js is only needed to run the tests.

## Run

From the repository root:

```sh
python -m http.server 8080
```

Open http://localhost:8080, click **Start Camera**, and allow camera access. Camera access requires localhost or HTTPS.

Keyboard shortcuts: **Ctrl+Z** undo, **Ctrl+Y** redo, **E** toggle eraser, **C** clear canvas.

Run the checks with `npm test`.

## Configuration

No environment variables or API keys are required. Local `.env` files are ignored by Git.
