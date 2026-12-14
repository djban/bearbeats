# Bear Beats

Bear Beats is a browser soundboard and step sequencer. Play the 36 bundled sounds, record a microphone, import audio, edit pads and export a loop as a stereo WAV.

## Run locally

Use Node.js 18 or newer. From the repository root, run `npm start` and open [Bear Beats](http://127.0.0.1:3000). The app has no runtime dependencies or build step. You can also serve `actual/` with any static HTTP server. Opening the file directly will block JavaScript modules in most browsers.

Microphone capture requires a secure context such as localhost or HTTPS, a supported browser and permission. Audio stays on your device. Patterns and settings use localStorage, and imported files and recordings use IndexedDB. Use the same browser, host and port to return to your work. Clearing site data removes it. An exported WAV is a mix, so keep the source files for future edits.

## Make a beat

1. Press Play to hear the starter beat on Grid or Keyboard. Choose Numpad for the nine original clips and an empty pattern. Each layout keeps its own assignments and pattern.
2. Tap a pad or use its printed key. The original keyboard and number mappings are preserved. Space controls playback when the board has focus. Esc stops all sounds or dismisses the current dialog or assignment.
3. Preview a sound in the library. Drag it to a pad or use the plus button and choose a pad. On phones, open **Sounds** to reach the library.
4. **Import** accepts browser-decodable files of up to 32 MB and two minutes each. **Record** captures up to 60 seconds from the microphone. Preview and name the take before saving. New sounds appear in **My sounds**.
5. Use the three dots on a pad to change its sample, volume or start and end points. Drag the waveform edges or type times in seconds. Trimming leaves the original intact.
6. Click sequencer steps, or choose **Live record** and play the pads. Hits snap to sixteenths. Toggle live recording off to keep listening. Use **Add track** for another pad. Each bar has 16 steps.
7. Set 40–240 BPM and choose one, two or four bars. The numbered buttons switch bars while stopped. Shortening hides later bars. **Clear** empties all bars, and **Undo** restores the last board edit.
8. **Export WAV** renders one pass at 44.1 kHz, 16-bit stereo. Each hit plays at its original pitch and speed until it ends, its next hit or the loop boundary. Pad levels and track mutes are included. The metronome and master listening volume are excluded.

## Project structure

- `actual/index.html`, `style.css` and `script.js` contain the shared studio. The repository root forwards to it.
- `actual/home.html` keeps the original welcome screen and headphone bears. The logo opens this page. The three original board URLs in `actual/html/` open their corresponding layouts. Help, Extra, About us and Updates remain available there.
- `actual/studio/` contains the kit mappings, board rendering, library, editor, microphone capture, browser storage, Web Audio scheduler and WAV encoder.
- `actual/assets/` contains the original sounds and images, plus locally served Space Grotesk and Lucide assets. Their licenses are in `actual/assets/ui/`.
- `actual/html/sampulator.html` is an experimental page from the original project, outside the active studio.

## Checks

Run `npm test` for mapping, timing, trimming, cancellation, waveform and WAV tests. After changing the kit, update `actual/studio/kit.js` and run `npm run waveforms` to regenerate duration and waveform metadata from the bundled PCM WAV files.

For the optional end-to-end checks, install Chrome, start the local server and run these commands in a second terminal.

```sh
npm ci
npm run test:browser
```

The checks use an isolated headless profile with simulated microphone input. They exercise live hits, export and reimport, editing, touch assignment, persistence, recording cancellation and permission denial, and the original links.

## Interface notes

The design follows the [unslop](https://github.com/heydamir/unslop) process by Damir Sokolovsky (CC BY 4.0). The original bears and mint accent carry through to a graphite drum machine.

- Layout and spacing put the sound library beside the pads, keep playback controls in reach and group sequencer steps by beat. The library becomes a drawer on smaller screens.
- Color follows each sound from library to pad to track. Keycaps identify playable shortcuts. Lucide controls, sentence-case labels and tabular figures replace the thin italic navigation and unlabeled buttons.
- Waveforms come from audio samples. The moving playhead and pad feedback show which hits are sounding. Keyboard focus remains visible and reduced-motion preferences are respected.
