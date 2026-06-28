# ✏️ AI Air Pencil Drawer v2 — Dynamic Edition

Draw in the air with your webcam, powered by **MediaPipe Hands**.

---

## 🚀 How to Run in VS Code

1. Open the `air-pencil-drawer/` folder in VS Code
2. Install the **Live Server** extension (by Ritwick Dey)
3. Right-click `index.html` → **"Open with Live Server"**
4. Click **"Start Camera"** and allow camera access

> ⚠️ Must use Live Server — `file://` URLs block camera access.

**Alt:** `python -m http.server 8080` or `npx serve .`

---

## 🖐️ Hand Gestures

| Gesture | Action |
|---------|--------|
| ☝️ Index finger up | **Draw** |
| ✌️ Peace sign | **Pause / lift pen** |
| 👊 Fist (hold 0.8s) | **Clear canvas** |
| 🤟 Rock sign (hold 0.8s) | **Undo last stroke** |

---

## 🎨 Brush Modes

| Mode | Effect |
|------|--------|
| 🖊️ Pen | Smooth Bézier curves |
| 💡 Neon | Triple-layer glow with bloom |
| 🎨 Spray | Random dot spray paint |
| 🌈 Rainbow | Auto color-cycling hues |
| 🖋️ Calligraphy | Angle-sensitive thick/thin strokes |
| ⭐ Stars | Star-shaped particles |

---

## ⌨️ Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `Ctrl+Z` | Undo |
| `Ctrl+Y` | Redo |
| `E` | Toggle eraser |
| `C` | Clear canvas |

---

## 🌐 No install needed — CDN libraries used:
- `@mediapipe/hands` — real-time hand tracking
- `@mediapipe/camera_utils` — webcam frame processing
- Google Fonts (Inter)
