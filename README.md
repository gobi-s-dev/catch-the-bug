# Catch the Bug – Dog Game

A tablet game for dogs: a glowing bug wanders around the screen, the dog taps it with its nose,
stars burst, and after 10 catches the level changes (grass → stone → water → repeat).
Recreated from your demo video.

## Run it
1. Easiest: copy this folder to a tablet and open `index.html` in Chrome/Safari.
2. Or on a computer:  `python3 -m http.server 8000`  then open http://localhost:8000
3. Tip: Share → "Add to Home Screen" for full-screen play.

## Files
- `index.html` – layout (HUD, door button, pause menu)
- `style.css`  – look & feel
- `game.js`    – all game logic. Edit the `CONFIG` block at the top (goal count, speed, hit size, backgrounds)

## Controls
- Tap / nose-touch the bug to catch it. Near-misses make it dart away.
- Hold the door icon (bottom-left) ~1.2s for the parent menu: resume, restart, reset, sound.
- Progress (level) is saved on the device.
